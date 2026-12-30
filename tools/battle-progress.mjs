// How much of the card game Battle plays: counted from the engine and the stored card details, never typed by hand.
//   node tools/battle-progress.mjs           count, then write docs/battle-progress/ (progress.json, index.html for the phone, left.md with every text left)
//   node tools/battle-progress.mjs --check   (in the gate) fails if a set plays fewer cards than last time or the saved numbers are out of date
//   node tools/battle-progress.mjs --check broken   (test the test: two attack rules are ignored, so it must fail)
// "Plays" = the engine reads every word of the card and has a rule for it. Whether each rule does the right thing is what the fx checks test.
import fs from 'fs'; import path from 'path'; import {fileURLToPath} from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROOT, 'docs/battle-progress'), CHECK = process.argv.includes('--check'), BROKEN = process.argv.includes('broken');
const {runRules} = await import('./test/rules-list.mjs');
const T = globalThis.window.PPBBattle._test, SETS = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/sets.json'), 'utf8')).sets;
const core = fs.readFileSync(path.join(ROOT, 'public/p/core.js'), 'utf8'), ERAS = new Function('return ' + core.match(/const ERAS = (\[[\s\S]*?\n\]);/)[1])();
const eraOf = k => SETS[k].era || (/^McDonald/.test(SETS[k].name) ? "McDonald's" : (ERAS.find(e => e[1].includes(k)) || ['Other'])[0]);

/* The plan. A card text that isn't played yet belongs to the first batch that matches it (w: at = attack, ab = Ability, tr = Trainer or Special
   Energy; q tests the text, k the kind of Trainer). Reorder or add freely: the counts follow. */
const BATCHES = [
  {id: 'facts', name: 'Cards that need a fact our data lacks', what: 'Tera, Ancient, Future, Rapid, Single and Fusion Strike, Team Plasma, Ultra Beasts: the card details don’t say which Pokémon are which, so that comes first.', q: /\b(Tera|Ancient|Future|Rapid Strike|Single Strike|Fusion Strike|Team Plasma|Ultra Beast)\b/},
  {id: 'gx', name: 'GX attacks', what: 'Once in a game, plus what each one does.', w: 'at', q: /more than 1 GX attack/},
  {id: 'oldatt', name: 'Older attack wordings', what: 'Attacks that say in older words what the app already plays in newer ones.', w: 'at', q: /times the (number|amount)|\b(his or her|he or she)\b|is reduced by|(Energy|Tools?|Tool cards?) attached to|does \d+ damage to itself|during (your|their|your opponent's) next turn\.?\)?$|^Does \d|\. Does \d|Stadium card|all cards attached|Shuffle your deck afterward|between turns|Pok[eé]mon-EX|the Defending/},
  {id: 'abuse', name: 'Abilities you press', what: '“Once during your turn, you may …”: draw, search, attach Energy, heal, switch.', w: 'ab', q: /(^Once (during|at the end of) (your|each player's) turn|during your (first )?turn, (if [^,]+, |when [^,]+, )?(you may|discard|flip)|As often as you like|you may use this Ability)/i, not: /^When you play/i},
  {id: 'abplay', name: 'Abilities when played or evolved', what: '“When you play this Pokémon from your hand …”', w: 'ab', q: /When you play|to evolve 1 of|can evolve during/i},
  {id: 'abhit', name: 'Abilities that answer a hit or a Knock Out', what: 'Hitting back, surviving with 10 HP, a card for a Knock Out.', w: 'ab', q: /damaged by an attack|would be Knocked Out|is Knocked Out|any damage is done to this/i},
  {id: 'abon', name: 'Abilities that are always on', what: 'Less damage, no Retreat Cost, more HP, protection.', w: 'ab'},
  {id: 'supp', name: 'Supporters', what: 'The rest of the Supporter cards.', w: 'tr', k: /^Supporter$/},
  {id: 'fossil', name: 'Fossils', what: 'Played as a Basic Pokémon.', w: 'tr', q: /as if it were/},
  {id: 'item', name: 'Items', what: 'The rest of the Item cards.', w: 'tr', k: /^(Item|)$/},
  {id: 'board', name: 'Tools, Stadiums and Special Energy', what: 'The ones left over from v96.', w: 'tr'},
  {id: 'att', name: 'All other attacks', what: 'Mostly one of a kind, so the slowest part.', w: 'at'},
];
// the order of the work, and the batch that comes next (change NEXT when one is finished or set aside)
const ORDER = ['oldatt', 'gx', 'supp', 'abuse', 'abon', 'abplay', 'abhit', 'item', 'fossil', 'board', 'facts', 'att'], NEXT = 'att';
const clean = t => String(t || '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
const batchOf = (w, k, t) => BATCHES.find(b => (!b.w || b.w === w) && (!b.k || b.k.test(k)) && (!b.q || b.q.test(clean(t))) && !(b.not && b.not.test(clean(t)))).id;

const NAMES = [...new Set(fs.readdirSync(path.join(ROOT, 'public/bd')).flatMap(f => Object.values(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/bd', f), 'utf8')).cards).map(s => s.name)))];
function count(){
  const kinds = {}, sets = [], left = new Map(), bump = (o, k, ok) => { const x = o[k] || (o[k] = [0, 0]); x[0] += ok ? 1 : 0; x[1]++; };
  let nodata = 0;
  for (const code of Object.keys(SETS)){ const S = SETS[code]; if (/^Japanese /.test(S.name)) continue;
    let C = {}; try { C = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/bd', code + '.json'), 'utf8')).cards; } catch { /* no details for this set */ }
    const row = {code, name: S.name, era: eraOf(code), plays: 0, total: S.cards.length, nodata: 0};
    for (const c of S.cards){ const s = C[c.num]; if (!s){ row.nodata++; nodata++; continue; }
      const miss = (w, k, t) => { const key = w + '|' + k + '|' + clean(t), x = left.get(key) || {w, k, t: clean(t), cards: [], b: batchOf(w, k, t)}; x.cards.push(`${s.name} (${code} ${c.num})`); left.set(key, x); bad.add(x.b); };
      const bad = new Set(); let kind;
      if (s.cat === 'Pokemon' && s.from && !NAMES.some(n => n === s.from || (n.startsWith(s.from + ' ') && /Fossil/.test(n)))) miss('ab', '', `${s.name} evolves from ${s.from}, and that card is in none of the sets`);
      if (s.cat === 'Pokemon'){ kind = 'Pokémon';
        for (const a of s.attacks) if (!T.attFx(a).ok || (BROKEN && /^Heal|^Draw/.test(a.effect || ''))) miss('at', '', a.effect);
        for (const a of s.abilities || []) if (!T.abFx(a).ok) miss('ab', '', a.effect);
        if (s.attacks.length) bump(kinds, 'Attacks', s.attacks.every(a => T.attFx(a).ok)); if ((s.abilities || []).length) bump(kinds, 'Abilities', s.abilities.every(a => T.abFx(a).ok)); }
      else if (s.cat === 'Energy' && s.energy !== 'Special' && !s.text) kind = 'Basic Energy';
      else { kind = s.cat === 'Energy' ? 'Special Energy' : {Item: 'Items', Supporter: 'Supporters', Tool: 'Tools', Stadium: 'Stadiums'}[s.trainer] || 'Old Trainers'; if (!T.trFx(s)) miss('tr', s.trainer || (s.cat === 'Energy' ? 'Energy' : ''), s.name + ': ' + s.text); }
      bump(kinds, kind, !bad.size); row.plays += bad.size ? 0 : 1; }
    sets.push(row); }
  const sum = k => sets.reduce((n, s) => n + s[k], 0), L = [...left.values()].sort((a, b) => b.cards.length - a.cards.length || (a.t < b.t ? -1 : 1));
  const batches = BATCHES.map(b => { const l = L.filter(x => x.b === b.id); return {id: b.id, texts: l.length, cards: new Set(l.flatMap(x => x.cards)).size}; });
  return {plays: sum('plays'), total: sum('total'), nodata, kinds, batches, sets, L};
}
const {L, ...now} = count(); now.rules = (await runRules()).map(r => ({...r, plays: r.plays && !r.gap}));
const file = path.join(OUT, 'progress.json'), old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
const fell = old ? old.sets.filter(o => { const n = now.sets.find(x => x.code === o.code); return !n || n.plays < o.plays; }).map(o => o.code) : [];
const lost = old ? old.rules.filter(o => o.plays && !now.rules.some(n => n.rule === o.rule && n.plays)).map(o => o.rule) : [];
if (fell.length || lost.length) console.log('FAIL fewer cards or rules play than before:', [...fell, ...lost].join(', '));
if (CHECK){
  const same = old && JSON.stringify({...old, start: 0, history: 0}) === JSON.stringify({...now, start: 0, history: 0}); if (!same) console.log('FAIL docs/battle-progress is out of date: run  node tools/battle-progress.mjs  and commit it');
  console.log(`battle-progress: ${now.plays} of ${now.total} cards play, ${now.rules.filter(r => r.plays).length} of ${now.rules.length} rules`); process.exit(fell.length || lost.length || !same ? 1 : 0); }
if ((fell.length || lost.length) && !process.argv.includes('--allow-drop')){ console.log('Nothing written. If that is right (a wrong reading taken out), add --allow-drop.'); process.exit(1); }

/* ---------- write ---------- */
const ver = 'v' + fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8').match(/^\| v([\d.]+) \|/m)[1], today = new Date().toLocaleDateString('en-CA');
now.start = old ? old.start : Object.fromEntries(now.batches.map(b => [b.id, b.texts])); for (const b of now.batches) now.start[b.id] = Math.max(now.start[b.id] || 0, b.texts);
now.history = (old ? old.history : []).filter(h => h.v !== ver).concat({v: ver, day: today, plays: now.plays, rules: now.rules.filter(r => r.plays).length});
fs.mkdirSync(OUT, {recursive: true}); fs.writeFileSync(file, JSON.stringify(now, null, 1) + '\n');
const W = {at: 'Attack', ab: 'Ability', tr: 'Trainer or Special Energy'};
fs.writeFileSync(path.join(OUT, 'left.md'), `# Every card text Battle doesn’t play yet\n\nWritten by \`node tools/battle-progress.mjs\`; don’t edit. By batch, the texts on the most cards first.\n` + ORDER.map(id => BATCHES.find(b => b.id === id)).map((b, i) => `\n## ${i + 1}. ${b.name}${b.id === NEXT ? ' (next)' : ''}\n\n${b.what}\n\n` + L.filter(x => x.b === b.id).map(x => `- ${x.cards.length} · ${W[x.w]} · ${x.t} · _${x.cards.slice(0, 3).join(', ')}_`).join('\n') + '\n').join(''));
const tpl = fs.readFileSync(path.join(ROOT, 'tools/battle-progress.html'), 'utf8');
// the page carries only what it shows, kept small, because publishing it can mean sending the whole page as text
const data = {ver, day: today, next: NEXT, plays: now.plays, total: now.total, nodata: now.nodata, prev: now.history.length > 1 ? now.history[now.history.length - 2] : null, kinds: now.kinds,
  batches: ORDER.map(id => { const c = BATCHES.find(x => x.id === id), b = now.batches.find(x => x.id === id); return [id, c.name, c.what, b.texts, b.cards, now.start[id], [...new Set(L.filter(x => x.b === id).slice(0, 4).map(x => x.cards[0].replace(/ \(.*/, '')))].slice(0, 2).join(' and ')]; }),
  no: now.rules.filter(r => !r.plays).map(r => [r.rule, r.gap || '']), yes: now.rules.filter(r => r.plays).map(r => r.rule), eras: ERAS.map(x => [x[0], now.sets.filter(q => q.era === x[0]).map(q => [q.name, q.plays, q.total])]).filter(x => x[1].length)};
fs.writeFileSync(path.join(OUT, 'index.html'), tpl.replace('/*DATA*/null', () => JSON.stringify(data).replace(/</g, '\\u003c')));
console.log(`${ver}: ${now.plays} of ${now.total} cards play (${now.nodata} have no details), ${now.rules.filter(r => r.plays).length} of ${now.rules.length} rules`); for (const b of now.batches) console.log(String(b.texts).padStart(6), 'texts', String(b.cards).padStart(5), 'cards ', b.id);
