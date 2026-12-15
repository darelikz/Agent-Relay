import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const root = path.resolve(process.argv[2] ?? '');
const evidence = JSON.parse(await readFile(path.join(root, 'result.json'), 'utf8'));
assert.equal(evidence.status, 'passed');
assert.equal(evidence.readableRecording, true, 'Use a new slow-action recording, not the fast historical capture');
const output = path.join(root, 'focused');
await mkdir(output, { recursive: false });
const run = (cmd, args) => {
  const result = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`${cmd}: ${result.stderr}`);
  return result.stdout;
};
const duration = (file) => Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', file]));
const stage = (name) => {
  const item = evidence.stages.find((entry) => entry.stage === name);
  assert.ok(item, name);
  return Math.max(0, (Date.parse(item.time) - evidence.recordingStarts[0]) / 1000);
};
const offset = Math.max(0, (evidence.recordingStarts[1] - evidence.recordingStarts[0]) / 1000);
const base = path.join(output, 'aligned.mp4');
run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', evidence.videos[0], '-i', evidence.videos[1], '-filter_complex',
  `[1:v]tpad=start_duration=${offset}:start_mode=clone[right];[0:v][right]hstack=inputs=2:shortest=1[v]`, '-map', '[v]', '-an', '-r', '30',
  '-c:v', 'libx264', '-preset', 'fast', '-crf', '20', '-pix_fmt', 'yuv420p', base]);
const films = [
  { name: 'collaboration', title: '协作工作', chapters: [
    ['02-both-same-empty-conversation', '03-owner-sent-visible-to-both', '同一个对话', '左侧是负责人 A，右侧是成员 B。两人独立登录，进入同一个团队、同一个对话。输入框固定在底部。'],
    ['03-owner-sent-visible-to-both', '03-member-sent-visible-to-both', '成员直接参与', 'A 发送的消息同步到 B 的窗口。B 可以直接继续发送，不需要转交或者接受操作权。'],
    ['03-member-sent-visible-to-both', '04-both-real-replies', '共享执行队列', '助手忙时，B 的请求进入同一队列。两端看到相同的消息和执行状态，这里保留真实模型等待过程。'],
    ['04-both-real-replies', null, '连续上下文', '两轮真实回复都已完成。B 的回复正确使用了 A 的项目材料。双方看到同一份历史，而不是各自的聊天。'],
  ] },
  { name: 'team-memory', title: '团队记忆', chapters: [
    ['04-both-real-replies', '05-memory-draft-shared', '提交共享记忆', 'B 打开团队记忆，新建一条约定。先填写内容和范围，再提交草稿；它不会直接变成已发布记忆。'],
    ['05-memory-draft-shared', '06-memory-published-visible-to-both', '审核与发布', 'A 在自己的窗口看到同一条草稿，审核后发布。两端同步显示提交人、审核人和发布状态。'],
    ['06-memory-published-visible-to-both', '07-new-topic-real-memory-recall', '在新对话中复用', '另建一个没有历史消息的对话。B 只询问团队约定，不把记忆代号复制到问题里，测试是否能跨对话使用。'],
    ['07-new-topic-real-memory-recall', null, '真实模型验证', '真实模型正确答出了已发布记忆中的代号。此结果验证团队记忆复用，不只是记住上一轮聊天。'],
  ] },
];
let browser;
const reports = [];
const timecode = (time) => {
  const ms = Math.round(time * 1000);
  return `${String(Math.floor(ms / 3600000)).padStart(2, '0')}:${String(Math.floor(ms / 60000) % 60).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
};
try {
  browser = await chromium.launch({ executablePath: process.env.AGENT_RELAY_CHROMIUM_PATH || undefined });
  const page = await browser.newPage({ viewport: { width: 1440, height: 160 } });
  for (const film of films) {
    const clips = [];
    const chapters = [];
    let total = 0;
    let subtitles = '';
    for (const [index, [startStage, endStage, title, text]] of film.chapters.entries()) {
      const start = stage(startStage);
      const end = endStage ? stage(endStage) : start + 0.2;
      const sourceDuration = Math.max(0.2, end - start);
      const voice = path.join(output, `${film.name}-${index}.wav`);
      run('say', ['-v', 'Tingting (中文（中国大陆）)', '-r', '170', '-o', voice, '--file-format=WAVE', '--data-format=LEI16@48000', text]);
      const voiceDuration = duration(voice);
      assert.ok(voiceDuration > 2);
      const speedFactor = 2;
      const stretched = sourceDuration * speedFactor;
      const length = Math.max(18, stretched, voiceDuration + 3);
      await page.setContent(`<style>*{box-sizing:border-box}body{margin:0;background:#151c26;color:#fff;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif}.band{height:160px;padding:20px 44px;display:grid;gap:10px;align-content:center}.label{font-size:18px;color:#9ad8c9}.caption{font-size:27px;line-height:1.5;max-width:1352px}</style><div class="band"><div class="label"></div><div class="caption"></div></div>`);
      await page.locator('.label').evaluate((element, value) => { element.textContent = value; }, `${film.title} · ${index + 1} / 4 · ${title} · 左 A / 右 B`);
      await page.locator('.caption').evaluate((element, value) => { element.textContent = value; }, text);
      assert.ok(await page.locator('.caption').evaluate((element) => element.getBoundingClientRect().bottom < 154));
      const caption = path.join(output, `${film.name}-${index}.png`);
      await page.screenshot({ path: caption });
      const clip = path.join(output, `${film.name}-${index}.mp4`);
      run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-ss', String(start), '-t', String(sourceDuration), '-i', base, '-loop', '1', '-i', caption, '-i', voice,
        '-filter_complex', `[0:v]setpts=${speedFactor}*(PTS-STARTPTS),tpad=stop_mode=clone:stop_duration=${Math.max(0, length - stretched) + 0.5},pad=1440:940:0:0:color=black[footage];[footage][1:v]overlay=0:780[v];[2:a]apad[a]`,
        '-map', '[v]', '-map', '[a]', '-t', String(length), '-r', '30', '-c:v', 'libx264', '-preset', 'fast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', clip]);
      clips.push(clip);
      chapters.push({ title, text, sourceStart: start, sourceEnd: end, sourceDuration, speedFactor, outputStart: total, duration: length, voiceDuration });
      subtitles += `${index + 1}\n${timecode(total)} --> ${timecode(total + length)}\n${text}\n\n`;
      total += length;
      console.log('[focused-video]', film.name, title, length.toFixed(1), 'seconds');
    }
    const concat = path.join(output, `${film.name}-concat.txt`);
    await writeFile(concat, clips.map((file) => `file '${file}'`).join('\n') + '\n');
    const destination = path.join(output, `${film.name}.zh-CN.mp4`);
    run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', concat, '-c', 'copy', '-movflags', '+faststart', destination]);
    await writeFile(path.join(output, `${film.name}.zh-CN.srt`), subtitles);
    const actual = duration(destination);
    assert.ok(Math.abs(actual - total) < 0.4);
    reports.push({ name: film.name, duration: actual, file: destination, chapters });
  }
  await writeFile(path.join(output, 'editing-report.json'), JSON.stringify({ status: 'passed', source: root, voice: 'Local macOS synthetic Mandarin, 170 words/minute',
    editing: 'Re-recorded with 650ms action delay and 3.5s page holds, footage at half speed, minimum18 seconds per chapter, captions outside UI; original timing is not inferred from output.', reports }, null, 2));
  console.log('[focused-video] PASS', output);
} finally { await browser?.close(); }
