import { setupWorkspace } from './fixtures/setup-workspace.mjs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const projectRoot = path.resolve(import.meta.dirname, '..');
const verificationRoot = await mkdtemp(path.join(tmpdir(), 'agent-relay-mcp-call-'));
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
          description: 'Echo a tool call argument',
          inputSchema: { type: 'object' },
        }],
      },
    }) + '\\n');
    return;
  }
  if (message.method === 'tools/call') {
    process.stdout.write(JSON.stringify({
      id: message.id,
      jsonrpc: '2.0',
      result: {
        content: [{ type: 'text', text: 'echo:' + message.params.arguments.message }],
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
    return { body: parsed, statusCode: response.statusCode };
  };

  const owner = (
    await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'MCP Owner',
        email: 'mcp-call-owner@example.com',
        password: 'verify-mcp-owner',
      },
    })
  ).body.user;
  const member = (
    await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'MCP Member',
        email: 'mcp-call-member@example.com',
        password: 'verify-mcp-member',
      },
    })
  ).body.user;


  const { workspaceId, projectId, agentId } = await setupWorkspace(request, owner, [member]);

  const capability = await request('/api/capability', {
    method: 'POST',
    user: owner,
    body: {
      workspaceId,
      kind: 'mcp',
      name: 'Verification MCP',
      description: 'Returns a verification tool result.',
      command: process.execPath,
      args: [fakeMcpServerFile],
    },
  });
  if (capability.statusCode !== 201) {
    throw new Error(`capability creation failed: ${capability.statusCode}`);
  }

  const discovery = await request('/api/capability/mcp/discover', {
    method: 'POST',
    user: owner,
    body: {
      workspaceId,
      capabilityId: capability.body.id,
    },
  });
  if (discovery.statusCode !== 200 || discovery.body.tools?.[0]?.name !== 'echo') {
    throw new Error(`tool discovery failed: ${discovery.statusCode} ${discovery.body}`);
  }

  const topic = await request('/api/topic', {
    method: 'POST',
    user: member,
    body: {
      workspaceId,
      projectId,
      title: 'MCP tool call verification',
      agentProfileId: agentId,
    },
  });
  if (topic.statusCode !== 201) {
    throw new Error(`topic creation failed: ${topic.statusCode}`);
  }

  const created = await request('/api/capability/mcp/tool-call', {
    method: 'POST',
    user: member,
    body: {
      arguments: { message: 'hello from member' },
      capabilityId: capability.body.id,
      topicId: topic.body.id,
      toolName: 'echo',
      workspaceId,
    },
  });
  if (created.statusCode !== 201 || created.body.status !== 'pending') {
    throw new Error(`tool call request failed: ${created.statusCode} ${created.body}`);
  }

  const memberApproval = await request('/api/capability/mcp/tool-call/approve', {
    method: 'POST',
    user: member,
    body: {
      requestId: created.body.id,
      workspaceId,
    },
  });
  if (memberApproval.statusCode !== 403 || memberApproval.body.error !== 'forbidden') {
    throw new Error(`member approval permission failed: ${memberApproval.statusCode}`);
  }

  const approved = await request('/api/capability/mcp/tool-call/approve', {
    method: 'POST',
    user: owner,
    body: {
      requestId: created.body.id,
      workspaceId,
    },
  });
  if (approved.statusCode !== 200 || approved.body.status !== 'approved') {
    throw new Error(`owner approval failed: ${approved.statusCode} ${approved.body}`);
  }

  const executed = await request('/api/capability/mcp/tool-call/execute', {
    method: 'POST',
    user: owner,
    body: {
      requestId: created.body.id,
      workspaceId,
    },
  });
  if (
    executed.statusCode !== 200 ||
    executed.body.status !== 'succeeded' ||
    !executed.body.result?.includes('echo:hello from member')
  ) {
    throw new Error(`tool call execution failed: ${executed.statusCode} ${executed.body}`);
  }

  const state = await request(`/api/state?workspaceId=${workspaceId}`, { user: owner });
  const persisted = state.body.mcpToolCalls?.find((item) => item.id === created.body.id);
  if (persisted?.status !== 'succeeded' || !persisted.result?.includes('echo:hello from member')) {
    throw new Error(`persisted tool call is invalid: ${JSON.stringify(persisted)}`);
  }

  const eventTypes = state.body.events
    .filter((event) => event.topicId === topic.body.id && event.type.startsWith('tool_'))
    .map((event) => event.type);
  for (const expected of [
    'tool_call_requested',
    'tool_call_approved',
    'tool_called',
    'tool_result',
  ]) {
    if (!eventTypes.includes(expected)) {
      throw new Error(`missing event ${expected}; got ${JSON.stringify(eventTypes)}`);
    }
  }

  console.log('[mcp-tool-call] PASS');
  console.log('[mcp-tool-call] permission: member approval denied');
  console.log(`[mcp-tool-call] status: ${persisted.status}`);
  console.log(`[mcp-tool-call] result: ${persisted.result}`);
  console.log(`[mcp-tool-call] events: ${eventTypes.join(' → ')}`);
} finally {
  await rm(verificationRoot, { recursive: true, force: true });
}
