import { spawn } from 'node:child_process';
import readline from 'node:readline';
import type {
  RuntimeAdapter,
  RuntimeEvent,
  RuntimeHandle,
  RuntimeName,
  RuntimeStartInput,
} from '@agent-relay/core';

type IteratorResultValue<T> = IteratorResult<T, void>;

class AsyncEventQueue {
  private values: RuntimeEvent[] = [];
  private resolvers: Array<(value: IteratorResultValue<RuntimeEvent>) => void> = [];
  private ended = false;

  push(value: RuntimeEvent) {
    if (this.ended) return;
    const resolver = this.resolvers.shift();
    if (resolver) {
      resolver({ value, done: false });
      return;
    }
    this.values.push(value);
  }

  end() {
    this.ended = true;
    for (const resolver of this.resolvers.splice(0)) {
      resolver({ value: undefined, done: true });
    }
  }

  [Symbol.asyncIterator]() {
    return this;
  }

  next(): Promise<IteratorResultValue<RuntimeEvent>> {
    if (this.values.length > 0) {
      const value = this.values.shift();
      if (value === undefined) {
        return Promise.resolve({ value: undefined, done: true });
      }
      return Promise.resolve({ value, done: false });
    }
    if (this.ended) {
      return Promise.resolve({ value: undefined, done: true });
    }
    return new Promise((resolve) => {
      this.resolvers.push(resolve);
    });
  }
}

export interface SpawnAdapterConfig {
  readonly name: RuntimeName;
  readonly command: string;
  buildArgs(input: RuntimeStartInput): string[];
  formatLine(line: string): string;
  readonly env?: NodeJS.ProcessEnv;
  readonly timeoutMs?: number;
  readonly stopGraceMs?: number;
}

export function createSpawnAdapter(config: SpawnAdapterConfig): RuntimeAdapter {
  return {
    name: config.name,
    start: async (input: RuntimeStartInput) => {
      const args = config.buildArgs(input);
      const child = spawn(config.command, args, {
        cwd: input.cwd,
        env: config.env ?? process.env,
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: process.platform !== 'win32',
      });

      const queue = new AsyncEventQueue();
      const runId = `run_${Date.now()}`;
      const at = () => new Date().toISOString();
      let timeoutHandle: NodeJS.Timeout | undefined;
      let forceHandle: NodeJS.Timeout | undefined;
      let closed = false;
      let stopping = false;
      const clearTimer = () => {
        if (timeoutHandle !== undefined) clearTimeout(timeoutHandle);
        if (forceHandle !== undefined) clearTimeout(forceHandle);
        timeoutHandle = undefined;
      };
      const signal = (value: NodeJS.Signals) => {
        try {
          if (process.platform !== 'win32' && child.pid) process.kill(-child.pid, value);
          else child.kill(value);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error;
        }
      };
      const terminate = () => {
        if (closed || stopping) return;
        stopping = true;
        signal('SIGTERM');
        forceHandle = setTimeout(() => signal('SIGKILL'), config.stopGraceMs ?? 1500);
      };

      if (child.stdout) {
        const rl = readline.createInterface({ input: child.stdout });
        rl.on('line', (line) => {
          queue.push({
            type: 'log',
            level: 'info',
            message: config.formatLine(line),
            raw: line,
            at: at(),
          });
        });
      }

      if (child.stderr) {
        const rl = readline.createInterface({ input: child.stderr });
        rl.on('line', (line) => {
          queue.push({
            type: 'log',
            level: 'error',
            message: `[${config.name}] ${line}`,
            at: at(),
          });
        });
      }

      child.on('error', (error) => {
        queue.push({
          type: 'log',
          level: 'error',
          message: `[${config.name}] process error: ${error.message}`,
          at: at(),
        });
      });

      child.on('close', (code) => {
        closed = true;
        clearTimer();
        queue.push({ type: 'completed', exitCode: code, at: at() });
        queue.end();
      });

      if (config.timeoutMs !== undefined && config.timeoutMs > 0) {
        timeoutHandle = setTimeout(() => {
          if (child.exitCode !== null || child.signalCode !== null) return;
          queue.push({
            type: 'log',
            level: 'error',
            message: `[${config.name}] runtime timeout after ${config.timeoutMs}ms`,
            at: at(),
          });
          terminate();
        }, config.timeoutMs);
        timeoutHandle.unref?.();
      }

      const handle: RuntimeHandle = {
        runId,
        stop: () =>
          new Promise((resolve) => {
            if (timeoutHandle !== undefined) clearTimeout(timeoutHandle);
            timeoutHandle = undefined;
            if (closed) {
              resolve();
              return;
            }
            child.once('close', () => resolve());
            terminate();
          }),
        stream: async function* () {
          for await (const event of queue) {
            yield event;
          }
        },
      };

      return handle;
    },
  };
}
