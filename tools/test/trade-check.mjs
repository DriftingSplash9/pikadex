// v36 trade corner: end-to-end check of /api/trade against a running local Worker (wrangler dev --local), never the live site.
//   node tools/test/trade-check.mjs http://127.0.0.1:8861 "<test admin passphrase>"
// Signs in as the admin, adds three throwaway members, gives two of them a small real binder and a Buy list, and checks that:
// a trade list is invisible until it's switched on; 'share' shows it only to people allowed to compare; 'all' shows it to everyone;
// only the listed cards (and spares, when chosen) show, capped at the copies in the binder; nothing else of the binder, no totals,
// Buy list or virtual cards leak; values, Buy-list and "need" flags are right; the list can't name cards you don't own; the
// admin gets no extra view; the generic routes can't reach 'trade'; the page opens. Exits 1 on any failure.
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

const tag = Date.now().toString(36).slice(-4), P1 = 'zztrader' + tag, P2 = 'zzbuyer' + tag, P3 = 'zzother' + tag, PW = 'trade check pass ' + tag;
const A = await login('', TPASS); ok(!!A, 'admin signs in');
for (const n of [P1, P2, P3]) ok((await req(A, 'POST', '/api/admin/users', { name: n, pass: PW })).s === 200, 'admin adds ' + n);
const K1 = await login(P1, PW), K2 = await login(P2, PW), K3 = await login(P3, PW);
ok(K1 && K2 && K3, 'the three members sign in');

// P1: SVI #1 x3 (R), #2 x1 (R) + x2 (RH), #5 x1 (R); PAL #10 x1 (H). A virtual card too, which must never show.
ok((await req(K1, 'PUT', '/api/d/owned/SVI', { c: { 1: { R: 3 }, 2: { R: 1, RH: 2 }, 5: { R: 1 } } })).s === 200, 'trader fills a small binder');
ok((await req(K1, 'PUT', '/api/d/owned/PAL', { c: { 10: { H: 1 } } })).s === 200, 'trader adds a second set');
ok((await req(K1, 'PUT', '/api/d/buylist/b1', { set: 'OBF', num: 99, finish: 'R' })).s === 200, 'trader has a Buy list entry (must stay private)');
// P2 collects SVI (owns #1) and wants SVI #5 on the Buy list
ok((await req(K2, 'PUT', '/api/d/owned/SVI', { c: { 1: { R: 1 } } })).s === 200, 'buyer owns one SVI card');
ok((await req(K2, 'PUT', '/api/d/buylist/w1', { set: 'SVI', num: 5, finish: 'R' })).s === 200, 'buyer has SVI #5 on the Buy list');

const browse = async k => (await req(k, 'GET', '/api/trade')).j;
const seen = (j, who) => (j.people || []).find(p => p.name === who);

// off by default
let m1 = await req(K1, 'GET', '/api/trade/mine');
ok(m1.s === 200 && m1.j.on === false && Object.keys(m1.j.items).length === 0, 'a trade list starts off and empty');
ok(m1.j.owned.SVI && m1.j.owned.SVI[1].R === 3, 'my own page sees my binder counts');
ok(!seen(await browse(K2), P1), 'nobody sees a list that was never switched on');

// listing: a card not owned is dropped, too many copies capped
let s = await req(K1, 'POST', '/api/trade/mine', { items: { 'SVI|1|R': 2, 'SVI|2|RH': 9, 'SVI|77|R': 1, 'PAL|10|RH': 1, 'bad key': 1 } });
ok(s.s === 200 && s.j.items['SVI|1|R'] === 2 && s.j.items['SVI|2|RH'] === 2 && !('SVI|77|R' in s.j.items) && !('PAL|10|RH' in s.j.items) && !('bad key' in s.j.items),
  'the list keeps only cards in the binder, capped at the copies there');
ok(s.j.on === false, 'saving cards alone leaves it off');
ok(!seen(await browse(K2), P1) && !seen(await browse(A), P1), 'still off: nobody sees it, the admin neither');

// 'share': only people allowed to compare
ok((await req(K1, 'POST', '/api/trade/mine', { on: true, who: 'share' })).s === 200, 'switch it on for people who can compare');
ok(!seen(await browse(K2), P1), 'share mode: someone not allowed to compare doesn’t see it');
ok((await req(K1, 'POST', '/api/share', { name: P2, on: true })).s === 200, 'trader lets the buyer compare');
let b2 = await browse(K2), p1 = seen(b2, P1);
ok(!!p1, 'share mode: the allowed person sees it');
ok(!seen(await browse(K3), P1), 'share mode: a third person still doesn’t');
ok(!seen(await browse(A), P1), 'share mode: the admin gets no extra view');
ok(p1 && p1.cards.length === 2 && p1.cards.every(c => ['SVI|1|R', 'SVI|2|RH'].includes(`${c.set}|${c.num}|${c.f}`)), 'only the listed cards show');
const c1 = p1 && p1.cards.find(c => c.num === 1), c2 = p1 && p1.cards.find(c => c.num === 2);
ok(c1 && c1.n === 2 && c2 && c2.n === 2, 'copies shown = listed, capped');
ok(c1 && c1.mine === 1 && c1.collect === true && c2 && c2.mine === 0 && c2.collect === true, '"I have" and "I need" flags are the viewer’s');
ok(c1 && (c1.usd === null || typeof c1.usd === 'number'), 'each card has a value or null');
{ const t = JSON.stringify({ ...b2, people: [p1] }); ok(!/OBF|PAL|"5"|buylist|vbinder|wallet|total/i.test(t.replace(/"num":5/g, '')), 'no other set, Buy list, wallet or total in the answer'); }

// 'all' + spares
ok((await req(K1, 'POST', '/api/trade/mine', { who: 'all', spares: true })).s === 200, 'switch to everyone, with spares');
let b3 = await browse(K3), p3 = seen(b3, P1);
ok(!!p3, 'everyone mode: a third person sees it');
const k3 = p3 ? p3.cards.map(c => `${c.set}|${c.num}|${c.f}|${c.n}`).sort() : [];
ok(JSON.stringify(k3) === JSON.stringify(['SVI|1|R|2', 'SVI|2|RH|2']), 'spares: #1 shows 2 (listed 2 = spare 2), #2 RH 2 listed; single copies (#2 R, #5, PAL) stay hidden');
ok((await req(K1, 'POST', '/api/trade/mine', { items: {} })).s === 200, 'clear the picked cards, spares still on');
p3 = seen(await browse(K3), P1); const k4 = p3 ? p3.cards.map(c => `${c.set}|${c.num}|${c.f}|${c.n}|${c.spare}`).sort() : [];
ok(JSON.stringify(k4) === JSON.stringify(['SVI|1|R|2|true', 'SVI|2|RH|1|true']), 'spares alone: every copy past the first, marked as spares');

// Buy list flag
ok((await req(K1, 'POST', '/api/trade/mine', { items: { 'SVI|5|R': 1 } })).s === 200, 'list SVI #5');
p1 = seen(await browse(K2), P1); const c5 = p1 && p1.cards.find(c => c.num === 5);
ok(c5 && c5.buy === true && c5.mine === 0, 'a card on the viewer’s Buy list is flagged');
ok(!(p1.cards.find(c => c.num === 1) || {}).buy, 'a card not on the Buy list isn’t');

// selling the card in the binder takes it off
ok((await req(K1, 'PUT', '/api/d/owned/SVI', { c: { 1: { R: 1 }, 2: { R: 1, RH: 2 } } })).s === 200, 'trader sells SVI #5 and two copies of #1');
p1 = seen(await browse(K2), P1);
ok(p1 && !p1.cards.some(c => c.num === 5) && !p1.cards.some(c => c.num === 1), 'a card no longer in the binder (or no spare left) drops off');

// off again
ok((await req(K1, 'POST', '/api/trade/mine', { on: false })).s === 200, 'switch it off');
ok(!seen(await browse(K2), P1) && !seen(await browse(K3), P1), 'off: nobody sees it');

// the generic routes can't reach 'trade'; the brief key gets nothing
ok((await req(K2, 'GET', '/api/c/trade')).s === 404 && (await req(K1, 'PUT', '/api/d/trade/list', { on: true })).s === 404, 'the generic routes can’t read or write trade lists');
ok((await req('', 'GET', '/api/trade')).s === 401, 'signed out: 401');
ok((await req(K1, 'POST', '/api/trade', {})).s === 404 && (await req(K1, 'DELETE', '/api/trade/mine')).s === 405, 'other methods are refused');
ok((await req(K1, 'POST', '/api/trade/mine', 'nope')).s === 400, 'a bad body is refused');
{ const r = await fetch(BASE + '/trade', { headers: { Cookie: K2 }, redirect: 'manual' }); const t = await r.text(); ok(r.status === 200 && t.includes('Trade Counter') && t.includes('PPB_ME'), 'the page opens signed in'); }
{ const r = await fetch(BASE + '/trade', { redirect: 'manual' }); ok(r.status !== 200 || !(await r.text()).includes('My trade list'), 'signed out: the page doesn’t open'); }

// tidy: switch the throwaway members off
for (const n of [P1, P2, P3]) await req(A, 'POST', `/api/admin/users/${n}/access`, { on: false }).catch(() => {});
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
