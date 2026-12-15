import type { AgentRelayState } from '@agent-relay/core';
import { initialState } from '../state';

// Domain tests explicitly opt into resources; application startup stays empty.
export const fixtureState: AgentRelayState = {
  ...structuredClone(initialState),
  workspaces: [{ id: 'ws_demo', name: 'Fixture Workspace', createdAt: new Date().toISOString() }],
  projects: [{ id: 'project_demo', workspaceId: 'ws_demo', name: 'Fixture Project' }],
  agents: [{ id: 'agent_default', workspaceId: 'ws_demo', name: 'Fixture Agent',
    description: 'Test fixture', model: 'gpt-5', prompt: 'You are a helpful agent.',
    skills: [], plugins: [], mcp: [], memoryPolicy: 'workspace' }],
};
