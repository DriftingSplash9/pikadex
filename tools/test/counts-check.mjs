// v78: card counts don't get lost. Two parts:
//   node tools/test/counts-check.mjs                                    the page's save code (pages/core.js) with a pretend server
//   node tools/test/counts-check.mjs http://127.0.0.1:8871 "<pass>"     the server's POST /api/owned/<SET>, on a local Worker only
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = process.argv[2], TPASS = process.argv[3];
let bad = 0; const ok = (c, msg) => { if (!c) { bad++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const wait = ms => new Promise(r => setTimeout(r, ms)), tag = Date.now().toString(36).slice(-4);
let n = 0; const bid = () => 'chk' + tag + String(++n).padStart(4, '0');

if (!BASE) {
  const src = fs.readFileSync(path.join(ROOT, 'pages/core.js'), 'utf8').replace(/\r\n/g, '\n');
  const a = src.indexOf('/* ---------- saving ---------- */'), b = src.indexOf('/* ---------- buy list ---------- */');
  ok(a > 0 && b > a, 'found the save code');
  const server = {}, seenIds = {};
  const mkServer = o => ({ addCounts: async (code, batch, done) => { o.sent.push(batch.id); if (o.down) throw { code: 'http_503' };
    const s = server[code] || (server[code] = {});
    if (!seenIds[batch.id]) { seenIds[batch.id] = 1; for (const num in batch.d) for (const f in batch.d[num]) { const h = s[num] || (s[num] = {}); h[f] = Math.max(0, (h[f] || 0) + batch.d[num][f]); } }
    if (o.loseAnswer) { o.loseAnswer = false; throw new TypeError('network'); }
    done(); } });
  const page = (store, o) => { const on = {}; o.sent = [];
    const c = { console, setTimeout, clearTimeout, Date, Math, JSON, Object, Set, Map, SETS: {}, prefs: {}, savePrefs() {}, trackSet() {}, status(t, w) { o.status = t; o.warn = !!w; },
      LSK: k => k, owned: {}, cnt: (h, f) => +h[f] || 0, db: mkServer(o), document: { addEventListener: (k, f) => { on[k] = f; } }, addEventListener: (k, f) => { on[k] = f; },
      localStorage: { get length() { return store.size; }, key: i => [...store.keys()][i], getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) } };
    vm.createContext(c); vm.runInContext(src.slice(a, b), c); return { c, on, bump: (...x) => c.bump(...x), run: s => vm.runInContext(s, c) }; };
  const pc = new Map(), ph = new Map(), oPc = {}, oPh = {};
  const A = page(pc, oPc), B = page(ph, oPh);
  A.bump('T1', 1, 'R', 1); B.bump('T1', 2, 'R', 1); await wait(900);
  ok(server.T1 && server.T1[1]?.R === 1 && server.T1[2]?.R === 1, 'two devices adding to one set: both cards are kept');
  ok(pc.size === 0 && ph.size === 0, 'nothing is left waiting after the server said yes');
  oPc.down = true; A.bump('T1', 3, 'R', 1); await wait(900);
  ok(!server.T1[3] && pc.size === 1 && oPc.warn, 'server down: the change is kept on the device and the page says so');
  oPc.down = false; A.on.online(); await wait(50);
  ok(server.T1[3]?.R === 1 && pc.size === 0 && !oPc.warn, 'connection back: it is sent by itself');
  oPc.loseAnswer = true; A.bump('T1', 4, 'R', 1); await wait(900); A.on.online(); await wait(50);
  ok(server.T1[4]?.R === 1 && pc.size === 0, 'the answer got lost and it was sent again: counted once');
  oPc.down = true; A.bump('T1', 5, 'R', 1); A.on.pagehide(); await wait(20);
  const oN = {}, N = page(pc, oN); N.run('flush()'); await wait(50);
  ok(server.T1[5]?.R === 1 && pc.size === 0, 'leaving right after a tap: the next page sends it');
  N.bump('T1', 6, 'R', 1); N.bump('T1', 6, 'R', -1); await wait(900);
  ok(!server.T1[6] && oN.sent.length === 1 && pc.size === 0, 'plus then minus sends nothing');
  N.bump('T1', 7, 'R', -1); ok(pc.size === 0, 'minus on a card you have none of changes nothing');
  // v93: + on a photo-guess card must not move the page under the thumb
  { const k = src.indexOf('function keepPlace('), e = src.indexOf('\nconst photoNote', k), scr = [], y = { v: 300 };
    ok(k > 0 && e > k, 'found keepPlace');
    const el = { parentElement: { getBoundingClientRect: () => ({ top: y.v }) } }, cx = vm.createContext({ Math, window: { scrollBy: o => scr.push(o.top) } });
    vm.runInContext(src.slice(k, e), cx);
    cx.keepPlace(() => el, () => { y.v = 280; }); ok(scr.length === 1 && scr[0] === -20, 'the row got 20px shorter: the page follows by 20px');
    cx.keepPlace(() => el, () => {}); ok(scr.length === 1, 'nothing moved: no scroll');
    let gone = false; cx.keepPlace(() => gone ? null : el, () => { gone = true; }); ok(scr.length === 1, 'the row left the list: no scroll');
    const f = src.indexOf('function setTapFast('); ok(f > 0 && !/\.p\b/.test(src.slice(f, src.indexOf('\n}', f))), 'a photo-guess card redraws one row, not the whole page'); }
  A.run('clearTimeout(timer); clearTimeout(retryT)'); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
}

if (!TPASS || /example\.com/.test(BASE)) { console.log('usage: local base URL and test passphrase; never the live site'); process.exit(2); }
const H = { 'X-Req': '1', 'Content-Type': 'application/json' };
async function login(u, p) {
  const r = await fetch(BASE + '/login', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ u, p }) });
  const m = (r.headers.get('set-cookie') || '').match(/s=([^;]*)/); return r.status === 303 && m && m[1] ? 's=' + m[1] : null;
}
const req = async (ck, method, p, body) => {
  const r = await fetch(BASE + p, { method, redirect: 'manual', headers: { ...H, Cookie: ck || '' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j };
};
const U = 'zzct' + tag, PW = 'counts check pass ' + tag;
const A = await login('', TPASS); ok(!!A, 'admin signs in');
ok((await req(A, 'POST', '/api/admin/users', { name: U, pass: PW })).s === 200, 'admin adds ' + U);
const K = await login(U, PW); ok(!!K, 'member signs in');
const add = (d, id = bid(), ck = K, set = 'SVI') => req(ck, 'POST', '/api/owned/' + set, { id, d });
const c = async (ck = K) => (await req(ck, 'GET', '/api/c/owned')).j.docs.find(x => x.id === 'SVI')?.data;
const before = JSON.stringify(await c(A));
let r = await add({ 1: { R: 1 } }); ok(r.s === 200 && r.j.c[1].R === 1, 'a first card in a new set is saved');
const id = bid(); await add({ 2: { R: 1, H: 2 } }, id); r = await add({ 2: { R: 1, H: 2 } }, id);
ok(r.s === 200 && r.j.again && (await c()).c[2].R === 1 && (await c()).c[2].H === 2, 'the same batch sent twice counts once');
const many = await Promise.all(Array.from({ length: 6 }, (_, i) => add({ [10 + i]: { R: 1 }, 50: { R: 1 } })));
const got = many.filter(x => x.s === 200).length, now = (await c()).c;
ok(got >= 1 && now[50].R === got && Array.from({ length: 6 }, (_, i) => now[10 + i] ? 1 : 0).reduce((x, y) => x + y) === got, `6 saves at the same moment: every accepted one counted (${got} accepted)`);
r = await add({ 1: { R: -5 } }); ok(r.s === 200 && !r.j.c[1], 'a count never goes below zero, and an empty card goes away');
ok(!('ops' in (await c())), 'the list of batch ids is not sent to the page');
for (const [d, why] of [[{ 1: { R: 1.5 } }, 'a half card'], [{ 1: { R: '1' } }, 'text for a number'], [{ __proto__x: { R: 1 } }, 'a bad card number'], [{ 1: 3 }, 'a bad shape'], [[], 'a list']]) ok((await add(d)).s === 400, 'refused: ' + why);
ok((await req(K, 'POST', '/api/owned/SVI', { d: { 1: { R: 1 } } })).s === 400, 'refused: no batch id');
ok((await add({ 1: { R: 1 } }, bid(), '')).s === 401, 'refused: signed out');
ok(JSON.stringify(await c(A)) === before, 'the admin\'s own cards did not change');
// v78: GET /api/changes, the small question pages ask instead of loading every list
const marks = async () => (await req(K, 'GET', '/api/changes')).j.v, list = async k => (await req(K, 'GET', '/api/c/' + k)).j.v;
let m0 = await marks(); ok(m0.owned === await list('owned') && !m0.buylist && await list('buylist') === '0', 'a list and the changes answer carry the same mark; an empty list is 0');
await add({ 60: { R: 1 } }); let m1 = await marks(); ok(m1.owned !== m0.owned, 'a new card changes the mark');
await req(K, 'PUT', '/api/d/buylist/x1', { a: 1 }); await req(K, 'PUT', '/api/d/buylist/x2', { a: 1 }); m0 = await marks();
await req(K, 'DELETE', '/api/d/buylist/x1'); m1 = await marks(); ok(m1.buylist !== m0.buylist && m1.owned === m0.owned, 'removing something changes only its own list\'s mark');
ok((await req('', 'GET', '/api/changes')).s === 401, 'refused: changes when signed out');
ok((await req(A, 'DELETE', '/api/admin/users/' + U)).s < 500, 'clean up the member');
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
