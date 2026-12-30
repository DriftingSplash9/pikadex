// v33: end-to-end check of accounts against a running local Worker (wrangler dev on a migrated local D1 copy). Never run it against the
// live site: it creates a user and writes rows. Exits 1 on any failure.
// Run it more than about twice in 15 minutes and the site-wide sign-in and join limits (v33.1, v33.3) start refusing: clear them first with
// wrangler d1 execute pikadex-data --local --command "DELETE FROM logins"
import { readFileSync } from 'node:fs';
const BASE = process.argv[2] || 'http://127.0.0.1:8841', TPASS = process.argv[3];
if (!TPASS || /example\.com/.test(BASE)) { console.log('usage: local base URL and test passphrase; never the live site'); process.exit(2); }
let bad = 0; const ok = (c, msg) => { if (!c) { bad++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const H = { 'X-Req': '1', 'Content-Type': 'application/json' };
async function login(u, p) {
  const r = await fetch(BASE + '/login', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ u, p }) });
  const sc = r.headers.get('set-cookie') || ''; const m = sc.match(/s=([^;]*)/);
  return r.status === 303 && m && m[1] ? 's=' + m[1] : null;
}
const req = async (ck, method, path, body, raw) => {
  const r = await fetch(BASE + path, { method, redirect: 'manual', headers: { ...H, Cookie: ck || '', ...(raw ? { 'Content-Type': raw } : {}) }, body: raw ? body : body === undefined ? undefined : JSON.stringify(body) });
  let j = null; const t = await r.text(); try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, h: r.headers };
};
const SON = 'zzcheck' + Date.now().toString(36).slice(-4), SPASS = 'first passphrase ' + SON;

const T = await login('', TPASS);
ok(!!T && T.startsWith('s=owner.'), 'blank name + the owner’s passphrase signs in as owner (new cookie)');
ok(!(await login('owner', 'wrong one')), 'wrong passphrase refused');
const me = await req(T, 'GET', '/api/me');
ok(me.s === 200 && me.j.id === 'owner' && me.j.role === 'admin', '/api/me says owner, admin');

const { createHmac } = await import('node:crypto');
// v63: the test gate (tools/test/gate.mjs) passes its made-up key in PPB_SESSION_KEY; by hand it comes from the ignored .dev.vars
const key = process.env.PPB_SESSION_KEY || (readFileSync(new URL('../../.dev.vars', import.meta.url), 'utf8').match(/SESSION_KEY="([^"]+)"/) || [])[1];
const exp = Date.now() + 864e5, sig = createHmac('sha256', key).update('v1.' + exp).digest('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const old = await req(`s=${exp}.${sig}`, 'GET', '/api/me');
ok(old.s === 200 && old.j.id === 'owner', 'old cookie still signs the owner in');
const forged = await req(`s=robin.${exp}.${sig}`, 'GET', '/api/me');
ok(forged.s === 401, 'a cookie edited to another name is refused');
const tOwned = await req(T, 'GET', '/api/c/owned');
ok(tOwned.s === 200 && tOwned.j.docs.length > 0, `the owner sees their binder (${tOwned.j.docs.length} sets)`);
const tLatest = await req(T, 'GET', '/api/c/pxlatest');
const page = await (await fetch(BASE + '/', { headers: { Cookie: T } })).text();
ok(/window\.PPB_ME=\{"id":"owner","name":"Owner","role":"admin"\}/.test(page), 'page carries who is signed in');

const add = await req(T, 'POST', '/api/admin/users', { name: SON, pass: SPASS });
ok(add.s === 200 && add.j.id === SON, 'admin adds a member');
ok((await req(T, 'POST', '/api/admin/users', { name: SON, pass: SPASS })).s === 409, 'same name twice refused');
ok((await req(T, 'POST', '/api/admin/users', { name: 'shorty', pass: 'short' })).s === 400, 'short passphrase refused');
ok((await req(T, 'POST', '/api/admin/users', { name: 'elevenchar', pass: 'eleven char' })).s === 400, '11-character passphrase refused (v63: 12 minimum)');
const K = await login(SON.toUpperCase(), SPASS);
// v33.2: the watchlist is per person, and a member sees only their own slice of the price snapshot
{
  const wid = 'zzw' + Date.now().toString(36);
  const t1 = await req(T, 'PUT', '/api/d/buylist/' + wid, { set: 'SSP', num: 238, finish: 'R', name: 'x', got: false, target: 300, targetCur: 'CAD' });
  ok(t1.s === 200 && (await req(T, 'GET', '/api/watchlist/' + wid)).j.item.max_price_cad === 300, 'the owner wants a card at a target price');
  const kl = await req(K, 'GET', '/api/watchlist');
  ok(kl.s === 200 && !kl.j.items.some(e => e.id === wid), 'member does not see the owner’s targets');
  ok((await req(K, 'GET', '/api/watchlist/' + wid)).s === 404, 'member can’t open the owner’s item by id');
  ok((await req(K, 'PATCH', '/api/watchlist/' + wid, { dismissed: true })).s === 404, 'member can’t change the owner’s item');
  await req(K, 'PUT', '/api/d/buylist/' + wid, { kind: 'sealed', name: 'Member pack', got: false, target: 5 });
  ok((await req(K, 'GET', '/api/watchlist/' + wid)).j.item.kind === 'pack', 'member can use the same id on their own list');
  ok((await req(T, 'GET', '/api/watchlist/' + wid)).j.item.kind === 'card', 'the owner’s item is untouched by the member’s');
  ok((await req(K, 'POST', '/api/snapshot/write?day=2026-12-14')).s === 403, 'member can’t write a snapshot');
  const ks = await req(K, 'GET', '/api/snapshot/latest');
  if (ks.s === 200) ok(!Object.keys(ks.j.products || {}).some(k => k.startsWith('s|')) && !Object.keys(ks.j.cards || {}).length, 'member snapshot holds none of the owner’s cards or sealed prices');
  else ok(ks.s === 404, 'member snapshot: none written yet (404)');
  await req(T, 'DELETE', '/api/d/buylist/' + wid); await req(K, 'DELETE', '/api/d/buylist/' + wid);
}
ok(!!K && K.startsWith(`s=${SON}.`), 'member signs in (name in any case)');
const kme = await req(K, 'GET', '/api/me');
ok(kme.j.id === SON && kme.j.role === 'member', 'member /api/me');
for (const c of ['owned', 'buylist', 'vbinder', 'vgame', 'photos', 'xsets', 'sealed']) {
  const r = await req(K, 'GET', '/api/c/' + c);
  if (c === 'vgame') ok(r.s === 200 && r.j.docs.length === 1 && r.j.docs[0].id === 'state' && r.j.docs[0].data.wallet === 50000 && r.j.docs[0].data.opened === 0, 'member starts with only the $50,000 welcome wallet (v34.1)');
  else ok(r.s === 200 && r.j.docs.length === 0, `member starts with no ${c}`); }
const kl = await req(K, 'GET', '/api/c/pxlatest');
ok(kl.s === 200 && kl.j.docs.length === 0 && tLatest.j.docs.length > 0, 'member sees no latest-price docs for sets they don’t have');
const klog = await req(K, 'GET', '/api/c/pxlog');
ok(klog.j.docs.every(d => !('targets' in d.data) && !('errs' in d.data) && !('priced' in d.data)), 'price job notes are trimmed for members');
const kpx = await req(K, 'GET', '/api/prices?r=1M');
ok(kpx.s === 200 && Object.keys(kpx.j.items).length === 0, 'member price history has none of the owner’s keys');
const kw = await req(K, 'GET', '/api/prices/watch');
ok(kw.s === 200 && Object.keys(kw.j.items).length === 0, 'member Buy list watch is empty');
ok((await req(K, 'GET', '/api/admin/users')).s === 403, 'member gets 403 on admin routes');
ok((await req(K, 'POST', '/api/prices/run')).s === 403, 'member can’t start a price run');

// writes stay apart
const code = tOwned.j.docs[0].id, tBefore = JSON.stringify(tOwned.j.docs[0].data);
ok((await req(K, 'PUT', `/api/d/owned/${code}`, { c: { 1: { R: 3 } }, p: {} })).s === 200, 'member saves a card');
const tAfter = (await req(T, 'GET', '/api/c/owned')).j.docs.find(d => d.id === code);
ok(JSON.stringify(tAfter.data) === tBefore, 'the owner’s same set is unchanged');
const kOwned = await req(K, 'GET', '/api/c/owned');
ok(kOwned.j.docs.length === 1 && kOwned.j.docs[0].data.c[1].R === 3, 'member sees only their own card');
ok((await req(K, 'POST', '/api/vgame/save', { id: 'accountscheck1', base: 0, state: { wallet: 0, era: 2, day: '' }, cards: {} })).s === 200, 'member game starts its own wallet');
const tWallet = (await req(T, 'GET', '/api/c/vgame')).j.docs.find(d => d.id === 'state');
ok(tWallet && tWallet.data.wallet !== 0, 'the owner’s wallet untouched');
ok((await req(K, 'DELETE', `/api/d/owned/${code}`)).s === 200 && (await req(T, 'GET', '/api/c/owned')).j.docs.some(d => d.id === code), 'member delete removes only their row');
const kpx2 = await req(K, 'PUT', `/api/d/owned/${code}`, { c: { 1: { R: 1 } }, p: {} });
const kpx3 = await req(K, 'GET', '/api/prices?r=All');
// v83: the card page's own price history follows the same rule (the gate seeds two finishes of card 1 and one of card 2)
if (code === 'SVI') { const cp = async (k, n) => Object.keys((await req(k, 'GET', '/api/prices/card/SVI/' + n)).j.s || {}).sort().join();
  ok(await cp(T, 1) === 'R,RH' && await cp(T, 2) === 'R', 'card page prices: the admin sees every finish');
  ok(await cp(K, 1) === 'R' && await cp(K, 2) === '', 'card page prices: a member sees only the finish they own');
  ok((await req(K, 'GET', '/api/prices/card/SVI/x')).s === 404 && (await req('', 'GET', '/api/prices/card/SVI/1')).s === 401, 'card page prices: a bad number is refused, and signing in is needed'); }
else ok(false, 'card page prices: the seeded set is SVI, not ' + code);
ok(Object.keys(kpx3.j.items).every(k => k === `c|${code}|1|R`), 'member price history shows only their own card key');
const kl2 = await req(K, 'GET', '/api/c/pxlatest');
ok(kl2.j.docs.every(d => d.id === code), 'member gets latest prices only for their own set');
ok((await req(K, 'POST', '/api/log', { rows: [{ step: 'check' }] })).s === 200, 'member error log write');

// photos
const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');
const up = await req(K, 'POST', '/api/blob', png, 'image/png');
ok(up.s === 200 && /^[a-f0-9]{32}$/.test(up.j.id), 'member uploads a photo');
ok((await req(K, 'GET', '/_blob/' + up.j.id)).s === 200, 'member opens own photo');
ok((await req(T, 'GET', '/_blob/' + up.j.id)).s === 200, 'admin opens member photo');
const tPhotos = (await req(T, 'GET', '/api/c/photos')).j.docs;
const tBlob = JSON.stringify(tPhotos).match(/[a-f0-9]{32}/);
if (tBlob) ok((await req(K, 'GET', '/_blob/' + tBlob[0])).s === 404, 'member can’t open the owner’s photo');

// summary, passphrase change, access off
const sum = await req(T, 'GET', `/api/admin/users/${SON}/summary`);
ok(sum.s === 200 && sum.j.cards === 1 && sum.j.wallet === 0, 'admin summary of the member');
const ch = await req(K, 'POST', '/api/me/pass', { current: SPASS, next: SPASS + ' two' });
ok(ch.s === 200, 'member changes own passphrase');
const K2 = 's=' + (ch.h.get('set-cookie') || '').match(/s=([^;]*)/)[1];
ok((await req(K, 'GET', '/api/me')).s === 401, 'older sessions end after a passphrase change');
ok((await req(K2, 'GET', '/api/me')).s === 200, 'the changing device stays signed in');
ok((await req(K2, 'POST', '/api/me/pass', { current: 'nope nope', next: 'whatever12345' })).s === 403, 'wrong current passphrase refused');
ok((await req(T, 'POST', `/api/admin/users/${SON}/pass`, { pass: 'reset by admin 1' })).s === 200, 'admin sets a new passphrase');
ok((await req(K2, 'GET', '/api/me')).s === 401 && !!(await login(SON, 'reset by admin 1')), 'admin reset ends sessions; new passphrase works');
ok((await req(T, 'POST', `/api/admin/users/owner/access`, { on: false })).s === 400, 'admin can’t turn own access off');
ok((await req(T, 'POST', `/api/admin/users/${SON}/access`, { on: false })).s === 200, 'admin turns access off');
ok(!(await login(SON, 'reset by admin 1')), 'turned-off member can’t sign in');
ok((await req(T, 'POST', `/api/admin/users/${SON}/access`, { on: true })).s === 200 && !!(await login(SON, 'reset by admin 1')), 'access back on');
const list = await req(T, 'GET', '/api/admin/users');
ok(list.s === 200 && list.j.users.some(u => u.id === 'owner') && list.j.users.every(u => !('pass_hash' in u)), 'user list has no passphrase hashes');
ok((await req('', 'GET', '/api/me')).s === 401, 'signed out: 401');
const lp = await (await fetch(BASE + '/')).text();
ok(/name="u"/.test(lp) && !/the owner|owner/.test(lp), 'sign-in page asks for a name and lists nobody');
// v33.1: sliding sign-in (audit item 6): an old or day-old cookie gets a fresh one on a page load, 14 days long
const pg = await fetch(BASE + '/', { headers: { Cookie: `s=${exp}.${sig}` }, redirect: 'manual' });
const sc = pg.headers.get('set-cookie') || '';
ok(pg.status === 200 && /s=owner\.\d+\./.test(sc) && /Max-Age=1209600/.test(sc), 'old cookie is renewed as a 14-day cookie on a page load');
const fresh = await fetch(BASE + '/', { headers: { Cookie: T }, redirect: 'manual' });
ok(!(fresh.headers.get('set-cookie') || ''), 'a new cookie is not renewed again');
// v33.1: sign-in limits (audit item 7). Per IP: 5 wrong in 15 minutes. Per name: 10 in an hour, from any address.
// (wrangler dev passes CF-Connecting-IP through, so the test can play several addresses; if it doesn't, the per-name test is skipped)
const tryAs = async (ip, u, p) => (await fetch(BASE + '/login', { method: 'POST', redirect: 'manual', headers: { 'CF-Connecting-IP': ip }, body: new URLSearchParams({ u, p }) })).status;
const ipA = '203.0.113.' + (Date.now() % 200 + 1), who = 'nobody' + Date.now().toString(36);
const a = []; for (let i = 0; i < 6; i++) a.push(await tryAs(ipA, who, 'wrong ' + i));
ok(a.slice(0, 5).every(x => x === 401) && a[5] === 429, `per address: 5 wrong tries, then refused (${a.join(',')})`);
const b = []; for (let i = 0; i < 6; i++) b.push(await tryAs('198.51.100.' + (i + 10), who, 'wrong ' + i));
if (b[0] === 429 && a[5] === 429 && b.every(x => x === 429)) console.log('skip  per-name limit (this server ignores CF-Connecting-IP)');
else ok(b.slice(0, 5).every(x => x === 401) && b[5] === 429, `per name: 10 wrong tries from many addresses, then refused (${b.join(',')})`);
ok(await tryAs('192.0.2.77', 'owner', TPASS) === 303, 'another name still signs in meanwhile');
// v33.3: invite codes
{
  const join = async (f, ip = '192.0.2.' + (Date.now() % 200 + 20)) => { const r = await fetch(BASE + '/join', { method: 'POST', redirect: 'manual', headers: { 'CF-Connecting-IP': ip }, body: new URLSearchParams(f) });
    return { s: r.status, ck: ((r.headers.get('set-cookie') || '').match(/s=([^;]*)/) || [])[1], t: await r.text() }; };
  const jp = await fetch(BASE + '/join?code=ABCD-EFGH-JKMN');
  const jt = await jp.text();
  ok(jp.status === 200 && /name="code"[^>]*value="ABCD-EFGH-JKMN"/.test(jt), 'join page opens signed out, with the code from the link filled in');
  ok(!/zzcheck|owner/i.test(jt.replace(/from the owner|Ask the owner/g, '')), 'join page names nobody');
  const mk = await req(T, 'POST', '/api/admin/invites', { note: 'test friend' });
  ok(mk.s === 200 && /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(mk.j.code) && mk.j.link === '/join?code=' + mk.j.code, 'admin makes a code: ' + mk.j.code);
  const lst = await req(T, 'GET', '/api/admin/invites');
  ok(lst.s === 200 && lst.j.invites.some(v => v.id === mk.j.id && !v.used_by) && !JSON.stringify(lst.j).includes(mk.j.code), 'the list shows the code as open, without the code itself');
  const NEW = 'zzjoin' + Date.now().toString(36).slice(-4), NP = 'joined passphrase ' + NEW;
  ok((await join({ code: 'ABCD-EFGH-JKMN', u: NEW, p: NP, p2: NP })).s === 403, 'a made-up code is refused');
  ok((await join({ code: mk.j.code, u: NEW, p: NP, p2: NP + 'x' })).s === 400, 'passphrases that differ are refused');
  ok((await join({ code: mk.j.code, u: SON, p: NP, p2: NP })).s === 409, 'a name someone has is refused');
  const jn = await join({ code: mk.j.code.toLowerCase().replace(/-/g, ' '), u: NEW, p: NP, p2: NP });
  ok(jn.s === 303 && jn.ck && jn.ck.startsWith(NEW + '.'), 'the right code (any case or spacing) makes the account and signs in');
  const nme = await req('s=' + jn.ck, 'GET', '/api/me');
  ok(nme.s === 200 && nme.j.id === NEW && nme.j.role === 'member', 'new person is a member');
  const no = await req('s=' + jn.ck, 'GET', '/api/c/owned');
  ok(no.s === 200 && no.j.docs.length === 0, 'new person starts with an empty binder');
  const jw = await req('s=' + jn.ck, 'GET', '/api/d/vgame/state');
  ok(jw.s === 200 && jw.j.data.wallet === 50000, 'someone who joins with a code starts with $50,000 of game money');
  ok((await req('s=' + jn.ck, 'GET', '/api/admin/invites')).s === 403, 'a member can’t list invite codes');
  ok((await req('s=' + jn.ck, 'POST', '/api/admin/invites', {})).s === 403, 'a member can’t make invite codes');
  ok(!!(await login(NEW, NP)), 'new person signs in with their own name and passphrase');
  ok((await join({ code: mk.j.code, u: NEW + 'b', p: NP, p2: NP })).s === 403, 'a used code is refused');
  ok((await req(T, 'GET', '/api/admin/invites')).j.invites.find(v => v.id === mk.j.id).used_by === NEW, 'the list says who used it');
  const c2 = await req(T, 'POST', '/api/admin/invites', { note: 'cancel me' });
  ok((await req(T, 'DELETE', '/api/admin/invites/' + c2.j.id)).s === 200, 'admin cancels an open code');
  ok((await join({ code: c2.j.code, u: NEW + 'c', p: NP, p2: NP })).s === 403, 'a cancelled code is refused');
  const ipx = '198.51.100.' + (Date.now() % 200 + 30), tries = [];
  for (let i = 0; i < 11; i++) tries.push((await join({ code: 'ZZZZ-ZZZZ-ZZZ' + 'ABCDEFGHJKM'[i], u: 'nobodyx', p: NP, p2: NP }, ipx)).s);
  ok(tries.slice(0, 10).every(x => x === 403) && tries[10] === 429, `10 wrong codes from one address, then refused (${tries.join(',')})`);
  const lp = await (await fetch(BASE + '/')).text();
  ok(/href="\/join"/.test(lp), 'sign-in page links to the join page');
}
// v34.1: a new account starts with the $50,000 welcome wallet
{
  const W = 'zzwel' + Date.now().toString(36).slice(-4), WP = 'welcome pass ' + W;
  ok((await req(T, 'POST', '/api/admin/users', { name: W, pass: WP })).s === 200, 'admin adds a member for the welcome check');
  const WC = await login(W, WP), st = await req(WC, 'GET', '/api/d/vgame/state');
  ok(st.s === 200 && st.j.data && st.j.data.wallet === 50000 && st.j.data.era === 2, 'a new member’s game wallet starts at $50,000');
  const th = await req(T, 'GET', '/api/d/vgame/state');
  ok(th.s !== 200 || th.j.data.welcome == null, 'the admin’s own wallet is untouched');
}
// v34: compare real binders (each person lets named people compare with them)
{
  const C = 'zzcmp' + Date.now().toString(36).slice(-4), CP = 'compare pass ' + C;
  ok((await req(T, 'POST', '/api/admin/users', { name: C, pass: CP })).s === 200, 'admin adds a second member for compare');
  const Q = await login(C, CP);
  await req(Q, 'PUT', '/api/d/owned/SSP', { c: { 1: { R: 3 }, 2: { H: 1 } } });
  const D = 'zzcmd' + Date.now().toString(36).slice(-4), DP = 'compare pass ' + D;
  await req(T, 'POST', '/api/admin/users', { name: D, pass: DP }); const Z = await login(D, DP);
  await req(Z, 'PUT', '/api/d/owned/SSP', { c: { 3: { R: 1 } } });
  ok((await req(Z, 'GET', '/api/compare/' + C)).s === 403, 'a member can’t compare with someone who hasn’t allowed it');
  ok((await req(Z, 'POST', '/api/share', { name: 'nobodyzz9', on: true })).s === 404, 'allowing a name nobody has is refused');
  ok((await req(Q, 'POST', '/api/share', { name: D, on: true })).s === 200, 'a member allows another to compare');
  const sh = await req(Z, 'GET', '/api/share');
  ok(sh.s === 200 && sh.j.allowsMe.some(p => p.id === C) && !sh.j.allowsMe.some(p => p.id === 'owner'), 'the other sees who allows them, and nobody else');
  const cm = await req(Z, 'GET', '/api/compare/' + C);
  ok(cm.s === 200 && cm.j.them.sets.SSP && cm.j.them.sets.SSP['1'].R === 3 && cm.j.me.sets.SSP['3'].R === 1, 'compare returns both real binders’ card counts');
  ok(!JSON.stringify(cm.j).match(/usd|price|buylist|sealed|photo/i), 'compare carries no prices, Buy list, sealed or photos');
  ok((await req(Q, 'GET', '/api/compare/' + D)).s === 403, 'allowing is one way: the allower still needs the other’s yes');
  ok((await req(T, 'GET', '/api/compare/' + C)).s === 200, 'the admin can compare with anyone');
  ok((await req(Q, 'POST', '/api/share', { name: D, on: false })).s === 200 && (await req(Z, 'GET', '/api/compare/' + C)).s === 403, 'stopping takes it away again');
  ok((await req(Q, 'GET', '/api/c/share')).s === 404, 'the share list isn’t reachable through the generic routes');
  const cp = await fetch(BASE + '/compare', { headers: { Cookie: Q } });
  // v79: the menu no longer lists every page, so look for the app's own script and the compare view inside it
  const cs = (await cp.text()).match(/\/p\/core\.js\?v=\w+/), ct = cs ? await (await fetch(BASE + cs[0], { headers: { Cookie: Q } })).text() : '';
  ok(cp.status === 200 && /h ?={3} ?['"]compare['"]/.test(ct) && /['"]\/#compare['"], ?['"]Compare binders['"]/.test(ct), 'the Compare binders page opens');
}
if (bad) { console.log(bad + ' failed'); process.exit(1); } else console.log('all passed');
