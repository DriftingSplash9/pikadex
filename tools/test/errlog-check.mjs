// v32.1: checks the append-only error log (appendLog in src/worker.js) against a fake D1: rows from two "tabs" both survive,
// newest first, capped at ERRLOG_MAX; bad bodies are refused. Run: node tools/test/errlog-check.mjs   (exits 1 on any failure)
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../../src/worker.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const grab = re => { const m = src.match(re); if (!m) throw new Error('not found: ' + re); return m[0]; };
const code = grab(/const ERRLOG_MAX = [^\n]+/) + '\n' + grab(/async function appendLog\([\s\S]*?\n}\n/);
const json = (o, status = 200) => ({ status, body: o });
const appendLog = new Function('json', code + '\nreturn appendLog;')(json);
// v33: the log belongs to the signed-in user: SELECT binds (user), INSERT binds (user, data, updated)
const logs = {}, T = { id: 'owner' }, S = { id: 'robin' };
let stored = null;
const env = { DB: { prepare: sql => ({
  bind: (...a) => ({
    first: async () => (/SELECT/.test(sql) && logs[a[0]] ? { data: logs[a[0]] } : null),
    run: async () => { logs[a[0]] = a[1]; if (a[0] === 'owner') stored = a[1]; } }) }) } };
const req = body => ({ text: async () => typeof body === 'string' ? body : JSON.stringify(body) });
const _append = appendLog;
const appendLogT = (r, e) => _append(r, e, T);
let bad = 0; const ok = (c, msg) => { if (!c) { bad++; console.log('FAIL', msg); } else console.log('ok  ', msg); };

let r = await appendLogT(req({ rows: [{ step: 'a1' }] }), env);         // tab A
r = await appendLogT(req({ rows: [{ step: 'b2' }, { step: 'b1' }] }), env); // tab B, newest first
let rows = JSON.parse(stored).rows;
ok(r.status === 200 && rows.map(x => x.step).join() === 'b2,b1,a1', 'two tabs: all three rows kept, newest first');
for (let i = 0; i < 30; i++) await appendLogT(req({ rows: [{ step: 'x' + i }] }), env);
rows = JSON.parse(stored).rows;
ok(rows.length === 33 && rows[0].step === 'x29', 'rows add up (33) with the newest on top');
for (let i = 0; i < 40; i++) await appendLogT(req({ rows: [{ step: 'y' + i }] }), env);
rows = JSON.parse(stored).rows;
ok(rows.length === 60 && rows[0].step === 'y39', 'capped at ERRLOG_MAX (60)');
const before = stored;
ok((await appendLogT(req('not json'), env)).status === 400, 'bad JSON refused');
ok((await appendLogT(req({ rows: [] }), env)).status === 400, 'empty rows refused');
ok((await appendLogT(req({ rows: [{ big: 'z'.repeat(3000) }] }), env)).status === 400, 'oversized row dropped (nothing left, refused)');
ok((await appendLogT(req('x'.repeat(50000)), env)).status === 413, 'oversized body refused');
ok(stored === before, 'refused requests change nothing');
logs.owner = '{"rows":"broken"}';
r = await appendLogT(req({ rows: [{ step: 'z' }] }), env);
ok(r.status === 200 && JSON.parse(stored).rows.length === 1, 'a damaged stored log is replaced, not a crash');

const tBefore = logs.owner;
r = await _append(req({ rows: [{ step: 's1' }] }), env, S);
ok(r.status === 200 && JSON.parse(logs.robin).rows.map(x => x.step).join() === 's1' && logs.owner === tBefore, 'each person has their own log');
if (bad) { console.log(bad + ' failed'); process.exit(1); } else console.log('all passed');
