/* v179: the one copy of the price sums, used by the Binder (core.js, trends.js) and by Price history (prices.html), so the same card,
   set or collection shows the same figure everywhere. No page code in here: tools/test/prices-check.mjs runs it on its own.
   A price is a card's newest TCGplayer price (pxlatest), else its 29 Nov snapshot. History (PX) is what /api/prices sends:
   {days: [day], items: {key: [[day index, US$, 1 if it is the 29 Nov snapshot]]}}, oldest first. An item in a list is {k, n, now}: its
   key ('' = no history to use), how many copies, and the price the app shows for one (null = none).
   Two rules: the newest point is always the price the app shows today, and an item with no price as far back as asked counts at its
   first known price, so a card added last week is never a "gain". */
(root => {
  'use strict';
  const FX = 1.43;   // sets.json is in CA$ at this rate, unless the set is marked cur: 'USD'
  const price = (c, f) => f === 'R' ? c.reg : f === 'H' ? (c.h ?? c.reg) : f === 'RH' ? c.rh : (c.x ? c.x[f] : null);
  function toUsd(s){ if (s.cur === 'USD') return; const u = v => +(v / FX).toFixed(2);
    for (const c of s.cards){ if (c.reg != null) c.reg = u(c.reg); if (c.rh != null) c.rh = u(c.rh); if (c.x) for (const f in c.x) if (c.x[f] != null) c.x[f] = u(c.x[f]); } }
  // one card's newest TCGplayer prices p = {R, H, RH, 1st} in place of its snapshot, which c.snap keeps
  function latest(c, p, day){
    if (!c.snap) c.snap = {reg: c.reg, rh: c.rh, x: c.x ? {...c.x} : null};
    const r = p.R ?? p.H; if (r != null) c.reg = r;
    if (p.H != null && p.R != null && p.H !== p.R) c.h = p.H; else delete c.h;
    if (p.RH != null) c.rh = p.RH;
    if (p['1st'] != null && c.x && '1st' in c.x) c.x['1st'] = p['1st'];
    c.pd = day; c.pl = p;
  }
  // whether the app's price for this finish is a TCGplayer one; if not, its history is another source's and says nothing about a change
  const live = (c, f) => !!c.pl && (f === 'R' || f === 'H' ? c.pl.R ?? c.pl.H : c.pl[f]) != null;
  const ago = (day, n) => new Date(Date.parse(day + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
  const between = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
  const memo = new WeakMap();   // per answer: each key's daily readings, and the days that have any
  function idx(PX){ let m = memo.get(PX); if (m) return m; const daily = new Map(), on = new Set();
    for (const k in PX.items){ const d = PX.items[k].filter(p => !p[2]); if (d.length){ daily.set(k, d); for (const p of d) on.add(p[0]); } }
    m = {daily, days: [...on].sort((a, b) => a - b)}; memo.set(PX, m); return m; }
  const daily = (PX, k) => idx(PX).daily.get(k) || [];
  // the day `n` days before the newest one: the last day with readings on or before it, else the oldest day there is; -1 with none
  function back(PX, n){ const d = idx(PX).days; if (!d.length) return -1; const want = ago(PX.days[d[d.length - 1]], n); let r = d[0]; for (const i of d) if (PX.days[i] <= want) r = i; return r; }
  const newest = PX => { const d = idx(PX).days; return d.length ? d[d.length - 1] : -1; };
  // the price of one item on day i
  function at(PX, it, i){ if (i >= newest(PX)) return it.now; const p = daily(PX, it.k); if (!p.length) return it.now; let v = p[0][1]; for (const x of p){ if (x[0] > i) break; v = x[1]; } return v; }
  /* the change of a list of items over n days: {now, then, d, pc, from (day), span (days)}. The span is shorter than n when nothing in
     the list was read that far back. {none: 1} = no daily reading yet; {fresh: 1} = the first one is the newest day. */
  function change(PX, list, n){
    const end = newest(PX); if (end < 0) return {none: 1};
    let first = Infinity; for (const it of list) if (it.now != null){ const p = daily(PX, it.k); if (p.length && p[0][0] < first) first = p[0][0]; }
    if (first === Infinity) return {none: 1}; if (first >= end) return {fresh: 1};
    const ref = Math.max(back(PX, n), first); let now = 0, then = 0;
    for (const it of list){ if (it.now == null) continue; now += it.now * it.n; then += at(PX, it, ref) * it.n; }
    return {now, then, d: now - then, pc: then > 0 ? (now - then) / then * 100 : null, from: PX.days[ref], span: between(PX.days[ref], PX.days[end])};
  }
  // the list's value on every day with readings since n days ago: [[day index, US$]]
  function series(PX, list, n){ const from = back(PX, n), days = idx(PX).days.filter(i => i >= from), own = list.filter(it => it.now != null).map(it => ({it, p: daily(PX, it.k), j: 0})), end = newest(PX);
    return days.map(i => [i, own.reduce((s, o) => { if (i >= end || !o.p.length) return s + o.it.now * o.it.n; while (o.j + 1 < o.p.length && o.p[o.j + 1][0] <= i) o.j++; return s + o.p[o.j][1] * o.it.n; }, 0)]); }
  // what moved: [{it, d (all copies), pc}] over n days, biggest first
  function movers(PX, list, n){ const ref = back(PX, n), out = [];
    if (ref >= 0) for (const it of list){ if (it.now == null || !(it.n > 0)) continue; const then = at(PX, it, ref), d = (it.now - then) * it.n; if (Math.abs(d) >= .005) out.push({it, d, pc: then > 0 ? (it.now - then) / then * 100 : null}); }
    return out.sort((a, b) => Math.abs(b.d) - Math.abs(a.d)); }
  /* v180: a wanted item's one target, {target, targetCur}: the amount as typed, in CA$ ('CAD') or US$ (anything else, as before v180).
     fx = CA$ per US$, or null when it isn't known. */
  const tcur = b => b.targetCur === 'CAD' ? 'CAD' : 'USD';
  // the target in the currency the page shows: {v, cur}, in its own when it can't be converted; null = no target
  function shown(b, cur, fx){ if (!(b && b.target > 0)) return null; const own = tcur(b); if (own === cur || !(fx > 0)) return {v: +b.target, cur: own};
    return {v: Math.round((cur === 'CAD' ? b.target * fx : b.target / fx) * 100) / 100, cur}; }
  const goal = (b, fx) => { if (!(b && b.target > 0)) return null; return tcur(b) === 'USD' ? +b.target : fx > 0 ? b.target / fx : null; };   // in US$, or null
  // whether a price is at or under the target, to the cent, in the target's own currency (cad: the price in CA$ when a store gave it so)
  function met(b, usd, fx, cad){ if (!(b && b.target > 0)) return false; const v = tcur(b) === 'USD' ? usd : cad ?? (usd != null && fx > 0 ? usd * fx : null);
    return v != null && Math.round(v * 100) <= Math.round(b.target * 100); }
  root.PXC = {FX, price, toUsd, latest, live, ago, between, daily, back, newest, at, change, series, movers, shown, goal, met};
})(typeof window === 'undefined' ? globalThis : window);
