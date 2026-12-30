/* v99: the pack game saves in one piece (POST /api/vgame/save). Before this a page saved each virtual-binder set and the wallet one
   after another, so an out-of-date page could have its wallet save refused after the cards were already gone (or added for free), and
   two devices adding to one set wiped each other's cards.
   A page now sends {id, base, state, cards}: `state` is the whole vgame/state (wallet, slabs, shop), made from the copy numbered `base`;
   `cards` is only what changed, {SET: {num: {finish: +n or -n}}}. All of it lands in one D1 batch (one transaction), or none of it does.
   Refused with 409 stale, nothing changed, when: the stored copy has moved on from `base`; a virtual trade landed since; or the change
   takes a card the binder doesn't have. `id` names the save: sent again because its answer got lost, it isn't counted twice. */
import { vtApply } from './vtswap.js';
const CHUNK = 400_000;
const obj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const no = (s, body) => ({ s, body });
// what's wrong with a request, or '' when it can be used
export function vgBad(b) {
  if (!obj(b) || typeof b.id !== 'string' || !/^[a-z0-9]{8,40}$/.test(b.id) || !Number.isInteger(b.base) || b.base < 0 || !obj(b.state) || !obj(b.cards)) return 'bad_json';
  if (!Number.isFinite(b.state.wallet)) return 'bad_json';
  if (!((+b.state.era || 0) >= 2)) return 'old_game';
  for (const set in b.cards) { if (!/^[A-Za-z0-9_\-.~:@+]{1,200}$/.test(set) || !obj(b.cards[set])) return 'bad_json';
    for (const num in b.cards[set]) { if (!/^[A-Za-z0-9.\-]{1,16}$/.test(num) || !obj(b.cards[set][num])) return 'bad_json';
      for (const f in b.cards[set][num]) { const n = b.cards[set][num][f]; if (!/^[A-Za-z0-9]{1,16}$/.test(f) || !Number.isInteger(n) || Math.abs(n) > 99999) return 'bad_json'; } } }
  return '';
}
export async function vgSave(DB, user, b) {
  const bad = vgBad(b); if (bad) return no(bad === 'old_game' ? 409 : 400, { error: bad });
  const sets = Object.keys(b.cards), keys = JSON.stringify([['vgame', 'state'], ...sets.map(s => ['vbinder', s])]);
  for (let i = 0; i < 6; i++) {
    const { results } = await DB.prepare(`SELECT d.coll, d.id, d.data, d.updated FROM json_each(?) j JOIN docs d
      ON d.user = ? AND d.coll = json_extract(j.value, '$[0]') AND d.id = json_extract(j.value, '$[1]')`).bind(keys, user).all();
    const at = new Map(results.map(r => [r.coll + '|' + r.id, r]));
    const old = at.get('vgame|state'), cur = old ? JSON.parse(old.data) : {}, rev = +cur.rev || 0;
    if (cur.op === b.id) return no(200, { ok: true, again: true, rev });
    const stale = why => no(409, { error: 'stale', why, rev });
    if (b.base !== rev) return stale('moved_on');
    const log = Array.isArray(cur.txlog) ? cur.txlog : [];
    if (log.some(e => e.tx > (+b.state.tx || 0))) return stale('traded');
    const now = Date.now(), up = r => r ? Math.max(now, r.updated + 1) : now, st = { ...b.state, rev: rev + 1, op: b.id };
    delete st.base; delete st.txlog; delete st.tx; if (cur.tx) st.tx = cur.tx; if (log.length) st.txlog = log;
    const out = [['vgame', 'state', old ? old.updated : -1, up(old), JSON.stringify(st)]];
    for (const set of sets) {
      const r = at.get('vbinder|' + set); let d = r ? JSON.parse(r.data) : {}; if (!((+d.era || 0) >= 2)) d = {};   // cards from before the v24 reset don't count
      const c = obj(d.c) ? d.c : {};
      for (const num in b.cards[set]) for (const f in b.cards[set][num]) if ((+(c[num] || {})[f] || 0) + b.cards[set][num][f] < 0) return stale('not_there');
      d = vtApply('vbinder', { ...d, c }, { c: b.cards[set] }); d.era = Math.max(2, +d.era || 0); d.updated = new Date(now).toISOString();
      out.push(['vbinder', set, r ? r.updated : -1, up(r), JSON.stringify(d)]);
    }
    // the state goes first, and only if every doc is still as it was read; the sets are written only if the state was (its op is this save's id)
    const chunks = [[]]; let size = 0;
    for (const o of out.slice(1)) { if (size && size + o[4].length > CHUNK) { chunks.push([]); size = 0; } chunks[chunks.length - 1].push([o[0], o[1], o[3], o[4]]); size += o[4].length; }
    const res = await DB.batch([
      DB.prepare(`INSERT INTO docs (user, coll, id, data, updated) SELECT ?, 'vgame', 'state', ?, ? WHERE NOT EXISTS (
        SELECT 1 FROM json_each(?) j LEFT JOIN docs d ON d.user = ? AND d.coll = json_extract(j.value, '$[0]') AND d.id = json_extract(j.value, '$[1]')
        WHERE COALESCE(d.updated, -1) != json_extract(j.value, '$[2]'))
        ON CONFLICT(user, coll, id) DO UPDATE SET data = excluded.data, updated = excluded.updated`).bind(user, out[0][4], out[0][3], JSON.stringify(out.map(o => o.slice(0, 3))), user),
      ...chunks.filter(c => c.length).map(c => DB.prepare(`INSERT INTO docs (user, coll, id, data, updated)
        SELECT ?, json_extract(value, '$[0]'), json_extract(value, '$[1]'), json_extract(value, '$[3]'), json_extract(value, '$[2]') FROM json_each(?)
        WHERE EXISTS (SELECT 1 FROM docs WHERE user = ? AND coll = 'vgame' AND id = 'state' AND json_extract(data, '$.op') = ?)
        ON CONFLICT(user, coll, id) DO UPDATE SET data = excluded.data, updated = excluded.updated`).bind(user, JSON.stringify(c), user, b.id)),
    ]);
    if (res[0].meta && res[0].meta.changes) return no(200, { ok: true, rev: rev + 1 });
  }
  return no(503, { error: 'busy' });
}
