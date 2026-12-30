/* v181: POST /api/me/import saves what the Import page (pages/import.js) showed, all of it or none of it. It works only on the signed-in
   person's own rows; the id comes from the signed cookie, never from the request.
     c:      {set: {number: {finish: [copies shown as now, copies after]}}}. If any count is no longer what the preview showed, nothing is
             saved and the answer is 409, so what lands is always what the person looked at. The same request sent twice counts once.
     x:      sets the binder doesn't hold yet (docs xsets/<id>), only added when missing
     buy, sealed: [{id, data}] for the Want list and Sealed, only added when missing; nothing there is ever overwritten
     undo:   {at, x, buy, sealed}: Undo takes off what an import added, if it hasn't been touched since. `at` is the moment the import's answer gave
   Everything goes in one D1 batch, which is one transaction. Its first statement fails on purpose (bad JSON) when a set's row changed
   since it was read, and that rolls the whole batch back. */
const ID = /^[A-Za-z0-9_\-.~:@+]{1,200}$/, SET = /^[A-Za-z0-9_.\-]{1,60}$/, FIN = /^(R|H|RH|PB|MB|ES|FB|LB|QB|DB|TR|1st)$/, CHUNK = 400_000, MAX = 2_500_000;
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), copies = n => Number.isInteger(n) && n >= 0 && n <= 9999;
const bad = detail => ({ s: 400, body: { error: 'bad_import', detail } });

// checks the shape; returns an error text or ''
export function importCheck(b) {
  if (!isObj(b) || !isObj(b.c)) return 'cards';
  const sets = Object.keys(b.c); let cells = 0; if (sets.length > 500) return 'too many sets';
  for (const s of sets) { if (!SET.test(s) || !isObj(b.c[s])) return 'set';
    for (const n in b.c[s]) { if (!/^[1-9]\d{0,3}$/.test(n) || !isObj(b.c[s][n])) return 'number';
      for (const f in b.c[s][n]) { const p = b.c[s][n][f]; if (!FIN.test(f) || !Array.isArray(p) || p.length !== 2 || !copies(p[0]) || !copies(p[1])) return 'count'; if (++cells > 100_000) return 'too many cards'; } } }
  for (const [k, max] of [['buy', 5000], ['sealed', 2000]]) { const L = b[k] ?? []; if (!Array.isArray(L) || L.length > max) return k;
    for (const x of L) if (!isObj(x) || !ID.test(x.id || '') || x.id === '_meta' || !isObj(x.data) || typeof x.data.name !== 'string' || JSON.stringify(x.data).length > 8000) return k; }
  if (b.x != null) { if (!isObj(b.x) || Object.keys(b.x).length > 300) return 'sets';
    for (const k in b.x) { const d = b.x[k]; if (!SET.test(k) || !isObj(d) || !Array.isArray(d.cards) || d.cards.length > 2000 || JSON.stringify(d).length > 300_000 || !d.cards.every(c => Array.isArray(c) && Number.isInteger(c[0]) && typeof c[1] === 'string')) return 'sets'; } }
  if (b.undo != null) { const u = b.undo; if (!isObj(u) || !Number.isInteger(u.at)) return 'undo';
    for (const k of ['x', 'buy', 'sealed']) if (!Array.isArray(u[k]) || u[k].length > 5000 || !u[k].every(i => typeof i === 'string' && ID.test(i))) return 'undo'; }
  return '';
}
// one set's new record, or 'changed' (a count isn't what the preview showed), or 'same' (already as asked)
export function importApply(d, want) {
  const c = isObj(d.c) ? d.c : {}; let same = true, ok = true;
  for (const n in want) for (const f in want[n]) { const now = +((c[n] || {})[f]) || 0; if (now !== want[n][f][1]) same = false; if (now !== want[n][f][0]) ok = false; }
  if (same) return 'same'; if (!ok) return 'changed';
  d.c = c; d.p = isObj(d.p) ? d.p : {};
  for (const n in want) { const h = c[n] || {}; for (const f in want[n]) { if (want[n][f][1]) h[f] = want[n][f][1]; else delete h[f]; }
    if (Object.keys(h).length) c[n] = h; else delete c[n]; delete d.p[n]; }
  d.updated = new Date().toISOString(); return d;
}
export async function importSave(DB, user, text) {
  if (text.length > MAX) return { s: 413, body: { error: 'too_big' } };
  let b; try { b = JSON.parse(text); } catch { return bad('json'); }
  const wrong = importCheck(b); if (wrong) return bad(wrong);
  const codes = Object.keys(b.c), u = b.undo || null, q = (sql, ...v) => DB.prepare(sql).bind(...v);
  for (let i = 0; i < 5; i++) {
    const had = new Map(), out = [], now = Date.now(); let same = 0;
    if (codes.length) for (const r of (await q("SELECT id, data, updated FROM docs WHERE user = ? AND coll = 'owned' AND id IN (SELECT value FROM json_each(?))", user, JSON.stringify(codes)).all()).results) had.set(r.id, r);
    for (const code of codes) { const r = had.get(code), d = importApply(r ? JSON.parse(r.data) || {} : {}, b.c[code]);   // unreadable data: throws, nothing is saved
      if (d === 'same') { same++; continue; } if (d === 'changed') return { s: 409, body: { error: 'changed', set: code } };
      out.push([code, r ? r.updated : -1, Math.max(now, r ? r.updated + 1 : 0), JSON.stringify(d)]); }
    const L = [];
    if (out.length) L.push(q(`SELECT CASE WHEN EXISTS (SELECT 1 FROM json_each(?) j LEFT JOIN docs d ON d.user = ? AND d.coll = 'owned' AND d.id = json_extract(j.value, '$[0]')
      WHERE COALESCE(d.updated, -1) != json_extract(j.value, '$[1]')) THEN json('moved') ELSE 1 END`, JSON.stringify(out.map(o => o.slice(0, 2))), user));
    const put = (coll, rows, keep) => { let part = [], size = 0; const send = () => { if (part.length) L.push(q(`INSERT INTO docs (user, coll, id, data, updated) SELECT ?, ?, json_extract(value, '$[0]'), json_extract(value, '$[2]'), json_extract(value, '$[1]') FROM json_each(?) WHERE true
        ON CONFLICT(user, coll, id) DO ${keep ? 'NOTHING' : 'UPDATE SET data = excluded.data, updated = excluded.updated'}`, user, coll, JSON.stringify(part))); part = []; size = 0; };
      for (const r of rows) { if (size && size + r[2].length > CHUNK) send(); part.push(r); size += r[2].length; } send(); };
    put('xsets', Object.entries(b.x || {}).map(([k, d]) => [k, now, JSON.stringify(d)]), true);
    put('owned', out.map(o => [o[0], o[2], o[3]]));
    put('buylist', (b.buy || []).map(x => [x.id, now, JSON.stringify(x.data)]), true);
    put('sealed', (b.sealed || []).map(x => [x.id, now, JSON.stringify(x.data)]), true);
    if (u) { // only rows this import made and nobody changed since: their `updated` is still the import's own moment
      const ids = k => JSON.stringify(u[k]);
      L.push(q("DELETE FROM docs WHERE user = ? AND coll = 'buylist' AND id IN (SELECT value FROM json_each(?)) AND updated = ?", user, ids('buy'), u.at),
        q("DELETE FROM docs WHERE user = ? AND coll = 'sealed' AND id IN (SELECT value FROM json_each(?)) AND updated = ?", user, ids('sealed'), u.at),
        q(`DELETE FROM docs WHERE user = ? AND coll = 'xsets' AND id IN (SELECT value FROM json_each(?)) AND NOT EXISTS (SELECT 1 FROM docs o WHERE o.user = docs.user AND o.coll = 'owned' AND o.id = docs.id AND json_extract(o.data, '$.c') != '{}')
          AND NOT EXISTS (SELECT 1 FROM docs w WHERE w.user = docs.user AND w.coll = 'buylist' AND json_extract(w.data, '$.set') = docs.id)`, user, ids('x'))); }
    if (!L.length) return { s: 200, body: { ok: true, sets: 0, again: same > 0, at: now } };
    try { const r = await DB.batch(L), took = u ? r.slice(-3, -1).reduce((n, x) => n + ((x.meta && x.meta.changes) || 0), 0) : 0; return { s: 200, body: { ok: true, sets: out.length, again: same > 0 && !out.length, at: now, took } }; }
    catch (e) { if (!/malformed JSON/i.test(String(e && e.message))) throw e; }   // a tap on another device landed in between: read again
  }
  return { s: 503, body: { error: 'busy' } };
}
