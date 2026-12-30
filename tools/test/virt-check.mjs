// v100: Battle builds decks from the virtual binder, and TCGplayer's product pictures come through this site. No browser, no network:
// node tools/test/virt-check.mjs
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', m); };

/* ---------- Battle ---------- */
await import(pathToFileURL(path.join(ROOT, 'src/battle-env.js')));
const P = globalThis.window.PPB, SET = { name: 'Test', lang: 'EN', cards: [1, 2, 3, 4].map(num => ({ num, name: 'Mon ' + num, d: num === 4 ? null : 1 })) };
Object.defineProperties(P, { SETS: { value: { TST: SET }, configurable: true }, ORDER: { value: ['TST'], configurable: true } });
Object.assign(P, { cardOf: (c, n) => SET.cards.find(x => x.num === n), owned: P.owned || {}, vb: {}, slabs: [], cardsReady: false });
await import(pathToFileURL(path.join(ROOT, 'public/battle.js')));
const T = globalThis.window.PPBBattle._test, n = s => Object.fromEntries(T.ownedMons(s).map(x => [x.num, x.copies]));
P.vb.TST = { c: { 1: { R: 2, H: 1 }, 2: { R: 0 }, 4: { R: 3 } } }; P.slabs.push({ code: 'TST', num: 1 }, { code: 'TST', num: 3 });
ok(JSON.stringify(n('virt')) === '{"1":4,"3":1}', 'virtual: every finish and graded card counts, sold-out and Trainer rows do not ' + JSON.stringify(n('virt')));
ok(JSON.stringify(P.vb.TST.c[1]) === '{"R":2,"H":1}', 'counting leaves the virtual binder itself alone');
ok(!T.ownedMons('mine').length && !T.ownedMons().length, 'the real binder never gets virtual cards');
ok(/Virtual Collections have some/.test(T.tooFew('mine', 0)), 'an empty real binder points to the virtual one');
T.srcDefault(); ok(T.bt.src === 'mine', 'nothing is chosen before both binders are read');
P.cardsReady = true; T.srcDefault(); ok(T.bt.src === 'virt' && T.bt.fsrc === 'virt', 'only virtual cards: Battle starts on them');
T.bt.src = T.bt.fsrc = 'mine'; P.owned.TST = { c: { 2: { R: 1 } } }; T.srcDefault(); ok(T.bt.src === 'mine' && n('mine')[2] === 1, 'with a real card, the real binder stays the choice');

/* ---------- the pictures ---------- */
{ const w = read('src/worker.js'), i = w.indexOf('async function tcgImg(url)'), src = w.slice(i, w.indexOf('\n}\n', i) + 3), asked = []; let type = 'image/jpeg';
  const c = { Response, URL, fetch: async u => { asked.push(u); return new Response('x', { headers: { 'content-type': type } }); } }; vm.createContext(c); vm.runInContext(src + '; this.f = tcgImg', c);
  const get = async q => (await c.f(new URL('https://x.test/api/tcgimg?' + q))).status;
  ok(await get('i=593355') === 200 && asked[0] === 'https://tcgplayer-cdn.tcgplayer.com/product/593355_200w.jpg', 'a product number gets its picture');
  for (const q of ['', 'i=abc', 'i=1/../2', 'i=1234567890', 'i=https://evil.test/']) ok(await get(q) === 400, 'refused: ' + (q || 'nothing'));
  ok(asked.length === 1, 'a refused address is never fetched'); type = 'text/html'; ok(await get('i=5') === 404, 'anything but a picture is not passed on');
  const m = read('pages/core.js').match(/^const tcgImg = .*$/m), d = {}; vm.createContext(d); vm.runInContext(m[0] + '; this.f = tcgImg', d);
  ok(d.f('https://tcgplayer-cdn.tcgplayer.com/product/593355_200w.jpg') === '/api/tcgimg?i=593355' && d.f('https://evil.test/product/1_200w.jpg') === '' && d.f(null) === '', 'the page asks this site, saved Want list items included'); }
/* ---------- v101: what an offer is worth ---------- */
{ const t = read('public/trade-virtual.js'), c = {}; vm.createContext(c);
  vm.runInContext("const val = k => ({'A|1|R': 2.5})[k] ?? null;" + t.match(/^function sideVal\(s\)\{.*$/m)[0] + '; this.f = sideVal', c);
  ok(c.f({ cards: [{ set: 'A', num: 1, f: 'R', n: 2 }, { set: 'A', num: 9, f: 'R', n: 1 }], slabs: [{ cert: 'x', v: 74.7 }, { cert: 'gone' }], money: 1.6 }).toFixed(2) === '81.30', 'an offer counts cards, graded cards and game money');
  ok(!/\bconfirm\(/.test(t), 'the Trade Counter asks on the page, not in a browser pop-up'); }
console.log(bad ? bad + ' failed' : 'virt-check: all passed'); process.exit(bad ? 1 : 0);
