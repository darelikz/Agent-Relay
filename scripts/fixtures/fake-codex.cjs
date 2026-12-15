#!/usr/bin/env node
const prompt = process.argv.at(-1) ?? '';
if (process.argv.includes('--version')) {
  console.log('fake-codex 1.0.0');
} else if (prompt.includes('SLOW_RUN')) {
  const parent = process.ppid;
  console.log(JSON.stringify({ type: 'item', item: { text: 'slow fixture started' } }));
  setInterval(() => { if (process.ppid !== parent) process.exit(0); }, 100);
} else if (prompt.includes('CHAT_NEXT')) {
  console.log(JSON.stringify({ type: 'item', item: { text: `SECOND_SHARED_ANSWER; prior=${prompt.includes('FIRST_SHARED_ANSWER')}` } }));
} else if (prompt.includes('CHAT_FIRST')) {
  console.log(JSON.stringify({ type: 'item', item: { text: 'FIRST_STREAM_CHUNK' } }));
  setTimeout(() => console.log(JSON.stringify({ type: 'item', item: { text: 'FIRST_SHARED_ANSWER' } })), 1800);
} else {
  console.log(JSON.stringify({ type: 'item', item: { text: `fixture output; cwd=${process.cwd()}; memory=${prompt.includes('<team-memory>')}` } }));
}
