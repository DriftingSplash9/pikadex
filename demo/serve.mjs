// A tiny static file server for dist/, on this computer only. Run: npm run demo   (PORT=8803 by default)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist'), PORT = +process.env.PORT || 8803;
const TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', wasm: 'application/wasm', webp: 'image/webp', avif: 'image/avif', svg: 'image/svg+xml', woff2: 'font/woff2', mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', txt: 'text/plain' };
http.createServer((q, s) => {
  let p; try { p = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { s.writeHead(400).end(); return; }
  const f = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { s.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found'); return; }
  s.writeHead(200, { 'Content-Type': TYPE[path.extname(f).slice(1)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); fs.createReadStream(f).pipe(s);
}).listen(PORT, '127.0.0.1', () => console.log(`Demo: http://localhost:${PORT}`));
