import { randomUUID } from 'node:crypto';
import type { AgentRelayState, ConversationRequest, ConversationStatus, RuntimeName } from '@agent-relay/core';
import { canOperate, getWorkspaceContext, getWorkspaceMembership } from './authorization';
import { finishRun, startRun } from './state';

export function appendConversationRequest(state: AgentRelayState, input: {
  topicId: string; userId: string; clientId: string; content: string; runtime: RuntimeName;
}): ConversationRequest {
  const requests = state.conversationRequests ??= [];
  const messages = state.messages ??= [];
  const previous = requests.find((item) => item.userId === input.userId && item.clientId === input.clientId);
  if (previous) {
    const message = messages.find((item) => item.requestId === previous.id && item.role === 'user');
    if (previous.topicId !== input.topicId || previous.runtime !== input.runtime || message?.content !== input.content) {
      throw new Error('request_conflict');
    }
    return previous;
  }
  if (requests.filter((item) => item.topicId === input.topicId && item.status === 'queued').length >= 30) {
    throw new Error('conversation_queue_full');
  }
  const request: ConversationRequest = { id: randomUUID(), topicId: input.topicId, userId: input.userId,
    clientId: input.clientId, runtime: input.runtime, status: 'queued', createdAt: new Date().toISOString() };
  requests.push(request);
  messages.push({ id: randomUUID(), topicId: input.topicId, requestId: request.id, role: 'user', userId: input.userId,
    content: input.content, createdAt: request.createdAt },
  { id: randomUUID(), topicId: input.topicId, requestId: request.id, role: 'assistant', content: '', createdAt: request.createdAt });
  return request;
}

export function beginConversationRequest(state: AgentRelayState, requestId: string) {
  const request = state.conversationRequests?.find((item) => item.id === requestId);
  if (!request || request.status !== 'queued') return;
  const topic = state.topics.find((item) => item.id === request.topicId);
  const project = state.projects.find((item) => item.id === topic?.projectId);
  const member = getWorkspaceMembership(state, request.userId, project?.workspaceId);
  if (!project || !topic || !member || !canOperate(member.role) ||
      !getWorkspaceContext(state, member).topicIds.has(topic.id) ||
      !state.agents.some((item) => item.id === topic.agentProfileId && item.workspaceId === project.workspaceId)) {
    request.status = 'failed';
    request.error = 'conversation_access_revoked';
    return;
  }
  if (topic.conversationPaused || state.runs.some((run) => run.topicId === topic.id && ['queued', 'running', 'waiting'].includes(run.status))) return;
  const run = startRun(state, { topicId: topic.id, runtime: request.runtime, startedBy: request.userId });
  run.agentSnapshot = structuredClone(state.agents.find((item) => item.id === topic.agentProfileId));
  request.status = 'running';
  request.runId = run.id;
  return run;
}

export function completeConversationRequest(state: AgentRelayState, requestId: string,
  status: Extract<ConversationStatus, 'succeeded' | 'failed' | 'stopped'>, output?: string, error?: string) {
  const request = state.conversationRequests?.find((item) => item.id === requestId);
  if (!request || request.status !== 'running') return;
  request.status = status;
  request.error = error;
  const reply = state.messages?.find((item) => item.requestId === requestId && item.role === 'assistant');
  if (reply && output !== undefined) reply.content = output;
  if (request.runId) finishRun(state, request.runId, status, error ?? `Conversation request ${status}`);
}

export function buildConversationHistory(state: AgentRelayState, requestId: string) {
  const request = state.conversationRequests?.find((item) => item.id === requestId);
  if (!request) return { text: '', truncated: false };
  const before = state.conversationRequests!.slice(0, state.conversationRequests!.indexOf(request));
  const completed = before.filter((item) => item.topicId === request.topicId && item.status === 'succeeded');
  const turns = completed.map((item) => (state.messages ?? [])
    .filter((message) => message.requestId === item.id && message.content)
    .map((message) => JSON.stringify({ role: message.role, author: message.userId, content: message.content })).join('\n'));
  const selected: string[] = [];
  let size = 0;
  for (const turn of turns.slice().reverse()) {
    if (selected.length >= 20 || size + turn.length + 1 > 24000) break;
    selected.unshift(turn);
    size += turn.length + 1;
  }
  return { text: selected.join('\n'), truncated: selected.length < turns.length };
}

export function recoverConversations(state: AgentRelayState) {
  let changed = false;
  for (const request of state.conversationRequests ?? []) {
    const pending = request.status === 'running' || request.status === 'queued';
    if (request.status === 'running') {
      completeConversationRequest(state, request.id, 'failed', undefined, 'Runtime interrupted by API restart');
      changed = true;
    }
    if (pending) {
      const topic = state.topics.find((item) => item.id === request.topicId);
      if (topic && !topic.conversationPaused) { topic.conversationPaused = true; changed = true; }
    }
  }
  return changed;
}
