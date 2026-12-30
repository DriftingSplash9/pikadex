// v175: builds public/cktypes.json, the row colours of the printed checklist (pages/checklist.js): one letter a card, in number order, as in
// cardtypes.json: G Grass, R Fire, W Water, L Lightning, P Psychic, F Fighting, D Darkness, M Metal, N Dragon, Y Fairy, C Colorless; also T Trainer,
// E an Energy of no one type, "." not known. "GGR|1001:PP" = where the numbers skip, a new run starts with its number. A basic Energy has its own type's letter.
// Sources: public/cardtypes.json (tools/build-types.mjs), public/bd/CODE.json (Battle's card details), then TCGCSV as build-types.mjs reads it.
//   node tools/build-cktypes.mjs   after sets are added and build-types.mjs has run, then   node tools/pages/build.mjs
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const S = JSON.parse(read('public/sets.json')).sets, CAT = JSON.parse(read('public/catalog.json')).sets, W = read('src/worker.js');
const PXG = JSON.parse(/const PX_GROUP = (\{.*?\});/.exec(W)[1]), PXJ = Object.fromEntries([.../const PX_GROUP_JP = \{(.*?)\}/.exec(W)[1].matchAll(/(\w+): (\d+)/g)].map(m => [m[1], +m[2]]));
const CACHE = path.join(ROOT, 'tools/.dex-cache/tcgcsv'); fs.mkdirSync(CACHE, { recursive: true });
async function get(u) {
  const f = path.join(CACHE, crypto.createHash('sha1').update(u).digest('hex') + '.json'); if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  for (let i = 0; ; i++) try { const r = await fetch(u, { headers: { 'User-Agent': 'binder-build/1.0' } }); if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + u);
    const j = await r.json(); fs.writeFileSync(f, JSON.stringify(j)); await new Promise(r => setTimeout(r, 250)); return j; } catch (e) { if (i > 3) throw e; await new Promise(r => setTimeout(r, 1500 * (i + 1))); }
}
const T = JSON.parse(read('public/cardtypes.json')).sets, LET = { Grass: 'G', Fire: 'R', Water: 'W', Lightning: 'L', Psychic: 'P', Fighting: 'F', Darkness: 'D', Metal: 'M', Dragon: 'N', Fairy: 'Y', Colorless: 'C' };
const ty = (t, name) => { const e = /^(?:basic )?(\w+) energy\b/i.exec(name || ''), el = e && LET[e[1][0].toUpperCase() + e[1].slice(1).toLowerCase()]; if (el) return el;   // Fire Energy is a red card
  if (/energy/i.test(t)) return 'E'; if (/trainer|supporter|item|tool|stadium/i.test(t)) return 'T'; const m = /[A-Z][a-z]+/.exec(t || ''); return (m && LET[m[0]]) || ''; };
const nm = t => String(t || '').normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');
const own = (code, n, d, name) => { const l = ((T[code] || {}).t || {})[n]; return l ? (l[0] === 'E' ? ty('Energy', name) : l[0]) : !d ? '' : d.cat === 'Pokemon' ? LET[(d.types || [])[0]] || '' : ty(d.cat === 'Energy' ? 'Energy' : 'Trainer', name); };
// a card in a TCGCSV products list: the same number, and the same name when more than one has it
async function shop(base, g) {
  const by = new Map(); for (const p of (await get(`${base}/${g}/products`)).results || []) { const e = Object.fromEntries((p.extendedData || []).map(x => [x.name, x.value])); if (!e.Number) continue;
    const it = { name: nm(p.name), v: ty(e.CardType || e['Card Type'] || (/ energy\b/i.test(p.name) ? 'Energy' : ''), p.name) }, no = e.Number.split('/')[0].replace(/^0+(?=\d)/, '').toLowerCase(); (by.get(no) || by.set(no, []).get(no)).push(it); }
  return (no, name) => { const l = by.get(String(no).replace(/^0+(?=\d)/, '').toLowerCase()) || [], b = nm(String(name).replace(/\s*\(.*$/, '')), hit = l.filter(x => x.name.startsWith(b)); return ((hit.find(x => x.v) || (l.length === 1 ? l[0] : null)) || {}).v || ''; };
}
const EN = 'https://tcgcsv.com/tcgplayer/3', JP = 'https://tcgcsv.com/tcgplayer/85', out = {}, report = [];
const put = (code, rows) => { const vals = rows.map(r => r[1]), n = vals.filter(Boolean).length; let was = 0; if (n) out[code] = rows.map(([k, v]) => { const t = (k === was + 1 ? '' : (was ? '|' : '') + k + ':') + (v || '.'); was = k; return t; }).join(''); if (n < vals.length) report.push(`${code}: ${n} of ${vals.length}`); };
for (const [code, s] of Object.entries(S)) {
  const f = path.join(ROOT, 'public/bd', code + '.json'), bd = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).cards : {}, cards = s.cards.slice().sort((a, b) => a.num - b.num);
  let ask = null; if (cards.some(c => !own(code, c.num, bd[c.num], c.name))) { const g = PXJ[code] || PXG[code]; if (g) ask = await shop(PXJ[code] ? JP : EN, g).catch(e => { report.push(code + ': ' + e.message); return null; }); }
  put(code, cards.map(c => [c.num, own(code, c.num, bd[c.num], c.name) || (ask ? ask(c.num, c.name) : '')]));
}
// the older sets a person opens from Search (codes t.<id>), numbered as fsSet() in pages/find.js numbers them
for (const e of CAT) if (!e.k && e.c && e.c.length) {
  const ask = !e.g ? () => '' : await shop(EN, e.g).catch(x => { report.push(e.id + ': ' + x.message); return null; }); if (!ask) continue;
  const seen = new Set(); let next = 1000;
  put('t.' + e.id, e.c.map(x => { const [no, name] = x.split('|'); let n = parseInt(no, 10); if (!n || seen.has(n)) n = ++next; seen.add(n); return [n, ask(no, name) || ty('', name)]; }).sort((a, b) => a[0] - b[0]));
}
fs.writeFileSync(path.join(ROOT, 'public/cktypes.json'), JSON.stringify({ _source: 'cardtypes.json, public/bd (TCGdex) and tcgcsv.com (TCGplayer), built ' + new Date().toISOString().slice(0, 10), sets: out }));
console.log(report.join('\n')); const all = Object.values(out).join('').replace(/\|?\d+:/g, ''); console.log(`${Object.keys(out).length} sets, ${all.replace(/\./g, '').length} of ${all.length} cards known`);
