/* My data (review M7): anyone can download everything the site keeps about them, and a member can delete their account for good.
   Both work only on the signed-in person's own id, which comes from the signed cookie, never from the request.

   What belongs to a person: their users row, their docs rows (cards, Want list, alerts, sealed, sets, photo records, virtual binder, game
   money and logs, trade and share choices, messages sent from Help), their photos (blobs), virtual trades, online Battle matches and tournaments they are in, their daily
   counters, the invite they joined with, their failed sign-in count, and their id on other people's share lists.
   Not per person, so left alone: the shared price history ('_shared' docs and the prices table).
   A new table or column that names a person must be added to wipe() and to tools/test/mydata-check.mjs. */
const ID = /^[a-z][a-z0-9_]{1,23}$/;   // never '_shared'

async function tables(env) {
  const { results } = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
  return new Set(results.map(r => r.name));
}
const parse = t => { try { return JSON.parse(t); } catch { return null; } };

export async function exportData(env, me) {
  const has = await tables(env), out = { app: 'Pikadex', made: new Date().toISOString(), data: {}, photos: [], virtualTrades: [], battles: [] };
  const u = await env.DB.prepare('SELECT id, name, role, created FROM users WHERE id = ?').bind(me.id).first();
  out.account = { name: me.name, signInName: me.id, role: me.role, created: u && u.created ? new Date(u.created).toISOString() : null };
  const { results } = await env.DB.prepare('SELECT coll, id, data, updated FROM docs WHERE user = ? ORDER BY coll, id').bind(me.id).all();
  for (const r of results) { const d = parse(r.data); if (r.coll === 'owned' && d) delete d.ops;   // ops: only the server needs these
    (out.data[r.coll] ||= {})[r.id] = d; }
  out.photos = (await env.DB.prepare('SELECT id, type, created FROM blobs WHERE user = ? ORDER BY created').bind(me.id).all()).results;
  if (has.has('vtrades')) out.virtualTrades = (await env.DB.prepare('SELECT a, b, status, created, give, get, note FROM vtrades WHERE a = ? OR b = ? ORDER BY created').bind(me.id, me.id).all()).results
    .map(t => ({ from: t.a, to: t.b, status: t.status, created: new Date(t.created).toISOString(), give: parse(t.give), get: parse(t.get), note: t.note }));
  if (has.has('duels')) out.battles = (await env.DB.prepare('SELECT a, b, mode, status, created, updated, winner FROM duels WHERE a = ? OR b = ? ORDER BY created').bind(me.id, me.id).all()).results
    .map(d => ({ from: d.a, to: d.b, mode: d.mode, status: d.status, started: new Date(d.created).toISOString(), lastMove: new Date(d.updated).toISOString(), winner: d.winner }));
  if (has.has('cup_players')) out.tournaments = (await env.DB.prepare('SELECT c.status, c.created, c.owner = p.user AS mine, p.deck, p.gone FROM cup_players p JOIN cups c ON c.id = p.cup WHERE p.user = ? ORDER BY c.created').bind(me.id).all()).results   // v146
    .map(c => ({ made: new Date(c.created).toISOString(), status: c.status, byMe: !!c.mine, deck: c.deck, left: !!c.gone }));
  return out;
}

// every row about this person, as one batch: D1 runs it as one transaction, so either all of it goes or none of it
// account false: only what was left behind under the name; the users row and the invite stay (a new account with a used-again name)
export async function wipe(env, id, account = true) {
  if (!ID.test(id) || id === 'owner') throw new Error('refused');
  const has = await tables(env), q = (sql, ...v) => env.DB.prepare(sql).bind(...v), L = [];
  L.push(q('DELETE FROM docs WHERE user = ?', id), q('DELETE FROM blobs WHERE user = ?', id));
  if (has.has('vtrades')) L.push(q('DELETE FROM vtrades WHERE a = ? OR b = ?', id, id));
  if (has.has('duels')) L.push(q('DELETE FROM duels WHERE a = ? OR b = ?', id, id));
  // v146: a tournament goes on for the others. The matches this person still had count as given up, and their seat stays without a name
  if (has.has('cup_players')) L.push(q(`UPDATE cup_matches SET winner = CASE WHEN a = (SELECT seat FROM cup_players p WHERE p.cup = cup_matches.cup AND p.user = ?1) THEN b ELSE a END,
      pa = CASE WHEN a = (SELECT seat FROM cup_players p WHERE p.cup = cup_matches.cup AND p.user = ?1) THEN 0 ELSE 6 END, pb = CASE WHEN b = (SELECT seat FROM cup_players p WHERE p.cup = cup_matches.cup AND p.user = ?1) THEN 0 ELSE 6 END
      WHERE winner IS NULL AND EXISTS (SELECT 1 FROM cup_players p WHERE p.cup = cup_matches.cup AND p.user = ?1 AND p.seat IN (cup_matches.a, cup_matches.b))`, id),
    q("DELETE FROM cup_players WHERE cup IN (SELECT id FROM cups WHERE status = 'cancelled' OR (status = 'open' AND owner = ?))", id), q("DELETE FROM cups WHERE status = 'cancelled' OR (status = 'open' AND owner = ?)", id),
    q("DELETE FROM cup_players WHERE user = ? AND cup IN (SELECT id FROM cups WHERE status = 'open')", id),
    q("UPDATE cup_players SET user = '', gone = CASE WHEN (SELECT status FROM cups WHERE id = cup) = 'play' THEN 1 ELSE gone END WHERE user = ?", id), q("UPDATE cups SET owner = '' WHERE owner = ?", id));
  if (has.has('usage')) L.push(q('DELETE FROM usage WHERE k IN (?, ?, ?)', 'read:' + id, 'blob:' + id, 'help:' + id));
  // off other people's share lists, so a later person with the same name isn't let in by an old yes
  L.push(q(`UPDATE docs SET updated = updated + 1, data = json_set(data, '$.ids', json((SELECT json_group_array(value) FROM json_each(docs.data, '$.ids') WHERE value != ?)))
    WHERE coll = 'share' AND id = 'allow' AND json_valid(data) AND EXISTS (SELECT 1 FROM json_each(docs.data, '$.ids') WHERE value = ?)`, id, id));
  if (account && has.has('invites')) L.push(q('DELETE FROM invites WHERE used_by = ?', id));
  if (account) L.push(q('DELETE FROM logins WHERE ip = ? OR substr(ip, 1, ?) = ?', 'u:' + id, id.length + 3, 'd:' + id + ':'), q("DELETE FROM users WHERE id = ? AND role != 'admin'", id));
  await env.DB.batch(L);
}
