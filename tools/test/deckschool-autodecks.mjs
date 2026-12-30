// v71 Deck School: the "64 decks Battle built" test quoted on the page. Not in the deploy gate (it needs card files on disk).
// Builds decks with the app's own buildFull, then plays each as built and with 4 fewer, 4 more and 8 more Basic Energy
// (more: healing, Tools and similar Trainers come out first; fewer: Nemona and Great Ball go in), against the six Deck School rivals.
//   node tools/test/deckschool-autodecks.mjs [decks = 64] [games per version = 300]
// Card files: tools/.dex-cache/duel-cards-<set>.json, fetched by duel-check.mjs (git-ignored).
import fs from 'node:fs'; import os from 'node:os'; import {fileURLToPath} from 'node:url'; import {Worker, isMainThread, workerData, parentPort} from 'node:worker_threads';
import {engine} from '../build-deckschool.mjs';
const D = JSON.parse(fs.readFileSync(new URL('../../public/deckschool.json', import.meta.url), 'utf8')), KS = [-4, 0, 4, 8];
const FILL = /Potion|Hammer|Grunt|Helmet|Band|Belt|Cape|Board|Charm|Basket|Ice Cream|Cook|Catcher|Plate|Vest|Punch|Brace|Court|Mesagoza|Artazon|Store|Studio|Center|Tower|Lab|Wasteland|Pal Pad|Miriam|Energy Switch|Energy Retrieval|Energy Search|Chestplate/, KEEP = /Research|Ultra|Candy|Iono|Nest/;
if (!isMainThread){
  const cards = {}, {decks, games, no} = workerData; let seed = 1000 + no * 77; Math.random = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x80000000; };
  for (const c of ['SVI', 'PAL', 'OBF', 'MEG', 'PFL', 'TWM', 'PAR', 'TEF']) for (const [n, x] of Object.entries(JSON.parse(fs.readFileSync(new URL(`../.dex-cache/duel-cards-${c}.json`, import.meta.url), 'utf8')))) if ((x.cat === 'Pokemon' && x.attacks.length) || x.cat === 'Trainer' || x.energy === 'Special') cards[c + '|' + n] = x;
  const S = await engine({...cards, ...D.cards}), T = globalThis.window.PPBBattle._test, out = {}, en = [], sp = [];
  Object.assign(T.bt.stats, cards);
  const count = a => a.reduce((o, k) => (o[k] = (o[k] || 0) + 1, o), {});
  for (let i = 0; i < decks; i++){
    T.bt.past.me = {m: [], t: []}; const d = T.buildFull(T.poolMons(), T.poolTrainers(), 'auto', undefined, 'normal'); if (!d) throw new Error('no deck built');
    en.push(d.energy.length); sp.push(d.list.filter(x => x.s.cat === 'Energy').length);
    for (const k of KS){ const list = d.list.slice(), e = d.energy.slice(); let n = 0;
      const drop = ok => { for (let j = list.length - 1; j >= 0 && n < k; j--) if (list[j].s.cat === 'Trainer' && ok(list[j].s.name)){ list.splice(j, 1); n++; } };
      if (k > 0){ drop(x => FILL.test(x)); drop(x => !KEEP.test(x)); const ts = [...new Set(e)]; for (let q = 0; q < n; q++) e.push(ts[q % ts.length]); }
      if (k < 0) for (let q = 0; q < -k; q++){ e.splice(q % e.length, 1); const nm = q % 2 ? 'Nemona' : 'Great Ball'; list.push(T.poolTrainers().find(x => x.s.name === nm)); }
      out[k] = S.addUp(out[k], await S.playGames({cards: count(list.map(x => x.key)), en: count(e)}, D.rivals, 0, games)); } }
  parentPort.postMessage({out, en, sp});
} else {
  const N = +process.argv[2] || 64, G = +process.argv[3] || 300, W = Math.min(8, Math.max(1, os.cpus().length - 2)), per = Math.ceil(N / W), S = await engine(D.cards), tot = {}, en = [], sp = [];
  await Promise.all(Array.from({length: W}, (_, no) => new Promise((res, rej) => { const w = new Worker(fileURLToPath(import.meta.url), {workerData: {decks: per, games: G, no}}); w.on('error', rej); w.on('message', r => { for (const k of KS) tot[k] = S.addUp(tot[k], r.out[k]); en.push(...r.en); sp.push(...r.sp); res(); }); })));
  const rg = a => `${Math.min(...a)} to ${Math.max(...a)}`; console.log(`${en.length} decks: ${rg(en)} Basic Energy, ${rg(sp)} Special Energy`);
  for (const k of KS) console.log(String(k > 0 ? '+' + k : k).padStart(3), 'Energy', JSON.stringify(S.summary(tot[k])));
}
