// v99: the game (wallet, slabs, shop) and the virtual cards are saved in one piece. Two parts:
//   node tools/test/vrev-check.mjs                                    the page's save code (pages/core.js), two pages on a pretend server
//   node tools/test/vrev-check.mjs http://127.0.0.1:8871 "<pass>"     the server's POST /api/vgame/save, on a local Worker only
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = process.argv[2], TPASS = process.argv[3];
let bad = 0; const ok = (c, msg) => { if (!c) { bad++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
// the wait is many short ones, not one long one: if the PC stalls for a moment, the page's own timers still get their turns
const wait = async (ms = 20) => { for (let t = 0; t < ms; t += 5) await new Promise(r => setTimeout(r, Math.min(5, ms))); }, cp = o => JSON.parse(JSON.stringify(o));

if (!BASE) {
  const src = fs.readFileSync(path.join(ROOT, 'pages/core.js'), 'utf8').replace(/\r\n/g, '\n');
  const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); ok(i > 0 && j > i, 'found ' + a.slice(0, 40)); return src.slice(i, j); };
  const code = cut('/* ---------- game saving ---------- */', '/* ---------- end of game saving ---------- */') + cut('function opPend(){', '\nfunction opMark(){')
    + cut("  db.collection('vbinder').onSnapshot(", "  db.collection('xsets')");
  const world = () => ({ state: { wallet: 100, era: 2, rev: 5 }, vb: { SVI: { c: { 1: { R: 5 } }, era: 2 } } });
  const page = async W => {
    const subs = {}, o = { msg: '', sent: 0 };
    const load = async c => { const docs = c === 'vgame' ? [['state', W.state]] : Object.entries(W.vb), s = cp(docs); await wait(1); subs[c]({ docs: s.map(([id, d]) => ({ id, data: () => d })), metadata: {} }); };
    const c = { console, setTimeout: (f, ms) => setTimeout(f, Math.min(ms, 15)), clearTimeout, queueMicrotask, Date, Math, JSON, Object, Set, Map, Promise, GAME_ERA: 2, DAILY: 0, PAGE: 'packs', view: { name: 'x' }, window: {}, document: { querySelectorAll: () => [] },
      op: null, vb: {}, vstate: { wallet: 0 }, vstateLoaded: false, vbLoaded: false, dailyAmt: () => 1, today: () => 'd', bootCheck() {}, ovClaimSync() {}, render() {}, renderGame() {}, renderSet() {}, renderVBinder() {}, opBal() {}, opMark() {}, errLog() {}, errLogSend() {},
      status: m => { o.msg = m; }, toast() {}, addEventListener() {}, closeOpening() { c.op = null; },
      db: { collection: k => ({ onSnapshot: f => { subs[k] = f; } }), reload: load,
        async saveGame(b) { b = cp(b); o.sent++; await wait(1); if (o.down) throw { code: 'http_503' }; if (W.state.op === b.id) return { rev: W.state.rev };
          const vb = cp(W.vb); let stale = b.base !== W.state.rev;
          for (const s in b.cards) for (const n in b.cards[s]) for (const f in b.cards[s][n]) { const d = vb[s] = vb[s] || { c: {}, era: 2 }, h = d.c[n] = d.c[n] || {}; h[f] = (h[f] || 0) + b.cards[s][n][f]; if (h[f] < 0) stale = true; if (!h[f]) delete h[f]; if (!Object.keys(h).length) delete d.c[n]; }
          if (stale) throw { code: 'http_409' };
          W.vb = vb; W.state = { ...b.state, rev: b.base + 1, op: b.id }; if (o.lose) { o.lose = false; throw new TypeError('network'); } return { rev: W.state.rev }; } } };
    vm.createContext(c); vm.runInContext(code, c); await load('vbinder'); await load('vgame'); return { c, o, load, run: s => vm.runInContext(s, c) }; };
  const SELL = "vb.SVI.c[1].R = 1; vstate.wallet += 4; saveVB('SVI'); saveVState();", all = async l => { for (const p of l) { await p.load('vbinder'); await p.load('vgame'); } };
  { const W = world(), A = await page(W); A.run(SELL); await wait();
    ok(A.o.sent === 1 && W.state.wallet === 104 && W.vb.SVI.c[1].R === 1, 'selling: cards and money go in one save'); }
  { const W = world(), A = await page(W), B = await page(W); A.run('vstate.wallet += 50; saveVState()'); await wait(); B.run(SELL); await wait(60);
    ok(W.state.wallet === 150 && W.vb.SVI.c[1].R === 5, 'selling from an out-of-date page: refused, no card and no money moved');
    ok(B.run('vb.SVI.c[1].R') === 5 && B.run('vstate.wallet') === 150 && /newest copy/.test(B.o.msg), 'that page then shows the newest copy and says so');
    B.run(SELL); await wait(); ok(W.state.wallet === 154 && W.vb.SVI.c[1].R === 1, 'and selling again works'); }
  { const W = world(), A = await page(W), B = await page(W); A.run("vbPut([{code:'SVI', num:5, f:'R'}]); saveVState()"); await wait(); await B.load('vgame'); B.run("vbPut([{code:'SVI', num:7, f:'R'}]); saveVState()"); await wait();
    ok(W.vb.SVI.c[5]?.R === 1 && W.vb.SVI.c[7]?.R === 1 && W.vb.SVI.c[1].R === 5, 'two devices adding to one set: both cards are kept'); }
  { const W = world(), A = await page(W); A.o.lose = true; A.run("vbPut([{code:'SVI', num:5, f:'R'}]); vstate.wallet -= 5; saveVState()"); await wait(80);
    ok(W.vb.SVI.c[5].R === 1 && W.state.wallet === 95 && A.o.sent === 2, 'the answer got lost and it was sent again: counted once'); }
  { const W = world(), A = await page(W); A.o.down = true; A.run(SELL); await wait(50); A.run('vstate.wallet += 1; saveVState()'); await A.load('vbinder'); await A.load('vgame'); ok(A.run('vb.SVI.c[1].R') === 1 && A.run('vstate.wallet') === 105 && /keeps trying/.test(A.o.msg), 'no connection: the page keeps the change and says so');
    A.o.down = false; await wait(80); ok(W.state.wallet === 105 && W.vb.SVI.c[1].R === 1, 'connection back: everything waiting is saved, in order'); }
  const OPEN = "vsPacks.add('p1'); op = {pid:'p1', packs:[[{code:'PAL', num:3, f:'R', v:2}]], cfg:{isNew:true, title:'T'}}; vstate.wallet -= 25; saveVState();", cards = W => W.vb.PAL?.c[3]?.R || 0;
  { const W = world(), A = await page(W), B = await page(W); A.run('vstate.wallet += 50; saveVState()'); await wait(); B.run(OPEN); await wait(60);
    ok(B.c.op === null && cards(W) === 0 && W.state.wallet === 150 && /weren’t charged/.test(B.o.msg), 'a pack bought from an out-of-date page closes: not paid for, no free cards'); }
  { const W = world(), A = await page(W), B = await page(W); A.run(OPEN); await wait(); ok(W.state.wallet === 75 && W.state.pend.cards.length === 1, 'an open pack is paid for and its cards are kept safe in one save');
    await all([B]); B.run('vstate.wallet += 50; saveVState()'); await wait(); ok(cards(W) === 1 && !W.state.pend, 'another device saving meanwhile puts them in the binder');
    A.run("op.settled = true; vbPut([{code:'PAL', num:3, f:'R'}]); saveVState()"); await wait(60); ok(cards(W) === 1 && W.state.wallet === 125 && /already/.test(A.o.msg), 'finishing the pack on the first device doesn’t add them twice'); }
  { const W = world(), A = await page(W); A.run(OPEN); await wait(); W.state = { ...W.state, wallet: 500, rev: W.state.rev + 1 };
    A.run('op.settled = true; vstate.wallet += 1; saveVState()'); await wait(80); ok(cards(W) === 1 && W.state.wallet === 500 && !W.state.pend && /in your Virtual Collections/.test(A.o.msg), 'refused while its pack is still waiting: the cards go in the binder, once'); }
  { const W = world(), A = await page(W); A.run(OPEN); await wait(); A.run("op.settled = true; vbPut([{code:'PAL', num:3, f:'R'}]); saveVState(); op = null;"); await wait(); ok(cards(W) === 1 && !W.state.pend && W.state.wallet === 75, 'opened and kept as usual: one of each card'); }
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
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
const tag = Date.now().toString(36).slice(-4), U = 'zzrv' + tag, PW = 'vrev check pass ' + tag; let n = 0;
const A = await login('', TPASS); ok(!!A, 'admin signs in');
ok((await req(A, 'POST', '/api/admin/users', { name: U, pass: PW })).s === 200, 'admin adds ' + U);
const K = await login(U, PW); ok(!!K, 'member signs in');
const st = async () => (await req(K, 'GET', '/api/d/vgame/state')).j.data, vb = async s => { const r = await req(K, 'GET', '/api/d/vbinder/' + s); return r.s === 200 ? r.j.data.c : {}; };
const save = (base, state, cards = {}, id = 'chk' + tag + String(++n).padStart(4, '0')) => req(K, 'POST', '/api/vgame/save', { id, base, state: { ...state, era: 2 }, cards });
const s0 = await st(), r0 = +s0.rev || 0;
let r = await save(r0, { ...s0, wallet: 90 }, { SVI: { 1: { R: 3 } }, PAL: { 7: { H: 1 } } });
ok(r.s === 200 && r.j.rev === r0 + 1 && (await vb('SVI'))[1].R === 3 && (await vb('PAL'))[7].H === 1 && (await st()).wallet === 90, 'a save lands: money and cards of two sets');
r = await save(r0, { ...s0, wallet: 999 }, { SVI: { 1: { R: -2 } } });
ok(r.s === 409 && r.j.why === 'moved_on' && (await vb('SVI'))[1].R === 3 && (await st()).wallet === 90, 'a save from an older copy is refused: no card and no money moved');
r = await save(r0 + 1, { wallet: 999 }, { PAL: { 7: { H: 1 } }, SVI: { 1: { R: -4 } } });
ok(r.s === 409 && r.j.why === 'not_there' && (await vb('PAL'))[7].H === 1 && (await st()).wallet === 90, 'selling more than there is: refused, and the other set in it isn’t touched');
r = await save(r0 + 1, { wallet: 95 }, { SVI: { 1: { R: -3 } } }, 'same' + tag + '0001'); const again = await save(r0 + 1, { wallet: 95 }, { SVI: { 1: { R: -3 } } }, 'same' + tag + '0001');
ok(r.s === 200 && again.s === 200 && again.j.again && again.j.rev === r0 + 2 && !(await vb('SVI'))[1], 'the same save sent twice counts once');
const five = await Promise.all([1, 2, 3, 4, 5].map(i => save(r0 + 2, { wallet: 95 + i }, { SVI: { 9: { R: 1 } } })));
ok(five.filter(x => x.s === 200).length === 1 && five.filter(x => x.s === 409).length === 4 && (await vb('SVI'))[9].R === 1, 'five at once from the same copy: one lands, four are refused, one card (' + five.map(x => x.s).join() + ')');
const big = {}; for (let i = 0; i < 90; i++) big['S' + i] = { 1: { R: 2 } };
ok((await save(r0 + 3, { wallet: 1 }, big)).s === 200 && (await vb('S89'))[1].R === 2, 'ninety sets in one save');
{ const s = await st(); ok(!('base' in s) && s.rev === r0 + 4, 'base is not stored, rev counts'); }
for (const [m, b] of [['no wallet', { state: { era: 2 } }], ['half a card', { cards: { SVI: { 1: { R: .5 } } } }], ['a bad set', { cards: { 'a/b': { 1: { R: 1 } } } }], ['no id', { id: 'x' }]])
  ok((await req(K, 'POST', '/api/vgame/save', { id: 'badbad' + tag + '1', base: r0 + 4, state: { wallet: 5, era: 2 }, cards: {}, ...b })).s === 400, 'refused: ' + m);
ok((await req(K, 'POST', '/api/vgame/save', { id: 'badbad' + tag + '2', base: r0 + 4, state: { wallet: 5 }, cards: {} })).s === 409, 'refused: a record from before the reset');
ok((await req(K, 'PUT', '/api/d/vgame/state', { ...(await st()), wallet: 7 })).s === 409 && (await req(K, 'PUT', '/api/d/vbinder/SVI', { c: {}, era: 2, tx: 0 })).s === 409 && (await st()).wallet === 1 && (await vb('SVI'))[9].R === 1, 'a page on the old code can’t save one half: both are refused, nothing changes');
ok((await req('', 'POST', '/api/vgame/save', { id: 'nobody123', base: 0, state: { wallet: 5, era: 2 }, cards: {} })).s === 401, 'signed out: refused');
ok((await req(A, 'DELETE', '/api/admin/users/' + U)).s < 500, 'clean up the member');
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
