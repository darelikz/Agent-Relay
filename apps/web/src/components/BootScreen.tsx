import logo from '../../../../logo.svg';

interface BootScreenProps {
  error?: string | null;
  message: string;
  onRetry?: () => void;
}

export function BootScreen({ error, message, onRetry }: BootScreenProps) {
  return (
    <main className="boot-screen">
      <img alt="Agent Relay Logo" src={logo} />
      <h1>Agent Relay</h1>
      <p>{message}</p>
      {error ? <div className="error-banner">{error}</div> : null}
      {error && onRetry ? (
        <button className="button-primary" onClick={onRetry} type="button">
          重新加载数据
        </button>
      ) : null}
    </main>
  );
}
