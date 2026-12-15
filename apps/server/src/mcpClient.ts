import { spawn } from 'node:child_process';
import type { McpConfig, McpTool } from '@agent-relay/core';

interface JsonRpcResponse {
  id?: number | string;
  result?: unknown;
  error?: { code?: number; message?: string };
}

interface ToolsListResult {
  tools?: Array<{
    name?: unknown;
    description?: unknown;
    inputSchema?: Record<string, unknown>;
  }>;
}

const DISCOVERY_TIMEOUT_MS = 8_000;
const configuredToolCallTimeout = Number(
  process.env.AGENT_RELAY_MCP_TOOL_CALL_TIMEOUT_MS ?? '30000',
);
const TOOL_CALL_TIMEOUT_MS = Number.isFinite(configuredToolCallTimeout)
  ? Math.max(1_000, configuredToolCallTimeout)
  : 30_000;

interface McpSession {
  request: (method: string, params?: Record<string, unknown>) => Promise<JsonRpcResponse>;
  notify: (method: string, params?: Record<string, unknown>) => void;
}

export const isMcpCommandAllowed = (command: string): boolean => {
  const allowlist = (
    process.env.AGENT_RELAY_MCP_ALLOWED_COMMANDS ?? 'node,npx,bunx'
  )
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return allowlist.includes(command);
};

const withMcpSession = async <T>(
  config: McpConfig,
  timeoutMs: number,
  operation: (session: McpSession) => Promise<T>,
): Promise<T> => {
  if (config.transport !== 'stdio') {
    throw new Error('unsupported_mcp_transport');
  }
  if (!isMcpCommandAllowed(config.command)) {
    throw new Error('mcp_command_not_allowed');
  }

  const child = spawn(config.command, config.args, {
    cwd: process.cwd(),
    env: process.env,
    stdio: ['pipe', 'pipe', 'pipe'],
    detached: process.platform !== 'win32',
  });
  const pending = new Map<
    number,
    { resolve: (response: JsonRpcResponse) => void; reject: (error: Error) => void }
  >();
  let buffer = '';
  let nextRequestId = 1;
  let stderr = '';
  let closed = false;
  let failure: Error | undefined;
  const exited = new Promise<void>((resolve) => child.once('close', () => { closed = true; resolve(); }));

  const failPending = (error: Error) => {
    failure = error;
    for (const entry of pending.values()) {
      entry.reject(error);
    }
    pending.clear();
  };

  const send = (message: Record<string, unknown>): void => {
    child.stdin?.write(`${JSON.stringify(message)}\n`);
  };

  const request = (method: string, params?: Record<string, unknown>) => {
    if (failure || closed) return Promise.reject(failure ?? new Error('mcp_server_closed'));
    const id = nextRequestId;
    nextRequestId += 1;
    return new Promise<JsonRpcResponse>((resolve, reject) => {
      pending.set(id, { resolve, reject });
      send({ id, jsonrpc: '2.0', method, ...(params ? { params } : {}) });
    });
  };

  child.stdout?.on('data', (chunk: Buffer) => {
    buffer += chunk.toString('utf8');
    if (buffer.length > 1024 * 1024) {
      failPending(new Error('mcp_response_too_large'));
      return;
    }
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const response = JSON.parse(line) as JsonRpcResponse;
        if (typeof response.id === 'number') {
          pending.get(response.id)?.resolve(response);
          pending.delete(response.id);
        }
      } catch {
        // A server may print non-protocol lines on stdout; ignore them.
      }
    }
  });

  child.stderr?.on('data', (chunk: Buffer) => {
    stderr = `${stderr}${chunk.toString('utf8')}`.slice(-1000);
  });

  child.once('error', (error) => {
    failPending(error);
  });
  child.stdin?.on('error', (error) => failPending(error));

  child.once('exit', (code) => {
    if (pending.size > 0) {
      failPending(new Error(`mcp_server_exited_${code ?? 'unknown'}`));
    }
  });

  const signal = (value: NodeJS.Signals) => {
    try {
      if (process.platform !== 'win32' && child.pid) process.kill(-child.pid, value);
      else child.kill(value);
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error; }
  };
  const close = async () => {
    if (closed) return;
    signal('SIGTERM');
    const force = setTimeout(() => signal('SIGKILL'), 1000);
    await exited;
    clearTimeout(force);
  };

  const timeout = setTimeout(() => {
    failPending(new Error('mcp_timeout'));
    void close();
  }, timeoutMs);

  try {
    const session: McpSession = {
      request,
      notify: (method, params) => {
        send({ jsonrpc: '2.0', method, ...(params ? { params } : {}) });
      },
    };
    return await operation(session);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(stderr ? `${message}: ${stderr.trim()}` : message);
  } finally {
    clearTimeout(timeout);
    await close();
  }
};

export const discoverMcpTools = async (config: McpConfig): Promise<McpTool[]> =>
  withMcpSession(config, DISCOVERY_TIMEOUT_MS, async (session) => {
    const initialized = await session.request('initialize', {
      capabilities: {},
      clientInfo: { name: 'agent-relay', version: '0.1.0' },
      protocolVersion: '2025-06-18',
    });
    if (initialized.error) {
      throw new Error(initialized.error.message ?? 'mcp_initialize_failed');
    }

    session.notify('notifications/initialized');
    const toolsResponse = await session.request('tools/list', {});
    if (toolsResponse.error) {
      throw new Error(toolsResponse.error.message ?? 'mcp_tools_list_failed');
    }

    const result = (toolsResponse.result ?? {}) as ToolsListResult;
    return (result.tools ?? [])
      .filter((tool) => typeof tool.name === 'string' && tool.name.length > 0)
      .map((tool) => ({
        name: String(tool.name),
        ...(typeof tool.description === 'string' ? { description: tool.description } : {}),
        ...(tool.inputSchema ? { inputSchema: tool.inputSchema } : {}),
      }));
  });

export const callMcpTool = async (
  config: McpConfig,
  toolName: string,
  args: Record<string, unknown>,
): Promise<unknown> =>
  withMcpSession(config, TOOL_CALL_TIMEOUT_MS, async (session) => {
    const initialized = await session.request('initialize', {
      capabilities: {},
      clientInfo: { name: 'agent-relay', version: '0.1.0' },
      protocolVersion: '2025-06-18',
    });
    if (initialized.error) {
      throw new Error(initialized.error.message ?? 'mcp_initialize_failed');
    }

    session.notify('notifications/initialized');
    const response = await session.request('tools/call', {
      name: toolName,
      arguments: args,
    });
    if (response.error) {
      throw new Error(response.error.message ?? 'mcp_tool_call_failed');
    }
    return response.result;
  });
