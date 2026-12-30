// v35 Play each other: end-to-end check of /api/duels against a running local Worker (wrangler dev --local), never the live site.
//   node tools/test/duel-http-check.mjs http://127.0.0.1:8851 "<test admin passphrase>"
// Signs in as the admin, adds three throwaway members (two players and an onlooker), and checks: challenges by name, refusals
// (yourself, an unknown name, a wrong-sized deck, a made-up card), that only the two players can open or move in a match (the
// onlooker and the admin get 404), that each player's view hides the other's hand, both deck orders, the Prize cards and the seed,
// that a move on an old screen is refused (409), and plays a whole match through the API with random legal moves.
// Needs tools/.dex-cache/duel-cards-*.json (run duel-check.mjs once first). Exits 1 on any failure.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const BASE = process.argv[2] || 'http://127.0.0.1:8851', TPASS = process.argv[3];
if (!TPASS || /example\.com/.test(BASE)) { console.log('usage: local base URL and test passphrase; never the live site'); process.exit(2); }
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let bad = 0; const ok = (c, msg) => { if (!c) { bad++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const H = { 'X-Req': '1', 'Content-Type': 'application/json' };
async function login(u, p) {
  const r = await fetch(BASE + '/login', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ u, p }) });
  const m = (r.headers.get('set-cookie') || '').match(/s=([^;]*)/); return r.status === 303 && m && m[1] ? 's=' + m[1] : null;
}
const req = async (ck, method, p, body) => {
  const r = await fetch(BASE + p, { method, redirect: 'manual', headers: { ...H, Cookie: ck || '' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, len: t.length };
};

/* decks, built by the Battle page's own deck builder from the cached card data */
await import(new URL('../../src/battle-env.js', import.meta.url));
await import(new URL('../../public/battle.js', import.meta.url));
const T = globalThis.window.PPBBattle._test, stats = {};
for (const code of ['SVI', 'PAL']) {
  const f = path.join(ROOT, `tools/.dex-cache/duel-cards-${code}.json`);
  if (!fs.existsSync(f)) { console.log('run tools/test/duel-check.mjs once first (it reads the card data)'); process.exit(2); }
  for (const [n, c] of Object.entries(JSON.parse(fs.readFileSync(f, 'utf8')))) if ((c.cat === 'Pokemon' && c.hp > 0 && c.attacks.length) || c.cat === 'Trainer' || (c.cat === 'Energy' && c.energy === 'Special')) stats[code + '|' + n] = c;
  globalThis.window.PPB.SETS[code] = { name: code, cards: [], printed: 999 };
}
T.bt.stats = stats;
const deckFor = mode => { T.bt.g = null; const d = mode === 'full' ? T.buildFull(T.poolMons(), T.poolTrainers(), 'auto', undefined, 'normal') : T.buildLearn(T.poolMons(), 'auto');
  const list = mode === 'full' ? d.list : [...d.mons, ...(d.trs || [])], st = {}; for (const x of list) st[x.key] = x.s;
  return { mode, type: d.type, cards: list.map(x => x.key), energy: d.energy, stats: st }; };

const tag = Date.now().toString(36).slice(-4), P1 = 'zzash' + tag, P2 = 'zzmisty' + tag, P3 = 'zzbrock' + tag, PW = 'duel check pass ' + tag;
const A = await login('', TPASS); ok(!!A, 'admin signs in');
for (const n of [P1, P2, P3]) ok((await req(A, 'POST', '/api/admin/users', { name: n, pass: PW })).s === 200, 'admin adds ' + n);
const K1 = await login(P1, PW), K2 = await login(P2, PW), K3 = await login(P3, PW);
ok(K1 && K2 && K3, 'the three members sign in');

// challenges
let full = deckFor('full'); for (let k = 0; k < 20 && !full.cards.some(c => full.stats[c].cat === 'Energy'); k++) full = deckFor('full'); // v44: a deck with Special Energy, so the server has to take it
console.log('     Special Energy in the first deck:', full.cards.filter(c => full.stats[c].cat === 'Energy').map(c => full.stats[c].name).join(', ') || 'none');
ok((await req(K1, 'POST', '/api/duels', { to: P1, deck: full })).s === 400, 'challenging yourself is refused');
ok((await req(K1, 'POST', '/api/duels', { to: 'nobody' + tag, deck: full })).s === 404, 'an unknown name is refused');
ok((await req(K1, 'POST', '/api/duels', { to: P2, deck: { ...full, energy: full.energy.slice(1) } })).s === 400, 'a 59-card deck is refused');
{ const k = full.cards.find(x => full.stats[x].cat !== 'Trainer'); const s2 = { ...full.stats, [k]: { ...full.stats[k], attacks: [{ name: 'Cheat', cost: [], damage: '999', effect: '' }] } };
  ok((await req(K1, 'POST', '/api/duels', { to: P2, deck: { ...full, stats: s2 } })).s === 400, 'a card with 999 damage is refused'); }
ok((await req(K1, 'POST', '/api/duels', { to: P2, deck: { ...full, mode: 'learn' } })).s === 400, 'a Full deck sent as a Learner deck is refused');
const ch = await req(K1, 'POST', '/api/duels', { to: P2.toUpperCase(), deck: full });
ok(ch.s === 200 && /^[a-f0-9]{16}$/.test(ch.j.id), 'challenge by name, any case');
const id = ch.j.id;
const l2 = await req(K2, 'GET', '/api/duels'), l3 = await req(K3, 'GET', '/api/duels');
{ const w = async k => (await req(k, 'GET', '/api/duels/waiting')).j.n; const n = [await w(K1), await w(K2), await w(K3)]; ok(n[0] === 0 && n[1] === 1 && n[2] === 0, 'v103: only the challenged player has a match waiting ' + n); }
ok(l2.j.items.some(x => x.id === id && x.status === 'open' && !x.mine && x.oppName === P1) && l2.j.yourMoves >= 1, 'the other player sees the challenge');
ok(!l3.j.items.some(x => x.id === id), 'an onlooker doesn’t see it');
ok(!JSON.stringify(l2.j).includes('"spec"') && !JSON.stringify(l2.j).includes('seed'), 'the list carries no deck or seed');
ok((await req(K3, 'GET', '/api/duels/' + id)).s === 404, 'an onlooker can’t open it (404)');
ok((await req(A, 'GET', '/api/duels/' + id)).s === 404, 'the admin can’t open someone else’s match either (404)');
ok((await req(K1, 'POST', `/api/duels/${id}/accept`, { deck: full })).s === 404, 'the challenger can’t accept their own challenge');
ok((await req(K3, 'POST', `/api/duels/${id}/accept`, { deck: full })).s === 404, 'an onlooker can’t accept it');
ok((await req(K2, 'POST', `/api/duels/${id}/accept`, { deck: deckFor('learn') })).s === 400, 'accepting a Full match with a Learner deck is refused');
const acc = await req(K2, 'POST', `/api/duels/${id}/accept`, { deck: deckFor('full') });
ok(acc.s === 200, 'the other player accepts with their own deck');
ok((await req(K2, 'POST', `/api/duels/${id}/accept`, { deck: deckFor('full') })).s === 409, 'accepting twice is refused');

// decline and cancel
{ const c2 = await req(K1, 'POST', '/api/duels', { to: P3, deck: full }); ok(c2.s === 200, 'a second challenge');
  ok((await req(K1, 'POST', `/api/duels/${c2.j.id}/decline`, {})).s === 404, 'the challenger can’t decline (only the other player)');
  ok((await req(K3, 'POST', `/api/duels/${c2.j.id}/decline`, {})).s === 200, 'the other player declines');
  const c3 = await req(K1, 'POST', '/api/duels', { to: P3, deck: full });
  ok((await req(K1, 'POST', `/api/duels/${c3.j.id}/cancel`, {})).s === 200, 'the challenger cancels one');
  const l = await req(K3, 'GET', '/api/duels'); ok(l.j.items.filter(x => x.status === 'declined' || x.status === 'cancelled').length === 2, 'both show as ended'); }

// views
const hydrate = v => { const walk = o => { if (Array.isArray(o)) return o.forEach(walk); if (!o || typeof o !== 'object') return; if ((o.kind === 'mon' || o.kind === 'trainer') && o.code) o.s = v.stats[o.code + '|' + o.num]; for (const k in o) if (k !== 's' && typeof o[k] === 'object') walk(o[k]); }; walk(v.g); return v.g; };
const hiddenOk = v => { const g = v.g, blank = l => l.every(c => c.kind === 'hidden' && Object.keys(c).length === 1);
  return blank(g.ai.hand) && blank(g.ai.deck) && blank(g.me.prizes) && blank(g.ai.prizes) && !('rs' in g) && !JSON.stringify(v).includes('"rs"') && g.me.deck.every((c, i, l) => !i || l[i - 1].uid < c.uid); };
let v1 = await req(K1, 'GET', '/api/duels/' + id), v2 = await req(K2, 'GET', '/api/duels/' + id);
ok(v1.s === 200 && v1.j.view && v1.j.seat === 0 && v1.j.oppName === P2, 'the challenger opens the match');
ok(v2.s === 200 && v2.j.view && v2.j.seat === 1 && v2.j.oppName === P1, 'the other player opens it too');
// v138: the winner of the coin flip chooses who goes first, before any card is dealt
{ const w = v1.j.yourMove ? 0 : 1, vs = [v1, v2], ks = [K1, K2], mv = (k, x) => req(ks[k], 'POST', `/api/duels/${id}/move`, { seq: vs[k].j.seq, ...x }); ok(v1.j.yourMove !== v2.j.yourMove && vs[w].j.view.g.coin36 === 'me' && !vs[w].j.view.g.me.hand.length, 'one player won the coin flip, and no cards are dealt yet');
  ok((await mv(1 - w, { t: 'first', i: 1 })).s === 400, 'the other player can’t choose who goes first'); ok((await mv(w, { t: 'first', i: 0 })).s === 200, 'the winner chooses to go second');
  v1 = await req(K1, 'GET', '/api/duels/' + id); v2 = await req(K2, 'GET', '/api/duels/' + id); ok([v1, v2][w].j.view.g.first === 'ai' && [v1, v2][1 - w].j.view.g.first === 'me' && v1.j.view.g.me.hand.length === 7, 'both see it, and have their 7 cards'); ok(!/deck36/.test(JSON.stringify([v1.j, v2.j])), 'nobody is sent the deck lists'); }
ok(hiddenOk(v1.j.view) && hiddenOk(v2.j.view), 'each view hides the other hand, the deck orders, the Prize cards and the seed');
ok(v1.j.view.g.ai.active === null && v1.j.view.g.ai.bench.length === 0, 'during setup the other side’s Pokémon are hidden');
{ const mine = new Set(v1.j.view.g.me.hand.map(c => c.uid)), theirs = JSON.stringify(v2.j.view); ok(![...mine].some(u => theirs.includes('"uid":' + u + ',') || theirs.includes('"uid":' + u + '}')), 'none of the challenger’s cards is in the other view'); }
ok((await req(K1, 'GET', `/api/duels/${id}?seq=${v1.j.seq}`)).j.same === true, 'asking with the current seq gets a short “same” answer');
console.log('     view size', v1.len, 'bytes');

// a whole match through the API
let seq = v1.j.seq, moves = 0, refused = 0, stale = false, wrong = false;
const ck = [K1, K2];
const pick = a => a[Math.floor(Math.random() * a.length)];
function cands(g) {
  const me = g.me, out = [];
  if (g.need) return g.need.uids.map(uid => ({ t: 'target', uid }));
  if (g.pick) { const k = g.pick, n = Math.min(k.max, k.cards.length); return [{ t: 'pick', sel: k.cards.map((c, i) => i).slice(0, Math.max(k.min, Math.floor(Math.random() * (n + 1)))) }]; }
  if (g.phase === 'setup') { if (me.ready) return []; me.hand.forEach((c, i) => { if (c.kind === 'mon') out.push({ t: 'setup', i }); }); if (me.active) out.push({ t: 'ready' }, { t: 'ready' }, { t: 'ready' }); return out; }
  const own = [me.active, ...me.bench].filter(Boolean);
  me.hand.forEach((c, i) => { if (c.kind === 'energy' || c.kind === 'senergy') { if (me.active) out.push({ t: 'attach', i, uid: me.active.uid }); for (const m of own) out.push({ t: 'attach', i, uid: m.uid }); }
    else if (c.kind === 'trainer') out.push({ t: 'trainer', i }); else { out.push({ t: 'bench', i }); for (const m of own) out.push({ t: 'evolve', i, uid: m.uid }); } });
  me.bench.forEach((m, bi) => out.push({ t: 'retreat', bi }));
  if (me.active && me.active.s) me.active.s.attacks.forEach((a, i) => { for (let k = 0; k < 10; k++) out.push({ t: 'attack', i }); });
  out.push({ t: 'end' }); return out;
}
let status = 'play', t0 = Date.now(), worst = 0;
for (let step = 0; step < 1500 && status === 'play'; step++) {
  const views = await Promise.all(ck.map(c => req(c, 'GET', '/api/duels/' + id)));
  const vs = views.map(r => r.j), seats = vs.map(v => v.yourMove);
  if (!views.every(r => r.s === 200 && hiddenOk(r.j.view))) { ok(false, 'a view shows something it shouldn’t (step ' + step + ')'); break; }
  const s = seats[0] && seats[1] ? pick([0, 1]) : seats[0] ? 0 : seats[1] ? 1 : -1;
  if (s < 0) { ok(false, 'nobody’s move at step ' + step); break; }
  seq = vs[s].seq;
  if (!wrong && vs[s].view.g.phase === 'play' && !vs[1 - s].yourMove) { const r = await req(ck[1 - s], 'POST', `/api/duels/${id}/move`, { seq, t: 'end' }); ok(r.s === 400, 'a move out of turn is refused: ' + (r.j.detail || r.s)); wrong = true; }
  const g = hydrate(vs[s].view); let c = cands(g); if (Math.random() < .002) c = [{ t: 'resign' }];
  const x = pick(c); if (!x) continue;
  const tm = Date.now(), r = await req(ck[s], 'POST', `/api/duels/${id}/move`, { seq, ...x }); worst = Math.max(worst, Date.now() - tm);
  if (r.s === 200) { moves++; status = r.j.status; if (!stale) { const r2 = await req(ck[s], 'POST', `/api/duels/${id}/move`, { seq, ...x }); ok(r2.s === 409 && r2.j.view, 'a move sent again on the old screen is refused (409) and gets the match as it stands'); stale = true; } }
  else if (r.s === 400) refused++;
  else { ok(false, `move ${JSON.stringify(x)} got ${r.s}: ${JSON.stringify(r.j).slice(0, 200)}`); break; }
}
if (status === 'play') { const r = await req(K1, 'POST', `/api/duels/${id}/move`, { seq: (await req(K1, 'GET', '/api/duels/' + id)).j.seq, t: 'resign' }); ok(r.s === 200 && r.j.status === 'over', 'resigning ends a long match'); status = r.j.status; }
console.log(`     ${moves} moves played, ${refused} refused, in ${((Date.now() - t0) / 1000).toFixed(0)} s; slowest move ${worst} ms`);
ok(status === 'over', 'the match ends');
const e1 = await req(K1, 'GET', '/api/duels'), e2 = await req(K2, 'GET', '/api/duels');
const d1 = e1.j.items.find(x => x.id === id), d2 = e2.j.items.find(x => x.id === id);
ok(d1 && d2 && d1.status === 'over' && d1.won === !d2.won, `both lists show it over, one winner (${d1 && d1.won ? P1 : P2}, ${d1 && d1.why})`);
ok((await req(K1, 'POST', `/api/duels/${id}/move`, { seq: (await req(K1, 'GET', '/api/duels/' + id)).j.seq, t: 'end' })).s === 409, 'no moves after the end');
const fin = await req(K2, 'GET', '/api/duels/' + id); ok(fin.s === 200 && fin.j.view && fin.j.view.g.over, 'the finished match can still be looked at');

// tidy up: turn the throwaway members off (their rows stay in the local copy only)
console.log(bad ? `${bad} failure(s)` : 'duel-http-check: all passed');
process.exit(bad ? 1 : 0);
