import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { build } = createRequire(import.meta.url)('esbuild');
const dir = fileURLToPath(new URL('.', import.meta.url));
await build({
  absWorkingDir: dir,
  entryPoints: ['src/main.js'],
  outfile: 'wonderland.js',
  alias: { three: './vendor/three' },
  bundle: true,
  minify: true,
  legalComments: 'eof',
  target: 'es2020',
});
