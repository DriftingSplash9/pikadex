// v146: Run it after changing TOUR or public/bd:
// node tools/build-cupdecks.mjs          writes the file
// node tools/build-cupdecks.mjs --check  only says whether it is current (tools/test/cup-check.mjs does this too)
import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..'), OUT = path.join(ROOT, 'public/cupdecks.json');
await import('../src/battle-env.js'); await import('../public/battle.js');
const ON = globalThis.window.PPBBattle.online, sets = {}, cards = {};
for (const k of [...new Set(ON.TOUR.flatMap(ON.tourKeys))].sort()) { const [code, n] = k.split('|'), c = (sets[code] ||= JSON.parse(fs.readFileSync(path.join(ROOT, `public/bd/${code}.json`), 'utf8')).cards)[n]; if (!c) throw new Error('no card details for ' + k); cards[k] = c; }
const text = JSON.stringify({ cards });
if (process.argv.includes('--check')) { const ok = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === text; console.log(ok ? 'cupdecks.json is current' : 'cupdecks.json is out of date: run node tools/build-cupdecks.mjs'); process.exit(ok ? 0 : 1); }
fs.writeFileSync(OUT, text); console.log(Object.keys(cards).length + ' cards, ' + text.length + ' bytes');
