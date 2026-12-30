/* v81: a virtual trade as one single database save (used by vtAct in worker.js). Before this, a trade took the cards from both
   people and then handed them over, one save at a time, so a failure in between could lose cards or leave the offer stuck.
   Now everything is worked out in memory first and saved in one D1 batch, which is one transaction: all of it lands, or none.
   The first statement closes the offer, and only if it is still open and every doc is exactly as it was read (`updated`). The
   docs are only written if that worked: it leaves a one-time mark in `why`, which the last statement removes. */
const VT_KEEP = 14 * 864e5, CHUNK = 400_000;
const r2 = v => Math.round(v * 100) / 100;
// one logged change: vbinder {c: {num: {f: delta}}}; vgame/state {w: wallet delta, rm: [certs], add: [slab objects]}
export function vtApply(coll, d, e) {
  if (coll === 'vbinder') { d.c = d.c && typeof d.c === 'object' ? d.c : {};
    for (const num in e.c || {}) for (const f in e.c[num]) { const h = d.c[num] = d.c[num] || {}, v = (+h[f] || 0) + e.c[num][f];
      if (v > 0) h[f] = v; else delete h[f]; if (!Object.keys(h).length) delete d.c[num]; }
    return d; }
  if (e.w) d.wallet = r2((+d.wallet || 0) + e.w);
  if ((e.rm || []).length) d.slabs = (d.slabs || []).filter(s => !e.rm.includes(String(s && s.cert)));
  if ((e.add || []).length) { d.slabs = d.slabs || []; for (const s of e.add) if (!d.slabs.some(x => x && String(x.cert) === String(s.cert))) d.slabs.unshift(s); }
  return d;
}
const bySet = side => { const o = {}; for (const c of side.cards) { const h = (o[c.set] = o[c.set] || {})[c.num] = o[c.set][c.num] || {}; h[c.f] = (h[c.f] || 0) + c.n; } return o; };
const neg = c => { const o = {}; for (const n in c) { o[n] = {}; for (const f in c[n]) o[n][f] = -c[n][f]; } return o; };

// works out every changed doc. docs: Map "user|coll|id" -> {d, updated} as read (updated -1 = no such doc yet).
// Returns {out: [[user, coll, id, updatedAsRead, newUpdated, text]]}, or {lacks: 'a' | 'b'} when that person no longer has it all.
export function vtPlan(t, give, get, docs, now) {
  const touched = new Map();
  const doc = (user, coll, id) => { const k = `${user}|${coll}|${id}`;
    if (!touched.has(k)) { const r = docs.get(k) || { d: null, updated: -1 };
      touched.set(k, { user, coll, id, was: r.updated, d: r.d ? JSON.parse(JSON.stringify(r.d)) : coll === 'vbinder' ? { c: {}, era: 2 } : { wallet: 0, era: 2 } }); }
    return touched.get(k); };
  const change = (x, e) => { const d = x.d, tx = Math.max(now, (+d.tx || 0) + 1);
    vtApply(x.coll, d, e); d.tx = tx; d.era = Math.max(2, +d.era || 0);
    d.txlog = (Array.isArray(d.txlog) ? d.txlog : []).filter(l => l.tx > tx - VT_KEEP).concat({ ...e, tx }).slice(-300); };
  const slabs = {};
  for (const [user, side, who] of [[t.a, give, 'a'], [t.b, get, 'b']]) {   // take, checking each still has it
    const sets = bySet(side);
    for (const set in sets) { const x = doc(user, 'vbinder', set);
      for (const n in sets[set]) for (const f in sets[set][n]) if (!((+((x.d.c || {})[n] || {})[f] || 0) >= sets[set][n][f])) return { lacks: who };
      change(x, { c: neg(sets[set]) }); }
    slabs[who] = [];
    if (side.slabs.length || side.money) { const x = doc(user, 'vgame', 'state'), d = x.d;
      if ((+d.era || 0) < 2 || (+d.wallet || 0) + 1e-9 < side.money) return { lacks: who };
      slabs[who] = side.slabs.map(c => (d.slabs || []).find(s => s && String(s.cert) === c));
      if (!slabs[who].every(Boolean)) return { lacks: who };
      change(x, { w: -side.money, rm: side.slabs }); }
  }
  for (const [user, side, from] of [[t.b, give, 'a'], [t.a, get, 'b']]) {   // hand over
    const sets = bySet(side);
    for (const set in sets) change(doc(user, 'vbinder', set), { c: sets[set] });
    if (side.slabs.length || side.money) change(doc(user, 'vgame', 'state'), { w: side.money, add: slabs[from] });
  }
  return { out: [...touched.values()].map(x => [x.user, x.coll, x.id, x.was, Math.max(now, x.was + 1), JSON.stringify(x.d)]) };
}

// does the whole trade. Returns 'done', 'not_open', {lacks: 'a' | 'b'} (nothing moved), or throws (nothing moved, offer still open).
export async function vtSwap(DB, t, give, get) {
  const want = new Map(), add = (u, c, i) => want.set(`${u}|${c}|${i}`, [u, c, i]);
  for (const side of [give, get]) for (const u of [t.a, t.b]) { for (const c of side.cards) add(u, 'vbinder', c.set); if (side.slabs.length || side.money) add(u, 'vgame', 'state'); }
  const keys = JSON.stringify([...want.values()]);
  for (let i = 0; i < 6; i++) {
    const { results } = await DB.prepare(`SELECT d.user, d.coll, d.id, d.data, d.updated FROM json_each(?) j JOIN docs d
      ON d.user = json_extract(j.value, '$[0]') AND d.coll = json_extract(j.value, '$[1]') AND d.id = json_extract(j.value, '$[2]')`).bind(keys).all();
    const docs = new Map();
    for (const r of results) docs.set(`${r.user}|${r.coll}|${r.id}`, { d: JSON.parse(r.data), updated: r.updated });   // unreadable data: throws, nothing moves
    const now = Date.now(), plan = vtPlan(t, give, get, docs, now);
    if (plan.lacks) {
      const f = await DB.prepare("UPDATE vtrades SET status = 'failed', why = ?, updated = ? WHERE id = ? AND status = 'open'").bind(plan.lacks === 'a' ? 'gave_away' : 'they_lack', now, t.id).run();
      return f.meta && f.meta.changes ? plan : 'not_open';
    }
    const mark = 'mark:' + crypto.randomUUID(), chunks = [[]]; let size = 0;
    for (const o of plan.out) { if (size && size + o[5].length > CHUNK) { chunks.push([]); size = 0; } chunks[chunks.length - 1].push([o[0], o[1], o[2], o[4], o[5]]); size += o[5].length; }
    const res = await DB.batch([
      DB.prepare(`UPDATE vtrades SET status = 'done', why = ?, updated = ? WHERE id = ? AND status = 'open' AND NOT EXISTS (
        SELECT 1 FROM json_each(?) j LEFT JOIN docs d ON d.user = json_extract(j.value, '$[0]') AND d.coll = json_extract(j.value, '$[1]') AND d.id = json_extract(j.value, '$[2]')
        WHERE COALESCE(d.updated, -1) != json_extract(j.value, '$[3]'))`).bind(mark, now, t.id, JSON.stringify(plan.out.map(o => o.slice(0, 4)))),
      ...chunks.map(c => DB.prepare(`INSERT INTO docs (user, coll, id, data, updated)
        SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]'), json_extract(value, '$[2]'), json_extract(value, '$[4]'), json_extract(value, '$[3]') FROM json_each(?)
        WHERE EXISTS (SELECT 1 FROM vtrades WHERE id = ? AND why = ?)
        ON CONFLICT(user, coll, id) DO UPDATE SET data = excluded.data, updated = excluded.updated`).bind(JSON.stringify(c), t.id, mark)),
      DB.prepare('UPDATE vtrades SET why = NULL WHERE id = ? AND why = ?').bind(t.id, mark),
    ]);
    if (res[0].meta && res[0].meta.changes) return 'done';
    const cur = await DB.prepare('SELECT status FROM vtrades WHERE id = ?').bind(t.id).first();
    if (!cur || cur.status !== 'open') return 'not_open';   // cancelled or answered meanwhile
  }
  throw new Error('busy');
}
