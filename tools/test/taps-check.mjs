// v99: repeated taps and failed readings, run without a browser: node tools/test/taps-check.mjs [folder of another copy to test]
//   End turn tapped twice ends one turn; Snap keeps its first reading when a second look fails, and never puts an old photo's cards
//   under a new one; Sealed + and − count every tap and the list isn't redrawn while someone types or presses.
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', m); };
const wait = (ms = 20) => new Promise(r => setTimeout(r, ms)), cp = o => JSON.parse(JSON.stringify(o));

/* ---------- Battle: End turn ---------- */
await import(pathToFileURL(path.join(ROOT, 'src/battle-env.js'))); await import(pathToFileURL(path.join(ROOT, 'public/battle.js')));
{ const B = globalThis.window.PPBBattle, ON = B.online, T = B._test;
  const stats = { 'T|1': { cat: 'Pokemon', name: 'Plain', hp: 300, types: ['Fire'], stage: 'Basic', from: '', suffix: '', trainer: '', energy: '', text: '', attacks: [{ name: 'Hit', cost: [], damage: '10', effect: '' }], abilities: [], weak: [], resist: [], retreat: 1 } };
  T.bt.stats = stats; const cards = Array(40).fill('T|1'), energy = Array(20).fill('Fire');
  const start = () => { const g = ON.begin({ seed: 5, mode: 'full', decks: [{ type: 'Fire', cards, energy }, { type: 'Fire', cards, energy }], stats, names: ['A', 'B'] }, 0);
    for (const w of ['me', 'ai']) if (!g[w].active) { const i = g[w].hand.findIndex(c => c.s && c.kind === 'mon'); g[w].active = g[w].hand.splice(i, 1)[0]; }
    g.phase = 'play'; g.turn = 5; g.who = 'me'; g.online = true; T.bt.g = g; g.me.active.cond = { psn: 1 }; return g; };   // online: the test, not the computer, plays the Rival
  let g = start(); await Promise.all([T.endTurn(), T.endTurn(), T.endTurn()]);
  ok(g.turn === 6 && g.who === 'ai' && g.me.active.dmg === 10, `End turn three times in one pause: one turn ends, Poison once (turn ${g.turn}, ${g.who}, ${g.me.active.dmg} damage)`);
  await T.endTurn(); ok(g.turn === 7 && g.who === 'me', 'the next turn can be ended'); await T.endTurn(); ok(g.turn === 8 && g.who === 'ai', 'and the one after'); }

/* ---------- Snap ---------- */
{ const src = read('pages/snap.js'), i = src.indexOf('async function runSnap(){'), j = src.indexOf('\n}\n', i) + 3, k = src.indexOf('async function snapSelectFile'), l = src.indexOf('\n}\n', k) + 3, v = src.match(/^let snapRun = .*$/m);
  ok(i > 0 && k > 0, 'found the Snap code');
  const make = o => { const c = { console, setTimeout, Promise, sampler: true, setInfoFile: null, relInfo() {}, renderSnap() {}, URL: { revokeObjectURL() {}, createObjectURL: () => 'u' }, snapRotateCanvas: s => s, snapReadLoose: async () => null, snapReadPics: async () => null,
      snapPhotoTurn: () => 0, snapCardTurn: async () => 0, snapLooksSideways: () => false, snapPassScore: a => a.length, snapPickBestPass: p => p.sort((a, b) => b.items.length - a.items.length)[0], snapEncode: async () => ({ blob: 1 }), snapPicBack: async () => {}, snapRescanWeak: async () => {},
      prepImage: async f => ({ cv: f, previewUrl: 'p' }), snapReadOrientation: async (s, rot) => ({ items: [{ name: s }], rot, rotCv: s }), ...o };
    vm.createContext(c); vm.runInContext(`${v ? v[0] : ''} let snap = {status:'ready', mode:'price', items:[], msg:'', src:'A', rot:0, previewUrl:''}; ${src.slice(i, j)}; ${src.slice(k, l)}; this.run = runSnap; this.pick = snapSelectFile; this.now = () => snap;`, c); return c; };
  const boom = async () => { throw new Error('the reader broke'); };
  let c = make(); await c.run(); ok(c.now().status === 'done' && c.now().items.length === 1, 'Snap: a photo is read');
  c = make({ snapReadLoose: async () => ({ items: [{ name: 'L' }], loose: true, rot: 0, rotCv: 'A' }), snapReadOrientation: boom }); await c.run();
  ok(c.now().status === 'done' && c.now().items[0]?.name === 'L', 'Snap: the look at the whole photo fails: the cards already found stay');
  let n = 0; c = make({ snapPhotoTurn: () => n === 1 ? 90 : 0, snapReadOrientation: async (s, rot) => { if (n++) throw new Error('down'); return { items: [{ name: 'first' }], rot, rotCv: s }; } }); await c.run();
  ok(c.now().status === 'done' && c.now().items[0]?.name === 'first', 'Snap: reading the turned photo fails: the first reading stays');
  c = make({ snapRescanWeak: boom }); await c.run(); ok(c.now().status === 'done' && c.now().items.length === 1, 'Snap: the closer look fails: the cards stay');
  c = make({ snapReadOrientation: boom }); await c.run(); ok(c.now().status === 'error', 'Snap: the only reading fails: it says so');
  c = make({ snapReadOrientation: async (s, rot) => { await wait(s === 'A' ? 60 : 10); return { items: [{ name: s }], rot, rotCv: s }; } });
  const old = c.run(); await wait(5); await c.pick('B'); await old; ok(c.now().src === 'B' && c.now().status === 'ready' && !c.now().items.length, 'Snap: a new photo picked while reading: the old cards don’t land on it');
  const a = c.run(); await wait(70); await a; ok(c.now().items[0]?.name === 'B', 'Snap: and the new photo reads as itself');
  c = make({ prepImage: async f => { await wait(f === 'slow' ? 40 : 5); return { cv: f, previewUrl: 'p' }; } }); const s1 = c.pick('slow'); await c.pick('fast'); await s1; ok(c.now().src === 'fast', 'Snap: two photos picked quickly: the last one counts'); }

/* ---------- Sealed ---------- */
{ const src = read('pages/core.js'), a = src.indexOf('const SHELF = {'), b = src.indexOf('function renderSealed(){'), k = src.indexOf("  if (t.dataset.slq){"), tap = src.slice(k, src.indexOf('return; }', k) + 9);
  ok(a > 0 && k > 0, 'found the Sealed code');
  const W = { b1: { qty: 2 } }, on = {}, o = { draws: 0, saves: 0, down: false, msg: '' }, count = { textContent: '' };
  const c = { console, setTimeout, clearTimeout, Promise, Map, esc: s => String(s), CSS: { escape: s => s }, view: { name: 'sealed' }, sealed: [{ id: 'b1', qty: 2 }], renderSealed: () => { o.draws++; }, status: m => { o.msg = m; },
    addEventListener(e, f) { (on['w' + e] = on['w' + e] || []).push(f); }, document: { activeElement: null, addEventListener(e, f) { (on[e] = on[e] || []).push(f); }, querySelector: q => /sln/.test(q) ? count : null },
    db: { doc: p => ({ update: async u => { o.saves++; await wait(30); if (o.down) throw new Error('down'); Object.assign(W[p.slice(7)], u); } }) } };
  vm.createContext(c); vm.runInContext(src.slice(a, b) + `;this.tap = d => { const t = {dataset: {slq: 'b1', d}}; (() => { ${tap} })(); }; this.free = () => typeof slDraw === 'function' ? slDraw() : renderSealed();`, c);
  const X = c.sealed[0], fire = (e, x = {}) => (on[e] || []).forEach(f => f(x)), box = { closest: s => /sealed/.test(s) ? box : null, blur() { c.document.activeElement = null; fire('focusout'); } };
  c.tap('1'); c.tap('1'); c.tap('1'); ok(X.qty === 5, 'Sealed: three quick taps show +3 at once (' + X.qty + ')'); await wait(600); ok(W.b1.qty === 5 && o.saves === 1, 'Sealed: and +3 is saved, once (' + W.b1.qty + ')');
  for (let i = 0; i < 9; i++) c.tap('-1'); await wait(600); ok(W.b1.qty === 0 && X.qty === 0, 'Sealed: never below none');
  o.down = true; c.tap('1'); await wait(600); ok(X.qty === 0 && /Couldn/.test(o.msg), 'Sealed: a save that fails puts the number back and says so'); o.down = false;
  c.tap('1'); fire('wpagehide'); await wait(60); ok(W.b1.qty === 1, 'Sealed: leaving the page right after a tap still saves it');
  c.document.activeElement = box; o.draws = 0; c.free(); ok(o.draws === 0, 'Sealed: a refresh while typing doesn’t redraw the list'); box.blur(); await wait(); ok(o.draws === 1, 'Sealed: it redraws once the box is left');
  o.draws = 0; fire('mousedown', { target: box }); c.free(); ok(o.draws === 0, 'Sealed: nothing is redrawn under a finger'); fire('click'); await wait(); ok(o.draws === 1, 'Sealed: it redraws after the tap'); }
console.log(bad ? bad + ' failed' : 'taps-check: all passed'); process.exit(bad ? 1 : 0);
