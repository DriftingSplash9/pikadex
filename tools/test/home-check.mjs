// v157: the daily prize on Home, the Apps list, and the real-store parts of the Want list (pages/core.js, pages/stores.js). No browser, no network.
//   node tools/test/home-check.mjs
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
let bad = 0; const ok = (c, msg) => { if (!c) { bad++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const core = read('pages/core.js'), stores = read('pages/stores.js'), shop = read('public/shop.js');
const cut = (src, a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); ok(i > 0 && j > i, 'found ' + a.slice(0, 40)); return src.slice(i, j); };
const day = off => { const d = new Date(); d.setDate(d.getDate() + off); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
// ---- the claim
const code = cut(core, 'const DXLF = ', 'const OV_APPS') + cut(core, 'const LADDER = [', 'const DAILY') + cut(core, 'const dayStr = off', '/* ---------- game saving ---------- */');
const page = (vstate, view = 'overview', loaded = true) => { const o = { saves: 0, game: 0, store: {}, el: { innerHTML: '', contains: () => false } };
  const c = { Date, String, Math, RM: true, window: {}, view: { name: view }, prefs: { mute: true }, sfx: { unlock() {}, big() {} }, sparks() {}, money: v => '$' + v.toFixed(2), fp: {}, db: {}, vstate, vstateLoaded: loaded, LSK: k => k,
    localStorage: { getItem: k => o.store[k] ?? null, setItem: (k, v) => { o.store[k] = v; } }, today: () => day(0), saveVState() { o.saves++; }, renderGame() { o.game++; }, document: { getElementById: () => o.el, addEventListener() {}, hidden: false } };
  vm.createContext(c); vm.runInContext(code, c); return { o, c, run: s => vm.runInContext(s, c) }; };
{ const p = page({ wallet: 5, lastClaim: day(-1), streakDay: 2 }); p.run('ovClaimSync()');
  ok(/id="claim"/.test(p.o.el.innerHTML) && /day 3/.test(p.o.el.innerHTML) && /\$50000 /.test(p.o.el.innerHTML), 'claimed yesterday (day 2): Home offers day 3');
  p.run('claimDaily()'); ok(p.c.vstate.wallet === 50005 && p.c.vstate.lastClaim === day(0) && p.c.vstate.streakDay === 3 && p.o.saves === 1, 'one tap pays it, once, in one save');
  ok(/back tomorrow/.test(p.o.el.innerHTML) && !/id="claim"/.test(p.o.el.innerHTML), 'the row then links to Ripparoo'); p.run('claimDaily()'); ok(p.c.vstate.wallet === 50005 && p.o.saves === 1, 'a second tap pays nothing'); }
{ const p = page({ wallet: 5, lastClaim: day(0), streakDay: 3 }); p.run('ovClaimSync()'); ok(p.o.el.innerHTML === '', 'claimed today, on any device: nothing on Home');
  const q = page({ wallet: 5 }, 'overview', false); q.o.store = p.o.store; q.run('ovClaimSync()'); ok(q.o.el.innerHTML === '', 'and no space is held for it on the next visit'); }
{ const p = page({ wallet: 5, lastClaim: day(-2), streakDay: 4 }); p.run('ovClaimSync()'); ok(/day 1/.test(p.o.el.innerHTML), 'a missed day starts again at day 1'); }
{ const p = page({ wallet: 0 }, 'overview', false); p.run('ovClaimSync(); claimDaily()'); ok(/Checking/.test(p.o.el.innerHTML) && p.c.vstate.wallet === 0 && !p.o.saves, 'nothing can be claimed before the game has loaded'); }
{ const p = page({ wallet: 0 }, 'game'); p.run('claimDaily()'); ok(p.c.vstate.wallet === 10000 && p.o.game === 1, 'Ripparoo’s own button still works'); }
// ---- the Apps list and the names
const apps = [...cut(core, 'const OV_APPS = [', '\n];').matchAll(/\n  \['([^']+)', (?:'([^']+)'|"([^"]+)")/g)].map(m => [m[1], m[2] || m[3]]);
ok(apps.length > 5 && !apps.some(a => ['view', 'find', 'shop', 'grades'].includes(a[0])), '3D viewer, Search, Shop and Graded prices have no tile'); ok(apps.some(a => a[0] === 'vbinder' && a[1] === 'Virtual Collections') && apps.some(a => a[0] === 'buy'), 'Virtual Collections and Want list do');
ok(/href="?\/?#find|'find'/.test(core) && /h\.startsWith\('card-'\)/.test(core), 'the search page and the card page are still there'); ok(/h === 'grades'\)\{ history\.replaceState/.test(core) && !/renderGrades|gradeLinks/.test(core), 'an old Graded prices link opens the whole collection');
for (const f of ['pages/core.js', 'pages/packs.js', 'public/shop.js', 'public/account.html', 'public/trade.html', 'public/trade-virtual.js']) ok(!/[>'"`][^\n]*\bvirtual binder\b[^\n]*[<'"`]/i.test(read(f).split('\n').filter(l => !/^\s*(\/\/|\/\*|\*)|^ {3}\S|\/\/[^\n]*virtual binder/i.test(l)).join('\n')), f + ' has no old name on screen');
// ---- the stores on the Want list
const s = { Map, Set, Math }; vm.createContext(s); vm.runInContext('const ws = {list: null};' + cut(stores, 'const wsKind', '/* ---------- where to buy one') + cut(stores, 'function dealRows', 'function wantDeals') + cut(stores, 'function rankStores', 'function openRankings') + ';this.ws = ws; this.dealRows = dealRows; this.rankStores = rankStores;', s);
const P = (id, type, msrp) => ({ id, type, msrp, set: 'S' + id, name: id }), O = (sid, usd, cur = 'CAD', inStock = true) => ({ sid, usd, cad: usd * 1.4, cur, inStock });
const list = [P('a', 'ETB', 50), P('b', 'Booster box', 100), P('c', 'ETB', 50), P('d', 'ETB', 50), P('e', 'Booster bundle', 30)];
const off = { 'deal-a': [O('x', 40)], 'deal-b': [O('u', 50, 'USD'), O('x', 95)], 'deal-c': [O('y', 30, 'CAD', false)], 'deal-d': [O('y', 45)], 'deal-e': [O('x', 45)] };
const rows = s.dealRows(list, off); ok(rows.map(r => r.p.id).join('') === 'adbe', 'deals: best saving first; sold out and US offers left out');
s.ws.list = list; const rk = s.rankStores({ stores: [{ id: 'x', name: 'X' }, { id: 'y', name: 'Y' }, { id: 'u', name: 'U', cur: 'USD' }, { id: 'z', name: 'Z' }] }, off);
const X = rk.find(r => r.name === 'X'); ok(X.wins === 3 && X.inStock === 3 && rk[3].name === 'Z' && rk[3].score === null && rk.slice(0, 3).every((r, i) => !i || rk[i - 1].score >= r.score), 'rankings: best prices and stock counted, highest score first, a store with nothing in stock last');
ok(!/ordersHtml|openRankings|data-shdeals/.test(shop) && /href="\/#buy"/.test(shop), 'Pika Mart points to the Want list for real stores');
console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
