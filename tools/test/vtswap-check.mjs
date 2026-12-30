// v81: a virtual trade happens completely or not at all (src/vtswap.js). Runs the real SQL on an in-memory SQLite with failures made on purpose:
//   node --experimental-sqlite tools/test/vtswap-check.mjs
// every statement of the save failing in turn, a page saving between the read and the save, the offer cancelled meanwhile, two
// accepts at the same moment, the answer lost after the save, and 300 random trades where no card, slab or coin may appear or vanish.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import { vtSwap } from '../../src/vtswap.js';
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const schema = fs.readFileSync(new URL('../../schema.sql', import.meta.url), 'utf8').match(/CREATE TABLE IF NOT EXISTS docs [^;]*;/)[0];
function mk() {
  const db = new DatabaseSync(':memory:'); db.exec(schema);
  db.exec("CREATE TABLE vtrades (id TEXT PRIMARY KEY, a TEXT, b TEXT, status TEXT, updated INTEGER, why TEXT)");
  const D = { db, failAt: -1, before: null, after: null, last: 0,
    prepare(sql) { const st = { args: [], bind(...a) { st.args = a; return st; }, exec() { return /^\s*SELECT/.test(sql) ? { results: db.prepare(sql).all(...st.args), meta: {} } : { results: [], meta: { changes: Number(db.prepare(sql).run(...st.args).changes) } }; },
      async all() { return st.exec(); }, async run() { return st.exec(); }, async first() { return st.exec().results[0] || null; } }; return st; },
    async batch(list) { if (D.before) { const f = D.before; D.before = null; f(); }
      D.last = list.length; db.exec('BEGIN'); const out = [];
      try { list.forEach((s, i) => { if (i === D.failAt) throw new Error('made to fail'); out.push(s.exec()); }); } catch (e) { db.exec('ROLLBACK'); throw e; }
      db.exec('COMMIT'); if (D.after) { const f = D.after; D.after = null; f(); } return out; } };
  D.put = (u, c, i, d, up = 1000) => db.prepare('INSERT INTO docs VALUES (?,?,?,?,?) ON CONFLICT(user,coll,id) DO UPDATE SET data=excluded.data, updated=excluded.updated').run(u, c, i, JSON.stringify(d), up);
  D.get = (u, c, i) => { const r = db.prepare('SELECT data FROM docs WHERE user=? AND coll=? AND id=?').get(u, c, i); return r ? JSON.parse(r.data) : null; };
  D.docs = () => JSON.stringify(db.prepare('SELECT * FROM docs ORDER BY user, coll, id').all());
  D.offer = (id = 't1') => { db.prepare("INSERT INTO vtrades VALUES (?, 'ann', 'bob', 'open', 1, NULL)").run(id); return { id, a: 'ann', b: 'bob' }; };
  D.st = (id = 't1') => db.prepare('SELECT status, why FROM vtrades WHERE id=?').get(id);
  // everything there is: cards per print, slabs, money, over both people
  D.total = () => { const o = {}; for (const r of db.prepare('SELECT coll, id, data FROM docs').all()) { const d = JSON.parse(r.data);
    if (r.coll === 'vbinder') for (const k in d.c) for (const f in d.c[k]) o[`${r.id}|${k}|${f}`] = (o[`${r.id}|${k}|${f}`] || 0) + d.c[k][f];
    else { o.money = Math.round(((o.money || 0) + d.wallet) * 100) / 100; for (const s of d.slabs || []) o['slab ' + s.cert] = (o['slab ' + s.cert] || 0) + 1; } }
    return JSON.stringify(Object.entries(o).sort()); };
  return D;
}
const card = (set, num, f, n = 1) => ({ set, num, f, n }), side = (cards, slabs = [], money = 0) => ({ cards, slabs, money });
function start() { const D = mk();
  D.put('ann', 'vbinder', 'SVI', { c: { 1: { R: 2 }, 3: { RH: 1 } }, era: 2 }); D.put('bob', 'vbinder', 'SVI', { c: { 2: { R: 1 } }, era: 2 }); D.put('bob', 'vbinder', 'PAL', { c: { 7: { H: 1 } }, era: 2 });
  D.put('ann', 'vgame', 'state', { wallet: 500, slabs: [{ cert: 'S1', code: 'SVI', num: 4, grade: 10 }], era: 2, rev: 3 }); D.put('bob', 'vgame', 'state', { wallet: 50.25, slabs: [], era: 2, rev: 9 }); return D; }
const GIVE = side([card('SVI', 1, 'R')], ['S1'], 100.1), GET = side([card('SVI', 2, 'R'), card('PAL', 7, 'H')]);
const moved = (D, m) => { const a = D.get('ann', 'vbinder', 'SVI'), b = D.get('bob', 'vbinder', 'SVI'), ga = D.get('ann', 'vgame', 'state'), gb = D.get('bob', 'vgame', 'state');
  ok(a.c[1].R === 1 && a.c[2].R === 1 && b.c[1].R === 1 && !b.c[2] && D.get('ann', 'vbinder', 'PAL').c[7].H === 1 && !D.get('bob', 'vbinder', 'PAL').c[7], m + ': cards moved');
  ok(ga.wallet === 399.9 && gb.wallet === 150.35 && !ga.slabs.length && gb.slabs[0].cert === 'S1' && gb.slabs[0].grade === 10, m + ': slab and money moved'); ok(ga.rev === 3 && gb.rev === 9, m + ': save counters left alone');
  ok(D.st().status === 'done' && D.st().why === null, m + ': offer is done, no mark left'); };
const tryIt = async (D, t = { id: 't1', a: 'ann', b: 'bob' }, g = GIVE, w = GET) => { try { return await vtSwap(D, t, g, w); } catch (e) { return 'threw ' + e.message; } };

{ const D = start(), all = D.total(); D.offer(); ok(await tryIt(D) === 'done', 'a good trade'); moved(D, 'good trade'); ok(D.total() === all, 'good trade: totals the same');
  ok(await tryIt(D) === 'not_open' && D.total() === all, 'accepting again moves nothing'); moved(D, 'after a second accept'); }
{ const D0 = start(); D0.offer(); await tryIt(D0); const steps = D0.last; ok(steps >= 3, 'the save has at least 3 statements');
  for (let k = 0; k < steps; k++) { const D = start(); D.offer(); const was = D.docs(); D.failAt = k; const r = await tryIt(D);
    ok(/^threw/.test(r) && D.docs() === was && D.st().status === 'open', `failing at statement ${k + 1} of ${steps}: nothing moved, offer still open`);
    D.failAt = -1; ok(await tryIt(D) === 'done', `trying again after a failure at ${k + 1}`); moved(D, 'retry ' + (k + 1)); } }
{ const D = start(); D.offer(); D.before = () => { const d = D.get('bob', 'vbinder', 'PAL'); d.c[9] = { R: 1 }; D.put('bob', 'vbinder', 'PAL', d, 1001); };
  ok(await tryIt(D) === 'done' && D.get('bob', 'vbinder', 'PAL').c[9].R === 1, 'a card pulled during the trade is kept'); moved(D, 'save in between'); }
{ const D = start(); D.offer(); D.before = () => D.put('ann', 'vbinder', 'PAL', { c: { 5: { R: 1 } }, era: 2 }, 1001);
  ok(await tryIt(D) === 'done' && D.get('ann', 'vbinder', 'PAL').c[5].R === 1, 'a set first saved during the trade is kept'); moved(D, 'new set in between'); }
{ const D = start(); D.offer(); D.before = () => D.put('bob', 'vbinder', 'PAL', { c: {}, era: 2 }, 1001); const r = await tryIt(D);
  ok(r.lacks === 'b' && D.get('ann', 'vbinder', 'SVI').c[1].R === 2 && D.get('ann', 'vgame', 'state').wallet === 500 && D.st().status === 'failed' && D.st().why === 'they_lack', 'the card sold during the trade: nothing moves'); }
{ const D = start(); D.offer(); const was = D.docs(); D.before = () => D.db.exec("UPDATE vtrades SET status='cancelled'"); ok(await tryIt(D) === 'not_open' && D.docs() === was && D.st().status === 'cancelled', 'cancelled during the trade: nothing moves'); }
{ const D = start(), all = D.total(); D.offer(); const real = Date.now; Date.now = () => 5_000_000; const r = await Promise.all([tryIt(D), tryIt(D)]); Date.now = real;
  ok(r.filter(x => x === 'done').length === 1 && D.total() === all, 'two accepts in the same moment: it happens once'); moved(D, 'two accepts'); }
{ const D = start(); D.offer(); D.after = () => { throw new Error('answer lost'); }; ok(/answer lost/.test(await tryIt(D)) && D.st().status === 'done', 'answer lost after the save: the offer says done'); moved(D, 'answer lost'); }
{ const D = start(); D.offer(); const was = D.docs(); ok((await tryIt(D, undefined, side([card('SVI', 1, 'R', 3)]), GET)).lacks === 'a' && D.docs() === was && D.st().why === 'gave_away', 'offerer lacks a copy'); }
{ const D = start(); D.offer(); const was = D.docs(); ok((await tryIt(D, undefined, side([], [], 1), side([], [], 51))).lacks === 'b' && D.docs() === was, 'not enough money'); }
{ const D = start(); D.db.prepare("UPDATE docs SET data='{broken' WHERE user='ann' AND id='SVI'").run(); D.offer(); const was = D.docs(); ok(/^threw/.test(await tryIt(D)) && D.docs() === was && D.st().status === 'open', 'a doc that can’t be read is never written over'); }
{ const D = mk(), g = [], w = [], pad = 'x'.repeat(12000); for (let i = 0; i < 50; i++) { D.put('ann', 'vbinder', 'A' + i, { c: { 1: { R: 1 } }, era: 2, pad }); D.put('bob', 'vbinder', 'B' + i, { c: { 1: { R: 1 } }, era: 2, pad }); g.push(card('A' + i, 1, 'R')); w.push(card('B' + i, 1, 'R')); }
  const all = D.total(); D.offer(); ok(await tryIt(D, undefined, side(g), side(w)) === 'done' && D.last > 3, 'the biggest trade (100 sets) is saved in parts'); ok(D.total() === all && D.get('ann', 'vbinder', 'B49').c[1].R === 1 && !D.get('ann', 'vbinder', 'A0').c[1], 'biggest trade: all moved');
  const D2 = mk(); for (let i = 0; i < 50; i++) { D2.put('ann', 'vbinder', 'A' + i, { c: { 1: { R: 1 } }, era: 2, pad }); D2.put('bob', 'vbinder', 'B' + i, { c: { 1: { R: 1 } }, era: 2, pad }); }
  D2.offer(); const was = D2.docs(); D2.failAt = 2; ok(/^threw/.test(await tryIt(D2, undefined, side(g), side(w))) && D2.docs() === was, 'biggest trade failing between its parts: nothing moved'); }
{ let s = 7; const rnd = k => (s = (s * 1103515245 + 12345) % 2147483648) % k, D = start(), all = D.total(); let done = 0;
  for (let i = 0; i < 300; i++) { const pick = u => { const cs = []; for (const set of ['SVI', 'PAL']) { const d = D.get(u, 'vbinder', set); for (const k in (d && d.c) || {}) for (const f in d.c[k]) if (rnd(3) === 0) cs.push(card(set, +k, f, 1 + rnd(d.c[k][f] + (rnd(8) === 0 ? 1 : 0)))); }
      const g = D.get(u, 'vgame', 'state'); return side(cs, (g.slabs || []).filter(() => rnd(3) === 0).map(x => x.cert), rnd(4) === 0 ? rnd(6000) / 100 : 0); };
    const t = D.offer('r' + i); D.failAt = rnd(5) === 0 ? rnd(3) : -1; const r = await tryIt(D, t, pick('ann'), pick('bob')); if (r === 'done') done++;
    if (D.total() !== all) { ok(false, `random trade ${i} changed the totals`); break; } }
  ok(done > 150 && D.total() === all, `random trades: ${done} of 300 done, totals the same`); }
console.log(bad ? `${bad} of ${n} FAILED` : `all ${n} passed`); process.exit(bad ? 1 : 0);
