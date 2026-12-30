// v30: checks the buy-list price watch maths (pxWatch in src/worker.js) on made-up price series.
// Run: node tools/test/watch-check.mjs   (exits 1 on any failure)
import { readFileSync } from 'node:fs';
// Windows checkouts (core.autocrlf=true) give CRLF line endings; the patterns below expect \n.
const src = readFileSync(new URL('../../src/worker.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const grab = re => { const m = src.match(re); if (!m) throw new Error('not found: ' + re); return m[0]; };
const code = grab(/const PX_DROP = [^\n]+/) + '\n' + grab(/function pxWatch\([\s\S]*?\n}\n/);
const pxWatch = new Function(code + '\nreturn pxWatch;')();
let bad = 0; const ok = (c, msg) => { if (!c) { bad++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const days = n => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 9, 1) + i * 864e5).toISOString().slice(0, 10));
const D = days(60);

// 1. flat at $100 then $90 on the last day: down 10% since added and over 7 days → drop, and a 90-day low
let s = D.map((d, i) => [d, i === 59 ? 90 : 100]);
let w = pxWatch([{ id: 'a', k: 'k', added: D[10], addUsd: null, target: null }], new Map([['k', s]])).a;
ok(w.now === 90 && w.base === 100 && w.pAdd === -0.1 && w.p7 === -0.1, 'drop of 10%: now 90, base 100');
ok(w.flags.includes('drop') && w.flags.includes('low'), 'drop + low flags');

// 2. (v180) targets are not the Worker's: tools/test/targets-check.mjs

// 3. rising prices: no flags at all
s = D.map((d, i) => [d, 50 + i]);
w = pxWatch([{ id: 'a', k: 'k', added: D[30] }], new Map([['k', s]])).a;
ok(w.flags.length === 0 && w.pAdd > 0, 'rising series has no flags');

// 4. a small dip (2%) is not a drop
s = D.map((d, i) => [d, i === 59 ? 98 : 100]);
w = pxWatch([{ id: 'a', k: 'k', added: D[0] }], new Map([['k', s]])).a;
ok(!w.flags.includes('drop'), '2% dip is not a drop');

// 5. a new sealed entry with no history: base falls back to the price when added, nothing flagged
w = pxWatch([{ id: 'a', k: 't|1', added: '2026-12-11', addUsd: 120 }], new Map()).a;
ok(w.now === null && w.base === 120 && w.flags.length === 0, 'no readings yet: base = addUsd, no flags');

// 6. added before the first reading: base = first reading on or after the day added (when no addUsd)
s = [['2026-12-12', 80], ['2026-12-13', 70]];
w = pxWatch([{ id: 'a', k: 'k', added: '2026-12-11' }], new Map([['k', s]])).a;
ok(w.base === 80 && w.pAdd === -0.125 && w.flags.includes('drop'), 'base from first reading after adding');

if (bad) { console.log(bad + ' failed'); process.exit(1); } else console.log('all passed');
