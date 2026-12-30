// v37 virtual trades: end-to-end check of /api/vtrade against a running local Worker (wrangler dev --local), never the live site.
//   node tools/test/vtrade-check.mjs http://127.0.0.1:8861 "<test admin passphrase>"
// Adds three throwaway members with virtual binders, slabs and wallets, and checks: offers need the other person's opt-in (and the
// share list in share mode); you can't offer what you don't have or ask for what they don't have; only the person offered can
// accept or decline, only the offerer can cancel; an accepted trade moves cards, slabs and game money both ways, exactly once;
// a stale page save (a tab that loaded before the trade) can't put traded cards back or undo the wallet change, and its own new
// cards still land; a page without tx is told to reload; an offer whose cards are gone fails and moves nothing; the list never
// shows anyone's wallet. Exits 1 on any failure.
const BASE = process.argv[2] || 'http://127.0.0.1:8861', TPASS = process.argv[3];
if (!TPASS || /example\.com/.test(BASE)) { console.log('usage: local base URL and test passphrase; never the live site'); process.exit(2); }
let bad = 0; const ok = (c, msg) => { if (!c) { bad++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const H = { 'X-Req': '1', 'Content-Type': 'application/json' };
async function login(u, p) {
  const r = await fetch(BASE + '/login', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ u, p }) });
  const m = (r.headers.get('set-cookie') || '').match(/s=([^;]*)/); return r.status === 303 && m && m[1] ? 's=' + m[1] : null;
}
const req = async (ck, method, p, body) => {
  const r = await fetch(BASE + p, { method, redirect: 'manual', headers: { ...H, Cookie: ck || '' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, t };
};
// v99: cards and money are saved in one piece. `c` is only what changes: {SET: {num: {finish: +n or -n}}}
let gn = 0; const game = async (k, c, s = {}, over = {}) => { const cur = (await req(k, 'GET', '/api/d/vgame/state')).j.data || {};
  return req(k, 'POST', '/api/vgame/save', { id: 'chk' + Date.now().toString(36) + (++gn), base: +cur.rev || 0, state: { wallet: 0, ...cur, era: 2, ...s }, cards: c, ...over }); };
const get = async (k, p) => (await req(k, 'GET', p)).j;
const vb = async (k, set) => { const r = await req(k, 'GET', '/api/d/vbinder/' + set); return r.s === 200 ? r.j.data : null; };
const st = async k => (await req(k, 'GET', '/api/d/vgame/state')).j.data;

const tag = Date.now().toString(36).slice(-4), P1 = 'zzva' + tag, P2 = 'zzvb' + tag, P3 = 'zzvc' + tag, PW = 'vtrade check pass ' + tag;
const A = await login('', TPASS); ok(!!A, 'admin signs in');
for (const n of [P1, P2, P3]) ok((await req(A, 'POST', '/api/admin/users', { name: n, pass: PW })).s === 200, 'admin adds ' + n);
const K1 = await login(P1, PW), K2 = await login(P2, PW), K3 = await login(P3, PW);
ok(K1 && K2 && K3, 'the three members sign in');

// starting binders: P1 SVI #1 x2 R, #3 x1 RH, a slab; P2 SVI #2 x1 R, PAL #7 x1 H. Wallets from the welcome bonus.
ok((await game(K1, { SVI: { 1: { R: 2 }, 3: { RH: 1 } } })).s === 200, 'P1 virtual binder');
const s1 = await st(K1); s1.slabs = [{ code: 'SVI', num: 4, f: 'R', raw: 1, v: 9.5, mult: 3, grade: 10, cert: 'C' + tag + 'A', date: '2026-12-15' }];
ok((await game(K1, {}, { slabs: s1.slabs })).s === 200, 'P1 has a PSA 10 slab');
ok((await game(K2, { SVI: { 2: { R: 1 } }, PAL: { 7: { H: 1 } } })).s === 200, 'P2 virtual binder');
const w1 = (await st(K1)).wallet, w2 = (await st(K2)).wallet;
ok(w1 > 1000 && w2 > 1000, 'both have game money');

const offer = (k, to, give, getS, note) => req(k, 'POST', '/api/vtrade/offers', { to, give, get: getS, note });
const G = { cards: [{ set: 'SVI', num: 1, f: 'R', n: 1 }], slabs: ['C' + tag + 'A'], money: 100 }, W = { cards: [{ set: 'PAL', num: 7, f: 'H', n: 1 }], money: 0 };

// opt-in
ok((await offer(K1, P2, G, W)).s === 403, 'no offer to someone who hasn’t opened their virtual binder');
ok(!(await get(K1, '/api/vtrade')).people.some(p => p.id === P2), 'their virtual binder isn’t listed');
ok((await req(K2, 'POST', '/api/vtrade/me', { on: true, who: 'share' })).s === 200, 'P2 opens it for compare people only');
ok((await offer(K1, P2, G, W)).s === 403, 'share mode: not allowed to compare → refused');
ok((await req(K2, 'POST', '/api/share', { name: P1, on: true })).s === 200, 'P2 lets P1 compare');
{ const l = await get(K1, '/api/vtrade'), p2 = l.people.find(p => p.id === P2);
  ok(p2 && p2.cards.PAL && p2.cards.PAL[7].H === 1, 'P1 now sees P2’s virtual cards');
  ok(!l.people.some(p => p.id === P3), 'P3 (never opened) isn’t listed');
  ok(!JSON.stringify(l.people).includes('wallet') && !('wallet' in p2), 'no one’s wallet in the list'); }
ok(!(await get(K3, '/api/vtrade')).people.some(p => p.id === P2), 'P3 (not allowed) doesn’t see P2');

// bad offers
ok((await offer(K1, P2, { cards: [{ set: 'SVI', num: 1, f: 'R', n: 3 }] }, W)).s === 400, 'offering 3 copies of a card you have 2 of is refused');
ok((await offer(K1, P2, G, { cards: [{ set: 'PAL', num: 8, f: 'H', n: 1 }] })).s === 400, 'asking for a card they don’t have is refused');
ok((await offer(K1, P2, { cards: [], money: 5 }, { money: 5 })).s === 400, 'money for money alone is refused');
ok((await offer(K1, P2, { money: w1 + 1, cards: [{ set: 'SVI', num: 1, f: 'R', n: 1 }] }, W)).s === 400, 'offering more game money than you have is refused');
ok((await offer(K1, P1, G, W)).s === 400, 'an offer to yourself is refused');

// a good offer, then permissions
const o = await offer(K1, P2, G, W, 'swap?'); ok(o.s === 200 && /^[a-f0-9]{16}$/.test(o.j.id), 'P1 offers SVI #1 + a slab + $100 for PAL #7');
const id = o.j.id;
ok((await get(K2, '/api/vtrade')).offers.some(x => x.id === id && !x.mine && x.status === 'open'), 'P2 sees the offer');
ok(!(await get(K3, '/api/vtrade')).offers.some(x => x.id === id), 'P3 doesn’t');
ok((await req(K3, 'POST', `/api/vtrade/offers/${id}/accept`, {})).s === 404, 'an onlooker can’t accept');
ok((await req(A, 'POST', `/api/vtrade/offers/${id}/accept`, {})).s === 404, 'the admin can’t accept either');
ok((await req(K1, 'POST', `/api/vtrade/offers/${id}/accept`, {})).s === 404, 'the offerer can’t accept their own offer');
ok((await req(K2, 'POST', `/api/vtrade/offers/${id}/cancel`, {})).s === 404, 'the person offered can’t cancel it (only decline)');
{ const vb1 = await vb(K1, 'SVI'), vb2 = await vb(K2, 'PAL'); ok(vb1.c[1].R === 2 && vb2.c[7].H === 1, 'nothing moves before it’s accepted'); }

// P1's tab loaded before the trade (stale copy)
const stale1 = await vb(K1, 'SVI'), staleSt1 = await st(K1);

// v101: the small "did anything change?" answer an open page asks for
const chg = async k => (await get(k, '/api/vtrade/offers')).u, was1 = await chg(K1);
ok(was1 > 0 && was1 === (await get(K1, '/api/vtrade')).offers[0].updated, 'the change number is the newest offer’s time');
ok(await chg(K3) === 0, 'someone with no offers gets 0, not other people’s');
ok((await req('', 'GET', '/api/vtrade/offers')).s === 401, 'signed out: refused');
await new Promise(r => setTimeout(r, 5));
const acc = await req(K2, 'POST', `/api/vtrade/offers/${id}/accept`, {});
ok(await chg(K1) > was1, 'an answer moves the offerer’s change number');
ok(acc.s === 200, 'P2 accepts');
ok((await req(K2, 'POST', `/api/vtrade/offers/${id}/accept`, {})).s === 409, 'accepting twice is refused');
{ const a = await vb(K1, 'SVI'), b = await vb(K2, 'SVI'), c = await vb(K1, 'PAL'), d = await vb(K2, 'PAL'), e = await st(K1), f = await st(K2);
  ok(a.c[1].R === 1 && b.c[1].R === 1, 'SVI #1 moved: P1 has 1, P2 has 1');
  ok(c && c.c[7].H === 1 && !(d.c[7]), 'PAL #7 moved: P1 has it, P2 doesn’t');
  ok(!(e.slabs || []).some(s => s.cert === 'C' + tag + 'A') && (f.slabs || []).some(s => s.cert === 'C' + tag + 'A' && s.grade === 10), 'the slab moved with its grade');
  ok(Math.abs(e.wallet - (w1 - 100)) < 0.01 && Math.abs(f.wallet - (w2 + 100)) < 0.01, 'the $100 moved');
  ok((await get(K1, '/api/vtrade')).offers.find(x => x.id === id).status === 'done', 'the offer shows as traded'); }

// v99: a tab that loaded before the trade can't save over it: refused, nothing changes. From the newest copy it saves normally.
{ const r = await game(K1, { SVI: { 5: { R: 1 } } }, {}, { base: +staleSt1.rev || 0, state: { ...staleSt1, era: 2, wallet: +(staleSt1.wallet - 4).toFixed(2) } });
  ok(r.s === 409 && r.j.why === 'traded', 'a tab from before the trade is refused'); const a = await vb(K1, 'SVI'), e = await st(K1);
  ok(a.c[1].R === 1 && !a.c[5] && Math.abs(e.wallet - (w1 - 100)) < 0.01 && !(e.slabs || []).some(s => s.cert === 'C' + tag + 'A'), 'and nothing changed: cards, money and slab stay as traded');
  ok((await game(K1, { SVI: { 6: { R: 1 } } })).s === 200 && (await vb(K1, 'SVI')).c[1].R === 1 && (await vb(K1, 'SVI')).c[6].R === 1, 'a fresh copy saves normally'); }
{ const old = await vb(K1, 'SVI'); ok((await req(K1, 'PUT', '/api/d/vbinder/SVI', old)).s === 409 && (await req(K1, 'PUT', '/api/d/vgame/state', await st(K1))).s === 409, 'a page still on the old code is told to reload'); }

// an offer whose cards are gone fails, nothing moves
ok((await req(K1, 'POST', '/api/vtrade/me', { on: true, who: 'all' })).s === 200, 'P1 opens theirs to everyone');
const o2 = await offer(K2, P1, { cards: [{ set: 'SVI', num: 2, f: 'R', n: 1 }] }, { cards: [{ set: 'SVI', num: 3, f: 'RH', n: 1 }] });
ok(o2.s === 200, 'P2 offers SVI #2 for P1’s #3 RH');
{ ok((await game(K2, { SVI: { 2: { R: -1 } } })).s === 200, 'P2 sells #2 meanwhile'); }
ok((await req(K1, 'POST', `/api/vtrade/offers/${o2.j.id}/accept`, {})).s === 409, 'accepting it fails');
{ const a = await vb(K1, 'SVI'); ok(a.c[3].RH === 1 && !a.c[2], 'nothing moved'); ok((await get(K1, '/api/vtrade')).offers.find(x => x.id === o2.j.id).status === 'failed', 'it shows as didn’t go through'); }

// v81: two accepts at the same moment: the trade happens once
{ ok((await game(K2, { SVI: { 2: { R: 2 } } })).s === 200, 'P2 has two of #2');
  const o5 = await offer(K2, P1, { cards: [{ set: 'SVI', num: 2, f: 'R', n: 1 }] }, {}), url = `/api/vtrade/offers/${o5.j.id}/accept`;
  const rs = (await Promise.all([1, 2, 3].map(() => req(K1, 'POST', url, {})))).map(r => r.s).sort().join();
  ok(rs === '200,409,409', 'three accepts at once: one goes through (' + rs + ')');
  const a = await vb(K1, 'SVI'), b = await vb(K2, 'SVI'); ok(a.c[2].R === 1 && b.c[2].R === 1, 'the card moved once'); }

// decline, cancel
const o3 = await offer(K3, P1, {}, { cards: [{ set: 'SVI', num: 3, f: 'RH', n: 1 }] });
ok(o3.s === 200, 'P3 asks P1 for a card as a gift (P1 is open to everyone)');
ok((await req(K1, 'POST', `/api/vtrade/offers/${o3.j.id}/decline`, {})).s === 200, 'P1 declines');
const o4 = await offer(K3, P1, {}, { cards: [{ set: 'SVI', num: 3, f: 'RH', n: 1 }] });
ok((await req(K3, 'POST', `/api/vtrade/offers/${o4.j.id}/cancel`, {})).s === 200, 'P3 cancels another');
ok((await req(K1, 'POST', `/api/vtrade/offers/${o4.j.id}/accept`, {})).s === 409, 'a cancelled offer can’t be accepted');
ok((await vb(K1, 'SVI')).c[3].RH === 1, 'P1 still has #3 RH');
ok((await req('', 'GET', '/api/vtrade')).s === 401, 'signed out: 401');
ok((await req(K1, 'GET', '/api/c/trade')).s === 404, 'the generic routes can’t reach trade settings');

for (const n of [P1, P2, P3]) await req(A, 'POST', `/api/admin/users/${n}/access`, { on: false }).catch(() => {});
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
