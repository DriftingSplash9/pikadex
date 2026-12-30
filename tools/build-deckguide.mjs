// v141 Deck guides: plays the test matches behind the numbers on the type pages and writes public/deckguide.json (the decks and words of
// tools/deckguides.mjs, the tournament lists of tools/deckguide-lists.json, their results, and the card data they need).
//   node tools/build-deckguide.mjs [games per deck = 600]     about 5 minutes on 12 cores
//   node tools/build-deckguide.mjs words                      only the words changed: keeps the results, and stops if a deck's cards changed
// Both sides are played by the Rival's own Hard player, against the six fixed rival decks Deck School uses (tools/deckschool-rivals.json).
// Run it again when a deck or Battle's rules change; tools/test/deckguide-check.mjs, in the deploy gate, says when it is needed.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import {fileURLToPath} from 'node:url'; import {Worker, isMainThread, workerData, parentPort} from 'node:worker_threads';
import {engine} from './build-deckschool.mjs'; import {START, REAL, TRY, TR, ALT, TYPES, KINDS} from './deckguides.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), json = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
export function guides(){
  const lists = json('tools/deckguide-lists.json'), rivals = json('tools/deckschool-rivals.json'), bd = {}, cards = {};
  const decks = [...START, ...REAL.map(([id, type, pics, what]) => ({id: 'real-' + id, type, pics, what, ...lists[id]})), ...TRY];
  const stat = k => { const [c, n] = k.split('|'); bd[c] = bd[c] || json(`public/bd/${c}.json`).cards; if (!bd[c][n]) throw new Error('no card data for ' + k); return bd[c][n]; };
  for (const d of [...decks, ...rivals]) for (const k of Object.keys(d.cards)) cards[k] = stat(k);
  for (const [k] of ALT) cards[k] = stat(k);
  return {decks, rivals, cards};
}
if (!isMainThread && workerData && workerData.guide){ const {decks, rivals, cards} = guides(), S = await engine(cards);
  parentPort.on('message', async j => parentPort.postMessage({id: j.id, r: await S.playGames(decks.find(d => d.id === j.id), rivals, j.from, j.to)})); parentPort.postMessage({}); }
else if (isMainThread && process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)){
  const WORDS = process.argv[2] === 'words', was = WORDS ? json('public/deckguide.json') : null, N = WORDS ? was.games : +process.argv[2] || 600, {decks, cards} = guides(), S = await engine(cards), jobs = [], tot = {}, sum = o => Object.values(o).reduce((a, b) => a + b, 0);
  const same = (a, b) => JSON.stringify([a.cards, a.en]) === JSON.stringify([b.cards, b.en]);
  if (WORDS) for (const d of decks){ const o = was.decks.find(x => x.id === d.id); if (!o || !same(o, d)) throw new Error(d.id + ' has other cards now: play the matches again'); d.win = o.win; }
  else for (const d of decks){ if (sum(d.cards) + sum(d.en) !== 60) throw new Error(`${d.id} has ${sum(d.cards) + sum(d.en)} cards`); for (let a = 0; a < N; a += 60) jobs.push({id: d.id, from: a, to: Math.min(N, a + 60)}); }
  if (!WORDS) await Promise.all(Array.from({length: Math.max(1, os.cpus().length - 3)}, () => new Promise((res, rej) => { const w = new Worker(fileURLToPath(import.meta.url), {workerData: {guide: 1}}); w.on('error', rej);
    w.on('message', m => { if (m.r) tot[m.id] = S.addUp(tot[m.id], m.r); const j = jobs.shift(); if (j) w.postMessage(j); else w.terminate().then(res); }); })));
  if (!WORDS) for (const d of decks){ d.win = Math.round(S.summary(tot[d.id]).win); console.log(d.id.padEnd(12), d.win + '%'); }
  const own = {}; for (const k of [...decks.flatMap(d => Object.keys(d.cards)), ...ALT.map(a => a[0])]) own[k] = cards[k];
  fs.writeFileSync(path.join(ROOT, 'public/deckguide.json'), JSON.stringify({games: N, made: WORDS ? was.made : new Date().toLocaleDateString('en-CA'), decks, tr: TR, alt: ALT, types: TYPES, kinds: KINDS, cards: own}));
  console.log('wrote public/deckguide.json', fs.statSync(path.join(ROOT, 'public/deckguide.json')).size, 'bytes');
}
