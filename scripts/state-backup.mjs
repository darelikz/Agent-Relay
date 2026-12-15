import { createHash, randomUUID } from 'node:crypto';
import { readFile, writeFile, rename, rm, mkdir } from 'node:fs/promises';
import path from 'node:path';

const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const fields = {
  users: ['name', 'email', 'passwordHash'],
  sessions: ['userId', 'tokenHash', 'createdAt', 'expiresAt'],
  workspaces: ['name', 'createdAt'], workspaceMembers: ['workspaceId', 'userId', 'role'],
  projects: ['workspaceId', 'name'], agents: ['workspaceId', 'name', 'model', 'prompt', 'memoryPolicy'],
  topics: ['projectId', 'title', 'agentProfileId', 'operatorUserId'],
  runs: ['topicId', 'agentProfileId', 'status', 'runtime', 'startedBy', 'startedAt'],
  events: ['topicId', 'type', 'content', 'createdAt'], artifacts: ['topicId', 'runId', 'name', 'content', 'createdAt'],
  handoffs: ['topicId', 'fromUserId', 'toUserId'], memories: ['workspaceId', 'title', 'content'],
  capabilities: ['workspaceId', 'kind', 'name'], workspaceInvites: ['workspaceId', 'role', 'tokenHash', 'expiresAt'],
  mcpToolCalls: ['workspaceId', 'topicId', 'capabilityId', 'toolName', 'status'],
  auditLogs: ['workspaceId', 'actorUserId', 'action', 'targetId', 'createdAt', 'outcome'],
  messages: ['topicId', 'requestId', 'role', 'content', 'createdAt'],
  conversationRequests: ['clientId', 'topicId', 'userId', 'runtime', 'status', 'createdAt'],
};
export function validateState(state) {
  if (!state || typeof state !== 'object' || Array.isArray(state)) throw new Error('Invalid state');
  for (const key of ['users', 'sessions', 'workspaces', 'workspaceMembers', 'projects', 'agents', 'topics', 'runs', 'events', 'artifacts', 'handoffs', 'memories']) {
    if (!Array.isArray(state[key])) throw new Error(`Invalid state collection: ${key}`);
    if (state[key].some((item) => !item || typeof item !== 'object' || typeof item.id !== 'string')) throw new Error(`Invalid ${key} records`);
  }
  for (const [key, required] of Object.entries(fields)) {
    if (state[key] === undefined && ['capabilities', 'workspaceInvites', 'mcpToolCalls', 'auditLogs', 'messages', 'conversationRequests'].includes(key)) continue;
    if (!Array.isArray(state[key]) || state[key].some((item) => !item || typeof item.id !== 'string' || required.some((field) => typeof item[field] !== 'string'))) {
      throw new Error(`Invalid ${key} fields`);
    }
  }
  if (state.runs.some((run) => !['queued', 'running', 'waiting', 'succeeded', 'failed', 'stopped'].includes(run.status))) throw new Error('Invalid runs status');
  if (state.workspaceMembers.some((member) => !['owner', 'admin', 'member', 'viewer'].includes(member.role))) throw new Error('Invalid workspaceMembers role');
  if ((state.messages ?? []).some((item) => !['user', 'assistant'].includes(item.role))) throw new Error('Invalid message role');
  if ((state.conversationRequests ?? []).some((item) => !['queued', 'running', 'succeeded', 'failed', 'cancelled', 'stopped'].includes(item.status))) throw new Error('Invalid conversation status');
}
export async function backupState(stateFile, outputFile) {
  const state = JSON.parse(await readFile(stateFile, 'utf8'));
  validateState(state);
  const record = { format: 'agent-relay-backup', version: 1, createdAt: new Date().toISOString(), checksum: digest(state), state };
  await mkdir(path.dirname(outputFile), { recursive: true });
  await writeFile(outputFile, JSON.stringify(record, null, 2), { mode: 0o600, flag: 'wx' });
  return record;
}
export async function restoreState(backupFile, stateFile) {
  const record = JSON.parse(await readFile(backupFile, 'utf8'));
  if (record.format !== 'agent-relay-backup' || record.version !== 1 || digest(record.state) !== record.checksum) throw new Error('Invalid backup format/version/checksum');
  validateState(record.state);
  const lockFile = `${stateFile}.lock`;
  await mkdir(path.dirname(stateFile), { recursive: true });
  await writeFile(lockFile, String(process.pid), { flag: 'wx', mode: 0o600 });
  const temporary = `${stateFile}.${randomUUID()}.restore`;
  try {
    await writeFile(temporary, JSON.stringify(record.state, null, 2), { mode: 0o600 });
    await rename(temporary, stateFile);
  } finally {
    await rm(temporary, { force: true });
    await rm(lockFile, { force: true });
  }
}
