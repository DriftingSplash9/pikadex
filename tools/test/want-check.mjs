// v173 "Add all missing cards to Want list": end-to-end check of POST /api/buylist/batch against a running local Worker, never the live site.
//   node tools/test/want-check.mjs http://127.0.0.1:8861 "<test admin passphrase>"
// Cards go on once, whatever id an older entry has; the undo takes off only what that press added and never a card ticked Got;
// bad input changes nothing; another member's list is never touched. Exits 1 on any failure.
const BASE = process.argv[2] || 'http://127.0.0.1:8861', TPASS = process.argv[3];
if (!TPASS || /example\.com/.test(BASE)) { console.log('usage: local base URL and test passphrase; never the live site'); process.exit(2); }
let bad = 0; const ok = (c, msg) => { if (!c) { bad++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const login = async (u, p) => { const r = await fetch(BASE + '/login', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ u, p }) }), m = (r.headers.get('set-cookie') || '').match(/s=([^;]*)/); return r.status === 303 && m && m[1] ? 's=' + m[1] : null; };
const req = async (ck, method, p, body, h = { 'X-Req': '1' }) => { const r = await fetch(BASE + p, { method, redirect: 'manual', headers: { 'Content-Type': 'application/json', ...h, Cookie: ck || '' }, body: body === undefined ? undefined : JSON.stringify(body) }), t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j }; };
const tag = Date.now().toString(36).slice(-4), P1 = 'zzwant' + tag, P2 = 'zzwantb' + tag, PW = 'want check pass ' + tag, U = '/api/buylist/batch';
const A = await login('', TPASS); ok(!!A, 'admin signs in');
for (const n of [P1, P2]) ok((await req(A, 'POST', '/api/admin/users', { name: n, pass: PW })).s === 200, 'admin adds ' + n);
const K1 = await login(P1, PW), K2 = await login(P2, PW); ok(K1 && K2, 'both members sign in');
const list = async k => Object.fromEntries((await req(k, 'GET', '/api/c/buylist')).j.docs.map(d => [d.id, d.data]));
const card = (num, x = {}) => ({ set: 'SVI', num, name: 'Card ' + num, finish: 'R', market: 1.25, addUsd: 1.25, ...x });

await req(K1, 'PUT', '/api/d/buylist/oldid1', { set: 'SVI', num: 5, finish: 'H', name: 'mine already' });
await req(K2, 'PUT', '/api/d/buylist/SVI-7', { set: 'SVI', num: 7, finish: 'R', name: 'theirs' });
const a = await req(K1, 'POST', U, { add: [card(5), card(6, { finish: 'H' }), card(7), card(7), card(8, { market: -3, addUsd: 'x' })] }), l1 = await list(K1);
ok(a.s === 200 && a.j.ids.slice().sort().join() === 'SVI-6,SVI-7,SVI-8', 'adds the three new cards: not the one on the list under another id, nor the repeat');
ok(Object.keys(l1).length === 4 && l1.oldid1.name === 'mine already' && l1.oldid1.finish === 'H', 'the older entry is as it was');
ok(l1['SVI-6'].finish === 'H' && l1['SVI-6'].name === 'Card 6' && l1['SVI-6'].market === 1.25 && l1['SVI-6'].got === false && l1['SVI-6'].added === a.j.added, 'an added card keeps its finish, name and price');
ok(l1['SVI-8'].market === null && l1['SVI-8'].addUsd === null, 'a price that is not a price is left empty');
const again = await req(K1, 'POST', U, { add: [card(5), card(6), card(7), card(8)] });
ok(again.s === 200 && again.j.ids.length === 0 && Object.keys(await list(K1)).length === 4, 'a second press adds nothing');

for (const [b, why] of [[{ add: [card(9), { set: "SVI'; DROP", num: 1 }] }, 'a bad set code'], [{ add: [card(9), card(0)] }, 'card number 0'], [{ add: 'SVI' }, 'a list that is not a list'], [{}, 'an empty request'], [{ add: Array.from({ length: 1001 }, (_, i) => card(i + 1)) }, 'more than 1000 cards']])
  ok((await req(K1, 'POST', U, b)).s === 400, 'refuses ' + why);
ok(Object.keys(await list(K1)).length === 4, 'and a refused request adds nothing');
ok((await req(K1, 'POST', U, { add: [card(9)] }, {})).s === 400, 'refuses a request without the site’s own header');
ok((await req('', 'POST', U, { add: [card(9)] })).s !== 200, 'refuses someone signed out');

await req(K1, 'PUT', '/api/d/buylist/SVI-6', { ...l1['SVI-6'], got: true });
ok((await req(K1, 'POST', U, { del: ['SVI-7'], added: 'another time' })).j.ids.length === 0, 'an undo with another press’s stamp removes nothing');
const u = await req(K1, 'POST', U, { del: ['oldid1', 'SVI-6', 'SVI-7', 'SVI-8'], added: a.j.added }), l2 = await list(K1);
ok(u.s === 200 && u.j.ids.slice().sort().join() === 'SVI-7,SVI-8', 'undo takes off what the press added');
ok(Object.keys(l2).sort().join() === 'SVI-6,oldid1' && l2['SVI-6'].got === true, 'undo keeps the older entry and the card ticked Got');
const o = await list(K2); ok(Object.keys(o).join() === 'SVI-7' && o['SVI-7'].name === 'theirs', 'the other member’s list never changed');
const big = await req(K1, 'POST', U, { add: Array.from({ length: 300 }, (_, i) => card(i + 1, { set: 'PAL' })) });
ok(big.s === 200 && big.j.ids.length === 300, 'a whole set of 300 goes on in one press');
ok((await req(K1, 'POST', U, { del: big.j.ids, added: big.j.added })).j.ids.length === 300, 'and comes off in one undo');
console.log(bad ? bad + ' FAILED' : 'want-check: all good'); process.exit(bad ? 1 : 0);
