// Node tools/test/cup-http-check.mjs http://127.0.0.1:8851 "<test admin passphrase>"
// Three throwaway members sign up by code, play every match (giving up), reach the final, and an onlooker sees nothing.
const BASE = process.argv[2] || 'http://127.0.0.1:8851', TPASS = process.argv[3];
if (!TPASS || !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(BASE)) { console.log('usage: local base URL and test passphrase; never the live site'); process.exit(2); }
let bad = 0; const ok = (c, msg, x) => { if (!c) { bad++; console.log('FAIL', msg, x === undefined ? '' : JSON.stringify(x).slice(0, 600)); } else console.log('ok  ', msg); };
async function login(u, p) { const r = await fetch(BASE + '/login', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ u, p }) }), m = (r.headers.get('set-cookie') || '').match(/s=([^;]*)/); return r.status === 303 && m && m[1] ? 's=' + m[1] : null; }
const req = async (ck, method, p, body) => { const r = await fetch(BASE + p, { method, redirect: 'manual', headers: { 'X-Req': '1', 'Content-Type': 'application/json', Cookie: ck || '' }, body: body === undefined ? undefined : JSON.stringify(body) }), t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j }; };
const tag = Date.now().toString(36).slice(-4), PW = 'cup check pass ' + tag, N = ['zzada', 'zzben', 'zzcal', 'zzdot'].map(x => x + tag), A = await login('', TPASS), K = {}; ok(!!A, 'admin signs in');
for (const n of N) { await req(A, 'POST', '/api/admin/users', { name: n, pass: PW }); K[n] = await login(n, PW); } ok(N.every(n => K[n]), 'the members sign in');
const [a, b, c, d] = N.map(n => K[n]), cup = async (k, id) => (await req(k, 'GET', '/api/cups')).j.items.find(x => x.id === id);
ok((await req(null, 'GET', '/api/cups')).s === 401, 'signed out: refused');
const id = (await req(a, 'POST', '/api/cups')).j.id, code = (await cup(a, id)).code;
ok((await req(b, 'POST', '/api/cups/join', { code })).s === 200 && (await req(c, 'POST', '/api/cups/join', { code: code.toLowerCase() })).s === 200, 'two sign up with the code'); ok(!(await cup(d, id)) && !(await cup(A, id)), 'an onlooker and the admin don’t see it');
ok((await req(a, 'POST', `/api/cups/${id}/start`)).s === 200, 'started'); let t = await cup(a, id); ok(t.status === 'play' && t.matches.length === 3 && t.rounds[0].keep === 2, 'three matches, the top two go on', t);
let k = 0, fin = 0, stad = 0; for (; k < 8 && t.status === 'play'; k++) { for (const ck of [a, b, c]) { const T = await cup(ck, id), m = T.matches.find(m => m.winner == null && (m.a === T.seat || m.b === T.seat)); if (!m) continue;
    const r = await req(ck, 'POST', `/api/cups/${id}/play`, { seat: m.a === T.seat ? m.b : m.a }), v = await req(ck, 'GET', '/api/duels/' + r.j.duel); if (r.s !== 200 || v.s !== 200) { ok(false, 'the match opens', [r, v.s]); continue; }
    ok(v.j.view.g.ai.hand.every(h => h.kind === 'hidden') && !('tour' in v.j.view.g), 'the other hand and deck name stay hidden'); ok((await req(d, 'GET', '/api/duels/' + r.j.duel)).s === 404, 'and the match is shut to others'); if (v.j.view.g.final) fin++;
    const s = await req(ck, 'POST', `/api/duels/${r.j.duel}/move`, { seq: v.j.seq, t: 'stadium' }); if (!/unknown|not a move/i.test(s.j.detail || '')) stad++;
    const w = await req(ck, 'GET', '/api/duels/' + r.j.duel); await req(ck, 'POST', `/api/duels/${r.j.duel}/move`, { seq: w.j.seq, t: 'resign' }); break; } t = await cup(a, id); }
ok(k === 4 && fin === 1 && t.status === 'over' && t.winner !== null && t.players.every(p => p.deck), 'three matches and one final, then a champion and every deck named', [k, fin, t]); ok(stad === 4, 'a Stadium action is a known move online');
ok((await req(b, 'GET', '/api/duels/waiting')).j.n === 0, 'nothing left waiting'); ok((await req(c, 'GET', '/api/me/export')).j.tournaments.length === 1, 'my data has it');
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
