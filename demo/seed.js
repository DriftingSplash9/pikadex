// The demo's collection. Everything here is made up: which cards are owned, how many, what was paid, the three people and the price
// history. It is the same every time (a fixed random seed), and the dates are counted back from today.
const DAY = 864e5, iso = t => new Date(t).toISOString().slice(0, 10);
function rng(seed) { let s = seed; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const FX = 1.43;   // the rate the snapshot in sets.json was converted at

// how much of a set someone has: `most` of the cheap cards, fewer as they get dearer
function pick(set, r, most, copies = 2) {
  const c = {};
  for (const card of set.cards) {
    const price = card.reg ?? card.h ?? card.rh; if (price == null) continue;
    if (r() > most * (price < 1 ? 1 : price < 5 ? .6 : price < 30 ? .25 : .06)) continue;
    const f = {};
    if (card.reg != null) f.R = 1 + Math.floor(r() * copies * (price < 2 ? 1 : .4));
    if (card.h != null && (card.reg == null || r() < .3)) f.H = 1;
    if (card.rh != null && r() < .28) f.RH = 1;
    if (Object.keys(f).length) c[card.num] = f;
  }
  return c;
}
const PEOPLE = [['owner', 'Owner', 'admin'], ['robin', 'Robin', 'member'], ['alex', 'Alex', 'member']];
const OWNED = { owner: { MEW: .9, SVI: .5, PFL: .7, CRI: .55, CEL: .8, JTG: .3, TR: .5 }, robin: { MEW: .6, SVI: .7, OBF: .5 }, alex: { PFL: .8, CRI: .6, EVS: .4 } };
const VIRTUAL = { owner: { SVI: .55, MEG: .5, TWM: .35, PFL: .4 }, robin: { SVI: .5, OBF: .4 }, alex: { MEG: .5, PFL: .3 } };
const BOXES = [['Scarlet & Violet 151 Booster Bundle', 'MEW', 2, 41, 54.5], ['Phantasmal Flames Booster Box', 'PFL', 1, 148, 171], ['Chaos Rising Elite Trainer Box', 'CRI', 1, 62, 58.4]];

export async function seed(DB, SETS, passHash) {
  const now = Date.now(), r = rng(20261229), put = [], P = [];
  const doc = (user, coll, id, data) => put.push(DB.prepare('INSERT OR REPLACE INTO docs (user, coll, id, data, updated) VALUES (?, ?, ?, ?, ?)').bind(user, coll, id, JSON.stringify(data), now));
  for (const [id, name, role] of PEOPLE) put.push(DB.prepare('INSERT INTO users (id, name, pass_hash, role, created, since) VALUES (?, ?, ?, ?, ?, 0)').bind(id, name, passHash, role, now - 120 * DAY));

  const owned = {};
  for (const [id] of PEOPLE) {
    owned[id] = {};
    for (const [code, most] of Object.entries(OWNED[id])) { const c = pick(SETS[code], r, most); owned[id][code] = c; doc(id, 'owned', code, { c }); }
    for (const [code, most] of Object.entries(VIRTUAL[id])) doc(id, 'vbinder', code, { c: pick(SETS[code], r, most, 4), era: 2, updated: new Date(now).toISOString() });
    doc(id, 'vgame', 'state', { wallet: id === 'owner' ? 48250 : 50000, welcome: 50000, day: '', opened: 0, spent: 0, won: 0, sold: 0, daily: 10000, era: 2 });
    doc(id, 'trade', 'list', { on: id !== 'owner', who: 'all', spares: true, items: {} });
    doc(id, 'trade', 'vlist', { on: true, who: 'all' });
    doc(id, 'share', 'allow', { ids: PEOPLE.map(p => p[0]).filter(x => x !== id) });
  }

  // prices: a gentle random walk that ends at the snapshot's price, daily for two weeks and every Thursday before that, as the price job leaves them
  const days = []; for (let i = 400; i >= 0; i--) { const t = now - i * DAY; if (i < 14 || i === 30 || i === 90 || new Date(t).getUTCDay() === 4) days.push(iso(t)); }
  const walk = (k, usd) => { let v = usd; const line = []; for (let i = days.length - 1; i >= 0; i--) { line.push([k, days[i], +Math.max(.02, v).toFixed(2)]); v *= 1 + (r() - .515) * (i > days.length - 14 ? .02 : .07); } P.push(...line); };
  const used = new Set(); for (const id in owned) for (const code in owned[id]) used.add(code);
  const mine = new Set(); for (const id in owned) for (const code in owned[id]) for (const num in owned[id][code]) for (const f in owned[id][code][num]) mine.add(`${code}|${num}|${f}`);
  for (const code of used) {
    const L = {}, usd = v => +(SETS[code].cur === 'USD' ? v : v / FX).toFixed(2);
    for (const card of SETS[code].cards) { const l = {}; if (card.reg != null) l.R = usd(card.reg); if (card.h != null) l.H = usd(card.h); if (card.rh != null) l.RH = usd(card.rh);
      if (Object.keys(l).length) L[card.num] = l; for (const f in l) if (mine.has(`${code}|${card.num}|${f}`)) walk(`c|${code}|${card.num}|${f}`, l[f]); }
    doc('_shared', 'pxlatest', code, { day: iso(now), src: 'demo', c: L });
  }
  BOXES.forEach(([name, set, qty, cost, usd], i) => { const id = 'demo' + (i + 1); walk('s|' + id, usd);
    doc('owner', 'sealed', id, { order: i + 1, name, kind: '', set, what: '', qty, parts: ['pokemon-demo/' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-')], usd, priced: iso(now), cost, costCur: 'USD', added: iso(now - 90 * DAY) }); });
  const log = { day: iso(now), at: new Date(now).toISOString(), first: new Date(now).toISOString(), runs: 1, left: 0, wrote: mine.size, fails: 0 };
  doc('_shared', 'pxlog', iso(now), log); doc('_shared', 'pxlog', 'last', log);

  // a Want list: dear cards the owner is missing from sets they collect, two of them with a target price
  let n = 0;
  for (const code of ['MEW', 'PFL', 'CRI']) for (const card of SETS[code].cards.filter(c => c.reg > 12 && c.reg < 150 && !owned.owner[code][c.num]).slice(-3)) {
    const usd = +(card.reg / FX).toFixed(2);
    doc('owner', 'buylist', `${code}-${card.num}`, { set: code, num: card.num, name: card.name, phase: 'Wishlist', market: usd, shopPrice: null, shop: '', stock: '', rarity: '', got: false, finish: 'R', addUsd: +(usd * 1.08).toFixed(2),
      added: new Date(now - (20 + n) * DAY).toISOString(), ...(n < 2 ? { target: +(usd * (n ? .8 : 1.05)).toFixed(2), targetCur: 'USD' } : {}) }); n++;
  }
  for (let i = 0; i < P.length; i += 200) { const part = P.slice(i, i + 200); put.push(DB.prepare('INSERT OR REPLACE INTO prices (k, day, usd, src) VALUES ' + part.map(() => "(?, ?, ?, 'tcg')").join(',')).bind(...part.flat())); }
  await DB.batch(put);
}
