import { defineConfig } from 'vite';
import { execSync } from 'node:child_process';
import pkg from './package.json' with { type: 'json' };

// Build stamp shown in the game for UAT: v<version>.<run> · <sha>.
const sha = (process.env.GITHUB_SHA || (() => { try { return execSync('git rev-parse HEAD').toString(); } catch { return ''; } })()).trim().slice(0, 7);
const run = process.env.GITHUB_RUN_NUMBER;
const stamp = `v${pkg.version}${run ? '.' + run : '-dev'}${sha ? ' · ' + sha : ''}`;

export default defineConfig({
  // relative base: works on GitHub Pages under /life_simulator/ and from a local file server
  base: './',
  define: { 'import.meta.env.VITE_BUILD': JSON.stringify(stamp) },
  build: { outDir: 'dist', emptyOutDir: true, assetsInlineLimit: 0, chunkSizeWarningLimit: 2000 },
});
