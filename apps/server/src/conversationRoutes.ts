import type { AgentRelayState, User, RuntimeName } from '@agent-relay/core';
import { canOperate, getWorkspaceMembership, getWorkspaceContext } from './authorization';
import { appendConversationRequest, completeConversationRequest } from './conversation';
import type { ConversationService } from './conversationService';

interface RouteResult { status: number; body: unknown }
const text = (body: Record<string, unknown>, key: string) => typeof body[key] === 'string' ? body[key] as string : '';

export async function conversationRoute(pathname: string, body: Record<string, unknown>, user: User | null,
  state: AgentRelayState, commit: (state: AgentRelayState) => Promise<void>, service: ConversationService): Promise<RouteResult> {
  if (!user) return { status: 401, body: { error: 'unauthenticated' } };
  if (!text(body, 'workspaceId')) return { status: 422, body: { error: 'invalid_conversation_message' } };
  const member = getWorkspaceMembership(state, user.id, text(body, 'workspaceId'));
  if (!member || !canOperate(member.role)) return { status: 403, body: { error: 'forbidden' } };
  const context = getWorkspaceContext(state, member);
  const topic = state.topics.find((item) => item.id === text(body, 'topicId') && context.topicIds.has(item.id));
  if (!topic) return { status: 404, body: { error: 'topic_not_found' } };
  if (pathname === '/api/conversation/send') {
    const content = text(body, 'content');
    const clientId = text(body, 'clientId');
    const runtime = text(body, 'runtime') as RuntimeName;
    if (!content.trim() || content.length > 20000 || !clientId || clientId.length > 100 ||
        !['codex', 'opencode', 'claude-code', 'codebuddy'].includes(runtime)) {
      return { status: 422, body: { error: 'invalid_conversation_message' } };
    }
    try {
      const request = appendConversationRequest(state, { topicId: topic.id, userId: user.id, content, clientId, runtime });
      await commit(state);
      service.kick(topic.id);
      return { status: 201, body: request };
    } catch (error) {
      if (error instanceof Error && ['request_conflict', 'conversation_queue_full'].includes(error.message)) {
        return { status: 409, body: { error: error.message } };
      }
      throw error;
    }
  }
  if (pathname === '/api/conversation/resume') {
    topic.conversationPaused = false;
    await commit(state);
    service.kick(topic.id);
    return { status: 200, body: { resumed: true } };
  }
  const request = state.conversationRequests?.find((item) => item.id === text(body, 'requestId') && item.topicId === topic.id);
  if (!request) return { status: 404, body: { error: 'conversation_request_not_found' } };
  if (pathname === '/api/conversation/cancel') {
    if (request.userId !== user.id) return { status: 403, body: { error: 'forbidden' } };
    if (request.status !== 'queued') return { status: 409, body: { error: 'conversation_request_not_queued' } };
    request.status = 'cancelled';
    await commit(state);
    return { status: 200, body: request };
  }
  if (request.userId !== user.id && member.role !== 'owner' && member.role !== 'admin') {
    return { status: 403, body: { error: 'forbidden' } };
  }
  if (request.status !== 'running') return { status: 200, body: request };
  topic.conversationPaused = true;
  completeConversationRequest(state, request.id, 'stopped', undefined, 'Stopped by user; queue paused');
  await commit(state);
  await service.stopHandle(request.id);
  return { status: 200, body: request };
}
