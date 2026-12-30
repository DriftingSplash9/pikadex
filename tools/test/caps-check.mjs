// v63 (audit 2): the daily caps on Snap card readings (/api/read) and photo uploads (/api/blob), against a running local Worker
// started with CAP_READ=3 and CAP_BLOB=3 (tools/test/gate.mjs does this), never the live site.
//   node tools/test/caps-check.mjs http://127.0.0.1:<port> "<test admin passphrase>"
// Adds two throwaway members and checks: the first 3 calls of each kind go through to the normal handler (locally /api/read answers
// 503 ai_not_bound, since there's no AI binding); the 4th gets 429 daily_cap with a message and stores nothing; the other member's
// count is their own. Exits 1 on any failure.
const BASE = process.argv[2] || 'http://127.0.0.1:8881', TPASS = process.argv[3];
if (!TPASS || /example\.com/.test(BASE)) { console.log('usage: local base URL and test passphrase; never the live site'); process.exit(2); }
let bad = 0; const ok = (c, msg) => { if (!c) { bad++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
async function login(u, p) {
  const r = await fetch(BASE + '/login', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ u, p }) });
  const m = (r.headers.get('set-cookie') || '').match(/s=([^;]*)/); return r.status === 303 && m && m[1] ? 's=' + m[1] : null;
}
const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), c => c.charCodeAt(0));
const post = async (ck, p, body, type) => {
  const r = await fetch(BASE + p, { method: 'POST', redirect: 'manual', headers: { 'X-Req': '1', 'Content-Type': type, Cookie: ck }, body });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j };
};
const tag = Date.now().toString(36).slice(-4), U1 = 'zzcapa' + tag, U2 = 'zzcapb' + tag, PW = 'caps check pass ' + tag;
const A = await login('', TPASS); ok(!!A, 'admin signs in');
for (const n of [U1, U2]) ok((await post(A, '/api/admin/users', JSON.stringify({ name: n, pass: PW }), 'application/json')).s === 200, 'admin adds ' + n);
const K1 = await login(U1, PW), K2 = await login(U2, PW); ok(K1 && K2, 'both members sign in');

const reads = []; for (let i = 0; i < 4; i++) reads.push(await post(K1, '/api/read', PNG, 'image/png'));
ok(reads.slice(0, 3).every(r => r.s !== 429), 'first 3 readings reach the reader (status ' + reads.slice(0, 3).map(r => r.s).join(',') + ')');
ok(reads[3].s === 429 && reads[3].j && reads[3].j.error === 'daily_cap' && /tomorrow/.test(reads[3].j.detail || ''), '4th reading: 429 daily_cap with a message');
const ups = []; for (let i = 0; i < 4; i++) ups.push(await post(K1, '/api/blob', PNG, 'image/png'));
ok(ups.slice(0, 3).every(r => r.s === 200 && r.j && r.j.id), 'first 3 photo saves stored');
ok(ups[3].s === 429 && ups[3].j && ups[3].j.error === 'daily_cap' && !ups[3].j.id, '4th photo save: 429 daily_cap, nothing stored');
ok((await post(K2, '/api/read', PNG, 'image/png')).s !== 429, 'the other member still has their own readings');
ok((await post(K2, '/api/blob', PNG, 'image/png')).s === 200, 'the other member still has their own photo saves');
console.log(bad ? `caps-check: ${bad} failed` : 'caps-check: all passed');
process.exit(bad ? 1 : 0);
