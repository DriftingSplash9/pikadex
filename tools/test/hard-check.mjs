// v109: the Rival at Hard looks ahead. Checks that the look-ahead never changes the real match, never peeks (the same choice whatever
// your hidden cards are), only runs at Hard, that whole matches end without an error, and that Hard beats the play it had before.
//   node tools/test/hard-check.mjs [pairs of matches=12] [seed=1]
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), N = +process.argv[2] || 12, SEED = +process.argv[3] || 1;
let r0 = SEED * 7919 + 3; const rnd = () => { r0 = (r0 + 0x6D2B79F5) | 0; let t = Math.imul(r0 ^ r0 >>> 15, 1 | r0); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
Math.random = rnd; const pick = a => a[Math.floor(rnd() * a.length)];
await import(new URL('../../src/battle-env.js', import.meta.url));
await import(new URL('../../public/battle.js', import.meta.url));
const ON = globalThis.window.PPBBattle.online, T = globalThis.window.PPBBattle._test, F = {}, fail = (k, m) => { (F[k] ??= []).push(m); };
const all = {}; for (const f of fs.readdirSync(path.join(ROOT, 'public/bd')).sort()) { const code = f.slice(0, -5), cards = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/bd', f), 'utf8')).cards, o = all[code] = {}; globalThis.window.PPB.SETS[code] = { name: code, cards: [], printed: 999 };
  for (const n in cards) { const c = cards[n]; if ((c.cat === 'Pokemon' && c.hp > 0 && c.attacks?.length) || c.cat === 'Trainer' || (c.cat === 'Energy' && c.text)) o[code + '|' + n] = c; } }
const codes = Object.keys(all).filter(c => Object.keys(all[c]).length > 60);

const { simGame } = globalThis.window.PPBBattle, { bt, LOOK } = T; Object.assign(LOOK, { still: true, most: 5, ms: 1e9 }); // a fixed number of tries, so a run always gives the same answer
const full = level => T.buildFull(T.poolMons(), T.poolTrainers(), 'auto', undefined, level);
const pool = () => { bt.g = null; const st = {}; for (let i = 0; i < 4; i++) Object.assign(st, all[pick(codes)]); bt.stats = st; bt.past.me = {m: [], t: []}; bt.past.ai = {m: [], t: []}; };
let wins = 0, games = 0; const part = process.argv[4] === 'part', deckNo = process.argv[4] === 'tour' ? +process.argv[5] : -1;
const done = () => { console.log(JSON.stringify({ wins, games, F })); process.exit(0); };
// v112: a real tournament deck: 60 cards, every word of them read, and a match with it runs to its end, whoever starts
if (deckNo >= 0) { bt.stats = Object.assign({}, ...Object.values(all)); bt.sets = codes.slice(-4); bt.mode = 'full'; bt.g = null;
  // v155: looking ahead takes seconds a match, so only the first 13 play that way; the others play plainly
  for (let i = deckNo; i < T.TOUR.length; i += 4) { const D = T.TOUR[i], m = T.buildFull(T.poolMons(), T.poolTrainers(), 'auto', undefined, 'normal'), d = await T.tourDeck(D); if (!d) { fail('a tournament deck can\'t be played', D.name); continue; } if (d.list.length + d.energy.length !== 60) fail('a tournament deck is not 60 cards', D.name);
    for (const x of new Set(d.list)) if ((x.s.abilities || []).some(a => !T.abFx(a).ok) || (x.s.attacks || []).some(a => !T.attFx(a).ok)) fail('a tournament deck has a card that isn\'t read', `${D.name}: ${x.s.name}`);
    for (const f of [true, false]) { const r = await simGame({ ...d, smart: i < 13 }, m, 77, f); games++; if (r.crash) fail('a tournament deck breaks a match', `${D.name}: ${r.crash}`); } }
  done(); }
// v119: the pairs of matches and the tournament decks run in eight processes side by side; each prints what it found and this one adds it up
let tours = 0; const child = (...a) => new Promise(res => execFile(process.execPath, [fileURLToPath(import.meta.url), ...a.map(String)], { maxBuffer: 1e8 }, (e, out) => { try { res(JSON.parse(out.trim().split('\n').pop())); } catch { res({ wins: 0, games: 0, F: { 'a part of the check broke': [String(e || out)] } }); } }));
if (!part) { const jobs = Math.min(4, N), l = await Promise.all([...Array.from({ length: jobs }, (_, i) => child(Math.floor((N + i) / jobs), SEED * 100 + i, 'part')), ...[0, 1, 2, 3].map(i => child(1, SEED, 'tour', i))]);
  l.forEach((o, i) => { if (i < jobs) { wins += o.wins; games += o.games; } else tours += o.games; for (const k in o.F) for (const m of o.F[k]) fail(k, m); }); if (tours !== 2 * T.TOUR.length) fail('tournament matches are missing', `${tours} of ${2 * T.TOUR.length}`); }
else for (let n = 0; n < N; n++) { pool(); const a = full('hard'), b = full('normal'); if (!a || !b) { n--; continue; }
  const sd = Math.floor(rnd() * 1e9); for (const [x, y, me] of [[{ ...a, smart: true }, b, 'a'], [a, { ...b, smart: true }, 'b']]) { const r = await simGame(x, y, sd, n % 2 === 0); if (r.crash) fail('a match broke', `seed ${SEED} match ${n}: ${r.crash}`); else { games++; wins += r.won === me; } } }
if (part) done();
if (games < 2 * N) fail('matches are missing', `${games} of ${2 * N}`);
if (wins <= games / 2) fail('looking ahead does not win more', `${wins} of ${games}`);

// one real turn at each level (sim only so that nothing waits): is the look-ahead used, and does the match object stay as it was?
const text = g => JSON.stringify(g, (k, v) => k === 's' || k === 'fx' || k === 'known' ? undefined : v);
bt.mode = 'full';
for (let n = 0; n < 6; n++) { pool(); const a = full('hard'), b = full('hard'); if (!a || !b) continue;
  const A = T.makeSide(a, T.FULL), B = T.makeSide(b, T.FULL), g = bt.g = { R: T.FULL, sim: true, rs: 5 + n, me: B, ai: A, rev: null, turn: 5, who: 'ai', first: 'me', phase: 'play', sel: null, need: null, pick: null, zoom: null, log: [], fx: [], over: null, seen: {}, busy: false };
  for (const p of [A, B]) { T.opening(p, T.FULL, false); p.prizes = p.deck.splice(0, 6); const m = p.hand.find(c => c.kind === 'mon' && !c.s.from && !/^Stage/.test(c.s.stage)); p.hand.splice(p.hand.indexOf(m), 1); p.active = m; p.abUsed = {}; }
  A.smart = true; const opts = [{ tr: 0 }, ...A.hand.filter(c => c.kind === 'trainer').map(c => ({ tr: c.uid }))]; while (opts.length < 3) opts.push({ tr: 0, ret: 0 });
  const was = text(g), roll = Math.random; Math.random = () => .42; const one = await T.lookAhead(opts);
  if (text(g) !== was || bt.g !== g) fail('the look-ahead changed the match', `turn ${n}`);
  if (g.crash) fail('the look-ahead broke', g.crash);
  // v119: give the other side quite different hidden cards: nothing it works out may change (fx119-check.mjs goes through whole decisions)
  const c1 = await T.copyUnseen(g, 99), swap = l => l.map(c => T.newCard({ s: { ...c.s, cat: 'Pokemon', name: 'Unseen Card Q', hp: 340, types: ['Dragon'], attacks: [], abilities: [] } }));
  B.hand = swap(B.hand); B.deck = swap(B.deck); B.prizes = swap(B.prizes); const c2 = await T.copyUnseen(g, 99); if (c1 !== c2) fail('it can tell which cards you have', `turn ${n}`); if (/Unseen Card Q/.test(c2)) fail('a hidden card is in its guess', `turn ${n}`);
  Math.random = roll; void one; }
for (const [level, want] of [['easy', false], ['normal', false], ['hard', true], ['master', 2]]) { bt.level = level; bt.g = { sim: false, tut: false, ai: {} }; if (T.isSmart(bt.g) !== want) fail('the wrong level looks ahead', level); }
bt.g = { tut: true, ai: {} }; if (T.isSmart(bt.g)) fail('the wrong level looks ahead', 'the guided match'); bt.g = null;
// v111: the surprise decks: 60 cards, one or two Basic Pokémon in fours, no more than four of any card, Energy to attack with
bt.g = null; let odd = 0; for (let t = 0; t < 12; t++) for (const n of [1, 2]) { const d = T.oddDeck(T.poolMons(), T.poolTrainers(), n); if (!d) continue; odd++; const mons = d.list.filter(x => x.s.cat === 'Pokemon'), c = {}; for (const x of d.list) c[x.s.name] = (c[x.s.name] || 0) + 1;
  if (d.list.length + d.energy.length !== 60) fail('a surprise deck is not 60 cards', `${d.list.length} + ${d.energy.length}`); if (mons.length !== 4 * n || mons.some(x => x.s.from)) fail('a surprise deck has the wrong Pokémon', mons.map(x => x.s.name).join(', ')); if (Object.values(c).some(k => k > 4)) fail('a surprise deck has five of a card', JSON.stringify(c)); if (d.energy.length < 8) fail('a surprise deck is short of Energy', String(d.energy.length)); }
if (!odd) fail('no surprise deck was built', '');
console.log(`surprise decks built: ${odd}`);
let bad = 0; for (const k in F) { bad += F[k].length; console.log(`FAIL ${k}: ${F[k].length}`); for (const m of F[k].slice(0, 4)) console.log('   ' + m.slice(0, 500)); }
console.log(`looking ahead won ${wins} of ${games}; ${tours} matches with tournament decks`); console.log(bad ? `${bad} failure(s)` : 'hard-check: all passed'); process.exit(bad ? 1 : 0);
