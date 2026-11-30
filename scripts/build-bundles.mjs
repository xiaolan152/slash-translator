import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const distDir = resolve(rootDir, 'dist');
mkdirSync(distDir, { recursive: true });

const banner = {
  js: [
    'import { createRequire as __createRequire } from "node:module";',
    'const require = __createRequire(import.meta.url);',
  ].join('\n'),
};

const targets = [
  { entry: resolve(rootDir, 'src', 'server', 'index.ts'), out: resolve(distDir, 'server.mjs') },
  { entry: resolve(rootDir, 'src', 'watcher', 'index.ts'), out: resolve(distDir, 'watcher.mjs') },
  { entry: resolve(rootDir, 'src', 'hook', 'session-start.ts'), out: resolve(distDir, 'session-start.mjs') },
];

for (const target of targets) {
  await build({
    entryPoints: [target.entry],
    outfile: target.out,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    sourcemap: false,
    minify: false,
    banner,
  });
  console.log(`Built ${target.out}`);
}
