// v104: the battle details kept with the site (public/bd): enough cards, usable shape, and the right card behind each number.
//   node tools/test/bd-check.mjs
import { readFileSync, readdirSync } from 'node:fs';
const ROOT = new URL('../../', import.meta.url), SETS = JSON.parse(readFileSync(new URL('public/sets.json', ROOT), 'utf8')).sets;
let bad = 0, n = 0; const check = (ok, t, x = '') => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + t + (ok ? '' : ' ' + x)); };
const first = s => String(s).toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '').split(' ').filter(w => !['mega', 'm', 'the', 'and'].includes(w));
const wrong = [], shape = [], alien = [], files = readdirSync(new URL('public/bd/', ROOT));
for (const f of files){ const code = f.replace('.json', ''), S = SETS[code], { cards } = JSON.parse(readFileSync(new URL('public/bd/' + f, ROOT), 'utf8')); if (code === 'XTRA') continue; /* v141: tools/more-cards.mjs */ if (!S){ alien.push(code); continue; }
  const name = Object.fromEntries(S.cards.map(c => [c.num, c.name]));
  for (const k in cards){ n++; const c = cards[k]; if (code + k === 'FST136') continue; /* our list has it as Graveller; the card says Graveler */ if (!name[k] || !first(name[k]).some(w => first(c.name).some(v => v.startsWith(w) || w.startsWith(v)))) wrong.push(`${code} ${k} ${name[k]} / ${c.name}`);
    if (!['Pokemon', 'Trainer', 'Energy'].includes(c.cat) || !Array.isArray(c.attacks) || (c.cat === 'Pokemon' && !(c.hp > 0)) || c.attacks.some(a => /^\d+$/.test(a.damage) && typeof a.damage !== 'number')) shape.push(`${code} ${k} ${c.name}`); } }
// v139: what tools/more-cards.mjs fills in stays filled in, and what a Pokémon evolves from is written the way that card is called
{ const all = files.flatMap(f => Object.entries(JSON.parse(readFileSync(new URL('public/bd/' + f, ROOT), 'utf8')).cards).map(([k, c]) => [f.replace('.json', '') + ' ' + k, c])), mons = all.filter(([, c]) => c.cat === 'Pokemon'), names = new Set(all.map(([, c]) => c.name));
  const share = s => { const l = mons.filter(([k, c]) => k.startsWith(s + ' ') && !c.types.includes('Dragon')); return l.filter(([, c]) => c.weak.length).length / l.length; };
  for (const s of ['LOR', 'BLK', 'WHT']) check(share(s) > .8, s + ' has its Weaknesses', Math.round(share(s) * 100) + '%');
  const star = mons.filter(([, c]) => /VSTAR$/.test(c.name) && !c.abilities.some(a => /VSTAR Power/.test(a.effect)) && !c.attacks.some(a => /VSTAR Power/.test(a.effect))); check(!star.length, 'every Pokémon VSTAR has its VSTAR Power', star.map(([k, c]) => k + ' ' + c.name).slice(0, 5).join('; '));
  const lost = mons.filter(([, c]) => /[ -](EX|GX)$/.test(c.from) && !names.has(c.from)); check(!lost.length, 'every Mega and Primal can find what it evolves from', lost.map(([k, c]) => k + ' ' + c.from).slice(0, 5).join('; ')); }
// v141: no web code in the texts, and nothing evolves from a card nobody has
{ const texts = files.filter(f => /<\/?[a-z]+[ >]|&[a-z]+;/.test(readFileSync(new URL('public/bd/' + f, ROOT), 'utf8'))); check(!texts.length, 'no web code in the card texts', texts.join()); }
{ const x = JSON.parse(readFileSync(new URL('public/bd/XTRA.json', ROOT), 'utf8')).cards; check(['Dark Pupitar', 'Luxray GL', 'Garchomp C'].every((nm, i) => x[i + 1] && x[i + 1].name === nm), 'the three helper cards are there'); }
{ const at = (c, k) => (JSON.parse(readFileSync(new URL(`public/bd/${c}.json`, ROOT), 'utf8')).cards[k].kinds || []).slice().sort().join(), want = { 'SWSHP 170': 'Fusion Strike,Rapid Strike,Single Strike', 'SWSHP 168': 'Fusion Strike', 'SWSHP 277': 'Rapid Strike', 'SWSHP 89': 'Rapid Strike', '30CC 20': 'Team Plasma', 'FST 185': 'Fusion Strike' }; // v145: build-labels.mjs runs after more-cards.mjs
  const off = Object.entries(want).filter(([k, w]) => at(...k.split(' ')) !== w); check(!off.length, 'the promos keep their printed labels', off.join('; ')); }
check(n >= 13200, n + ' cards in ' + files.length + ' sets'); check(!alien.length, 'every file is a set of ours', alien.join());
check(!wrong.length, 'every card has the name we know it by', wrong.slice(0, 5).join('; ')); check(!shape.length, 'every card is complete', shape.length + ': ' + shape.slice(0, 8).join('; '));
// v107: how each Pokémon evolves, against what is printed on the card
{ const at = (c, n) => JSON.parse(readFileSync(new URL(`public/bd/${c}.json`, ROOT), 'utf8')).cards[n], want = { 'DLR 14': 'Stage2 Floragato', 'DLR 67': 'Stage1 Zorua', 'DLR 88': 'Stage2 Fletchinder', 'DLR 11': 'Stage1 Wimpod', 'DLR 47': 'Stage1 Golett', 'DLR 69': 'Stage1 Inkay', '30C 70': 'Stage1 Eevee', '30C 90': 'Stage2 Haunter', '30C 109': 'Stage2 Shelgon', '30C 148': 'Stage2 Frogadier', 'BUS 150': 'Stage2 Charmeleon', 'CRI 35': 'Basic ', 'PFL 4': 'Basic ' };
  const off = Object.entries(want).filter(([k, w]) => { const s = at(...k.split(' ')); return s.stage + ' ' + s.from !== w; }); check(!off.length, 'the cards checked by eye have the printed stage', off.join('; '));
  const lost = []; for (const f of files) for (const [k, s] of Object.entries(JSON.parse(readFileSync(new URL('public/bd/' + f, ROOT), 'utf8')).cards)) if (s.cat === 'Pokemon' && /^Stage/.test(s.stage) && !s.from) lost.push(f + k + ' ' + s.name); check(!lost.length, 'every evolved Pokémon says what it evolves from', lost.slice(0, 6).join('; ')); }
console.log('bad ' + bad); process.exit(bad ? 1 : 0);
