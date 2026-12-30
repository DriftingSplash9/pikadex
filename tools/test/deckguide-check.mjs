// v141: the deck guides (public/deckguide.json, public/deckguide.js). "broken" as an argument spoils the data, and the check must then fail.
//   node tools/test/deckguide-check.mjs [broken]
import fs from 'fs'; import path from 'path'; import {fileURLToPath, pathToFileURL} from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), read = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const {guides} = await import(pathToFileURL(path.join(ROOT, 'tools/build-deckguide.mjs')).href);
const D = read('public/deckguide.json'), sets = read('public/sets.json').sets, js = fs.readFileSync(path.join(ROOT, 'public/deckguide.js'), 'utf8');
if (process.argv[2] === 'broken'){ const d = D.decks.find(x => x.id === 'charizard'); d.cards[d.line[1]] = 0; delete d.cards[d.line[1]]; delete D.tr[Object.keys(D.tr)[0]]; D.kinds = D.kinds.filter(k => k.id !== 'lvx'); D.decks[1].win = 140; }
let n = 0; const bad = [], ok = (c, m) => { n++; if (!c) bad.push(m); }, sum = o => Object.values(o).reduce((a, b) => a + b, 0), low = s => String(s).toLowerCase().replace(/’/g, "'");
const STEP = ['draw', 'find', 'power', 'move'], TYPES = ['Grass', 'Fire', 'Water', 'Lightning', 'Psychic', 'Fighting', 'Darkness', 'Metal', 'Dragon'];
// the page shows what tools/deckguides.mjs says today
const g = guides(), src = Object.fromEntries([].concat(g.decks || g).map(d => [d.id, d]));
for (const d of D.decks){ const s = src[d.id], who = d.id, C = k => D.cards[k];
  ok(s && JSON.stringify([s.cards, s.en, s.plan, s.why]) === JSON.stringify([d.cards, d.en, d.plan, d.why]), who + ': deckguide.json is older than deckguides.mjs, run build-deckguide.mjs');
  ok(sum(d.cards) + sum(d.en) === 60, who + ': not 60 cards'); ok(d.win >= 0 && d.win <= 100, who + ': odd result ' + d.win);
  ok(Object.keys(d.cards).every(C), who + ': a card without details'); const names = {}; for (const [k, v] of Object.entries(d.cards)) if (C(k)) names[low(C(k).name)] = (names[low(C(k).name)] || 0) + v;
  for (const [nm, v] of Object.entries(names)) ok(v <= 4, `${who}: ${v} copies of ${nm}`);
  ok(Object.keys(d.cards).some(k => C(k) && C(k).stage === 'Basic'), who + ': no Basic Pokémon');
  for (const k of Object.keys(d.cards)){ const s1 = C(k); if (s1 && /^Stage ?1$/.test(s1.stage || '') && s1.from) ok(names[low(s1.from)], `${who}: ${s1.name} has no ${s1.from}`); if (s1 && /^Stage ?2$/.test(s1.stage || '') && s1.from) ok(names[low(s1.from)] || names['rare candy'] || s1.abilities.some(a => /in your hand[\s\S]*onto your Bench/i.test(a.effect)), `${who}: ${s1.name} has no way into play`); }
  if (d.plan && d.plan.length){ ok(d.line.every(k => d.cards[k]) && d.help.every(k => d.cards[k]), who + ': the walk names a card the deck lacks'); ok(d.cards[d.star], who + ': its star is not in it');
    for (const k of Object.keys(d.cards)) if (d.line.includes(k) || d.help.includes(k)) ok(d.why[k], `${who}: no reason for ${k}`); else ok(D.tr[k] && STEP.includes(D.tr[k][0]) && D.tr[k][1].length > 20, `${who}: no step or words for ${k} ${C(k) && C(k).name}`); }
  if (d.list) ok(/^\d+$/.test(d.list) && d.event && d.date && d.place > 0, who + ': tournament facts missing'); }
for (const t of TYPES){ ok(D.types[t], 'no words for ' + t); ok(D.decks.filter(d => d.type === t && d.start && !/^try-/.test(d.id)).length === 2, t + ': not two starter decks'); }
for (const [k, s] of D.alt) ok(D.cards[k] && STEP.includes(s), 'alternative ' + k);
for (const id of ['lvx', 'legend', 'vunion']){ const k = D.kinds.find(x => x.id === id); ok(k && k.how.length >= 3 && D.decks.some(d => d.id === k.tryIt), id + ': not explained, or no deck to try'); if (k) for (const [c] of k.pics) ok(D.decks.find(d => d.id === k.tryIt)?.cards[c], `${id}: its deck lacks ${c}`); }
const pics = [...D.kinds.flatMap(k => k.pics.map(p => p[0])), ...[...js.matchAll(/'([0-9A-Z]{2,6}\|\d+)'/g)].map(m => m[1])];
for (const k of pics){ const [c, num] = k.split('|'); ok(sets[c] && sets[c].cards.some(x => x.num === +num), 'no such card in our sets: ' + k); }
for (const k of [...js.matchAll(/(?:nameOf\(|D\.cards\[)'([^']+)'/g)].map(m => m[1])) ok(D.cards[k], 'How to play uses a card without details: ' + k);
if (bad.length){ console.error(`deck guides: ${bad.length} of ${n} checks failed\n  ` + bad.slice(0, 30).join('\n  ')); process.exit(1); }
console.log(`deck guides: ${n} checks passed (${D.decks.length} decks, ${D.games} matches each)`);
