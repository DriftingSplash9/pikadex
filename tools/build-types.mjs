// v57: builds public/cardtypes.json, each card's type (Grass, Fire ... Trainer, Energy) for the "My whole collection" filters,
// plus a rarity for cards public/setinfo.json has none for (Japanese and McDonald's sets aren't on the Pokémon TCG API).
// Source: TCGCSV (tcgcsv.com, the TCGplayer mirror the Worker already reads prices from), one products file per set, the
// same set-to-group table the Worker uses (PX_GROUP, PX_GROUP_JP in src/worker.js) and the same card matching as pxSet.
// Run again when sets are added:  node tools/build-types.mjs   then  node tools/pages/build.mjs  (the file's hash is baked into core)
// Answers are cached in tools/.dex-cache/tcgcsv/ (ignored by git), so a second run asks nothing.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import {fileURLToPath} from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const S = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'sets.json'), 'utf8')).sets;
const INFO = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'setinfo.json'), 'utf8')).sets;
const W = fs.readFileSync(path.join(ROOT, 'src', 'worker.js'), 'utf8');
const PXG = JSON.parse(/const PX_GROUP = (\{.*?\});/.exec(W)[1]);
const PXJ = Object.fromEntries([...(/const PX_GROUP_JP = \{(.*?)\}/.exec(W)[1]).matchAll(/(\w+): (\d+)/g)].map(m => [m[1], +m[2]]));
const CACHE = path.join(ROOT, 'tools', '.dex-cache', 'tcgcsv'); fs.mkdirSync(CACHE, {recursive: true});
async function get(u){
  const f = path.join(CACHE, crypto.createHash('sha1').update(u).digest('hex') + '.json');
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  let err; for (let i = 0; i < 6; i++){
    try { const r = await fetch(u, {headers: {'User-Agent': 'binder-build/1.0'}}); if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json(); fs.writeFileSync(f, JSON.stringify(j)); await new Promise(r => setTimeout(r, 250)); return j; }
    catch (e){ err = e; await new Promise(r => setTimeout(r, 1500 * (i + 1))); } }
  throw new Error(u + ': ' + err.message);
}
const POKE = ['Grass','Fire','Water','Lightning','Psychic','Fighting','Darkness','Metal','Dragon','Fairy','Colorless'];
function typeOf(v){
  v = String(v || '').trim(); if (!v) return null;
  if (/energy/i.test(v)) return 'Energy';
  if (/trainer|supporter|item|tool|stadium/i.test(v)) return 'Trainer';
  const t = v.split(/[;,/]\s*|\s+and\s+/).map(x => x.trim()).filter(x => POKE.includes(x));
  return t.length ? t.join('/') : null;
}
// one letter per type keeps the file small (the page reads the legend from the file's _t)
const LETTER = {Grass:'G',Fire:'R',Water:'W',Lightning:'L',Psychic:'P',Fighting:'F',Darkness:'D',Metal:'M',Dragon:'N',Fairy:'Y',Colorless:'C',Trainer:'T',Energy:'E'};
const short = v => v.split('/').map(x => LETTER[x]).join('');
const nm = t => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
let groups = null; const out = {}, report = [];
for (const [code, s] of Object.entries(S)){
  let base = 'https://tcgcsv.com/tcgplayer/3', g = PXG[code];
  if (PXJ[code]){ base = 'https://tcgcsv.com/tcgplayer/85'; g = PXJ[code]; }
  if (!g){ groups = groups || (await get(base + '/groups')).results || []; const hit = groups.filter(x => x.abbreviation === code); if (hit.length === 1) g = hit[0].groupId; }
  if (!g){ report.push(`${code} ${s.name}: no TCGCSV group`); continue; }
  let P; try { P = await get(`${base}/${g}/products`); } catch (e){ report.push(`${code}: ${e.message}`); continue; }
  const byNum = new Map(), byPrinted = new Map();
  for (const p of P.results || []){ const e = Object.fromEntries((p.extendedData || []).map(x => [x.name, x.value])); const no = e.Number; if (!no) continue;
    const it = {name: p.name, type: typeOf(e.CardType || e['Card Type']), rar: e.Rarity || null};
    byPrinted.set(no, it); const m = /^[A-Za-z]*0*(\d+)/.exec(no); if (m) (byNum.get(+m[1]) || byNum.set(+m[1], []).get(+m[1])).push(it); }
  const t = {}, r = {}, haveRar = (INFO[code] && INFO[code].rar) || {};
  let nt = 0;
  for (const c of s.cards){
    const pr = /\((\d+\/\d+)\)\s*$/.exec(c.name || ''); let p = pr && byPrinted.get(pr[1]);
    if (!p){ const l = byNum.get(c.num) || []; const b = nm(String(c.name || '').replace(/\s*\(.*$/, '')); p = l.find(q => nm(q.name).startsWith(b)) || (l.length === 1 ? l[0] : null); }
    if (!p) continue;
    if (p.type){ t[c.num] = short(p.type); nt++; }
    if (p.rar && !haveRar[c.num]) r[c.num] = p.rar;
  }
  out[code] = Object.keys(r).length ? {t, r} : {t};
  report.push(`${code}: ${nt} of ${s.cards.length} typed${Object.keys(r).length ? `, ${Object.keys(r).length} rarities added` : ''}`);
}
fs.writeFileSync(path.join(ROOT, 'public', 'cardtypes.json'), JSON.stringify({_source: 'tcgcsv.com (TCGplayer) Card Type and Rarity, built ' + new Date().toISOString().slice(0, 10), _t: Object.fromEntries(Object.entries(LETTER).map(([k, v]) => [v, k])), sets: out}));
console.log(report.join('\n'));
