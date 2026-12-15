export async function setupWorkspace(request, owner, members = []) {
  const post = async (url, body) => {
    const response = await request(url, { method: 'POST', user: owner, body });
    if (!response.body.id) throw new Error(`Fixture setup failed: ${url}`);
    return response.body;
  };
  const workspace = await post('/api/workspace', { name: 'Verification team' });
  for (const member of members) {
    await post('/api/workspace/member', { workspaceId: workspace.id, email: member.email, role: 'member' });
  }
  const project = await post('/api/project', { workspaceId: workspace.id, name: 'Verification project' });
  const agent = await post('/api/agent', { workspaceId: workspace.id, name: 'Verification agent', model: 'default', memoryPolicy: 'workspace' });
  return { workspaceId: workspace.id, projectId: project.id, agentId: agent.id };
}
