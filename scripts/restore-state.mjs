import path from 'node:path';
import { restoreState } from './state-backup.mjs';
if (!process.argv[2]) throw new Error('Usage: node scripts/restore-state.mjs <backup.json> [state.json]');
await restoreState(path.resolve(process.argv[2]), path.resolve(process.argv[3] ?? process.env.AGENT_RELAY_STATE_FILE ?? '.data/state.json'));
console.log('[restore] completed');
