// v44 Special Energy: plays set positions through the same code the Worker and the page use (ON.run), and checks what each
// Special Energy does: what it pays for (2 Colorless, any type, Colorless only beside another Special Energy), its damage change,
// Jet Energy's switch, Medical Energy's heal, Therapeutic Energy's protection, Spiky Energy, V Guard Energy, Legacy Energy's
// one Prize card fewer, Boomerang Energy coming back, and that one Energy a turn still holds.
//   node tools/test/senergy-check.mjs            (exits 1 on any failure)
//   node tools/test/senergy-check.mjs broken     (test the test: the card text is spoiled, so it must fail)
import fs from 'fs';
await import(new URL('../../src/battle-env.js', import.meta.url));
await import(new URL('../../public/battle.js', import.meta.url));
const B = globalThis.window.PPBBattle, ON = B.online, T = B._test;
let bad = 0, ok = 0; const check = (cond, msg) => { if (cond) ok++; else { bad++; console.log('FAIL', msg); } };

// the real card text (TCGdex, kept in senergy-texts.json), and plain made-up Pokémon to hold it
const TX = JSON.parse(fs.readFileSync(new URL('./senergy-texts.json', import.meta.url), 'utf8'));
const se = name => ({cat: 'Energy', name, energy: 'Special', text: TX[name], types: [], attacks: [], abilities: []});
const mon = (name, type, hp, dmg, cost, more = {}) => ({cat: 'Pokemon', name, hp, types: [type], stage: 'Basic', from: '', suffix: '', trainer: '', energy: '', text: '',
  attacks: [{name: 'Hit', cost, damage: String(dmg), effect: ''}], abilities: [], weak: [], resist: [], retreat: 1, ...more});
const stats = {
  'T|1': mon('Firemon', 'Fire', 100, 50, ['Fire', 'Colorless', 'Colorless']),
  'T|2': mon('Watermon', 'Water', 100, 60, []),
  'T|3': mon('Sleepmon', 'Psychic', 100, 10, [], {attacks: [{name: 'Nap', cost: [], damage: '', effect: 'Your opponent’s Active Pokémon is now Asleep.'}]}),
  'T|4': mon('Bigmon V', 'Water', 220, 90, []),
  'T|5': mon('Strip', 'Water', 100, 30, [], {attacks: [{name: 'Toss', cost: [], damage: '30', effect: 'Discard an Energy from this Pokémon.'}]}),
};
let n = 10; for (const k of Object.keys(TX)) stats['T|' + n++] = se(k);
if (process.argv[2] === 'broken') for (const k of Object.keys(stats)) if (stats[k].cat === 'Energy') stats[k].text += ' Nonsense the app cannot read.';
T.bt.stats = stats;
for (const k of Object.keys(stats)) if (stats[k].cat === 'Energy') check(T.trFx(stats[k]), `${stats[k].name}: the app reads its text`);

const deck = Object.keys(stats).flatMap(k => stats[k].cat === 'Pokemon' ? [k, k, k] : [k, k]);
function fresh(){
  const spec = {seed: 9, mode: 'full', decks: [{type: 'Fire', cards: deck, energy: ['Fire', 'Fire', 'Fire']}, {type: 'Water', cards: deck, energy: ['Water']}], stats, names: ['A', 'B']};
  const g = ON.begin(spec, 0);
  for (const w of ['me', 'ai']){ const p = g[w]; p.hand.push(...p.deck, ...p.prizes.slice(3)); p.deck = []; p.prizes = p.prizes.slice(0, 3); p.active = null; p.bench = []; }
  g.phase = 'play'; g.turn = 3; g.who = 'me'; g.first = 'ai';
  return g;
}
const takeCard = (p, name) => { const i = p.hand.findIndex(c => (c.s ? c.s.name : c.t + ' Energy') === name); if (i < 0) throw new Error('no ' + name); return p.hand.splice(i, 1)[0]; };
const put = (g, w, name, where = 'active') => { const c = takeCard(g[w], name); c.inPlay = 1; if (where === 'active') g[w].active = c; else g[w].bench.push(c); return c; };
const hi = (p, name) => p.hand.findIndex(c => (c.s ? c.s.name : c.t + ' Energy') === name);
const run = async (g, moves) => { const r = await ON.run(g, moves); if (r.err) console.log('  (move refused:', r.err + ')'); return r; };
const att = (g, name, m, w = 'me') => run(g, [{p: w === 'me' ? 0 : 1, t: 'attach', i: hi(g[w], name), uid: m.uid}]);
const giveSE = (g, w, name, m) => { m.en.push(takeCard(g[w], name)); }; // straight onto the Pokémon, without using the turn's Energy
const pays = m => T.canPay(m.s.attacks[0], m);

{ // Double Turbo Energy: two Colorless, 20 less damage; one Energy a turn
  const g = fresh(), a = put(g, 'me', 'Firemon'), d = put(g, 'ai', 'Watermon');
  a.en.push('Fire'); check(!pays(a), 'Firemon cannot attack with only a Fire Energy');
  await att(g, 'Double Turbo Energy', a);
  check(a.en.length === 2 && typeof a.en[1] === 'object', 'Double Turbo Energy is attached as a card');
  check(pays(a), 'Fire + Double Turbo pays for Fire, Colorless, Colorless');
  const r = await ON.run(g, [{p: 0, t: 'attach', i: hi(g.me, 'Fire Energy'), uid: a.uid}]);
  check(/already attached/.test(r.err || ''), `a second Energy in the same turn is refused (${r.err})`);
  await run(g, [{p: 0, t: 'attack', i: 0}]);
  check(d.dmg === 30, `Double Turbo: 50 − 20 = 30 damage (got ${d.dmg})`);
}
{ // Luminous Energy: any type; Colorless only beside another Special Energy
  const g = fresh(), a = put(g, 'me', 'Firemon'); put(g, 'ai', 'Watermon');
  giveSE(g, 'me', 'Luminous Energy', a); a.en.push('Water', 'Water');
  check(pays(a), 'Luminous Energy pays for the Fire symbol');
  a.en = [a.en[0], 'Water']; giveSE(g, 'me', 'Medical Energy', a);
  check(!pays(a), 'beside Medical Energy, Luminous gives only Colorless, so the Fire symbol is unpaid');
}
{ // Jet Energy: attached to a Benched Pokémon, it switches into the Active Spot
  const g = fresh(), a = put(g, 'me', 'Watermon'), b = put(g, 'me', 'Firemon', 'bench'); put(g, 'ai', 'Watermon');
  await att(g, 'Jet Energy', b);
  check(g.me.active === b && g.me.bench.includes(a), 'Jet Energy switched the Benched Pokémon in');
}
{ // Medical Energy heals 30 as it goes on
  const g = fresh(), a = put(g, 'me', 'Firemon'); put(g, 'ai', 'Watermon'); a.dmg = 50;
  await att(g, 'Medical Energy', a);
  check(a.dmg === 20, `Medical Energy healed 30 (dmg ${a.dmg})`);
}
{ // Therapeutic Energy: can't be put to sleep
  const g = fresh(); put(g, 'me', 'Sleepmon'); const d = put(g, 'ai', 'Watermon'); giveSE(g, 'ai', 'Therapeutic Energy', d);
  await run(g, [{p: 0, t: 'attack', i: 0}]);
  check(!d.cond.asleep && d.cond.rot !== 'asleep', `Therapeutic Energy kept it from falling Asleep (${JSON.stringify(d.cond)})`);
}
{ // Spiky Energy: 2 damage counters back on the attacker
  const g = fresh(), a = put(g, 'me', 'Firemon'), d = put(g, 'ai', 'Watermon'); giveSE(g, 'ai', 'Spiky Energy', d); a.en.push('Fire', 'Fire', 'Fire');
  await run(g, [{p: 0, t: 'attack', i: 0}]);
  check(a.dmg === 20, `Spiky Energy put 20 on the attacker (got ${a.dmg})`);
}
{ // V Guard Energy: 30 less from a Pokémon V only
  const g = fresh(); put(g, 'me', 'Bigmon V'); const d = put(g, 'ai', 'Watermon'); giveSE(g, 'ai', 'V Guard Energy', d);
  await run(g, [{p: 0, t: 'attack', i: 0}]);
  check(d.dmg === 60, `V Guard Energy: 90 − 30 = 60 from a Pokémon V (got ${d.dmg})`);
  const g2 = fresh(); put(g2, 'me', 'Watermon'); const d2 = put(g2, 'ai', 'Firemon'); giveSE(g2, 'ai', 'V Guard Energy', d2);
  await run(g2, [{p: 0, t: 'attack', i: 0}]);
  check(d2.dmg === 60, `V Guard Energy does nothing against a Pokémon that isn't V (got ${d2.dmg})`);
}
{ // Legacy Energy: the attacker takes 1 Prize card fewer, once a game
  const g = fresh(); put(g, 'me', 'Bigmon V'); const d = put(g, 'ai', 'Watermon'); put(g, 'ai', 'Firemon', 'bench'); giveSE(g, 'ai', 'Legacy Energy', d); d.dmg = 50;
  const before = g.me.prizes.length; await run(g, [{p: 0, t: 'attack', i: 0}]);
  check(g.me.prizes.length === before, `Legacy Energy: no Prize card for a 1-Prize Knock Out (took ${before - g.me.prizes.length})`);
  check(g.ai.legacy === true, 'Legacy Energy is used up for the game');
}
{ // Boomerang Energy comes back after the attack discards it
  const g = fresh(), a = put(g, 'me', 'Strip'); put(g, 'ai', 'Watermon'); giveSE(g, 'me', 'Boomerang Energy', a);
  await run(g, [{p: 0, t: 'attack', i: 0}]);
  check(a.en.some(e => typeof e === 'object' && e.s.name === 'Boomerang Energy'), 'Boomerang Energy went back onto the attacker');
}
{ // Retreat pays with Double Turbo's two units; the card goes to the discard pile
  const g = fresh(), a = put(g, 'me', 'Firemon'); put(g, 'me', 'Watermon', 'bench'); put(g, 'ai', 'Watermon'); a.s = {...a.s, retreat: 2}; giveSE(g, 'me', 'Double Turbo Energy', a);
  await run(g, [{p: 0, t: 'retreat', bi: 0}]);
  check(g.me.bench.includes(a) && !a.en.length && g.me.discard.some(c => c.s && c.s.name === 'Double Turbo Energy'), 'Double Turbo paid a Retreat Cost of 2 and was discarded');
}
console.log(`senergy-check: ${ok} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
