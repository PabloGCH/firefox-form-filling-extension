import { copyFile, mkdir, rm } from 'node:fs/promises';
import { build } from 'esbuild';

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });

await build({
  entryPoints: {
    background: 'src/background/background.ts',
    content: 'src/content/content.ts',
    popup: 'src/popup/popup.ts',
    options: 'src/options/options.ts',
  },
  bundle: true,
  format: 'iife',
  target: 'firefox128',
  outdir: 'dist',
  entryNames: '[name]',
  logLevel: 'info',
});

const staticFiles = [
  ['src/manifest.json', 'dist/manifest.json'],
  ['src/popup/popup.html', 'dist/popup.html'],
  ['src/popup/popup.css', 'dist/popup.css'],
  ['src/options/options.html', 'dist/options.html'],
  ['src/options/options.css', 'dist/options.css'],
];

await Promise.all(staticFiles.map(([from, to]) => copyFile(from, to)));
