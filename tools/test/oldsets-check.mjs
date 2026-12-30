// v105: the computer plays itself with decks built from one set at a time, mostly older ones, so the newly read attacks are chosen and played by
// its own code too. Fails on a crash, a match without an end, or a set no deck can be built from.
//   node tools/test/oldsets-check.mjs [matches per set=20] [set,set...]
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
{ let r = 4242; Math.random = () => { r = (r * 1103515245 + 12345) & 0x7fffffff; return r / 0x80000000; }; }
await import(new URL('../../src/battle-env.js', import.meta.url)); await import(new URL('../../public/battle.js', import.meta.url));
const B = globalThis.window.PPBBattle, T = B._test, N = +process.argv[2] || 20, SETS = (process.argv[3] || 'XY,FFI,PRC,BKT,FCO,EVO,GRI,BUS,CES,LOT,UNB,UNM,CEC,PLS,LTR,DAA,LOR,TWM').split(',');
let bad = 0, games = 0; const used = new Set(), why = {};
for (const code of SETS){
  const cards = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/bd', code + '.json'), 'utf8')).cards, st = T.bt.stats = {}; T.bt.g = null; globalThis.window.PPB.SETS[code] = { name: code, cards: [], printed: 999 };
  for (const [n, c] of Object.entries(cards)) if ((c.cat === 'Pokemon' && c.hp > 0 && c.attacks.length) || c.cat === 'Trainer') st[code + '|' + n] = c;
  const deck = () => T.buildFull(T.poolMons(), T.poolTrainers(), 'auto', undefined, 'normal');
  for (let i = 0; i < N; i++){ const a = deck(), b = deck(); if (!a || !b){ bad++; console.log('FAIL no deck from', code); break; }
    for (const x of [...a.list, ...b.list]) for (const t of x.s.attacks || []) if (t.effect) used.add(t.effect);
    const r = await B.simGame(a, b, 1000 + i * 77, i % 2 === 0); games++; if (r.crash){ bad++; console.log('FAIL', code, 'match', i, r.crash); } else why[r.why] = (why[r.why] || 0) + 1; }
}
console.log(`oldsets-check: ${games} matches from ${SETS.length} sets, ${used.size} attack texts in the decks, ended by ${JSON.stringify(why)}, ${bad} failed`); process.exit(bad ? 1 : 0);
