// v63 (audit 10): the nonce CSP. Part 1 reads the source; part 2 runs against a local Worker (tools/test/gate.mjs starts one), never the live site.
//   node tools/test/csp-check.mjs                                   (source only)
//   node tools/test/csp-check.mjs http://127.0.0.1:<port> "<test admin passphrase>"
// 1. No page source or script writes an inline event handler (onerror="...", onclick=...): under the CSP they would silently not run.
//    Pictures use data-err (public/see.js) instead.
// 2. Every page (signed in: Binder, Packs, Battle, Trade, Account, Price history, Don't Press; signed out: sign-in, join) sends a
//    script-src with a nonce and no 'unsafe-inline', and every <script> on it carries that same nonce; two loads get different nonces;
//    a page asked for with If-None-Match comes back whole (200), never 304 with a new nonce for an old copy.
// Exits 1 on any failure.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let bad = 0; const ok = (c, msg) => { if (!c) { bad++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const MUTATE = process.argv.includes('broken');   // test the test: a made-up handler must be found
const HANDLER = /[\s"'`<](on(?:error|load|click|submit|change|input|mouse\w+|key\w+|focus|blur|pointer\w+|touch\w+))\s*=\s*["'`\\]/i;
const srcFiles = [...fs.readdirSync(path.join(ROOT, 'pages')).map(f => 'pages/' + f),
  ...fs.readdirSync(path.join(ROOT, 'public')).filter(f => /\.(js|html)$/.test(f) && !['app.html', 'packs.html', 'battle.html'].includes(f)).map(f => 'public/' + f), 'src/worker.js'];
for (const f of srcFiles) {
  let t = fs.readFileSync(path.join(ROOT, f), 'utf8'); if (MUTATE && f === 'pages/core.js') t += '\nconst x = `<img onerror="1">`;';
  const lines = t.split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => HANDLER.test(l) && !/^\s*(\/\/|\*)/.test(l));
  ok(!lines.length, `${f}: no inline event handlers` + (lines.length ? ' — line ' + lines.map(([n]) => n).join(', ') : ''));
}
const BASE = process.argv[2] && /^http/.test(process.argv[2]) ? process.argv[2] : '', TPASS = process.argv[3];
if (BASE) {
  if (/example\.com/.test(BASE)) { console.log('never the live site'); process.exit(2); }
  const login = async () => { const r = await fetch(BASE + '/login', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ u: '', p: TPASS }) });
    const m = (r.headers.get('set-cookie') || '').match(/s=([^;]*)/); return m ? 's=' + m[1] : ''; };
  const ck = await login(); ok(!!ck, 'admin signs in');
  const page = async (p, cookie, extra = {}) => { const r = await fetch(BASE + p, { redirect: 'manual', headers: { Cookie: cookie || '', Accept: 'text/html', ...extra } }); return { s: r.status, csp: r.headers.get('content-security-policy') || '', etag: r.headers.get('etag'), html: await r.text() }; };
  const nonces = new Set();
  for (const [p, cookie] of [['/', ck], ['/packs', ck], ['/battle', ck], ['/trade', ck], ['/account', ck], ['/prices.html', ck], ['/button.html', ck], ['/', ''], ['/join', '']]) {
    const r = await page(p, cookie), label = p + (cookie ? '' : ' (signed out)');
    const m = r.csp.match(/script-src ([^;]*)/), src = m ? m[1] : '', n = (src.match(/'nonce-([^']+)'/) || [])[1];
    ok(r.s === 200 && !!n && !/unsafe-inline/.test(src), `${label}: 200, script-src has a nonce and no 'unsafe-inline'`);
    const tags = r.html.match(/<script\b[^>]*>/gi) || [];
    ok(tags.length > 0 && tags.every(t => t.includes(`nonce="${n}"`)), `${label}: all ${tags.length} <script> tags carry the page's nonce`);
    ok(!HANDLER.test(r.html.replace(/<script\b[\s\S]*?<\/script>/gi, '')), `${label}: no inline event handlers in the page`);
    ok(!r.etag, `${label}: no ETag (so no 304 with an old nonce)`);
    if (n) nonces.add(n);
  }
  ok(nonces.size === 9, 'every load got its own nonce');
  const c = await page('/trade', ck, { 'If-None-Match': '"anything"', 'If-Modified-Since': new Date().toUTCString() });
  ok(c.s === 200 && c.html.length > 1000, 'a conditional page request still gets the whole page (200)');
}
console.log(bad ? `csp-check: ${bad} failed` : 'csp-check: all passed');
process.exit(bad ? 1 : 0);
