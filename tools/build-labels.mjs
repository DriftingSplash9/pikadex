// v133: adds the kinds TCGdex doesn't give (Tera, Ancient, Future, Rapid / Single / Fusion Strike, Team Plasma, Ultra Beast) to the
// battle details in public/bd, as "kinds". Source: pokemon-tcg-data on GitHub (the data behind pokemontcg.io), which tools/build-dex.mjs uses too.
//   node tools/build-labels.mjs            (asks GitHub; keeps the answers in tools/.dex-cache)
// A card is matched by set code, number and name. A gallery or reprint without a match takes the kinds of the same card (name, HP, attacks)
// in another set. The Strike Scrolls also get the attack printed on them, which TCGdex leaves out. A card no source knows gets nothing: it is never guessed.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), DIR = path.join(ROOT, 'public', 'bd'), CACHE = process.env.TCG_CACHE || path.join(ROOT, 'tools', '.dex-cache', 'tcg');
const SRC = 'https://raw.githubusercontent.com/PokemonTCG/pokemon-tcg-data/master', KINDS = ['Tera', 'Ancient', 'Future', 'Rapid Strike', 'Single Strike', 'Fusion Strike', 'Team Plasma', 'Ultra Beast'];
fs.mkdirSync(CACHE, { recursive: true });
async function get(file, url) { const f = path.join(CACHE, file); if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8')); const r = await fetch(url, { headers: { 'User-Agent': 'pika-binder-personal/1.0 (private, non-commercial)' } }); if (!r.ok) throw new Error(url + ' HTTP ' + r.status); const t = await r.text(); fs.writeFileSync(f, t); await new Promise(z => setTimeout(z, 200)); return JSON.parse(t); }
const key = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const same = (name, hp, attacks) => key(name) + '|' + (+hp || 0) + '|' + attacks.map(a => key(a.name) + (parseInt(a.damage, 10) || 0)).join('/');
const sets = (await get('sets.json', SRC + '/sets/en.json')).filter(s => s.releaseDate >= '2013/01/01'), at = new Map(), like = new Map(), byName = new Map(), scroll = new Map();
for (const s of sets) for (const c of await get(s.id + '.json', `${SRC}/cards/en/${s.id}.json`)) { const k = (c.subtypes || []).filter(x => KINDS.includes(x)), poke = c.supertype === 'Pokémon', _ = !poke && (c.attacks || []).length && (c.rules || []).some(x => /can use the attack on this card/.test(x)) && scroll.set(key(c.name), c.attacks.map(a => ({ name: a.name, cost: a.cost || [], damage: /^\d+$/.test(a.damage) ? +a.damage : a.damage || '', effect: a.text || '' }))), id = poke ? same(c.name, c.hp, c.attacks || []) : key(c.name);
  at.set(`${s.ptcgoCode}|${c.number}|${key(c.name)}`, k); const m = poke ? like : byName; m.set(id, [...new Set([...(m.get(id) || []), ...k])]); }
const n = {}; let cards = 0, none = 0, scrolls = 0;
for (const f of fs.readdirSync(DIR).filter(x => /\.json$/.test(x))) { const code = f.slice(0, -5), p = path.join(DIR, f), was = fs.readFileSync(p, 'utf8'), j = JSON.parse(was);
  for (const num in j.cards) { const s = j.cards[num], a = at.get(`${code}|${num}|${key(s.name)}`), b = (s.cat === 'Pokemon' ? like.get(same(s.name, s.hp, s.attacks || [])) : byName.get(key(s.name))), k = KINDS.filter(x => (a || []).includes(x) || (b || []).includes(x)); if (!a && !b) none++; delete s.kinds; if (/Strike Scroll/.test(s.name) && scroll.has(key(s.name))) { s.attacks = scroll.get(key(s.name)); scrolls++; } if (k.length) { s.kinds = k; cards++; for (const x of k) n[x] = (n[x] || 0) + 1; } }
  const out = JSON.stringify(j) + (/\n$/.test(was) ? '\n' : ''); if (out !== was) fs.writeFileSync(p, out); }
console.log(cards + ' cards have a kind', JSON.stringify(n), '|', none, 'cards the source doesn’t know |', scrolls, 'Strike Scrolls with their attack');
