import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import type { AgentRelayState } from '@agent-relay/core';
import { initialState } from './state';
import { loadState, saveState } from './stateStorage';

test('conversation state survives save/load and malformed collections are rejected without overwriting', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'relay-conversation-storage-'));
  const file = path.join(directory, 'state.json');
  try {
    const state = structuredClone(initialState);
    state.messages = [{ id: 'm', topicId: 't', requestId: 'r', userId: 'u', role: 'user', content: 'Original text', createdAt: '2026-12-14T00:00:00Z' }];
    state.conversationRequests = [{ id: 'r', clientId: 'client', topicId: 't', userId: 'u', runtime: 'codex', status: 'queued', createdAt: '2026-12-14T00:00:00Z' }];
    await saveState(state, file);
    assert.deepEqual((await loadState(file)).messages, state.messages);
    assert.deepEqual((await loadState(file)).conversationRequests, state.conversationRequests);
    await writeFile(file, JSON.stringify({ ...state, messages: {} }));
    await assert.rejects(loadState(file), /invalid_conversation_state/);
    await writeFile(file, JSON.stringify({ ...state, conversationRequests: [{ ...state.conversationRequests[0], status: 'unknown' }] }));
    await assert.rejects(loadState(file), /invalid_conversation_state/);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('state persists across save and load', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'agent-relay-'));
  const stateFile = path.join(directory, 'state.json');

  try {
    const original = structuredClone(initialState);
    original.topics.push({
      id: 'topic_test',
      projectId: 'project_demo',
      title: 'Persistence test',
      agentProfileId: 'agent_default',
      operatorUserId: 'user_a',
      observerUserIds: ['user_b'],
    });

    await saveState(original, stateFile);
    const loaded = await loadState(stateFile);

    assert.equal(loaded.topics.length, 1);
    assert.equal(loaded.topics[0]?.id, 'topic_test');
    assert.equal(loaded.topics[0]?.title, 'Persistence test');
    assert.deepEqual(loaded.messages, []);
    assert.deepEqual(loaded.conversationRequests, []);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('state without workspace invites is migrated safely', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'agent-relay-'));
  const stateFile = path.join(directory, 'state.json');

  try {
    const original = structuredClone(initialState);
    delete (original as Partial<AgentRelayState>).workspaceInvites;
    await writeFile(stateFile, JSON.stringify(original), 'utf8');

    const loaded = await loadState(stateFile);
    assert.deepEqual(loaded.workspaceInvites, []);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('state without capabilities is migrated safely', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'agent-relay-'));
  const stateFile = path.join(directory, 'state.json');

  try {
    const original = structuredClone(initialState);
    delete (original as Partial<AgentRelayState>).capabilities;
    await writeFile(stateFile, JSON.stringify(original), 'utf8');

    const loaded = await loadState(stateFile);
    assert.deepEqual(loaded.capabilities, []);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('state without mcp tool calls is migrated safely', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'agent-relay-'));
  const stateFile = path.join(directory, 'state.json');

  try {
    const original = structuredClone(initialState);
    delete (original as Partial<AgentRelayState>).mcpToolCalls;
    await writeFile(stateFile, JSON.stringify(original), 'utf8');

    const loaded = await loadState(stateFile);
    assert.deepEqual(loaded.mcpToolCalls, []);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('legacy memories are migrated into reviewable team assets', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'agent-relay-'));
  const stateFile = path.join(directory, 'state.json');

  try {
    const original = structuredClone(initialState);
    delete (original as Partial<AgentRelayState>).memories;
    await writeFile(
      stateFile,
      JSON.stringify({
        ...original,
        memories: [
          {
            id: 'memory_legacy',
            workspaceId: 'ws_demo',
            topicId: 'topic_legacy',
            title: 'Legacy memory',
            content: 'Previously visible to the workspace.',
          },
        ],
      }),
      'utf8',
    );

    const loaded = await loadState(stateFile);
    assert.equal(loaded.memories[0]?.status, 'published');
    assert.equal(loaded.memories[0]?.visibility, 'workspace');
    assert.equal(loaded.memories[0]?.createdBy, 'legacy-user');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('state without mcp tool calls is migrated safely', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'agent-relay-'));
  const stateFile = path.join(directory, 'state.json');

  try {
    const original = structuredClone(initialState);
    delete (original as Partial<AgentRelayState>).mcpToolCalls;
    await writeFile(stateFile, JSON.stringify(original), 'utf8');

    const loaded = await loadState(stateFile);
    assert.deepEqual(loaded.mcpToolCalls, []);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
