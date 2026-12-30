/* v104: the battle details (HP, attacks, Trainer text ...) of every English card, kept with the site in public/bd/CODE.json, so building a deck
   doesn't wait for TCGdex card by card. The Worker reads these first and asks TCGdex only for a card that isn't here (a set added later).
   Run after adding sets:  node tools/build-battle.mjs [CODE ...]     (no codes: every English set; a set that fails keeps its old file)
   A card is kept only when TCGdex's name for that number matches ours. Report: tools/build-battle-report.txt */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fixStages } from './fix-stages.mjs';
import { fillTexts } from './fill-texts.mjs';
import { moreCards } from './more-cards.mjs';
const ROOT = new URL('../', import.meta.url), W = readFileSync(new URL('src/worker.js', ROOT), 'utf8');
// the Worker's own code, so both trim a card and pick a set the same way
const cut = (a, b) => { const i = W.indexOf(a), j = W.indexOf(b, i); if (i < 0 || j < 0) throw new Error('not found in worker.js: ' + a); return W.slice(i, j); };
const { trimBattle, TCGDEX_EN, pickByName } = new Function(cut('function trimBattle', 'async function battleStats') + cut('const TCGDEX_EN', '// v15.1') + cut('const norm = ', '\n') + '\n' + cut('function pickByName', '// Returns {lang')
  + 'return { trimBattle, TCGDEX_EN, pickByName };')();
const SETS = JSON.parse(readFileSync(new URL('public/sets.json', ROOT), 'utf8')).sets, OUT = new URL('public/bd/', ROOT); mkdirSync(OUT, { recursive: true });
const F = 'id localId name category hp types stage evolveFrom suffix trainerType energyType effect retreat attacks{name cost damage effect} abilities{name effect} weaknesses{type value} resistances{type value}';
const get = async (u, o) => { for (let i = 0; ; i++) try { const r = await fetch(u, { ...o, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } catch (e) { if (i >= 2) throw e; await new Promise(r => setTimeout(r, 1500)); } };
const key = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^a-z0-9]/g, '');
const words = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f']/g, '').replace(/&|\b(and|the)\b/g, ' ').replace(/\bmega\b/g, 'm').split(/[^a-z0-9]+/).filter(Boolean);
// the same card under another spelling: one name's words all in the other's, or an Energy card with the same first word
const alike = (a, b) => { const x = words(a), y = words(b); if (x[x.length - 1] === 'energy' && y[y.length - 1] === 'energy' && x[0] === y[0]) return true; const [s, l] = x.length < y.length ? [x, y] : [y, x]; return s.length > 1 && s.every(w => l.includes(w)); };
const same = (a, b) => { if (alike(a, b)) return true; a = key(a); b = key(b); return a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b) || b.startsWith(a))); };
const list = await get('https://api.tcgdex.net/v2/en/sets'), log = [];
const pick = process.argv.slice(2), codes = Object.keys(SETS).filter(c => (pick.length ? pick.includes(c) : true) && !SETS[c].temp && !SETS[c].tcg && !/^Japanese /.test(SETS[c].name));
let kept = 0, all = 0;
async function one(code){
  const S = SETS[code], id = TCGDEX_EN[code] || pickByName(S.name, list); if (!id){ log.push(`${code} ${S.name}: no such set on TCGdex`); return; }
  const by = {}, sub = {};
  for (let page = 1; page < 9; page++){ const j = await get('https://api.tcgdex.net/v2/graphql', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: `{cards(filters:{id:"${id}-"},pagination:{page:${page},itemsPerPage:250}){${F}}}` }) });
    const got = (j.data && j.data.cards) || []; for (const c of got) if (c.id.startsWith(id + '-')){ const n = /^\d+$/.test(c.localId) ? +c.localId : 0, m = /^[A-Z]+0*(\d+)$/.exec(c.localId); if (n && !by[n]) by[n] = c; if (m && !sub[m[1]]) sub[m[1]] = c; }
    if (got.length < 250) break; }
  if (!Object.keys(by).length) Object.assign(by, sub); // a Trainer Gallery or Shiny Vault, numbered TG01, GG01, SV1
  const cards = {}, off = [], none = [];
  for (const c of S.cards){ const t = by[c.num]; if (!t) none.push(c.num); else if (!same(c.name, t.name)) off.push(`${c.num} ${c.name} / ${t.name}`); else { const x = cards[c.num] = trimBattle(t); for (const k of x.attacks) if (/^\d+$/.test(k.damage)) k.damage = +k.damage; } }
  all += S.cards.length; kept += Object.keys(cards).length;
  if (Object.keys(cards).length) writeFileSync(new URL(code + '.json', OUT), JSON.stringify({ id, cards }));
  log.push(`${code} ${S.name} (${id}): ${Object.keys(cards).length} of ${S.cards.length}` + (none.length ? `, not on TCGdex: ${none.length}` : '') + (off.length ? `, other name: ${off.join('; ')}` : ''));
}
const q = codes.slice(); await Promise.all([1, 2, 3, 4].map(async () => { for (let c; (c = q.shift());) await one(c).catch(e => log.push(`${c}: FAILED ${e.message}`)); }));
log.sort(); const mended = fixStages(OUT), filled = fillTexts(OUT).done, more = moreCards(OUT); // v107, v121, v139
if (!pick.length) writeFileSync(new URL('tools/build-battle-report.txt', ROOT), log.join('\n') + '\n');
console.log(log.join('\n')); console.log(`kept ${kept} of ${all} cards in ${codes.length} sets, ${mended.length} with their evolution filled in, ${filled.length} with their text, and from more-cards.json: ${JSON.stringify(more)}`);
