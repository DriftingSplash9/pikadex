// v145: opens thousands of packs of every product Pika Mart sells, with the shop's own code (public/shop.js) and real card data.
// No card from another set, the right number of cards, and no card of the set that can never come. Usage: node tools/test/packs-check.mjs [packs per set]
import fs from 'node:fs'; import path from 'node:path'; import {fileURLToPath} from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), N = +process.argv[2] || 1500, read = f => fs.readFileSync(path.join(ROOT, 'public', f), 'utf8');
const src = read('shop.js'), S = JSON.parse(read('sets.json')).sets, I = JSON.parse(read('setinfo.json')).sets, products = JSON.parse(read('store.json')).products;
const a = src.indexOf('const TIER_OF ='), z = src.indexOf("// what a product's packs are like"); if (a < 0 || z < a) throw new Error('shop.js: pack code not found');
let bad = 0; const ok = (c, m) => { if (!c) bad++; if (!c || process.env.V) console.log((c ? 'ok   ' : 'FAIL ') + m); };
const P = {SETS: S, gameSet: c => !!(S[c] && !S[c].promo && !/mcdonald/i.test(S[c].name))};
const fins = c => [...(c.reg != null || c.rh == null ? ['R'] : []), ...(c.rh != null ? ['RH'] : [])], item = (k, c, f) => ({code: k, num: c.num, f, v: 0}), kind = f => f === 'RH' ? 'rev' : 'n';
const deal = (slots, pools) => slots.map(s => { const L = pools[s.k][0]; return L[Math.floor(Math.random() * L.length)]; });
const shop = new Function('P', 'finsOf', 'fpItem', 'fpKind', 'drawSlots', 'INFO', src.slice(a, z).replace('let RAR = null;', 'let RAR = INFO;') + '\nreturn {rollPack, tierPools, oddsFor, packKind, LAYOUT};')(P, fins, item, kind, deal, I);
const seen = new Set(); let sets = 0, packs = 0;
for (const p of products){ if (!p.code || !p.packs) continue; const jp = p.era === 'Japanese', st = {code: p.code, jp, big: jp && p.packs <= 10}, key = p.code + shop.packKind(st); if (seen.has(key)) continue; seen.add(key); sets++;
  const own = new Set([p.code, ...Object.keys(S).filter(k => S[k].subOf === p.code), ...(p.code === '30C' ? ['30CC'] : [])]), size = shop.LAYOUT[shop.packKind(st)].length; let alien = 0, wrong = 0;
  for (let i = 0; i < N; i++){ const L = shop.rollPack(st); packs++; if (L.length !== size || L.some(e => !e)) wrong++; for (const e of L) if (e && !own.has(e.code)) alien++; }
  ok(!alien, `${p.code}: every card is from its own set (${alien} not)`); ok(!wrong, `${p.code}: every pack has ${size} cards`);
  // which kinds of card can come at all: the ones a slot deals by itself, and the ones with odds in a slot
  const pools = shop.tierPools(p.code), O = shop.oddsFor(st), can = new Set(['C', 'U', 'rev', 'any', 'R']); for (const sl of shop.LAYOUT[shop.packKind(st)]) for (const [t] of O[sl] || []) can.add(t);
  if (shop.packKind(st) === 'c30') can.add('PIK'); if (!(O.R || []).every(([t, c]) => t !== 'DR' || c < 1) && !(O.A || []).some(([t]) => t === 'R')) can.delete('R');
  if (!pools.C || !pools.R) can.add('RH');
  const never = Object.keys(pools).filter(t => t !== 'any' && !can.has(t)); ok(!never.length, `${p.code} ${S[p.code].name}: every kind of card can come (never: ${never.map(t => t + ' ' + pools[t][0].length).join(', ')})`); }
console.log(`packs-check: ${packs} packs of ${sets} sets, ${bad ? bad + ' FAILED' : 'all passed'}`); process.exit(bad ? 1 : 0);
