import type { AgentRelayState, PublicCapability } from '@agent-relay/core';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
}

export type PublicAgentRelayState = Omit<AgentRelayState, 'users' | 'capabilities'> & {
  users: PublicUser[];
  capabilities: PublicCapability[];
};
