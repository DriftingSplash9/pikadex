// v166: packed files (tools/pack.mjs, packed in src/worker.js) against a running local Worker that serves a packed copy. Never the live site.
//   node tools/test/packed-check.mjs http://127.0.0.1:<port> "<test admin passphrase>"
// Every script, style sheet and data file: the Brotli bytes unpack to the same text a browser without Brotli gets, with the right type
// and cache time; asking again gives a 304; signed out gets none of it but the small public probe.
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), BASE = process.argv[2], TPASS = process.argv[3];
if (!TPASS || !/^http:\/\/(127\.0\.0\.1|localhost):/.test(BASE || '')) { console.log('usage: a local address and the test passphrase; never the live site'); process.exit(2); }
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
// node's http, not fetch: fetch unpacks by itself and hides what was sent
const get = (p, h = {}) => new Promise((res, rej) => http.get(BASE + p, { headers: h }, r => { const b = []; r.on('data', d => b.push(d)); r.on('end', () => res({ s: r.statusCode, h: r.headers, b: Buffer.concat(b) })); }).on('error', rej));
const li = await fetch(BASE + '/login', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ u: '', p: TPASS }) }), m = (li.headers.get('set-cookie') || '').match(/s=([^;]*)/);
ok(!!m, 'admin signs in'); const Cookie = 's=' + (m || [])[1], BR = { Cookie, 'Accept-Encoding': 'br' };   // br alone: offered gzip too, the local server turns Brotli into gzip
const PUB = path.join(ROOT, 'public'), TYPE = { js: /javascript/, css: /text\/css/, json: /application\/json/ };
const files = ['battle.js', 'battlefx.js', 'app.css', 'shop.js', 'fx.js', 'deckschool.js', 'deckguide.js', 'sets.json', 'catalog.json', 'setinfo.json', 'cardtypes.json', 'cupdecks.json',
  ...fs.readdirSync(path.join(PUB, 'p')).map(f => 'p/' + f), ...fs.readdirSync(path.join(PUB, 'sets')).map(f => 'sets/' + f)];
for (const f of files) {
  const z = await get('/' + f + '?v=1', BR), n = await get('/' + f + '?v=1', { Cookie, 'Accept-Encoding': 'identity' }), ext = f.split('.').pop();
  let t = null; try { t = zlib.brotliDecompressSync(z.b); } catch {}
  ok(z.s === 200 && z.h['content-encoding'] === 'br' && t && n.s === 200 && !n.h['content-encoding'] && t.equals(n.b) && TYPE[ext].test(z.h['content-type']) && TYPE[ext].test(n.h['content-type'])
    && /max-age=31536000, immutable/.test(z.h['cache-control']) && /accept-encoding/i.test(z.h.vary || ''), `${f}: ${z.b.length} bytes sent for ${fs.statSync(path.join(PUB, f)).size}, the same text either way`);
  if (ext === 'json') ok(t && JSON.stringify(JSON.parse(t)) === JSON.stringify(JSON.parse(fs.readFileSync(path.join(PUB, f), 'utf8'))), `${f}: the data is unchanged`);
}
const a = await get('/battle.js?v=1', BR), again = await get('/battle.js?v=1', { ...BR, 'If-None-Match': a.h.etag || 'none' });
ok(!!a.h.etag && again.s === 304 && !again.b.length, 'asked again with its ETag: 304, nothing sent');
const other = await get('/sprites.json', BR); ok(other.s === 200 && JSON.parse(other.h['content-encoding'] === 'br' ? zlib.brotliDecompressSync(other.b) : other.h['content-encoding'] === 'gzip' ? zlib.gunzipSync(other.b) : other.b), 'a file without a ready-made copy still comes');
ok((await get('/nothing-here.js', BR)).s === 404, 'a missing file is still a 404');
const out = await get('/battle.js', { 'Accept-Encoding': 'br' }), outz = await get('/br/battle.js.br', { 'Accept-Encoding': 'br' });
ok(/text\/html/.test(out.h['content-type']) && /text\/html/.test(outz.h['content-type']), 'signed out: the sign-in page, not the file');
const pr = await get('/packed.txt', { 'Accept-Encoding': 'br' }); ok(pr.h['content-encoding'] === 'br' && zlib.brotliDecompressSync(pr.b).toString() === 'packed files arrive whole\n' && !(await get('/packed.txt')).h['content-encoding'] && (await get('/packed.txt')).b.toString() === 'packed files arrive whole\n', 'the public probe reads right with Brotli and without');
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
