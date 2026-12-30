// Deleting an account (src/mydata.js wipe) on an in-memory SQLite with every table the site has and made-up people:
//   node --experimental-sqlite tools/test/wipe-check.mjs
// afterwards the person's id is nowhere in any table, everyone else's rows are exactly as before, and a failure at any step deletes nothing.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import { wipe, exportData } from '../../src/mydata.js';
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const read = p => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
// the real table definitions: schema.sql, plus any the Worker makes itself
const src = fs.readdirSync(new URL('../../src/', import.meta.url)).filter(f => f.endsWith('.js')).map(f => read('src/' + f)).join('\n');
const defs = [read('schema.sql'), ...[...src.matchAll(/CREATE TABLE IF NOT EXISTS \w+ \([^`']*?\)(?=[`'])/g)].map(m => m[0] + ';'), ...[...src.matchAll(/`(CREATE TABLE IF NOT EXISTS [^`]*)`/g)].map(m => m[1] + ';')].join('\n');
const PEOPLE = ['owner', 'ann', 'anna', 'bob', 'ann_2'];   // names that contain each other
function mk() {
  const db = new DatabaseSync(':memory:'); db.exec(defs);
  const D = { db, failAt: -1, last: 0,
    prepare(sql) { const st = { a: [], bind(...a) { st.a = a; return st; }, ex() { const a = /\?\d/.test(sql) ? [Object.fromEntries(st.a.map((v, i) => ['?' + (i + 1), v]))] : st.a; return /^\s*SELECT/.test(sql) ? { results: db.prepare(sql).all(...a) } : { results: [], meta: { changes: Number(db.prepare(sql).run(...a).changes) } }; },
      async all() { return st.ex(); }, async run() { return st.ex(); }, async first() { return st.ex().results[0] || null; } }; return st; },
    async batch(L) { D.last = L.length; db.exec('BEGIN'); try { L.forEach((s, i) => { if (i === D.failAt) throw new Error('made to fail'); s.ex(); }); } catch (e) { db.exec('ROLLBACK'); throw e; } db.exec('COMMIT'); } };
  const ins = (t, ...v) => db.prepare(`INSERT INTO ${t} VALUES (${v.map(() => '?').join(',')})`).run(...v), J = JSON.stringify;
  for (const p of PEOPLE) {
    ins('users', p, p.toUpperCase(), 'hash', p === 'owner' ? 'admin' : 'member', 1, 0);
    for (const c of ['owned', 'buylist', 'vbinder', 'vgame', 'photos', 'xsets', 'sealed', 'watchlist', 'trade']) ins('docs', p, c, 'x1', J({ c: { 1: { R: 2 } }, ops: ['abc'] }), 5);
    ins('docs', p, 'share', 'allow', J({ ids: PEOPLE.filter(x => x !== p) }), 5);
    ins('blobs', 'b-' + PEOPLE.indexOf(p), 'image/jpeg', new Uint8Array([1, 2]), 1, p);
    ins('usage', 'read:' + p, 3, 'd'); ins('usage', 'blob:' + p, 3, 'd'); ins('logins', 'u:' + p, 2, 1); ins('logins', 'd:' + p + ':00ff', 2, 1);
    ins('invites', 'i' + p.length + PEOPLE.indexOf(p), 'h' + PEOPLE.indexOf(p), 'for someone', 'owner', 1, 2, p, 1);
  }
  ins('invites', 'open', 'hopen', '', 'owner', 1, 2, null, null); ins('logins', '1.2.3.4', 1, 1); ins('docs', '_shared', 'pxlatest', 'SVI', '{"p":{}}', 5); ins('prices', 'c|SVI|1|R', '2026-12-20', 1, 'tcg');
  const pairs = [['ann', 'bob'], ['bob', 'ann'], ['anna', 'bob'], ['bob', 'ann_2']];
  pairs.forEach(([a, b], i) => { ins('vtrades', 't' + i, a, b, i % 2 ? 'done' : 'open', 1, 1, '{}', '{}', 'hi', null);
    db.prepare('INSERT INTO duels (id, a, b, mode, status, created, updated, wait, winner, spec) VALUES (?,?,?,?,?,1,1,?,?,?)').run('d' + i, a, b, 'full', 'play', a, b, J({ a, b })); });
  // v146 tournaments: one ann made that waits, one of bob's that waits, one being played with ann in it, one that's over, one without her
  const cup = (id, status, L, ms) => { ins('cups', id, 'CODE' + id, L[0], status, '{}', 1, 1); L.forEach((u, i) => ins('cup_players', id, i, u, 'deck' + i, 0)); ms.forEach(m => ins('cup_matches', null, id, 1, ...m)); };
  cup('c0', 'open', ['ann', 'bob'], []); cup('c1', 'open', ['bob', 'ann'], []); cup('c2', 'play', ['ann', 'bob', 'anna'], [[0, 1, 1, 2, 6], [0, 2, null, null, null], [1, 2, null, null, null]]); cup('c3', 'over', ['bob', 'ann'], [[0, 1, 1, 3, 6]]); cup('c4', 'play', ['bob', 'anna'], [[0, 1, null, null, null]]);
  D.names = () => db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all().map(r => r.name);
  D.rows = () => Object.fromEntries(D.names().map(t => [t, db.prepare(`SELECT * FROM ${t}`).all().map(r => J(r))]));
  return D;
}
const mentions = (row, id) => new RegExp(`(^|[^a-z0-9_])${id}([^a-z0-9_]|$)`).test(row);
{ const D = mk(), was = D.rows();
  ok(['users', 'docs', 'blobs', 'usage', 'logins', 'invites', 'vtrades', 'duels', 'prices'].every(t => was[t] && was[t].length), 'every table is there and has rows');
  ok(D.names().every(t => was[t].length), 'no table was left without test rows (a new table needs rows here, and a line in wipe): ' + D.names().filter(t => !was[t].length));
  await wipe({ DB: D }, 'ann'); const now = D.rows();
  for (const t of D.names()) { ok(!now[t].some(r => mentions(r, 'ann')), t + ': nothing left of the deleted person: ' + now[t].find(r => mentions(r, 'ann')));
    if (t !== 'docs' && !t.startsWith('cup')) ok(JSON.stringify(now[t]) === JSON.stringify(was[t].filter(r => !mentions(r, 'ann'))), t + ': everyone else’s rows are the same'); }
  const cups = t => JSON.stringify(D.db.prepare(t).all().map(r => Object.values(r)));
  ok(cups('SELECT id, owner, status FROM cups ORDER BY id') === '[["c1","bob","open"],["c2","","play"],["c3","bob","over"],["c4","bob","play"]]', 'tournaments: the one she made that hadn’t started is gone, the others stay');
  ok(cups('SELECT cup, seat, user, gone FROM cup_players ORDER BY cup, seat') === '[["c1",0,"bob",0],["c2",0,"",1],["c2",1,"bob",0],["c2",2,"anna",0],["c3",0,"bob",0],["c3",1,"",0],["c4",0,"bob",0],["c4",1,"anna",0]]', 'their players: her seat has no name');
  ok(cups('SELECT cup, a, b, winner, pa, pb FROM cup_matches ORDER BY cup, a, b') === '[["c2",0,1,1,2,6],["c2",0,2,2,0,6],["c2",1,2,null,null,null],["c3",0,1,1,3,6],["c4",0,1,null,null,null]]', 'their matches: only her unfinished one is given up');
  const plain = rows => JSON.stringify(rows.filter(r => !r.includes('"share"') && !r.includes('"user":"ann"')));
  ok(plain(now.docs) === plain(was.docs), 'docs: everyone else’s rows are the same');
  for (const p of ['owner', 'anna', 'bob', 'ann_2']) { const d = JSON.parse(D.db.prepare("SELECT data FROM docs WHERE user = ? AND coll = 'share'").get(p).data); ok(JSON.stringify(d.ids) === JSON.stringify(PEOPLE.filter(x => x !== p && x !== 'ann')), p + ': share list lost only the deleted name'); } }
{ const D0 = mk(); await wipe({ DB: D0 }, 'ann'); const steps = D0.last;
  for (let k = 0; k < steps; k++) { const D = mk(), was = JSON.stringify(D.rows()); D.failAt = k; let threw = false; try { await wipe({ DB: D }, 'ann'); } catch { threw = true; } ok(threw && JSON.stringify(D.rows()) === was, `failing at step ${k + 1} of ${steps} deletes nothing`); } }
for (const id of ['owner', '_shared', '', 'x', "ann' OR 1=1", '%', undefined]) { const D = mk(), was = JSON.stringify(D.rows()); let threw = false; try { await wipe({ DB: D }, id); } catch { threw = true; } ok(threw && JSON.stringify(D.rows()) === was, 'refused: ' + id); }
{ const D = mk(); await wipe({ DB: D }, 'ann', false); const r = D.rows(); ok(r.users.some(x => mentions(x, 'ann')) && r.invites.some(x => mentions(x, 'ann')) && !r.docs.some(x => mentions(x, 'ann')), 'a name used again: old rows go, the new account and its invite stay'); }
{ const D = mk(), x = await exportData({ DB: D }, { id: 'ann', name: 'Ann', role: 'member' }), t = JSON.stringify(x);
  ok(Object.keys(x.data).length === 10 && x.photos.length === 1 && x.virtualTrades.length === 2 && x.battles.length === 2 && x.tournaments.length === 4, 'the download has every kind of row');
  ok(!/"hash"|pass_hash|"spec"|snap/.test(t) && !JSON.stringify(x.data.owned).includes('ops'), 'no passphrase hash or server bookkeeping in it');
  ok(x.photos[0].id === 'b-1' && x.virtualTrades.concat(x.battles).every(r => r.from === 'ann' || r.to === 'ann'), 'only rows the person is in'); }
console.log(bad ? `${bad} of ${n} failed` : `all ${n} passed`); if (bad) process.exit(1);
