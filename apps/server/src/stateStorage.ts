import { mkdir, readFile, rename, writeFile, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AgentRelayState } from '@agent-relay/core';
import { initialState } from './state';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)),
  process.env.AGENT_RELAY_BUNDLED === '1' ? '..' : '../../..');
const defaultStateFile = path.join(projectRoot, '.data/state.json');

export const getStateFile = () =>
  process.env.AGENT_RELAY_STATE_FILE
    ? path.resolve(projectRoot, process.env.AGENT_RELAY_STATE_FILE)
    : defaultStateFile;

export async function loadState(filePath = getStateFile()): Promise<AgentRelayState> {
  try {
    const content = await readFile(filePath, 'utf8');
    const parsed = JSON.parse(content) as AgentRelayState;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.users) ||
        !Array.isArray(parsed.workspaces) || !Array.isArray(parsed.runs)) {
      throw new Error('invalid_state_file');
    }
    if ((parsed.messages !== undefined && !Array.isArray(parsed.messages)) ||
        (parsed.conversationRequests !== undefined && !Array.isArray(parsed.conversationRequests))) {
      throw new Error('invalid_conversation_state');
    }
    if ((parsed.messages ?? []).some((message) => !message || typeof message.id !== 'string' ||
        typeof message.topicId !== 'string' || typeof message.requestId !== 'string' || typeof message.content !== 'string' ||
        typeof message.createdAt !== 'string' || !['user', 'assistant'].includes(message.role)) ||
        (parsed.conversationRequests ?? []).some((request) => !request || typeof request.id !== 'string' ||
          typeof request.clientId !== 'string' || typeof request.topicId !== 'string' || typeof request.userId !== 'string' ||
          typeof request.createdAt !== 'string' || !['codex', 'opencode', 'claude-code', 'codebuddy'].includes(request.runtime) ||
          !['queued', 'running', 'succeeded', 'failed', 'cancelled', 'stopped'].includes(request.status))) {
      throw new Error('invalid_conversation_state');
    }
    return {
      ...structuredClone(initialState),
      ...parsed,
      workspaceInvites: parsed.workspaceInvites ?? [],
      capabilities: parsed.capabilities ?? [],
      mcpToolCalls: parsed.mcpToolCalls ?? [],
      messages: parsed.messages ?? [],
      conversationRequests: parsed.conversationRequests ?? [],
      memories: (parsed.memories ?? []).map((memory) => ({
        ...memory,
        status: memory.status ?? 'published',
        tags: memory.tags ?? [],
        visibility: memory.visibility ?? 'workspace',
        createdBy: memory.createdBy ?? 'legacy-user',
        createdAt: memory.createdAt ?? new Date().toISOString(),
      })),
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return structuredClone(initialState);
    }
    throw error;
  }
}

export async function saveState(
  state: AgentRelayState,
  filePath = getStateFile(),
): Promise<void> {
  const directory = path.dirname(filePath);
  await mkdir(directory, { recursive: true });
  const temporaryFile = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporaryFile, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
    await rename(temporaryFile, filePath);
  } finally {
    await rm(temporaryFile, { force: true });
  }
}
