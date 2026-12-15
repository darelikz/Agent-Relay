import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { startAcceptanceServer } from './acceptance-server.mjs';

export async function realAcceptance(kind) {
  const output = path.resolve('.acceptances', kind, new Date().toISOString().replace(/[:.]/g, '-'));
  await mkdir(output, { recursive: true });
  const server = await startAcceptanceServer(output, { fakeRuntime: false });
  const users = {};
  const request = async (url, user, body) => {
    const response = await fetch(`${server.apiUrl}${url}`, { method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', ...(user ? { Cookie: user.cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined });
    const result = await response.json();
    if (!response.ok) throw new Error(`${url}: ${response.status} ${JSON.stringify(result)}`);
    return { result, cookie: response.headers.get('set-cookie')?.split(';')[0] };
  };
  try {
    for (const name of ['owner', 'member']) {
      const registration = await request('/api/auth/register', null, { name, email: `${name}@real-acceptance.local`, password: 'RealAcceptance123!' });
      users[name] = { ...registration.result.user, cookie: registration.cookie };
    }
    const workspaceId = (await request('/api/workspace', users.owner, { name: 'Real capability acceptance' })).result.id;
    await request('/api/workspace/member', users.owner, { workspaceId, email: users.member.email, role: 'member' });
    const projectId = (await request('/api/project', users.owner, { workspaceId, name: 'Acceptance' })).result.id;
    return { output, server, users, workspaceId, projectId,
      get: async (url, user = users.owner) => (await request(url, user)).result,
      post: async (url, body, user = users.owner) => (await request(url, user, { workspaceId, ...body })).result };
  } catch (error) { await server.stop(); throw error; }
}

export const saveResult = (context, result) => writeFile(path.join(context.output, 'result.json'), JSON.stringify(result, null, 2));
