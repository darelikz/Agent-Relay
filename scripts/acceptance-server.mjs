import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { copyFile, chmod, mkdir, appendFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(path.join(root, 'package.json'));
const availablePort = () => new Promise((resolve, reject) => {
  const server = createServer();
  server.on('error', reject);
  server.listen(0, '127.0.0.1', () => {
    const port = server.address().port;
    server.close(() => resolve(port));
  });
});

export async function startAcceptanceServer(outputRoot, { fakeRuntime = true, staticWeb = false, bundled = false } = {}) {
  await mkdir(path.join(outputRoot, 'bin'), { recursive: true });
  const cli = path.join(outputRoot, 'bin', process.platform === 'win32' ? 'codex.cmd' : 'codex');
  await copyFile(path.join(root, 'scripts/fixtures/fake-codex.cjs'), cli);
  await chmod(cli, 0o755);
  const apiPort = await availablePort();
  let webPort = await availablePort();
  while (webPort === apiPort) webPort = await availablePort();
  const baseUrl = `http://127.0.0.1:${staticWeb ? apiPort : webPort}`;
  const children = [];
  const logWrites = [];
  const env = {
    ...process.env,
    PORT: String(apiPort), HOST: '127.0.0.1',
    AGENT_RELAY_STATE_FILE: path.join(outputRoot, 'state.json'),
    AGENT_RELAY_RUNTIME_CWD: outputRoot,
    AGENT_RELAY_ALLOWED_ORIGINS: baseUrl,
    AGENT_RELAY_API_URL: `http://127.0.0.1:${apiPort}`,
    AGENT_RELAY_WEB_DIR: staticWeb ? path.join(root, 'apps/web/dist') : '',
    PATH: fakeRuntime ? `${path.dirname(cli)}${path.delimiter}${process.env.PATH ?? ''}` : process.env.PATH,
  };
  const launch = (args, cwd, name) => {
    const child = spawn(process.execPath, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    children.push(child);
    child.on('error', (error) => logWrites.push(appendFile(path.join(outputRoot, `${name}.log`), `${error.message}\n`)));
    for (const stream of [child.stdout, child.stderr]) {
      stream.on('data', (data) => logWrites.push(appendFile(path.join(outputRoot, `${name}.log`), data)));
    }
    return child;
  };
  const stop = async () => {
    await Promise.all(children.map((child) => new Promise((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) return resolve();
      const timeout = setTimeout(() => child.kill('SIGKILL'), 5000);
      child.once('exit', () => { clearTimeout(timeout); resolve(); });
      child.kill('SIGTERM');
    })));
    await Promise.all(logWrites);
  };
  try {
    launch(bundled ? [path.join(root, 'dist/server.mjs')] : ['--import', require.resolve('tsx'), 'src/index.ts'], path.join(root, 'apps/server'), 'api');
    const webRequire = createRequire(path.join(root, 'apps/web/package.json'));
    const vite = path.join(path.dirname(webRequire.resolve('vite/package.json')), 'bin/vite.js');
    if (!staticWeb) launch([vite, '--host', '127.0.0.1', '--port', String(webPort), '--strictPort'], path.join(root, 'apps/web'), 'web');
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      if (children.some((child) => child.exitCode !== null)) throw new Error('Acceptance service exited; see logs');
      try {
        const health = await fetch(`http://127.0.0.1:${apiPort}/health`);
        const web = await fetch(baseUrl);
        if (health.ok && web.ok) return {
          baseUrl, apiUrl: `http://127.0.0.1:${apiPort}`, stop,
          interrupt: async () => {
            const api = children[0];
            const exited = new Promise((resolve) => api.once('exit', resolve));
            api.kill('SIGKILL');
            await exited;
          },
        };
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('Acceptance server readiness timeout');
  } catch (error) {
    await stop();
    throw error;
  }
}
