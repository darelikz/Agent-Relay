import assert from 'node:assert/strict';
import { test } from 'node:test';
import { callMcpTool, discoverMcpTools, isMcpCommandAllowed } from './mcpClient';

const fakeServerCode = `
const readline = require('node:readline');
const input = readline.createInterface({ input: process.stdin });
input.on('line', (line) => {
  const message = JSON.parse(line);
  if (message.method === 'initialize') {
    process.stdout.write(JSON.stringify({ id: message.id, jsonrpc: '2.0', result: { capabilities: { tools: {} } } }) + '\\n');
    return;
  }
  if (message.method === 'tools/list') {
    process.stdout.write(JSON.stringify({ id: message.id, jsonrpc: '2.0', result: { tools: [{ name: 'echo', description: 'Echo a message', inputSchema: { type: 'object' } }] } }) + '\\n');
    return;
  }
  if (message.method === 'tools/call') {
    if (message.params.name === 'fail') {
      process.stdout.write(JSON.stringify({ id: message.id, jsonrpc: '2.0', error: { code: -32000, message: 'tool failure' } }) + '\\n');
      return;
    }
    process.stdout.write(JSON.stringify({ id: message.id, jsonrpc: '2.0', result: { content: [{ type: 'text', text: 'echo:' + message.params.arguments.message }] } }) + '\\n');
  }
});
`;

test('mcp stdio discovery initializes a server and returns its tools', async () => {
  const previousAllowlist = process.env.AGENT_RELAY_MCP_ALLOWED_COMMANDS;
  process.env.AGENT_RELAY_MCP_ALLOWED_COMMANDS = process.execPath;
  try {
    const tools = await discoverMcpTools({
      transport: 'stdio',
      command: process.execPath,
      args: ['-e', fakeServerCode],
      enabledTools: [],
      discoveredTools: [],
    });

    assert.deepEqual(tools, [
      {
        name: 'echo',
        description: 'Echo a message',
        inputSchema: { type: 'object' },
      },
    ]);
  } finally {
    if (previousAllowlist === undefined) {
      delete process.env.AGENT_RELAY_MCP_ALLOWED_COMMANDS;
    } else {
      process.env.AGENT_RELAY_MCP_ALLOWED_COMMANDS = previousAllowlist;
    }
  }
});

test('mcp stdio tool call returns the server result', async () => {
  const previousAllowlist = process.env.AGENT_RELAY_MCP_ALLOWED_COMMANDS;
  process.env.AGENT_RELAY_MCP_ALLOWED_COMMANDS = process.execPath;
  try {
    const result = await callMcpTool(
      {
        transport: 'stdio',
        command: process.execPath,
        args: ['-e', fakeServerCode],
        enabledTools: ['echo'],
        discoveredTools: [],
      },
      'echo',
      { message: 'hello' },
    );

    assert.deepEqual(result, {
      content: [{ type: 'text', text: 'echo:hello' }],
    });
  } finally {
    if (previousAllowlist === undefined) {
      delete process.env.AGENT_RELAY_MCP_ALLOWED_COMMANDS;
    } else {
      process.env.AGENT_RELAY_MCP_ALLOWED_COMMANDS = previousAllowlist;
    }
  }
});

test('mcp stdio tool call surfaces JSON-RPC errors', async () => {
  const previousAllowlist = process.env.AGENT_RELAY_MCP_ALLOWED_COMMANDS;
  process.env.AGENT_RELAY_MCP_ALLOWED_COMMANDS = process.execPath;
  try {
    await assert.rejects(
      callMcpTool(
        {
          transport: 'stdio',
          command: process.execPath,
          args: ['-e', fakeServerCode],
          enabledTools: ['fail'],
          discoveredTools: [],
        },
        'fail',
        {},
      ),
      /tool failure/,
    );
  } finally {
    if (previousAllowlist === undefined) {
      delete process.env.AGENT_RELAY_MCP_ALLOWED_COMMANDS;
    } else {
      process.env.AGENT_RELAY_MCP_ALLOWED_COMMANDS = previousAllowlist;
    }
  }
});

test('mcp commands are restricted to the configured allowlist', () => {
  assert.equal(isMcpCommandAllowed('node'), true);
  assert.equal(isMcpCommandAllowed('sh'), false);
});

test('MCP shutdown forces a server that ignores SIGTERM to exit', { timeout: 5000 }, async () => {
  const previous = process.env.AGENT_RELAY_MCP_ALLOWED_COMMANDS;
  process.env.AGENT_RELAY_MCP_ALLOWED_COMMANDS = process.execPath;
  try {
    const tools = await discoverMcpTools({ transport: 'stdio', command: process.execPath,
      args: ['-e', `process.on('SIGTERM', () => {}); ${fakeServerCode}`], enabledTools: [], discoveredTools: [] });
    assert.equal(tools[0]?.name, 'echo');
  } finally {
    if (previous === undefined) delete process.env.AGENT_RELAY_MCP_ALLOWED_COMMANDS;
    else process.env.AGENT_RELAY_MCP_ALLOWED_COMMANDS = previous;
  }
});

test('MCP process spawn failure rejects promptly', { timeout: 3000 }, async () => {
  const previous = process.env.AGENT_RELAY_MCP_ALLOWED_COMMANDS;
  process.env.AGENT_RELAY_MCP_ALLOWED_COMMANDS = '/missing/relay-mcp';
  try {
    await assert.rejects(discoverMcpTools({ transport: 'stdio', command: '/missing/relay-mcp',
      args: [], enabledTools: [], discoveredTools: [] }), /ENOENT/);
  } finally {
    if (previous === undefined) delete process.env.AGENT_RELAY_MCP_ALLOWED_COMMANDS;
    else process.env.AGENT_RELAY_MCP_ALLOWED_COMMANDS = previous;
  }
});
