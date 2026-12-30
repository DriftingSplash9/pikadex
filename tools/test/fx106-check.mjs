// v106 Abilities that make attacks hit harder while they are in play (Serperior ex's Regal Cheer). Real texts, looked up in public/bd, played
// in set positions through the same code the Worker and the page use (ON.run). Also what the match review says after a clean online win.
//   node tools/test/fx106-check.mjs            (exits 1 on any failure)
//   node tools/test/fx106-check.mjs broken     (test the test: the Ability texts are spoiled, so it must fail)
import fs from 'fs';
await import(new URL('../../src/battle-env.js', import.meta.url));
await import(new URL('../../public/battle.js', import.meta.url));
const B = globalThis.window.PPBBattle, ON = B.online, T = B._test, BROKEN = process.argv[2] === 'broken';
let bad = 0, ok = 0; const check = (c, msg) => { if (c) ok++; else { bad++; console.log('FAIL', msg); } }, eq = (a, b, msg) => check(a === b, `${msg} (got ${a}, want ${b})`);
const DIR = new URL('../../public/bd/', import.meta.url), CARDS = [];
for (const f of fs.readdirSync(DIR)) for (const s of Object.values(JSON.parse(fs.readFileSync(new URL(f, DIR), 'utf8')).cards)) if ((s.abilities || []).length) CARDS.push(s);
const real = (name, ab) => { const s = CARDS.find(x => x.name === name && x.abilities.some(a => a.name === ab)), a = s && s.abilities.find(y => y.name === ab); check(a, `${name}: ${ab} is on a card`); return a || {name: ab, effect: ''}; };
const mon = (name, type, more = {}) => ({cat: 'Pokemon', name, hp: 300, types: [type], stage: 'Basic', from: '', suffix: '', trainer: '', energy: '', text: '', attacks: [{name: 'Hit', cost: [], damage: '50', effect: ''}, {name: 'Nothing', cost: [], damage: '', effect: ''}], abilities: [], weak: [], resist: [], retreat: 1, ...more});
const S = {}, AB = [['Serperior ex', 'Regal Cheer'], ['Kingambit', null, /^Your Basic Pok/], ['Garganacl', null, /more damage/], ["Hop's Snorlax", 'Extra Helpings'], ['Carracosta', null, /Evolution/], ['Annihilape', null, /120 more/], ['Radiant Hawlucha', null, /VMAX/],
  ['Regirock EX', null, /excluding/], ['Lilligant', null, /20 more/], ['Kingambit', null, /each Prize card/], ['Galvantula', null, /50 more/], ['Ampharos', null, /same number of cards/], ['Incineroar', null, /30 more/], ['Cubone', null, /Marowak/], ['Garchomp', null, /80 more/], ['Seviper', null, /Mega Evolution/], ['Iron Crown ex', null, /Future/]];
let n = 100; const src = {};
AB.forEach(([name, ab, re], i) => { const nm = ab || (CARDS.filter(x => x.name === name).flatMap(x => x.abilities).find(a => re.test(String(a.effect).replace(/[’‘]/g, "'"))) || {}).name, a = real(name, nm), id = `S${i}`; src[id] = a;
  S['T|' + n++] = mon(id, 'Colorless', {abilities: [BROKEN ? {...a, effect: 'Nonsense the app cannot read.'} : a]}); });
Object.assign(S, {'T|1': mon('Plain', 'Fire'), 'T|2': mon('Leaf', 'Grass'), 'T|3': mon('Rock', 'Fighting'), 'T|4': mon('Leafmid', 'Grass', {stage: 'Stage1', from: 'Leaf'}), 'T|5': mon("Hop's Dog", 'Colorless'), 'T|6': mon('Huge VMAX', 'Fire', {stage: 'VMAX', from: 'Big V', suffix: 'VMAX'}), 'T|7': mon('Weakling', 'Water', {weak: [{type: 'Fire', value: '×2'}]}),
  'T|8': mon('Marowak', 'Fighting'), 'T|9': mon('Regirock EX', 'Fighting', {suffix: 'EX'}), 'T|10': mon('Skilled', 'Water', {abilities: [{name: 'Nap', effect: 'This Pokémon takes 0 less damage from attacks.'}]}), 'T|11': mon('Mega Bat ex', 'Darkness', {suffix: 'ex'}), 'T|14': mon('Filler', 'Colorless')});
T.bt.stats = S; T.bt.g = null;
const deck = Object.keys(S).flatMap(k => [k, k]).concat(Array(20).fill('T|14')), en = Array(9).fill('Fire');
const get = (p, name) => { const i = p.box.findIndex(c => c.s && c.s.name === name); if (i < 0) throw new Error('no ' + name); return p.box.splice(i, 1)[0]; };
function pos({a = 'Plain', d = 'Plain', bench = [], foeBench = [], set}){ const g = ON.begin({seed: 7, mode: 'full', decks: [{type: 'Fire', cards: deck, energy: en}, {type: 'Water', cards: deck, energy: en}], stats: S, names: ['A', 'B']}, 0);
  for (const w of ['me', 'ai']){ const p = g[w]; p.box = [...p.hand, ...p.deck, ...p.prizes]; p.hand = []; p.bench = []; p.prizes = []; p.deck = []; for (let i = 0; i < 6; i++) p.prizes.push(get(p, 'Filler')); for (let i = 0; i < 4; i++) p.deck.push(get(p, 'Filler')); }
  const put = (w, x) => { const c = get(g[w], x); c.inPlay = 1; return c; };
  g.me.active = put('me', a); g.ai.active = put('ai', d); g.me.bench = bench.map(x => put('me', x)); g.ai.bench = foeBench.map(x => put('ai', x)); g.phase = 'play'; g.turn = 5; g.who = 'me'; g.first = 'ai';
  g.me.hand.push(get(g.me, 'Filler')); if (set) set(g); return g; }
const hit = async (msg, want, p, i = 0) => { try { const g = pos(p), r = await ON.run(g, [{p: 0, t: 'attack', i}]); if (r.err) return check(false, `${msg}: refused, ${r.err}`); eq(g.ai.active ? g.ai.active.dmg : 'gone', want, msg); } catch (e) { check(false, `${msg}: ${e.message}`); } };
const reads = id => T.abFx(src[id]).ok;
for (let i = 0; i < 16; i++) check(reads(`S${i}`), `${AB[i][0]}: the app reads ${src['S' + i].name}`);
check(reads('S16'), 'Iron Crown ex: its Ability is read since the card details say which cards are Future (v133)');
await hit('no Ability', 50, {});
await hit('Regal Cheer from the Bench', 70, {bench: ['S0']}); await hit('two of them add up', 90, {bench: ['S0', 'S0']}); await hit('its own attack too', 70, {a: 'S0'});
await hit('before Weakness', 140, {bench: ['S0'], d: 'Weakling'}); await hit('the other side’s doesn’t help me', 50, {foeBench: ['S0']}); await hit('an attack with no damage stays at 0', 0, {bench: ['S0']}, 1);
await hit('Basic: a Basic', 80, {bench: ['S1']}); await hit('Basic: not a Stage 1', 50, {a: 'Leafmid', bench: ['S1']});
await hit('Fighting: a Fighting attacker', 80, {a: 'Rock', bench: ['S2']}); await hit('Fighting: not a Fire one', 50, {bench: ['S2']});
await hit("Hop's: a Hop's Pokémon", 80, {a: "Hop's Dog", bench: ['S3']}); await hit("Hop's: two don't stack", 80, {a: "Hop's Dog", bench: ['S3', 'S3']}); await hit("Hop's: not another", 50, {bench: ['S3']});
await hit('Evolution target', 80, {d: 'Leafmid', bench: ['S4']}); await hit('Evolution target: not a Basic', 50, {bench: ['S4']});
await hit('hurt: 2 counters', 170, {a: 'S5', set: g => { g.me.active.dmg = 20; }}); await hit('hurt: 1 counter', 50, {a: 'S5', set: g => { g.me.active.dmg = 10; }}); await hit('hurt: only its own attacks', 50, {bench: ['S5'], set: g => { g.me.bench[0].dmg = 20; }});
await hit('VMAX target, from the Bench', 80, {d: 'Huge VMAX', bench: ['S6']}); await hit('VMAX: not while it is Active', 50, {a: 'S6', d: 'Huge VMAX'}); await hit('VMAX: not another target', 50, {bench: ['S6']});
await hit('excluding: another Fighting', 60, {a: 'Rock', bench: ['S7']}); await hit('excluding: not Regirock-EX', 50, {a: 'Regirock EX', bench: ['S7']});
await hit('two types: Grass', 70, {a: 'Leaf', bench: ['S8']}); await hit('two types: Fire', 70, {bench: ['S8']}); await hit('two types: not Fighting', 50, {a: 'Rock', bench: ['S8']});
await hit('Prizes they took: 2', 110, {a: 'S9', set: g => { g.ai.box.push(g.ai.prizes.pop(), g.ai.prizes.pop()); }}); await hit('Prizes they took: none', 50, {a: 'S9'});
await hit('target with an Ability', 100, {a: 'S10', d: 'Skilled'}); await hit('target without one', 50, {a: 'S10'});
await hit('same hand size', 130, {a: 'S11', set: g => { g.ai.hand.push(get(g.ai, 'Filler')); }}); await hit('another hand size', 50, {a: 'S11'});
await hit('Strong Cheer: once', 80, {bench: ['S12', 'S12']});
await hit('Marowak', 80, {a: 'Marowak', bench: ['S13']}); await hit('not Marowak', 50, {bench: ['S13']});
await hit('behind on Prizes', 130, {a: 'S14', set: g => { g.ai.box.push(g.ai.prizes.pop()); }}); await hit('level on Prizes', 50, {a: 'S14'});
await hit('a Darkness Mega in play', 170, {a: 'S15', bench: ['Mega Bat ex']}); await hit('no Mega in play', 50, {a: 'S15'});
{ const g = pos({bench: ['S0']}); g.rv = 105; await ON.run(g, [{p: 0, t: 'attack', i: 0}]); eq(g.ai.active.dmg, 50, 'a match that began on v105 keeps its rules'); }
/* the review's tip after a clean online win */
const src2 = fs.readFileSync(new URL('../../public/battle.js', import.meta.url), 'utf8').match(/g\.online \? \(won \? ([^\n]*?) : 'You played every turn/);
check(src2, 'the review tip is where this check looks'); if (src2){ const say = full => new Function('R', 'return ' + src2[1])({full}); check(!/Full rules/.test(say(true)), 'after a Full rules win it doesn’t suggest Full rules'); check(/try a Full rules match/.test(say(false)), 'after a Learner win it does'); }
console.log(`fx106-check: ${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
