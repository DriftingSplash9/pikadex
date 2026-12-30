// v143 Battle lab: how much of a match is the deck and how much is the play. Whole full-rules matches, the computer on both sides.
//   node tools/battle-lab.mjs "<deck>:<play>" "<deck>:<play>" [matches=200] [seed=1]      e.g. "master:master" "mix:hard"
// deck: mix (the app's random deck, "Quick mix"), easy, hard (what the Rival brings at Hard), tour (a tournament list), guide (a deck of the
//   guides), master (what the Rival brings at Master), same (the first side's own deck: only the play differs)
// play: plain (Normal's way of playing), hard, master. LAB_MOST=n: tries for each decision (6). LAB_THREADS=n (8).
// LAB_MS=1: think for as long as on the site, instead of a fixed number of tries (0.3 is about a phone; keep the computer free, or the times are wrong).
// Every pair of matches uses the same two decks and the same shuffles twice, with each side going first once. Prints the first side's share of wins.
import fs from 'node:fs'; import path from 'node:path'; import {fileURLToPath} from 'node:url'; import {Worker, isMainThread, workerData, parentPort} from 'node:worker_threads';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), json = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
if (isMainThread){
  const [, , a, b, n = 200, seed = 1] = process.argv, pairs = Math.ceil(n / 2), threads = +process.env.LAB_THREADS || 8, tot = {w: 0, n: 0, pairs: [], turns: 0, prize: [], crash: [], by: {}, seen: [], t0: Date.now()}; let next = 0;
  await Promise.all(Array.from({length: Math.min(threads, pairs)}, () => new Promise((res, rej) => { const w = new Worker(fileURLToPath(import.meta.url), {workerData: {a, b, seed: +seed}}); w.on('error', rej);
    w.on('message', m => { if (m.g) for (const r of m.g){ if (r.crash){ tot.crash.push(r.crash); continue; } tot.n++; tot.w += r.won === 'a'; tot.turns += r.turns; const k = tot.by[m.name] || (tot.by[m.name] = [0, 0]); k[0] += r.won === 'a'; k[1]++; } if (m.g) (tot.seen.push(...m.seen), tot.pairs).push(m.g.filter(r => r.won === 'a').length / 2);
      if (process.env.LAB_LOG && tot.n % 10 === 0) fs.writeFileSync(process.env.LAB_LOG, `${a} vs ${b}: ${tot.w} of ${tot.n} so far, ${((Date.now() - tot.t0) / 1000).toFixed(0)} s`);
      if (next < pairs) w.postMessage(next++); else w.terminate().then(res); }); })));
  const p = tot.w / tot.n, mean = tot.pairs.reduce((x, y) => x + y, 0) / tot.pairs.length, se = Math.sqrt(tot.pairs.reduce((s, x) => s + (x - mean) ** 2, 0) / tot.pairs.length / tot.pairs.length);
  console.log(`${a} vs ${b}: ${(100 * p).toFixed(1)}% of ${tot.n} (+/- ${(196 * se).toFixed(1)}), ${(tot.turns / tot.n).toFixed(1)} rounds, ${((Date.now() - tot.t0) / 1000).toFixed(0)} s${tot.crash.length ? ', BROKE ' + tot.crash.length + ': ' + tot.crash[0] : ''}`);
  if (tot.seen.length){ let turns = 0, last = null; for (const x of tot.seen){ if (x[0] !== last) turns++; last = x[0]; } const av = i => tot.seen.reduce((s, x) => s + x[i], 0) / tot.seen.length; console.log(`   Master thought ${(tot.seen.length / turns).toFixed(1)} times a turn, ${av(1).toFixed(0)} ms and ${av(2).toFixed(0)} tries each, ${(tot.seen.reduce((s, x) => s + x[1], 0) / turns / 1000).toFixed(1)} s a turn`); }
  if (process.env.LAB_BY) for (const [k, [w, m]] of Object.entries(tot.by).sort((x, y) => y[1][0] / y[1][1] - x[1][0] / x[1][1])) console.log('  ', k.padEnd(34), Math.round(100 * w / m) + '%', 'of', m);
} else {
  let s = 1; const rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; Math.random = rnd;
  await import(new URL('../src/battle-env.js', import.meta.url)); await import(process.env.LAB_ENGINE ? new URL('file:///' + process.env.LAB_ENGINE) : new URL('../public/battle.js', import.meta.url));
  const B = globalThis.window.PPBBattle, T = B._test, {bt, LOOK} = T, all = {}, codes = [];
  const NEW = 'MEG PFL ASC POR CRI PBL DLR 30C'.split(' '), SV = 'SVI PAL OBF MEW PAR PAF TEF TWM SFA SCR SSP PRE JTG DRI BLK WHT'.split(' '), era = c => NEW.includes(c) ? 0 : SV.includes(c) ? 1 : 3;
  for (const f of fs.readdirSync(path.join(ROOT, 'public/bd'))){ const code = f.slice(0, -5), cards = json('public/bd/' + f).cards; let n = 0; globalThis.window.PPB.SETS[code] = {name: code, cards: [], printed: 999};
    for (const k in cards){ const c = cards[k]; if ((c.cat === 'Pokemon' && c.hp > 0 && c.attacks?.length) || c.cat === 'Trainer' || (c.cat === 'Energy' && c.text)){ all[code + '|' + k] = c; n++; } } if (n > 60) codes.push(code); }
  bt.stats = all; bt.mode = 'full'; const most = +process.env.LAB_MOST || 6; Object.assign(LOOK, {still: true, most, ms: 1e9}); if (T.LOOKM) Object.assign(T.LOOKM, {still: true, ms: 1e9, ...(process.env.LAB_M ? JSON.parse(process.env.LAB_M) : {})});
  globalThis.fetch = async () => ({ok: true, json: async () => json('public/deckguide.json')}); // the deck guides, for masterDeck
  if (process.env.LAB_MS){ const x = +process.env.LAB_MS; Object.assign(LOOK, {most: 24, least: 4, ms: 260 * x}); Object.assign(T.LOOKM, {ms: 650 * x, seen: []}); }
  const {START} = await import('./deckguides.mjs'), tours = T.TOUR, pick = l => l[Math.floor(rnd() * l.length)], card = k => { const s = all[k]; if (!s) throw new Error('no card ' + k); const [code, num] = k.split('|'), x = {key: k, code, num: +num, s}; return s.cat === 'Pokemon' ? x : {...x, fx: T.trFx(s)}; };
  const guide = d => ({type: d.type, name: d.name, list: Object.entries(d.cards).flatMap(([k, n]) => Array(n).fill(0).map(() => card(k))), energy: Object.entries(d.en).flatMap(([t, n]) => Array(n).fill(t))});
  const past = {m: [], t: []}, build = L => { for (;;){ const d = T.buildFull(T.poolMons(), T.poolTrainers(), 'auto', undefined, L); if (d) return {...d, name: d.type}; } };
  const deck = async (k, i) => { bt.g = null; const [kind, id] = k.split('='); if (kind === 'mix') return T.forSide('me', () => build('normal')); if (kind === 'easy') return T.forSide('ai', () => build('easy')); if (kind === 'hard'){ bt.level = 'hard'; for (;;){ const d = T.rivalFull(); if (d) return {...d, name: d.type}; } }
    if (kind === 'tour'){ const D = tours[i % tours.length]; return {...await T.tourDeck(D), name: D.name}; } if (kind === 'guide') return guide(id ? START.find(d => d.id === id) : START[i % START.length]); if (kind === 'master'){ const d = await T.masterDeck(id); return {...d, name: d.master}; } throw new Error('deck? ' + k); };
  const PLAY = {plain: 0, hard: 1, master: 2}, [da, pa] = workerData.a.split(':'), [db, pb] = workerData.b.split(':');
  parentPort.on('message', async i => { s = workerData.seed * 1000003 + i * 7919; bt.past.me = {m: [], t: []}; bt.past.ai = {m: [], t: []}; bt.sets = codes.map(c => [era(c) + rnd() * 4, c]).sort((x, y) => x[0] - y[0]).slice(0, 8).map(x => x[1]);
    const a = await deck(da, i), b = db === 'same' ? a : await deck(db, Math.floor(rnd() * 1e6)), sd = Math.floor(rnd() * 1e9), g = [];
    for (const first of [true, false]) g.push(await B.simGame({...a, smart: PLAY[pa]}, {...b, smart: PLAY[pb]}, sd, first)); parentPort.postMessage({g, name: a.name, seen: (T.LOOKM && T.LOOKM.seen || []).splice(0)}); });
  parentPort.postMessage({});
}
