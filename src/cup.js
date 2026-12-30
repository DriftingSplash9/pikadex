/* A player makes one and gets a code; the others type it in on their own device, signed in to
   their own account. When it is full, or when the maker presses Start, everyone is dealt one of the real tournament decks (the Tournament
   mode's own rule: at random, without a look at anyone else's) and keeps it for the whole tournament. The matches are ordinary online
   matches (src/duel.js), so all its rules on who may see what hold here too.

   TO CHANGE THE RULES, change CUP: new tournaments use the new numbers, those already made keep their own.
     players    how many can join
     cuts       how many go on after each round. A round is everyone against everyone; with 5 players the first cut is to 4, with 3 to 2
     win, loss  the points for a match. Points start again at 0 in every round
   Level on points: the most Prize cards taken in that round, then the fewest given up in it, then who came higher in the round before,
   then who signed up first.

   Tables: cups (one row each), cup_players (seat, user; '' once the account is deleted), cup_matches (seats, never names; duel is empty
   until one of the two opens the match, because 28 matches at once is more than a Worker may do in one go).
   Results are read from the finished matches (settle), so a Worker that stops halfway loses nothing: the next look finishes the job. */
import { duelTables, ON, cleanDeck, begin, forfeit, names, readBody, json, bad } from './duel.js';

export const CUP = { players: 8, cuts: [4, 3, 2], win: 3, loss: 1 };
const MIN = 2, STALE = 3 * 864e5;   // a player who has kept a match waiting this long can be taken out by the others
const MAX_MINE = 3, MAX_IN = 5;     // per person: tournaments of theirs not started yet, and tournaments they are in that aren't over
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', CID = /^[a-f0-9]{16}$/;   // no 0/O, 1/I/L
const norm = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const hex = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');

/* ---------------- the format: plain sums, no database (tools/test/cup-check.mjs) ---------------- */
// players: [{seat, gone}], matches: [{round, a, b, winner, pa, pb}] (seats; winner null until it is played), rules: CUP
export function table(seats, matches, rules, before = []) {
  const at = s => { const i = before.indexOf(s); return i < 0 ? s : i; };
  return seats.map(seat => { const l = matches.filter(m => m.winner != null && (m.a === seat || m.b === seat)), wins = l.filter(m => m.winner === seat).length, sum = own => l.reduce((n, m) => n + (((m.a === seat) === own ? m.pa : m.pb) || 0), 0);
    return { seat, wins, losses: l.length - wins, points: wins * rules.win + (l.length - wins) * rules.loss, prizes: sum(true), given: sum(false) }; })
    .sort((x, y) => y.points - x.points || y.prizes - x.prizes || x.given - y.given || at(x.seat) - at(y.seat));
}
const everyPair = l => l.flatMap((a, i) => l.slice(i + 1).map(b => [a, b]));
// the whole tournament so far: {rounds: [{round, table, keep, final, done, through}], over: [the winner's seat] or null, open: {round, pairs} or null}
export function plan(players, matches, rules) {
  const gone = new Set(players.filter(p => p.gone).map(p => p.seat)), rounds = []; let seats = players.map(p => p.seat), before = [];
  for (let round = 1; ; round++) {
    const left = seats.filter(s => !gone.has(s)), ms = matches.filter(m => m.round === round);
    if (!ms.length) return left.length < 2 ? { rounds, over: left, open: null } : { rounds, over: null, open: { round, pairs: everyPair(left) } };
    const inIt = seats.filter(s => ms.some(m => m.a === s || m.b === s)), t = table(inIt, ms, rules, before), final = inIt.length === 2, keep = final ? 1 : rules.cuts.find(n => n < inIt.length) || 2;
    const done = ms.every(m => m.winner != null), through = done ? t.filter(p => !gone.has(p.seat)).slice(0, keep).map(p => p.seat) : [];
    rounds.push({ round, table: t, keep, final, done, through });
    if (!done) return { rounds, over: null, open: null };
    if (final) { const w = ms[0].winner; return { rounds, over: [w], open: null }; }
    before = t.map(p => p.seat); seats = through;
  }
}

/* ---------------- decks ---------------- */
let cards = null;   // the card details of the tournament decks (tools/build-cupdecks.mjs), kept while this Worker lives
async function cupCards(env, origin) {
  if (!cards) { const r = await env.ASSETS.fetch(new Request(origin + '/cupdecks.json')); if (!r.ok) throw new Error('cupdecks ' + r.status); cards = (await r.json()).cards; }
  return cards;
}
export function cupDeck(name, all) {
  const D = ON.TOUR.find(d => d.name === name); if (!D) throw new Error('no deck ' + name);
  const keys = ON.tourKeys(D), stats = {}; for (const k of keys) stats[k] = all[k];
  const d = cleanDeck({ mode: 'full', type: D.type, cards: keys, energy: Object.entries(D.en).flatMap(([t, n]) => Array(n).fill(t)), stats }, 'full');
  if (d.err) throw new Error(name + ': ' + d.err); return d;
}
// v155: not the decks that are hard to win with (own: 1 in TOUR); every name dealt before v155 is still in TOUR
const deal = () => ON.tourDeal[crypto.getRandomValues(new Uint32Array(1))[0] % ON.tourDeal.length].name;

/* ---------------- moving a tournament on ---------------- */
const load = async (env, id) => {
  const c = await env.DB.prepare('SELECT * FROM cups WHERE id = ?').bind(id).first(); if (!c) return null; c.rules = JSON.parse(c.rules);
  c.players = (await env.DB.prepare('SELECT seat, user, deck, gone FROM cup_players WHERE cup = ? ORDER BY seat').bind(id).all()).results;
  // la, lb: Prize cards each side had left, counted by the database so the Worker needn't read a whole match for it
  c.matches = (await env.DB.prepare(`SELECT m.duel, m.round, m.a, m.b, m.winner, m.pa, m.pb, d.status, d.wait, d.updated, d.a AS da, d.winner AS dwin, d.why,
      CASE WHEN m.winner IS NULL AND d.status = 'over' THEN json_array_length(d.view0, '$.g.me.prizes') END AS la, CASE WHEN m.winner IS NULL AND d.status = 'over' THEN json_array_length(d.view0, '$.g.ai.prizes') END AS lb
    FROM cup_matches m LEFT JOIN duels d ON d.id = m.duel WHERE m.cup = ? ORDER BY m.round, m.a, m.b`).bind(id).all()).results;
  return c;
};
// the pairs of a round, written down while the tournament is being played; one statement, and a pair lands only once a round
const pairRows = (env, cup, o) => env.DB.prepare(`INSERT INTO cup_matches (cup, round, a, b) SELECT ?1, ?2, json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?3)
  WHERE EXISTS (SELECT 1 FROM cups WHERE id = ?1 AND status = 'play')`).bind(cup, o.round, JSON.stringify(o.pairs));
async function start(env, id) {
  const c = await load(env, id); if (!c || c.status !== 'open') return 'It has already started.';
  if (c.players.length < MIN) return `It needs at least ${MIN} players.`;
  // one transaction: a second Start at the same moment breaks on the pairs that are there already, and leaves nothing behind
  const r = await env.DB.batch([env.DB.prepare("UPDATE cups SET status = 'play', updated = ? WHERE id = ? AND status = 'open' AND (SELECT COUNT(*) FROM cup_players WHERE cup = ?) = ?").bind(Date.now(), id, id, c.players.length),
    env.DB.prepare("UPDATE cup_players SET deck = (SELECT value FROM json_each(?2) WHERE key = 's' || seat) WHERE cup = ?1 AND deck = '' AND EXISTS (SELECT 1 FROM cups WHERE id = ?1 AND status = 'play')").bind(id, JSON.stringify(Object.fromEntries(c.players.map(p => ['s' + p.seat, deal()])))),
    pairRows(env, id, plan(c.players, [], c.rules).open)]).catch(e => { if (/UNIQUE/i.test(e.message)) return null; throw e; });
  return r && !r[0].meta.changes ? 'Someone joined or left just now. Try again.' : '';
}
// one of the two opens their match: it is dealt now. Both pressing at once get the same one
async function deals(env, origin, c, m) {
  const all = await cupCards(env, origin), [p, q] = [m.a, m.b].map(s => c.players.find(x => x.seat === s)), nm = await names(env, [p.user, q.user]), [x, y] = [p, q].map(z => cupDeck(z.deck, all)), id = hex(), now = Date.now();
  const spec = { seed: crypto.getRandomValues(new Int32Array(1))[0], mode: 'full', decks: [x.deck, y.deck], stats: { ...x.stats, ...y.stats }, names: [nm[p.user] || p.user, nm[q.user] || q.user], coin: true, tours: [p.deck, q.deck],
    ...(plan(c.players, c.matches, c.rules).rounds.at(-1).final ? { final: true } : {}) };
  const g = await begin(spec); if (!g) throw new Error('a tournament match couldn’t start');
  await env.DB.batch([env.DB.prepare('UPDATE cup_matches SET duel = ? WHERE cup = ? AND round = ? AND a = ? AND b = ? AND duel IS NULL AND winner IS NULL').bind(id, c.id, m.round, m.a, m.b),
    env.DB.prepare(`INSERT INTO duels (id, a, b, mode, status, created, updated, seq, wait, spec, snap0, snap1, pend, view0, view1)
      SELECT ?, ?, ?, 'full', 'play', ?, ?, 1, ?, ?, ?, ?, '[]', ?, ? WHERE EXISTS (SELECT 1 FROM cup_matches WHERE duel = ?)`)
      .bind(id, p.user, q.user, now, now, g.wait.map(s => s ? q.user : p.user).join(','), JSON.stringify(spec), g.snap0, g.snap1, g.view0, g.view1, id)]);
  const r = await env.DB.prepare('SELECT duel FROM cup_matches WHERE cup = ? AND round = ? AND a = ? AND b = ?').bind(c.id, m.round, m.a, m.b).first(); return r && r.duel;
}
// read the results of finished matches, give up those of players who left, then open the next round or end the tournament.
// Safe to run at any time, by anyone, twice.
export async function settle(env, id) {
  let c = await load(env, id); if (!c || c.status !== 'play') return c;
  const L = [], win = (m, seat, pa, pb) => { m.winner = seat; m.pa = pa; m.pb = pb; L.push(env.DB.prepare('UPDATE cup_matches SET winner = ?, pa = ?, pb = ? WHERE cup = ? AND round = ? AND a = ? AND b = ? AND winner IS NULL').bind(seat, pa, pb, id, m.round, m.a, m.b)); };
  const gone = s => c.players.find(p => p.seat === s).gone; let k = 0;
  for (const m of c.matches) if (m.winner == null && m.duel && m.status === 'play' && (gone(m.a) || gone(m.b)) && k++ < 2) await forfeit(env, m.duel, gone(m.a) ? 0 : 1);   // two a look: each one is played in the engine
  if (k) c = await load(env, id);
  for (const m of c.matches) if (m.winner == null) {
    if (m.status === 'over') { const won = m.dwin === m.da ? 0 : 1, t = [m.la, m.lb].map(n => n == null ? 0 : Math.min(6, Math.max(0, 6 - n))); if (m.why === 'resign') t[won] = 6;   // giving up can't cost the other player their Prize cards
      win(m, won ? m.b : m.a, ...t); }
    else if (!m.duel && (gone(m.a) || gone(m.b))) { const b = gone(m.a); win(m, b ? m.b : m.a, b ? 0 : 6, b ? 6 : 0); }
  }
  const n = plan(c.players, c.matches, c.rules);
  if (n.over) L.push(env.DB.prepare("UPDATE cups SET status = 'over', updated = ? WHERE id = ? AND status = 'play'").bind(Date.now(), id));
  else if (n.open) L.push(pairRows(env, id, n.open), env.DB.prepare('UPDATE cups SET updated = ? WHERE id = ?').bind(Date.now(), id));
  if (!L.length) return c;
  await env.DB.batch(L).catch(e => { if (!/UNIQUE/i.test(e.message)) throw e; });   // someone else's look did it first
  return load(env, id);
}
// src/duel.js calls this when a match ends
export async function matchOver(env, duel) {
  const m = await env.DB.prepare('SELECT cup FROM cup_matches WHERE duel = ?').bind(duel).first(); if (m) await settle(env, m.cup);
}
// a player goes: the matches they still have are given up
async function goes(env, c, seat) {
  await env.DB.prepare('UPDATE cup_players SET gone = 1 WHERE cup = ? AND seat = ?').bind(c.id, seat).run(); await settle(env, c.id);
}

/* ---------------- what a player is sent ---------------- */
const seatOf = (c, me) => { const p = c.players.find(p => p.user === me.id); return p ? p.seat : -1; };
// the code goes only to players, and only while it can be used. A deck is named only to its own player until the tournament is over.
const stuck = (c, seat, now) => c.matches.some(m => { if (m.winner != null || m.status !== 'play' || (m.a !== seat && m.b !== seat)) return false;
  const p = c.players.find(x => x.seat === seat); return m.wait === p.user && now - m.updated > STALE; });
function show(c, me, nm) {
  const seat = seatOf(c, me), now = Date.now(), over = c.status === 'over', p = c.status === 'open' ? { rounds: [], over: null } : plan(c.players, c.matches, c.rules), user = s => c.players.find(x => x.seat === s).user;
  return { id: c.id, status: c.status, rules: c.rules, min: MIN, mine: c.owner === me.id, seat, updated: c.updated, ...(c.status === 'open' ? { code: c.code.slice(0, 3) + '-' + c.code.slice(3) } : {}),
    myDeck: c.players.find(x => x.seat === seat).deck, winner: over && p.over && p.over.length ? p.over[0] : null, rounds: p.rounds,
    players: c.players.map(x => ({ seat: x.seat, name: nm[x.user] || 'A former member', me: x.seat === seat, gone: !!x.gone, ...(over ? { deck: x.deck } : {}), ...(c.status === 'play' && !x.gone && x.seat !== seat && stuck(c, x.seat, now) ? { stuck: true } : {}) })),
    matches: c.matches.map(m => ({ round: m.round, a: m.a, b: m.b, winner: m.winner, ...(m.winner != null ? { pa: m.pa, pb: m.pb } : m.duel ? { wait: [m.a, m.b].filter(s => String(m.wait || '').split(',').includes(user(s))) } : { fresh: true }),
      ...((m.a === seat || m.b === seat) && m.status ? { duel: m.duel } : {}) })) };
}
async function list(env, me) {
  const { results } = await env.DB.prepare("SELECT c.id FROM cups c JOIN cup_players p ON p.cup = c.id WHERE p.user = ? AND c.status != 'cancelled' ORDER BY c.status = 'over', c.updated DESC LIMIT 6").bind(me.id).all();
  const cups = []; for (const r of results) { const c = await settle(env, r.id).catch(e => { console.error('cup settle', r.id, e && e.message); return load(env, r.id); }); if (c && seatOf(c, me) >= 0) cups.push(c); }
  const nm = await names(env, cups.flatMap(c => c.players.map(p => p.user)));
  return json({ items: cups.map(c => show(c, me, nm)), rules: CUP });
}
// one of the two opens a match of this round that hasn't been dealt yet
async function playIt(req, env, origin, c, seat) {
  const body = await readBody(req), other = body && Number.isInteger(body.seat) ? body.seat : -1, m = c.matches.find(m => m.winner == null && ((m.a === seat && m.b === other) || (m.b === seat && m.a === other)));
  if (c.status !== 'play' || !m) return bad('That match isn’t waiting any more.', 409, 'conflict');
  const duel = m.duel || await deals(env, origin, c, m); return duel ? json({ duel }) : bad('That match isn’t waiting any more.', 409, 'conflict');
}

/* ---------------- routes: /api/cups ---------------- */
export async function cupApi(req, env, url, me, parts) {
  await duelTables(env);
  const m = req.method, id = parts[2], act = parts[3], at = url.origin;
  if (parts.length === 2 && m === 'GET') return list(env, me);
  if (parts.length === 2 && m === 'POST') return make(env, me);
  if (m !== 'POST') return json({ error: 'not_found' }, 404);
  if (parts.length === 3 && id === 'join') return join(req, env, me);
  if (parts.length !== 4 || !CID.test(id)) return json({ error: 'not_found' }, 404);
  const c = await load(env, id), seat = c ? seatOf(c, me) : -1;
  if (seat < 0 || c.status === 'cancelled') return json({ error: 'not_found' }, 404);   // not in it: the same answer as no such tournament
  if (act === 'start') { if (c.owner !== me.id) return json({ error: 'not_found' }, 404); const why = await start(env, id); return why ? bad(why, 409, 'conflict') : json({ ok: true }); }
  if (act === 'play') return playIt(req, env, at, c, seat);
  if (act === 'leave') return leave(env, me, c, seat);
  if (act === 'out') return out(req, env, c, seat);
  return json({ error: 'not_found' }, 404);
}
const busy = async (env, me) => { const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM cup_players p JOIN cups c ON c.id = p.cup WHERE p.user = ? AND p.gone = 0 AND c.status IN ('open', 'play')").bind(me.id).first();
  return r.n >= MAX_IN ? `You’re in ${MAX_IN} tournaments already. Finish or leave one first.` : ''; };
async function make(env, me) {
  const why = await busy(env, me); if (why) return bad(why, 429, 'too_many');
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM cups WHERE owner = ? AND status = 'open'").bind(me.id).first();
  if (n.n >= MAX_MINE) return bad(`You have ${MAX_MINE} tournaments waiting for players already. Start or cancel one first.`, 429, 'too_many');
  const id = hex(), code = [...crypto.getRandomValues(new Uint8Array(6))].map(x => ABC[x % ABC.length]).join(''), now = Date.now();
  await env.DB.batch([env.DB.prepare("INSERT INTO cups (id, code, owner, status, rules, created, updated) VALUES (?, ?, ?, 'open', ?, ?, ?)").bind(id, code, me.id, JSON.stringify(CUP), now, now),
    env.DB.prepare('INSERT INTO cup_players (cup, seat, user) VALUES (?, 0, ?)').bind(id, me.id)]);
  return json({ id });
}
async function join(req, env, me) {
  const body = await readBody(req), code = norm(body && body.code); if (!code) return bad('Type the code you were given.');
  const c = code.length === 6 ? await env.DB.prepare("SELECT id, status, json_extract(rules, '$.players') AS max FROM cups WHERE code = ?").bind(code).first() : null;
  if (!c || c.status === 'cancelled') return bad('No tournament has that code. Check it with the person who sent it.', 404, 'not_found');
  if (await env.DB.prepare('SELECT 1 AS x FROM cup_players WHERE cup = ? AND user = ?').bind(c.id, me.id).first()) return json({ id: c.id, already: true });
  if (c.status !== 'open') return bad('That tournament has already started.', 409, 'conflict');
  const why = await busy(env, me); if (why) return bad(why, 429, 'too_many');
  // counted and added in one statement, so the last place can't be given twice
  const r = await env.DB.prepare(`INSERT INTO cup_players (cup, seat, user) SELECT ?1, (SELECT COALESCE(MAX(seat), -1) + 1 FROM cup_players WHERE cup = ?1), ?2
    WHERE (SELECT COUNT(*) FROM cup_players WHERE cup = ?1) < ?3 AND EXISTS (SELECT 1 FROM cups WHERE id = ?1 AND status = 'open')`).bind(c.id, me.id, c.max).run();
  if (!r.meta.changes) return bad('That tournament is full.', 409, 'conflict');
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM cup_players WHERE cup = ?').bind(c.id).first();
  if (n.n >= c.max) await start(env, c.id).catch(e => console.error('cup start', c.id, e && e.message));   // full: it starts by itself; if that fails, the maker still has the Start button
  return json({ id: c.id });
}
async function leave(env, me, c, seat) {
  if (c.status === 'over') return bad('This tournament is over.', 409, 'conflict');
  if (c.status === 'open') {
    if (c.owner === me.id) await env.DB.prepare("UPDATE cups SET status = 'cancelled', updated = ? WHERE id = ? AND status = 'open'").bind(Date.now(), c.id).run();
    else await env.DB.prepare("DELETE FROM cup_players WHERE cup = ? AND seat = ? AND EXISTS (SELECT 1 FROM cups WHERE id = ? AND status = 'open')").bind(c.id, seat, c.id).run();
    return json({ ok: true });
  }
  await goes(env, c, seat); return json({ ok: true });
}
async function out(req, env, c, seat) {
  const body = await readBody(req), who = body && Number.isInteger(body.seat) ? body.seat : -1, p = c.players.find(x => x.seat === who);
  if (c.status !== 'play' || !p || p.gone || who === seat) return bad('That can’t be done now.', 409, 'conflict');
  if (!stuck(c, who, Date.now())) return bad('A player can be taken out once they have kept a match waiting for 3 days.', 409, 'conflict');
  await goes(env, c, who); return json({ ok: true });
}
export const CUP_SQL = [
  `CREATE TABLE IF NOT EXISTS cups (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, owner TEXT NOT NULL, status TEXT NOT NULL, rules TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS cup_players (cup TEXT NOT NULL, seat INTEGER NOT NULL, user TEXT NOT NULL, deck TEXT NOT NULL DEFAULT '', gone INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (cup, seat))`,
  `CREATE TABLE IF NOT EXISTS cup_matches (duel TEXT UNIQUE, cup TEXT NOT NULL, round INTEGER NOT NULL, a INTEGER NOT NULL, b INTEGER NOT NULL, winner INTEGER, pa INTEGER, pb INTEGER, PRIMARY KEY (cup, round, a, b))`,
  "CREATE UNIQUE INDEX IF NOT EXISTS cup_once ON cup_players (cup, user) WHERE user != ''", 'CREATE INDEX IF NOT EXISTS cup_user ON cup_players (user)'];
