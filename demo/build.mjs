// Builds the demo into dist/: everything in public/, plus the real Worker bundled as a service worker. Run: npm run demo:build
import { build } from 'esbuild';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.dirname(HERE), OUT = path.join(ROOT, 'dist');
fs.rmSync(OUT, { recursive: true, force: true }); fs.cpSync(path.join(ROOT, 'public'), OUT, { recursive: true });
for (const f of ['index.html', 'demo-ui.js']) fs.copyFileSync(path.join(HERE, f), path.join(OUT, f));
fs.copyFileSync(createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm-browser.wasm'), path.join(OUT, 'sql-wasm.wasm'));
await build({ entryPoints: [path.join(HERE, 'sw.js')], outfile: path.join(OUT, 'demo-sw.js'), bundle: true, minify: true, format: 'iife', target: 'es2022', platform: 'browser', loader: { '.sql': 'text' },
  define: { fetch: '__demoFetch', caches: '__demoCaches', Response: '__demoResponse' }, logLevel: 'warning', logOverride: { 'duplicate-object-key': 'silent' } });
console.log('dist/ is ready: serve it from the root of any address (npm run demo).');
