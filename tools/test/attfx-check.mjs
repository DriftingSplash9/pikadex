// v67 attack effects: plays set positions through the same code the Worker and the page use (ON.run), with the real card text
// (as TCGdex writes it), and checks what each new attack effect does.
//   node tools/test/attfx-check.mjs            (exits 1 on any failure)
//   node tools/test/attfx-check.mjs broken     (test the test: the attack text is spoiled, so it must fail)
await import(new URL('../../src/battle-env.js', import.meta.url));
await import(new URL('../../public/battle.js', import.meta.url));
const B = globalThis.window.PPBBattle, ON = B.online, T = B._test;
let bad = 0, ok = 0; const check = (cond, msg) => { if (cond) ok++; else { bad++; console.log('FAIL', msg); } };
const BROKEN = process.argv[2] === 'broken';

// the attack texts, word for word from TCGdex
const TX = {
  noR: "This attack's damage isn't affected by Resistance.",
  maySwitch: 'You may switch this Pokémon with 1 of your Benched Pokémon.',
  enMoveB: 'Move an Energy from this Pokémon to 1 of your Benched Pokémon.',
  randDiscard: "Discard a random card from your opponent's hand.",
  toolStrip: "Before doing damage, discard all Pokémon Tools from your opponent's Active Pokémon.",
  bothBench: "This attack does 20 more damage for each Benched Pokémon (both yours and your opponent's).",
  foePrizes: 'This attack does 30 more damage for each Prize card your opponent has taken.',
  stadDrop: 'Discard a Stadium in play.',
  protectBasic: "During your opponent's next turn, prevent all damage done to this Pokémon by attacks from Basic Pokémon.",
  tutorMon: 'Search your deck for a Pokémon, reveal it, and put it into your hand. Then, shuffle your deck.',
  tutor2: 'Search your deck for up to 2 cards and put them into your hand. Then, shuffle your deck.',
  drawTo: 'You may draw cards until you have 6 cards in your hand.',
  psnLock: "Your opponent's Active Pokémon is now Poisoned. During your opponent's next turn, that Pokémon can't retreat.",
  healOne: 'Heal 30 damage from 1 of your Pokémon.',
  selfSleep: 'This Pokémon is now Asleep.',
  selfCure: 'This Pokémon recovers from all Special Conditions.',
  selfMill: 'Discard the top 2 cards of your deck.',
  enToHand: 'Put an Energy attached to this Pokémon into your hand.',
  already: "If your opponent's Active Pokémon already has any damage counters on it, this attack does 120 more damage.",
  stripSE: "Discard a Special Energy from your opponent's Active Pokémon.",
  handDraw: 'Discard a card from your hand. If you do, draw 3 cards.',
  shuffleDraw: 'Shuffle your hand into your deck. Then, draw 6 cards.',
  itemLock: "During your opponent's next turn, they can't play any Item cards from their hand.",
  reveal: 'Your opponent reveals their hand.',
  lockBasic: "If the Defending Pokémon is a Basic Pokémon, it can't attack during your opponent's next turn.",
  tailsLock: "Flip a coin. If tails, during your next turn, this Pokémon can't attack.",
  weaken: "During your opponent's next turn, the Defending Pokémon's attacks do 20 less damage (before applying Weakness and Resistance).",
  tossDraw: 'Discard your hand and draw 6 cards.',
  perPsychic: 'This attack does 30 more damage for each Psychic Energy attached to this Pokémon.',
  healEvery: "Heal 30 damage from each Pokémon (both yours and your opponent's).",
  foeDiscard: 'Your opponent discards 2 cards from their hand.',
  condPlus: "If your opponent's Active Pokémon is affected by a Special Condition, this attack does 120 more damage.",
  metalBack: 'Attach up to 2 Metal Energy cards from your discard pile to this Pokémon.',
  coinProtect: "Flip a coin. If heads, during your opponent's next turn, prevent all damage done to this Pokémon by attacks.",
  noAtkUse: "During your opponent's next turn, the Defending Pokémon can't use attacks.",
};
const DMG = {bothBench: '10+', foePrizes: '10+', already: '10+', perPsychic: '10+', condPlus: '10+', noR: '60'};
if (BROKEN) for (const k of Object.keys(TX)) TX[k] += ' Nonsense the app cannot read.';
for (const [k, t] of Object.entries(TX)) check(T.attFx({effect: t, damage: DMG[k] || '10'}).ok, `the app reads "${t}"`);

const mon = (name, type, hp, attacks, more = {}) => ({cat: 'Pokemon', name, hp, types: [type], stage: 'Basic', from: '', suffix: '', trainer: '', energy: '', text: '',
  attacks, abilities: [], weak: [], resist: [], retreat: 1, ...more});
const hit = (k, dmg = DMG[k] || '10') => [{name: k, cost: [], damage: dmg, effect: TX[k]}];
const stats = {
  'T|1': mon('Plainmon', 'Water', 300, [{name: 'Hit', cost: [], damage: '30', effect: ''}]),
  'T|2': mon('Evomon', 'Water', 300, [{name: 'Hit', cost: [], damage: '30', effect: ''}], {stage: 'Stage1', from: 'Plainmon'}),
  'T|3': mon('Rockmon', 'Fighting', 300, [{name: 'Hit', cost: [], damage: '30', effect: ''}], {resist: [{type: 'Fire', value: '-30'}]}),
  'T|4': {cat: 'Trainer', name: 'Potion', trainer: 'Item', text: 'Heal 30 damage from 1 of your Pokémon.', types: [], attacks: [], abilities: []},
  'T|5': {cat: 'Trainer', name: 'Hero\'s Cape', trainer: 'Tool', text: 'The Pokémon this card is attached to gets +100 HP.', types: [], attacks: [], abilities: []},
  'T|6': {cat: 'Trainer', name: 'Some Stadium', trainer: 'Stadium', text: "Each player's Pokémon get +30 HP.", types: [], attacks: [], abilities: []},
  'T|7': {cat: 'Energy', name: 'Double Turbo Energy', energy: 'Special', types: [], attacks: [], abilities: [],
    text: "As long as this card is attached to a Pokémon, it provides ColorlessColorless Energy.\nThe attacks of the Pokémon this card is attached to do 20 less damage to your opponent's Pokémon (before applying Weakness and Resistance)."},
};
stats['T|8'] = mon('Twoway', 'Water', 300, [{name: 'Tap', cost: [], damage: '10', effect: ''}, {name: 'Smash', cost: [], damage: '400', effect: ''}]);
let n = 10; const code = {};
for (const k of Object.keys(TX)){ code[k] = 'T|' + n; stats['T|' + n++] = mon('Fx ' + k, k === 'noR' ? 'Fire' : 'Psychic', 300, hit(k)); }
T.bt.stats = stats;

const deck = Object.keys(stats).flatMap(k => [k, k, k, k]);
function fresh(){
  const spec = {seed: 9, mode: 'full', decks: [{type: 'Water', cards: deck, energy: ['Water', 'Water', 'Psychic', 'Metal']}, {type: 'Water', cards: deck, energy: ['Water', 'Water']}], stats, names: ['A', 'B']};
  const g = ON.begin(spec, 0);
  // two of each card in the hand, the rest in the deck, so a turn can pass without running out of cards
  for (const w of ['me', 'ai']){ const p = g[w], all = [...p.hand, ...p.deck, ...p.prizes.slice(3)], seen = {}; p.hand = []; p.deck = [];
    for (const c of all){ const k = c.s ? c.s.name : c.t; seen[k] = (seen[k] || 0) + 1; (seen[k] <= 2 ? p.hand : p.deck).push(c); }
    p.prizes = p.prizes.slice(0, 3); p.active = null; p.bench = []; }
  g.phase = 'play'; g.turn = 3; g.who = 'me'; g.first = 'ai';
  return g;
}
const nameOf = c => c.s ? c.s.name : c.t + ' Energy';
const takeCard = (p, name) => { const i = p.hand.findIndex(c => nameOf(c) === name); if (i < 0) throw new Error('no ' + name); return p.hand.splice(i, 1)[0]; };
const put = (g, w, name, where = 'active') => { const c = takeCard(g[w], name); c.inPlay = 1; if (where === 'active') g[w].active = c; else g[w].bench.push(c); return c; };
const toDeck = (g, w, k) => { const p = g[w]; p.deck.push(...p.hand.splice(0, k)); };
const run = async (g, moves) => { const r = await ON.run(g, moves); if (r.err) console.log('  (move refused:', r.err + ')'); return r; };
const attack = (g, w = 'me', i = 0) => run(g, [{p: w === 'me' ? 0 : 1, t: 'attack', i}]);
const pick = (g, sel, w) => run(g, [{p: (w || g.pick.side) === 'me' ? 0 : 1, t: 'pick', sel}]);
const target = (g, m) => run(g, [{p: g.need.side === 'me' ? 0 : 1, t: 'target', uid: m.uid}]);
const logHas = (g, re) => g.log.map(l => typeof l === 'string' ? l : l.t || l.text || JSON.stringify(l)).some(t => !/goe?s? first\.$/.test(t) && re.test(t)); // v125: the flip for who goes first is in the log before the match begins

{ // no Resistance: 60 against a Fire-resisting Pokémon stays 60
  const g = fresh(); put(g, 'me', 'Fx noR'); const d = put(g, 'ai', 'Rockmon');
  await attack(g); check(d.dmg === 60, `Resistance is not applied (got ${d.dmg})`);
}
{ // you may switch: pick one and it comes in; pick none and you stay
  const g = fresh(), a = put(g, 'me', 'Fx maySwitch'), b = put(g, 'me', 'Plainmon', 'bench'); put(g, 'ai', 'Plainmon');
  await attack(g); check(!!g.pick, 'a choice is offered'); if (g.pick) await pick(g, [0]);
  check(g.me.active === b && g.me.bench.includes(a), 'the picked Pokémon switched in');
  const g2 = fresh(), a2 = put(g2, 'me', 'Fx maySwitch'); put(g2, 'me', 'Plainmon', 'bench'); put(g2, 'ai', 'Plainmon');
  await attack(g2); if (g2.pick) await pick(g2, []); check(g2.me.active === a2, 'picking none keeps it in the Active Spot');
}
{ // move an Energy to the Bench
  const g = fresh(), a = put(g, 'me', 'Fx enMoveB'), b = put(g, 'me', 'Plainmon', 'bench'); put(g, 'ai', 'Plainmon'); a.en.push('Psychic');
  await attack(g); if (g.need) await target(g, b);
  check(!a.en.length && b.en.includes('Psychic'), 'the Energy moved to the Benched Pokémon');
}
{ // random discard from the opponent's hand
  const g = fresh(); put(g, 'me', 'Fx randDiscard'); put(g, 'ai', 'Plainmon'); const h = g.ai.hand.length, dc = g.ai.discard.length;
  await attack(g); check(g.ai.discard.length === dc + 1 && g.ai.hand.length <= h, `one card went from their hand to their discard pile (${dc} → ${g.ai.discard.length})`);
}
{ // Tools come off first: Hero's Cape's +100 HP is gone before the damage
  const g = fresh(); put(g, 'me', 'Fx toolStrip'); const d = put(g, 'ai', 'Plainmon'); d.tool = takeCard(g.ai, "Hero's Cape");
  await attack(g); check(!d.tool && g.ai.discard.some(c => c.s && c.s.name === "Hero's Cape"), 'the Tool was discarded');
}
{ // 20 more for each Benched Pokémon on both sides: 10 + 3 × 20
  const g = fresh(); put(g, 'me', 'Fx bothBench'); put(g, 'me', 'Plainmon', 'bench'); put(g, 'me', 'Plainmon', 'bench'); const d = put(g, 'ai', 'Rockmon'); put(g, 'ai', 'Plainmon', 'bench');
  await attack(g); check(d.dmg === 70, `10 + 3 Benched × 20 = 70 (got ${d.dmg})`);
}
{ // 30 more for each Prize card the opponent has taken: they hold 3 of 6, so 3 taken
  const g = fresh(); put(g, 'me', 'Fx foePrizes'); const d = put(g, 'ai', 'Rockmon');
  await attack(g); check(d.dmg === 100, `10 + 3 × 30 = 100 (got ${d.dmg})`);
}
{ // discard the Stadium
  const g = fresh(); put(g, 'me', 'Fx stadDrop'); put(g, 'ai', 'Plainmon'); g.stadium = {c: takeCard(g.ai, 'Some Stadium'), w: 'ai'};
  await attack(g); check(!g.stadium && g.ai.discard.some(c => c.s && c.s.name === 'Some Stadium'), 'the Stadium went to its owner’s discard pile');
}
{ // protected from Basic Pokémon only
  const g = fresh(), a = put(g, 'me', 'Fx protectBasic'); put(g, 'ai', 'Plainmon');
  await attack(g); await attack(g, 'ai'); check(a.dmg === 0, `a Basic Pokémon's attack does nothing next turn (got ${a.dmg})`);
  const g2 = fresh(), a2 = put(g2, 'me', 'Fx protectBasic'); put(g2, 'ai', 'Evomon');
  await attack(g2); await attack(g2, 'ai'); check(a2.dmg === 30, `a Stage 1 Pokémon's attack still hits (got ${a2.dmg})`);
}
{ // search the deck for a Pokémon / for any 2 cards
  const g = fresh(); put(g, 'me', 'Fx tutorMon'); put(g, 'ai', 'Plainmon'); toDeck(g, 'me', 12); const h = g.me.hand.length;
  await attack(g); check(!!g.pick && g.pick.cards.every(c => c.kind === 'mon'), 'only Pokémon are offered');
  if (g.pick) await pick(g, [0]); check(g.me.hand.length === h + 1, 'one Pokémon went into the hand');
  const g2 = fresh(); put(g2, 'me', 'Fx tutor2'); put(g2, 'ai', 'Plainmon'); toDeck(g2, 'me', 12); const h2 = g2.me.hand.length;
  await attack(g2); check(!!g2.pick && g2.pick.max === 2 && g2.pick.cards.some(c => c.kind !== 'mon'), 'any 2 cards may be taken');
  if (g2.pick) await pick(g2, [0, 1]); check(g2.me.hand.length === h2 + 2, 'two cards went into the hand');
}
{ // draw until 6 cards
  const g = fresh(); put(g, 'me', 'Fx drawTo'); put(g, 'ai', 'Plainmon'); toDeck(g, 'me', g.me.hand.length - 2);
  await attack(g); check(g.me.hand.length === 6, `drew up to 6 cards (hand ${g.me.hand.length})`);
}
{ // Poisoned, and can't retreat next turn
  const g = fresh(); put(g, 'me', 'Fx psnLock'); const d = put(g, 'ai', 'Plainmon'); put(g, 'ai', 'Plainmon', 'bench');
  await attack(g); check(d.cond.psn, 'the Defending Pokémon is Poisoned');
  const r = await ON.run(g, [{p: 1, t: 'retreat', bi: 0}]); check(!!r.err, `it can't retreat next turn (${r.err})`);
}
{ // heal 30 from one of your Pokémon
  const g = fresh(); put(g, 'me', 'Fx healOne'); const b = put(g, 'me', 'Plainmon', 'bench'); put(g, 'ai', 'Plainmon'); b.dmg = 50;
  await attack(g); if (g.need) await target(g, b); check(b.dmg === 20, `the Benched Pokémon healed 30 (dmg ${b.dmg})`);
}
{ // the attacker falls Asleep; another attack clears all Special Conditions
  const g = fresh(), a = put(g, 'me', 'Fx selfSleep'); put(g, 'ai', 'Plainmon');
  await attack(g); check(logHas(g, /Fx selfSleep is now Asleep/), 'the attacker fell Asleep');
  const g2 = fresh(), a2 = put(g2, 'me', 'Fx selfCure'); put(g2, 'ai', 'Plainmon'); a2.cond = {psn: true, rot: 'cnf'};
  for (let s = 0; s < 40 && a2.cond.rot; s++){ g2.rs = s; } // Confused: the coin may fail the attack; try until it goes ahead
  await attack(g2); check(!a2.cond.psn && (!a2.cond.rot || logHas(g2, /attack failed/)), `the attacker recovered (${JSON.stringify(a2.cond)})`);
}
{ // discard the top 2 of your own deck
  const g = fresh(); put(g, 'me', 'Fx selfMill'); put(g, 'ai', 'Plainmon'); toDeck(g, 'me', 10); const d0 = g.me.deck.length, x0 = g.me.discard.length;
  await attack(g); check(g.me.deck.length === d0 - 2 && g.me.discard.length === x0 + 2, 'the top 2 cards of your own deck were discarded');
}
{ // an Energy back into the hand
  const g = fresh(), a = put(g, 'me', 'Fx enToHand'); put(g, 'ai', 'Plainmon'); a.en.push('Psychic'); const h = g.me.hand.length;
  await attack(g); check(!a.en.length && g.me.hand.length === h + 1, 'the Energy went back into the hand');
}
{ // 120 more if the Defending Pokémon already has damage
  const g = fresh(); put(g, 'me', 'Fx already'); const d = put(g, 'ai', 'Rockmon'); d.dmg = 10;
  await attack(g); check(d.dmg === 140, `10 + 120 on a damaged Pokémon (dmg ${d.dmg})`);
  const g2 = fresh(); put(g2, 'me', 'Fx already'); const d2 = put(g2, 'ai', 'Rockmon');
  await attack(g2); check(d2.dmg === 10, `only 10 on an undamaged one (dmg ${d2.dmg})`);
}
{ // discard a Special Energy, leaving the Basic one
  const g = fresh(); put(g, 'me', 'Fx stripSE'); const d = put(g, 'ai', 'Plainmon'); d.en.push('Water', takeCard(g.ai, 'Double Turbo Energy'));
  await attack(g); check(d.en.length === 1 && d.en[0] === 'Water', 'the Special Energy was discarded, the Basic one stays');
}
{ // discard a card, draw 3
  const g = fresh(); put(g, 'me', 'Fx handDraw'); put(g, 'ai', 'Plainmon'); toDeck(g, 'me', 10); const h = g.me.hand.length;
  await attack(g); if (g.pick) await pick(g, [0]); check(g.me.hand.length === h - 1 + 3, `one discarded, three drawn (${h} → ${g.me.hand.length})`);
}
{ // shuffle the hand back and draw 6; discard the hand and draw 6
  const g = fresh(); put(g, 'me', 'Fx shuffleDraw'); put(g, 'ai', 'Plainmon'); toDeck(g, 'me', 10); const x0 = g.me.discard.length;
  await attack(g); check(g.me.hand.length === 6 && g.me.discard.length === x0, 'hand shuffled into the deck, 6 drawn');
  const g2 = fresh(); put(g2, 'me', 'Fx tossDraw'); put(g2, 'ai', 'Plainmon'); toDeck(g2, 'me', 10); const h2 = g2.me.hand.length, x2 = g2.me.discard.length;
  await attack(g2); check(g2.me.hand.length === 6 && g2.me.discard.length === x2 + h2, 'hand discarded, 6 drawn');
}
{ // no Item cards for the opponent next turn
  const g = fresh(); put(g, 'me', 'Fx itemLock'); const d = put(g, 'ai', 'Plainmon'); d.dmg = 50;
  await attack(g); const i = g.ai.hand.findIndex(c => c.s && c.s.name === 'Potion');
  const r = await ON.run(g, [{p: 1, t: 'trainer', i}]); check(/Item/.test(r.err || ''), `the Potion is refused (${r.err})`);
}
{ // reveal the opponent's hand in the log
  const g = fresh(); put(g, 'me', 'Fx reveal'); put(g, 'ai', 'Plainmon');
  await attack(g); check(logHas(g, /hand: .*Potion/), 'their hand is written in the log');
}
{ // a Basic Pokémon can't attack next turn; an Evolution one can
  const g = fresh(); put(g, 'me', 'Fx lockBasic'); put(g, 'ai', 'Plainmon');
  await attack(g); const r = await ON.run(g, [{p: 1, t: 'attack', i: 0}]); check(!!r.err, `the Basic one can't attack (${r.err})`);
  const g2 = fresh(); put(g2, 'me', 'Fx lockBasic'); put(g2, 'ai', 'Evomon');
  await attack(g2); const r2 = await ON.run(g2, [{p: 1, t: 'attack', i: 0}]); check(!r2.err, 'the Evolution one still can');
}
{ // tails: the attacker can't attack next turn (try seeds until both sides of the coin are seen)
  let seenT = false, seenH = false;
  for (let s = 1; s < 40 && !(seenT && seenH); s++){ const g = fresh(); g.rs = s * 7919; const a = put(g, 'me', 'Fx tailsLock'); put(g, 'ai', 'Plainmon');
    await attack(g); const tails = logHas(g, /Coin flip: tails/); if (tails) seenT = true; else seenH = true;
    check(!!a.noAtk === tails, `noAtk is set only on tails (tails ${tails}, noAtk ${!!a.noAtk})`); }
  check(seenT && seenH, 'both coin sides were seen');
}
{ // the Defending Pokémon's attacks do 20 less next turn
  const g = fresh(), a = put(g, 'me', 'Fx weaken'); put(g, 'ai', 'Plainmon');
  await attack(g); await attack(g, 'ai'); check(a.dmg === 10, `30 − 20 = 10 (got ${a.dmg})`);
}
{ // 30 more for each Psychic Energy on it (a Water one doesn't count)
  const g = fresh(), a = put(g, 'me', 'Fx perPsychic'); const d = put(g, 'ai', 'Rockmon'); a.en.push('Psychic', 'Psychic', 'Water');
  await attack(g); check(d.dmg === 70, `10 + 2 × 30 = 70 (got ${d.dmg})`);
}
{ // heal 30 from every Pokémon in play, both sides
  const g = fresh(), a = put(g, 'me', 'Fx healEvery'); const d = put(g, 'ai', 'Plainmon'); a.dmg = 40; d.dmg = 100;
  await attack(g); check(a.dmg === 10 && d.dmg === 80, `both healed 30 (mine ${a.dmg}, theirs 100 − 30 + 10 = ${d.dmg})`);
}
{ // the opponent picks 2 cards to discard
  const g = fresh(); put(g, 'me', 'Fx foeDiscard'); put(g, 'ai', 'Plainmon'); const x = g.ai.discard.length;
  await attack(g); check(!!g.pick && g.pick.side === 'ai' && g.pick.min === 2, 'the opponent is asked to pick 2');
  if (g.pick) await pick(g, [0, 1], 'ai'); check(g.ai.discard.length === x + 2, `two cards went from their hand to the discard pile (${x} → ${g.ai.discard.length})`);
}
{ // 120 more on a Poisoned Pokémon
  const g = fresh(); put(g, 'me', 'Fx condPlus'); const d = put(g, 'ai', 'Rockmon'); d.cond.psn = true;
  await attack(g); check(d.dmg === 140, `10 + 120, then 10 from Poison between turns (got ${d.dmg})`);
}
{ // Metal Energy back from the discard pile
  const g = fresh(), a = put(g, 'me', 'Fx metalBack'); put(g, 'ai', 'Plainmon'); g.me.discard.push(...g.me.hand.filter(c => c.kind === 'energy' && c.t === 'Metal'));
  g.me.hand = g.me.hand.filter(c => !(c.kind === 'energy' && c.t === 'Metal'));
  const m0 = g.me.discard.filter(c => c.kind === 'energy' && c.t === 'Metal').length;
  await attack(g); check(m0 > 0 && a.en.filter(e => e === 'Metal').length === Math.min(2, m0), `Metal Energy attached from the discard pile (${a.en.join(',')})`);
}
{ // heads: no damage from any attack next turn
  const seen = new Set();
  for (let s = 1; s < 30 && seen.size < 2; s++){ const g = fresh(); g.rs = s * 7919; const a = put(g, 'me', 'Fx coinProtect'); put(g, 'ai', 'Plainmon');
    await attack(g); const heads = logHas(g, /Coin flip: heads/); await attack(g, 'ai');
    check(heads ? a.dmg === 0 : a.dmg === 30, `heads ${heads}: damage taken ${a.dmg}`); seen.add(heads); } check(seen.size === 2, 'both sides of the coin came up');
}
{ // the Defending Pokémon can't use attacks next turn
  const g = fresh(); put(g, 'me', 'Fx noAtkUse'); put(g, 'ai', 'Plainmon');
  await attack(g); const r = await ON.run(g, [{p: 1, t: 'attack', i: 0}]); check(!!r.err, `it can't attack (${r.err})`);
}
{ // v68 match review: picking the weaker attack when the other would Knock Out is noted; picking the Knock Out is not
  const g = fresh(); put(g, 'me', 'Twoway'); put(g, 'ai', 'Plainmon'); await attack(g, 'me', 0);
  check(g.rev.ev.some(e => e.k === 'weakatk' && e.alt === 'Smash'), 'the review notes that Smash would have Knocked Out');
  const g2 = fresh(); put(g2, 'me', 'Twoway'); put(g2, 'ai', 'Plainmon'); put(g2, 'ai', 'Plainmon', 'bench'); await attack(g2, 'me', 1);
  check(!g2.rev.ev.some(e => e.k === 'weakatk'), 'choosing the Knock Out attack is not noted');
}
console.log(`attfx-check: ${ok} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
