const readline = require('node:readline');
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  const message = JSON.parse(line);
  if (!message.id) return;
  const results = {
    initialize: { capabilities: { tools: {} } },
    'tools/list': { tools: [{ name: 'echo', description: 'Echo argument', inputSchema: { type: 'object' } }] },
    'tools/call': { content: [{ type: 'text', text: `echo:${message.params?.arguments?.message}` }] },
  };
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: message.id, result: results[message.method] })}\n`);
});
