// v143: Master, the level above Hard. Its deck comes from the deck guides and knows nothing of yours, a match starts even when the guides don't load,
// it says nothing about its deck until the end, the card it plans to search for is the card it takes, and it wins more than Hard's way of playing.
// That it doesn't look at your hidden cards is checked in fx119-check.mjs (plan), and that only Master and Hard look ahead in hard-check.mjs.
//   node tools/test/fx143-check.mjs      exits 1 on any failure
import fs from 'node:fs'; import path from 'node:path'; import { execFile } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), GUIDE = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/deckguide.json'), 'utf8'));
let bad = 0, ok = 0; const check = (c, msg) => { if (c) ok++; else { bad++; console.log('FAIL', msg); } };
const lab = new Promise(res => execFile(process.execPath, [path.join(ROOT, 'tools/battle-lab.mjs'), 'master:master', 'mix:hard', '24', '7'], { env: { ...process.env, LAB_THREADS: '4', LAB_MOST: '4', LAB_M: '{"most":8,"least":8}' }, maxBuffer: 1e8 }, (e, out, err) => res(e ? String(err || e) : out)));
let r0 = 5; const seedAll = n => { r0 = n; }; Math.random = () => { r0 = (r0 + 0x6D2B79F5) | 0; let t = Math.imul(r0 ^ r0 >>> 15, 1 | r0); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
globalThis.scrollTo = () => {}; let down = false, asked = 0; globalThis.fetch = async u => { asked++; if (down || u !== '/deckguide.json') throw new Error('offline'); return { ok: true, json: async () => structuredClone(GUIDE) }; };
await import(new URL('../../src/battle-env.js', import.meta.url)); await import(new URL('../../public/battle.js', import.meta.url));
const T = window.PPBBattle._test, bt = T.bt, P = window.PPB, sets = {};
for (const code of ['SVI', 'PAL', 'TEF', 'TWM', 'MEG']) { P.SETS[code] = { name: code, cards: [], printed: 999 }; for (const [n, c] of Object.entries(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/bd', code + '.json'), 'utf8')).cards)) sets[code + '|' + n] = c; }
for (const k in GUIDE.cards) P.SETS[k.split('|')[0]] ??= { name: k.split('|')[0], cards: [], printed: 999 };
const start = async () => { bt.stats = { ...sets }; bt.sets = ['SVI', 'PAL', 'TEF', 'TWM', 'MEG']; bt.g = null; bt.err = ''; bt.mode = 'full'; bt.level = 'master'; bt.full = T.buildFull(T.poolMons(), T.poolTrainers(), 'auto', undefined, 'normal'); await T.beginMatch(false); return bt.g; };

// the guides can't be read: a random deck, still played like Master
down = true; { const g = await start(); check(!!g && g.phase === 'setup' && !g.master, `a match starts without the deck guides (${bt.err})`); check(asked > 0, 'it did ask for them'); } down = false;
// its decks
const good = GUIDE.decks.filter(d => d.start && d.win >= 80), seen = {}, last = []; check(good.length >= 8, `enough strong decks to pick from (${good.length})`);
for (let n = 0; n < 60; n++) { seedAll(100 + n * 31); const d = await T.masterDeck(); if (!d) { check(false, 'a Master deck was built'); continue; } const D = good.find(x => x.name === d.master);
  check(!!D, `${d.master} is one of the strong guide decks`); check(d.list.length + d.energy.length === 60, `${d.master} has 60 cards`); check(!last.slice(-3).includes(d.master), `${d.master} came again within three matches`); last.push(d.master); seen[d.master] = 1; }
check(Object.keys(seen).length === good.length, `every strong deck comes up (${Object.keys(seen).length} of ${good.length})`);
// the same luck gives the same deck whatever you brought; nothing at the start names it, the end does
for (let n = 0; n < 4; n++) { const names = []; for (const mine of ['Fire', 'Water']) { P.prefs.btMaster = []; bt.g = null; bt.ftype = mine; seedAll(900 + n); names.push((await T.masterDeck()).master); } check(names[0] === names[1], 'its deck does not depend on yours'); }
{ seedAll(77); const g = await start(); check(!!g && !!g.master && !g.tour, `a Master match has a guide deck (${bt.err})`); check(!g.log.some(l => l.t.includes(g.master)), 'its deck is not named at the start'); }
// Easy, Normal and Hard don't get one
for (const level of ['easy', 'normal', 'hard']) { bt.g = null; bt.level = level; await T.beginMatch(false); check(!!bt.g && !bt.g.master, `${level} keeps its random deck`); }
// the card it settled on is the card it takes, when that card is in the deck; once only
{ bt.g = { R: T.LEARN, sim: true, me: {}, ai: { want43: { nm: 'B' } } }; const cards = ['A', 'B', 'C'].map(name => ({ kind: 'mon', s: { name, types: [] } })), o = { title: 'pick a card from your deck', cards, max: 1, ai: () => [0, 1, 2] }, was = bt.g; let l;
  try { l = await T.choose('ai', { ...o, title: 'pick a card from your hand to discard' }); check(l[0] === 0 && !!was.ai.want43, 'a discard is not changed by it'); l = await T.choose('ai', o); check(l[0] === 1 && l.length === 1, 'it takes the card it planned to'); l = await T.choose('ai', o); check(l[0] === 0, 'and only once'); } catch (e) { check(false, 'the search test broke: ' + e.stack); } bt.g = null; }
const out = await lab, m = out.match(/: ([\d.]+)% of (\d+)/); console.log(out.trim()); check(!!m && +m[2] === 24 && !/BROKE/.test(out), 'the matches were played'); check(!!m && +m[1] > 60, 'Master wins clearly more than Hard would');
console.log(bad ? `${bad} failure(s)` : `fx143-check: all passed (${ok})`); process.exit(bad ? 1 : 0);
