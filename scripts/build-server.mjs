import { createRequire } from 'node:module';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(path.join(root, 'package.json'));
const tsxRequire = createRequire(require.resolve('tsx/package.json'));
const { build } = tsxRequire('esbuild');
await build({ entryPoints: [path.join(root, 'apps/server/src/index.ts')], outfile: path.join(root, 'dist/server.mjs'),
  bundle: true, platform: 'node', format: 'esm', target: 'node22', sourcemap: false,
  define: { 'process.env.AGENT_RELAY_BUNDLED': '"1"' } });
