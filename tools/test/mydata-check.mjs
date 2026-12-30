// Download my data and Delete my account, end to end against a running local Worker with made-up people. Never the live site.
//   node tools/test/mydata-check.mjs http://127.0.0.1:8841 "<the local test passphrase>"
const BASE = process.argv[2] || 'http://127.0.0.1:8841', TPASS = process.argv[3];
if (!TPASS || !/^http:\/\/(127\.0\.0\.1|localhost):/.test(BASE)) { console.log('usage: a local address and the test passphrase; never the live site'); process.exit(2); }
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
async function login(u, p) { const r = await fetch(BASE + '/login', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ u, p }) }); const m = (r.headers.get('set-cookie') || '').match(/s=([^;]*)/); return r.status === 303 && m && m[1] ? 's=' + m[1] : null; }
async function req(ck, method, path, body, raw) { const r = await fetch(BASE + path, { method, redirect: 'manual', headers: { 'X-Req': '1', 'Content-Type': raw || 'application/json', Cookie: ck || '' }, body: raw ? body : body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let j = t; try { j = JSON.parse(t); } catch {} return { s: r.status, j, h: r.headers }; }
const tag = Date.now().toString(36).slice(-5), P1 = 'zzdela' + tag, P2 = 'zzdelb' + tag, PW = 'made up passphrase ' + tag, T = await login('', TPASS);
for (const p of [P1, P2]) ok((await req(T, 'POST', '/api/admin/users', { name: p, pass: PW })).s === 200, 'made-up person added');
const A = await login(P1, PW), B = await login(P2, PW); ok(A && B, 'both sign in (a new account’s first sign-in works)');
const jpg = new Uint8Array([255, 216, 255, 217, 1, 2, 3]);
for (const k of [A, B]) { await req(k, 'PUT', '/api/d/owned/SVI', { c: { 1: { R: 3 } }, p: {} }); await req(k, 'PUT', '/api/d/buylist/w1', { set: 'SVI', num: 2, name: '=cmd', got: false, target: 12, targetCur: 'CAD' });
  await req(k, 'POST', '/api/vgame/save', { id: 'mydatacheck1', base: 0, state: { wallet: 5, era: 2 }, cards: { SVI: { 4: { R: 2 } } } }); await req(k, 'POST', '/api/vtrade/me', { on: true, who: 'all' }); }
const pa = (await req(A, 'POST', '/api/blob', jpg, 'image/jpeg')).j.id, pb = (await req(B, 'POST', '/api/blob', jpg, 'image/jpeg')).j.id;
await req(A, 'PUT', '/api/d/photos/SVI-1', { asset: pa }); await req(A, 'POST', '/api/share', { name: P2, on: true }); await req(B, 'POST', '/api/share', { name: P1, on: true });
ok((await req(A, 'POST', '/api/vtrade/offers', { to: P2, give: { cards: [{ set: 'SVI', num: 4, f: 'R', n: 1 }] }, get: { money: 1 }, note: 'hi' })).s === 200, 'an open virtual trade between them');
const x = await req(A, 'GET', '/api/me/export'), t = JSON.stringify(x.j);
ok(x.s === 200 && x.j.data.owned.SVI.c[1].R === 3 && x.j.data.buylist.w1.target === 12 && x.j.data.vbinder.SVI && x.j.data.vgame.state && x.j.photos.some(p => p.id === pa) && x.j.virtualTrades.length === 1, 'the download has cards, Want list, virtual cards, money, target prices, photo and trade');
ok(!/pbkdf2|pass_hash/.test(t) && !t.includes(pb), 'no passphrase hash, nothing of the other person’s');
ok((await req('', 'GET', '/api/me/export')).s === 401 && (await req('', 'POST', '/api/me/delete', { name: P1, current: PW })).s === 401, 'both need signing in');
const keep = JSON.stringify((await req(B, 'GET', '/api/me/export')).j.data.owned);
ok((await req(A, 'POST', '/api/me/delete', { name: P1, current: 'not the passphrase' })).s === 403, 'delete: a wrong passphrase is refused');
ok((await req(A, 'POST', '/api/me/delete', { name: P2, current: PW })).s === 400, 'delete: another person’s name is refused');
ok((await fetch(BASE + '/api/me/delete', { method: 'POST', headers: { Cookie: A, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: P1, current: PW }) })).status === 400, 'delete: a form on another site can’t send it');
ok((await req(T, 'POST', '/api/me/delete', { name: 'owner', current: TPASS })).s === 403 && (await req(T, 'GET', '/api/me')).s === 200, 'delete: the admin account is refused');
ok(JSON.stringify((await req(A, 'GET', '/api/me/export')).j.data) === JSON.stringify(x.j.data), 'after the refusals nothing is gone');
const d = await req(A, 'POST', '/api/me/delete', { name: P1.toUpperCase(), current: PW });
ok(d.s === 200 && /s=;/.test(d.h.get('set-cookie') || ''), 'delete works and signs out');
ok((await req(A, 'GET', '/api/me')).s === 401 && !(await login(P1, PW)), 'the old sign-in and passphrase stop working');
ok((await req(T, 'GET', '/_blob/' + pa)).s === 404 && (await req(B, 'GET', '/_blob/' + pb)).s === 200, 'their photo is gone, the other person’s is not');
ok(!(await req(T, 'GET', '/api/admin/users')).j.users.some(u => u.id === P1), 'gone from the People list');
const after = (await req(B, 'GET', '/api/me/export')).j;
ok(JSON.stringify(after.data.owned) === keep && after.virtualTrades.length === 0 && !after.data.share.allow.ids.includes(P1), 'the other person keeps their cards; the trade and the share are gone');
ok((await req(B, 'GET', '/api/vtrade')).s === 200 && (await req(B, 'GET', '/api/duels')).s === 200 && (await req(B, 'GET', '/api/share')).s === 200, 'their trade, battle and share pages still answer');
ok((await req(T, 'POST', '/api/admin/users', { name: P1, pass: PW + ' new' })).s === 200, 'the name can be used again');
const N = await login(P1, PW + ' new'), nx = (await req(N, 'GET', '/api/me/export')).j;
ok(!nx.data.owned && !nx.data.buylist && !nx.photos.length && nx.data.vgame && nx.data.vgame.state, 'the new account starts empty, with its welcome money');
ok((await req(A, 'GET', '/api/me')).s === 401, 'a sign-in left over from the deleted person doesn’t open it');
if (bad) { console.log(bad + ' failed'); process.exit(1); } else console.log('all passed');
