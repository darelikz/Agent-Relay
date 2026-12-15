import { setupWorkspace } from './fixtures/setup-workspace.mjs';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const projectRoot = path.resolve(import.meta.dirname, '..');
const verificationRoot = await mkdtemp(path.join(tmpdir(), 'agent-relay-capability-'));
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
      "console.log(JSON.stringify({ type: 'item', item: { text: 'fake codex capability run' } }));",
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
    return { body: parsed, response, user: parsed.user ?? null };
  };

  const register = await request('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Capability Verifier',
      email: 'capability-verifier@example.com',
      password: 'verify-capability',
    },
  });
  const user = register.user;
  const { workspaceId, projectId, agentId } = await setupWorkspace(request, user, []);


  const skill = await request('/api/capability', {
    method: 'POST',
    user,
    body: {
      workspaceId,
      kind: 'skill',
      name: 'Verification Skill',
      description: 'Use the verification output format.',
    },
  });

  const agent = await request('/api/agent', {
    method: 'POST',
    user,
    body: {
      workspaceId,
      name: 'Capability Verification Agent',
      description: 'Verifies capability injection.',
      model: 'fake-model',
      prompt: 'You are the capability verification agent.',
      memoryPolicy: 'workspace',
      skills: [skill.body.id],
    },
  });

  const topic = await request('/api/topic', {
    method: 'POST',
    user,
    body: {
      workspaceId,
      projectId,
      title: 'Capability injection verification',
      agentProfileId: agent.body.id,
    },
  });

  await request('/api/run/start', {
    method: 'POST',
    user,
    body: {
      workspaceId,
      topicId: topic.body.id,
      runtime: 'codex',
      prompt: 'Run the capability verification task.',
    },
  });

  let state;
  let activationEvent;
  let outputEvent;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    state = await request(`/api/state?workspaceId=${workspaceId}`, { user });
    activationEvent = state.body.events.find((event) => event.type === 'capability_activated');
    outputEvent = state.body.events.find((event) => event.type === 'agent_output');
    if (activationEvent && outputEvent) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  if (!activationEvent?.content.includes('Verification Skill')) {
    throw new Error('capability_activated event does not contain Verification Skill');
  }
  if (!outputEvent?.content.includes('fake codex capability run')) {
    throw new Error(
      `agent output does not contain fake codex result: ${JSON.stringify(outputEvent ?? null)}`,
    );
  }

  console.log('[capability-injection] PASS');
  console.log(`[capability-injection] activated: ${activationEvent.content}`);
  console.log(`[capability-injection] output: ${outputEvent.content}`);
} finally {
  await rm(verificationRoot, { recursive: true, force: true });
}
