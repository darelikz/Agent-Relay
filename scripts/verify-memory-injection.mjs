import { setupWorkspace } from './fixtures/setup-workspace.mjs';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const verificationRoot = await mkdtemp(path.join(tmpdir(), 'agent-relay-memory-injection-'));
const binDirectory = path.join(verificationRoot, 'bin');
const stateFile = path.join(verificationRoot, 'state.json');
const fakeCodexFile = path.join(binDirectory, 'codex');

const createResponse = () => {
  const headers = {};
  const response = {
    headersSent: false,
    statusCode: 0,
    body: '',
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
      return response;
    },
    writeHead(statusCode, headerRecord = {}) {
      response.statusCode = statusCode;
      Object.assign(headers, headerRecord);
      return response;
    },
    end(payload = '') {
      response.headersSent = true;
      response.body = String(payload);
      return response;
    },
    getHeader(name) {
      return headers[name.toLowerCase()];
    },
  };
  return response;
};

const createRequest = (method, url) => ({
  method,
  url,
  headers: {},
  socket: { remoteAddress: '127.0.0.1' },
});

try {
  process.env.AGENT_RELAY_STATE_FILE = stateFile;
  process.env.AGENT_RELAY_NO_START = '1';
  process.env.PATH = `${binDirectory}${path.delimiter}${process.env.PATH ?? ''}`;

  await mkdir(binDirectory, { recursive: true });
  await writeFile(
    fakeCodexFile,
    [
      '#!/usr/bin/env node',
      "const prompt = process.argv.at(-1) ?? '';",
      "if (!prompt.includes('<team-memory>') || !prompt.includes('Always end with the next action.')) {",
      "  console.error('team memory was not present in the runtime prompt');",
      '  process.exit(1);',
      '}',
      "console.log(JSON.stringify({ type: 'item', item: { text: 'fake codex memory run' } }));",
      '',
    ].join('\n'),
    { encoding: 'utf8', mode: 0o755 },
  );

  const { dispatch } = await import('../apps/server/src/index.ts');

  const request = async (url, { method = 'GET', body = {}, user = null } = {}) => {
    const response = createResponse();
    const pathname = new URL(url, 'http://localhost').pathname;
    await dispatch(createRequest(method, url), method, pathname, body, user, response);
    const parsed = JSON.parse(response.body || '{}');
    if (response.statusCode >= 400) {
      throw new Error(`${method} ${pathname} failed: ${response.statusCode} ${response.body}`);
    }
    return { body: parsed, user: parsed.user ?? null };
  };

  const owner = (
    await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Memory Injection Owner',
        email: 'memory-injection-owner@example.com',
        password: 'verify-memory-injection-owner',
      },
    })
  ).body.user;
  const member = (
    await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Memory Injection Member',
        email: 'memory-injection-member@example.com',
        password: 'verify-memory-injection-member',
      },
    })
  ).body.user;


  const { workspaceId, projectId, agentId } = await setupWorkspace(request, owner, [member]);

  const agent = await request('/api/agent', {
    method: 'POST',
    user: member,
    body: {
      workspaceId,
      name: 'Memory Injection Agent',
      description: 'Verifies reviewed team memory injection.',
      model: 'fake-model',
      prompt: 'You are the memory injection verification agent.',
      memoryPolicy: 'project',
      skills: [],
      plugins: [],
      mcp: [],
    },
  });

  const topic = await request('/api/topic', {
    method: 'POST',
    user: member,
    body: {
      workspaceId,
      projectId,
      title: 'Memory injection verification',
      agentProfileId: agent.body.id,
    },
  });

  const draft = await request('/api/memory', {
    method: 'POST',
    user: member,
    body: {
      content: 'Always end with the next action.',
      tags: ['delivery'],
      title: 'Delivery preference',
      topicId: topic.body.id,
      visibility: 'project',
      workspaceId,
    },
  });

  const reviewed = await request('/api/memory/review', {
    method: 'POST',
    user: owner,
    body: {
      approve: true,
      memoryId: draft.body.id,
      workspaceId,
    },
  });
  if (reviewed.body.status !== 'published') {
    throw new Error(`memory review failed: ${JSON.stringify(reviewed.body)}`);
  }

  await request('/api/run/start', {
    method: 'POST',
    user: member,
    body: {
      prompt: 'Continue the delivery task.',
      runtime: 'codex',
      topicId: topic.body.id,
      workspaceId,
    },
  });

  let state;
  let injectionEvent;
  let outputEvent;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    state = await request(`/api/state?workspaceId=${workspaceId}`, { user: member });
    injectionEvent = state.body.events.find((event) => event.type === 'memory_injected');
    outputEvent = state.body.events.find((event) => event.type === 'agent_output');
    if (injectionEvent && outputEvent) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  if (!injectionEvent?.content.includes('Delivery preference')) {
    throw new Error(
      `memory_injected event does not contain the memory title: ${JSON.stringify(injectionEvent ?? null)}`,
    );
  }
  if (!outputEvent?.content.includes('fake codex memory run')) {
    throw new Error(
      `runtime output does not contain the fake Codex result: ${JSON.stringify(outputEvent ?? null)}`,
    );
  }

  console.log('[memory-injection] PASS');
  console.log(`[memory-injection] event: ${injectionEvent.content}`);
  console.log(`[memory-injection] runtime: ${outputEvent.content}`);
} finally {
  await rm(verificationRoot, { recursive: true, force: true });
}
