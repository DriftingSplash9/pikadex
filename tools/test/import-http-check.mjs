// v181 Import, end to end: POST /api/me/import against a running local Worker with a real D1, never the live site.
//   node tools/test/import-http-check.mjs http://127.0.0.1:8861 "<test admin passphrase>"
// A member's download put back into a second, empty account gives the same cards, Want list and sealed products; a stale preview saves nothing;
// Undo empties it again; the first account never changes. Exits 1 on any failure.
const BASE = process.argv[2] || 'http://127.0.0.1:8861', TPASS = process.argv[3];
if (!TPASS || /example\.com/.test(BASE)) { console.log('usage: local base URL and test passphrase; never the live site'); process.exit(2); }
let bad = 0; const ok = (c, msg, x = '') => { if (!c) { bad++; console.log('FAIL', msg, x); } else console.log('ok  ', msg); }, J = JSON.stringify;
const login = async (u, p) => { const r = await fetch(BASE + '/login', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ u, p }) }), m = (r.headers.get('set-cookie') || '').match(/s=([^;]*)/); return r.status === 303 && m && m[1] ? 's=' + m[1] : null; };
const req = async (ck, method, p, body, h = { 'X-Req': '1' }) => { const r = await fetch(BASE + p, { method, redirect: 'manual', headers: { 'Content-Type': 'application/json', ...h, Cookie: ck || '' }, body: body === undefined ? undefined : J(body) }); let j = null; try { j = await r.json(); } catch { /* a redirect */ } return { s: r.status, j }; };
const tag = Date.now().toString(36).slice(-4), P1 = 'zzimpa' + tag, P2 = 'zzimpb' + tag, PW = 'import check pass ' + tag, U = '/api/me/import';
const A = await login('', TPASS); ok(!!A, 'admin signs in'); for (const n of [P1, P2]) ok((await req(A, 'POST', '/api/admin/users', { name: n, pass: PW })).s === 200, 'admin adds ' + n);
const K1 = await login(P1, PW), K2 = await login(P2, PW); ok(K1 && K2, 'both members sign in');
const own = async k => Object.fromEntries((await req(k, 'GET', '/api/c/owned')).j.docs.map(d => [d.id, d.data.c]).filter(d => Object.keys(d[1]).length)), list = async (k, c) => Object.fromEntries((await req(k, 'GET', '/api/c/' + c)).j.docs.filter(d => d.id !== '_meta').map(d => [d.id, d.data]));
for (const [set, d] of [['MEW', { 1: { R: 2, RH: 1 }, 151: { H: 1 } }], ['SVI', { 25: { R: 4 } }], ['t.base1', { 4: { H: 1 } }]]) ok((await req(K1, 'POST', '/api/owned/' + set, { id: 'importchk' + tag, d })).s === 200, 'first member has cards of ' + set);
await req(K1, 'PUT', '/api/d/buylist/MEW-6', { set: 'MEW', num: 6, name: 'Charizard ex', finish: 'H', got: false, target: 12.5, targetCur: 'CAD', added: '2026-12-01' }); await req(K1, 'PUT', '/api/d/sealed/box1', { name: '151 box', qty: 2, parts: ['a'], cost: 9, costCur: 'USD' });
await req(K1, 'PUT', '/api/d/xsets/t.base1', { name: 'Base Set', printed: 102, era: 'Base', lang: 'en', id: 'base1', cards: [[4, 'Charizard', 'en/base/base1/4']] });
const x = (await req(K1, 'GET', '/api/me/export')).j, first = J([await own(K1), await list(K1, 'buylist'), await list(K1, 'sealed')]); ok(x.app === 'Pikadex', 'the first member’s download');
const c = {}, rows = (coll, skip) => Object.entries(x.data[coll]).filter(e => e[0] !== skip).map(([id, data]) => ({ id, data })); for (const s in x.data.owned) for (const n in x.data.owned[s].c) for (const f in x.data.owned[s].c[n]) ((c[s] = c[s] || {})[n] = c[s][n] || {})[f] = [0, x.data.owned[s].c[n][f]];
const body = { c, x: x.data.xsets, buy: rows('buylist'), sealed: rows('sealed', '_meta') };
ok((await req(K2, 'POST', U, body, {})).s === 400, 'refuses a request without the site’s own header'); ok((await req('', 'POST', U, body)).s !== 200, 'refuses someone signed out'); ok(J(await own(K2)) === '{}', 'and nothing was saved');
const s = await req(K2, 'POST', U, body); ok(s.s === 200 && s.j.sets === 3, 'the second, empty account takes it in', J(s)); ok(J([await own(K2), await list(K2, 'buylist'), await list(K2, 'sealed')]) === first, 'and now has the same cards, Want list with target, and sealed products'); ok(!!(await list(K2, 'xsets'))['t.base1'], 'and the older set itself');
ok((await req(K2, 'POST', U, { c })).j.again === true && J(await own(K2)) === J(await own(K1)), 'the same request again counts once');
await req(K2, 'POST', '/api/owned/MEW', { id: 'importtap' + tag, d: { 1: { R: 1 } } }); const now = J(await own(K2)); const st = await req(K2, 'POST', U, { c: { SVI: { 25: { R: [4, 9] } }, MEW: { 1: { R: [2, 5] } } }, buy: [{ id: 'zz', data: { name: 'zz' } }] });
ok(st.s === 409 && J(await own(K2)) === now && !(await list(K2, 'buylist')).zz, 'a card changed since the preview: D1 saves nothing at all', J(st));
for (const [b, why] of [[{ c: { MEW: { 1: { R: [3, 99999] } } } }, 'an impossible count'], [{ c: { MEW: { 1: { '<b>': [0, 1] } } } }, 'a made-up finish'], [[], 'a list']]) ok((await req(K2, 'POST', U, b)).s === 400, 'refuses ' + why);
const back = {}; for (const k in c) for (const n in c[k]) for (const f in c[k][n]) ((back[k] = back[k] || {})[n] = back[k][n] || {})[f] = [k === 'MEW' && n === '1' && f === 'R' ? 3 : c[k][n][f][1], 0];
const u = await req(K2, 'POST', U, { c: back, undo: { at: s.j.at, x: ['t.base1'], buy: ['MEW-6'], sealed: ['box1'] } }); ok(u.s === 200 && u.j.took === 2 && J([await own(K2), await list(K2, 'buylist'), await list(K2, 'sealed')]) === '[{},{},{}]' && !(await list(K2, 'xsets'))['t.base1'], 'Undo empties it again', J(u));
ok(J([await own(K1), await list(K1, 'buylist'), await list(K1, 'sealed')]) === first, 'the first member’s cards never changed');
const huge = { c: {} }; for (let i = 0; i < 60; i++) { huge.c['S' + i] = {}; for (let j = 1; j <= 250; j++) huge.c['S' + i][j] = { R: [0, 2], RH: [0, 1] }; } const t = Date.now(), h = await req(K2, 'POST', U, huge); ok(h.s === 200 && Object.keys(await own(K2)).length === 60, `15,000 cards in one save (${Date.now() - t} ms, ${Math.round(J(huge).length / 1024)} KB)`, J(h));
console.log(bad ? bad + ' FAILED' : 'import-http-check: all good'); process.exit(bad ? 1 : 0);
