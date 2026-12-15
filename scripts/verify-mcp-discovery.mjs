import { setupWorkspace } from './fixtures/setup-workspace.mjs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const projectRoot = path.resolve(import.meta.dirname, '..');
const verificationRoot = await mkdtemp(path.join(tmpdir(), 'agent-relay-mcp-'));
const stateFile = path.join(verificationRoot, 'state.json');
const fakeMcpServerFile = path.join(verificationRoot, 'fake-mcp-server.cjs');

const fakeMcpServer = `
const readline = require('node:readline');
const input = readline.createInterface({ input: process.stdin });
input.on('line', (line) => {
  const message = JSON.parse(line);
  if (message.method === 'initialize') {
    process.stdout.write(JSON.stringify({
      id: message.id,
      jsonrpc: '2.0',
      result: { capabilities: { tools: {} } },
    }) + '\\n');
    return;
  }
  if (message.method === 'tools/list') {
    process.stdout.write(JSON.stringify({
      id: message.id,
      jsonrpc: '2.0',
      result: {
        tools: [{
          name: 'echo',
          description: 'Echo a verification message',
          inputSchema: { type: 'object' },
        }],
      },
    }) + '\\n');
  }
});
`;

const createResponse = () => {
  const headers = {};
  const response = {
    headersSent: false,
    statusCode: 0,
    body: '',
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
      return response;
    },
    writeHead(statusCode, headerRecord = {}) {
      response.statusCode = statusCode;
      Object.assign(headers, headerRecord);
      return response;
    },
    end(payload = '') {
      response.headersSent = true;
      response.body = String(payload);
      return response;
    },
    getHeader(name) {
      return headers[name.toLowerCase()];
    },
  };
  return response;
};

const createRequest = (method, url) => ({
  method,
  url,
  headers: {},
  socket: { remoteAddress: '127.0.0.1' },
});

try {
  process.env.AGENT_RELAY_STATE_FILE = stateFile;
  process.env.AGENT_RELAY_NO_START = '1';
  process.env.AGENT_RELAY_MCP_ALLOWED_COMMANDS = process.execPath;

  await mkdir(verificationRoot, { recursive: true });
  await writeFile(fakeMcpServerFile, fakeMcpServer, 'utf8');

  const { dispatch } = await import('../apps/server/src/index.ts');

  const request = async (url, { method = 'GET', body = {}, user = null } = {}) => {
    const response = createResponse();
    const pathname = new URL(url, 'http://localhost').pathname;
    await dispatch(createRequest(method, url), method, pathname, body, user, response);
    const parsed = JSON.parse(response.body || '{}');
    return { body: parsed, statusCode: response.statusCode, user: parsed.user ?? null };
  };

  const owner = (
    await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'MCP Owner',
        email: 'mcp-owner@example.com',
        password: 'verify-mcp-owner',
      },
    })
  ).user;

  const member = (
    await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'MCP Member',
        email: 'mcp-member@example.com',
        password: 'verify-mcp-member',
      },
    })
  ).user;

  const { workspaceId } = await setupWorkspace(request, owner, [member]);

  const capabilityResponse = await request('/api/capability', {
    method: 'POST',
    user: owner,
    body: {
      workspaceId,
      kind: 'mcp',
      name: 'Verification MCP',
      description: 'Returns verification tools.',
      command: process.execPath,
      args: [fakeMcpServerFile],
    },
  });
  const memberCapabilityAttempt = await request('/api/capability', {
    method: 'POST',
    user: member,
    body: {
      workspaceId,
      kind: 'skill',
      name: 'Member Skill',
      description: 'Should not be created.',
    },
  });
  if (memberCapabilityAttempt.statusCode !== 403 || memberCapabilityAttempt.body.error !== 'forbidden') {
    throw new Error(`member capability permission check failed: ${memberCapabilityAttempt.statusCode}`);
  }
  if (capabilityResponse.statusCode !== 201) {
    throw new Error(`capability creation failed: ${capabilityResponse.statusCode}`);
  }

  const memberAttempt = await request('/api/capability/mcp/discover', {
    method: 'POST',
    user: member,
    body: {
      workspaceId,
      capabilityId: capabilityResponse.body.id,
    },
  });
  if (memberAttempt.statusCode !== 403 || memberAttempt.body.error !== 'forbidden') {
    throw new Error(`member permission check failed: ${memberAttempt.statusCode}`);
  }

  const discovery = await request('/api/capability/mcp/discover', {
    method: 'POST',
    user: owner,
    body: {
      workspaceId,
      capabilityId: capabilityResponse.body.id,
    },
  });
  if (discovery.statusCode !== 200) {
    throw new Error(`tool discovery failed: ${discovery.statusCode} ${JSON.stringify(discovery.body)}`);
  }
  if (discovery.body.tools?.[0]?.name !== 'echo') {
    throw new Error(`discovered tool is invalid: ${JSON.stringify(discovery.body.tools)}`);
  }

  const state = await request(`/api/state?workspaceId=${workspaceId}`, { user: owner });


  const capability = state.body.capabilities.find((item) => item.id === capabilityResponse.body.id);
  if (capability?.config?.mcp?.enabledTools?.[0] !== 'echo') {
    throw new Error(`persisted tools are invalid: ${JSON.stringify(capability?.config?.mcp)}`);
  }

  console.log('[mcp-discovery] PASS');
  console.log('[mcp-discovery] permission: member denied');
  console.log(`[mcp-discovery] tools: ${capability.config.mcp.enabledTools.join(', ')}`);
} finally {
  await rm(verificationRoot, { recursive: true, force: true });
}
