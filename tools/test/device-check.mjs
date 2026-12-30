// Known devices and the sign-in limits, end to end against a running local Worker with made-up people. Never the live site.
//   node tools/test/device-check.mjs http://127.0.0.1:8841 "<the local test passphrase>"
import { createHmac } from 'node:crypto';
const BASE = process.argv[2] || 'http://127.0.0.1:8841', TPASS = process.argv[3], KEY = process.env.PPB_SESSION_KEY;
if (!TPASS || !KEY || !/^http:\/\/(127\.0\.0\.1|localhost):/.test(BASE)) { console.log('usage: a local address and the test passphrase, with PPB_SESSION_KEY; never the live site'); process.exit(2); }
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const sign = s => createHmac('sha256', KEY).update(s).digest('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const jar = r => Object.fromEntries((r.headers.getSetCookie() || []).map(c => { const p = c.split(';')[0], i = p.indexOf('='); return [p.slice(0, i), p.slice(i + 1)]; }));
const ck = o => Object.entries(o).filter(([, v]) => v).map(([k, v]) => k + '=' + v).join('; ');
let ipn = 1; const net = Math.floor(Math.random() * 250);   // a new address for each try, so only the per-name and per-device counts are at work
async function login(u, p, cookies = {}, ip = `10.${net}.${ipn >> 8}.${ipn++ & 255}`) { const r = await fetch(BASE + '/login', { method: 'POST', redirect: 'manual', headers: { Cookie: ck(cookies), 'CF-Connecting-IP': ip }, body: new URLSearchParams({ u, p }) }); return { s: r.status, j: jar(r), t: await r.text(), raw: r.headers.getSetCookie() }; }
const req = async (c, method, path, body) => { const r = await fetch(BASE + path, { method, redirect: 'manual', headers: { 'X-Req': '1', 'Content-Type': 'application/json', Cookie: ck(c) }, body: body && JSON.stringify(body) }); return { s: r.status, j: jar(r) }; };
const tag = Date.now().toString(36).slice(-5), A = 'zzdeva' + tag, B = 'zzdevb' + tag, PW = 'made up passphrase ' + tag, T = (await login('', TPASS)).j;
for (const p of [A, B]) ok((await req(T, 'POST', '/api/admin/users', { name: p, pass: PW })).s === 200, 'made-up person added');
const a1 = await login(A, PW), DA = 'dev.' + A, dev = { [DA]: a1.j[DA] }, b1 = await login(B, PW);
ok(a1.s === 303 && a1.j.s && a1.j[DA], 'signing in gives a session and a device cookie');
ok(/HttpOnly; Secure; SameSite=Lax/.test(a1.raw[1]) && a1.raw[0].startsWith('s='), 'the device cookie is closed to scripts, and the session comes first');
ok((await req(dev, 'GET', '/api/me')).s === 401, 'the device cookie alone opens nothing');
ok((await fetch(BASE + '/logout', { redirect: 'manual', headers: { Cookie: ck(a1.j) } })).headers.getSetCookie().every(c => !c.startsWith('dev.')), 'signing out keeps the device known');
const wrong = []; for (let i = 0; i < 10; i++) wrong.push((await login(A, 'wrong ' + i)).s);
ok(wrong.every(s => s === 401), 'ten wrong tries by a stranger, each from another address');
const st = await login(A, PW); ok(st.s === 429 && /signed in on before/.test(st.t), 'the name is locked for a stranger, even with the right passphrase');
ok((await login(A, PW, { ['dev.' + B]: b1.j['dev.' + B] })).s === 429, 'someone else’s known device doesn’t help');
ok((await login(A, PW, { [DA]: b1.j['dev.' + B] })).s === 429, 'nor does it under this name');
const [did, at, mac] = dev[DA].split('.');
ok((await login(A, PW, { [DA]: `${did}.${at}.${mac.slice(0, -2)}xx` })).s === 429 && (await login(A, PW, { [DA]: `${'0'.repeat(16)}.${at}.${mac}` })).s === 429, 'a made-up device cookie is refused');
const old = Date.now() - 181 * 864e5; ok((await login(A, PW, { [DA]: `${did}.${old}.${sign(`dev.${A}.${did}.${old}`)}` })).s === 429, 'a device from over 180 days ago is unknown');
ok((await login(A, 'wrong again', dev)).s === 401, 'a known device still needs the right passphrase');
const back = await login(A, PW, dev); ok(back.s === 303 && back.j.s && (await req(back.j, 'GET', '/api/me')).s === 200, 'the owner’s known device signs in while the name is locked');
ok(back.j[DA].split('.')[0] === did, 'and stays the same device');
ok((await login(A, PW)).s === 429, 'the name stays locked for strangers after that');
const dw = []; for (let i = 0; i < 11; i++) dw.push((await login(A, 'guess ' + i, dev)).s);
ok(dw.slice(0, 10).every(s => s === 401) && dw[10] === 429 && (await login(A, PW, dev)).s === 429, 'a known device gets 10 tries an hour too: ' + dw.join(' '));
const one = []; for (let i = 0; i < 6; i++) one.push((await login(B, 'wrong ' + i, { ['dev.' + B]: b1.j['dev.' + B] }, `10.${net}.255.9`)).s);
ok(one.slice(0, 5).every(s => s === 401) && one[5] === 429, 'the limit per address still holds for a known device: ' + one.join(' '));
// a sign-in from before this change gets its device cookie at the next daily renewal
const exp = Date.now() + 12 * 864e5, was = { s: `${B}.${exp}.${sign(`v2.${B}.${exp}`)}` };
const pageOf = async c => { const r = await fetch(BASE + '/', { headers: { Cookie: ck(c) } }); await r.text(); return jar(r); };
const rn = await pageOf(was); ok(!rn.s && !rn['dev.' + B], 'a sign-in from before the account was made is refused');
ok(!Object.keys(await pageOf({ s: b1.j.s })).length, 'a fresh sign-in is not renewed again');
const tx = Date.now() + 12 * 864e5, tr = await pageOf({ s: `owner.${tx}.${sign(`v2.owner.${tx}`)}` }); ok(tr.s && tr['dev.owner'], 'an older sign-in gets a new session and a device cookie');
const again = await pageOf({ s: `owner.${tx}.${sign(`v2.owner.${tx}`)}`, 'dev.owner': tr['dev.owner'] }); ok(again.s && !again['dev.owner'], 'a device that is already known isn’t given another');
// a new passphrase makes other devices unknown, and keeps the one it was changed on
const bdev = { ['dev.' + B]: b1.j['dev.' + B] }, cp = await req(b1.j, 'POST', '/api/me/pass', { current: PW, next: PW + ' two' }); ok(cp.s === 200 && cp.j['dev.' + B], 'changing the passphrase gives this device a new cookie');
for (let i = 0; i < 10; i++) await login(B, 'wrong ' + i);
ok((await login(B, PW + ' two', bdev)).s === 429, 'after a new passphrase, earlier devices are strangers again');
ok((await login(B, PW + ' two', { ['dev.' + B]: cp.j['dev.' + B] })).s === 303, 'the device it was changed on is known');
await req(T, 'POST', `/api/admin/users/${B}/access`, { on: false }); ok((await login(B, PW + ' two', { ['dev.' + B]: cp.j['dev.' + B] })).s !== 303, 'access turned off: a known device can’t get in');
if (bad) { console.log(bad + ' failed'); process.exit(1); } else console.log('all passed');
