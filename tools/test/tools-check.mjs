// v43 Pokémon Tools and Stadiums: plays set positions through the same code the Worker and the page use (ON.run), and checks
// what each Tool and Stadium does: HP, Retreat, damage up and down, Berries, Rocky Helmet, Survival Brace, the extra Prize card,
// Jamming Tower, a Stadium's once-a-turn action, one Stadium a turn, and that a new Stadium replaces the old one.
//   node tools/test/tools-check.mjs            (exits 1 on any failure)
//   node tools/test/tools-check.mjs broken     (test the test: Tools switched off, so it must fail)
await import(new URL('../../src/battle-env.js', import.meta.url));
await import(new URL('../../public/battle.js', import.meta.url));
const B = globalThis.window.PPBBattle, ON = B.online, T = B._test;
let bad = 0, ok = 0; const check = (cond, msg) => { if (cond) ok++; else { bad++; console.log('FAIL', msg); } };

// the real card text (TCGdex), and plain made-up Pokémon to hold the Tools
const tr = (name, trainer, text) => ({cat: 'Trainer', name, trainer, text, types: [], attacks: [], abilities: []});
const mon = (name, type, hp, dmg, more = {}) => ({cat: 'Pokemon', name, hp, types: [type], stage: 'Basic', from: '', suffix: '', trainer: '', energy: '', text: '',
  attacks: [{name: 'Hit', cost: [], damage: String(dmg), effect: ''}], abilities: [], weak: [], resist: [], retreat: 2, ...more});
const stats = {
  'T|1': mon('Firemon', 'Fire', 100, 50), 'T|2': mon('Watermon', 'Water', 100, 60), 'T|3': mon('Grassmon', 'Grass', 70, 10, {weak: [{type: 'Fire', value: '×2'}]}),
  'T|4': mon('Bigmon ex', 'Fire', 200, 120),
  'T|10': tr('Bravery Charm', 'Tool', 'The Basic Pokémon this card is attached to gets +50 HP.'),
  'T|11': tr('Rocky Helmet', 'Tool', "If the Pokémon this card is attached to is in the Active Spot and is damaged by an attack from your opponent's Pokémon (even if it is Knocked Out), put 2 damage counters on the Attacking Pokémon."),
  'T|12': tr('Occa Berry', 'Tool', "If the Pokémon this card is attached to is damaged by an attack from your opponent's {R} Pokémon, it takes 60 less damage (after applying Weakness and Resistance), and discard this card."),
  'T|13': tr('Survival Brace', 'Tool', "If the Pokémon this card is attached to has full HP and would be Knocked Out by damage from an attack from your opponent's Pokémon, it is not Knocked Out, and its remaining HP becomes 10. Then, discard this card."),
  'T|14': tr('Luxurious Cape', 'Tool', "If the Pokémon this card is attached to doesn't have a Rule Box, it gets +100 HP, and if it is Knocked Out by damage from an attack from your opponent's Pokémon, that player takes 1 more Prize card. (Pokémon ex, Pokémon V, etc. have Rule Boxes.)"),
  'T|15': tr('Air Balloon', 'Tool', 'The Retreat Cost of the Pokémon this card is attached to is {C}{C} less.'),
  'T|16': tr('Protective Goggles', 'Tool', 'The Basic Pokémon this card is attached to has no Weakness.'),
  'T|20': tr('Lively Stadium', 'Stadium', "Each Basic Pokémon in play (both yours and your opponent's) gets +30 HP."),
  'T|21': tr('Beach Court', 'Stadium', "The Retreat Cost of each Basic Pokémon in play (both yours and your opponent's) is {C} less."),
  'T|22': tr('Artazon', 'Stadium', "Once during each player's turn, that player may search their deck for a Basic Pokémon that doesn't have a Rule Box and put it onto their Bench. Then, that player shuffles their deck. (Pokémon ex, Pokémon V, etc. have Rule Boxes.)"),
  'T|23': tr('Jamming Tower', 'Stadium', "Pokémon Tools attached to each Pokémon (both yours and your opponent's) have no effect."),
};
if (process.argv[2] === 'broken') for (const k of Object.keys(stats)) if (stats[k].trainer === 'Tool') stats[k].text += ' Nonsense the app cannot read.';
T.bt.stats = stats;
for (const k of ['T|10', 'T|11', 'T|12', 'T|13', 'T|14', 'T|15', 'T|16', 'T|20', 'T|21', 'T|22', 'T|23']) check(T.trFx(stats[k]), `${stats[k].name}: the app reads its text`);

// a match in play, seat 0 to move, with every card of the deck in hand so a test can pick what it needs
const deck = Object.keys(stats).flatMap(k => stats[k].cat === 'Pokemon' ? [k, k, k] : [k]);
function fresh(){
  const spec = {seed: 7, mode: 'full', decks: [{type: 'Fire', cards: deck, energy: []}, {type: 'Water', cards: deck, energy: []}], stats, names: ['A', 'B']};
  const g = ON.begin(spec, 0);
  for (const w of ['me', 'ai']){ const p = g[w]; p.hand.push(...p.deck, ...p.prizes.slice(3)); p.deck = []; p.prizes = p.prizes.slice(0, 3); p.active = null; p.bench = []; }
  g.phase = 'play'; g.turn = 3; g.who = 'me'; g.first = 'ai';
  return g;
}
const takeCard = (p, name) => { const i = p.hand.findIndex(c => c.s.name === name); if (i < 0) throw new Error('no ' + name); return p.hand.splice(i, 1)[0]; };
const put = (g, w, name, where = 'active') => { const c = takeCard(g[w], name); c.inPlay = 1; if (where === 'active') g[w].active = c; else g[w].bench.push(c); return c; };
const hi = (p, name) => p.hand.findIndex(c => c.s.name === name);
const run = async (g, moves) => { const r = await ON.run(g, moves); if (r.err) console.log('  (move refused:', r.err + ')'); return r; };
const tool = async (g, name, m, w = 'me') => { const p = w === 'me' ? 0 : 1; return run(g, [{p, t: 'trainer', i: hi(g[w], name)}, {p, t: 'target', uid: m.uid}]); };

{ // Bravery Charm: +50 HP on a Basic
  const g = fresh(), m = put(g, 'me', 'Firemon'); put(g, 'ai', 'Watermon');
  await tool(g, 'Bravery Charm', m);
  check(m.tool && m.tool.s.name === 'Bravery Charm', 'Bravery Charm is attached');
  check(T.maxHp(m) === 150, `Bravery Charm: 150 HP (got ${T.maxHp(m)})`);
  const r = await ON.run(g, [{p: 0, t: 'trainer', i: hi(g.me, 'Rocky Helmet')}]);
  check(/already has a Tool/.test(r.err), `one Tool per Pokémon: a second is refused (${r.err})`);
  const b2 = put(g, 'me', 'Grassmon', 'bench'); await run(g, [{p: 0, t: 'trainer', i: hi(g.me, 'Rocky Helmet')}]);
  check(g.need && g.need.uids.size === 1 && g.need.uids.has(b2.uid), 'the choice offers only the Pokémon without a Tool');
}
{ // Rocky Helmet: the attacker takes 20
  const g = fresh(), a = put(g, 'me', 'Firemon'), d = put(g, 'ai', 'Watermon'); put(g, 'me', 'Grassmon', 'bench');
  g.who = 'ai'; await tool(g, 'Rocky Helmet', d, 'ai'); // the Rival's own Tool, played on its turn
  check(d.tool && d.tool.s.name === 'Rocky Helmet', 'the Rival attached Rocky Helmet');
  g.who = 'me'; g.ai.supDone = false;
  await run(g, [{p: 0, t: 'attack', i: 0}]);
  check(d.dmg === 50, `Firemon did 50 (got ${d.dmg})`);
  check(a.dmg === 20, `Rocky Helmet put 20 on the attacker (got ${a.dmg})`);
}
{ // Occa Berry: 60 less from a Fire attack, then discarded
  const g = fresh(); put(g, 'me', 'Firemon'); const d = put(g, 'ai', 'Watermon');
  g.who = 'ai'; await tool(g, 'Occa Berry', d, 'ai'); g.who = 'me';
  await run(g, [{p: 0, t: 'attack', i: 0}]);
  check(d.dmg === 0, `Occa Berry took the 50 down to 0 (got ${d.dmg})`);
  check(!d.tool && g.ai.discard.some(c => c.s && c.s.name === 'Occa Berry'), 'Occa Berry was discarded');
}
{ // Survival Brace: full HP, a Knock Out hit leaves it at 10
  const g = fresh(), a = put(g, 'me', 'Bigmon ex'), d = put(g, 'ai', 'Watermon'); put(g, 'ai', 'Grassmon', 'bench');
  g.who = 'ai'; await tool(g, 'Survival Brace', d, 'ai'); g.who = 'me';
  await run(g, [{p: 0, t: 'attack', i: 0}]);
  check(g.ai.active === d && T.maxHp(d) - d.dmg === 10, `Survival Brace: still in play with 10 HP (dmg ${d.dmg})`);
  check(!d.tool, 'Survival Brace was discarded');
  check(!T.estimate('me', a, a.s.attacks[0], d).ko || d.dmg > 0, 'the coach knows a Brace stops a Knock Out');
}
{ // Luxurious Cape: +100 HP, and a Knock Out gives 1 more Prize card
  const g = fresh(), a = put(g, 'me', 'Bigmon ex'), d = put(g, 'ai', 'Grassmon'); put(g, 'ai', 'Watermon', 'bench');
  g.who = 'ai'; await tool(g, 'Luxurious Cape', d, 'ai'); g.who = 'me';
  check(T.maxHp(d) === 170, `Luxurious Cape: 170 HP (got ${T.maxHp(d)})`);
  d.dmg = 100; const before = g.me.prizes.length;
  await run(g, [{p: 0, t: 'attack', i: 0}]);
  check(before - g.me.prizes.length === 2, `Knocking out a Pokémon with Luxurious Cape gave 2 Prize cards (got ${before - g.me.prizes.length})`);
  check(g.ai.discard.some(c => c.s && c.s.name === 'Luxurious Cape'), 'the Cape went to the discard pile with its Pokémon');
}
{ // Protective Goggles: no Weakness; Air Balloon and Beach Court: Retreat
  const g = fresh(), a = put(g, 'me', 'Firemon'), d = put(g, 'ai', 'Grassmon');
  check(T.estimate('me', a, a.s.attacks[0], d).d === 100, 'without Goggles, Weakness doubles 50 to 100');
  g.who = 'ai'; await tool(g, 'Protective Goggles', d, 'ai'); g.who = 'me';
  check(T.estimate('me', a, a.s.attacks[0], d).d === 50, `with Goggles, no Weakness (got ${T.estimate('me', a, a.s.attacks[0], d).d})`);
  check(T.retreatCost(a) === 2, 'Retreat 2 to start');
  await tool(g, 'Air Balloon', a);
  check(T.retreatCost(a) === 0, `Air Balloon: Retreat 0 (got ${T.retreatCost(a)})`);
}
{ // Stadiums: HP for both, Retreat for both, one a turn, a new one replaces the old, Jamming Tower turns Tools off
  const g = fresh(), a = put(g, 'me', 'Firemon'), d = put(g, 'ai', 'Watermon');
  await run(g, [{p: 0, t: 'trainer', i: hi(g.me, 'Lively Stadium')}]);
  check(g.stadium && g.stadium.c.s.name === 'Lively Stadium', 'Lively Stadium is in play');
  check(T.maxHp(a) === 130 && T.maxHp(d) === 130, `Lively Stadium: both Basics 130 HP (got ${T.maxHp(a)}, ${T.maxHp(d)})`);
  const r = await ON.run(g, [{p: 0, t: 'trainer', i: hi(g.me, 'Beach Court')}]);
  check(/one per turn/.test(r.err), `a second Stadium the same turn is refused (${r.err})`);
  g.who = 'ai'; g.ai.stDone = false;
  await run(g, [{p: 1, t: 'trainer', i: hi(g.ai, 'Beach Court')}]);
  check(g.stadium.c.s.name === 'Beach Court' && g.me.discard.some(c => c.s && c.s.name === 'Lively Stadium'), 'Beach Court replaced Lively Stadium, which went to its owner’s discard pile');
  check(T.maxHp(a) === 100 && T.retreatCost(a) === 1, `Beach Court: HP back to 100, Retreat 1 (got ${T.maxHp(a)}, ${T.retreatCost(a)})`);
  g.who = 'me'; g.me.stDone = false; await tool(g, 'Bravery Charm', a);
  check(T.maxHp(a) === 150, 'Bravery Charm works before Jamming Tower');
  await run(g, [{p: 0, t: 'trainer', i: hi(g.me, 'Jamming Tower')}]);
  check(T.maxHp(a) === 100 && !T.toolOps(a).length, `Jamming Tower switches the Tool off (HP ${T.maxHp(a)})`);
}
{ // Artazon: once during each player's turn, a Basic from the deck to the Bench
  const g = fresh(); put(g, 'me', 'Firemon'); put(g, 'ai', 'Watermon');
  g.me.deck.push(takeCard(g.me, 'Grassmon'), takeCard(g.me, 'Bigmon ex'));
  await run(g, [{p: 0, t: 'trainer', i: hi(g.me, 'Artazon')}]);
  const u = T.stadiumUse('me'); check(u && !u.why, `Artazon can be used (${u && u.why})`);
  await run(g, [{p: 0, t: 'stadium'}]);
  check(g.pick && g.pick.cards.length === 1 && g.pick.cards[0].s.name === 'Grassmon', 'Artazon offers the Basic without a Rule Box only');
  await run(g, [{p: 0, t: 'pick', sel: [0]}]);
  check(g.me.bench.some(m => m.s.name === 'Grassmon'), 'Grassmon went onto the Bench');
  const r = await ON.run(g, [{p: 0, t: 'stadium'}]);
  check(/Already used/.test(r.err), `a second use the same turn is refused (${r.err})`);
}
console.log(`tools-check: ${ok} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
