// v180: one target price per wanted item. The rule (public/pxcalc.js: shown, goal, met), what may be typed, and when an item counts as at
// its target (pages/targets.js). No browser. Run: node tools/test/targets-check.mjs   (exits 1 on any failure; BREAK=1 must fail)
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', m); }, same = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + (JSON.stringify(a) === JSON.stringify(b) ? '' : ' ' + JSON.stringify(a)));
let calc = read('public/pxcalc.js'); if (process.env.BREAK) calc = calc.replace("tcur(b) === 'USD' ? usd : cad ??", 'true ? usd : cad ??');
const cx = vm.createContext({ console }); vm.runInContext(calc, cx); const X = cx.PXC, fx = 1.4;
const usd = { target: 100 }, ca = { target: 140, targetCur: 'CAD' };
// a target saved before v180 has no currency: US$
ok(X.met(usd, 100, fx) && !X.met(usd, 100.01, fx) && X.met(usd, 50, null), 'US$ target: at it or under it, no rate needed');
ok(X.met(ca, 100, fx) && !X.met(ca, 100.01, fx) && !X.met(ca, 120, fx), 'CA$ target: the price is turned into CA$ first');
ok(!X.met(ca, 100, null) && X.met(ca, null, null, 139.99) && !X.met(ca, 1, fx, 140.01), 'CA$ target: a store’s own CA$ price is used as it is; no rate, no guess');
ok(X.met({ target: .01 }, .01, fx) && !X.met({ target: .01 }, .02, fx), 'one cent');
ok(![null, {}, { target: null }, { target: 0 }].some(b => X.met(b, 0, fx)) && !X.met(usd, null, fx), 'no target or no price: never met');
same([X.shown(usd, 'USD', fx), X.shown(usd, 'CAD', fx), X.shown(ca, 'CAD', fx), X.shown(ca, 'USD', fx)], [{ v: 100, cur: 'USD' }, { v: 140, cur: 'CAD' }, { v: 140, cur: 'CAD' }, { v: 100, cur: 'USD' }], 'shown in the currency of the page');
same([X.shown(ca, 'USD', null), X.shown(ca, 'CAD', 1.6), X.shown({}, 'CAD', fx), X.goal(ca, null), X.goal(ca, 1.4)], [{ v: 140, cur: 'CAD' }, { v: 140, cur: 'CAD' }, null, null, 100], 'a CA$ target never moves with the rate, and is left alone without one');
// the page's own part
const src = read('pages/targets.js'), cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('not found: ' + a); return src.slice(i, j); };
Object.assign(cx, { SETS: { S: {} }, FXR: fx, STO: { got: new Map() }, buy: [], W: {}, hideVals: false, money: v => 'CA$' + (v * fx).toFixed(2) });
vm.runInContext(`var pxwOf = b => W[b.id] || null, cardOf = (s, n) => ({num: n, pl: n === 1 ? {R: 9} : null, reg: 9}), priceOf = c => c.reg;\n` + cut('function tgNum(', '\n// today') + '\n' + cut('function pxNow(', '\nfunction watchPill') + '\n' + cut('function storeCmp(', '\n\n/* ---------- the one control') + '\nthis.F = {tgNum, tgHit, pxNews, storeCmp};', cx);
const { tgNum, tgHit, pxNews, storeCmp } = cx.F;
same(['120', '1,200.50', 'CA$120', '$ 89.5', '120,50', '.5', '12.345', '12,345'].map(tgNum), [120, 1200.5, 120, 89.5, 120.5, .5, 12.35, 12345], 'amounts as people type them');
ok(['abc', '0', '-5', '12 apples', '1.2.3', '9999999'].every(s => Number.isNaN(tgNum(s))) && tgNum('') === null && tgNum('  ') === null, 'anything else is refused; empty means no target');
const offer = (p, cur, inStock = true) => ({ inStock, cur, cad: cur === 'CAD' ? p : p * fx, usd: cur === 'USD' ? p : p / fx });
const box = (x = {}) => ({ id: 'b', kind: 'sealed', name: 'Box', target: 140, targetCur: 'CAD', ...x }), at = o => cx.STO.got.set('want-b|3', o);
cx.W = { b: { now: 100, flags: [] } }; ok(tgHit(box()) === 'market' && tgHit(box({ got: true })) === '' && tgHit(box({ target: null })) === '', 'market price at the target; not once it is bought, or with no target');
cx.W = { b: { now: 101, flags: [] } }; at([offer(140, 'CAD')]); ok(tgHit(box()) === 'store', 'a Canadian store at the target');
at([offer(141, 'CAD')]); ok(tgHit(box()) === '', 'a store above it'); at([offer(50, 'CAD', false)]); ok(tgHit(box()) === '', 'sold out does not count'); at([offer(50, 'USD')]); ok(tgHit(box()) === '', 'a US store does not count: no shipping or duty in its price');
cx.W = {}; cx.STO.got.clear(); ok(tgHit(box({ addUsd: 1 })) === '', 'the price it was added at is not today’s price');
ok(tgHit({ id: 'c', set: 'S', num: 1, target: 9 }) === 'market' && tgHit({ id: 'c', set: 'S', num: 2, target: 9 }) === '', 'a card: the newest TCGplayer price counts, a 29 Nov stand-in does not');
cx.W = { b: { now: 90, flags: ['drop'] }, d: { now: 5, flags: ['drop'] }, e: { now: 5, flags: [] } }; cx.buy = [box(), { id: 'd', kind: 'sealed' }, { id: 'e', kind: 'sealed' }]; ok(pxNews() === '🎯 1 at your target · 📉 1 price drop', 'each item is counted once: ' + pxNews());
cx.W = { b: { now: 100, flags: [] } };
ok(/CA\$14\.00 \(10%\) below market/.test(storeCmp(box(), offer(126, 'CAD'))) && /good/.test(storeCmp(box(), offer(126, 'CAD'))), 'a store 10% under market'); ok(/CA\$14\.00 \(10%\) above market/.test(storeCmp(box(), offer(154, 'CAD'))), 'and over');
ok(/About the market price/.test(storeCmp(box(), offer(141, 'CAD'))), 'within 2% is about the same'); ok(/below market, before shipping and duty/.test(storeCmp(box(), offer(90, 'USD'))) && !/good/.test(storeCmp(box(), offer(90, 'USD'))), 'a US store says what is left out');
cx.W = {}; ok(storeCmp(box({ addUsd: 5 }), offer(90, 'CAD')) === '' && storeCmp(box(), undefined) === '', 'no market price or no store: nothing is claimed');
console.log(bad ? bad + ' failed' : 'targets-check: all passed'); process.exit(bad ? 1 : 0);
