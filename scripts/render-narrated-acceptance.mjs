import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const root = path.resolve(process.argv[2] ?? '');
const evidence = JSON.parse(await readFile(path.join(root, 'result.json'), 'utf8'));
assert.equal(evidence.status, 'passed', 'Only narrate a successful real acceptance');
const output = path.join(root, 'narrated');
await mkdir(output, { recursive: true });
const run = (cmd, args) => {
  const result = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`${cmd}: ${result.stderr || result.stdout}`);
  return result.stdout;
};
const duration = (file) => Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', file]));
const offset = Math.max(0, (evidence.recordingStarts[1] - evidence.recordingStarts[0]) / 1000);
run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', evidence.videos[0], '-i', evidence.videos[1],
  '-filter_complex', `[1:v]tpad=start_duration=${offset}:start_mode=clone[right];[0:v][right]hstack=inputs=2:shortest=1[out]`,
  '-map', '[out]', '-an', '-r', '30', '-c:v', 'libx264', '-preset', 'fast', '-crf', '20', '-pix_fmt', 'yuv420p', path.join(output, 'aligned-original.mp4')]);
const stageTime = (name) => {
  const stage = evidence.stages.find((item) => item.stage === name);
  assert.ok(stage, name);
  return Math.max(0, (Date.parse(stage.time) - evidence.recordingStarts[0]) / 1000);
};
const specs = [
  ['00-two-incognito-login-windows', '双账号登录', '左侧是负责人，右侧是成员。两个独立无痕窗口，分别注册并登录，不共享登录身份。'],
  ['01-both-logged-in', '配置 Agent', '进入团队后，资源管理拆成独立页面。先配置智能体，不用再下滑寻找项目和工具。'],
  ['01a-agent-configuration-page', '独立项目页面', '点击项目管理，切换到单独的项目页面。页面地址独立，浏览器也能前进和后退。'],
  ['01b-project-management-page', '添加团队成员', '创建项目和对话后，进入成员名册，把已注册的同事加入团队。邀请和审计也各有页面。'],
  ['01c-member-management-page', '进入同一对话', '双方进入同一个对话。输入框固定在底部，只有消息区滚动，不需要穿过一整页表单。'],
  ['02-both-same-empty-conversation', '双方直接发送', '负责人先发送，成员直接继续发送。消息同步到两个窗口，忙时按同一队列执行，不需要交接。'],
  ['03-member-sent-visible-to-both', '真实模型回复', '这里保留了真实模型的等待过程。两轮回复完成后，成员的回答正确接上了负责人的前文。'],
  ['04-both-real-replies', '提交记忆草稿', '成员打开团队记忆，新建一条约定并提交。它先进入待审核，不能自动成为已发布记忆。'],
  ['05-memory-draft-shared', '管理员审核发布', '负责人看到同一条草稿并发布。双方看到相同的内容、提交人、审核人和发布状态。'],
  ['06-memory-published-visible-to-both', '全新对话复用记忆', '另建一个没有历史消息的对话。成员没有复制代号，真实模型仍准确答出团队已发布的记忆。'],
  ['07-new-topic-real-memory-recall', '刷新后记录保留', '最后刷新并回到原对话，记录仍保留。多页面、双人聊天和共享记忆均通过本次本地验收。'],
];
const chapters = [];
let browser;
let total = 0;
let srt = '';
const format = (seconds) => {
  const ms = Math.round(seconds * 1000);
  return `${String(Math.floor(ms / 3600000)).padStart(2, '0')}:${String(Math.floor(ms / 60000) % 60).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
};
try {
  browser = await chromium.launch({ executablePath: process.env.AGENT_RELAY_CHROMIUM_PATH || undefined });
  const page = await browser.newPage({ viewport: { width: 1440, height: 144 }, deviceScaleFactor: 1 });
  const base = path.join(output, 'aligned-original.mp4');
  const fullDuration = duration(base);
  for (const [index, [stage, title, text]] of specs.entries()) {
    const start = index === 0 ? 0 : Math.min(fullDuration - 0.1, stageTime(stage));
    const end = index + 1 < specs.length ? Math.min(fullDuration, stageTime(specs[index + 1][0])) : fullDuration;
    const sourceDuration = Math.max(0.1, end - start);
    const voice = path.join(output, `voice-${index}.wav`);
    run('say', ['-v', 'Tingting (中文（中国大陆）)', '-r', '195', '-o', voice, '--file-format=WAVE', '--data-format=LEI16@48000', text]);
    const voiceDuration = duration(voice);
    assert.ok(voiceDuration > 1, 'Narration must not be empty');
    const length = Math.max(sourceDuration, voiceDuration + 0.6);
    await page.setContent(`<style>*{box-sizing:border-box}body{margin:0;background:#141a23;color:#fff;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif}.band{height:144px;padding:18px 40px;display:grid;gap:8px;align-content:center}.label{font-size:16px;color:#94cfc5}.caption{font-size:26px;line-height:1.45;max-width:1360px}</style><div class="band"><div class="label"></div><div class="caption"></div></div>`);
    await page.locator('.label').evaluate((element, value) => { element.textContent = value; }, `${String(index + 1).padStart(2, '0')} / ${specs.length} · ${title} · 左：负责人 A　右：成员 B`);
    await page.locator('.caption').evaluate((element, value) => { element.textContent = value; }, text);
    assert.ok(await page.locator('.caption').evaluate((element) => element.getBoundingClientRect().bottom <= 138), 'Subtitle stays in its independent band');
    const caption = path.join(output, `caption-${index}.png`);
    await page.screenshot({ path: caption });
    const clip = path.join(output, `chapter-${index}.mp4`);
    run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-ss', String(start), '-t', String(sourceDuration), '-i', base,
      '-loop', '1', '-i', caption, '-i', voice, '-filter_complex',
      `[0:v]setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration=${length - sourceDuration + 0.2},pad=1440:924:0:0:color=black[footage];[footage][1:v]overlay=0:780[v];[2:a]apad[a]`,
      '-map', '[v]', '-map', '[a]', '-t', String(length), '-r', '30', '-c:v', 'libx264', '-preset', 'fast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', clip]);
    chapters.push({ index, title, text, sourceStart: start, sourceEnd: end, duration: length, narrationDuration: voiceDuration, outputStart: total, clip });
    srt += `${index + 1}\n${format(total)} --> ${format(total + length)}\n${text}\n\n`;
    total += length;
    console.log('[narrated-video]', title, length.toFixed(1), 'seconds');
  }
  await writeFile(path.join(output, 'chapters.txt'), chapters.map((chapter) => `file '${chapter.clip}'`).join('\n') + '\n');
  await writeFile(path.join(output, 'captions.srt'), srt);
  run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(output, 'chapters.txt'), '-c', 'copy', '-movflags', '+faststart', path.join(output, 'agent-relay-narrated.mp4')]);
  await writeFile(path.join(output, 'script.json'), JSON.stringify({ source: root, voice: 'macOS Tingting, local synthetic Mandarin', sourceAlignmentOffset: offset, editing: 'Continuous source, no acceleration, last-frame holds for narration, captions outside UI', duration: total, chapters }, null, 2));
  console.log('[narrated-video] PASS', path.join(output, 'agent-relay-narrated.mp4'));
} finally { await browser?.close(); }
