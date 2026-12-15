import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { listSourceFiles } from './source-package.mjs';

const root = path.resolve(import.meta.dirname, '..');
const files = await listSourceFiles(root);
const findings = [];
const emails = new Map();
const patterns = [
  ['personal absolute path', /\/(?:Users|home)\/[A-Za-z0-9_.-]+\//],
  ['private session log', /rollout-\d{4}-\d{2}-\d{2}T/],
  ['private key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ['credential pattern', /(?:sk-[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[0-9A-Z]{16})/],
];
for (const file of files.filter((name) => /\.(md|html|mjs|cjs|ts|tsx|json|ya?ml|srt)$/.test(name))) {
  const text = await readFile(path.join(root, file), 'utf8');
  for (const [index, line] of text.split('\n').entries()) {
    for (const [kind, pattern] of patterns) if (pattern.test(line)) findings.push({ file, line: index + 1, kind });
    for (const match of line.matchAll(/[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g)) {
      const domain = match[1].toLowerCase();
      if (!['example.com', 'example.test', 'company.com'].includes(domain) && !domain.endsWith('.local'))
        findings.push({ file, line: index + 1, kind: 'email needs manual review' });
      emails.set(domain, (emails.get(domain) ?? 0) + 1);
    }
  }
}
const metadata = [];
for (const file of files.filter((name) => /\.(mp4|png)$/.test(name))) {
  if (file.endsWith('.png')) {
    const buffer = await readFile(path.join(root, file));
    let offset = 8;
    const sensitiveChunks = [];
    while (offset + 12 <= buffer.length) {
      const length = buffer.readUInt32BE(offset);
      const type = buffer.toString('ascii', offset + 4, offset + 8);
      if (['eXIf', 'tEXt', 'zTXt', 'iTXt'].includes(type)) sensitiveChunks.push(type);
      offset += length + 12;
    }
    metadata.push({ file, textOrExifChunks: sensitiveChunks });
    if (sensitiveChunks.length) findings.push({ file, kind: 'image metadata needs manual review' });
  } else {
    const result = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format_tags', '-of', 'json', path.join(root, file)], { encoding: 'utf8' });
    assert.equal(result.status, 0, 'ffprobe is required for public video metadata inspection');
    const tags = JSON.parse(result.stdout).format?.tags ?? {};
    metadata.push({ file, metadataKeys: Object.keys(tags) });
    for (const key of Object.keys(tags)) if (!['major_brand', 'minor_version', 'compatible_brands', 'encoder'].includes(key)) findings.push({ file, kind: `video metadata needs manual review: ${key}` });
  }
}
const license = await readFile(path.join(root, 'LICENSE'), 'utf8');
const copyright = license.split('\n').find((line) => line.startsWith('Copyright')) ?? 'No copyright attribution found';
const output = path.join(root, '.acceptances', 'public-privacy', new Date().toISOString().replace(/[:.]/g, '-'));
await mkdir(output, { recursive: true });
const report = { status: findings.length ? 'needs-review' : 'passed', selectedFileCount: files.length, findings,
  testEmailDomains: [...emails.keys()], metadata, retainedCopyright: copyright,
  scope: 'Selected public source/text/media metadata only. No state or private CLI files inspected. Does not replace visual review or identify every possible secret.' };
await writeFile(path.join(output, 'result.json'), JSON.stringify(report, null, 2));
console.log('[public-privacy]', report.status, output);
if (findings.length) { console.log(JSON.stringify(findings, null, 2)); process.exitCode = 1; }
