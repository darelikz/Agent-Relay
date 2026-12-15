import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

export async function lockStateFile(stateFile: string): Promise<() => Promise<void>> {
  const lockFile = `${stateFile}.lock`;
  await mkdir(path.dirname(stateFile), { recursive: true });
  try {
    await writeFile(lockFile, String(process.pid), { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    const pid = Number(await readFile(lockFile, 'utf8'));
    const locked = (owner: string) => new Error(
      `state_file_locked: ${stateFile} (${owner}). ` +
      '已有实例正在使用此数据，或无法确认锁的持有者。请使用已运行的服务，或在原终端按 Ctrl+C 停止后再启动。' +
      '如需独立实例，请指定新的 AGENT_RELAY_STATE_FILE 和未占用端口；不要删除活动锁。',
    );
    if (!Number.isSafeInteger(pid) || pid <= 0) throw locked('unknown PID');
    try { process.kill(pid, 0); throw locked(`PID ${pid}`); }
    catch (reason) { if ((reason as NodeJS.ErrnoException).code !== 'ESRCH') throw reason; }
    await rm(lockFile);
    await writeFile(lockFile, String(process.pid), { flag: 'wx', mode: 0o600 });
  }
  return () => rm(lockFile, { force: true });
}
