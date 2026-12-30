// v171: Search finds cards by name, by a near spelling, and by set code and number (pages/find.js), on the real card lists. No browser, no network.
//   node tools/test/find-check.mjs          BREAK=1 must fail
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
let bad = 0; const ok = (c, msg, x = '') => { if (!c) { bad++; console.log('FAIL', msg, x); } else console.log('ok  ', msg); };
const core = read('pages/core.js'), find = read('pages/find.js');
const line = a => { const i = core.indexOf('\n' + a); if (i < 0) throw new Error('core.js lost ' + a); return core.slice(i + 1, core.indexOf('\n', i + 1)); };
const SETS = JSON.parse(read('public/sets.json')).sets, CAT = JSON.parse(read('public/catalog.json')); CAT.byK = {}; for (const e of CAT.sets) { e.code = e.k || 't.' + e.id; if (e.k) CAT.byK[e.k] = e; }
const c = { SETS, ORDER: Object.keys(SETS), CAT, eraOf: () => '', relOf: () => '', esc: s => String(s), fsS: { kind: 'card', q: '', num: '', set: '', era: '', order: 'old', n: 0 }, history: {}, location: {}, document: { addEventListener() {} } };
vm.createContext(c);
vm.runInContext(line('const norm = ') + '\n' + line('function numLabel(') + '\n' + (process.env.BREAK ? find.replace("FS_NO = /^", "FS_NO = /^x").replace('best = max', 'best = -1') : find), c);
vm.runInContext('fsBuild()', c);
const go = (q, o = {}) => { Object.assign(c.fsS, { q, num: '', set: '', era: '' }, o); return vm.runInContext(`(() => { const t = Date.now(), h = fsMatch() || [], ms = Date.now() - t, d = fsDirect(fsS.q).hits; h.sort((a, b) => a.r - b.r); return { n: h.length, names: [...new Set(h.map(x => x.x.name))], top: h[0] && h[0].x.e.code + ' ' + h[0].x.num, direct: d.map(x => x.e.code + ' ' + x.num), say: fsSay, ms }; })()`, c); };
let r = go('charizard'); const all = r.n; ok(r.n > 60 && r.names.every(n => /charizard/i.test(n)) && !r.say, `Charizard: ${r.n} cards, all of them Charizards`);
for (const q of ['SVI 25', 'svi25', 'svi-25', 'SVI 025/198', 'SVI EN 025/198', '#SVI 025 / 198', ' svi  025 ']) { r = go(q); ok(r.direct.join() === 'SVI 25' && r.top === 'SVI 25', `“${q}” is that one card`, JSON.stringify(r)); }
for (const [q, w] of [['BS 4', 't.base1 4'], ['SWSH223', 'SWSHP 223'], ['SWSHP 223', 'SWSHP 223'], ['MEP 105', 'MEP 105'], ['MEW 25', 'MEW 25'], ['BRS TG12', 'BRSTG 12'], ['LOR TG12/TG30', 'LORTG 12'], ['PR-NP 5', 't.np 5'], ['G1 1', 't.gym1 1']]) { r = go(q); ok(r.direct.join() === w, `“${q}” opens ${w}`, r.direct.join()); }
r = go('TR 4'); ok(r.direct.length === 2, 'TR is on two sets: both are listed, neither is opened by itself', r.direct.join());
r = go('SVI 25/100'); ok(!r.direct.length, 'a total that isn’t the set’s opens nothing'); r = go('SVI 999'); ok(!r.n && /no card 999/.test(r.say), 'a number the set doesn’t have: said plainly', r.say);
for (const [q, w] of [['charzard', 'Charizard'], ['charazard', 'Charizard'], ['charizrd', 'Charizard'], ['pikachoo', 'Pikachu'], ['squirtel', 'Squirtle'], ['bulbsaur', 'Bulbasaur'], ['rayquasa', 'Rayquaza'], ['snorelax', 'Snorlax'], ['mewtoo', 'Mewtwo'], ['charzar', 'Charizard'], ['garados', 'Gyarados']]) { r = go(q); ok(r.n > 5 && r.say.includes(w) && r.names.some(n => n.includes(w)), `“${q}” finds ${w}`, JSON.stringify([r.n, r.say, r.names.slice(0, 4)])); }
r = go('charzard'); ok(r.n === all, 'charzard finds the same cards as charizard', r.n + ' and ' + all);
r = go('charzard ex'); ok(r.n && r.names.every(n => /charizard/i.test(n)) && /ex/i.test(r.names[0]), 'a wrong word beside a right one', r.names.join()); r = go('charizard ex'); ok(/ex/i.test(r.names[0]), 'and the ex cards come before a Charizard from the set with the code EX', r.names.join()); r = go('charzard', { num: '4' }); ok(r.n && r.n < 20, 'the Number box still counts', r.n);
r = go('charizard', { num: '999' }); ok(!r.n && !r.say, 'a right name with a wrong number is not guessed at'); r = go('zzzzqqq'); ok(!r.n && !r.say, 'nonsense finds nothing');
const L = ['char', 'pikachu', 'SVI 25', 'charzard', 'charzard evolving skyes', 'a'].map(q => [q, go(q).ms, go(q).ms]); console.log('     ms, first and second time:', L.map(x => x.join(' ')).join(' | ')); ok(L.every(x => x[2] < 400), 'quick');
console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
