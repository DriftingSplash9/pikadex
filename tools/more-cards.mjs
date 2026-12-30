/* v139: what TCGdex doesn't have. Some promos and special sets have no details there (SWSH Black Star Promos, Radiant Collections, the Celebrations and
   30th Celebration classic cards, the 2026 McDonald's cards ...), four sets came without Weaknesses and Resistances, and 39 Pokémon VSTAR
   without their VSTAR Ability. more-cards.json keeps them:
   made on 27 Dec 2026 from the public card list github.com/PokemonTCG/pokemon-tcg-data, with the list's typing mistakes put right; the McDonald's cards
   were read from the printed cards. Only what is missing is filled, so TCGdex's own details win once it has them.
   XTRA (v141) holds three Pokémon from sets the binder doesn't have: Dark Tyranitar, Luxray GL LV.X and Garchomp C LV.X can't be played without them.
   build-battle.mjs runs this after every build; alone:  node tools/more-cards.mjs */
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
const LETTER = {Grass: 'G', Fire: 'R', Water: 'W', Lightning: 'L', Psychic: 'P', Fighting: 'F', Darkness: 'D', Metal: 'M', Fairy: 'Y', Dragon: 'N', Colorless: 'C'};
export function moreCards(dir = new URL('../public/bd/', import.meta.url)){
  const M = JSON.parse(readFileSync(new URL('more-cards.json', import.meta.url), 'utf8')), F = ['weak', 'resist', 'abilities', 'attacks'], n = {cards: 0, weak: 0, resist: 0, abilities: 0, attacks: 0, from: 0};
  for (const code of new Set(['cards', ...F, 'from'].flatMap(k => Object.keys(M[k])))){
    const at = new URL(code + '.json', dir), j = existsSync(at) ? JSON.parse(readFileSync(at, 'utf8')) : {id: '', cards: {}}, was = JSON.stringify(j);
    for (const [k, s] of Object.entries(M.cards[code] || {})) if (!j.cards[k]){ j.cards[k] = s; n.cards++; }
    for (const f of F) for (const [k, l] of Object.entries(M[f][code] || {})) if (j.cards[k] && !j.cards[k][f].length){ j.cards[k][f] = l; n[f]++; }
    for (const [k, [bad, good]] of Object.entries(M.from[code] || {})) if (j.cards[k] && j.cards[k].from === bad){ j.cards[k].from = good; n.from++; }
    if (JSON.stringify(j) !== was) writeFileSync(at, JSON.stringify(j)); }
  // "evolves from Kyogre-EX" while the card is called "Kyogre EX": 28 Mega and Primal Pokémon could never evolve
  for (const f of readdirSync(dir)){ const at = new URL(f, dir), j = JSON.parse(readFileSync(at, 'utf8')); let c = 0; for (const s of Object.values(j.cards)) if (/-(EX|GX)$/.test(s.from || '') && !/-(EX|GX)$/.test(s.name)){ s.from = s.from.replace(/-(EX|GX)$/, ' $1'); c++; } if (c){ n.from += c; writeFileSync(at, JSON.stringify(j)); } }
  // v141: web code left in some texts on TCGdex: an Energy symbol becomes {R} and so on, the rest goes
  for (const f of readdirSync(dir)){ const at = new URL(f, dir), was = readFileSync(at, 'utf8'); if (!/<\/?(span|em|br|i|b|strong|p)\b/.test(was)) continue;
    const now = was.replace(/<span class=\\"energy-symbol (\w+)\\"[^>]*>\w+<\/span>/g, (m, t) => `{${LETTER[t]}}`).replace(/<\/?em>/g, ''); JSON.parse(now); if (now !== was){ writeFileSync(at, now); n.code = (n.code || 0) + 1; } }
  return n; }
if (process.argv[1] && import.meta.url.endsWith('/' + process.argv[1].replace(/\\/g, '/').split('/').pop())) console.log(moreCards());
