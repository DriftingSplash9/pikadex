// v35 Play each other: plays many random two-player matches through the same code the Worker uses (src/duel.js keeps two copies of
// each match, one seen from each player), the way the Worker does it: each move is played on both copies from the last rest point,
// and the copies must stay alike. Also checks, after every move, that neither player's view shows the other's hand, either deck's
// order, any Prize card or the seed.
//   node tools/test/duel-check.mjs [matches=40] [seed]
// Card data: two English sets from TCGdex (the same trim as /api/battle), cached in tools/.dex-cache/ (ignored by git).
// Exits 1 on any failure.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
// v43: the decks (built with Math.random) come from the seed too, so a failing run can be played again exactly
// v108: the old generator lost digits and began to repeat after about 10,000 numbers, so later matches were copies of earlier ones
const seeded = r => () => { r = (r + 0x6D2B79F5) | 0; let t = Math.imul(r ^ r >>> 15, 1 | r); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
Math.random = seeded((+process.argv[3] || 12345) * 7 + 3);
await import(new URL('../../src/battle-env.js', import.meta.url));
await import(new URL('../../public/battle.js', import.meta.url));
const B = globalThis.window.PPBBattle, ON = B.online, T = B._test;
const N = +process.argv[2] || 40;
// test the test: `leak` shows the other player's hand in each view, `desync` makes the two copies shuffle differently; both must fail
const MUTATE = process.argv[4] || '';
if (MUTATE === 'leak'){ const real = ON.view; ON.view = g => { const v = real(g); v.g.ai.hand = g.ai.hand.map(c => ({kind: c.kind, uid: c.uid})); return v; }; }
if (MUTATE === 'desync'){ const real = ON.begin; ON.begin = (spec, seat) => real({...spec, seed: spec.seed + seat}, seat); }
const rnd = seeded(+process.argv[3] || 12345);
const pickOne = a => a[Math.floor(rnd() * a.length)];
let bad = 0; const fail = msg => { bad++; if (bad < 25) console.log('FAIL', msg); };

/* ---------- card data ---------- */
const CACHE = path.join(ROOT, 'tools/.dex-cache'); fs.mkdirSync(CACHE, { recursive: true });
const SETS = [['SVI', 'sv01'], ['PAL', 'sv02']];
function trim(c) {
  const ty = a => (a || []).map(x => ({ type: x.type, value: String(x.value || '') }));
  return { cat: c.category || '', name: c.name || '', hp: +c.hp || 0, types: c.types || [], stage: c.stage || '', from: c.evolveFrom || '', suffix: c.suffix || '',
    trainer: c.trainerType || '', energy: c.energyType || '', text: String(c.effect || '').slice(0, 400),
    attacks: (c.attacks || []).slice(0, 4).map(a => ({ name: a.name || '', cost: a.cost || [], damage: a.damage ?? '', effect: String(a.effect || '').slice(0, 400) })),
    abilities: (c.abilities || []).slice(0, 2).map(a => ({ name: a.name || '', effect: String(a.effect || '').slice(0, 400) })),
    weak: ty(c.weaknesses), resist: ty(c.resistances), retreat: +c.retreat || 0 };
}
const stats = {};
for (const [code, tid] of SETS) {
  const f = path.join(CACHE, `duel-cards-${code}.json`);
  if (!fs.existsSync(f)) {
    const set = await (await fetch(`https://api.tcgdex.net/v2/en/sets/${tid}`)).json(), out = {};
    const list = set.cards.filter(c => +c.localId <= (set.cardCount && set.cardCount.official || 999));
    for (let i = 0; i < list.length; i += 12) await Promise.all(list.slice(i, i + 12).map(async c => {
      try { const j = await (await fetch(`https://api.tcgdex.net/v2/en/cards/${tid}-${c.localId}`)).json(); out[+c.localId] = trim(j); } catch {} }));
    fs.writeFileSync(f, JSON.stringify(out)); console.log('read', Object.keys(out).length, 'cards of', code);
  }
  const cards = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const [n, c] of Object.entries(cards)) if ((c.cat === 'Pokemon' && c.hp > 0 && c.attacks.length) || c.cat === 'Trainer' || (c.cat === 'Energy' && c.energy === 'Special')) stats[code + '|' + n] = c; // v44: Special Energy too
  globalThis.window.PPB.SETS[code] = { name: code, cards: [], printed: 999 };
}
// v96: the newer Tools, Stadiums and Special Energy (their real text, from the effect checks), swapped into full-rules decks below
const X96 = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/test/fx96-texts.json'), 'utf8')), XK = [];
globalThis.window.PPB.SETS.X96 = { name: 'X96', cards: [], printed: 999 };
Object.entries(X96).forEach(([name, c], i) => { const k = 'X96|' + (i + 1); XK.push(k); stats[k] = trim({ category: c.kind === 'Special' ? 'Energy' : 'Trainer', name, trainerType: c.kind === 'Special' ? '' : c.kind, energyType: c.kind === 'Special' ? 'Special' : '', effect: c.text, attacks: c.attacks }); stats[k].text = c.text; });
// v97: the harder attacks (their real text): most Pokémon of a full-rules deck get one, for one Energy
const X97 = Object.entries(JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/test/fx97-texts.json'), 'utf8'))), XN = new Set(X97.map(x => x[0])), used97 = new Set();
// v105: and any attack with a text the app reads, from every card kept in public/bd (older sets and GX attacks too)
const X105 = [], seen105 = new Set(); for (const f of fs.readdirSync(path.join(ROOT, 'public/bd')).sort()) for (const c of Object.values(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/bd', f), 'utf8')).cards)) for (const a of c.attacks || []) if (a.effect && !seen105.has(a.effect) && T.attFx(a).ok){ seen105.add(a.effect); X105.push([a.name, a]); }
// v134: DUEL_ONLY=<file with a JSON list of attack texts>: every Pokémon gets one of those, so a check of new attacks really plays them
const ONLY = process.env.DUEL_ONLY ? new Set(JSON.parse(fs.readFileSync(process.env.DUEL_ONLY, 'utf8'))) : null, XO = ONLY ? X105.filter(x => ONLY.has(x[1].effect)) : [];
if (ONLY) console.log('only', XO.length, 'attacks');
T.bt.stats = stats;
console.log('card pool', Object.keys(stats).length, 'cards');

function makeDeck(mode) {
  T.bt.g = null;
  const d = mode === 'full' ? T.buildFull(T.poolMons(), T.poolTrainers(), 'auto', undefined, 'normal') : T.buildLearn(T.poolMons(), 'auto');
  if (!d) return null;
  const list = mode === 'full' ? d.list.slice() : [...d.mons, ...(d.trs || [])], st = {};
  if (mode === 'full'){ let n = 9; list.forEach((x, i) => { if (n > 0 && x.s.cat !== 'Pokemon'){ n--; const k = pickOne(XK); list[i] = { key: k, s: stats[k] }; } }); } for (const x of list) st[x.key] = x.s;
  if (mode === 'full') for (const k of Object.keys(st)) if (st[k].cat === 'Pokemon' && (ONLY || rnd() < .8)){ const [name, a] = pickOne(ONLY ? XO : rnd() < .4 ? X105 : X97); st[k] = { ...st[k], attacks: [...st[k].attacks.slice(0, 1), { name, cost: ['Colorless'], damage: String(a.damage), effect: a.effect }] }; }
  return { deck: { type: d.type, cards: list.map(x => x.key), energy: d.energy }, stats: st };
}

/* ---------- the Worker's way of playing a move ---------- */
async function playMove(M, x) {
  const out = [];
  for (const s of [0, 1]) {
    // no timers run inside a move any more, so the time it takes is its CPU time (process.cpuUsage only ticks every 16 ms on Windows)
    const c0 = performance.now(), g = ON.unpack(M.snap[s], M.spec.stats);
    const r = await ON.run(g, [...M.pend, x]);
    const snap = ON.quiet(g) ? ON.pack(g) : null, view = ON.view(g), vt = JSON.stringify(view), digest = ON.digest(g), c = performance.now() - c0;
    if (g.lastAtt && XN.has(g.lastAtt.att)) used97.add(g.lastAtt.att);
    out.push({ r, g, digest, quiet: ON.quiet(g), snap, view, ms: c, status: ON.status(g) });
  }
  return out;
}
// what a player could try, from their own copy (in it they are 'me')
function candidates(g) {
  const me = g.me, out = [];
  if (g.need && g.need.side === 'me') return [...g.need.uids].map(uid => ({ t: 'target', uid }));
  if (g.pick && g.pick.side === 'me') { const k = g.pick, n = k.min + Math.floor(rnd() * (Math.min(k.max, k.cards.length) - k.min + 1)), idx = k.cards.map((c, i) => i).sort(() => rnd() - .5).slice(0, n); return [{ t: 'pick', sel: idx }]; }
  if (g.coin36) return [{ t: 'first', i: 1 }, { t: 'first', i: 0 }]; // v138
  if (g.phase === 'setup') { me.hand.forEach((c, i) => out.push({ t: 'setup', i })); out.push({ t: 'ready' }, { t: 'ready' }); return out; }
  const own = [me.active, ...me.bench].filter(Boolean);
  me.hand.forEach((c, i) => {
    if (c.kind === 'energy' || c.kind === 'senergy'){ for (const m of own) out.push({ t: 'attach', i, uid: m.uid }); if (me.active) for (let k = 0; k < 4; k++) out.push({ t: 'attach', i, uid: me.active.uid }); }
    else if (c.kind === 'trainer') out.push({ t: 'trainer', i });
    else { out.push({ t: 'bench', i }); for (const m of own) out.push({ t: 'evolve', i, uid: m.uid }); }
  });
  me.bench.forEach((m, bi) => out.push({ t: 'retreat', bi }));
  for (const m of own) out.push({ t: 'ability', uid: m.uid });
  if (me.active) me.active.s.attacks.forEach((a, i) => { for (let k = 0; k < 12; k++) out.push({ t: 'attack', i }); });
  out.push({ t: 'stadium' }, { t: 'stadium' });
  out.push({ t: 'end' });
  return out;
}
function checkView(v, g, s, where) {
  const vg = v.g, text = JSON.stringify(v);
  if ('rs' in vg || /"rs":/.test(text)) fail(`${where}: the seed is in the view`);
  if (/deck36/.test(text)) fail(`${where}: a deck list is in the view`); // v138
  if (!vg.ai.hand.every(c => c.kind === 'hidden' && Object.keys(c).length === 1)) fail(`${where}: the other hand shows`);
  if (!vg.ai.deck.every(c => c.kind === 'hidden' && Object.keys(c).length === 1)) fail(`${where}: the other deck shows`);
  if (![[vg.me, g.me], [vg.ai, g.ai]].every(([x, y]) => x.prizes.every((c, i) => y.prizes[i].up20 || (c.kind === 'hidden' && Object.keys(c).length === 1)))) fail(`${where}: a Prize card shows`);
  const ids = vg.me.deck.map(c => c.uid); if (ids.some((u, i) => i && u < ids[i - 1])) fail(`${where}: own deck order shows`);
  if (vg.ai.hand.length !== g.ai.hand.length || vg.ai.deck.length !== g.ai.deck.length) fail(`${where}: counts differ`);
  const secret = new Set([...g.ai.hand, ...g.ai.deck, ...g.ai.prizes, ...g.me.prizes, ...(g.phase === 'setup' ? [g.ai.active, ...g.ai.bench].filter(Boolean) : [])].map(c => c.uid));
  // v120: Prize cards an attack turned face up are no secret, nor are cards of the other side that an attack lets this player look through right now
  for (const c of [...g.me.prizes, ...g.ai.prizes]) if (c.up20) secret.delete(c.uid);
  if (vg.pick && /from the Rival’s (hand|deck)|the Rival’s hand|in the top \d+ cards/.test(vg.pick.title)) for (const c of vg.pick.cards) secret.delete(c.uid);
  // v134: an attack that looks at one card: the top of the other deck, or one face-down Prize card. Only that one card, only while the player looks
  if (vg.pick && vg.pick.max === 0 && vg.pick.cards.length === 1 && /: (the top card of the Rival’s deck|one of (the Rival’s|your) face-down Prize cards)\./.test(vg.pick.title)) secret.delete(vg.pick.cards[0].uid);
  if (vg.pick && vg.pick.max === 1 && vg.pick.cards.length === 1 && /^The top card of the Rival’s deck\. Pick it to have them shuffle/.test(vg.pick.title)) secret.delete(vg.pick.cards[0].uid);
  // v136: Watchog looks at two cards and discards one; Persian ex reveals ten and uses an attack of one of them; others use a Supporter from the revealed hand, or put its Basic Pokémon onto the Bench. Only while that player chooses
  if (vg.pick && ((vg.pick.cards.length <= 2 && /: the top cards of the Rival’s deck\. Pick the one to discard\./.test(vg.pick.title)) || (vg.pick.cards.every(c => c.kind === 'mon') && /: pick the attack to use, or take none\.$/.test(vg.pick.title)) || (vg.pick.cards.every(c => c.kind === 'trainer') && /: pick a Supporter (?:to use as this attack|for the other player to play\. You make its choices)(?:, or take none)?\.$/.test(vg.pick.title)) || (vg.pick.cards.every(c => c.kind === 'mon') && /: pick (?:up to \d+|any number of) Basic Pokémon to put onto their Bench\.$/.test(vg.pick.title)))) for (const c of vg.pick.cards) secret.delete(c.uid);
  for (const m of text.matchAll(/"uid":(\d+)/g)) if (secret.has(+m[1])) { fail(`${where}: secret card ${m[1]} is in the view`); if (bad < 3) console.log('  ', text.slice(Math.max(0, m.index - 300), m.index + 120)); break; }
  if (g.need && g.need.side === 'ai' && vg.need) fail(`${where}: the other player's choice shows`);
  if (g.pick && g.pick.side === 'ai' && vg.pick) fail(`${where}: the other player's card choice shows`);
  if (Object.keys(v.stats).some(k => !/\|/.test(k))) fail(`${where}: odd stats key`);
}

const cpu = []; const sum = { tool: 0, stadium: 0, stadiumUse: 0, special: 0, specialAttach: 0, matches: 0, ended: 0, moves: 0, refused: 0, maxMs: 0, totMs: 0, why: {}, pend: 0, maxView: 0, maxSnap: 0 };
for (let n = 0; n < N; n++) {
  const mode = n % 4 === 3 ? 'learn' : 'full', a = makeDeck(mode), b = makeDeck(mode);
  if (!a || !b) { fail('no deck'); continue; }
  const spec = { seed: Math.floor(rnd() * 2 ** 31) | 0, mode, decks: [a.deck, b.deck], stats: { ...a.stats, ...b.stats }, names: ['Ash', 'Misty'], coin: true };
  const M = { spec, snap: [], pend: [] };
  for (const s of [0, 1]) { const g = ON.begin(spec, s); M.snap[s] = ON.pack(g); checkView(ON.view(g), g, s, `match ${n} start seat ${s}`); }
  { const d0 = ON.digest(ON.unpack(M.snap[0], spec.stats)), d1 = ON.digest(ON.unpack(M.snap[1], spec.stats)); if (d0 !== d1) fail(`match ${n}: copies differ at the start`); }
  sum.matches++;
  let st = ON.status(ON.unpack(M.snap[0], spec.stats)), moves = 0, idle = 0;
  for (let step = 0; step < 4000 && !st.over; step++) {
    const seat = pickOne(st.wait); if (seat == null) { fail(`match ${n}: nobody to move (${JSON.stringify(st)})`); break; }
    // the player's own copy, at the point the Worker would be: rest point plus open moves
    const own = ON.unpack(M.snap[seat], spec.stats); await ON.run(own, M.pend);
    let cands = candidates(own); if (rnd() < .0015) cands = [{ t: 'resign' }];
    let done = false;
    for (let tries = 0; tries < 40 && !done; tries++) {
      const x = { p: seat, ...pickOne(cands) }, out = await playMove(M, x), [o0, o1] = out;
      if (!!o0.r.err !== !!o1.r.err || o0.r.at !== o1.r.at) { fail(`match ${n} step ${step}: copies disagree on ${JSON.stringify(x)}: ${o0.r.err} | ${o1.r.err}`); done = true; st = { over: 1 }; break; }
      if (o0.r.crash || o1.r.crash) { fail(`match ${n}: crash ${o0.r.crash || o1.r.crash}`); st = { over: 1 }; done = true; break; }
      if (o0.r.err) { if (o0.r.at < M.pend.length) { fail(`match ${n}: an open move failed on replay`); st = { over: 1 }; done = true; } sum.refused++; continue; }
      if (o0.digest !== o1.digest) { fail(`match ${n} step ${step}: copies differ after ${JSON.stringify(x)}`); const j = [...o0.digest].findIndex((ch, k) => ch !== o1.digest[k]);
        console.log('  seat 0:', o0.digest.slice(Math.max(0, j - 80), j + 60), '\n  seat 1:', o1.digest.slice(Math.max(0, j - 80), j + 60), '\n  log 0:', o0.g.log.slice(0, 8).map(l => l.t).join(' | '), '\n  log 1:', o1.g.log.slice(0, 8).map(l => l.t).join(' | '));
        st = { over: 1 }; done = true; break; }
      for (const s of [0, 1]) checkView(out[s].view, out[s].g, s, `match ${n} step ${step} seat ${s}`);
      const q = o0.quiet && o1.quiet;
      if (o0.quiet !== o1.quiet) fail(`match ${n}: one copy at rest, one not`);
      if (q) { M.snap = [o0.snap, o1.snap]; M.pend = []; } else { M.pend = [...M.pend, x]; sum.pend = Math.max(sum.pend, M.pend.length); }
      cpu.push(o0.ms, o1.ms); const ms = Math.max(o0.ms, o1.ms); sum.maxMs = Math.max(sum.maxMs, ms); sum.totMs += o0.ms + o1.ms;
      sum.maxView = Math.max(sum.maxView, JSON.stringify(o0.view).length, JSON.stringify(o1.view).length); sum.maxSnap = Math.max(sum.maxSnap, (o0.snap || '').length);
      st = o0.status; moves++; done = true;
      // v43: how often a Tool and a Stadium were in play, and the Stadium's action used (so the check covers them)
      if (o0.g.stadium) sum.stadium++; if ([o0.g.me, o0.g.ai].some(p => [p.active, ...p.bench].some(m => m && m.tool))) sum.tool++; if (x.t === 'stadium') sum.stadiumUse++;
      if ([o0.g.me, o0.g.ai].some(p => [p.active, ...p.bench].some(m => m && m.en.some(e => typeof e === 'object')))) sum.special++; if (x.t === 'attach' && JSON.stringify(o0.g.log[0] || '').includes('attached') && !/attached an? \w+ Energy/.test((o0.g.log[0] || {}).t || '')) sum.specialAttach++;
      const o1s = o1.status; if (JSON.stringify(st) !== JSON.stringify(o1s)) fail(`match ${n}: status differs ${JSON.stringify(st)} ${JSON.stringify(o1s)}`);
    }
    idle = done ? 0 : idle + 1;
  }
  sum.moves += moves;
  if (st.over && st.over.why) { sum.ended++; sum.why[st.over.why] = (sum.why[st.over.why] || 0) + 1; }
  else if (!st.over){ const g = ON.unpack(M.snap[0], spec.stats); await ON.run(g, M.pend);
    // Learner has no deck-out loss, so two random players can go on and on; that's only a failure if the match is stuck
    const stuck = idle >= 200; if (stuck || mode === 'full') fail(`match ${n} (${mode}) didn't finish in 4000 steps: turn ${g.turn}, ${idle} steps without a move, wait ${JSON.stringify(ON.status(g))}`);
    else { sum.long = (sum.long || 0) + 1; console.log(`match ${n} (${mode}) still going after ${moves} moves, turn ${g.turn}: ok`); } }
}
cpu.sort((a, b) => a - b); if (cpu.length) console.log('CPU ms per copy per move: median', cpu[cpu.length >> 1].toFixed(2), 'p99', cpu[Math.floor(cpu.length * .99)].toFixed(2), 'over 10 ms', cpu.filter(x => x > 10).length, 'of', cpu.length);
console.log(JSON.stringify({ ...sum, avgMsPerCopy: +(sum.totMs / Math.max(1, sum.moves * 2)).toFixed(2), maxMs: +sum.maxMs.toFixed(1) }));
console.log('harder attacks used', used97.size, 'of', X97.length);
console.log(bad ? `${bad} failure(s)` : 'duel-check: all passed');
process.exit(bad ? 1 : 0);
