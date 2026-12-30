// v97 the harder attack effects: set positions played through the same code the Worker and the page use (ON.run), with the real
// attack text (TCGdex, kept in fx97-texts.json). Also: an online match that began before v97 keeps its old readings.
//   node tools/test/fx97-check.mjs            (exits 1 on any failure)
//   node tools/test/fx97-check.mjs broken     (test the test: the attack text is spoiled, so it must fail)
import fs from 'fs';
await import(new URL('../../src/battle-env.js', import.meta.url));
await import(new URL('../../public/battle.js', import.meta.url));
const B = globalThis.window.PPBBattle, ON = B.online, T = B._test;
let bad = 0, ok = 0; const check = (c, msg) => { if (c) ok++; else { bad++; console.log('FAIL', msg); } };
const TX = JSON.parse(fs.readFileSync(new URL('./fx97-texts.json', import.meta.url), 'utf8'));
const mon = (name, type, hp, dmg, more = {}) => ({cat: 'Pokemon', name, hp, types: [type], stage: 'Basic', from: '', suffix: '', trainer: '', energy: '', text: '',
  attacks: [{name: 'Hit', cost: [], damage: String(dmg), effect: ''}], abilities: [], weak: [], resist: [], retreat: 2, ...more});
const stats = {
  'T|1': mon('Plain', 'Fire', 300, 50), 'T|2': mon('Small', 'Water', 60, 30), 'T|3': mon('Leafling', 'Grass', 120, 10), 'T|4': mon('Leafmid', 'Grass', 150, 30, {stage: 'Stage1', from: 'Leafling'}),
  'T|5': mon('Big V', 'Fire', 300, 40, {suffix: 'V'}), 'T|6': mon('Huge VMAX', 'Fire', 330, 40, {suffix: 'VMAX', stage: 'VMAX', from: 'Big V'}), 'T|7': mon('Weakling', 'Grass', 300, 10, {weak: [{type: 'Colorless', value: '×2'}]}),
  'T|8': mon('Twohit', 'Water', 300, 20, {attacks: [{name: 'Tap', cost: [], damage: '20', effect: ''}, {name: 'Slam', cost: [], damage: '90', effect: ''}]}), 'T|9': mon('Zappy', 'Lightning', 100, 20), 'T|10': mon('Kicker', 'Fighting', 100, 0, {attacks: [{name: 'x', cost: [], damage: '20', effect: ''}]}),
  'T|14': mon('Filler', 'Colorless', 90, 10),
  'T|11': mon('Burmy', 'Colorless', 70, 10), 'T|12': mon('Fatal', 'Fire', 200, 400), 'T|13': mon('Fatal ex', 'Fire', 300, 400, {suffix: 'ex'}),
};
let n = 30; const key = {};
for (const [name, a] of Object.entries(TX)){ key[name] = 'T|' + n; const cost = ['Daruma Headbutt', 'Power Press'].includes(name) ? a.cost : [];
  stats['T|' + n++] = mon('U ' + name, 'Colorless', 300, 0, {attacks: [{name, cost, damage: String(a.damage), effect: process.argv[2] === 'broken' ? 'Nonsense the app cannot read.' : a.effect}, {name: 'Slash', cost: [], damage: '30', effect: ''}], ...(name === 'Raid' ? {stage: 'Stage1', from: 'Burmy'} : {})}); }
stats['T|201'] = {cat: 'Trainer', name: 'Potion', trainer: 'Item', text: 'Heal 30 damage from 1 of your Pokémon.', types: [], attacks: [], abilities: []};
stats['T|202'] = {cat: 'Trainer', name: 'Teacher', trainer: 'Supporter', text: 'Draw 2 cards.', types: [], attacks: [], abilities: []};
stats['T|203'] = {cat: 'Trainer', name: 'Cape', trainer: 'Tool', text: 'The Pokémon this card is attached to gets +50 HP.', types: [], attacks: [], abilities: []};
stats['T|204'] = {cat: 'Trainer', name: 'Field', trainer: 'Stadium', text: 'Each Basic Pokémon in play (both yours and your opponent’s) gets +10 HP.', types: [], attacks: [], abilities: []};
stats['T|205'] = {cat: 'Trainer', name: 'Defiance Band', trainer: 'Tool', text: "If you have more Prize cards remaining than your opponent, the attacks of the Pokémon this card is attached to do 30 more damage to your opponent's Active Pokémon (before applying Weakness and Resistance).", types: [], attacks: [], abilities: []};
stats['T|206'] = {cat: 'Energy', name: 'Odd Energy', energy: 'Special', text: 'This card provides {C} Energy.', types: [], attacks: [], abilities: []};
T.bt.stats = stats; T.bt.g = null;
for (const name of Object.keys(TX)) check(T.attFx(stats[key[name]].attacks[0]).ok, `${name}: the app reads its text`);
check(T.trFx(stats['T|205']), 'Defiance Band: the app reads its text');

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

/* what an attack counts */
await hits('Shadowy Knot', 60, '30 for each Colorless in the Retreat Cost');
await hits('Verdant Storm', 180, 'Energy on all the other side’s Pokémon', (g, a, d) => { E(d, 'Fire'); E(put(g, 'ai', 'Small', 'bench'), 'Water', 'Water'); });
await hits('Energy Burst', 90, 'Energy on both Active Pokémon', (g, a, d) => { E(a, 'Fire', 'Fire'); E(d, 'Fire'); E(put(g, 'me', 'Small', 'bench'), 'Water'); });
await hits('Worst Gift', 50, 'damage counters on all the other side', (g, a, d) => { put(g, 'ai', 'Small', 'bench').dmg = 50; });
await hits('Big Hammer', 90, 'cards in hand', g => give(g, 'me', 'Potion', 'Potion', 'Fire Energy'));
await hits('Spirited Rushdown', 120, 'Prize cards taken');
await hits("Steamin' Mad Strike", 50, 'only hurt Benched Pokémon count', g => { put(g, 'me', 'Small', 'bench').dmg = 10; put(g, 'me', 'Zappy', 'bench'); });
await hits('Derisive Roasting', 190, 'each Special Condition, and 10 from Poison', (g, a, d) => { d.cond.psn = true; d.cond.rot = 'cnf'; });
/* what it asks */
await hits('Prize Count', 160, 'behind on Prize cards', g => g.ai.prizes.pop()); await hits('Prize Count', 80, 'not behind');
await hits('Vengeful Kick', 90, 'a hurt Benched Pokémon', g => { put(g, 'me', 'Small', 'bench').dmg = 10; }); await hits('Vengeful Kick', 30, 'nobody hurt', g => put(g, 'me', 'Small', 'bench'));
await hits('Chain-Crazed', 260, 'this one is Poisoned', (g, a) => { a.cond.psn = true; });
await hits('Shocking Web', 130, 'with a Lightning Energy', (g, a) => E(a, 'Lightning')); await hits('Shocking Web', 50, 'not with Fire', (g, a) => E(a, 'Fire'));
await hits('Power Press', 160, '2 extra Energy', (g, a) => E(a, ...TX['Power Press'].cost.map(t => t === 'Colorless' ? 'Fire' : t), 'Fire', 'Fire')); await hits('Power Press', 80, 'just the cost', (g, a) => E(a, ...TX['Power Press'].cost.map(t => t === 'Colorless' ? 'Fire' : t), 'Fire'));
await hits('V Bullet', 60, 'against a V', nop, 'Big V'); await hits('V Bullet', 60, 'against a VMAX, which is a Pokémon V too (v134)', nop, 'Huge VMAX'); await hits('V Bullet', 10, 'not against a Pokémon without V');
await hits('Gale Slash', 200, 'no damage on it'); await hits('Gale Slash', 50, 'with damage on it', (g, a) => { a.dmg = 10; });
await hits('Wide Wing', 120, 'more cards in hand', g => give(g, 'me', 'Potion')); await hits('Wide Wing', 40, 'the same number');
await hits('Hangry Tackle', 110, 'no cards in hand');
await hits('Welcoming Tail', 40, '4 Prize cards left'); await hits('Welcoming Tail', 240, 'exactly 6', g => { g.me.prizes.push(get(g.me, 'Filler'), get(g.me, 'Filler')); });
await hits('Blow Through', 120, 'a Stadium in play', g => stad(g)); await hits('Blow Through', 60, 'no Stadium');
await T1('Buddy Bolt', async () => { const {g, d} = vs('Buddy Bolt'); give(g, 'me', 'Teacher'); await run(g, [{p: 0, t: 'trainer', i: 0}]); await attack(g); eq(d.dmg, 60, 'Buddy Bolt: after a Supporter'); });
await T1('Swelling Pulse', async () => { const {g, a, d} = vs('Swelling Pulse'); a.dmg = 50; give(g, 'me', 'Potion'); await run(g, [{p: 0, t: 'trainer', i: 0}]); if (g.need) await aim(g, a); await attack(g); eq(d.dmg, 200, 'Swelling Pulse: healed this turn'); });
await T1('First Impression', async () => { const g = fresh(), b = put(g, 'me', 'U First Impression', 'bench'), a = put(g, 'me', 'Small'), d = put(g, 'ai', 'Plain'); E(a, 'Water', 'Water'); await run(g, [{p: 0, t: 'retreat', bi: 0}]); eq(g.me.active && g.me.active.uid, b.uid, 'First Impression came in from the Bench'); await attack(g); eq(d.dmg, 110, 'First Impression: moved in this turn'); });
await hits('Justice Kick', 0, 'did not move in, so nothing');
await T1('Avenging Edge', async () => { const g = fresh(); put(g, 'me', 'Small'); const b = put(g, 'me', 'U Avenging Edge', 'bench'), d = put(g, 'ai', 'Fatal'); g.who = 'ai'; await attack(g, 0, 'ai'); if (g.need) await aim(g, b); eq(nm(g.me.active), 'U Avenging Edge', 'it came in'); await attack(g); eq(d.dmg, 160, 'Avenging Edge: after a Knock Out last turn'); });
await hits('Avenging Edge', 100, 'nobody was Knocked Out');
await T1('Raid', async () => { const g = fresh(), b = put(g, 'me', 'Burmy'), d = put(g, 'ai', 'Plain'); give(g, 'me', 'U Raid'); await run(g, [{p: 0, t: 'evolve', i: 0, uid: b.uid}]); await attack(g); eq(d.dmg, 120, 'Raid: evolved from Burmy this turn'); });
await hits('Seventh Kick', 0, 'not 7 cards'); await hits('Seventh Kick', 150, 'exactly 7 cards', g => give(g, 'me', 'Potion', 'Potion', 'Potion', 'Fire Energy', 'Fire Energy', 'Water Energy', 'Water Energy'));
await hits('Roasting Burn', 0, 'not Burned'); await hits('Roasting Burn', 130, 'Burned: 110 and 20 at the checkup', (g, a, d) => { d.cond.brn = true; });
await T1('Scorching Horn', async () => { const {g, a, d} = vs('Scorching Horn'); E(a, 'Fire'); await attack(g); check(d.dmg === 180 || d.dmg === 160, `Scorching Horn: 160, then Burned (got ${d.dmg})`); });
await T1('Heart-Stopping Kiss', async () => { const {g, d} = vs('Heart-Stopping Kiss'); put(g, 'ai', 'Small', 'bench'); d.cond.rot = 'slp'; await attack(g); eq(g.me.prizes.length, 3, 'Heart-Stopping Kiss: an Asleep Pokémon is Knocked Out'); });
await T1('Heart-Stopping Kiss', async () => { const {g, d} = vs('Heart-Stopping Kiss'); await attack(g); eq(d.dmg, 0, 'and an awake one is not'); });
await T1('Field Crush', async () => { const {g} = vs('Field Crush'); stad(g, 'me'); await attack(g); check(!!g.stadium, 'Field Crush leaves your own Stadium'); const h = vs('Field Crush').g; stad(h, 'ai'); await attack(h); check(!h.stadium, 'Field Crush discards theirs'); });
await T1('Psyspear', async () => { const {g, a, d} = vs('Psyspear'); const b = put(g, 'ai', 'Plain', 'bench'); E(a, 'Fire', 'Fire', 'Fire', 'Fire', 'Fire'); await attack(g); if (g.need) await aim(g, b); eq(b.dmg, T.attFx(TX.Psyspear).ops.find(o => o.k === 'when').then[0].n, 'Psyspear: the Bench too, with extra Energy'); });
/* coins */
await outs('Searing Flame', ['30-false', '50-true', '50-false'], 'Burned on heads only (a coin at the checkup can end it)', nop, (g, a, d) => d.dmg + '-' + !!d.cond.brn);
await outs('Bright Flame', [0, 2], 'discards 2 on tails', (g, a) => E(a, 'Fire', 'Fire'), (g, a) => a.en.length);
await outs('Burning Licks', [0, 1, 2], 'one Energy off for each heads', (g, a, d) => E(d, 'Fire', 'Fire'), (g, a, d) => d.en.length);
await outs('Allergy Storm', ['sup', 'item'], 'one lock or the other', nop, g => g.ai.supLock === 6 ? 'sup' : 'item');
await outs('Timber Cleave', [3, 4], 'both heads is a Knock Out', g => put(g, 'ai', 'Small', 'bench'), g => g.me.prizes.length);
await outs('Expert Splasher', [10, 30], '20 more on two heads', nop, (g, a, d) => d.dmg);
await outs('Magical Leaf', ['30/50', '60/20'], 'more damage and a heal together', (g, a) => { a.dmg = 50; }, (g, a, d) => d.dmg + '/' + a.dmg);
await outs('Powerful Dance', [0, 90, 180], 'a coin for each Energy', (g, a) => E(a, 'Fire', 'Fire'), (g, a, d) => d.dmg);
/* copying, costs, first turn */
await T1('Nine-Tailed Shapeshifter', async () => { const {g, d} = vs('Nine-Tailed Shapeshifter', 'Twohit'); await attack(g); check(g.pick && (g.pick.names || []).join().includes('Slam'), 'the copy names each attack'); await pick(g, [1]); eq(d.dmg, 90, 'Nine-Tailed Shapeshifter: Slam copied'); });
await T1('Daruma Headbutt', async () => { const {g, a} = vs('Daruma Headbutt'); E(a, 'Water'); check(!T.canPay(a.s.attacks[0], a), 'Daruma Headbutt: the full cost with no damage'); a.dmg = 10; check(T.canPay(a.s.attacks[0], a), 'and one Water when hurt'); });
await T1('Fast Flight', async () => { const {g} = vs('Fast Flight'); g.turn = 1; g.first = 'me'; g.me.deck.push(...[1, 2, 3].map(() => get(g.me, 'Filler'))); check(!(await refused(g, {p: 0, t: 'attack', i: 0})), 'Fast Flight on the first turn'); eq(g.me.hand.length, 6, 'and 6 cards'); const h = vs('Fast Flight').g; h.turn = 1; check(await refused(h, {p: 0, t: 'attack', i: 1}), 'other attacks still can’t'); });
await T1('Submerge Silently', async () => { const {g} = vs('Submerge Silently'); check(await refused(g, {p: 0, t: 'attack', i: 0}), 'Submerge Silently: not on turn 5'); g.turn = 2; check(!(await refused(g, {p: 0, t: 'attack', i: 0})), 'on turn 2'); });
await T1('Star Blaze', async () => { const {g, a, d} = vs('Star Blaze', 'Huge VMAX'); E(a, 'Fire', 'Fire'); await attack(g); eq(d.dmg, 320, 'Star Blaze'); check(g.me.vstar, 'uses up the VSTAR Power'); g.who = 'me'; g.turn = 7; check(await refused(g, {p: 0, t: 'attack', i: 0}), 'so not twice'); });
/* other Pokémon */
await T1('Split Bomb', async () => { const {g, d} = vs('Split Bomb'); const b = put(g, 'ai', 'Zappy', 'bench'), c = put(g, 'ai', 'Twohit', 'bench'); await attack(g); await aim(g, b); await aim(g, c); eq([d.dmg, b.dmg, c.dmg].join(), '0,50,50', 'Split Bomb: 50 to each of two'); });
await T1('Stealthy Slash', async () => { const {g} = vs('Stealthy Slash'); const b = put(g, 'ai', 'Twohit', 'bench'); b.dmg = 40; await attack(g); await aim(g, b); eq(b.dmg, 160, 'Stealthy Slash: 30 for each counter on it'); });
await T1('Overhead Throw', async () => { const {g, d} = vs('Overhead Throw'); const b = put(g, 'me', 'Twohit', 'bench'); await attack(g); if (g.need) await aim(g, b); eq(d.dmg + '/' + b.dmg, '120/30', 'Overhead Throw: your own Bench too'); });
await T1('Vanguard Punch', async () => { const {g, a} = vs('Vanguard Punch'); a.dmg = 30; await attack(g); eq(a.dmg, 60, 'Vanguard Punch: 10 for each counter'); });
await T1('Drag Off', async () => { const {g, d} = vs('Drag Off'); const b = put(g, 'ai', 'Twohit', 'bench'); await attack(g); if (g.need) await aim(g, b); eq(g.ai.active.uid, b.uid, 'Drag Off brings it in'); eq(b.dmg + '/' + d.dmg, '20/0', 'and hits the new one'); });
/* damage counters */
await T1('Icicle Sole', async () => { const {g, d} = vs('Icicle Sole'); await attack(g); if (g.need) await aim(g, d); eq(300 - d.dmg, 30, 'Icicle Sole: 30 HP left'); });
await T1('Eerie Voice', async () => { const {g, d} = vs('Eerie Voice'); const b = put(g, 'ai', 'Zappy', 'bench'); await attack(g); eq(d.dmg + b.dmg, 40, 'Eerie Voice: 2 on each'); });
await T1('Snow Coating', async () => { const {g, d} = vs('Snow Coating'); d.dmg = 60; const b = put(g, 'ai', 'Zappy', 'bench'); b.dmg = 20; await attack(g); eq(d.dmg + '/' + b.dmg, '120/40', 'Snow Coating doubles them'); });
await T1('Nine-Tailed Transfer', async () => { const {g, d} = vs('Nine-Tailed Transfer'); const b = put(g, 'me', 'Zappy', 'bench'); b.dmg = 70; await attack(g); if (g.need) await aim(g, b); eq(d.dmg + '/' + b.dmg, '70/0', 'Nine-Tailed Transfer'); });
await hits('Powerful Hand', 60, '2 counters for each card', g => give(g, 'me', 'Potion', 'Potion', 'Teacher')); await hits('Dripping Grudge', 20, '1 for each Pokémon in the discard pile', g => toss(g, 'me', 'Small', 'Zappy', 'Potion'));
await T1('Poison Fang', async () => { const {g, d} = vs('Poison Fang'); await attack(g); eq(d.dmg, 140, 'Poison Fang: 120, then 2 counters'); });
/* the next turn */
await T1('Swords Dance', async () => { const {g, d} = vs('Swords Dance'); await attack(g); d.dmg = 0; await attack(g, 0, 'ai'); await attack(g, 1); eq(d.dmg, 100, 'Swords Dance: Slash does 70 more'); await attack(g, 0, 'ai'); d.dmg = 0; await attack(g, 1); eq(d.dmg, 30, 'for one turn'); });
await T1('Screech', async () => { const {g, d} = vs('Screech'); await attack(g); await attack(g, 0, 'ai'); await attack(g, 1); eq(d.dmg, 80, 'Screech: 50 more next turn'); });
await T1('Slow-Acting Syncope', async () => { const {g} = vs('Slow-Acting Syncope'); const b = put(g, 'ai', 'Small', 'bench'); await attack(g); eq(g.me.prizes.length, 4, 'not at once'); await attack(g, 0, 'ai'); if (g.need) await aim(g, b); eq(g.me.prizes.length, 3, 'Slow-Acting Syncope: Knocked Out at the end of their turn'); });
await T1('Amazing Shield', async () => { const {g, a} = vs('Amazing Shield', 'Huge VMAX'); await attack(g); await attack(g, 0, 'ai'); eq(a.dmg, 0, 'Amazing Shield: nothing from a VMAX'); const h = vs('Amazing Shield'); await attack(h.g); await attack(h.g, 0, 'ai'); eq(h.a.dmg, 50, 'and all of it from others'); });
await T1('Crag Bash', async () => { const {g, a} = vs('Crag Bash', 'Huge VMAX'); await attack(g); await attack(g, 0, 'ai'); eq(a.dmg, 0, 'Crag Bash: 100 less from an Evolution'); });
await T1('Threatening Pattern', async () => { const {g, d} = vs('Threatening Pattern'); give(g, 'ai', 'Fire Energy'); await attack(g); check(await refused(g, {p: 1, t: 'attach', i: hi(g, 'ai', 'Fire Energy'), uid: d.uid}), 'Threatening Pattern: no Energy on it'); });
await T1('Queenly Heel', async () => { const {g, d} = vs('Queenly Heel', 'Leafling'); give(g, 'ai', 'Leafmid'); await attack(g); check(await refused(g, {p: 1, t: 'evolve', i: hi(g, 'ai', 'Leafmid'), uid: d.uid}), 'Queenly Heel: it can’t evolve'); });
await T1('Apply Oil', async () => { const got = new Set(); for (let s = 1; s < 30; s++){ const {g, a} = vs('Apply Oil', 'Plain', s * 31); await attack(g); await attack(g, 0, 'ai'); got.add(a.dmg); eq(g.who, 'me', 'the turn passed'); } eq([...got].sort().join(), '0,50', 'Apply Oil: a coin decides the attack'); });
await T1('Gummy Press', async () => { const {g, d} = vs('Gummy Press'); const b = put(g, 'ai', 'Small', 'bench'); E(d, 'Fire', 'Fire'); await attack(g); check(await refused(g, {p: 1, t: 'retreat', bi: 0}), 'Gummy Press: 2 Energy isn’t enough to retreat'); });
await T1('Shaky Wave', async () => { const {g, d} = vs('Shaky Wave'); await attack(g); check(!T.canPay(d.s.attacks[0], d), 'Shaky Wave: attacks cost 1 more'); });
await T1('Scorching Heater', async () => { const {g, d} = vs('Scorching Heater'); await attack(g); await attack(g, 0, 'ai'); eq(d.dmg, 60, 'Scorching Heater hits back'); });
await T1('Head Crack', async () => { const {g} = vs('Head Crack', 'Twohit'); await attack(g); await pick(g, [1]); check(await refused(g, {p: 1, t: 'attack', i: 1}), 'Head Crack: not that attack'); check(!(await refused(g, {p: 1, t: 'attack', i: 0})), 'the other is fine'); });
await T1('Juggernaut Horn', async () => { const {g, d} = vs('Juggernaut Horn'); g.who = 'ai'; await attack(g, 0, 'ai'); await attack(g); eq(d.dmg, 150, 'Juggernaut Horn: 100 + the 50 it took'); });
/* leaving play, evolving, Energy */
await T1('Fade Out', async () => { const {g, a} = vs('Fade Out'); const b = put(g, 'me', 'Small', 'bench'); E(a, 'Fire'); await attack(g); if (g.need) await aim(g, b); eq(g.me.active && nm(g.me.active), 'Small', 'Fade Out: somebody else is Active'); check(hi(g, 'me', 'U Fade Out') >= 0 && hi(g, 'me', 'Fire Energy') >= 0, 'and its cards are in the hand'); });
await T1('Jumping Shot', async () => { const {g} = vs('Jumping Shot'); const b = put(g, 'me', 'Small', 'bench'), n0 = g.me.deck.length; await attack(g); if (g.need) await aim(g, b); eq(g.me.deck.length, n0 + 1, 'Jumping Shot: into the deck'); });
await T1('Ascension', async () => { const g = fresh(), a = put(g, 'me', 'U Ascension'); put(g, 'ai', 'Plain'); const up = get(g.me, 'Leafmid'); up.s = {...up.s, from: 'U Ascension'}; g.me.deck.push(up); await attack(g); if (g.pick) await pick(g, [0]); eq(nm(g.me.active), 'Leafmid', 'Ascension: evolved from the deck'); });
await T1('Cellular Evolution', async () => { const {g} = vs('Cellular Evolution'); const b = put(g, 'me', 'Leafling', 'bench'); g.me.deck.push(get(g.me, 'Leafmid')); await attack(g); if (g.need) await aim(g, b); if (g.pick) await pick(g, [0]); eq(nm(g.me.bench[0]), 'Leafmid', 'Cellular Evolution'); });
await T1('Evo-Powder', async () => { const {g} = vs('Evo-Powder'); put(g, 'me', 'Leafling', 'bench'); put(g, 'me', 'Leafling', 'bench'); g.me.deck.push(get(g.me, 'Leafmid'), get(g.me, 'Leafmid')); await attack(g); await pick(g, [0, 1]); for (let j = 0; j < 4 && (g.pick || g.need); j++) g.pick ? await pick(g, [0]) : await aim(g, g.me.bench.find(m => nm(m) === 'Leafling')); eq(g.me.bench.map(nm).join(), 'Leafmid,Leafmid', 'Evo-Powder: each of them'); });
await T1('Jet Cyclone', async () => { const {g, a} = vs('Jet Cyclone'); const b = put(g, 'me', 'Small', 'bench'); E(a, 'Fire', 'Fire', 'Fire', 'Fire'); await attack(g); if (g.need) await aim(g, b); eq(a.en.length + '/' + b.en.length, '1/3', 'Jet Cyclone: 3 Energy to one'); });
await T1('Clinging Spore', async () => { const {g} = vs('Clinging Spore'); const b = put(g, 'me', 'Small', 'bench'); give(g, 'me', 'Fire Energy', 'Grass Energy'); await attack(g); if (g.pick) await pick(g, [0]); if (g.need) await aim(g, b); eq(b.en.join(), 'Grass', 'Clinging Spore: only Grass'); });
await T1('Steam Crush', async () => { const {g, d} = vs('Steam Crush'); E(d, 'Fire', 'Fire', 'Fire'); await attack(g); eq(d.en.length, 1, 'Steam Crush: 2 off'); });
await T1('Tentacular Return', async () => { const {g, d} = vs('Tentacular Return'); E(d, 'Fire'); await attack(g); check(!d.en.length && hi(g, 'ai', 'Fire Energy') >= 0, 'Tentacular Return: back to the hand'); });
await T1('Eerie Tentacles', async () => { const {g, d} = vs('Eerie Tentacles'); const b = put(g, 'ai', 'Small', 'bench'); E(d, 'Fire'); await attack(g); if (g.need) await aim(g, b); eq(d.en.length + '/' + b.en.length, '0/1', 'Eerie Tentacles'); });
await T1('Volt Switch', async () => { const {g} = vs('Volt Switch'); put(g, 'me', 'Small', 'bench'); const b = put(g, 'me', 'Zappy', 'bench'); await attack(g); if (g.need){ eq(g.need.uids.size, 1, 'Volt Switch: only a Lightning Pokémon'); await aim(g, b); } eq(nm(g.me.active), 'Zappy', 'Volt Switch'); });
/* paying for more */
await T1('Superpower', async () => { const {g, a, d} = vs('Superpower'); await attack(g); await pick(g, [0]); eq(d.dmg + '/' + a.dmg, '80/30', 'Superpower: 30 more, 30 back'); const h = vs('Superpower'); await attack(h.g); await pick(h.g, []); eq(h.d.dmg + '/' + h.a.dmg, '50/0', 'or not'); });
await T1('Metallic Hammer', async () => { const {g, a, d} = vs('Metallic Hammer', 'Huge VMAX'); E(a, 'Metal', 'Metal', 'Metal', 'Fire'); await attack(g); await pick(g, [0]); eq(d.dmg + '/' + a.en.join(), '300/Fire', 'Metallic Hammer: 3 Metal for 150'); });
await T1('Fling Fire', async () => { const {g, d} = vs('Fling Fire'); give(g, 'me', 'Fire Energy', 'Potion', 'Water Energy'); await attack(g); await pick(g, [0, 1]); eq(d.dmg + '/' + g.me.hand.length, '120/1', 'Fling Fire: 60 each'); });
await T1('Lava Burst', async () => { const {g, a, d} = vs('Lava Burst'); E(a, 'Fire', 'Water', 'Fire'); await attack(g); await pick(g, [0, 1]); eq(d.dmg + '/' + a.en.join(), '140/Water', 'Lava Burst: Fire only'); });
await T1('Magma Purge', async () => { const {g, a, d} = vs('Magma Purge'); E(a, 'Fire'); E(put(g, 'me', 'Small', 'bench'), 'Water'); await attack(g); await pick(g, [0, 1]); eq(d.dmg, 120, 'Magma Purge: from any of yours'); });
await hits('Power Shot', 0, 'no Grass Energy to discard', g => give(g, 'me', 'Fire Energy')); await hits('Power Shot', 170, 'with one', g => give(g, 'me', 'Grass Energy'));
/* Knock Outs */
await T1('Amp You Very Much', async () => { const {g} = vs('Amp You Very Much', 'Small'); put(g, 'ai', 'Plain', 'bench'); await attack(g); eq(g.me.prizes.length, 2, 'Amp You Very Much: one more Prize card'); });
await T1('Critical Slash', async () => { const {g, a} = vs('Critical Slash', 'Small'); g.ai.active.dmg = 40; const b = put(g, 'ai', 'Plain', 'bench'); await attack(g); if (g.need) await aim(g, b); await attack(g, 0, 'ai'); eq(a.dmg, 0, 'Critical Slash: safe after a Knock Out'); });
/* cards */
await T1('Flower Shower', async () => { const {g} = vs('Flower Shower'); await attack(g); eq(g.me.hand.length + '/' + g.ai.hand.length, '3/4', 'Flower Shower: 3 each (and their turn’s card)'); });
await T1('Dangle Tail', async () => { const {g} = vs('Dangle Tail'); toss(g, 'me', 'Small', 'Potion'); await attack(g); if (g.pick) await pick(g, [0]); eq(g.me.hand.map(nm).join(), 'Small', 'Dangle Tail: a Pokémon from the discard pile'); });
await T1('Raging and Rocking', async () => { const {g, a} = vs('Raging and Rocking'); E(a, 'Fighting', 'Fighting', 'Fire'); const n0 = g.ai.deck.length; await attack(g); eq(g.ai.deck.length, n0 - 3, 'Raging and Rocking: 2 cards gone (and one drawn)'); });
await T1('Astonish', async () => { const {g} = vs('Astonish'); give(g, 'ai', 'Potion'); const n0 = g.ai.deck.length; await attack(g); eq(g.ai.deck.length, n0, 'Astonish: one back, one drawn'); });
await T1('Synchrodraw', async () => { const {g} = vs('Synchrodraw'); give(g, 'me', 'Potion'); give(g, 'ai', 'Potion', 'Potion', 'Teacher'); await attack(g); eq(g.me.hand.length, 3, 'Synchrodraw: as many as they hold'); });
await T1('Radar', async () => { const {g} = vs('Radar'); const top = g.me.deck.slice(0, 4).map(c => c.uid); await attack(g); for (let j = 0; j < 3; j++) await pick(g, [g.pick.cards.length - 1]); eq(g.me.deck.slice(0, 4).map(c => c.uid).join(), top.reverse().join(), 'Radar: the order you picked'); });
await T1('Brighten and Burn', async () => { const {g} = vs('Brighten and Burn'); const c = g.me.deck[0]; await attack(g); await pick(g, [0]); check(g.me.discard.includes(c) || g.me.discard.some(x => x.uid === c.uid), 'Brighten and Burn: discarded'); });
await T1('Knickknack Carrying', async () => { const {g} = vs('Knickknack Carrying'); g.me.deck.push(get(g.me, 'Cape'), get(g.me, 'Potion')); await attack(g); if (g.pick){ eq(g.pick.cards.length, 1, 'Knickknack Carrying: only Tools'); await pick(g, [0]); } eq(g.me.hand.map(nm).join(), 'Cape', 'Knickknack Carrying'); });
await hits('Spit Innocently', 110, 'no Weakness', nop, 'Weakling');
await T1('Reaping Dash', async () => { const {g, d} = vs('Reaping Dash'); d.tool = get(g.ai, 'Cape'); d.en.push(get(g.ai, 'Odd Energy'), 'Fire'); await attack(g); check(!d.tool && d.en.join() === 'Fire', 'Reaping Dash: the Tool and the Special Energy'); });
await T1('Defiance Band', async () => { const g = fresh(), a = put(g, 'me', 'Plain'), d = put(g, 'ai', 'Twohit'); a.tool = get(g.me, 'Defiance Band'); await attack(g); eq(d.dmg, 50, 'Defiance Band: not when level'); const h = fresh(), b = put(h, 'me', 'Plain'), e = put(h, 'ai', 'Twohit'); b.tool = get(h.me, 'Defiance Band'); h.ai.prizes.pop(); await attack(h); eq(e.dmg, 80, 'Defiance Band: 30 more when behind'); });

// a match that began before v97 keeps reading its attacks the way it did then
await T1('rules version', async () => { const {g, a} = vs('Shadowy Knot'); check(T.attFx(a.s.attacks[0]).ok, 'a new match reads Shadowy Knot'); g.rv = 96; T.bt.g = g; check(!T.attFx({...a.s.attacks[0]}).ok, 'a v96 match does not'); check(T.attFx({name: 'x', damage: '30', effect: 'Draw 2 cards.'}).ok, 'and still reads what it always did'); T.bt.g = null; });
console.log(`fx97-check: ${ok} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
