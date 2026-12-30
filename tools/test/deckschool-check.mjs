// v71 Deck School: the numbers on the page must still match the Battle engine. Plays fresh runs of the main decks from
// public/deckschool.json with the page's own playGames and compares the win rates; also checks that every deck holds 60 legal cards,
// that every game ends without a crash, that the odds maths is right, and that practice games save nothing.
//   node tools/test/deckschool-check.mjs           (exits 1 on any failure; about 15 s)
//   node tools/test/deckschool-check.mjs broken    (test the test: the decks lose their Energy, so it must fail)
// If it fails after a change to Battle's rules or computer player: run  node tools/build-deckschool.mjs  and read the page again.
import fs from 'node:fs';
import {engine} from '../build-deckschool.mjs';
const D = JSON.parse(fs.readFileSync(new URL('../../public/deckschool.json', import.meta.url), 'utf8'));
let bad = 0, ok = 0; const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } };
const S = await engine(D.cards), sum = o => Object.values(o).reduce((a, b) => a + b, 0), names = d => { const n = {}; for (const [k, v] of Object.entries(d.cards)){ const c = D.cards[k]; if (!c) { check(false, 'no card data for ' + k); continue; } n[c.name] = (n[c.name] || 0) + v; } return n; };
for (const [id, d] of [...Object.entries(D.decks), ...D.rivals.map((r, i) => ['rival ' + (i + 1), r])]){
  check(sum(d.cards) + sum(d.en) === 60, `${id}: ${sum(d.cards) + sum(d.en)} cards, not 60`);
  for (const [n, v] of Object.entries(names(d))) check(v <= 4, `${id}: ${v} copies of ${n}`); }
// odds against numbers worked out by counting: 8 of 60 in 8 cards = 1 - C(52,8)/C(60,8)
const none = (n, seen) => { let p = 1; for (let i = 0; i < seen; i++) p *= (60 - n - i) / (60 - i); return p; };
for (const [n, seen] of [[8, 8], [12, 8], [8, 7]]) check(Math.abs(S.atLeast(1, n, seen) - 100 * (1 - none(n, seen))) < 1e-6, `odds of 1 of ${n} in ${seen} cards`);
const before = JSON.stringify(globalThis.window.PPB.prefs || {}), N = 360, TOL = 9, off = 5e6, got = {};   // 9 points is over 3 standard errors at 360 games
for (const id of ['e4', 'e8', 'base', 'e16', 'split', 'nores', 'thin']){
  const d = D.decks[id], deck = process.argv[2] === 'broken' ? {cards: {...d.cards, 'SVI|188': (d.cards['SVI|188'] || 0) + sum(d.en)}, en: {}} : d;
  try { got[id] = S.summary(await S.playGames(deck, D.rivals, off, off + N)).win; } catch (e) { check(false, `${id}: a game crashed: ${e.message}`); continue; }
  const said = S.summary(d.r).win; check(Math.abs(got[id] - said) <= TOL, `${id}: the page says ${said}% won, the engine now gives ${got[id]}% (${N} games)`); }
// v113: Charizard ex fetches its own Energy, so from 8 up the count matters little; 4 is still far too few
check(got.e4 < got.e8 - 10 && got.e4 < got.e16 - 10 && got.split < got.base, `the order of the lessons still holds (${JSON.stringify(got)})`);
check(JSON.stringify(globalThis.window.PPB.prefs || {}) === before, 'practice games changed the saved settings');
console.log(`deck school: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
