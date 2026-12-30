/* v35 Play each other. The Worker keeps every online match in D1 table `duels`, so a
   player can take their turn whenever they like and the other's hand stays secret.

   How a match is kept: public/battle.js runs here too (src/battle-env.js), and the match lives as two copies, one seen from each
   player (seat 0 = the challenger, seat 1 = the other). Both copies start from the same seed and take every move in the same order,
   so they stay alike: each move is played on both and refused unless their digests agree. A copy is stored packed when it is at rest
   (snap0, snap1); a move that leaves a choice open (a search, a Knock Out that needs a new Active) is kept in `pend` and played again
   on top of the last rest point with the next move. Each player gets only their own copy's view (view0, view1): their own hand, the
   other hand as blanks, both decks without their order, every Prize card face down, and never the seed.

   Who sees what: only the two players can open a match (anyone else gets the same 404 as a match that doesn't exist, the admin too).
   A challenge names the other player by the name they sign in with; nothing here reads or shows anyone's binder, prices or wallet.
   Card data comes with each deck from the player's browser (the Battle page reads it from TCGdex through /api/battle); it is cleaned
   and range-checked here, but not looked up again, so a player who edits their browser's data could bend their own cards. */
import './battle-env.js';
import { cleanName } from './names.js';
import '../public/battle.js';
import { CUP_SQL, matchOver } from './cup.js';

export const ON = globalThis.window.PPBBattle.online;
const TYPES = new Set(['Grass', 'Fire', 'Water', 'Lightning', 'Psychic', 'Fighting', 'Darkness', 'Metal', 'Fairy', 'Dragon', 'Colorless']);
const EN = new Set(['Grass', 'Fire', 'Water', 'Lightning', 'Psychic', 'Fighting', 'Darkness', 'Metal', 'Fairy']);
const SIZE = { full: 60, learn: 20 };
const MAX_OPEN = 10, MAX_LIVE = 30;   // per person: challenges waiting for an answer, and matches open at once
const KEY = /^[A-Za-z0-9.]{1,16}\|\d{1,4}$/, DID = /^[a-f0-9]{16}$/, UID = /^[a-z][a-z0-9_]{1,23}$/;

export const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
export const bad = (detail, status = 400, error = 'bad_request') => json({ error, detail }, status);
const str = (v, n) => String(v ?? '').slice(0, n);
const int = (v, lo, hi) => { const x = Math.round(+v); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : lo; };

let made = false;
export async function duelTables(env) {
  if (made) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS duels (id TEXT PRIMARY KEY, a TEXT NOT NULL, b TEXT NOT NULL, mode TEXT NOT NULL, status TEXT NOT NULL,
      created INTEGER NOT NULL, updated INTEGER NOT NULL, seq INTEGER NOT NULL DEFAULT 0, wait TEXT NOT NULL DEFAULT '', winner TEXT, why TEXT,
      spec TEXT NOT NULL, snap0 TEXT, snap1 TEXT, pend TEXT NOT NULL DEFAULT '[]', view0 TEXT, view1 TEXT)`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS duels_a ON duels (a, updated)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS duels_b ON duels (b, updated)'),
    ...CUP_SQL.map(q => env.DB.prepare(q)),
  ]);
  made = true;
}

// one match at a time per Worker isolate: the rules engine keeps the match being played in one shared variable
let lock = Promise.resolve();
const locked = fn => { const r = lock.then(fn, fn); lock = r.catch(() => {}); return r; };

/* ---------------- decks from the browser ---------------- */
// v44: a card is a Pokémon, a Trainer or a Special Energy (cat 'Energy'); only a Pokémon needs HP, a type and an attack
function cleanCard(c) {
  if (!c || typeof c !== 'object') return null;
  const ty = a => (Array.isArray(a) ? a : []).slice(0, 2).filter(x => x && TYPES.has(x.type)).map(x => ({ type: x.type, value: str(x.value, 8) }));
  const types = a => (Array.isArray(a) ? a : []).filter(t => TYPES.has(t));
  const out = {
    cat: c.cat === 'Trainer' ? 'Trainer' : c.cat === 'Energy' ? 'Energy' : 'Pokemon', name: str(c.name, 80).trim(), hp: int(c.hp, 0, 400), types: types(c.types).slice(0, 2),
    stage: str(c.stage, 20), from: str(c.from, 80), ...(c.base ? { base: str(c.base, 80) } : {}), suffix: str(c.suffix, 20), trainer: str(c.trainer, 20), energy: str(c.energy, 20), text: str(c.text, 600),
    attacks: (Array.isArray(c.attacks) ? c.attacks : []).slice(0, 4).filter(a => a && typeof a === 'object')
      .map(a => ({ name: str(a.name, 60), cost: types(a.cost).slice(0, 6), damage: str(a.damage, 8), effect: str(a.effect, 400) })),
    abilities: (Array.isArray(c.abilities) ? c.abilities : []).slice(0, 2).filter(a => a && typeof a === 'object').map(a => ({ name: str(a.name, 60), effect: str(a.effect, 400) })),
    weak: ty(c.weak), resist: ty(c.resist), retreat: int(c.retreat, 0, 5),
  };
  if (!out.name) return null;
  if (out.cat === 'Pokemon' && (out.hp < 10 || !out.attacks.length || !out.types.length)) return null;
  if (out.attacks.some(a => (parseInt(a.damage, 10) || 0) > 400)) return null;
  return out;
}
const basic = s => s.cat === 'Pokemon' && (s.stage === 'Basic' || (!s.from && !/stage|vmax|vstar|mega|break|level|restored/i.test(s.stage || '')));
export function cleanDeck(d, mode) {
  if (!d || typeof d !== 'object' || d.mode !== mode) return { err: `That needs your ${mode === 'full' ? 'Full rules' : 'Learner'} deck.` };
  const keys = Array.isArray(d.cards) ? d.cards.slice(0, 60) : [], energy = Array.isArray(d.energy) ? d.energy.slice(0, 60) : [], stats = {};
  for (const k of keys) {
    if (typeof k !== 'string' || !KEY.test(k)) return { err: 'The deck has a card the app doesn’t know.' };
    if (!stats[k]) { const s = cleanCard(d.stats && d.stats[k]); if (!s) return { err: 'The deck has a card without game data. Build a new deck and try again.' }; stats[k] = s; }
  }
  if (!energy.every(t => EN.has(t))) return { err: 'The deck’s Energy isn’t right. Build a new deck and try again.' };
  if (keys.length + energy.length !== SIZE[mode]) return { err: `A ${mode === 'full' ? 'Full rules' : 'Learner'} deck has ${SIZE[mode]} cards. Build a new deck and try again.` };
  if (!keys.some(k => basic(stats[k]))) return { err: 'The deck needs at least one Basic Pokémon.' };
  const names = {}; for (const k of keys) { const n = stats[k].name; names[n] = (names[n] || 0) + 1; if (names[n] > 4) return { err: `The deck has more than 4 copies of ${n}.` }; }
  if (mode === 'full') { const why = ON.deckRule(keys.map(k => stats[k])); if (why) return { err: `${why} Build a new deck and try again.` }; }   // v138
  return { deck: { type: str(d.type, 20), cards: keys, energy }, stats };
}

/* ---------------- the match, both copies ---------------- */
const seatOf = (row, me) => row.a === me.id ? 0 : row.b === me.id ? 1 : -1;
// play the moves on both copies; refuse unless both agree
async function play(spec, row, moves) {
  const out = [];
  for (const s of [0, 1]) {
    const g = row ? ON.unpack(row['snap' + s], spec.stats) : ON.begin(spec, s);
    const r = moves.length ? await ON.run(g, moves) : { err: '', at: 0 };
    out.push({ r, digest: ON.digest(g), quiet: ON.quiet(g), status: ON.status(g), snap: ON.quiet(g) ? ON.pack(g) : null, view: JSON.stringify(ON.view(g)) });
  }
  const [x, y] = out;
  if (!!x.r.err !== !!y.r.err || x.r.at !== y.r.at || (!x.r.err && x.digest !== y.digest)) return { desync: true, out };
  return { out };
}

// v146: a new match between two decks that are both known already (src/cup.js); null if the copies don't agree
export async function begin(spec) {
  const r = await locked(() => play(spec, null, [])); if (r.desync) return null;
  const [x, y] = r.out; return { wait: x.status.wait, snap0: x.snap, snap1: y.snap, view0: x.view, view1: y.view };
}
// v146: one player gives a match up without pressing the button (they left the tournament)
export const forfeit = (env, id, seat) => locked(async () => {
  for (let k = 0; k < 4; k++) {
    const row = await env.DB.prepare('SELECT * FROM duels WHERE id = ?').bind(id).first(); if (!row || row.status !== 'play') return;
    const x = { p: seat, t: 'resign' }, res = await play(JSON.parse(row.spec), row, [...JSON.parse(row.pend || '[]'), x]);
    if (res.desync || !res.out[0].status.over) { console.error('duel forfeit', id); await env.DB.prepare("UPDATE duels SET status = 'over', wait = '', winner = ?, why = 'resign', updated = ?, seq = seq + 1 WHERE id = ? AND status = 'play'").bind(seat ? row.a : row.b, Date.now(), id).run(); return; }
    if ((await store(env, row, res.out, x)).changes) return;
  }
});
// a move that was played on both copies goes into the database, unless another one got there first
async function store(env, row, [a, b], x) {
  const st = a.status, ids = [row.a, row.b], over = st.over ? { winner: ids[st.over.winner], why: st.over.why } : null, quiet = a.quiet && b.quiet;
  const r = await env.DB.prepare(`UPDATE duels SET seq = seq + 1, updated = ?, wait = ?, status = ?, winner = ?, why = ?, view0 = ?, view1 = ?, pend = ?,
      snap0 = COALESCE(?, snap0), snap1 = COALESCE(?, snap1) WHERE id = ? AND seq = ?`)
    .bind(Date.now(), st.wait.map(s => ids[s]).join(','), over ? 'over' : 'play', over ? over.winner : null, over ? over.why : null, a.view, b.view, quiet ? '[]' : JSON.stringify([...JSON.parse(row.pend || '[]'), x]),
      quiet ? a.snap : null, quiet ? b.snap : null, row.id, row.seq).run();
  return { changes: r.meta.changes, over };
}

/* ---------------- routes ---------------- */
export async function duelApi(req, env, url, me, parts) {
  await duelTables(env);
  const m = req.method, id = parts[2], act = parts[3];
  if (parts.length === 2 && m === 'GET') return list(env, me);
  if (parts.length === 2 && m === 'POST') return challenge(req, env, me);
  if (parts.length === 3 && id === 'waiting' && m === 'GET') return waiting(env, me);
  if (!id || !DID.test(id)) return json({ error: 'not_found' }, 404);
  const row = await env.DB.prepare('SELECT id, a, b, mode, status, seq, wait, winner, why, updated FROM duels WHERE id = ?').bind(id).first();
  const seat = row ? seatOf(row, me) : -1;
  if (seat < 0) return json({ error: 'not_found' }, 404);   // not a player in it: the same answer as no such match
  if (parts.length === 3 && m === 'GET') return show(env, row, seat, url.searchParams.get('seq'));
  if (parts.length === 4 && m === 'POST') {
    if (act === 'accept') return accept(req, env, me, row, seat);
    if (act === 'decline' || act === 'cancel') return close(env, row, seat, act);
    if (act === 'move') { const r = await locked(() => move(req, env, me, id, seat));
      // v146: a tournament moves on when one of its matches ends; if this fails, the next look at the tournament does it
      if (r.over) await matchOver(env, id).catch(e => console.error('cup', id, e && e.message)); return r.res || r; }
  }
  return json({ error: 'not_found' }, 404);
}

export async function names(env, ids) {
  const u = [...new Set(ids)].filter(Boolean); if (!u.length) return {};
  const { results } = await env.DB.prepare(`SELECT id, name FROM users WHERE id IN (${u.map(() => '?').join(',')})`).bind(...u).all();
  const out = {}; for (const r of results) out[r.id] = cleanName(r.name); return out;
}

// v103: how many matches wait for this person, challenges to answer included. Every open page asks this, so it reads no match and no name.
async function waiting(env, me) {
  // v146: and the tournament matches of theirs that nobody has opened yet
  const r = await env.DB.prepare(`SELECT (SELECT COUNT(*) FROM duels WHERE (a = ?1 OR b = ?1) AND ((status = 'play' AND instr(',' || wait || ',', ',' || ?1 || ',') > 0) OR (status = 'open' AND b = ?1)))
    + (SELECT COUNT(*) FROM cup_players p JOIN cups c ON c.id = p.cup AND c.status = 'play' JOIN cup_matches m ON m.cup = p.cup AND p.seat IN (m.a, m.b) WHERE p.user = ?1 AND p.gone = 0 AND m.duel IS NULL AND m.winner IS NULL) AS n`).bind(me.id).first();
  return json({ n: (r && r.n) || 0 });
}
async function list(env, me) {
  const { results } = await env.DB.prepare('SELECT id, a, b, mode, status, wait, winner, why, updated, (SELECT 1 FROM cup_matches m WHERE m.duel = duels.id) AS cup FROM duels WHERE a = ? OR b = ? ORDER BY updated DESC LIMIT 40').bind(me.id, me.id).all();
  const nm = await names(env, results.map(r => r.a === me.id ? r.b : r.a));
  const items = results.map(r => { const opp = r.a === me.id ? r.b : r.a;
    return { id: r.id, oppName: nm[opp] || opp, mine: r.a === me.id, mode: r.mode, ...(r.cup ? { cup: true } : {}), status: r.status, updated: r.updated,
      yourMove: r.status === 'play' && r.wait.split(',').includes(me.id), won: r.status === 'over' ? r.winner === me.id : null, why: r.why || '' }; });
  // a challenge waiting for this person's answer counts as their move too
  return json({ items, yourMoves: items.filter(x => x.yourMove || (x.status === 'open' && !x.mine)).length });
}

export async function readBody(req) {
  const text = await req.text(); if (text.length > 400_000) return null;
  try { const b = JSON.parse(text); return b && typeof b === 'object' && !Array.isArray(b) ? b : null; } catch { return null; }
}

async function challenge(req, env, me) {
  const body = await readBody(req); if (!body) return bad('That didn’t arrive in one piece. Try again.');
  const to = str(body.to, 40).trim().toLowerCase();
  if (!to) return bad('Type the name they sign in with.');
  const u = await env.DB.prepare("SELECT id, name, role FROM users WHERE (id = ? OR lower(name) = ?) AND role != 'off' LIMIT 1").bind(to, to).first();
  if (u) u.name = cleanName(u.name);   // v54: it goes into the match and onto the other player's page
  if (!u) return bad('Nobody here signs in with that name. Check the spelling, or send them an invite code first.', 404, 'not_found');
  if (u.id === me.id) return bad('That’s you. Pick someone else to play.');
  const mode = body.deck && body.deck.mode === 'full' ? 'full' : 'learn', d = cleanDeck(body.deck, mode);
  if (d.err) return bad(d.err);
  const c = await env.DB.prepare("SELECT SUM(status = 'open' AND a = ?) AS open, SUM(status IN ('open', 'play')) AS live FROM duels WHERE a = ? OR b = ?").bind(me.id, me.id, me.id).first();
  if ((c && c.open) >= MAX_OPEN) return bad(`You have ${MAX_OPEN} challenges waiting for an answer already. Cancel one first.`, 429, 'too_many');
  if ((c && c.live) >= MAX_LIVE) return bad(`You have ${MAX_LIVE} matches going already. Finish or resign one first.`, 429, 'too_many');
  const id = [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');
  const seed = crypto.getRandomValues(new Int32Array(1))[0];
  const spec = { seed, mode, decks: [d.deck, null], stats: d.stats, names: [me.name, u.name] }, now = Date.now();
  await env.DB.prepare('INSERT INTO duels (id, a, b, mode, status, created, updated, seq, wait, spec) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)')
    .bind(id, me.id, u.id, mode, 'open', now, now, u.id, JSON.stringify(spec)).run();
  return json({ id, oppName: u.name, mode });
}

async function accept(req, env, me, row, seat) {
  if (seat !== 1) return json({ error: 'not_found' }, 404);
  if (row.status !== 'open') return bad('That challenge isn’t waiting for an answer any more.', 409, 'conflict');
  const body = await readBody(req); if (!body) return bad('That didn’t arrive in one piece. Try again.');
  const d = cleanDeck(body.deck, row.mode); if (d.err) return bad(d.err);
  const full = await env.DB.prepare('SELECT spec FROM duels WHERE id = ?').bind(row.id).first(), spec = JSON.parse(full.spec);
  spec.decks[1] = d.deck; spec.names[1] = me.name; spec.coin = true; /* v138: the winner of the flip chooses who goes first */ Object.assign(spec.stats, d.stats);
  const res = await locked(() => play(spec, null, []));
  if (res.desync) { console.error('duel begin desync', row.id); return bad('The match couldn’t start. Try again.', 500, 'server'); }
  const [x, y] = res.out, wait = x.status.wait.map(s => s === 0 ? row.a : row.b).join(','), now = Date.now();
  const r = await env.DB.prepare("UPDATE duels SET status = 'play', spec = ?, snap0 = ?, snap1 = ?, pend = '[]', view0 = ?, view1 = ?, wait = ?, seq = seq + 1, updated = ? WHERE id = ? AND status = 'open'")
    .bind(JSON.stringify(spec), x.snap, y.snap, x.view, y.view, wait, now, row.id).run();
  if (!r.meta.changes) return bad('That challenge isn’t waiting for an answer any more.', 409, 'conflict');
  return json({ ok: true, id: row.id });
}

async function close(env, row, seat, act) {
  if ((act === 'decline' && seat !== 1) || (act === 'cancel' && seat !== 0)) return json({ error: 'not_found' }, 404);
  if (row.status !== 'open') return bad('That challenge isn’t waiting for an answer any more.', 409, 'conflict');
  await env.DB.prepare("UPDATE duels SET status = ?, wait = '', updated = ?, seq = seq + 1 WHERE id = ? AND status = 'open'").bind(act === 'decline' ? 'declined' : 'cancelled', Date.now(), row.id).run();
  return json({ ok: true });
}

async function show(env, row, seat, seq) {
  const nm = await names(env, [seat === 0 ? row.b : row.a]), oppName = nm[seat === 0 ? row.b : row.a] || '';
  const head = { id: row.id, status: row.status, seq: row.seq, mode: row.mode, seat, oppName, yourMove: row.wait.split(',').includes(seat === 0 ? row.a : row.b) };
  if (seq != null && +seq === row.seq) return json({ ...head, same: true });
  if (row.status !== 'play' && row.status !== 'over') return json(head);
  const v = await env.DB.prepare(`SELECT view${seat} AS v FROM duels WHERE id = ?`).bind(row.id).first();
  return json({ ...head, view: v && v.v ? JSON.parse(v.v) : null });
}

// a move: {seq, t, i, uid, bi, sel}; seq must be the match's current one, so a move made on an old screen is refused
function cleanMove(b, seat) {
  const t = str(b.t, 12), x = { p: seat, t };
  if (!['first', 'setup', 'ready', 'bench', 'attach', 'evolve', 'trainer', 'retreat', 'ability', 'attack', 'stadium', 'end', 'resign', 'target', 'pick'].includes(t)) return null;
  if (b.i != null) x.i = int(b.i, 0, 1999); /* v146: 1000 and up is an attack from the Bench; it and a Stadium's own action were refused online */ if (b.uid != null) x.uid = int(b.uid, 0, 100000); if (b.bi != null) x.bi = int(b.bi, 0, 9);
  if (t === 'pick') x.sel = (Array.isArray(b.sel) ? b.sel : []).slice(0, 60).map(n => int(n, -1, 99));
  return x;
}
async function move(req, env, me, id, seat) {
  const body = await readBody(req); if (!body) return bad('That didn’t arrive in one piece. Try again.');
  const row = await env.DB.prepare('SELECT * FROM duels WHERE id = ?').bind(id).first();
  if (!row || seatOf(row, me) !== seat) return json({ error: 'not_found' }, 404);
  const current = async () => json({ error: 'conflict', detail: 'The match has moved on.', id, status: row.status, seq: row.seq, view: row['view' + seat] ? JSON.parse(row['view' + seat]) : null }, 409);
  if (row.status !== 'play') return row.status === 'over' ? bad('This match is over.', 409, 'conflict') : bad('This match hasn’t started.', 409, 'conflict');
  if (+body.seq !== row.seq) return current();
  const x = cleanMove(body, seat); if (!x) return bad('That move isn’t one the app knows.');
  const spec = JSON.parse(row.spec), pend = JSON.parse(row.pend || '[]');
  const res = await play(spec, row, [...pend, x]);
  const [a, b] = res.out, mine = res.out[seat];
  if (res.desync || (a.r.err && a.r.at < pend.length)) {
    console.error('duel desync', id, JSON.stringify({ a: [a.r, a.digest.slice(0, 200)], b: [b.r, b.digest.slice(0, 200)] }).slice(0, 1500));
    return bad('That move hit a problem in the app, so it wasn’t played. Try a different move.', 500, 'server');
  }
  if (mine.r.err) { if (mine.r.crash) console.error('duel crash', id, mine.r.crash); return bad(mine.r.err, 400, 'refused'); }
  const r = await store(env, row, res.out, x), over = r.over;
  if (!r.changes) { const now2 = await env.DB.prepare('SELECT status, seq, view' + seat + ' AS v FROM duels WHERE id = ?').bind(id).first();
    return json({ error: 'conflict', detail: 'The match has moved on.', id, status: now2.status, seq: now2.seq, view: now2.v ? JSON.parse(now2.v) : null }, 409); }
  const done = json({ id, status: over ? 'over' : 'play', seq: row.seq + 1, view: JSON.parse(mine.view) });
  return over ? { over: true, res: done } : done;
}
