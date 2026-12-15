import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { realAcceptance, saveResult } from './real-acceptance.mjs';

const require = createRequire(import.meta.url);
const context = await realAcceptance('real-mcp');
try {
  const packageFile = require.resolve('@modelcontextprotocol/server-filesystem/package.json');
  const packageData = JSON.parse(await readFile(packageFile, 'utf8'));
  const entry = path.resolve(path.dirname(packageFile), typeof packageData.bin === 'string' ? packageData.bin : Object.values(packageData.bin)[0]);
  const file = path.join(context.output, 'probe.txt');
  await writeFile(file, 'RELAY_REAL_MCP_OK');
  const agent = await context.post('/api/agent', { name: 'MCP agent', model: 'default', memoryPolicy: 'workspace' });
  const topic = await context.post('/api/topic', { title: 'Real MCP', projectId: context.projectId, agentProfileId: agent.id });
  const capability = await context.post('/api/capability', { name: 'Filesystem acceptance', kind: 'mcp', description: 'Read acceptance fixture only', command: 'node', args: [entry, context.output] });
  await context.post('/api/capability/mcp/discover', { capabilityId: capability.id });
  const offer = await context.post('/api/handoff', { topicId: topic.id, toUserId: context.users.member.id });
  await context.post('/api/handoff/accept', { handoffId: offer.id }, context.users.member);
  const state = await context.get(`/api/state?workspaceId=${context.workspaceId}`);
  const tools = state.capabilities.find((item) => item.id === capability.id).config.mcp.discoveredTools;
  const toolName = tools.some((tool) => tool.name === 'read_text_file') ? 'read_text_file' : 'read_file';
  const call = await context.post('/api/capability/mcp/tool-call', { capabilityId: capability.id, topicId: topic.id, toolName, arguments: { path: file } }, context.users.member);
  await assert.rejects(context.post('/api/capability/mcp/tool-call/approve', { requestId: call.id }, context.users.member), /403/);
  await context.post('/api/capability/mcp/tool-call/approve', { requestId: call.id });
  const result = await context.post('/api/capability/mcp/tool-call/execute', { requestId: call.id });
  assert.equal(result.status, 'succeeded');
  assert.ok(result.result.includes('RELAY_REAL_MCP_OK'));
  const rejected = await context.post('/api/capability/mcp/tool-call', { capabilityId: capability.id, topicId: topic.id, toolName, arguments: { path: file } }, context.users.member);
  await context.post('/api/capability/mcp/tool-call/reject', { requestId: rejected.id });
  await assert.rejects(context.post('/api/capability/mcp/tool-call/execute', { requestId: rejected.id }), /409/);
  await saveResult(context, { status: 'passed', package: packageData.name, version: packageData.version, tools, result });
  console.log('[real-mcp] PASS', context.output);
} catch (error) { await saveResult(context, { status: 'failed', error: String(error) }); throw error; }
finally { await context.server.stop(); }
