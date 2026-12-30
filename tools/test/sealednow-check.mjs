// v179: the sealed list is sent with the price job's newest price (src/worker.js sealedNow), and "30 days" is a real day in the charts' data.
//   node --experimental-sqlite --no-warnings tools/test/sealednow-check.mjs     BREAK=1 (takes the oldest price) must fail
import { DatabaseSync } from 'node:sqlite'; import fs from 'node:fs';
let bad = 0; const ok = (c, m, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', m, c ? '' : x); };
const src = fs.readFileSync(new URL('../../src/worker.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n'), grab = re => { const m = src.match(re); if (!m) throw new Error('not found: ' + re); return m[0]; };
const db = new DatabaseSync(':memory:'), seen = [];
const env = { DB: { prepare(sql) { const s = { a: [], bind(...a) { s.a = a; return s; }, all: async () => ({ results: db.prepare(sql).all(...s.a) }), run: async () => (db.prepare(sql).run(...s.a), {}) }; s.sql = sql; return s; },
  batch: async L => Promise.all(L.map(s => { seen.push(s.sql); return /^\s*SELECT/.test(s.sql) ? s.all() : s.run(); })) } };
let code = 'let pxReady = false;\n' + grab(/async function pxTable\([\s\S]*?\n(?=[^ }])/) + '\n' + grab(/async function sealedNow\([\s\S]*?\n\}/); if (process.env.BREAK) code = code.replace('day DESC', 'day ASC');
const { sealedNow, pxTable } = new Function(code + '\nreturn {sealedNow, pxTable};')(); await pxTable(env);
const put = (k, day, usd) => db.prepare('INSERT INTO prices (k, day, usd, src) VALUES (?,?,?,?)').run(k, day, usd, 'x');
put('s|a', '2026-12-10', 60); put('s|a', '2026-12-28', 71.5); put('s|b', '2026-12-01', 40); put('s|c', '2026-12-28', 0); put('s|other', '2026-12-28', 999);
const D = (id, x) => ({ id, data: { parts: [{}], qty: 1, ...x } }), docs = [D('a', { usd: 55, priced: '2026-12-02', err: 'old' }), D('b', { usd: 45, priced: '2026-12-05' }), D('c', { usd: 9, priced: '2026-12-01' }), D('new', { usd: null }), { id: '_meta', data: { x: 1 } }];
await sealedNow(env, docs); const [a, b, c, n, m] = docs.map(d => d.data);
ok(a.usd === 71.5 && a.priced === '2026-12-28' && a.err === null, 'an old stored price gives way to the job’s newest', JSON.stringify(a));
ok(b.usd === 45 && b.priced === '2026-12-05', 'a price read by hand since then stays'); ok(c.usd === 9, 'a reading of 0 is not a price'); ok(n.usd === null && m.usd === undefined, 'a product with no reading, and the settings row, are left alone');
const plan = db.prepare('EXPLAIN QUERY PLAN ' + seen.find(s => /^SELECT day/.test(s))).all('s|a', '').map(r => r.detail).join(' '); ok(/SEARCH prices/.test(plan) && !/SCAN/.test(plan), 'it reads through the index, a row per product', plan);
await sealedNow({ DB: { prepare() { throw new Error('down'); } } }, docs); ok(a.usd === 71.5, 'a failed read leaves the list as it is');
ok(/if \(coll === 'sealed'\) await sealedNow\(env, docs\);\n    return json/.test(src), 'the list goes through it'); ok(/PX_ALSO = \[30, 90\]/.test(src) && /PX_ALSO\.includes\(i\)/.test(src), 'day 30 and day 90 are always in the answer');
console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
