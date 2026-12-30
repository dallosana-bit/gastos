import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

/**
 * Bundles the deployed API into one file, index.mjs, which is a name Vercel
 * recognises as an Express entry point. Our own code and the shared workspace
 * package go into the bundle; npm packages stay as normal imports and are
 * picked up from node_modules.
 */
const { dependencies } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

await build({
  entryPoints: ['src/vercel.ts'],
  outfile: 'index.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external: Object.keys(dependencies).filter((name) => !name.startsWith('@gastos/')),
  logLevel: 'info',
});
