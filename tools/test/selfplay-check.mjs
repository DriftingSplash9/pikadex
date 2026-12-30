// v108: Battle plays itself. Both sides are played with full-rules decks built from every card in public/bd, and after each move
// the board is checked against rules worked out here, not in battle.js: 60 cards a side, nobody in play past their HP, no card in
// a hand or deck with old damage on it, evolutions on the right Pokémon, one Energy a turn, no attack on turn 1, Prize cards taken,
// plain attack damage, and that a card's button is lit exactly when the game takes the move.
//   node tools/test/selfplay-check.mjs [matches=250] [seed=1] [other battle.js]
//   LAST=1 (v139): every deck gets lines of the last cards that were taught: LV.X, LEGEND, V-UNION and the anniversary cards
// The third value plays another copy of battle.js, to see that a known bug is caught. Exits 1 on any failure.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), N = +process.argv[2] || 250, SEED = +process.argv[3] || 1;
let r0 = SEED * 7919 + 3; const rnd = () => { r0 = (r0 + 0x6D2B79F5) | 0; let t = Math.imul(r0 ^ r0 >>> 15, 1 | r0); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
Math.random = rnd; const pick = a => a[Math.floor(rnd() * a.length)];
await import(new URL('../../src/battle-env.js', import.meta.url));
await import(process.argv[4] ? pathToFileURL(path.resolve(process.argv[4])) : new URL('../../public/battle.js', import.meta.url));
const ON = globalThis.window.PPBBattle.online, T = globalThis.window.PPBBattle._test, F = {}, fail = (k, m) => { (F[k] ??= []).push(m); };
const all = {}; for (const f of fs.readdirSync(path.join(ROOT, 'public/bd')).sort()) { const code = f.slice(0, -5), cards = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/bd', f), 'utf8')).cards, o = all[code] = {}; globalThis.window.PPB.SETS[code] = { name: code, cards: [], printed: 999 };
  for (const n in cards) { const c = cards[n]; if ((c.cat === 'Pokemon' && c.hp > 0 && c.attacks?.length) || c.cat === 'Trainer' || (c.cat === 'Energy' && c.text)) o[code + '|' + n] = c; } }
const codes = Object.keys(all).filter(c => Object.keys(all[c]).length > 60);
const LINES = [['30CC|16', '30CC|17'], ...[159, 215, 139, 155, 163].map(n => [0, 1, 2, 3].map(k => 'SWSHP|' + (n + k))), ['=Palkia', '30CC|12'], ['=Zacian', 'SWSHP|135'], ['PHF|97', 'PHF|98'], ['=Genesect EX', 'PLB|92', 'PLB|93'], ['=Rayquaza EX', '30CC|19'], ['30C|4', '=Volbeat'], ['30C|22'], ['30CC|1'], ['=Charmander', '=Charmeleon', '30CC|2', 'GENRC|5'], ['30CC|3', "=Misty's Psyduck"], ['30CC|4', '30CC|5'], ['30CC|6', '30CC|7'],
  ['=Skitty', '30CC|8'], ['=Scyther', '30CC|10'], ['=Beldum', '=Metang', '30CC|11'], ['30CC|13', '30CC|14'], ['=Gastly', '=Haunter', '30CC|15'], ['CEL|9', '=Team Magma\'s Baltoy'], ['CEL|66', '=Gyarados'], ['CEL|73', 'CEL|86'], ['CEL|88', 'LTRRC|24'], ['=Ralts', 'LTRRC|9', 'CEL|93'], ['=Phanpy', 'CEL|107'], ['=Regigigas V', 'CRZ|114'], ['EVO|112'], ['FCO|25', 'FCO|26'], ['=Pikachu', 'GENRC|9'], ['GENRC|26'], ['=Drapion V', 'LOR|119'], ['=Spinarak', 'LOT|10'], ['=Teddiursa', 'LTRRC|16'], ['=Regidrago V', 'SIT|136'], ['SIT|154', 'SWSHP|21'], ['=Toxel', 'SWSHP|137'], ['SWSHP|146', 'SWSHP|230', 'SWSHP|257', 'SWSHP|296']];
const ANY = Object.values(all).flatMap(o => Object.entries(o)); // lines of the last cards, in place of other cards
function lastCards(d) { const l = d.deck.cards; for (let i = 0; i < 5; i++) { const x = pick(LINES).map(k => k[0] === '=' ? (pick(ANY.filter(([, s]) => s.name === k.slice(1))) || [])[0] : k).filter(Boolean), n = x.length > 3 ? 1 : 2; for (let j = 0; j < n; j++) for (const k of x) { const at = l.findIndex(q => d.stats[q].cat !== 'Pokemon' || (d.stats[q].from && !d.last?.has(q))); if (at < 0) continue; l.splice(at, 1); l.push(k); const [c, m] = k.split('|'); d.stats[k] = all[c][k] || JSON.parse(fs.readFileSync(path.join(ROOT, 'public/bd', c + '.json'), 'utf8')).cards[m]; (d.last ??= new Set()).add(k); } } return d; }
function makeDeck() { T.bt.g = null; const st = {}, by = {}; for (let i = 0; i < 4; i++) Object.assign(st, all[pick(codes)]); T.bt.stats = st; const d = T.buildFull(T.poolMons(), T.poolTrainers(), 'auto', undefined, 'normal'); if (!d) return null; for (const x of d.list) by[x.key] = x.s; const out = { deck: { type: d.type, cards: d.list.map(x => x.key), energy: d.energy }, stats: by }; return process.env.LAST ? lastCards(out) : out; }
const P = s => [s.active, ...s.bench].filter(Boolean);
const count = (g, w) => { const s = g[w]; return s.deck.length + s.hand.length + s.discard.length + s.prizes.length + (s.lost || []).length + (g.stadium && g.stadium.w === w ? 1 : 0) + P(s).reduce((n, m) => n + 1 + m.under.length + (m.parts37 || []).length + m.en.length + T.toolsOf(m).filter(c => (c.own37 || w) === w).length, 0) + P(g[w === 'me' ? 'ai' : 'me']).reduce((n, m) => n + T.toolsOf(m).filter(c => c.own37 === w).length, 0); };
const snap = g => { const z = w => ({ ed: g[w].energyDone, mon: P(g[w]).map(m => ({ name: m.s.name, s: m.s, dmg: m.dmg, cond: JSON.stringify(m.cond), ef: !!(m.shield || m.ef || m.protect || m.weaken), special: !!m.tool || m.en.some(e => typeof e !== 'string') })) }); return { turn: g.turn, st: !!g.stadium, pow: (g.me.power || []).some(x => x.turn === g.turn), me: z('me'), ai: z('ai'), n: g.logN || 0 }; };
function moves(g) {
  const me = g.me, o = [];
  if (g.need && g.need.side === 'me') return [...g.need.uids].map(uid => ({ t: 'target', uid }));
  if (g.pick && g.pick.side === 'me') { const k = g.pick, top = Math.min(k.max, k.cards.length), n = rnd() < .85 ? top : k.min + Math.floor(rnd() * (top - k.min + 1)); return [{ t: 'pick', sel: k.cards.map((c, i) => i).sort(() => rnd() - .5).slice(0, n) }]; }
  if (g.phase === 'setup') { me.hand.forEach((c, i) => { if (c.kind === 'mon') o.push({ t: 'setup', i }); }); o.push({ t: 'ready' }); return o; }
  const own = P(me);
  me.hand.forEach((c, i) => { if (c.kind === 'energy' || c.kind === 'senergy') for (const m of own) o.push({ t: 'attach', i, uid: m.uid, w: m === me.active ? 6 : 2 }); else if (c.kind === 'trainer') o.push({ t: 'trainer', i, w: 4 }); else { o.push({ t: 'bench', i, w: 4 }); for (const m of own) o.push({ t: 'evolve', i, uid: m.uid, w: 8 }); } });
  me.bench.forEach((m, bi) => o.push({ t: 'retreat', bi, w: .6 })); for (const m of [...own, ...me.discard.filter(c => c.kind === 'mon' && c.s.stage === 'V-UNION')]) o.push({ t: 'ability', uid: m.uid, w: abN < 12 ? 3 : .1 }); if (me.active) me.active.s.attacks.forEach((a, i) => o.push({ t: 'attack', i, w: 2.2 + i })); o.push({ t: 'stadium', w: 1.5 }, { t: 'end', w: .35 }); return o;
}
// some Abilities have no limit (Mega Venusaur ex moves Energy as often as you like): after 12 uses in a turn the random player turns to its other moves
let abN = 0, abT = 0;
const wpick = a => { let n = 0; for (const x of a) n += x.w || 1; n *= rnd(); for (const x of a) if ((n -= x.w || 1) <= 0) return x; return a[a.length - 1]; };
const amount = v => +String(v).replace(/\D/g, '') || 0, sum = { matches: 0, moves: 0, turns: 0, plain: 0, prizes: 0, buttons: 0 };
for (let n = 0; n < N; n++) {
  const a = makeDeck(), b = makeDeck(), id = `seed ${SEED} match ${n}`; if (!a || !b) { fail('no deck', id); continue; }
  const spec = { seed: Math.floor(rnd() * 2 ** 31) | 0, mode: 'full', decks: [a.deck, b.deck], stats: { ...a.stats, ...b.stats }, names: ['Ash', 'Misty'] }; T.bt.stats = spec.stats;
  const G = [0, 1].map(s => ON.begin(spec, s)), told = new Set(), legacy = Object.values(spec.stats).some(s => /Prize/.test(s.text || '')); let st = ON.status(G[0]), done = 0; abT = 0; sum.matches++;
  const once = (k, m) => { if (!told.has(k)) { told.add(k); fail(k, `${id} ${m}`); } };
  while (!st.over && done < 1500) {
    const seat = pick(st.wait), g = G[seat]; if (seat == null) { fail('nobody to move', id); break; }
    if (g.phase === 'play' && ON.quiet(g) && rnd() < .06) { // the buttons
      const pk = ON.pack(g), was = T.bt.g; T.bt.g = g; const lit = g.me.hand.map(c => !!T.goesNow(c)); T.bt.g = was;
      for (let i = 0; i < lit.length; i++) { const h = g.me.hand[i], on = t => P(g.me).map(m => ({ t, i, uid: m.uid })), ts = h.kind === 'trainer' ? [{ t: 'trainer', i }] : h.kind !== 'mon' ? on('attach') : h.s.from ? on('evolve') : [{ t: 'bench', i }]; let ok = false, why = '';
        for (const y of ts) { const r = await ON.run(ON.unpack(pk, spec.stats), [{ p: seat, ...y }]); if (r.crash) fail('crash', `${id} ${h.s?.name || h.t}: ${r.crash}`); if (!r.err) { ok = true; break; } why = r.err; }
        sum.buttons++; if (ok !== lit[i]) fail(ok ? 'button grey, but the move works' : 'button lit, but the move is refused', `${h.s?.name || h.t}: ${why}`); } }
    if (g.turn !== abT) { abT = g.turn; abN = 0; } let c = moves(g), played = false;
    while (c.length && !played) {
      const x = wpick(c), mv = { p: seat, ...x }; c = c.filter(y => y !== x); delete mv.w;
      const b4 = snap(g), early = x.t === 'attack' && (g.me.active.s.abilities || []).some(y => /^If you go first, this Pokémon can use attacks during your first turn\.$/.test(y.effect || '')), att = x.t === 'attack' ? g.me.active.s.attacks[x.i] : null, card = x.i != null && !att ? g.me.hand[x.i] : null, from0 = card?.s?.from || '', to = x.t === 'evolve' ? P(g.me).find(m => m.uid === x.uid).s.name : '';
      const r = await ON.run(g, [mv]); if (r.crash) { fail('crash', `${id} ${x.t} ${card?.s?.name || att?.name || ''}: ${r.crash}`); st = { over: 1 }; break; } if (r.err) continue;
      const r2 = await ON.run(G[1 - seat], [mv]); if (r2.err || r2.crash) { fail('the two copies disagree', `${id} ${JSON.stringify(mv)} ${r2.err || r2.crash}`); st = { over: 1 }; break; }
      played = true; done++; sum.moves++; if (x.t === 'ability') abN++; st = ON.status(g); const fresh = (g.logN || 0) - b4.n, logs = fresh > 0 ? g.log.slice(0, fresh).map(l => l.t).reverse() : [], what = `${x.t} ${card?.s?.name || att?.name || card?.t || ''} | ${logs.slice(-5).join(' / ')}`;
      if (ON.quiet(g) && !st.over) for (const w of ['me', 'ai']) {
        const k = count(g, w); if (k !== 60) once('not 60 cards', `${k} after ${what}`);
        for (const m of P(g[w])) { if (m.dmg >= T.maxHp(m)) once('should be Knocked Out', `${m.s.name} ${m.dmg}/${T.maxHp(m)} after ${what}`); if (m.dmg < 0 || m.dmg % 10) once('odd damage', `${m.s.name} ${m.dmg} after ${what}`); }
        for (const q of [...g[w].hand, ...g[w].deck, ...g[w].discard]) if (q.kind === 'mon' && (q.dmg || q.en.length || q.tool || q.under.length)) once('a card out of play still carries damage or cards', `${q.s.name} after ${what}`); }
      if (x.t === 'evolve' && from0.toLowerCase() !== to.toLowerCase()) fail('evolved from the wrong Pokémon', `${card.s.name} on ${to}`);
      if (x.t === 'bench' && card.s.from) fail('an Evolution was played as a Basic', `${card.code} ${card.num} ${card.s.name}`);
      if (x.t === 'attach' && b4.me.ed) once('two Energy in a turn', what);
      if (att && b4.turn === 1 && !early && !/first turn/.test(att.effect || '')) once('attack on turn 1', what);
      if (!legacy && !b4.st && !/Prize/.test(att?.effect || '')) for (const t of logs) { const m = t.match(/^(?:Your |The Rival’s |Rival’s )?(.+?) was Knocked Out.*?(\d+) Prize card/), mm = m && [...b4.me.mon, ...b4.ai.mon].find(q => q.name === m[1]); if (!mm || mm.special) continue;
        const want = /VMAX$|V-UNION$|&.*GX$/.test(m[1]) || /^Mega .* ex$/.test(m[1]) ? 3 : /[ -](?:V|VSTAR|ex|EX|GX|ex δ|LEGEND)$/.test(m[1]) ? 2 : 1; sum.prizes++; if (+m[2] !== want && !st.over) fail('Prize cards', `${id} ${m[1]}: ${m[2]}, not ${want}`); }
      if (att && !att.effect && +att.damage && !b4.st && !b4.pow && ![...b4.me.mon, ...b4.ai.mon].some(m => m.special || m.ef || m.cond.includes('cnf') || m.s.abilities?.length)) { // plain damage, nothing in play that changes it
        const d = b4.ai.mon[0], ty = b4.me.mon[0].s.types; let k = +att.damage; for (const w of d.s.weak || []) if (ty.includes(w.type)) k = /[×x]/.test(w.value) ? k * (amount(w.value) || 2) : k + amount(w.value); for (const w of d.s.resist || []) if (ty.includes(w.type)) k = Math.max(0, k - amount(w.value));
        const hit = logs.map(t => t.match(/It did (\d+|no) damage to /)).find(Boolean); sum.plain++; if (hit && (+hit[1] || 0) !== k) fail('plain damage', `${id} ${att.name} ${att.damage} on ${d.name}: ${hit[1]}, not ${k}`); }
    }
    if (!played && !st.over) { fail('stuck', `${id} turn ${g.turn}`); break; }
  }
  if (!st.over) fail('match not finished', `${id} turn ${G[0].turn}`); sum.turns += G[0].turn;
}
let bad = 0; for (const k in F) { bad += F[k].length; console.log(`FAIL ${k}: ${F[k].length}`); for (const m of [...new Set(F[k])].slice(0, 6)) console.log('   ' + m.slice(0, 500)); }
if (!process.env.LAST && (sum.plain < N / 50 || sum.prizes < N / 10 || sum.buttons < N)) { bad++; console.log('FAIL too few checks were made'); }
console.log(JSON.stringify(sum)); console.log(bad ? `${bad} failure(s)` : 'selfplay-check: all passed'); process.exit(bad ? 1 : 0);
