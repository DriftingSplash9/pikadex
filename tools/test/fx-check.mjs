// The pack fireworks (public/fx.js) can't be cut off by the clock (v88). Runs the real file with a stand-in page and canvas.
// The browser may hand the first frame a time from before the burst began; a ring's size then went below zero, drawing threw,
// and no fireworks played again until a reload. Usage: node tools/test/fx-check.mjs [fx.js to test]
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), file = process.argv[2] || path.join(ROOT, 'public/fx.js');
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
function load() {
  let now = 1000, frames = [], timers = [], drawn = 0;
  const grad = { addColorStop() {} };
  const ctx = new Proxy({}, { get: (o, k) => k in o ? o[k] : (...a) => {
    if (k === 'arc') { if (a[2] < 0) throw new RangeError('IndexSizeError: radius ' + a[2]); drawn++; }
    if (k === 'drawImage' || k === 'fillRect') drawn++;
    return /Gradient/.test(k) ? grad : undefined; }, set: (o, k, v) => { o[k] = v; return true; } });
  const el = () => ({ style: {}, classList: { add() {}, remove() {} }, setAttribute() {}, appendChild() {}, getContext: () => ctx, isConnected: true });
  const w = { innerWidth: 414, innerHeight: 896, devicePixelRatio: 2, Math, Map, Set, console, performance: { now: () => now }, matchMedia: () => ({ matches: false }), addEventListener() {},
    requestAnimationFrame: f => { frames.push(f); return frames.length; }, setTimeout: (f, ms) => { timers.push({ f, at: now + (ms || 0) }); return 1; }, clearTimeout() {},
    document: { createElement: el, body: el(), head: el(), addEventListener() {}, elementFromPoint: () => null } };
  w.window = w; vm.createContext(w); vm.runInContext(fs.readFileSync(file, 'utf8'), w);
  return { fx: w.PPBFX, drawn: () => drawn,
    step(ms, early = 0) { now += ms; for (const t of timers.filter(t => t.at <= now)) { timers.splice(timers.indexOf(t), 1); t.f(); } const f = frames; frames = []; for (const g of f) g(now - early); return f.length; } };
}
for (const [name, n, big] of [['pack', 46, true], ['small', 22, false], ['rare', 60, true], ['ultra', 110, true]]) {
  const p = load(); let err = null;
  try { p.fx.sparks(200, 400, n, big); p.step(5, 120); for (let i = 0; i < 20; i++) p.step(16, i % 5 ? 0 : 90); } catch (e) { err = e.message; }
  ok(!err, `${name} burst: a frame time from before the burst does no harm${err ? ' (' + err + ')' : ''}`);
  for (let i = 0; i < 300; i++) try { p.step(16); } catch {}
  const before = p.drawn(); try { p.fx.sparks(200, 400, n, big); for (let i = 0; i < 5; i++) p.step(16); } catch {}
  ok(p.drawn() > before + 5, `${name} burst: the next one still plays`);
}
{ const p = load(); let quiet = true; if (p.fx.warm) { p.fx.warm(); for (let i = 0; i < 80; i++) p.step(33); } else quiet = false;
  ok(quiet && p.step(16) === 0, 'getting ready ahead of time finishes and leaves nothing running'); }
console.log(bad ? `fx-check: ${bad} FAILED` : 'fx-check: all passed'); process.exit(bad ? 1 : 0);
