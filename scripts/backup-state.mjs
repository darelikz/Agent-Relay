import path from 'node:path';
import { backupState } from './state-backup.mjs';
const stateFile = path.resolve(process.argv[2] ?? process.env.AGENT_RELAY_STATE_FILE ?? '.data/state.json');
const output = path.resolve(process.argv[3] ?? `.data/backups/${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
await backupState(stateFile, output);
console.log('[backup] saved', output);
