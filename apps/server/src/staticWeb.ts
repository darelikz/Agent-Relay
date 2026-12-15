import { readFile, stat, realpath } from 'node:fs/promises';
import path from 'node:path';
import type { ServerResponse } from 'node:http';

export async function serveWeb(pathname: string, response: ServerResponse): Promise<boolean> {
  const directory = process.env.AGENT_RELAY_WEB_DIR;
  if (!directory || pathname.startsWith('/api/') || pathname === '/health') return false;
  const root = path.resolve(directory);
  const candidate = path.resolve(root, `.${decodeURIComponent(pathname)}`);
  if (candidate !== root && !candidate.startsWith(`${root}${path.sep}`)) {
    response.writeHead(403); response.end(); return true;
  }
  let file = candidate;
  try { if (!(await stat(file)).isFile()) file = path.join(root, 'index.html'); }
  catch { if (path.extname(pathname)) { response.writeHead(404); response.end(); return true; } file = path.join(root, 'index.html'); }
  const contentTypes: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
  const resolved = await realpath(file);
  const realRoot = await realpath(root);
  if (!resolved.startsWith(`${realRoot}${path.sep}`)) { response.writeHead(403); response.end(); return true; }
  const content = await readFile(resolved);
  response.writeHead(200, { 'Content-Type': contentTypes[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': path.extname(file) === '.html' ? 'no-cache' : 'public, max-age=3600' });
  response.end(content);
  return true;
}
