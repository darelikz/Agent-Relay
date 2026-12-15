import logo from '../../../../logo.svg';

interface AuthScreenProps {
  authEmail: string;
  authError: string | null;
  authMode: 'login' | 'register';
  authName: string;
  authPassword: string;
  invitationCode: string;
  isSubmitting: boolean;
  onAuthEmailChange: (value: string) => void;
  onAuthModeChange: (mode: 'login' | 'register') => void;
  onAuthNameChange: (value: string) => void;
  onAuthPasswordChange: (value: string) => void;
  onInvitationCodeChange: (value: string) => void;
  onSubmit: () => void;
}

const authModeCopy = {
  login: {
    description: '进入团队工作台，查看 Agent 执行过程并参与接力。',
    submit: '登录工作台',
    title: '登录 Agent Relay',
  },
  register: {
    description: '创建账号；有邀请码时会自动加入对应 Workspace。',
    submit: '创建账号',
    title: '创建 Agent Relay 账号',
  },
} as const;

export function AuthScreen({
  authEmail,
  authError,
  authMode,
  authName,
  authPassword,
  invitationCode,
  isSubmitting,
  onAuthEmailChange,
  onAuthModeChange,
  onAuthNameChange,
  onAuthPasswordChange,
  onInvitationCodeChange,
  onSubmit,
}: AuthScreenProps) {
  const copy = authModeCopy[authMode];

  return (
    <main className="auth-shell">
      <section className="auth-brand">
        <img alt="Agent Relay Logo" className="auth-logo" src={logo} />
        <div>
          <p className="auth-product-name">Agent Relay</p>
          <h1>团队共享的 Agent 对话</h1>
          <p className="auth-product-description">
            同一个团队、同一个 Agent、同一个对话。成员看到彼此的消息与回复，直接继续处理任务。
          </p>
        </div>
        <ul className="auth-value-list">
          <li>
            <strong>共享对话</strong>
            <span>成员直接发送，Agent 忙时按同一队列依次处理。</span>
          </li>
          <li>
            <strong>异构 Runtime</strong>
            <span>Codex、OpenCode、Claude Code、CodeBuddy 统一接入任务流。</span>
          </li>
          <li>
            <strong>可追溯的过程</strong>
            <span>执行记录、工具审批和审核发布的经验保留在团队里。</span>
          </li>
        </ul>
      </section>

      <section className="auth-panel">
        <div className="auth-tabs" role="tablist" aria-label="登录或注册">
          <button
            aria-selected={authMode === 'login'}
            className={authMode === 'login' ? 'selected' : ''}
            onClick={() => onAuthModeChange('login')}
            role="tab"
            type="button"
          >
            登录
          </button>
          <button
            aria-selected={authMode === 'register'}
            className={authMode === 'register' ? 'selected' : ''}
            onClick={() => onAuthModeChange('register')}
            role="tab"
            type="button"
          >
            注册
          </button>
        </div>

        <div className="auth-copy">
          <h2>{copy.title}</h2>
          <p>{copy.description}</p>
        </div>

        <form
          className="auth-form"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          {authMode === 'register' ? (
            <label>
              <span>姓名</span>
              <input
                autoComplete="name"
                onChange={(event) => onAuthNameChange(event.target.value)}
                placeholder="例如：陈一"
                value={authName}
              />
            </label>
          ) : null}

          <label>
            <span>邮箱</span>
            <input
              autoComplete="email"
              onChange={(event) => onAuthEmailChange(event.target.value)}
              placeholder="you@company.com"
              required
              type="email"
              value={authEmail}
            />
          </label>

          <label>
            <span>密码</span>
            <input
              autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
              minLength={8}
              onChange={(event) => onAuthPasswordChange(event.target.value)}
              placeholder="至少 8 位"
              required
              type="password"
              value={authPassword}
            />
          </label>

          {authMode === 'register' ? (
            <label>
              <span>邀请码（可选）</span>
              <input
                onChange={(event) => onInvitationCodeChange(event.target.value)}
                placeholder="从 Workspace 邀请链接自动带入"
                value={invitationCode}
              />
            </label>
          ) : null}

          <button className="button-primary" disabled={isSubmitting} type="submit">
            {isSubmitting ? '正在提交…' : copy.submit}
          </button>
        </form>

        {authError ? <div className="error-banner">{authError}</div> : null}
      </section>
    </main>
  );
}
