// v102: what the Battle coach says and which buttons look usable, on boards set up by hand (the ones from a real Learner match).
//   node tools/test/coach-check.mjs
// Exits 1 on any failure.
import fs from 'node:fs';
await import(new URL('../../src/battle-env.js', import.meta.url));
await import(new URL('../../public/battle.js', import.meta.url));
const B = globalThis.window.PPBBattle, ON = B.online, T = B._test, src = fs.readFileSync(new URL('../../public/battle.js', import.meta.url), 'utf8');
let bad = 0; const check = (c, m, x) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', m, c ? '' : JSON.stringify(x)); };
const C = 'Colorless', W = 'Water';
const mon = (name, hp, types, attacks, o = {}) => ({ cat: 'Pokemon', name, hp, types, stage: o.from ? 'Stage1' : 'Basic', from: o.from || '', suffix: '', trainer: '', energy: '', text: '', abilities: [], weak: [], resist: [], retreat: 1,
  attacks: attacks.map(([n, cost, damage, effect]) => ({ name: n, cost, damage, effect: effect || '' })) });
const stats = {
  'T|1': mon('Smeargle', 80, [C], [['Energizing Sketch', [C], '', 'Flip 3 coins. Attach an amount of Basic Energy up to the number of heads from your discard pile to your Benched Pokémon in any way you like.'], ['Hook', [C, C], 40]]),
  'T|2': mon('Buneary', 70, [C], [['Run Around', [C], '', 'Switch this Pokémon with 1 of your Benched Pokémon.'], ['Kick', [C, C], 20]]),
  'T|3': mon('Seel', 80, [W], [['Bubble', [W], 10]]), 'T|4': mon('Dewgong', 130, [W], [['Slam', [W, C], 70]], { from: 'Seel' }),
  'T|5': mon('Snorlax', 160, [C], [['Tackle', [C], 30], ['Collapse', [C, C, C, C], 160]]),
  'T|6': { cat: 'Trainer', name: 'Switch', hp: 0, types: [], stage: '', from: '', suffix: '', trainer: 'Item', energy: '', text: 'Switch your Active Pokémon with 1 of your Benched Pokémon.', attacks: [], abilities: [], weak: [], resist: [], retreat: 0 } };
globalThis.window.PPB.SETS.T = { name: 'T', cards: [], printed: 9 }; T.bt.stats = stats; T.bt.hints = true;
const deck = { type: W, cards: ['T|1', 'T|1', 'T|2', 'T|2', 'T|3', 'T|3', 'T|4', 'T|4', 'T|5', 'T|5', 'T|6', 'T|6'], energy: Array(8).fill(W) };
const spec = { seed: 5, mode: 'learn', decks: [deck, deck], stats, names: ['Ash', 'Misty'] };
// a board: names for my Active, Bench and hand, with how much Energy each Pokémon has
function board(active, bench, hand, foe = ['Snorlax', 0], full = false){
  const g = ON.begin(full ? { ...spec, mode: 'learn' } : spec, 0), all = w => [...g[w].deck, ...g[w].hand];
  const take = (w, l, n) => { const i = l.findIndex(c => (c.kind === 'energy' ? c.t : c.s.name) === n); if (i < 0) throw new Error('no ' + n); return l.splice(i, 1)[0]; };
  const a = all('me'), b = all('ai'), put = (w, l, [n, e]) => { const c = take(w, l, n); c.en = Array(e).fill(W); c.inPlay = 1; return c; };
  g.me.active = put('me', a, active); g.me.bench = bench.map(x => put('me', a, x)); g.me.hand = hand.map(n => take('me', a, n)); g.me.deck = a;
  g.ai.active = put('ai', b, foe); g.ai.bench = [put('ai', b, ['Buneary', 0])]; g.ai.hand = b.splice(0, 3); g.ai.deck = b;
  Object.assign(g, { phase: 'play', who: 'me', turn: 6, online: true, busy: false, sel: null, need: null, pick: null }); g.me.energyDone = false; T.bt.g = g; return g; }
const uids = t => [...t.hl.uid];

let g = board(['Smeargle', 1], [['Buneary', 0]], [W]), t = T.tip();
check(uids(t)[0] === g.me.active.uid && /will have the Energy for Hook/.test(t.why), 'Energy goes where it lets you attack this turn', t);
g = board(['Smeargle', 2], [['Buneary', 1]], [W]); t = T.tip();
check(uids(t)[0] === g.me.bench[0].uid && /Buneary will have the Energy for Kick/.test(t.why), 'a Pokémon with all it needs gets no more', [t.t, t.why]);
g = board(['Snorlax', 1], [], [W]); t = T.tip();
check(uids(t)[0] === g.me.active.uid && /closer to its stronger attack, Collapse/.test(t.why), 'then it saves up for a stronger attack', [t.t, t.why]);
g.me.active.en = [W, W, W]; t = T.tip(); check(/will have the Energy for its stronger attack, Collapse/.test(t.why), 'and says when that is ready', t.why);
g.sel = { k: 'energy', i: 0 }; check(uids(T.tip())[0] === g.me.active.uid, 'the same Pokémon is named after Attach is tapped');
{ const se = (name, text) => ({ kind: 'senergy', code: 'T', num: '7', s: { ...stats['T|6'], cat: 'Energy', name, trainer: '', energy: 'Special', text } }); // v145
  g = board(['Smeargle', 1], [['Buneary', 0]], [W], undefined, true); g.me.hand = [se('Plain Energy', '')]; g.sel = { k: 'energy', i: 0 }; t = T.tip(); check(/give it Plain Energy\. /.test(t.t) && /or any of your/.test(t.t) && !/undefined/.test(t.t), 'a Special Energy goes by its name', t.t);
  g.me.hand = [{ ...se('Evo Energy', ''), fx: { prov: { n: 1, set: ['Colorless'] }, eff: [{ k: 'only' }], ops: [] } }]; t = T.tip(); check(/^None of your Pokémon can take Evo Energy/.test(t.t), 'and the coach says when it can go nowhere', t.t);
  g.me.bench[0].s = { ...g.me.bench[0].s, stage: 'Stage1', from: 'X' }; t = T.tip(); check(uids(t)[0] === g.me.bench[0].uid && /^Now tap Buneary to give it Evo Energy/.test(t.t), 'and it points only where the card may go', t.t); }
g = board(['Smeargle', 2], [['Buneary', 2]], [W]); check(/No attack needs it/.test(T.tip().why), 'spare Energy is called spare', T.tip());
g = board(['Smeargle', 1], [], []); t = T.tip();
check(/End turn/.test(t.t) && /still needs 1 more Energy of any type for Hook/.test(t.why), 'what is missing is named', t);
for (const [a, h] of [[['Smeargle', 0], []], [['Smeargle', 1], []], [['Smeargle', 2], [W]], [['Buneary', 1], [W]]]){ board(a, [], h); const x = T.tip(), s = x.t + x.why + T.altMoves(x).join(); check(!/needs +for|undefined|NaN/.test(s), 'no words missing: ' + a.join(' '), s); }
g = board(['Smeargle', 2], [], []); t = T.tip(); check(t.hl.btn.has('attack:1') && !T.altMoves(t).some(([n]) => /Energizing/.test(n)) && /does nothing in Learner/.test(T.attackBlock('me', g.me.active, g.me.active.s.attacks[0])), 'an attack with no damage can’t be used in Learner (v119), and the button says why', T.altMoves(t));

// a choice in an online match: what the server sends has ids only, and the coach must still speak
g = board(['Smeargle', 2], [['Buneary', 2]], ['Switch']);
g.need = { side: 'me', k: 'effect', title: 'Pick a Benched Pokémon to switch in.', why: '', list: g.me.bench.slice(), uids: new Set([g.me.bench[0].uid]) };
const v = ON.view(g).g; check(!('list' in v.need), 'the server sends no list (or this test proves nothing)', v.need);
g.need = { ...v.need, uids: new Set(v.need.uids) };
try { t = T.tip(); check(/Pick a Benched/.test(t.t) && uids(t)[0] === g.me.bench[0].uid, 'the coach names the choice in an online match', t); } catch (e) { check(false, 'the coach names the choice in an online match', String(e)); }

// buttons
const H = n => T.bt.g.me.hand.find(c => (c.kind === 'energy' ? c.t : c.s.name) === n);
g = board(['Smeargle', 1], [['Buneary', 0]], [W, 'Dewgong', 'Seel', 'Switch']);
check(T.goesNow(H(W)) && T.goesNow(H('Seel')) && T.goesNow(H('Switch')) && !T.goesNow(H('Dewgong')), 'Evolve is grey without the Pokémon it grows from');
g.me.energyDone = true; check(!T.goesNow(H(W)), 'Attach is grey after this turn\'s Energy');
g.me.bench = []; check(!T.goesNow(H('Switch')), 'Switch is grey with nobody to switch to');
g.oppChoosing = true; check(!T.goesNow(H('Seel')) && T.tip().t === '', 'nothing looks usable while the other player chooses');
g = board(['Seel', 1], [], ['Dewgong']); check(T.goesNow(H('Dewgong')), 'Evolve is green with it');

// v103: × attacks count in Learner; the review and the match list
const times = (n, damage, effect) => { stats['T|1'].attacks[1] = {name: n, cost: [W, C], damage, effect}; };
const est = () => T.estimate('me', g.me.active, g.me.active.s.attacks[1], g.ai.active).d;
times('Fist', '60×', 'This attack does 60 damage for each Water Energy attached to this Pokémon.');
g = board(['Smeargle', 2], [], [W]); check(est() === 120, '60× with two Energy does 120', est());
g.me.active.en = [W, W, W]; check(est() === 180, 'and 180 with three', est());
t = T.tip(); check(/Fist does more damage for each Energy/.test(t.why), 'the coach says why more Energy helps', t.why);
g.rv = 97; check(est() === 60, 'a match begun before v103 keeps the printed number', est());
times('Coins', '70×', 'Flip 2 coins. This attack does 70 damage for each heads.'); g = board(['Smeargle', 2], [], []); check(est() === 70, 'two coins are expected to do 70', est());
{ const got = new Set(); for (let i = 0; i < 40; i++){ g = ON.begin({ ...spec, seed: 100 + i }, 0); const l = [...g.me.deck, ...g.me.hand], m = l.find(c => c.s && c.s.name === 'Smeargle'), f = [...g.ai.deck, ...g.ai.hand].find(c => c.s && c.s.name === 'Snorlax');
    m.en = [W, W]; f.en = []; m.inPlay = f.inPlay = 1; g.me.active = m; g.ai.active = f; g.me.deck = l.filter(c => c !== m); g.me.hand = []; g.me.bench = []; g.ai.deck = g.ai.deck.filter(c => c !== f); g.ai.hand = g.ai.hand.filter(c => c !== f); g.ai.bench = [];
    Object.assign(g, { phase: 'play', who: 'me', turn: 5 }); const r = await ON.run(g, [{ p: 0, t: 'attack', i: 1 }]); if (r.err || r.crash) { got.add(r.err || r.crash); continue; } got.add(f.dmg); }
  check([...got].sort((a, b) => a - b).join() === '0,70,140', 'the coins are really flipped: 0, 70 or 140', [...got]); }
times('Prizes', '30×', 'This attack does 30 damage for each Prize card your opponent has taken.'); g = board(['Smeargle', 2], [], []); check(est() === 30, 'an attack that counts Prize cards keeps its number', est());
const rev = o => T.revHtml({ ev: [], x: {}, won: false, rounds: 3, mine: 1, theirs: 3, full: false, online: true, why: 'prizes', first: 2, big: [], ...o }, [], true);
check(/You took 1 point;/.test(rev({})) && /You took 2 points;/.test(rev({ mine: 2 })), 'one point, two points', rev({}).match(/You took[^<]*/));
{ const h = rev({ x: { dud: [2] }, ev: [{ t: 2, k: 'dud', name: 'Smeargle', att: 'Energizing Sketch', alt: 'Hook', d: 40 }] }); check(/1 missed chance/.test(h) && /does no damage in Learner. Hook would have done about 40/.test(h), 'a wasted attack is a missed chance'); }
{ const L = T.lobby; L.list = null; L.err = 'No connection.'; const h = L.lobbyHtml(); check(/Try again/.test(h) && !/Looking for/.test(h), 'a list that failed to load offers Try again', h); L.err = ''; }
g = board(['Smeargle', 2], [['Buneary', 0]], []); g.who = 'ai'; g.need = { side: 'me', uids: new Set() }; check(!/turn/.test(T.lobby.statusHtml(g)), 'my own choice never says it is their turn'); g.need = null;

{ g = board(['Smeargle', 0], [['Seel', 0]], []); const cards = [...g.me.deck.filter(c => c.kind !== 'energy' && ['Buneary', 'Dewgong'].includes(c.s.name))].sort((a, b) => a.s.name < b.s.name ? -1 : 1), rank = l => l.map((c, i) => [c.s.name === 'Dewgong' ? 80 : 20, i]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
  T.choose('me', { title: 'Pick up to 1 card from your discard pile.', cards, min: 0, max: 1, ai: rank }); const p1 = g.pick; g.pick = null;
  check(/Take what helps/.test(p1.sugWhy) && /Dewgong: it evolves your Seel/.test(p1.sugWhy), 'bringing cards back suggests the most useful one', p1.sugWhy);
  T.choose('me', { title: 'Pick 1 card from your hand to discard.', cards, min: 1, max: 1, ai: rank }); const p2 = g.pick; g.pick = null; check(/Let go of/.test(p2.sugWhy) && /more of them than Seel/.test(p2.sugWhy), 'discarding still lets go of a spare', p2.sugWhy); }
// v104: Rare Candy in a match between two people. The server has no card list of its own (T.bt.stats is empty there), only the two decks.
{ const line = {'T|7': mon('Tinyfoe', 60, [W], [['Tap', [C], 10]]), 'T|9': { ...mon('Bigfoe', 170, [W], [['Slam', [W], 100]], { from: 'Midfoe' }), stage: 'Stage2' },
    'T|10': { cat: 'Trainer', name: 'Rare Candy', hp: 0, types: [], stage: '', from: '', suffix: '', trainer: 'Item', energy: '', text: 'Choose 1 of your Basic Pokémon in play.', attacks: [], abilities: [], weak: [], resist: [], retreat: 0 } };
  const mid = { 'T|8': mon('Midfoe', 100, [W], [['Hit', [W], 40]], { from: 'Tinyfoe' }) }, keep = T.bt.stats;
  const tryIt = async cards => { const list = Object.keys(cards), d = { type: W, cards: list.flatMap(k => Array(4).fill(k)), energy: Array(60 - list.length * 4).fill(W) }; T.bt.stats = {};
    const g = ON.begin({ seed: 9, mode: 'full', decks: [d, d], stats: cards, names: ['Ash', 'Misty'] }, 0);
    for (const w of ['me', 'ai']){ const l = [...g[w].deck, ...g[w].hand, ...g[w].prizes], take = n => l.splice(l.findIndex(c => c.kind !== 'energy' && c.s.name === n), 1)[0], a = take('Tinyfoe'); a.inPlay = 1; g[w].active = a; g[w].bench = []; g[w].hand = [take('Rare Candy'), take('Bigfoe')]; g[w].prizes = l.splice(0, 6); g[w].deck = l; }
    Object.assign(g, { phase: 'play', who: 'me', turn: 5, sel: null, need: null, pick: null }); let r = await ON.run(g, [{ p: 0, t: 'trainer', i: 0 }]); if (!r.err && g.need) r = await ON.run(g, [{ p: 0, t: 'target', uid: g.me.active.uid }]); return [r.err || '', g.me.active.s.name]; };
  const base = { ...line, 'T|9': { ...line['T|9'], base: 'Tinyfoe' } };
  const a = await tryIt(base), b = await tryIt({ ...line, ...mid }), c = await tryIt(line); T.bt.stats = keep;
  check(!a[0] && a[1] === 'Bigfoe', 'Rare Candy works online when the deck carries the Basic\'s name', a); check(!b[0] && b[1] === 'Bigfoe', 'and when the Stage 1 is in a deck', b); check(!!c[0], 'and is refused when nothing says what it grows from', c); }
const rv = T.rvHtml('<li>Both sides turned their Pokémon over. The Rival has Snorlax in front and Lugia on its Bench.</li><li>The Rival put Seel on its Bench.</li><li>It is on its Bench.</li>', 'Misty');
check(/Misty has Snorlax in front and Lugia on their Bench/.test(rv) && /Misty put Seel on their Bench/.test(rv) && /It is on its Bench/.test(rv), 'a person\'s Bench is "their" Bench', rv);
const q = src.match(/const SIDEWAYS = '([^']+)'/); check(q && src.includes('@media ' + q[1].replace(/\) and /g, ') and ') + '{'), 'the fit code and the style sheet agree on what a sideways phone is', q && q[1]);
{ // v152: the card picker stacks equal cards, and only those
  const g = board(['Smeargle', 0], [], [], undefined, true), c = (uid, num, kind = 'trainer') => ({ uid, code: 'T', num, kind, s: stats['T|' + num] }), en = (uid, t) => ({ uid, kind: 'energy', t });
  const l = [en(901, W), c(902, '6'), c(903, '5', 'mon'), c(904, '6'), en(905, W), en(906, 'Fire')], at = (o = {}) => JSON.stringify(T.pickStacks({ cards: l, title: 'Pick 1 card', ...o }));
  check(at() === '[[2],[1,3],[0,4],[5]]', 'equal cards share a stack: Pokémon, then Trainers, then Energy', at());
  check(at({ sug: new Set([3]) }) === '[[2],[3,1],[0,4],[5]]', 'the coach’s copy is the first to be taken', at({ sug: new Set([3]) }));
  check(at({ title: 'The top 6 cards of your deck' }) === '[[0,4],[1,3],[2],[5]]', 'cards from the top of the deck keep their order', at({ title: 'The top 6 cards of your deck' }));
  check(at({ names: l.map(() => 'Water on Seel') }) === '[[0],[1],[2],[3],[4],[5]]', 'a choice with its own words never stacks');
  g.me.active.tool = l[1]; check(at() === '[[2],[1],[3],[0,4],[5]]', 'a Tool on a Pokémon stays apart from one that isn’t', at()); g.me.active.tool = null; }

console.log('bad', bad); process.exit(bad ? 1 : 0);
