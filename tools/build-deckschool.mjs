// v71 Deck School: plays the practice games behind the numbers on the Deck School page and writes public/deckschool.json
// (the example deck, its variations with their results, the six fixed rival decks, and the card data they need).
//   node tools/build-deckschool.mjs [games per deck = 6000]     about 2 minutes on 12 cores
// Run it again whenever Battle's rules, card reading or computer player change, or the page's numbers go stale
// (tools/test/deckschool-check.mjs, in the deploy gate, fails when they have drifted far).
// Both sides are played by the Rival's own Hard player (simGame in public/battle.js). Every deck gets the same shuffles, the same
// six rivals and the same share of going first. The rival decks (tools/deckschool-rivals.json) came from the app's own buildFull.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import {fileURLToPath} from 'node:url'; import {Worker, isMainThread, workerData, parentPort} from 'node:worker_threads';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TID = {SVI: 'sv01', PAL: 'sv02', OBF: 'sv03', PAR: 'sv04', TEF: 'sv05', TWM: 'sv06', MEG: 'me01', PFL: 'me02'};
const C = {char: 'PFL|11', chml: 'PFL|12', zard: 'OBF|125', vulp: 'TWM|26', nine: 'TWM|27', molt: 'PFL|14', res: 'SVI|189', iono: 'PAL|185', nem: 'SVI|180', ub: 'SVI|196', nest: 'SVI|181',
  pof: 'TEF|144', candy: 'SVI|191', boss: 'PAL|172', sw: 'SVI|194', rod: 'PAL|188', po: 'SVI|188', gb: 'PAL|183', gear: 'SVI|186', bask: 'SVI|184'};
const BASE = {char: 4, chml: 2, zard: 3, vulp: 2, nine: 2, molt: 2, res: 4, iono: 3, nem: 3, ub: 4, nest: 4, pof: 2, candy: 3, boss: 2, sw: 2, rod: 2, gb: 2, po: 2};
// id: [cards changed from the example deck, Energy]
const DECKS = {
  e4: [{gb: 2, nem: 1, iono: 1, gear: 2, pof: 2}, {Fire: 4}], e6: [{gb: 2, nem: 1, iono: 1, gear: 2}, {Fire: 6}], e8: [{gb: 2, nem: 1, iono: 1}, {Fire: 8}], e10: [{nem: 1, iono: 1}, {Fire: 10}],
  base: [{}, {Fire: 12}], e14: [{po: -2}, {Fire: 14}], e16: [{po: -2, gb: -2}, {Fire: 16}], e18: [{po: -2, gb: -2, sw: -2}, {Fire: 18}], e20: [{po: -2, gb: -2, sw: -2, rod: -2}, {Fire: 20}],
  one: [{po: -1}, {Fire: 13}],                                   // one Potion becomes one Energy
  split: [{}, {Fire: 6, Water: 6}],                              // half the Energy is a type nobody in the deck needs
  nores: [{res: -4, po: 2, bask: 2}, {Fire: 12}],                // four Professor's Research become four healing cards
  noub: [{ub: -4, po: 2, bask: 2}, {Fire: 12}],                  // four Ultra Ball become four healing cards
  top: [{char: -2, chml: 1, zard: 1}, {Fire: 12}],               // the evolution line upside down: 2-3-4 instead of 4-2-3
  thin: [{char: -1, vulp: -2, nine: -2, molt: -2, po: 2, gb: 2, bask: 3}, {Fire: 12}], // only three Basics
};
export function cardsOf(id){ const o = {}; for (const [k, n] of Object.entries(BASE)) o[C[k]] = n; for (const [k, n] of Object.entries(DECKS[id][0])){ o[C[k]] = (o[C[k]] || 0) + n; if (o[C[k]] < 0) throw new Error(id + ': ' + k); if (!o[C[k]]) delete o[C[k]]; } return o; }
async function cardData(){
  const src = fs.readFileSync(path.join(ROOT, 'tools/test/duel-check.mjs'), 'utf8'), trim = new Function('c', src.match(/function trim\(c\) \{([\s\S]*?)\n\}/)[1]);
  const rivals = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/deckschool-rivals.json'), 'utf8')), want = new Set(rivals.flatMap(r => Object.keys(r.cards)));
  for (const id in DECKS) for (const k in cardsOf(id)) want.add(k);
  const out = {}, list = [...want].sort();
  for (let i = 0; i < list.length; i += 12) await Promise.all(list.slice(i, i + 12).map(async key => { const [code, n] = key.split('|');
    const r = await fetch(`https://api.tcgdex.net/v2/en/cards/${TID[code]}-${String(n).padStart(3, '0')}`); if (!r.ok) throw new Error(key + ' ' + r.status); out[key] = trim(await r.json()); }));
  return {cards: Object.fromEntries(list.map(k => [k, out[k]])), rivals};
}
// the same reading of the games on the page (public/deckschool.js) and here
export async function engine(cards){
  await import(new URL('../src/battle-env.js', import.meta.url)); await import(new URL('../public/battle.js', import.meta.url)); await import(new URL('../public/deckschool.js', import.meta.url));
  for (const k in cards) globalThis.window.PPB.SETS[k.split('|')[0]] = {name: '', cards: [], printed: 999};
  globalThis.window.PPBBattle.school.addCards(cards); return globalThis.window.PPBSchool;
}
if (!isMainThread && workerData && workerData.deck){   // (deckschool-autodecks.mjs has workers of its own)
  const S = await engine(workerData.cards), {deck, rivals, from, to} = workerData;
  parentPort.postMessage(await S.playGames(deck, rivals, from, to));
} else if (isMainThread && process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)){
  const N = +process.argv[2] || 6000, {cards, rivals} = await cardData(), S = await engine(cards), jobs = [], CH = 750, tot = {};
  for (const id in DECKS){ const n = Object.values(cardsOf(id)).reduce((a, b) => a + b, 0) + Object.values(DECKS[id][1]).reduce((a, b) => a + b, 0); if (n !== 60) throw new Error(`${id} has ${n} cards`);
    for (let a = 0; a < N; a += CH) jobs.push({id, from: a, to: Math.min(N, a + CH)}); }
  const next = async () => { for (let j; (j = jobs.shift());){ const r = await new Promise((res, rej) => { const w = new Worker(fileURLToPath(import.meta.url), {workerData: {cards, rivals, deck: {cards: cardsOf(j.id), en: DECKS[j.id][1]}, from: j.from, to: j.to}}); w.on('message', res); w.on('error', rej); });
    tot[j.id] = S.addUp(tot[j.id], r); } };
  await Promise.all(Array.from({length: Math.max(1, os.cpus().length - 2)}, next));
  const decks = {}; for (const id in DECKS){ decks[id] = {cards: cardsOf(id), en: DECKS[id][1], r: tot[id]}; console.log(id.padEnd(6), JSON.stringify(S.summary(tot[id]))); }
  fs.writeFileSync(path.join(ROOT, 'public/deckschool.json'), JSON.stringify({games: N, made: new Date().toISOString().slice(0, 10), decks, rivals, cards}));
  console.log('wrote public/deckschool.json', fs.statSync(path.join(ROOT, 'public/deckschool.json')).size, 'bytes');
}
