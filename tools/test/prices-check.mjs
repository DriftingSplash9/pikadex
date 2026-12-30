// v149: Price history (public/prices.html). The collection value, "What moved it" and "Where the value sits" must agree to the cent.
// Runs the page's own code on made-up collections, with no browser. Run: node tools/test/prices-check.mjs  (exits 1 on any failure)
// v179: Home's own sums (public/pxcalc.js: change, series, movers) must give the same figures as the page, and a card with no history says so.
// BREAK=1 runs a copy that ignores the number of copies; it must fail. BREAK=2 gives the page other ranges than Home's; it must fail too.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
let html = readFileSync(new URL('../../public/prices.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };
ok(/src="\/scrollkeep\.js\?v=/.test(html), 'the page loads scrollkeep.js, so Back returns to your place');
let js = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n');
if (process.env.BREAK === '1') js = js.replace('v: it.chg * it.n}', 'v: it.chg}');
js = readFileSync(new URL('../../public/pxcalc.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n') + '\n' + js;
js = js.replace(/\n\(async \(\) => \{\n[\s\S]*?\n\}\)\(\);\n\}\)\(\);\s*$/, '\nglobalThis.T_ = {st, load(o, s, p, S){ owned = o; sealed = s; PX = p; SETS = S; build(); render(); }, html: () => main.innerHTML, list: () => list.innerHTML};\n})();');
ok(js.includes('globalThis.T_'), 'found the page code');
if (process.env.BREAK === '2') js = js.replace("'1M': 30, '3M': 90, '1Y': 365};", "'1M': 23, '3M': 80, '1Y': 365};");
let priced = 0, moves = 0;
const el = () => ({ innerHTML: '', clientWidth: 1100, querySelectorAll: () => [], setAttribute() {}, classList: { toggle() {} } }), main = el(), list = el();
const doc = { documentElement: { dataset: {}, classList: { toggle() {} } }, querySelector: s => s === '#main' ? main : s === '#list' ? list : null, querySelectorAll: () => [], addEventListener() {} };
const cx = vm.createContext({ document: doc, main, list, history: { state: null, replaceState() {} }, location: { hash: '' }, localStorage: { getItem: () => null, setItem() {} }, innerWidth: 1200, addEventListener() {}, console, setTimeout, clearTimeout, CSS: { escape: x => x } });
cx.window = cx; vm.runInContext(js, cx);
let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const num = s => { const m = /([+−-]?)(?:CA)?\$([\d,]+\.\d\d)/.exec(s); return m ? (/[−-]/.test(m[1]) ? -1 : 1) * +m[2].replace(/,/g, '') : 0; };
for (let g = 0; g < 60; g++) {
  const nd = 2 + Math.floor(rnd() * 160), days = Array.from({ length: nd }, (_, i) => new Date(Date.UTC(2026, 11, 27) - (nd - 1 - i) * 864e5 * (g % 3 ? 1 : 7)).toISOString().slice(0, 10)), S = {}, o = {}, it = {};
  for (let c = 0; c < 1 + g % 12; c++) { const code = 'S' + c, n = 1 + Math.floor(rnd() * 9); S[code] = { name: 'Set ' + c, cards: [] }; o[code] = { c: {} };
    for (let i = 1; i <= n; i++) { S[code].cards.push({ num: i, name: 'Card ' + i }); o[code].c[i] = { R: Math.floor(rnd() * 4) }; let v = 1 + rnd() * 90; const from = rnd() < .3 ? Math.floor(rnd() * nd) : 0, kind = rnd(), p = [];
      for (let d = from; d < nd; d++) { v = Math.max(.05, v * (.93 + rnd() * .15)); if (kind > .1 && rnd() > .1) p.push([d, +v.toFixed(2), 0]); }
      const day = p.length ? p[p.length - 1][1] : null, C = S[code].cards[i - 1]; C.reg = day ?? (rnd() < .5 ? +(v * 1.3).toFixed(2) : null); if (day != null) C.pl = { R: day };
      if (rnd() < .5) p.push([Math.floor(nd / 2), +(v * 1.3).toFixed(2), 1]); p.sort((a, b) => a[0] - b[0]); if (p.length) it[`c|${code}|${i}|R`] = p; } }
  const sealed = g % 2 ? [{ id: 'x', name: 'Box', qty: 2, usd: g % 4 === 1 ? 61.5 : 50 }] : []; if (g % 4 === 1) it['s|x'] = [[0, 50, 0], [nd - 1, 61.5, 0]];
  const PX = { days, items: it }, mine = [...Object.keys(o).flatMap(code => Object.keys(o[code].c).filter(n => o[code].c[n].R).map(n => { const c = S[code].cards[n - 1]; return { k: cx.PXC.live(c, 'R') ? `c|${code}|${n}|R` : '', n: o[code].c[n].R, now: cx.PXC.price(c, 'R') ?? null }; })), ...sealed.map(x => ({ k: 's|x', n: x.qty, now: x.usd }))];
  for (const r of ['1W', '1M', '3M', '1Y', 'All']) { cx.T_.st.range = r; cx.T_.load(o, sealed, PX, S); const h = cx.T_.html(), at = `match ${g}, ${r}: `;
    ok(!/NaN|undefined|Infinity|\$-/.test(h + cx.T_.list()), at + 'no broken numbers');
    const now = num(/<div class="big"><b>([^<]*)/.exec(h)[1]), chg = /class="ch ([a-z]*)">([^<]*)/.exec(h);
    const sets = [...h.matchAll(/<div class="l">.*?<span class="num">([^<]*)/g)].reduce((s, m) => s + num(m[1]), 0); ok(Math.abs(sets - now) < .06, at + `sets ${sets.toFixed(2)} = value ${now}`);
    const back = { '1W': 7, '1M': 30, '3M': 90, '1Y': 365 }[r], home = back ? cx.PXC.change(PX, mine, back) : null, val = mine.reduce((s, x) => s + (x.now || 0) * x.n, 0); if (now > 0) priced++;
    ok(Math.abs(val - now) < .006, at + `Home’s total ${val.toFixed(2)} = this page’s ${now}`);
    if (!chg) continue;
    const want = (chg[1] === 'down' ? -1 : 1) * num(chg[2]), moved = [...h.matchAll(/<span class="r num"><span class="[a-z]*">([^<]*)/g)].reduce((s, m) => s + num(m[1]), 0);
    if (home && home.d != null) { const line = cx.PXC.series(PX, mine, back), M = cx.PXC.movers(PX, mine, back).reduce((s, m) => s + m.d, 0); if (Math.abs(want) > .01) moves++;
      ok(Math.abs(home.d - want) < .011, at + `Home’s change ${home.d.toFixed(2)} = this page’s ${want}`); ok(Math.abs(M - home.d) < .011 + mine.length * .005, at + `the movers ${M.toFixed(2)} add up to it`);
      ok(Math.abs(line[line.length - 1][1] - now) < .006 && Math.abs(line[line.length - 1][1] - line[0][1] - home.d) < .006, at + 'the chart runs from the first value to today’s'); }
    ok(Math.abs(moved - want) < .07, at + `what moved it ${moved.toFixed(2)} = change ${want}`); } }
ok(priced > 200 && moves > 150, `the made-up cards have prices (${priced}) and they move (${moves})`);
{ const P = cx.PXC, PX = { days: ['2026-11-29', '2026-12-01', '2026-12-20', '2026-12-27', '2026-12-28'], items: { a: [[0, 9, 1], [1, 10, 0], [4, 12, 0]], b: [[4, 5, 0]], c: [[0, 7, 1]], d: [[3, 2, 0], [4, 3, 0]], e: [[2, 1, 0], [4, 1, 0]] } }, L = k => [{ k, n: 2, now: { a: 12, b: 5, c: 7, d: 3 }[k] ?? 1 }];
  ok(P.change(PX, L('c'), 30).none && P.change(PX, L(''), 30).none && P.change(PX, [], 30).none, 'no daily reading (or none we trust): no history, not 0%');
  ok(P.change(PX, L('b'), 30).fresh, 'first read today: history starts today, not 0%');
  const d = P.change(PX, L('d'), 30); ok(d.span === 1 && d.from === '2026-12-27' && d.d === 2 && d.pc === 50, 'one day of history says 1 day');
  const a = P.change(PX, L('a'), 7); ok(a.from === '2026-12-20' && a.d === 4 && a.span === 8, 'the week starts on the last day with prices on or before it; the snapshot never counts');
  const c = { reg: 5, rh: 2 }; P.latest(c, { R: 4 }, 'x'); ok(P.live(c, 'R') && P.live(c, 'H') && !P.live(c, 'RH') && P.price(c, 'RH') === 2, 'a finish TCGplayer did not price keeps its snapshot, and its history is not compared with it'); }
console.log(bad ? `prices: ${bad} problem(s)` : 'prices: 60 made-up collections, 5 ranges each, every figure adds up'); process.exit(bad ? 1 : 0);
