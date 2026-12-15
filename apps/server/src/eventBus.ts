export type StateUpdateListener = () => void;

const listeners = new Map<StateUpdateListener, string | undefined>();

export const subscribeStateUpdates = (listener: StateUpdateListener, workspaceId?: string): (() => void) => {
  listeners.set(listener, workspaceId);
  return () => {
    listeners.delete(listener);
  };
};

export const publishStateUpdate = (workspaceId?: string): void => {
  for (const [listener, scope] of [...listeners]) {
    if (!scope || workspaceId === scope || workspaceId === undefined) {
      try { listener(); } catch (error) { console.error('[agent-relay] Event notification failed', String(error)); }
    }
  }
};
