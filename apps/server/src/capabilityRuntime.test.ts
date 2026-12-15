import { fixtureState as initialState } from './fixtures/state';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildRuntimePrompt,
  prepareRuntimeExecution,
  selectTeamMemories,
} from './capabilityRuntime';
import {
  createAgent,
  createCapability,
  createTopic,
  reviewMemory,
  saveMemory,
} from './state';

test('runtime prompt includes agent instructions and configured capabilities', () => {
  const prompt = buildRuntimePrompt({
    agentDescription: 'Handles customer delivery documents.',
    agentName: 'Delivery Agent',
    agentPrompt: 'You are a careful delivery agent.',
    capabilities: [
      {
        kind: 'skill',
        name: 'Delivery Style',
        description: 'Use the customer delivery format.',
        instructions: 'Always finish with the next action.',
      },
      {
        kind: 'mcp',
        name: 'Docs MCP',
        description: 'Reads the customer document repository.',
      },
    ],
    memories: [],
    taskPrompt: 'Summarize the delivery checklist.',
  });

  assert.equal(prompt.includes('You are a careful delivery agent.'), true);
  assert.equal(prompt.includes('Skill Delivery Agent capability: Delivery Style'), false);
  assert.equal(prompt.includes('Skill Delivery Style: Use the customer delivery format.'), true);
  assert.equal(prompt.includes('Always finish with the next action.'), true);
  assert.equal(prompt.includes('MCP Docs MCP: Reads the customer document repository.'), true);
  assert.equal(prompt.includes('Summarize the delivery checklist.'), true);
});

test('runtime execution plan resolves agent, model, capabilities, and event', () => {
  const state = structuredClone(initialState);
  const skill = createCapability(state, {
    workspaceId: 'ws_demo',
    kind: 'skill',
    name: 'Delivery Style',
    description: 'Use the customer delivery format.',
    config: {
      instructions: 'Always finish with the next action.',
    },
  });
  const mcp = createCapability(state, {
    workspaceId: 'ws_demo',
    kind: 'mcp',
    name: 'Docs MCP',
    description: 'Reads the customer document repository.',
    config: {
      mcp: {
        transport: 'stdio',
        command: 'node',
        args: ['docs-server.js'],
        enabledTools: ['search_docs'],
        discoveredTools: [{ name: 'search_docs', description: 'Search delivery documents' }],
      },
    },
  });
  const agent = createAgent(state, {
    workspaceId: 'ws_demo',
    name: 'Delivery Agent',
    description: 'Handles customer delivery documents.',
    model: 'deepseek-v4.1-flash',
    prompt: 'You are a careful delivery agent.',
    memoryPolicy: 'workspace',
    skills: [skill!.id],
    mcp: [mcp!.id],
  });
  const topic = createTopic(state, {
    projectId: 'project_demo',
    title: 'Delivery checklist',
    agentProfileId: agent!.id,
    operatorUserId: 'user_a',
    observerUserIds: ['user_b'],
  });

  const plan = prepareRuntimeExecution(state, {
    topic,
    taskPrompt: 'Summarize the delivery checklist.',
    runId: 'run_test',
  });

  assert.equal(plan?.agentProfileId, agent?.id);
  assert.equal(plan?.model, 'deepseek-v4.1-flash');
  assert.equal(plan?.capabilities.length, 2);
  assert.equal(plan?.prompt.includes('deepseek-v4.1-flash'), false);
  assert.equal(plan?.activationEvent?.type, 'capability_activated');
  assert.equal(plan?.activationEvent?.content.includes('Skill Delivery Style'), true);
  assert.equal(plan?.activationEvent?.content.includes('MCP Docs MCP'), true);
  assert.equal(plan?.prompt.includes('search_docs'), true);
  assert.equal(plan?.prompt.includes('Always finish with the next action.'), true);
});

test('published team memories are injected by the agent memory policy', () => {
  const state = structuredClone(initialState);
  const topic = createTopic(state, {
    projectId: 'project_demo',
    title: 'Delivery follow-up',
    agentProfileId: 'agent_default',
    operatorUserId: 'user_a',
    observerUserIds: ['user_b'],
  });

  const savePublished = (title: string, content: string, visibility: 'workspace' | 'project') => {
    const memory = saveMemory(state, {
      workspaceId: 'ws_demo',
      topicId: topic.id,
      title,
      content,
      createdBy: 'user_b',
      tags: ['delivery'],
      visibility,
    });
    reviewMemory(state, {
      workspaceId: 'ws_demo',
      memoryId: memory.id,
      reviewedBy: 'user_a',
      approve: true,
    });
    return memory;
  };

  const workspaceMemory = savePublished(
    'Customer tone',
    'Use concise, direct language.',
    'workspace',
  );
  const projectMemory = savePublished(
    'Delivery preference',
    'Always end with the next action.',
    'project',
  );
  const draft = saveMemory(state, {
    workspaceId: 'ws_demo',
    topicId: topic.id,
    title: 'Draft only',
    content: 'This must not be injected.',
    createdBy: 'user_b',
    visibility: 'workspace',
  });
  state.agents[0].memoryPolicy = 'project';

  const selected = selectTeamMemories(state, {
    agent: state.agents[0],
    topic,
  });
  assert.equal(selected.length, 2);
  assert.equal(selected.some((memory) => memory.title === 'Delivery preference'), true);
  assert.equal(selected.some((memory) => memory.title === 'Customer tone'), true);
  assert.equal(selected.some((memory) => memory.id === draft.id), false);

  const projectPlan = prepareRuntimeExecution(state, {
    topic,
    taskPrompt: 'Continue the delivery.',
    runId: 'run_memory_project',
  });
  assert.equal(projectPlan?.prompt.includes('<team-memory>'), true);
  assert.equal(projectPlan?.prompt.includes(workspaceMemory.content), true);
  assert.equal(projectPlan?.prompt.includes(projectMemory.content), true);
  assert.equal(projectPlan?.prompt.includes(draft.content), false);
  assert.equal(projectPlan?.memoryActivationEvent?.type, 'memory_injected');

  state.agents[0].memoryPolicy = 'workspace';
  const workspacePlan = prepareRuntimeExecution(state, {
    topic,
    taskPrompt: 'Continue the delivery.',
    runId: 'run_memory_workspace',
  });
  assert.equal(workspacePlan?.prompt.includes(workspaceMemory.content), true);
  assert.equal(workspacePlan?.prompt.includes(projectMemory.content), false);

  state.agents[0].memoryPolicy = 'topic';
  const topicPlan = prepareRuntimeExecution(state, {
    topic,
    taskPrompt: 'Continue the delivery.',
    runId: 'run_memory_topic',
  });
  assert.equal(topicPlan?.memories.length, 2);
});

test('runtime execution plan omits the capability event when no capability is bound', () => {
  const state = structuredClone(initialState);
  const topic = createTopic(state, {
    projectId: 'project_demo',
    title: 'Plain task',
    agentProfileId: 'agent_default',
    operatorUserId: 'user_a',
    observerUserIds: ['user_b'],
  });

  const plan = prepareRuntimeExecution(state, {
    topic,
    taskPrompt: 'Continue the task.',
    runId: 'run_plain',
  });

  assert.deepEqual(plan?.capabilities, []);
  assert.equal(plan?.activationEvent, null);
  assert.equal(plan?.prompt.includes('You are a helpful agent.'), true);
});

test('legacy plugin records stay persisted but are not injected into runtime execution', () => {
  const state = structuredClone(initialState);
  state.capabilities.push({ id: 'old-plugin', workspaceId: 'ws_demo', kind: 'plugin',
    name: 'Legacy plugin', description: 'Must not be injected', config: { instructions: 'LEGACY_PLUGIN_SECRET' } });
  state.agents[0]!.plugins = ['old-plugin'];
  const topic = createTopic(state, { projectId: 'project_demo', title: 'Legacy compatibility',
    agentProfileId: 'agent_default', operatorUserId: 'user_a', observerUserIds: [] });
  const plan = prepareRuntimeExecution(state, { topic, taskPrompt: 'Continue', runId: 'legacy-run' });
  assert.deepEqual(plan?.capabilities, []);
  assert.equal(plan?.prompt.includes('LEGACY_PLUGIN_SECRET'), false);
  assert.equal(plan?.activationEvent, null);
  assert.equal(state.capabilities[0]?.kind, 'plugin');
  assert.deepEqual(state.agents[0]?.plugins, ['old-plugin']);
});
