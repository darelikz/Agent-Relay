import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AgentProfile } from '@agent-relay/core';
import { fetchJSON, postJSON } from './api';
import { AccountHome } from './components/AccountHome';
import { AgentList } from './components/AgentList';
import { AgentProfileForm } from './components/AgentProfileForm';
import { AppSidebar } from './components/AppSidebar';
import { BootScreen } from './components/BootScreen';
import { ContentHeader } from './components/ContentHeader';
import { AuthScreen } from './components/AuthScreen';
import { ArtifactList, EventList } from './components/ExecutionOutputs';
import { AppTopbar } from './components/AppTopbar';
import { CapabilityManager } from './components/CapabilityManager';
import { McpToolCallManager } from './components/McpToolCallManager';
import { MemoryWorkbench } from './components/MemoryWorkbench';
import type { MemoryDraft } from './components/MemoryEditor';
import { TopicHero } from './components/TopicHero';
import { TeamGovernance } from './components/TeamGovernance';
import { WorkspaceOverview } from './components/WorkspaceOverview';
import { SharedConversation } from './components/SharedConversation';
import { PageNavigation } from './components/PageNavigation';
import { useWorkspacePage } from './lib/useWorkspacePage';
import { EmptyState, Field, SectionCard, StatusPill, roleLabels } from './components/Primitives';
import {
  type AuthMeResponse,
  type AuthResponse,
  describeError,
  formatTime,
  memoryScopeLabels,
  runtimeOptions,
} from './lib/ui';
import type { PublicAgentRelayState, PublicUser } from './types';

export default function App() {
  const [state, setState] = useState<PublicAgentRelayState | null>(null);
  const { page, activePane, setPane: setActivePane } = useWorkspacePage();
  const [workbenchView, setWorkbenchView] = useState<'conversation' | 'memory' | 'legacy'>('conversation');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [memoryDraft, setMemoryDraft] = useState<MemoryDraft>();
  const consumeMemoryDraft = useCallback(() => setMemoryDraft(undefined), []);
  const [selectedTopicId, setSelectedTopicId] = useState('');
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newProjectName, setNewProjectName] = useState('');
  const [newAgentName, setNewAgentName] = useState('');
  const [editingAgentId, setEditingAgentId] = useState('');
  const [runtimes, setRuntimes] = useState<Array<{ name: string; available: boolean; version: string }>>([]);
  const [newAgentDescription, setNewAgentDescription] = useState('');
  const [newAgentModel, setNewAgentModel] = useState('default');
  const [newAgentPrompt, setNewAgentPrompt] = useState('You are a helpful agent.');
  const [newAgentMemoryPolicy, setNewAgentMemoryPolicy] =
    useState<AgentProfile['memoryPolicy']>('workspace');
  const [newAgentSkills, setNewAgentSkills] = useState<string[]>([]);
  const [newAgentPlugins, setNewAgentPlugins] = useState<string[]>([]);
  const [newAgentMcp, setNewAgentMcp] = useState<string[]>([]);
  const [newCapabilityKind, setNewCapabilityKind] = useState('skill');
  const [newCapabilityName, setNewCapabilityName] = useState('');
  const [newCapabilityDescription, setNewCapabilityDescription] = useState('');
  const [newCapabilityInstructions, setNewCapabilityInstructions] = useState('');
  const [newCapabilityCommand, setNewCapabilityCommand] = useState('');
  const [newCapabilityArgs, setNewCapabilityArgs] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [selectedAgentId, setSelectedAgentId] = useState('');
  const [selectedRuntime, setSelectedRuntime] = useState<string>('codex');
  const [runPrompt, setRunPrompt] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionPending, setActionPending] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<PublicUser | null>(null);
  const [authWorkspace, setAuthWorkspace] = useState<AuthMeResponse['workspace']>(null);
  const [authWorkspaces, setAuthWorkspaces] = useState<
    Array<{ id: string; name: string; role: string }>
  >([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState('');
  const [newWorkspaceName, setNewWorkspaceName] = useState('');
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberRole, setNewMemberRole] = useState('member');
  const [invitationCode, setInvitationCode] = useState('');
  const [invitationRole, setInvitationRole] = useState('member');
  const [invitationLink, setInvitationLink] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [selectedHandoffUserId, setSelectedHandoffUserId] = useState('');
  const [streamConnected, setStreamConnected] = useState(false);
  const refreshRequestIdRef = useRef(0);

  const refresh = useCallback(async () => {
    const requestId = refreshRequestIdRef.current + 1;
    refreshRequestIdRef.current = requestId;

    try {
      const query = selectedWorkspaceId
        ? `?workspaceId=${encodeURIComponent(selectedWorkspaceId)}`
        : '';
      const next = await fetchJSON<PublicAgentRelayState>(`/api/state${query}`);
      if (requestId !== refreshRequestIdRef.current) return;
      setState(next);
      setError(null);
    } catch (nextError) {
      if (requestId !== refreshRequestIdRef.current) return;
      setError(describeError(nextError, 'Workspace 数据加载失败。请稍后重试。'));
    }
  }, [selectedWorkspaceId]);

  useEffect(() => {
    const inviteFromUrl = new URLSearchParams(window.location.search).get('invite');
    if (inviteFromUrl) {
      setInvitationCode(inviteFromUrl);
      setAuthMode('register');
    }
  }, []);

  useEffect(() => {
    const bootstrap = async () => {
      try {
        const me = await fetchJSON<AuthMeResponse>('/api/auth/me');
        setAuthUser(me.user);
        setAuthWorkspace(me.workspace);
        setAuthWorkspaces(me.workspaces ?? []);
      } catch {
        setAuthUser(null);
      } finally {
        setAuthLoading(false);
      }
    };

    void bootstrap();
  }, []);

  const submitAuth = useCallback(async () => {
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const response =
        authMode === 'register'
          ? await postJSON<AuthResponse>('/api/auth/register', {
              invitationToken: invitationCode,
              email: authEmail,
              name: authName,
              password: authPassword,
            })
          : await postJSON<AuthResponse>('/api/auth/login', {
              email: authEmail,
              password: authPassword,
            });
      setAuthUser(response.user);
      const me = await fetchJSON<AuthMeResponse>('/api/auth/me');
      setAuthWorkspace(me.workspace);
      setAuthWorkspaces(me.workspaces ?? []);
      setAuthPassword('');
      setInvitationCode('');
    } catch (nextError) {
      setAuthError(
        describeError(
          nextError,
          authMode === 'login' ? '登录失败。请确认邮箱和密码后重试。' : '注册失败。请确认账号信息后重试。',
        ),
      );
    } finally {
      setAuthSubmitting(false);
    }
  }, [authEmail, authMode, authName, authPassword, invitationCode]);

  const enterWorkspace = useCallback((workspaceId: string) => {
    refreshRequestIdRef.current += 1;
    setState(null);
    setError(null);
    setSelectedAgentId('');
    setSelectedProjectId('');
    setSelectedTopicId('');
    setEditingAgentId('');
    setRuntimes([]);
    setSelectedWorkspaceId(workspaceId);
    setActivePane('overview');
  }, []);

  const logout = useCallback(async () => {
    try {
      await postJSON('/api/auth/logout', {});
      setAuthUser(null);
      setAuthWorkspace(null);
      setAuthWorkspaces([]);
      setState(null);
      setActivePane('overview');
      setSelectedWorkspaceId('');
    } catch (nextError) {
      setError(describeError(nextError, '退出登录失败。请稍后重试。'));
    }
  }, []);

  useEffect(() => {
    if (!authUser || !selectedWorkspaceId) return;
    void refresh();
  }, [authUser, refresh, selectedWorkspaceId]);

  useEffect(() => {
    if (!authUser || !selectedWorkspaceId) return;
    let active = true;
    fetchJSON<Array<{ name: string; available: boolean; version: string }>>(`/api/runtimes?workspaceId=${encodeURIComponent(selectedWorkspaceId)}`)
      .then((next) => { if (active) setRuntimes(next); }).catch(() => { if (active) setRuntimes([]); });
    return () => { active = false; };
  }, [authUser, selectedWorkspaceId]);

  useEffect(() => {
    if (!authUser || !selectedWorkspaceId) {
      setStreamConnected(false);
      return;
    }

    const connect = () => {
      const next = new EventSource(`/api/events?workspaceId=${encodeURIComponent(selectedWorkspaceId)}`, { withCredentials: true });
      next.onopen = () => { setStreamConnected(true); void refresh(); };
      next.onerror = () => setStreamConnected(false);
      next.addEventListener('connected', () => setStreamConnected(true));
      next.addEventListener('state-updated', () => { void refresh(); });
      return next;
    };
    let source = connect();
    const online = () => { source.close(); source = connect(); void refresh(); };
    const offline = () => { source.close(); setStreamConnected(false); };
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);

    return () => {
      source.close();
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
    };
  }, [authUser, refresh, selectedWorkspaceId]);

  const runAction = useCallback(
    async (key: string, successMessage: string, action: () => Promise<void>) => {
      if (actionPending) return;
      setActionPending(key);
      setError(null);
      setNotice(null);
      try {
        await action();
        setNotice(successMessage);
        return true;
      } catch (nextError) {
        setError(describeError(nextError, '操作失败。请稍后重试；如果仍失败，请查看服务日志。'));
        return false;
      } finally {
        setActionPending(null);
      }
    },
    [actionPending],
  );

  const selectedWorkspace = useMemo(() => {
    return (
      state?.workspaces.find((workspace) => workspace.id === selectedWorkspaceId) ??
      state?.workspaces[0] ??
      null
    );
  }, [selectedWorkspaceId, state]);

  const selectedProject = useMemo(() => {
    return (
      state?.projects.find((project) => project.id === selectedProjectId) ??
      state?.projects[0] ??
      null
    );
  }, [selectedProjectId, state]);

  const selectedAgent = useMemo(() => {
    return state?.agents.find((agent) => agent.id === selectedAgentId) ?? state?.agents[0] ?? null;
  }, [selectedAgentId, state]);

  const projectTopics = useMemo(() => {
    if (!state || !selectedProject) return [];
    return state.topics.filter((topic) => topic.projectId === selectedProject.id);
  }, [selectedProject, state]);

  const selectedTopic = useMemo(() => {
    return projectTopics.find((topic) => topic.id === selectedTopicId) ?? null;
  }, [projectTopics, selectedTopicId]);

  const latestRun = useMemo(() => {
    if (!state || !selectedTopic) return null;
    return (
      [...state.runs]
        .filter((run) => run.topicId === selectedTopic.id)
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0] ?? null
    );
  }, [selectedTopic, state]);

  const topicEvents = useMemo(() => {
    if (!state || !selectedTopic) return [];
    return [...state.events]
      .filter((event) => event.topicId === selectedTopic.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [selectedTopic, state]);

  const topicArtifacts = useMemo(() => {
    if (!state || !selectedTopic) return [];
    return [...state.artifacts]
      .filter((artifact) => artifact.topicId === selectedTopic.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [selectedTopic, state]);

  const workspaceMemories = useMemo(() => {
    if (!state || !selectedWorkspace) return [];
    return state.memories.filter((memory) => memory.workspaceId === selectedWorkspace.id);
  }, [selectedWorkspace, state]);

  const publishedWorkspaceMemories = useMemo(() => {
    return workspaceMemories.filter((memory) => memory.status === 'published');
  }, [workspaceMemories]);

  const workspaceMembers = useMemo(() => {
    if (!state || !selectedWorkspace) return [];
    return state.workspaceMembers.filter((member) => member.workspaceId === selectedWorkspace.id);
  }, [selectedWorkspace, state]);

  const userById = useMemo(() => {
    const map = new Map<string, PublicUser>();
    for (const user of state?.users ?? []) map.set(user.id, user);
    return map;
  }, [state]);

  const otherUsers = useMemo(() => {
    return workspaceMembers
      .map((member) => userById.get(member.userId))
      .filter((user): user is PublicUser => user !== undefined && user.id !== authUser?.id);
  }, [authUser?.id, userById, workspaceMembers]);

  const currentWorkspaceRole = authWorkspaces.find(
    (workspace) => workspace.id === selectedWorkspace?.id,
  )?.role;
  const canManageWorkspace =
    currentWorkspaceRole === 'owner' || currentWorkspaceRole === 'admin';
  const canOperateWorkspace =
    currentWorkspaceRole === 'owner' ||
    currentWorkspaceRole === 'admin' ||
    currentWorkspaceRole === 'member';

  const operatorUser = selectedTopic ? userById.get(selectedTopic.operatorUserId) : undefined;
  const observerUsers = selectedTopic
    ? selectedTopic.observerUserIds
        .map((userId) => userById.get(userId))
        .filter((user): user is PublicUser => Boolean(user))
    : [];

  const effectiveHandoffUserId = useMemo(() => {
    const targets = otherUsers.filter((user) => workspaceMembers.some((member) => member.userId === user.id && member.role !== 'viewer'));
    if (selectedHandoffUserId && targets.some((user) => user.id === selectedHandoffUserId)) {
      return selectedHandoffUserId;
    }
    return targets[0]?.id ?? '';
  }, [otherUsers, workspaceMembers, selectedHandoffUserId]);

  const isTopicOperator = selectedTopic?.operatorUserId === authUser?.id;
  const mcpTopicId = selectedTopic?.id ?? projectTopics[0]?.id ?? '';
  const mcpSelectedTopic = projectTopics.find((topic) => topic.id === mcpTopicId) ?? null;
  const isMcpTopicOperator = mcpSelectedTopic?.operatorUserId === authUser?.id;
  const canRequestMcpToolCall = Boolean(
    mcpSelectedTopic && (isMcpTopicOperator || canManageWorkspace),
  );
  const workspaceMcpToolCalls = useMemo(() => {
    if (!state || !selectedWorkspace) return [];
    return state.mcpToolCalls.filter(
      (request) => request.workspaceId === selectedWorkspace.id,
    );
  }, [selectedWorkspace, state]);

  const pendingHandoffToMe = useMemo(() => {
    return (
      state?.handoffs.find(
        (handoff) =>
          handoff.topicId === selectedTopic?.id &&
          handoff.toUserId === authUser?.id &&
          !handoff.acceptedAt && !handoff.cancelledAt && handoff.fromUserId === selectedTopic?.operatorUserId,
      ) ?? null
    );
  }, [authUser, selectedTopic, state]);

  const createTopic = useCallback(async () => {
    if (!selectedWorkspace || !selectedProject || !selectedAgent) return;
    await runAction('create-topic', 'Topic 已创建。', async () => {
      const topic = await postJSON<{ id: string }>('/api/topic', {
        workspaceId: selectedWorkspace.id,
        projectId: selectedProject.id,
        title: newTopicTitle,
        agentProfileId: selectedAgent.id,
        observerUserIds: otherUsers.map((user) => user.id),
      });
      setSelectedTopicId(topic.id);
      setNewTopicTitle('');
      await refresh();
    });
  }, [
    newTopicTitle,
    otherUsers,
    refresh,
    runAction,
    selectedAgent,
    selectedProject,
    selectedWorkspace,
  ]);

  const createProject = useCallback(async () => {
    if (!selectedWorkspace) return;
    await runAction('create-project', 'Project 已创建。', async () => {
      const project = await postJSON<{ id: string }>('/api/project', {
        workspaceId: selectedWorkspace.id,
        name: newProjectName,
      });
      setSelectedProjectId(project.id);
      setSelectedTopicId('');
      setNewProjectName('');
      await refresh();
    });
  }, [newProjectName, refresh, runAction, selectedWorkspace]);

  const createAgent = useCallback(async () => {
    if (!selectedWorkspace) return;
    await runAction('create-agent', 'Agent Profile 已创建。', async () => {
      const agent = await postJSON<{ id: string }>(editingAgentId ? '/api/agent/update' : '/api/agent', {
        agentId: editingAgentId,
        workspaceId: selectedWorkspace.id,
        description: newAgentDescription,
        mcp: newAgentMcp,
        memoryPolicy: newAgentMemoryPolicy,
        model: newAgentModel,
        name: newAgentName,
        plugins: newAgentPlugins,
        prompt: newAgentPrompt,
        skills: newAgentSkills,
      });
      setSelectedAgentId(agent.id);
      setEditingAgentId('');
      setNewAgentName('');
      setNewAgentDescription('');
      setNewAgentPrompt('You are a helpful agent.');
      setNewAgentSkills([]);
      setNewAgentPlugins([]);
      setNewAgentMcp([]);
      await refresh();
    });
  }, [
    editingAgentId,
    newAgentDescription,
    newAgentMemoryPolicy,
    newAgentMcp,
    newAgentModel,
    newAgentName,
    newAgentPlugins,
    newAgentPrompt,
    newAgentSkills,
    refresh,
    runAction,
    selectedWorkspace,
  ]);

  const createCapability = useCallback(async (args: string[]) => {
    if (!selectedWorkspace) return;
    await runAction('create-capability', '能力已注册。', async () => {
      await postJSON('/api/capability', {
        ...(newCapabilityKind === 'mcp' ? { args, command: newCapabilityCommand } : {}),
        ...(newCapabilityKind === 'skill' ? { instructions: newCapabilityInstructions } : {}),
        workspaceId: selectedWorkspace.id,
        description: newCapabilityDescription,
        kind: newCapabilityKind,
        name: newCapabilityName,
      });
      setNewCapabilityKind('skill');
      setNewCapabilityName('');
      setNewCapabilityDescription('');
      setNewCapabilityInstructions('');
      setNewCapabilityCommand('');
      setNewCapabilityArgs('');
      await refresh();
    });
  }, [
    newCapabilityArgs,
    newCapabilityCommand,
    newCapabilityDescription,
    newCapabilityInstructions,
    newCapabilityKind,
    newCapabilityName,
    refresh,
    runAction,
    selectedWorkspace,
  ]);

  const discoverMcpTools = useCallback(
    async (capabilityId: string) => {
      if (!selectedWorkspace) return;
      await runAction(
        `discover-mcp-${capabilityId}`,
        'MCP 工具已更新，Agent 后续运行会使用这份工具清单。',
        async () => {
          await postJSON('/api/capability/mcp/discover', {
            capabilityId,
            workspaceId: selectedWorkspace.id,
          });
          await refresh();
        },
      );
    },
    [refresh, runAction, selectedWorkspace],
  );

  const runMcpAction = useCallback(
    async (key: string, successMessage: string, action: () => Promise<void>) => {
      await runAction(key, successMessage, async () => {
        try {
          await action();
        } finally {
          await refresh();
        }
      });
    },
    [refresh, runAction],
  );

  const requestMcpToolCall = useCallback(
    async (input: {
      capabilityId: string;
      toolName: string;
      args: Record<string, unknown>;
      topicId: string;
    }) => {
      if (!selectedWorkspace) return;
      await runMcpAction(
        `request-mcp-${input.capabilityId}:${input.toolName}`,
        '工具调用请求已创建，等待 Owner / Admin 审批。',
        async () => {
          await postJSON('/api/capability/mcp/tool-call', {
            arguments: input.args,
            capabilityId: input.capabilityId,
            topicId: input.topicId,
            toolName: input.toolName,
            workspaceId: selectedWorkspace.id,
          });
        },
      );
    },
    [runMcpAction, selectedWorkspace],
  );

  const reviewMcpToolCall = useCallback(
    async (requestId: string, approve: boolean) => {
      if (!selectedWorkspace) return;
      await runMcpAction(
        `${approve ? 'approve' : 'reject'}-mcp-${requestId}`,
        approve ? '工具调用已批准，可以执行。' : '工具调用已拒绝。',
        async () => {
          await postJSON(
            `/api/capability/mcp/tool-call/${approve ? 'approve' : 'reject'}`,
            {
              requestId,
              workspaceId: selectedWorkspace.id,
            },
          );
        },
      );
    },
    [runMcpAction, selectedWorkspace],
  );

  const executeMcpToolCall = useCallback(
    async (requestId: string) => {
      if (!selectedWorkspace) return;
      await runMcpAction(
        `execute-mcp-${requestId}`,
        'MCP tools/call 已执行，结果已写回 Topic 事件流。',
        async () => {
          await postJSON('/api/capability/mcp/tool-call/execute', {
            requestId,
            workspaceId: selectedWorkspace.id,
          });
        },
      );
    },
    [runMcpAction, selectedWorkspace],
  );

  const createWorkspace = useCallback(async () => {
    await runAction('create-workspace', 'Workspace 已创建，你现在是 Owner。', async () => {
      const workspace = await postJSON<{ id: string }>('/api/workspace', {
        name: newWorkspaceName,
      });
      setNewWorkspaceName('');
      const me = await fetchJSON<AuthMeResponse>('/api/auth/me');
      setAuthWorkspaces(me.workspaces ?? []);
      setAuthWorkspace(me.workspace);
      enterWorkspace(workspace.id);
    });
  }, [enterWorkspace, newWorkspaceName, runAction]);

  const addWorkspaceMember = useCallback(async () => {
    if (!selectedWorkspace) return;
    await runAction('add-member', '成员已加入当前 Workspace。', async () => {
      await postJSON('/api/workspace/member', {
        email: newMemberEmail,
        role: newMemberRole,
        workspaceId: selectedWorkspace.id,
      });
      setNewMemberEmail('');
      setNewMemberRole('member');
      await refresh();
    });
  }, [newMemberEmail, newMemberRole, refresh, runAction, selectedWorkspace]);

  const updateWorkspaceMemberRole = useCallback(
    async (userId: string, role: string) => {
      if (!selectedWorkspace) return;
      await runAction('update-member-role', '成员角色已更新。', async () => {
        await postJSON('/api/workspace/member/role', {
          role,
          userId,
          workspaceId: selectedWorkspace.id,
        });
        const me = await fetchJSON<AuthMeResponse>('/api/auth/me');
        setAuthWorkspaces(me.workspaces ?? []);
        await refresh();
      });
    },
    [refresh, runAction, selectedWorkspace],
  );

  const removeWorkspaceMember = useCallback(
    async (userId: string) => {
      if (!selectedWorkspace) return;
      const target = userById.get(userId);
      const confirmed = window.confirm(
        `移除成员「${target?.name ?? '未知成员'}」？该成员将立即失去当前 Workspace 的访问权限。`,
      );
      if (!confirmed) return;
      await runAction('remove-member', '成员已移除。', async () => {
        await postJSON('/api/workspace/member/remove', {
          userId,
          workspaceId: selectedWorkspace.id,
        });
        await refresh();
      });
    },
    [refresh, runAction, selectedWorkspace, userById],
  );

  const createWorkspaceInvitation = useCallback(async () => {
    if (!selectedWorkspace) return;
    await runAction(
      'create-invite',
      '邀请链接已生成，7 天内有效且只能使用一次。',
      async () => {
        const response = await postJSON<{ token: string }>('/api/workspace/invite', {
          role: invitationRole,
          workspaceId: selectedWorkspace.id,
        });
        setInvitationLink(
          `${window.location.origin}/?invite=${encodeURIComponent(response.token)}`,
        );
      },
    );
  }, [invitationRole, runAction, selectedWorkspace]);

  const startRun = useCallback(async () => {
    if (!selectedWorkspace || !selectedTopic) return;
    await runAction('start-run', 'Run 已启动，事件流会实时更新。', async () => {
      await postJSON('/api/run/start', {
        prompt: runPrompt,
        runtime: selectedRuntime,
        topicId: selectedTopic.id,
        workspaceId: selectedWorkspace.id,
      });
      await refresh();
    });
  }, [refresh, runAction, runPrompt, selectedRuntime, selectedTopic, selectedWorkspace]);

  const completeRun = useCallback(async () => {
    if (!selectedWorkspace || !selectedTopic || !latestRun) return;
    await runAction('complete-run', 'Run 已标记完成。', async () => {
      await postJSON('/api/run/complete', {
        runId: latestRun.id,
        topicId: selectedTopic.id,
        workspaceId: selectedWorkspace.id,
      });
      await refresh();
    });
  }, [latestRun, refresh, runAction, selectedTopic, selectedWorkspace]);

  const createHandoff = useCallback(async () => {
    if (!selectedWorkspace || !selectedTopic || !effectiveHandoffUserId) return;
    await runAction('create-handoff', 'Handoff 已创建，等待对方接受。', async () => {
      await postJSON('/api/handoff', {
        topicId: selectedTopic.id,
        toUserId: effectiveHandoffUserId,
        workspaceId: selectedWorkspace.id,
      });
      await refresh();
    });
  }, [effectiveHandoffUserId, refresh, runAction, selectedTopic, selectedWorkspace]);

  const acceptHandoff = useCallback(async () => {
    if (!selectedWorkspace || !selectedTopic || !pendingHandoffToMe) return;
    await runAction('accept-handoff', '你已接手这个 Topic。', async () => {
      await postJSON('/api/handoff/accept', {
        handoffId: pendingHandoffToMe.id,
        workspaceId: selectedWorkspace.id,
      });
      await refresh();
    });
  }, [pendingHandoffToMe, refresh, runAction, selectedTopic, selectedWorkspace]);

  const stopRun = async () => {
    if (!selectedWorkspace || !latestRun) return;
    await runAction('stop-run', 'Run 已停止。', async () => {
      await postJSON('/api/run/stop', { workspaceId: selectedWorkspace.id, runId: latestRun.id });
      await refresh();
    });
  };
  const cancelHandoff = async (handoffId: string) => {
    if (!selectedWorkspace) return;
    await runAction('cancel-handoff', 'Handoff 已取消。', async () => {
      await postJSON('/api/handoff/cancel', { workspaceId: selectedWorkspace.id, handoffId });
      await refresh();
    });
  };

  const saveMemory = useCallback(async (input: {
    content: string;
    tags: string[];
    title: string;
    visibility: 'workspace' | 'project';
  }) => {
    if (!selectedWorkspace || !selectedTopic) return false;
    return Boolean(await runAction('save-memory', '记忆草稿已提交，等待审核。', async () => {
      await postJSON('/api/memory', {
        content: input.content,
        tags: input.tags,
        title: input.title,
        visibility: input.visibility,
        topicId: selectedTopic.id,
        workspaceId: selectedWorkspace.id,
      });
      await refresh();
    }));
  }, [refresh, runAction, selectedTopic, selectedWorkspace]);

  const reviewMemory = useCallback(
    async (memoryId: string, approve: boolean) => {
      if (!selectedWorkspace) return;
      await runAction(
        `review-memory-${memoryId}`,
        approve ? '团队记忆已发布。' : '团队记忆已拒绝。',
        async () => {
          await postJSON('/api/memory/review', {
            approve,
            memoryId,
            workspaceId: selectedWorkspace.id,
          });
          await refresh();
        },
      );
    },
    [refresh, runAction, selectedWorkspace],
  );

  if (authLoading) {
    return <BootScreen message="正在检查登录状态…" />;
  }

  if (!authUser) {
    return (
      <AuthScreen
        authEmail={authEmail}
        authError={authError}
        authMode={authMode}
        authName={authName}
        authPassword={authPassword}
        invitationCode={invitationCode}
        isSubmitting={authSubmitting}
        onAuthEmailChange={setAuthEmail}
        onAuthModeChange={setAuthMode}
        onAuthNameChange={setAuthName}
        onAuthPasswordChange={setAuthPassword}
        onInvitationCodeChange={setInvitationCode}
        onSubmit={() => void submitAuth()}
      />
    );
  }

  if (!selectedWorkspaceId) {
    return (
      <AccountHome
        actionPending={actionPending}
        error={error}
        newWorkspaceName={newWorkspaceName}
        notice={notice}
        onCreateWorkspace={() => void createWorkspace()}
        onEnterWorkspace={enterWorkspace}
        onLogout={() => void logout()}
        onNewWorkspaceNameChange={setNewWorkspaceName}
        user={authUser}
        workspaces={authWorkspaces}
      />
    );
  }

  if (!state) {
    return (
      <BootScreen
        error={error}
        message="正在加载 Workspace 数据…"
        onRetry={() => void refresh()}
      />
    );
  }

  return (
    <main className={`app-shell workspace-console pane-${activePane}`}>
      <div className="workspace-navigation" data-open={sidebarOpen}>
      <AppSidebar
        actionPending={actionPending}
        agents={state.agents}
        canOperate={canOperateWorkspace}
        newTopicTitle={newTopicTitle}
        onCreateTopic={() => void createTopic()}
        onExitWorkspace={() => setSelectedWorkspaceId('')}
        onNewTopicTitleChange={setNewTopicTitle}
        onLogout={() => void logout()}
        onProjectChange={(value) => {
          setSelectedProjectId(value);
          setSelectedTopicId('');
        }}
        onSelectedAgentChange={setSelectedAgentId}
        onTopicSelect={(value) => {
          setSelectedTopicId(value);
          setWorkbenchView('conversation');
          setActivePane('workbench');
          setSidebarOpen(false);
        }}
        projectTopics={projectTopics}
        projects={state.projects}
        selectedAgentId={selectedAgent?.id ?? ''}
        selectedProjectId={selectedProject?.id ?? ''}
        selectedTopicId={selectedTopic?.id ?? ''}
        selectedWorkspaceId={selectedWorkspace?.id ?? ''}
        workspaceName={selectedWorkspace?.name}
        workspaceRole={currentWorkspaceRole ?? authWorkspace?.role}
        userById={userById}
      />
      </div>

      <div className="app-main">
        <AppTopbar
          activePane={activePane}
          onPaneChange={setActivePane}
          role={currentWorkspaceRole ?? authWorkspace?.role}
          streamConnected={streamConnected}
          userEmail={authUser.email}
          userName={authUser.name}
          workspaceName={selectedWorkspace?.name}
        >
          <button className="conversation-navigation-toggle" type="button"
            aria-expanded={sidebarOpen} aria-controls="conversation-navigation" onClick={() => setSidebarOpen(!sidebarOpen)}>
            {sidebarOpen ? '收起会话列表' : '会话列表'}
          </button>
        </AppTopbar>

        {error ? <div className="error-banner">{error}</div> : null}
        {notice ? <div className="notice-banner">{notice}</div> : null}

        <div className="content-grid">
          <div className="content-primary">
            {activePane === 'overview' ? (
              <WorkspaceOverview
                agentCount={state.agents.length}
                canManageWorkspace={canManageWorkspace}
                memberCount={workspaceMembers.length}
                memoryCount={publishedWorkspaceMemories.length}
                onOpenMembers={() => setActivePane('members')}
                onOpenResources={() => setActivePane('resources')}
                onOpenWorkbench={() => setActivePane('workbench')}
                projectCount={state.projects.length}
                topicCount={state.topics.length}
                workspaceName={selectedWorkspace?.name ?? '--'}
              />
            ) : null}

            {activePane === 'workbench' ? (
              selectedTopic ? (
                <>
                  <nav className="workbench-tabs" aria-label="Topic 视图" role="tablist">
                    <button type="button" role="tab" aria-selected={workbenchView === 'conversation'}
                      onClick={() => setWorkbenchView('conversation')}>共享对话</button>
                    <button type="button" role="tab" aria-selected={workbenchView === 'memory'}
                      onClick={() => setWorkbenchView('memory')}>团队记忆</button>
                    <button type="button" role="tab" aria-selected={workbenchView === 'legacy'}
                      onClick={() => setWorkbenchView('legacy')}>历史运行与兼容操作</button>
                  </nav>
                  <div className="workbench-conversation" hidden={workbenchView !== 'conversation'}>
                  <SharedConversation key={selectedTopic.id} topic={selectedTopic} workspaceId={selectedWorkspace!.id}
                    userId={authUser.id} canSend={canOperateWorkspace} canManage={canManageWorkspace}
                    agentName={state.agents.find((agent) => agent.id === selectedTopic.agentProfileId)?.name ?? 'Agent'}
                    messages={(state.messages ?? []).filter((item) => item.topicId === selectedTopic.id)}
                    requests={(state.conversationRequests ?? []).filter((item) => item.topicId === selectedTopic.id)}
                    users={userById} runtimes={runtimes} onRefresh={refresh}
                    onProposeMemory={(content) => {
                      setMemoryDraft({ title: selectedTopic.title, content: content.slice(0, 10000), tags: [], visibility: 'workspace' });
                      setWorkbenchView('memory');
                    }} />
                  </div>
                  <div className="workbench-panel conversation-legacy" hidden={workbenchView !== 'legacy'}>
                  <TopicHero
                    agentName={selectedAgent?.name}
                    isOperator={isTopicOperator}
                    latestRunStatus={latestRun?.status}
                    observerNames={observerUsers.map((user) => user.name)}
                    operatorName={operatorUser?.name}
                    projectName={selectedProject?.name}
                    runtimeName={latestRun?.runtime ?? selectedRuntime}
                    title={selectedTopic.title}
                    updatedAt={formatTime(topicEvents[0]?.createdAt)}
                  />

                  <SectionCard
                    description="Operator 可以启动 Agent；其他成员先观察，等待 Handoff 后接手。"
                    title="任务执行"
                  >

                    {isTopicOperator ? (
                      <form
                        className="run-form"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void startRun();
                        }}
                      >
                        <Field label="任务指令">
                          <textarea
                            onChange={(event) => setRunPrompt(event.target.value)}
                            placeholder="告诉 Agent 要完成什么，例如：请把本次输出整理成交付文档。"
                            value={runPrompt}
                          />
                        </Field>
                        <div className="run-form-controls">
                          <Field label="Runtime">
                            <select
                              onChange={(event) => setSelectedRuntime(event.target.value)}
                              value={selectedRuntime}
                            >
                              {runtimeOptions.map((option) => (
                                <option key={option.value} value={option.value} disabled={runtimes.find((runtime) => runtime.name === option.value)?.available === false}>
                                  {option.label}{runtimes.find((runtime) => runtime.name === option.value)?.available === false ? '（不可用）' : ''}
                                </option>
                              ))}
                            </select>
                            <small>{runtimes.find((runtime) => runtime.name === selectedRuntime)?.version ?? '正在检查 Runtime…'}</small>
                          </Field>
                          <button
                            className="button-primary"
                            disabled={Boolean(actionPending) || !runPrompt.trim() || latestRun?.status === 'running' || runtimes.find((runtime) => runtime.name === selectedRuntime)?.available === false}
                            type="submit"
                          >
                            {actionPending === 'start-run' ? '正在启动…' : '启动 Run'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="observer-note">
                        你当前是 Observer，可以实时查看过程。Operator 转交后，你可以接手继续执行。
                      </div>
                    )}

                    <div className="topic-actions">
                      {isTopicOperator && canOperateWorkspace ? (
                        <>
                          <Field label="Handoff 给">
                            <select
                              onChange={(event) => setSelectedHandoffUserId(event.target.value)}
                              value={effectiveHandoffUserId}
                            >
                              {otherUsers.length === 0 ? (
                                <option value="">暂无可转交成员</option>
                              ) : null}
                              {otherUsers.filter((user) => workspaceMembers.some((member) => member.userId === user.id && member.role !== 'viewer')).map((user) => (
                                <option key={user.id} value={user.id}>
                                  {user.name}
                                </option>
                              ))}
                            </select>
                          </Field>
                          <button
                            disabled={Boolean(actionPending) || !effectiveHandoffUserId || latestRun?.status === 'running'}
                            onClick={() => void createHandoff()}
                            type="button"
                          >
                            转交 Topic
                          </button>
                          {latestRun?.status === 'running' ? (
                            <button disabled={Boolean(actionPending)} onClick={() => void stopRun()} type="button">停止 Run</button>
                          ) : null}
                          {latestRun?.status === 'running' ? (
                            <button
                              disabled={actionPending === 'complete-run'}
                              onClick={() => void completeRun()}
                              type="button"
                            >
                              标记 Run 完成
                            </button>
                          ) : null}
                        </>
                      ) : null}
                      {pendingHandoffToMe && canOperateWorkspace ? (
                        <button
                          className="button-primary"
                          disabled={actionPending === 'accept-handoff'}
                          onClick={() => void acceptHandoff()}
                          type="button"
                        >
                          接受 Handoff
                        </button>
                      ) : null}
                      {state.handoffs.filter((item) => item.topicId === selectedTopic.id && item.fromUserId === authUser.id && !item.acceptedAt && !item.cancelledAt).map((item) => (
                        <button key={item.id} disabled={Boolean(actionPending)} onClick={() => void cancelHandoff(item.id)} type="button">取消 Handoff</button>
                      ))}
                    </div>
                  </SectionCard>

                  <SectionCard description="按时间倒序展示 Agent 输出、Handoff 和 Artifact 事件。" title="执行事件">
                    <EventList events={topicEvents} />
                  </SectionCard>

                  <div className="two-column-cards">
                    <SectionCard description="Run 完成后自动生成的输出摘要。" title="Artifact">
                      <ArtifactList artifacts={topicArtifacts} />
                    </SectionCard>
                  </div>
                  </div>
                  <div className="workbench-panel workbench-memory" hidden={workbenchView !== 'memory'}>
                    <MemoryWorkbench
                      key={selectedTopic.id}
                      actionPending={actionPending}
                      canReview={canManageWorkspace}
                      canCreate={canOperateWorkspace}
                      users={userById}
                      currentProjectId={selectedTopic.projectId}
                      initialDraft={memoryDraft}
                      onDraftConsumed={consumeMemoryDraft}
                      memories={workspaceMemories}
                      projects={state.projects}
                      topics={state.topics}
                      onReview={(memoryId, approve) => {
                        void reviewMemory(memoryId, approve);
                      }}
                      onSave={saveMemory}
                    />
                  </div>
                </>
              ) : (
                <EmptyState
                  description="先选择一个 Topic；如果还没有 Topic，请在左侧创建。"
                  title="选择一个 Topic 开始协作"
                />
              )
            ) : null}

            {activePane === 'resources' ? (
              <>
                <PageNavigation page={page} section="resources" />
                <div className="workspace-page" hidden={page !== 'resources/agents'}>
                <ContentHeader title="Agent 配置" />
                <div className="agent-page-grid">
                <AgentProfileForm
                  editing={Boolean(editingAgentId)}
                  onCancel={() => { setEditingAgentId(''); setNewAgentName(''); setNewAgentDescription(''); }}
                  actionPending={actionPending}
                  capabilities={state.capabilities}
                  newAgentDescription={newAgentDescription}
                  newAgentMemoryPolicy={newAgentMemoryPolicy}
                  newAgentMcp={newAgentMcp}
                  newAgentModel={newAgentModel}
                  newAgentName={newAgentName}
                  newAgentPlugins={newAgentPlugins}
                  newAgentPrompt={newAgentPrompt}
                  newAgentSkills={newAgentSkills}
                  onNewAgentDescriptionChange={setNewAgentDescription}
                  onNewAgentMemoryPolicyChange={setNewAgentMemoryPolicy}
                  onNewAgentMcpChange={setNewAgentMcp}
                  onNewAgentModelChange={setNewAgentModel}
                  onNewAgentNameChange={setNewAgentName}
                  onNewAgentPluginsChange={setNewAgentPlugins}
                  onNewAgentPromptChange={setNewAgentPrompt}
                  onNewAgentSkillsChange={setNewAgentSkills}
                  onSubmit={() => void createAgent()}
                />
                <SectionCard description="选择一个 Agent 后，可以在左侧创建 Topic。" title="Agent 列表">
                  <AgentList
                    onEdit={canOperateWorkspace ? (agent) => {
                      setEditingAgentId(agent.id); setNewAgentName(agent.name); setNewAgentDescription(agent.description);
                      setNewAgentModel(agent.model); setNewAgentPrompt(agent.prompt); setNewAgentMemoryPolicy(agent.memoryPolicy);
                      setNewAgentSkills(agent.skills); setNewAgentPlugins(agent.plugins); setNewAgentMcp(agent.mcp);
                    } : undefined}
                    agents={state.agents}
                    onAgentSelect={setSelectedAgentId}
                    selectedAgentId={selectedAgent?.id ?? ''}
                  />
                </SectionCard>
                </div>
                </div>
                <div className="workspace-page" hidden={page !== 'resources/projects'}>
                  <ContentHeader title="项目管理" />
                  <SectionCard description="Project 用来归集同一个业务线的 Agent、Topic 和记忆。" title="Project">
                    <form
                      className="resource-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void createProject();
                      }}
                    >
                      <Field label="Project 名称">
                        <input
                          onChange={(event) => setNewProjectName(event.target.value)}
                          placeholder="例如：客户交付"
                          value={newProjectName}
                        />
                      </Field>
                      <button
                        disabled={actionPending === 'create-project' || !newProjectName.trim()}
                        type="submit"
                      >
                        创建 Project
                      </button>
                    </form>
                    {state.projects.length === 0 ? (
                      <EmptyState description="先创建 Project，再创建 Agent 和 Topic。" title="还没有 Project" />
                    ) : (
                      <ul className="simple-list">
                        {state.projects.map((project) => (
                          <li key={project.id}>{project.name}</li>
                        ))}
                      </ul>
                    )}
                  </SectionCard>
                </div>
                <div className="workspace-page" hidden={page !== 'resources/capabilities'}>
                  <ContentHeader title="能力管理" />
                  <CapabilityManager
                    actionPending={actionPending}
                    capabilities={state.capabilities}
                    canManageCapabilities={canManageWorkspace}
                    newCapabilityArgs={newCapabilityArgs}
                    newCapabilityCommand={newCapabilityCommand}
                    newCapabilityDescription={newCapabilityDescription}
                    newCapabilityInstructions={newCapabilityInstructions}
                    newCapabilityKind={newCapabilityKind}
                    newCapabilityName={newCapabilityName}
                    onNewCapabilityArgsChange={setNewCapabilityArgs}
                    onNewCapabilityCommandChange={setNewCapabilityCommand}
                    onNewCapabilityDescriptionChange={setNewCapabilityDescription}
                    onNewCapabilityInstructionsChange={setNewCapabilityInstructions}
                    onNewCapabilityKindChange={setNewCapabilityKind}
                    onNewCapabilityNameChange={setNewCapabilityName}
                    onDiscoverMcpTools={(capabilityId) => {
                      void discoverMcpTools(capabilityId);
                    }}
                    onSubmit={(args) => {
                      void createCapability(args);
                    }}
                  />
                </div>
                <div className="workspace-page" hidden={page !== 'resources/tools'}>
                  <ContentHeader title="工具调用" />
                <McpToolCallManager
                  actionPending={actionPending}
                  capabilities={state.capabilities}
                  canRequest={canRequestMcpToolCall}
                  canReview={canManageWorkspace}
                  currentUserId={authUser?.id}
                  onApprove={(requestId) => {
                    void reviewMcpToolCall(requestId, true);
                  }}
                  onExecute={(requestId) => {
                    void executeMcpToolCall(requestId);
                  }}
                  onReject={(requestId) => {
                    void reviewMcpToolCall(requestId, false);
                  }}
                  onRequest={(input) => {
                    void requestMcpToolCall(input);
                  }}
                  onSelectedTopicIdChange={setSelectedTopicId}
                  requests={workspaceMcpToolCalls}
                  selectedTopicId={mcpTopicId}
                  topics={projectTopics}
                  userById={userById}
                />
                </div>
              </>
            ) : null}

            {activePane === 'members' ? (
              <>
                <PageNavigation page={page} section="members" />
                <div className="workspace-page" hidden={page !== 'members/people'}>
                <ContentHeader title="成员名册" />
                <SectionCard description="Owner / Admin 可以管理成员、角色和邀请。" title="成员与角色">
                  {workspaceMembers.length === 0 ? (
                    <EmptyState description="先创建 Workspace 或邀请成员。" title="还没有成员" />
                  ) : (
                    <ul className="member-list">
                      {workspaceMembers.map((member) => {
                        const user = userById.get(member.userId);
                        return (
                          <li key={member.id}>
                            <div>
                              <strong>{user?.name ?? '--'}</strong>
                              <span>{user?.email ?? '--'}</span>
                            </div>
                            {canManageWorkspace ? (
                              <div className="member-controls">
                                <select
                                  onChange={(event) =>
                                    void updateWorkspaceMemberRole(member.userId, event.target.value)
                                  }
                                  value={member.role}
                                >
                                  <option value="owner">Owner</option>
                                  <option value="admin">Admin</option>
                                  <option value="member">Member</option>
                                  <option value="viewer">Viewer</option>
                                </select>
                                <button
                                  disabled={actionPending === 'remove-member'}
                                  onClick={() => void removeWorkspaceMember(member.userId)}
                                  type="button"
                                >
                                  移除成员
                                </button>
                              </div>
                            ) : (
                              <span className="member-role">
                                {roleLabels[member.role] ?? member.role}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {canManageWorkspace ? (
                    <form
                      className="member-add-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void addWorkspaceMember();
                      }}
                    >
                      <Field label="已注册用户邮箱">
                        <input
                          onChange={(event) => setNewMemberEmail(event.target.value)}
                          placeholder="member@company.com"
                          type="email"
                          value={newMemberEmail}
                        />
                      </Field>
                      <Field label="角色">
                        <select
                          onChange={(event) => setNewMemberRole(event.target.value)}
                          value={newMemberRole}
                        >
                          <option value="admin">Admin</option>
                          <option value="member">Member</option>
                          <option value="viewer">Viewer</option>
                        </select>
                      </Field>
                      <button
                        disabled={actionPending === 'add-member' || !newMemberEmail.trim()}
                        type="submit"
                      >
                        添加成员
                      </button>
                    </form>
                  ) : (
                    <p className="permission-note">当前角色没有成员管理权限。</p>
                  )}
                </SectionCard>
                </div>
                <div className="workspace-page" hidden={page !== 'members/invites'}>
                  <ContentHeader title="邀请管理" />
                  {canManageWorkspace ? <SectionCard title="邀请成员">
                    <Field label="角色"><select value={invitationRole} onChange={(event) => setInvitationRole(event.target.value)}>
                      <option value="admin">Admin</option><option value="member">Member</option><option value="viewer">Viewer</option>
                    </select></Field>
                    <button className="button-primary" type="button" disabled={actionPending === 'create-invite'} onClick={() => void createWorkspaceInvitation()}>生成邀请链接</button>
                    {invitationLink ? <textarea className="invitation-link" readOnly aria-label="邀请链接" rows={3} value={invitationLink} /> : null}
                  </SectionCard> : <p>当前角色没有邀请管理权限。</p>}
                  {canManageWorkspace && selectedWorkspace ? <TeamGovernance key={`${selectedWorkspace.id}-invites`} view="invites" workspaceId={selectedWorkspace.id} revision={state.auditLogs?.length} /> : null}
                </div>
                <div className="workspace-page" hidden={page !== 'members/audit'}>
                  <ContentHeader title="审计记录" />
                  {canManageWorkspace && selectedWorkspace ? <TeamGovernance key={`${selectedWorkspace.id}-audit`} view="audit" workspaceId={selectedWorkspace.id} revision={state.auditLogs?.length} /> : <p>当前角色没有审计查看权限。</p>}
                </div>
              </>
            ) : null}
          </div>

          {activePane === 'overview' ? <aside className="content-secondary">
            <SectionCard description="当前协作状态和权限摘要。" title="协作状态">
              <dl className="context-list">
                <div>
                  <dt>Workspace</dt>
                  <dd>{selectedWorkspace?.name ?? '--'}</dd>
                </div>
                <div>
                  <dt>Project</dt>
                  <dd>{selectedProject?.name ?? '--'}</dd>
                </div>
                <div>
                  <dt>Agent</dt>
                  <dd>{selectedAgent?.name ?? '--'}</dd>
                </div>
                <div>
                  <dt>Topic 状态</dt>
                  <dd>{latestRun ? <StatusPill status={latestRun.status} /> : '未开始'}</dd>
                </div>
              </dl>
            </SectionCard>

              <SectionCard description="Workspace 角色决定长期权限，Topic 角色决定运行时操作权。" title="权限说明">
                <ul className="role-help-list">
                  <li>
                    <strong>Owner / Admin</strong>
                    <span>管理 Workspace、成员、邀请、资源和记忆。</span>
                  </li>
                  <li>
                    <strong>Member</strong>
                    <span>创建 Topic、启动 Run、参与 Handoff。</span>
                  </li>
                  <li>
                    <strong>Viewer</strong>
                    <span>查看过程和结果，不能执行操作。</span>
                  </li>
                </ul>
              </SectionCard>

            <SectionCard description="当前 Workspace 的最新记忆。" title="团队记忆">
              {publishedWorkspaceMemories.length === 0 ? (
                <EmptyState description="保存记忆后，团队成员可以复用这些经验。" title="暂无记忆" />
              ) : (
                <ul className="memory-list compact">
                  {publishedWorkspaceMemories.slice(0, 6).map((memory) => (
                    <li key={memory.id}>
                      <strong>{memory.title}</strong>
                      <span>{memory.content}</span>
                      <small>{memoryScopeLabels[memory.visibility] ?? memory.visibility}</small>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          </aside> : null}
        </div>
      </div>
    </main>
  );
}
