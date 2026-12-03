// The one-file snapshot build (npm run snapshot:build runs tools/snapshot_build.mjs, which uses this): the game's JS and
// CSS in one module and one stylesheet with nothing split off, no public/ copy (the builder embeds the few assets it
// needs), and VITE_SNAPSHOT on so src/snapshot_boot.js unpacks them.
import { defineConfig, mergeConfig } from 'vite';
import base from './vite.config.js';

const stamp = JSON.parse(base.define['import.meta.env.VITE_BUILD']).replace(/^(v[^ ]+?)(-dev)?( |$)/, '$1-snapshot$3');

export default mergeConfig(base, defineConfig({
  publicDir: false,
  define: { 'import.meta.env.VITE_BUILD': JSON.stringify(stamp), 'import.meta.env.VITE_SNAPSHOT': JSON.stringify('1') },
  build: {
    outDir: 'dist-snapshot/.vite', // overridden by the builder (a temp folder); the page is the only output
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    cssCodeSplit: false,
    modulePreload: { polyfill: false },
    reportCompressedSize: false,
    chunkSizeWarningLimit: 4000,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
}));
