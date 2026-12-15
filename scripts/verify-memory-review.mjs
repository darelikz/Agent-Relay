import { setupWorkspace } from './fixtures/setup-workspace.mjs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const projectRoot = path.resolve(import.meta.dirname, '..');
const verificationRoot = await mkdtemp(path.join(tmpdir(), 'agent-relay-memory-'));
const stateFile = path.join(verificationRoot, 'state.json');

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

  const { dispatch } = await import('../apps/server/src/index.ts');
  const request = async (url, { method = 'GET', body = {}, user = null } = {}) => {
    const response = createResponse();
    const pathname = new URL(url, 'http://localhost').pathname;
    await dispatch(createRequest(method, url), method, pathname, body, user, response);
    return {
      body: JSON.parse(response.body || '{}'),
      statusCode: response.statusCode,
    };
  };

  const owner = (
    await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Memory Owner',
        email: 'memory-owner@example.com',
        password: 'verify-memory-owner',
      },
    })
  ).body.user;
  const member = (
    await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Memory Member',
        email: 'memory-member@example.com',
        password: 'verify-memory-member',
      },
    })
  ).body.user;


  const { workspaceId, projectId, agentId } = await setupWorkspace(request, owner, [member]);

  const topic = await request('/api/topic', {
    method: 'POST',
    user: member,
    body: {
      workspaceId,
      projectId,
      title: 'Memory review verification',
      agentProfileId: agentId,
    },
  });
  if (topic.statusCode !== 201) {
    throw new Error(`topic creation failed: ${topic.statusCode}`);
  }

  const draft = await request('/api/memory', {
    method: 'POST',
    user: member,
    body: {
      content: 'Prefer concise acceptance conclusions before detailed evidence.',
      tags: ['delivery', 'customer-preference'],
      title: 'Customer prefers concise conclusions',
      topicId: topic.body.id,
      visibility: 'project',
      workspaceId,
    },
  });
  if (draft.statusCode !== 201 || draft.body.status !== 'draft') {
    throw new Error(`memory draft failed: ${draft.statusCode} ${draft.body}`);
  }

  const memberReview = await request('/api/memory/review', {
    method: 'POST',
    user: member,
    body: {
      approve: true,
      memoryId: draft.body.id,
      workspaceId,
    },
  });
  if (memberReview.statusCode !== 403 || memberReview.body.error !== 'forbidden') {
    throw new Error(`member review permission failed: ${memberReview.statusCode}`);
  }

  const reviewed = await request('/api/memory/review', {
    method: 'POST',
    user: owner,
    body: {
      approve: true,
      memoryId: draft.body.id,
      workspaceId,
    },
  });
  if (
    reviewed.statusCode !== 200 ||
    reviewed.body.status !== 'published' ||
    reviewed.body.reviewedBy !== owner.id
  ) {
    throw new Error(`owner review failed: ${reviewed.statusCode} ${reviewed.body}`);
  }

  const state = await request(`/api/state?workspaceId=${workspaceId}`, { user: member });
  const persisted = state.body.memories.find((item) => item.id === draft.body.id);
  const eventTypes = state.body.events
    .filter((event) => event.topicId === topic.body.id && event.type.startsWith('memory_'))
    .map((event) => event.type);
  if (persisted?.status !== 'published' || !eventTypes.includes('memory_reviewed')) {
    throw new Error(`persisted memory is invalid: ${JSON.stringify(persisted)}`);
  }

  console.log('[memory-review] PASS');
  console.log('[memory-review] permission: member review denied');
  console.log(`[memory-review] status: ${persisted.status}`);
  console.log(`[memory-review] events: ${eventTypes.join(' → ')}`);
} finally {
  await rm(verificationRoot, { recursive: true, force: true });
}
