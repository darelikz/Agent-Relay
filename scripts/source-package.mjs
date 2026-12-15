import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const excludedSegments = new Set(['node_modules', '.pnpm-store', '.data', '.acceptances', '.git', 'dist', 'coverage',
  '.release', '.codex', '.agents', '.aws', '.ssh', '.huashu', 'tasks', 'logo-candidates']);
const excludedFiles = new Set(['package-lock.json', '.DS_Store', 'docs/RECOVERY.md', 'docs/SHARED_CONVERSATION_RECOVERY.md', 'scripts/capture-ui.mjs',
  'docs/media/walkthrough.zh-CN.mp4', 'docs/media/walkthrough.zh-CN.srt']);

export function includeSourcePath(relative) {
  const file = relative.replaceAll(path.sep, '/');
  const segments = file.split('/');
  if (segments.some((segment) => excludedSegments.has(segment) || segment === '.DS_Store' || segment === '.npmrc' ||
    (segment.startsWith('.env') && !['.env.example', '.env.sample'].includes(segment)))) return false;
  if (excludedFiles.has(file) || ['docs/code-map', 'docs/antigravity', 'docs/assets'].some((prefix) => file === prefix || file.startsWith(`${prefix}/`))) return false;
  return !/\.(log|pem|key|p12|pfx|tsbuildinfo)$/i.test(file);
}

export async function listSourceFiles(root) {
  const files = [];
  const visit = async (directory, relative = '') => {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const file = path.join(relative, entry.name);
      if (!includeSourcePath(file)) continue;
      if (entry.isSymbolicLink()) throw new Error(`Source package refuses symlink: ${file}`);
      if (entry.isDirectory()) await visit(path.join(directory, entry.name), file);
      else if (entry.isFile()) files.push(file.replaceAll(path.sep, '/'));
    }
  };
  await visit(root);
  return files.sort();
}

export async function copyPublicSource(root, destination) {
  await mkdir(destination, { recursive: false });
  const files = await listSourceFiles(root);
  for (const file of files) {
    const target = path.join(destination, file);
    await mkdir(path.dirname(target), { recursive: true });
    await cp(path.join(root, file), target);
  }
  return files;
}

export async function checkSource(root) {
  const files = await listSourceFiles(root);
  const fileSet = new Set(files);
  const issues = [];
  const secretPattern = /(?:sk-[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[0-9A-Z]{16}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/;
  for (const file of files.filter((name) => /\.(md|mjs|cjs|ts|tsx|json|yaml|yml)$/.test(name))) {
    const text = await readFile(path.join(root, file), 'utf8');
    if (file !== 'scripts/source-package.mjs' && secretPattern.test(text)) issues.push(`Potential credential in ${file}`);
    if (file.endsWith('.md')) for (const match of text.matchAll(/!?\[[^\]\n]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
      const target = match[1];
      if (/^(https?:|mailto:|#)/.test(target)) continue;
      const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(file), target.split('#')[0]));
      if (!fileSet.has(resolved)) issues.push(`Unavailable public link: ${file} -> ${target}`);
    }
  }
  return { files, issues };
}

export async function writeSourceManifest(root, destination) {
  const result = await checkSource(root);
  await writeFile(destination, JSON.stringify({ status: result.issues.length ? 'failed' : 'passed', fileCount: result.files.length,
    files: result.files, issues: result.issues, scope: 'Publication selection, common credential patterns and relative Markdown links; not a full security audit' }, null, 2));
  return result;
}
