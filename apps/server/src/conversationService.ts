import type { AgentRelayState, RuntimeAdapter, RuntimeHandle, RuntimeName } from '@agent-relay/core';
import { randomUUID } from 'node:crypto';
import { StateStore } from './stateCommit';
import { beginConversationRequest, buildConversationHistory, completeConversationRequest } from './conversation';
import { prepareRuntimeExecution } from './capabilityRuntime';
import { runtimeDirectory } from './runtimeStatus';
import { conversationOutput } from './conversationOutput';

export class ConversationService {
  private readonly activeTopics = new Set<string>();
  private readonly handles = new Map<string, Promise<RuntimeHandle>>();
  private closing = false;

  constructor(private readonly store: StateStore<AgentRelayState>,
    private readonly commit: (state: AgentRelayState) => Promise<void>,
    private readonly adapters: Record<RuntimeName, RuntimeAdapter>) {}

  kick(topicId: string) {
    if (this.closing || this.activeTopics.has(topicId)) return;
    this.activeTopics.add(topicId);
    let failed = false;
    // Queue acquisition happens after the submitting HTTP transaction has committed.
    void this.executeNext(topicId).catch((error) => {
      failed = true;
      console.error('[agent-relay] Conversation persistence/execution failed', topicId, String(error));
    }).finally(() => {
      this.activeTopics.delete(topicId);
      const state = this.store.snapshot();
      if (!failed && !state.topics.find((item) => item.id === topicId)?.conversationPaused &&
          !state.runs.some((run) => run.topicId === topicId && ['queued', 'running', 'waiting'].includes(run.status)) &&
          state.conversationRequests?.some((item) => item.topicId === topicId && item.status === 'queued')) this.kick(topicId);
    });
  }

  private async executeNext(topicId: string) {
    while (!this.closing) {
      const execution = await this.store.run(async (state) => {
        const topic = state.topics.find((item) => item.id === topicId);
        if (!topic || topic.conversationPaused || state.runs.some((run) => run.topicId === topicId &&
            ['queued', 'running', 'waiting'].includes(run.status))) return;
        const request = state.conversationRequests?.find((item) => item.topicId === topicId && item.status === 'queued');
        if (!request) return;
        const run = beginConversationRequest(state, request.id);
        if (!run) { await this.commit(state); return { denied: true as const }; }
        const history = buildConversationHistory(state, request.id);
        request.contextTruncated = history.truncated;
        const message = state.messages?.find((item) => item.requestId === request.id && item.role === 'user');
        const plan = prepareRuntimeExecution(state, { topic, taskPrompt: message?.content ?? '', runId: run.id,
          conversationHistory: history.text });
        if (!plan) {
          completeConversationRequest(state, request.id, 'failed', undefined, 'agent_not_found');
          await this.commit(state);
          return { denied: true as const };
        }
        if (plan.activationEvent) state.events.push(plan.activationEvent);
        if (plan.memoryActivationEvent) state.events.push(plan.memoryActivationEvent);
        await this.commit(state);
        return { denied: false as const, request: structuredClone(request), run: structuredClone(run), plan };
      });
      if (!execution) return;
      if (execution.denied) continue;
      const { request, run, plan } = execution;
      const finish = async (status: 'succeeded' | 'failed', error?: string) => this.store.run(async (state) => {
        const current = state.conversationRequests?.find((item) => item.id === request.id);
        if (current?.status !== 'running') return;
        completeConversationRequest(state, request.id, status, undefined, error);
        await this.commit(state);
      });
      try {
        const cwd = await runtimeDirectory();
        if (this.closing || this.store.snapshot().conversationRequests?.find((item) => item.id === request.id)?.status !== 'running') {
          await finish('failed', 'Execution stopped before CLI startup');
          continue;
        }
        const started = this.adapters[request.runtime].start({ cwd, model: plan.model, prompt: plan.prompt });
        this.handles.set(request.id, started);
        const handle = await started;
        // A stop may commit while a slow Adapter is still starting.
        if (this.store.snapshot().conversationRequests?.find((item) => item.id === request.id)?.status !== 'running') {
          await handle.stop();
        }
        for await (const event of handle.stream()) {
          if (event.type === 'completed') {
            const hasReply = this.store.snapshot().messages?.some((item) => item.requestId === request.id && item.role === 'assistant' && item.content.trim());
            await finish(event.exitCode === 0 && hasReply ? 'succeeded' : 'failed',
              event.exitCode === 0 ? hasReply ? undefined : 'CLI finished without assistant text' : `CLI exited with code ${event.exitCode ?? 'unknown'}`);
          }
          else if (event.type === 'log') await this.store.run(async (state) => {
            if (state.conversationRequests?.find((item) => item.id === request.id)?.status !== 'running') return;
            const reply = state.messages?.find((item) => item.requestId === request.id && item.role === 'assistant');
            const output = event.level === 'info' ? event.raw ? conversationOutput(request.runtime, event.raw)
              : { text: event.message, mode: 'append' as const } : undefined;
            if (reply && output) reply.content = output.mode === 'replace' ? output.text
              : `${reply.content}${reply.content && request.runtime !== 'claude-code' && request.runtime !== 'codebuddy' ? '\n' : ''}${output.text}`;
            state.events.push({ id: randomUUID(), topicId, runId: run.id, type: 'agent_output',
              content: event.message, createdAt: event.at });
            await this.commit(state);
          });
        }
        await finish('failed', 'CLI stream ended without a completion event');
      } catch (error) { await finish('failed', String(error)); }
      finally {
        // Persistence/iterator failures must not orphan a still-running host process.
        try { await this.stopHandle(request.id); }
        finally { this.handles.delete(request.id); }
      }
    }
  }

  async stopHandle(requestId: string) {
    const handle = await this.handles.get(requestId)?.catch(() => undefined);
    await handle?.stop();
  }

  async shutdown() {
    this.closing = true;
    const running = this.store.snapshot().conversationRequests?.filter((item) => item.status === 'running') ?? [];
    await Promise.allSettled(running.map(async ({ id: requestId }) => {
      await this.store.run(async (state) => {
        const request = state.conversationRequests?.find((item) => item.id === requestId);
        if (request?.status !== 'running') return;
        const topic = state.topics.find((item) => item.id === request.topicId);
        if (topic) topic.conversationPaused = true;
        completeConversationRequest(state, requestId, 'stopped', undefined, 'API shutting down');
        await this.commit(state);
      });
      await this.stopHandle(requestId);
    }));
  }
}
