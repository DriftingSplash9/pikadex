// v105 older attack wordings and GX attacks: set positions played through the same code the Worker and the page use (ON.run). Every attack
// here is a real one, looked up by its text in the card details the site keeps (public/bd), so a text that isn't on a card fails.
//   node tools/test/fx105-check.mjs            (exits 1 on any failure)
//   node tools/test/fx105-check.mjs broken     (test the test: the attack text is spoiled, so it must fail)
import fs from 'fs';
await import(new URL('../../src/battle-env.js', import.meta.url));
await import(new URL('../../public/battle.js', import.meta.url));
const B = globalThis.window.PPBBattle, ON = B.online, T = B._test;
let bad = 0, ok = 0; const check = (c, msg) => { if (c) ok++; else { bad++; console.log('FAIL', msg); } };
const same = t => t.replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim(), DIR = new URL('../../public/bd/', import.meta.url), ALL = new Map();
for (const f of fs.readdirSync(DIR)) for (const c of Object.values(JSON.parse(fs.readFileSync(new URL(f, DIR), 'utf8')).cards)) for (const a of c.attacks || []) if (!ALL.has(same(a.effect || ''))) ALL.set(same(a.effect || ''), a);
const GX = " (You can't use more than 1 GX attack in a game.)", BN = " (Don't apply Weakness and Resistance for Benched Pokémon.)", TX = {};
for (const [k, effect] of Object.entries({
  root: "The Defending Pokémon can't retreat during your opponent's next turn.", drop: 'Discard an Energy attached to this Pokémon.', dropFire: 'Discard a Fire Energy attached to this Pokémon.', self: 'This Pokémon does 30 damage to itself.',
  heads: 'Flip 3 coins. This attack does 30 damage times the number of heads.', rest: "This Pokémon can't attack during your next turn.", tough: "During your opponent's next turn, any damage done to this Pokémon by attacks is reduced by 20 (after applying Weakness and Resistance).",
  smoke: "If the Defending Pokémon tries to attack during your opponent's next turn, your opponent flips a coin. If tails, that attack does nothing.", water: 'This attack does 20 more damage times the amount of Water Energy attached to this Pokémon.',
  aim: "This attack does 20 damage times the amount of Energy attached to this Pokémon to 1 of your opponent's Pokémon." + BN, hand: 'This attack does 10 damage times the number of cards in your hand.', bench: 'This attack does 30 damage times the number of your Benched Pokémon.',
  counters: 'Does 10 more damage for each damage counter on this Pokémon.', stadium: 'Discard any Stadium card in play.', lock: "Choose 1 of your opponent's Active Pokémon's attacks. That Pokémon can't use that attack during your opponent's next turn.",
  ex: "If your opponent's Active Pokémon is a Pokémon-EX, this attack does 60 more damage.", flame: 'You may discard all Fire Energy attached to this Pokémon. If you do, this attack does 80 more damage.', plain50: "This attack does 50 damage to 1 of your opponent's Pokémon. This damage isn't affected by Weakness or Resistance.",
  spread: "Put 3 damage counters on your opponent's Benched Pokémon in any way you like.", two: "Put 2 damage counters on 1 of your opponent's Benched Pokémon.", fetch: 'Search your deck for a Pokémon, reveal it, and put it into your hand. Shuffle your deck afterward.',
  weak: "During your opponent's next turn, any damage done by attacks from the Defending Pokémon is reduced by 30 (before applying Weakness and Resistance).", poison: "Your opponent's Active Pokémon is now Poisoned. Put 3 damage counters instead of 1 on that Pokémon between turns.",
  home: 'Return this Pokémon and all cards attached to it to your hand.', arrive: 'If this Pokémon was on the Bench and became your Active Pokémon this turn, this attack does 60 more damage.', gxPar: "Your opponent's Active Pokémon is now Paralyzed." + GX, gxHeal: 'Heal all damage from this Pokémon.' + GX, gxPut: "Put 10 damage counters on your opponent's Pokémon in any way you like." + GX,
})){ const a = ALL.get(same(effect)); check(a, `${k}: this text is on a card`); if (a) TX[k] = a; }
const mon = (name, type, hp, dmg, more = {}) => ({cat: 'Pokemon', name, hp, types: [type], stage: 'Basic', from: '', suffix: '', trainer: '', energy: '', text: '',
  attacks: [{name: 'Hit', cost: [], damage: String(dmg), effect: ''}], abilities: [], weak: [], resist: [], retreat: 2, ...more});
const stats = {
  'T|1': mon('Plain', 'Fire', 300, 50), 'T|2': mon('Small', 'Water', 60, 30), 'T|3': mon('Leafling', 'Grass', 120, 10), 'T|4': mon('Leafmid', 'Grass', 150, 30, {stage: 'Stage1', from: 'Leafling'}),
  'T|5': mon('Big V', 'Fire', 300, 40, {suffix: 'V'}), 'T|6': mon('Huge VMAX', 'Fire', 330, 40, {suffix: 'VMAX', stage: 'VMAX', from: 'Big V'}), 'T|7': mon('Weakling', 'Grass', 300, 10, {weak: [{type: 'Colorless', value: '×2'}]}),
  'T|8': mon('Twohit', 'Water', 300, 20, {attacks: [{name: 'Tap', cost: [], damage: '20', effect: ''}, {name: 'Slam', cost: [], damage: '90', effect: ''}]}), 'T|9': mon('Zappy', 'Lightning', 100, 20), 'T|10': mon('Kicker', 'Fighting', 100, 0, {attacks: [{name: 'x', cost: [], damage: '20', effect: ''}]}),
  'T|15': mon('Rich-EX', 'Fire', 180, 40, {suffix: 'EX'}), 'T|14': mon('Filler', 'Colorless', 90, 10),
  'T|11': mon('Burmy', 'Colorless', 70, 10), 'T|12': mon('Fatal', 'Fire', 200, 400), 'T|13': mon('Fatal ex', 'Fire', 300, 400, {suffix: 'ex'}),
};
let n = 30; const key = {};
for (const [name, a] of Object.entries(TX)){ key[name] = 'T|' + n; stats['T|' + n++] = mon('U ' + name, 'Colorless', 300, 0, {attacks: [{name, cost: [], damage: String(a.damage), effect: process.argv[2] === 'broken' ? 'Nonsense the app cannot read.' : a.effect}, {name: 'Slash', cost: [], damage: '30', effect: ''}]}); }
stats['T|201'] = {cat: 'Trainer', name: 'Potion', trainer: 'Item', text: 'Heal 30 damage from 1 of your Pokémon.', types: [], attacks: [], abilities: []};
stats['T|202'] = {cat: 'Trainer', name: 'Teacher', trainer: 'Supporter', text: 'Draw 2 cards.', types: [], attacks: [], abilities: []};
stats['T|203'] = {cat: 'Trainer', name: 'Cape', trainer: 'Tool', text: 'The Pokémon this card is attached to gets +50 HP.', types: [], attacks: [], abilities: []};
stats['T|204'] = {cat: 'Trainer', name: 'Field', trainer: 'Stadium', text: 'Each Basic Pokémon in play (both yours and your opponent’s) gets +10 HP.', types: [], attacks: [], abilities: []};
stats['T|205'] = {cat: 'Trainer', name: 'Defiance Band', trainer: 'Tool', text: "If you have more Prize cards remaining than your opponent, the attacks of the Pokémon this card is attached to do 30 more damage to your opponent's Active Pokémon (before applying Weakness and Resistance).", types: [], attacks: [], abilities: []};
stats['T|206'] = {cat: 'Energy', name: 'Odd Energy', energy: 'Special', text: 'This card provides {C} Energy.', types: [], attacks: [], abilities: []};
T.bt.stats = stats; T.bt.g = null;
for (const name of Object.keys(TX)) check(T.attFx(stats[key[name]].attacks[0]).ok, `${name}: the app reads its text`);

const deck = Object.keys(stats).flatMap(k => [k, k, k]).concat(Array(20).fill('T|14'));
function fresh(seed = 11){
  const en = ['Fire', 'Fire', 'Grass', 'Psychic', 'Water', 'Water', 'Lightning', 'Metal', 'Fighting'], spec = {seed, mode: 'full', decks: [{type: 'Fire', cards: deck, energy: en}, {type: 'Water', cards: deck, energy: en}], stats, names: ['A', 'B']};
  const g = ON.begin(spec, 0);
  for (const w of ['me', 'ai']){ const p = g[w]; p.box = [...p.hand, ...p.deck, ...p.prizes]; p.hand = []; p.active = null; p.bench = []; p.prizes = []; p.deck = [];
    for (let i = 0; i < 4; i++) p.prizes.push(get(p, 'Filler')); for (let i = 0; i < 6; i++) p.deck.push(get(p, 'Filler')); }
  g.phase = 'play'; g.turn = 5; g.who = 'me'; g.first = 'ai'; return g;
}
const nm = c => c.s ? c.s.name : c.t + ' Energy';
function get(p, name){ const i = p.box.findIndex(c => nm(c) === name); if (i < 0) throw new Error('no ' + name); return p.box.splice(i, 1)[0]; }
const put = (g, w, name, where = 'active') => { const c = get(g[w], name); c.inPlay = 1; if (where === 'active') g[w].active = c; else g[w].bench.push(c); return c; };
const give = (g, w, ...names) => { for (const x of names) g[w].hand.push(get(g[w], x)); };
const toss = (g, w, ...names) => { for (const x of names) g[w].discard.push(get(g[w], x)); };
const stad = (g, w = 'ai') => { g.stadium = {c: get(g[w], 'Field'), w}; };
const hi = (g, w, name) => g[w].hand.findIndex(c => nm(c) === name);
const run = async (g, moves) => { const r = await ON.run(g, moves); if (r.err) console.log('  (move refused:', r.err + ')'); return r; };
const P = w => w === 'me' ? 0 : 1;
const attack = (g, i = 0, w = 'me') => run(g, [{p: P(w), t: 'attack', i}]);
const refused = async (g, m) => !!(await ON.run(g, [m])).err;
const pick = (g, sel) => g.pick ? run(g, [{p: P(g.pick.side), t: 'pick', sel}]) : check(false, 'a pick was expected');
const aim = (g, m) => g.need ? run(g, [{p: P(g.need.side), t: 'target', uid: m.uid}]) : check(false, 'a target was expected');
const eq = (a, b, msg) => check(a === b, `${msg} (got ${a}, want ${b})`);
const T1 = async (name, f) => { try { await f(); } catch (e) { check(false, `${name}: ${e.message}`); } };
// a new position: the Pokémon with that attack against another
const vs = (name, foe = 'Plain', seed) => { const g = fresh(seed), a = put(g, 'me', 'U ' + name), d = put(g, 'ai', foe); return {g, a, d}; };
// the damage an attack does, after `set` changes the position
const hits = async (name, want, msg, set = () => {}, foe = 'Plain') => T1(name, async () => { const x = vs(name, foe); set(x.g, x.a, x.d); await attack(x.g); eq(x.d.dmg, want, `${name}: ${msg}`); });
// every result over 40 seeds (for coins)
const outs = async (name, want, msg, set, look, foe = 'Plain') => T1(name, async () => { const got = new Set(); for (let s = 1; s <= 40; s++){ const x = vs(name, foe, s * 97); set(x.g, x.a, x.d); await attack(x.g); got.add(look(x.g, x.a, x.d)); } eq([...got].map(String).sort().join(' | '), want.map(String).sort().join(' | '), `${name}: ${msg}`); });
const E = (m, ...t) => m.en.push(...t), nop = () => {};

const base = k => parseInt(TX[k].damage, 10) || 0;
/* the turn after */
await T1('root', async () => { const {g} = vs('root'); put(g, 'ai', 'Small', 'bench'); E(g.ai.active, 'Fire', 'Fire'); await attack(g); check(await refused(g, {p: 1, t: 'retreat', uid: g.ai.bench[0].uid}), 'root: no retreat on their turn'); await attack(g, 0, 'ai'); check(g.who === 'me', 'root: but it can attack'); });
await T1('rest', async () => { const {g} = vs('rest'); await attack(g); await attack(g, 0, 'ai'); check(await refused(g, {p: 0, t: 'attack', i: 0}) && await refused(g, {p: 0, t: 'attack', i: 1}), 'rest: no attack the next turn'); });
await T1('tough', async () => { const {g, a} = vs('tough'); await attack(g); await attack(g, 0, 'ai'); eq(a.dmg, 30, 'tough: 50 becomes 30'); });
await T1('weak', async () => { const {g, a} = vs('weak'); await attack(g); await attack(g, 0, 'ai'); eq(a.dmg, 20, 'weak: 50 becomes 20'); });
await T1('smoke', async () => { const got = new Set(); for (let s = 1; s <= 40; s++){ const {g, a} = vs('smoke', 'Plain', s * 97); await attack(g); await attack(g, 0, 'ai'); got.add(a.dmg); } eq([...got].sort().join(), '0,50', 'smoke: a coin decides'); });
await T1('lock', async () => { const {g} = vs('lock', 'Twohit'); await attack(g); await pick(g, [1]); check(await refused(g, {p: 1, t: 'attack', i: 1}), 'lock: not that attack'); check(!(await attack(g, 0, 'ai')).err, 'lock: the other one still works'); });
await T1('poison', async () => { const {g, d} = vs('poison'); await attack(g); eq(d.dmg, base('poison') + 30, 'poison: 3 counters between turns'); });
/* what it costs */
await T1('drop', async () => { const {g, a} = vs('drop'); E(a, 'Fire', 'Water'); await attack(g); eq(a.en.length, 1, 'drop: one Energy gone'); });
await T1('dropFire', async () => { const {g, a} = vs('dropFire'); E(a, 'Fire', 'Water'); await attack(g); eq(a.en.join(), 'Water', 'dropFire: the Fire one'); });
await T1('self', async () => { const {g, a} = vs('self'); await attack(g); eq(a.dmg, 30, 'self: hurts itself'); });
await T1('home', async () => { const {g, a} = vs('home'); const b = put(g, 'me', 'Small', 'bench'); await attack(g); if (g.need) await aim(g, b); check(g.me.active && g.me.active.uid === b.uid && g.me.hand.some(c => c.uid === a.uid), 'home: back in the hand'); });
await T1('flame', async () => { const x = vs('flame'); E(x.a, 'Water'); await attack(x.g); check(!x.g.pick, 'flame: nothing to ask without Fire Energy'); eq(x.d.dmg, base('flame'), 'flame: and no extra damage'); const y = vs('flame'); E(y.a, 'Fire', 'Water', 'Fire'); await attack(y.g); await pick(y.g, [0]); eq(y.d.dmg + '/' + y.a.en.join(), base('flame') + 80 + '/Water', 'flame: 80 more for all the Fire Energy'); });
/* what it counts */
await outs('heads', [0, 30, 60, 90], '30 for each heads', nop, (g, a, d) => d.dmg);
await T1('water', async () => { const {g, a, d} = vs('water'); E(a, 'Water', 'Fire', 'Water'); await attack(g); eq(d.dmg, base('water') + 40, 'water: only Water Energy counts'); });
await T1('hand', async () => { const {g, d} = vs('hand'); give(g, 'me', 'Potion', 'Potion', 'Teacher'); await attack(g); eq(d.dmg, 30, 'hand: 10 a card'); });
await T1('bench', async () => { const {g, d} = vs('bench'); put(g, 'me', 'Small', 'bench'); put(g, 'me', 'Zappy', 'bench'); await attack(g); eq(d.dmg, 60, 'bench: 30 each'); });
await T1('counters', async () => { const {g, a, d} = vs('counters'); a.dmg = 40; await attack(g); eq(d.dmg, base('counters') + 40, 'counters: 10 for each'); });
await T1('ex', async () => { const x = vs('ex', 'Rich-EX'); await attack(x.g); eq(x.d.dmg, base('ex') + 60, 'ex: 60 more'); const y = vs('ex', 'Fatal ex'); await attack(y.g); eq(y.d.dmg, base('ex'), 'ex: a newer ex isn’t an EX'); });
await T1('arrive', async () => { const x = vs('arrive'); await attack(x.g); eq(x.d.dmg, base('arrive'), 'arrive: it was already there'); const y = vs('arrive'); y.a.movedIn = y.g.turn; await attack(y.g); eq(y.d.dmg, base('arrive') + 60, 'arrive: it came in this turn'); });
/* damage where you want it */
await T1('aim', async () => { const {g, a} = vs('aim'); E(a, 'Fire', 'Fire'); const b = put(g, 'ai', 'Plain', 'bench'); await attack(g); await aim(g, b); eq(b.dmg, 40, 'aim: 20 for each Energy, on the Bench'); });
await T1('plain50', async () => { const {g, d} = vs('plain50', 'Weakling'); put(g, 'ai', 'Plain', 'bench'); await attack(g); await aim(g, d); eq(d.dmg, 50, 'plain50: no Weakness'); });
await T1('two', async () => { const {g, d} = vs('two'); const b = put(g, 'ai', 'Plain', 'bench'); await attack(g); if (g.need){ check(!g.need.uids.has(d.uid), 'two: not the Active one'); await aim(g, b); } eq(b.dmg + '/' + d.dmg, '20/' + base('two'), 'two: on the Bench'); });
await T1('spread', async () => { const {g} = vs('spread'); const b = put(g, 'ai', 'Plain', 'bench'), c = put(g, 'ai', 'Fatal', 'bench'); await attack(g); await aim(g, b); await pick(g, [1]); if (g.need) await aim(g, c); eq(b.dmg + '/' + c.dmg, '20/10', 'spread: 2 on one, 1 on the other'); });
/* cards */
await T1('stadium', async () => { const {g} = vs('stadium'); stad(g); await attack(g); check(!g.stadium, 'stadium: gone'); });
await T1('fetch', async () => { const {g} = vs('fetch'); g.me.deck.push(get(g.me, 'Potion')); await attack(g); check(g.pick.cards.length === 6, 'fetch: only Pokémon'); await pick(g, [0]); eq(g.me.hand.length, 1, 'fetch: one in hand'); });
/* GX attacks: one a game, each side its own */
await T1('gx', async () => { const {g, a} = vs('gxPar', 'U gxHeal'); g.ai.active.dmg = 0; await attack(g); check(g.me.gx && !g.ai.gx, 'gx: mine is used, theirs isn’t'); check(g.ai.active.cond.rot === 'par', 'gx: Paralyzed'); g.who = 'me'; g.turn = 7; check(await refused(g, {p: 0, t: 'attack', i: 0}), 'gx: not twice'); check(!(await attack(g, 1)).err, 'gx: its other attack still works');
  g.ai.active.cond = {}; g.ai.active.dmg = 50; g.who = 'ai'; g.turn = 8; await attack(g, 0, 'ai'); check(g.ai.gx && g.ai.active.dmg === 0, 'gx: they can still use theirs'); check(!g.me.vstar, 'gx: the VSTAR Power is separate'); });
await T1('gxPut', async () => { const {g, d} = vs('gxPut'); await attack(g); await aim(g, d); eq(d.dmg, base('gxPut') + 100, 'gxPut: all on the only one there is'); });
/* a match that began before v105 keeps its old readings */
await T1('rules version', async () => { const {g, a} = vs('root'); check(T.attFx(a.s.attacks[0]).ok, 'a new match reads root'); g.rv = 104; T.bt.g = g; check(!T.attFx({...a.s.attacks[0]}).ok, 'a v104 match does not'); T.bt.g = null; });
console.log(`fx105-check: ${ok} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
