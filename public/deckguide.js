/* Pikadex, v141: Deck guides and How to play. , and "I have no idea what the LV,X, Legend, and
   V-union cards even are".
     /battle#deck-fire          the best decks of a type: two starter decks and real tournament lists
     /battle#build-charizard    "Build it with me": the deck chosen job by job, with the coach's picks and why
     /battle#howto              How to play, with pictures, and the unusual kinds of card
   Decks, words and test results come from public/deckguide.json, made by tools/build-deckguide.mjs from tools/deckguides.mjs.
   Only your own deck is ever shown here; nothing on these pages knows the Rival's. */
(() => {
'use strict';
const P = window.PPB, BT = window.PPBBattle; if (!P || !BT || !BT.school || window.PPB_SERVER) return;
const {esc, realArtUrl, prefs} = P, S = BT.school, $ = s => document.querySelector(s);
let D = null, err = '', loading = false, drawn = '';
const W = {};   // the decks being built: id -> {cards, en, step, hand}
const sum = o => Object.values(o).reduce((a, b) => a + b, 0), size = d => sum(d.cards) + sum(d.en), slug = t => t.toLowerCase();
const at = () => P.view.at || '', here = () => P.view.name === 'battle' && P.view.sub === 'guide';
const typeOf = a => S.basicTypes.concat('Dragon').find(t => 'deck-' + slug(t) === a), deckOf = id => D.decks.find(d => d.id === id);
const store = {get: () => { try { return JSON.parse(localStorage.getItem('ppb-guide-1') || '{}') || {}; } catch { return {}; } }, set: o => { try { localStorage.setItem('ppb-guide-1', JSON.stringify(o)); } catch { /* full: kept for this visit */ } }};

/* ---------- pieces ---------- */
const pic = (key, small, alt = '') => { const i = key.lastIndexOf('|'); return `<img src="${realArtUrl(key.slice(0, i), +key.slice(i + 1), small)}" alt="${esc(alt)}" loading="lazy" decoding="async" data-err="hide">`; };
const mon = k => (D.cards[k] || {}).cat === 'Pokemon', basic = k => mon(k) && S.isBasic(D.cards[k]);
const nameOf = k => (D.cards[k] || {}).name || '';
const cardBtn = (k, n, cap) => `<button class="dg-card" data-dg="zoom" data-k="${esc(k)}" data-n="${esc(cap || nameOf(k))}" aria-label="See ${esc(cap || nameOf(k))} big">${pic(k, true)}${n ? `<b class="dg-n">×${n}</b>` : ''}</button>`;
const enChip = (t, n) => `<span class="dg-en" style="--tc:${S.color(t)}">${S.pip(t, true)} ${esc(t)} Energy${n ? ` ×${n}` : ''}</span>`;
const list = d => `<div class="dg-list">${Object.entries(d.cards).map(([k, n]) => cardBtn(k, n)).join('')}</div><p class="dg-ens">${Object.entries(d.en).map(([t, n]) => enChip(t, n)).join(' ')}</p>`;
const won = d => `Won ${d.win}% of ${D.games} test matches`;
const about = () => `<section class="tile dg-sec"><p><b>About the test matches:</b> the computer’s Hard player played both sides, against six decks this app built. That shows how smoothly a deck runs. It isn’t a tournament result, and harder decks can do better in your hands than in the computer’s.</p></section>`;

/* ---------- the best decks of a type ---------- */
function typePage(t){
  const start = D.decks.filter(d => d.type === t && d.start && !/^try-/.test(d.id)), real = D.decks.filter(d => d.type === t && d.list);
  const nav = S.basicTypes.concat(S.basicTypes.includes('Dragon') ? [] : ['Dragon']).filter(x => D.types[x]);
  return `<div class="dg"><header class="tile dg-top"><h1 class="dg-h1">${S.pip(t, true)} ${esc(t)} decks</h1><p class="dg-lead">${esc(D.types[t])}</p>
  <nav class="dg-types" aria-label="Other types">${nav.map(x => `<a href="#deck-${slug(x)}"${x === t ? ' aria-current="page"' : ''} style="--tc:${S.color(x)}">${S.pip(x)} ${esc(x)}</a>`).join('')}</nav></header>
  <div class="tile dg-sec"><h2>Start here</h2><p>Two decks made for learning. “Build it with me” goes through the cards one job at a time and says why each one is in.</p></div>
  ${start.map((d, i) => `<section class="tile dg-deck"><div class="dg-star">${cardBtn(d.star)}</div><div class="dg-body"><h3>${esc(d.name)}</h3><p class="dg-tags"><span>${i ? 'Second choice' : 'Try this first'}</span><span>${esc(d.level)} to play</span><span>${won(d)}</span></p><p class="dg-what">${esc(d.what)}</p>
    <h4>How it wins</h4><ol>${d.plan.map(x => `<li>${esc(x)}</li>`).join('')}</ol><p class="dg-tip"><b>Tip:</b> ${esc(d.tip)}</p>
    <div class="dg-acts"><a class="btn big" href="#build-${d.id}">🧩 Build it with me</a><button class="btn ghost" data-dg="use" data-d="${d.id}">Use this deck now</button></div><details><summary>See all 60 cards</summary>${list(d)}</details></div></section>`).join('')}
  <div class="tile dg-sec"><h2>Real tournament decks</h2><p>These 60-card lists were played at tournaments between November 2025 and December 2026. They have more tricks, so play a starter deck first.</p></div>
  ${real.map(d => `<section class="tile dg-deck real"><div class="dg-star two">${d.pics.map(k => cardBtn(k)).join('')}</div><div class="dg-body"><h3>${esc(d.deck)}</h3><p class="dg-tags"><span>${ord(d.place)} place</span><span>${won(d)}</span></p><p class="dg-what">${esc(d.what)}</p><p class="hint">${esc(d.event)}, ${esc(d.date)}. <a href="https://limitlesstcg.com/decks/list/${esc(d.list)}" target="_blank" rel="noopener noreferrer">See it on Limitless</a></p>
    <div class="dg-acts"><button class="btn ghost" data-dg="use" data-d="${d.id}">Use this deck now</button></div><details><summary>See all 60 cards</summary>${list(d)}</details></div></section>`).join('')}
  <section class="tile"><h2>Quick mix</h2><p>This is what the type buttons used to do. It picks some of the stronger ${esc(t)} evolution lines at random, then adds Trainers and Energy by a recipe. You get a different deck every time, which is fun for variety, but nobody has checked that its cards suit each other.</p><div class="dg-acts"><button class="btn ghost" data-dg="mix" data-t="${esc(t)}">🔀 Deal me a random ${esc(t)} deck</button></div></section>
  ${about()}</div>`;
}
const ord = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : {1: 'st', 2: 'nd', 3: 'rd'}[n % 10] || 'th');

/* ---------- Build it with me ---------- */
const STEPS = {
  star: ['Your star', d => d.line.length > 1 ? `Every deck starts with one Pokémon you want to attack with. Here it’s ${d.name}. It has to evolve, so you need the cards below it too. Take the most copies of the Basic, because nothing happens until you draw one.` : `Every deck starts with one Pokémon you want to attack with. Here it’s ${d.name}. It’s a Basic, so there is nothing to evolve and you can play it straight away.`],
  help: ['Its helpers', () => 'Now a few Pokémon that make the star better: some bring Energy or cards, some attack while the star isn’t ready. Keep this group small. Every helper takes the place of a card that finds your star.'],
  draw: ['Cards that draw', () => 'You see only 7 cards at the start and 1 more each turn. That’s far too slow, so every good deck has 8 to 11 cards that draw a new hand. Most are Supporters, and you may play one Supporter a turn.'],
  find: ['Cards that search', () => 'Drawing is luck. Searching isn’t: these fetch the exact Pokémon you need. This is what makes a deck do the same thing every match.'],
  power: ['Speed and power', () => 'These suit this deck in particular. They get it ready a turn sooner or make it hit harder.'],
  move: ['Moving and rescuing', () => 'Cards for choosing who fights: pull up the Pokémon you want to Knock Out, swap your own, or bring one back.'],
  energy: ['Energy', d => `Attacks are paid with Energy, and you may attach one card a turn from your hand. Most decks take 12 to 16. ${Object.keys(d.en).length > 1 ? 'This deck needs two types, so it takes some of each.' : 'This deck needs only one type, so every Energy you draw is useful.'}`],
  done: ['Your deck', () => '']};
const groupOf = k => (D.tr[k] || ['move'])[0];
const inStep = (d, s) => s === 'star' ? d.line : s === 'help' ? d.help : s === 'energy' ? Object.keys(d.en) : Object.keys(d.cards).filter(k => !d.line.includes(k) && !d.help.includes(k) && groupOf(k) === s);
const stepsOf = d => Object.keys(STEPS).filter(s => s === 'done' || inStep(d, s).length);
const altsOf = (d, s) => D.alt.filter(a => a[1] === s && !d.cards[a[0]]);
const work = d => W[d.id] || (W[d.id] = {cards: {}, en: {}, step: 0, ...(store.get()[d.id] || {}), hand: null});
const keep = d => { const o = store.get(), w = W[d.id]; o[d.id] = {cards: w.cards, en: w.en, step: w.step}; store.set(o); };
const box = (d, w, s) => s === 'energy' ? [w.en, d.en] : [w.cards, d.cards];
const have = (d, w, s) => { const [o] = box(d, w, s); return [...inStep(d, s), ...altsOf(d, s).map(a => a[0])].reduce((n, k) => n + (o[k] || 0), 0); };
const want = (d, s) => { const [, c] = box(d, W[d.id], s); return inStep(d, s).reduce((n, k) => n + c[k], 0); };
const plural = (n, a) => `${n} ${a}${n === 1 ? '' : 's'}`;
// what to say about this step's counts, from the counts alone
function verdict(d, w, s){
  const [o, c] = box(d, w, s), n = have(d, w, s), t = want(d, s), off = inStep(d, s).filter(k => (o[k] || 0) !== c[k]), alt = altsOf(d, s).filter(a => o[a[0]]);
  if (!n) return ['', `The coach takes ${plural(t, 'card')} here. Tap + to add cards, or let the coach fill it in.`];
  if (!off.length && !alt.length) return ['good', `That’s exactly what the coach takes: ${plural(t, 'card')}.`];
  const none = s === 'star' ? off.find(k => !o[k]) : null; if (none) return ['warn', `You have no ${nameOf(none)} yet, and ${d.name} needs it.`];
  if (n < t) return ['', `You have ${n}. The coach takes ${t}, so ${t - n} more.`];
  if (n > t) return ['warn', `You have ${n}, and the coach takes ${t}. Every extra card here is one fewer somewhere else.`];
  return ['good', `${plural(n, 'card')}, the same number as the coach, with your own choices.`];
}
const stat = s => S.sym ? (s.cat === 'Pokemon' ? `${s.stage.replace(/^Stage(\d)$/, 'Stage $1')} · ${s.hp} HP` : s.cat === 'Energy' ? 'Special Energy' : s.trainer || 'Trainer') : '';
function row(d, w, s, k, why, coach){
  const o = box(d, w, s)[0], n = o[k] || 0, en = s === 'energy', nm = en ? k + ' Energy' : nameOf(k), top = en ? 60 : capLeft(w, k);
  return `<li class="dg-row${n ? ' in' : ''}">${en ? `<span class="dg-epic" style="--tc:${S.color(k)}">${S.pip(k, true)}</span>` : cardBtn(k)}<div class="dg-rt"><b>${esc(nm)}</b>${en ? '' : `<small>${esc(stat(D.cards[k]))}</small>`}<p>${esc(why)}</p><small class="dg-coach">${coach ? `Coach takes ${coach}` : 'Coach takes none'}</small></div>
    <div class="dg-num" role="group" aria-label="${esc(nm)}"><button data-dg="add" data-k="${esc(k)}" data-by="-1" aria-label="One fewer ${esc(nm)}"${n ? '' : ' disabled'}>−</button><output aria-live="polite">${n}</output><button data-dg="add" data-k="${esc(k)}" data-by="1" aria-label="One more ${esc(nm)}"${n >= top ? ' disabled' : ''}>+</button></div></li>`;
}
// at most 4 of a name, and one ACE SPEC
const capLeft = (w, k) => { const nm = nameOf(k), same = Object.entries(w.cards).reduce((n, [q, v]) => n + (q !== k && nameOf(q) === nm ? v : 0), 0); return (/^Hero’s Cape$|^Hero's Cape$/.test(nm) ? 1 : 4) - same; };
const enWhy = (d, t) => { const m = d.line.concat(d.help).map(k => D.cards[k]).find(s => s.attacks.some(a => (a.cost || []).includes(t))); return m ? `Pays for ${m.name}’s attacks.` : 'Pays for the attacks.'; };
function buildPage(d){
  const w = work(d), L = stepsOf(d); w.step = Math.min(Math.max(0, w.step), L.length - 1); const s = L[w.step], n = size(w);
  const head = `<div class="dg"><header class="tile dg-top"><h1 class="dg-h1">Build ${esc(d.name)}</h1><p class="dg-lead">${esc(d.what)}</p>
    <ol class="dg-steps">${L.map((x, i) => `<li><button data-dg="step" data-i="${i}"${i === w.step ? ' aria-current="step"' : ''}><i>${i + 1}</i>${esc(STEPS[x][0])}${x === 'done' ? '' : ` <small>${have(d, w, x)} of ${want(d, x)}</small>`}</button></li>`).join('')}</ol>
    <div class="dg-bar" role="img" aria-label="${n} of 60 cards"><i style="width:${Math.min(100, n / .6)}%"></i><b>${n} of 60 cards</b></div></header>`;
  const nav = `<div class="dg-acts dg-next">${w.step ? '<button class="btn ghost" data-dg="step" data-i="' + (w.step - 1) + '">← Back</button>' : `<a class="btn ghost" href="#deck-${slug(d.type)}">← ${esc(d.type)} decks</a>`}${s === 'done' ? '' : `<button class="btn big" data-dg="step" data-i="${w.step + 1}">Next: ${esc(STEPS[L[w.step + 1]][0])} →</button>`}</div>`;
  if (s === 'done') return head + finish(d, w).replace(/<\/section>$/, nav + '</section>') + '</div>';
  const [c, say] = verdict(d, w, s), alts = altsOf(d, s), t = want(d, s), same = c === 'good' && /exactly/.test(say);
  return head + `<section class="tile dg-stepbox"><h2>${w.step + 1}. ${esc(STEPS[s][0])}</h2><p>${esc(STEPS[s][1](d))}</p>
    <p class="dg-say ${c}" role="status">${esc(say)}</p>${same ? '' : `<p><button class="btn" data-dg="fill">✨ Fill in the coach’s ${plural(t, 'card')}</button></p>`}
    <ul class="dg-rows">${inStep(d, s).map(k => row(d, w, s, k, s === 'energy' ? enWhy(d, k) : d.why[k] || (D.tr[k] || [])[1] || '', box(d, w, s)[1][k])).join('')}</ul>
    ${alts.length ? `<h3>Tempting, but no</h3><ul class="dg-rows">${alts.map(a => row(d, w, s, a[0], a[2], 0)).join('')}</ul>` : ''}${nav}</section></div>`;
}
function troubles(d, w){
  const out = [], n = size(w), L = stepsOf(d).filter(s => s !== 'done');
  if (n !== 60){ const s = L.map((x, i) => [x, i, want(d, x) - have(d, w, x)]).filter(x => n < 60 ? x[2] > 0 : x[2] < 0).sort((a, b) => Math.abs(b[2]) - Math.abs(a[2]))[0];
    out.push([`A deck has exactly 60 cards, and yours has ${n}. ${n < 60 ? `Add ${60 - n}` : `Take out ${n - 60}`}.`, s ? s[1] : 0, s ? STEPS[s[0]][0] : '']); }
  const names = new Set(Object.keys(w.cards).filter(k => w.cards[k]).map(k => nameOf(k).toLowerCase()));
  if (![...Object.keys(w.cards)].some(k => w.cards[k] && basic(k))) out.push(['There is no Basic Pokémon in it, so you couldn’t start a match.', 0, STEPS.star[0]]);
  else for (const k of Object.keys(w.cards)) if (w.cards[k]){ const miss = S.needs(D.cards[k], names); if (miss) out.push([`${nameOf(k)} can’t be played without ${miss}.`, d.help.includes(k) ? L.indexOf('help') : 0, STEPS[d.help.includes(k) ? 'help' : 'star'][0]]); }
  return out;
}
function finish(d, w){
  const bad = troubles(d, w), n = size(w); if (bad.length) return `<section class="tile dg-stepbox"><h2>Nearly there</h2><ul class="dg-bad">${bad.map(([t, i, nm]) => `<li>${esc(t)}${nm ? ` <button class="btn ghost" data-dg="step" data-i="${i}">Go to ${esc(nm)}</button>` : ''}</li>`).join('')}</ul><p><button class="btn" data-dg="fillall">✨ Use the coach’s 60 cards</button></p>${n ? list(w) : ''}</section>`;
  const h = w.hand, basics = h ? h.filter(basic).length : 0, ens = h ? h.filter(k => !D.cards[k]).length : 0;
  const same = JSON.stringify([d.cards, d.en].map(o => Object.entries(o).sort())) === JSON.stringify([w.cards, w.en].map(o => Object.entries(o).filter(x => x[1]).sort()));
  return `<section class="tile dg-stepbox"><h2>That’s a real 60-card deck</h2><p>${same ? `It’s the coach’s list. ${won(d)}.` : 'It’s your own version of it. Play a few matches, then change two to four cards at a time.'}</p>
    <h3>Deal yourself a hand</h3><p>This is how a match starts: 7 cards. You need at least one Basic Pokémon, and you’d like an Energy and a card that draws or searches.</p><p><button class="btn ghost" data-dg="deal">🃏 ${h ? 'Deal another' : 'Deal 7 cards'}</button></p>
    ${h ? `<div class="dg-hand">${h.map(k => D.cards[k] ? cardBtn(k) : `<span class="dg-epic" style="--tc:${S.color(k)}" title="${esc(k)} Energy">${S.pip(k, true)}</span>`).join('')}</div><p class="dg-say ${basics ? 'good' : 'warn'}" role="status">${basics ? `${plural(basics, 'Basic')} and ${ens} Energy: you can start.` : 'No Basic Pokémon. In a match you would shuffle and draw 7 new cards (a mulligan).'}</p>` : ''}
    <h3>How to play it</h3><ol>${d.plan.map(x => `<li>${esc(x)}</li>`).join('')}</ol><p class="dg-tip"><b>Tip:</b> ${esc(d.tip)}</p>
    <div class="dg-acts"><button class="btn big" data-dg="usemine">✔ Use this deck in Battle</button></div><p class="hint">Want to try changes and test them? <a href="#decks">Deck School</a> can play your deck against six others.</p><details><summary>See all 60 cards</summary>${list(w)}</details></section>`;
}
function useDeck(type, x){
  const o = [], en = []; for (const [k, n] of Object.entries(x.cards)) for (let i = 0; i < n; i++) o.push(S.card(k)); for (const [t, n] of Object.entries(x.en)) for (let i = 0; i < n; i++) en.push(t);
  const old = S.myDeck(); if (old){ const c = {}, e = {}; for (const q of old.list) c[q.key] = (c[q.key] || 0) + 1; for (const t of old.energy) e[t] = (e[t] || 0) + 1; prefs.btFullOld = {type: old.type, cards: c, en: e, own: !!old.own, from: old.from, extra: old.extra || 0}; }   // Deck School can bring it back
  S.useDeck({type, list: o, energy: en, own: false, extra: 0}); location.hash = 'battle';
}

/* ---------- How to play ---------- */
const CH = [['goal', 'The goal'], ['table', 'The table'], ['turn', 'Your turn'], ['attack', 'Attacking'], ['evolve', 'Evolving'], ['kinds', 'Kinds of cards'], ['cond', 'Conditions'], ['odd', 'Unusual cards'], ['next', 'Your first deck']];
function howPage(){
  const z = D.cards['CRZ|94'], a = z.attacks[1], sec = (id, body) => `<section class="tile" id="dg-${id}"><h2>${esc(CH.find(c => c[0] === id)[1])}</h2>${body}</section>`;
  const cost = `<span class="dg-cost">${a.cost.map(t => S.pip(t)).join('')}</span>`, weak = z.weak[0], res = z.resist[0];
  const spot = (t, n, c) => `<span class="dg-spot ${c || ''}">${t}${n ? `<small>${n}</small>` : ''}</span>`;
  const kind = (k, n, t) => `<li>${cardBtn(k, 0, n)}<div><b>${t[0]}</b><p>${t[1]}</p></div></li>`;
  return `<div class="dg"><header class="tile dg-top"><h1 class="dg-h1">How to play</h1><p class="dg-lead">Read the first five parts and you can play. The rest is for when a card surprises you.</p></header>
  <nav class="dg-nav" aria-label="Parts">${CH.map(([k, t]) => `<button data-dg="go" data-k="${k}">${t}</button>`).join('')}</nav>
  ${sec('goal', `<p><b>Take all 6 of your Prize cards before the Rival takes theirs.</b> Before a match, each player puts 6 cards aside, face down. Each time you Knock Out a Pokémon you take Prize cards and put them in your hand.</p><h4>What a Knock Out is worth</h4><ul class="dg-worth"><li><b>1 Prize card</b><span>an ordinary Pokémon</span></li><li><b>2 Prize cards</b><span>a Pokémon ex, EX, GX, V or VSTAR, or a LEGEND</span></li><li><b>3 Prize cards</b><span>a Mega Evolution ex, a VMAX, a TAG TEAM or a V-UNION</span></li></ul><p>You also win if the Rival has no Pokémon left in play, or has to draw at the start of a turn and has no cards left.</p><p class="hint">Learner matches are shorter: no Prize cards, and the first to 3 points wins.</p>`)}
  ${sec('table', `<div class="dg-mat" role="img" aria-label="Your side of the table: Prize cards on the left, the Active Pokémon in the middle with the Bench below it, the deck and discard pile on the right">${spot('Prize cards', '6, face down', 'pz')}${spot('Active Pokémon', 'the one that fights', 'ac')}${spot('Deck', '', 'dk')}${spot('Bench', 'up to 5 Pokémon, waiting', 'bn')}${spot('Discard pile', '', 'dc')}</div><p>Only your <b>Active</b> Pokémon attacks, and it takes most of the hits. The <b>Bench</b> is where you get the next ones ready. If your Active Pokémon is Knocked Out, one from the Bench steps up. If there is none, you lose, so never leave the Bench empty.</p>`)}
  ${sec('turn', `<p>You draw a card. Then do as many of these as you like, in any order:</p><ul class="dg-do"><li><b>Play Basic Pokémon</b> onto your Bench.</li><li><b>Evolve</b> your Pokémon.</li><li><b>Attach one Energy</b> card to a Pokémon. Only one a turn, so do it every turn.</li><li><b>Play Trainer cards.</b> Any number of Items, but only one Supporter and one Stadium.</li><li><b>Use Abilities</b> on your Pokémon.</li><li><b>Retreat</b> once: discard Energy to swap your Active Pokémon with one from the Bench.</li></ul><p>Last of all, <b>attack. That ends your turn.</b></p><p class="dg-tip"><b>First turn:</b> whoever goes first can’t attack or play a Supporter on that turn. Nobody can evolve on their own first turn.</p>`)}
  ${sec('attack', `<div class="dg-read"><div>${cardBtn('CRZ|94', 0, z.name)}</div><ul><li><b>${z.hp} HP</b> is how much damage it can take.</li><li><b>${esc(a.name)}</b> costs ${cost}: ${plural(a.cost.length, 'Energy').replace('Energys', 'Energy')} attached to this Pokémon. One must be Metal, and the star symbols can be any type. Attacking doesn’t use the Energy up, unless the card says so.</li><li>It does <b>${a.damage}</b> damage. A + after the number means it can do more, and an × means it’s multiplied. The card says how.</li><li><b>Weakness: ${esc(weak.type)}.</b> A ${esc(weak.type)} Pokémon does double damage to it.</li>${res ? `<li><b>Resistance: ${esc(res.type)}.</b> A ${esc(res.type)} Pokémon does ${esc(String(res.value).replace(/\D/g, ''))} less.</li>` : ''}<li><b>Retreat Cost ${z.retreat}:</b> discard ${z.retreat} Energy to step back to the Bench.</li></ul></div><p>Damage stays until it’s healed. When damage reaches its HP, a Pokémon is Knocked Out, and everything attached to it goes to the discard pile. Weakness and Resistance don’t count on the Bench.</p>`)}
  ${sec('evolve', `<div class="dg-chain">${[['PFL|11', 'Basic'], ['PFL|12', 'Stage 1'], ['OBF|125', 'Stage 2']].map(([k, t]) => `<figure>${cardBtn(k)}<figcaption><b>${t}</b>${esc(nameOf(k))}</figcaption></figure>`).join('<span aria-hidden="true">→</span>')}</div><p>Evolving makes a Pokémon stronger. Put the next card on top of the one it names. It keeps its damage and its Energy, and any Special Condition is cured.</p><p><b>One step a turn,</b> and never on the turn the Pokémon came into play. That’s why you put Basics down early. Rare Candy skips the middle step.</p>`)}
  ${sec('kinds', `<ul class="dg-kinds">${kind('PFL|14', nameOf('PFL|14'), ['Pokémon', 'They fight. A Basic can be played at once, and the others evolve from something.'])}${kind('SVI|170', nameOf('SVI|170'), ['Item', 'Does its job and is discarded. Play as many as you like.'])}${kind('MEG|119', nameOf('MEG|119'), ['Supporter', 'Stronger, but only one a turn. Most of them draw cards.'])}${kind('ASC|181', nameOf('ASC|181'), ['Pokémon Tool', 'Attach it to a Pokémon, one Tool each. It stays on and keeps helping.'])}${kind('MEG|129', nameOf('MEG|129'), ['Stadium', 'Stays on the table and works for both players. A new one replaces the old one.'])}<li><span class="dg-epic" style="--tc:${S.color('Fire')}">${S.pip('Fire', true)}</span><div><b>Energy</b><p>Pays for attacks. Basic Energy gives one Energy of its type. Special Energy does something extra as well.</p></div></li></ul>`)}
  ${sec('cond', `<p>Some attacks leave a Special Condition on the Active Pokémon. Moving to the Bench or evolving cures it.</p><dl class="dg-dl"><dt>Asleep</dt><dd>Can’t attack or retreat. Flip a coin after each turn: heads wakes it.</dd><dt>Paralyzed</dt><dd>Can’t attack or retreat. Wears off after its owner’s next turn.</dd><dt>Confused</dt><dd>Flip before attacking. Tails: the attack fails and it takes 30 damage.</dd><dt>Poisoned</dt><dd>Takes 10 damage after each turn.</dd><dt>Burned</dt><dd>Takes 20 damage after each turn, then a coin flip: heads cures it.</dd></dl>`)}
  <section class="tile" id="dg-odd"><h2>Unusual cards</h2><p>The game has had many special kinds of card over the years. You don’t need any of them to play. <b>LV.X, LEGEND and V-UNION</b> are the strangest, because you can’t just put them down like other Pokémon.</p><p class="dg-jump">${D.kinds.map(k => `<button data-dg="go" data-k="k-${k.id}">${esc(k.name)}</button>`).join('')}</p></section>
  ${D.kinds.map(k => `<section class="tile dg-kind" id="dg-k-${k.id}"><h3>${esc(k.name)}${k.say ? ` <small>(${esc(k.say)})</small>` : ''}</h3><p>${esc(k.text)}</p><div class="dg-pics${k.join ? ' join' + k.join : ''}">${k.pics.map(([c, n]) => `<figure>${cardBtn(c, 0, /^\d$|half/.test(n) ? `${k.name}, ${/half/.test(n) ? n.toLowerCase() : 'piece ' + n}` : n)}<figcaption>${esc(/^\d$/.test(n) ? 'Piece ' + n : n)}</figcaption></figure>`).join(k.join || k.pics.length < 2 || k.id === 'ex' || k.id === 'one' ? '' : '<span aria-hidden="true">→</span>')}</div>
    ${k.how.length > 1 && k.tryIt ? '<h4>How to play it</h4>' : ''}<${k.tryIt ? 'ol' : 'ul'}>${k.how.map(x => `<li>${esc(x)}</li>`).join('')}</${k.tryIt ? 'ol' : 'ul'}>${k.tip ? `<p class="dg-tip"><b>${k.id === 'legend' ? 'Tip' : 'Watch out'}:</b> ${esc(k.tip)}</p>` : ''}${k.tryIt ? `<div class="dg-acts"><button class="btn" data-dg="use" data-d="${k.tryIt}">▶ Try a deck with ${esc(deckOf(k.tryIt).name)}</button></div>` : ''}</section>`).join('')}
  ${sec('next', `<p>The quickest way to learn is to play one good deck until you know it. Pick a type you like, and build a deck with the coach.</p><nav class="dg-types" aria-label="Deck types">${Object.keys(D.types).map(x => `<a href="#deck-${slug(x)}" style="--tc:${S.color(x)}">${S.pip(x)} ${esc(x)}</a>`).join('')}</nav><p class="hint">No favourite? Fire, with Charizard ex, is easy to start with.</p>`)}</div>`;
}

/* ---------- drawing and taps ---------- */
async function load(){ if (loading) return; loading = true; err = '';
  try { const r = await fetch('/deckguide.json', {credentials: 'same-origin', cache: 'no-cache'}); if (!r.ok) throw new Error(r.status); const j = await r.json(); S.addCards(j.cards); D = j; }
  catch { err = 'The guide didn’t load. Check your connection and try again.'; }
  loading = false; if (here()){ drawn = ''; show(); } }
function body(){ const a = at(), t = typeOf(a), d = a.startsWith('build-') && deckOf(a.slice(6)); return a === 'howto' ? howPage() : t && D.types[t] ? typePage(t) : d && d.plan && d.plan.length ? buildPage(d) : ''; }
function show(){
  const m = $('#main'), a = at(); if (drawn === a && m.querySelector('.dg')) return; css();
  if (drawn !== a && !(history.state && typeof history.state.ppbY === 'number')) scrollTo(0, 0);   // Back and Forward are put in place by scrollkeep.js
  if (!D){ m.innerHTML = err ? `<h1>Deck guide</h1><p class="bt-err">${esc(err)}</p><p><button class="btn" data-dg="retry">Try again</button></p>` : '<h1>Deck guide</h1><p class="bt-load"><span class="spin"></span> Getting the guide…</p>'; if (!err) load(); return; }
  const h = body(); if (!h){ location.replace('#battle'); return; } drawn = a; m.innerHTML = h; atStep();
}
// the current step in view in the row of steps
function atStep(){ const r = $('.dg-steps'), c = r && r.querySelector('[aria-current]'); if (c) r.scrollLeft = c.offsetLeft - r.offsetLeft - 20; }
// draw again after a tap, with the keyboard focus where it was
function redraw(top){
  const f = document.activeElement, q = f && f.dataset && f.dataset.dg ? ['dg', 'k', 'by', 'i'].filter(k => f.dataset[k] !== undefined).map(k => `[data-${k}="${CSS.escape(f.dataset[k])}"]`).join('') : ''; $('#main').innerHTML = body(); atStep();
  if (top){ const h = $('.dg-stepbox h2'); if (h){ h.tabIndex = -1; h.focus({preventScroll: true}); $('.dg-stepbox').scrollIntoView({block: 'start'}); } return; }
  const n = q && $('#main').querySelector(q); if (n && !n.disabled) n.focus({preventScroll: true}); else if (n){ const o = n.parentElement.querySelector('button:not([disabled])'); if (o) o.focus({preventScroll: true}); }
}
function zoom(k, n){ const d = document.createElement('dialog'); d.className = 'dg-zoom'; d.setAttribute('aria-label', n); const s = D.cards[k];
  d.innerHTML = `${pic(k, false, n)}<div><h3>${esc(n)}</h3>${s ? `${(s.abilities || []).map(a => `<p><b>${esc(a.name)}</b> (Ability). ${words(a.effect)}</p>`).join('')}${(s.attacks || []).map(a => `<p>${(a.cost || []).map(t => S.pip(t)).join('')} <b>${esc(a.name)}</b> ${esc(a.damage)}${a.effect ? `<br>${words(a.effect)}` : ''}</p>`).join('')}${s.text ? `<p>${words(s.text)}</p>` : ''}` : ''}<button class="btn" data-dgx>Close</button></div>`;
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-dgx]')) d.close(); }); d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal(); }
const LET = {G: 'Grass', R: 'Fire', W: 'Water', L: 'Lightning', P: 'Psychic', F: 'Fighting', D: 'Darkness', M: 'Metal', Y: 'Fairy', C: 'Colorless', N: 'Dragon'}, words = t => esc(t).replace(/\{([A-Z])\}/g, (m, c) => LET[c] || m);
document.addEventListener('click', e => {
  if (!here()) return; const el = e.target.closest('[data-dg]'); if (!el || el.disabled) return; const a = el.dataset.dg, k = el.dataset.k;
  if (a === 'retry'){ err = ''; drawn = ''; return show(); }
  if (!D) return;
  if (a === 'zoom') return zoom(k, el.dataset.n);
  if (a === 'go'){ const t = $('#dg-' + k); if (t) t.scrollIntoView({behavior: P.RM ? 'auto' : 'smooth', block: 'start'}); return; }
  if (a === 'use'){ const d = deckOf(el.dataset.d); return useDeck(d.type, d); }
  if (a === 'mix'){ location.hash = 'battle'; return S.quickMix(el.dataset.t); }
  const d = deckOf(at().slice(6)); if (!d) return; const w = work(d), s = stepsOf(d)[w.step];
  if (a === 'step'){ w.step = +el.dataset.i; keep(d); return redraw(true); }
  if (a === 'add'){ const o = box(d, w, s)[0], n = (o[k] || 0) + +el.dataset.by; if (n < 0 || (s !== 'energy' && n > capLeft(w, k))) return; if (n) o[k] = n; else delete o[k]; w.hand = null; keep(d); return redraw(); }
  if (a === 'fill'){ const [o, c] = box(d, w, s); for (const q of altsOf(d, s)) delete o[q[0]]; for (const q of inStep(d, s)) o[q] = c[q]; w.hand = null; keep(d); return redraw(); }
  if (a === 'fillall'){ w.cards = {...d.cards}; w.en = {...d.en}; w.hand = null; keep(d); return redraw(); }
  if (a === 'deal'){ const l = [...Object.entries(w.cards), ...Object.entries(w.en)].flatMap(([q, n]) => Array(n).fill(q)); for (let i = l.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } w.hand = l.slice(0, 7); return redraw(); }
  if (a === 'usemine' && !troubles(d, w).length) return useDeck(d.type, w);
});
let cssOn = false;
function css(){ if (cssOn) return; cssOn = true; const s = document.createElement('style'); s.textContent = `
.dg{max-width:920px;margin:0 auto;font-size:calc(16px*var(--ts));line-height:1.55}.dg p{margin:8px 0}.dg h2{font-size:24px;margin:22px 0 6px}.dg .tile h2{margin:0 0 8px}.dg h3{font-size:20px;margin:0 0 6px}.dg h4{font-size:calc(15px*var(--ts));margin:14px 0 4px}
.dg .tile{padding:18px;margin:0 0 16px;color:var(--ink)}.dg .tile b{display:inline;font:inherit;font-weight:800;color:inherit;margin:0}.dg section{scroll-margin-top:calc(var(--hh,56px) + 64px)}.dg ol,.dg ul{padding-left:22px;margin:8px 0}.dg li{margin:4px 0}
.dg .hint,.dg small{font-size:calc(14px*var(--ts))}.dg .tile .dg-h1{display:flex;align-items:center;justify-content:center;gap:10px;text-align:center;margin:0 0 2px;color:inherit}.dg .dg-lead{text-align:center;margin:0 auto 14px;max-width:620px}.dg .dg-sec{padding:12px 18px}.dg-top .dg-types,.dg-top .dg-bar{margin-bottom:0}.dg-stepbox h2:focus{outline:none}
.dg-types{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:0 0 16px}.dg-types a{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 14px;border-radius:99px;border:1px solid var(--line);background:var(--page);color:var(--ink);font-weight:700;text-decoration:none}.dg-types a[aria-current]{border-color:var(--tc);box-shadow:0 0 0 2px var(--tc)}
.dg-card{position:relative;display:block;width:100%;padding:0;border:0;background:none;cursor:zoom-in;border-radius:8px}.dg-card img{display:block;width:100%;aspect-ratio:63/88;object-fit:cover;border-radius:7px;box-shadow:0 2px 6px rgba(0,0,0,.25)}.dg .tile .dg-n{position:absolute;right:3px;bottom:3px;background:rgba(0,0,0,.88);color:#fff;font:800 calc(13px*var(--ts))/1.2 var(--f-mono);padding:2px 6px;border-radius:6px}
.dg-deck{display:grid;grid-template-columns:190px minmax(0,1fr);gap:20px;align-items:start}.dg-star.two{display:grid;grid-template-columns:1fr 1fr;gap:8px}.dg-tags{display:flex;flex-wrap:wrap;gap:6px}.dg-tags span{padding:3px 10px;border-radius:99px;background:var(--chip);font-size:calc(14px*var(--ts));font-weight:700}.dg-what{font-size:calc(17px*var(--ts));font-weight:700}
.dg-tip{border-left:4px solid var(--gold);padding:4px 0 4px 12px}.dg-acts{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 6px}.dg-acts .btn{min-height:44px;text-decoration:none}.dg summary{cursor:pointer;font-weight:700;padding:10px 0;min-height:44px}
.dg-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:8px}.dg-ens{display:flex;flex-wrap:wrap;gap:8px}.dg-en{display:inline-flex;align-items:center;gap:6px;font-weight:700}
.dg-steps{list-style:none;display:flex;gap:6px;overflow-x:auto;padding:4px!important;margin:0 0 10px!important}.dg-steps li{margin:0;flex:none}.dg-steps button{min-height:44px;padding:4px 14px 4px 6px;border-radius:99px;border:1px solid var(--line);background:var(--page);color:var(--ink);font:700 calc(14px*var(--ts)) var(--f-body);cursor:pointer}.dg-steps i{display:inline-grid;place-items:center;width:26px;height:26px;border-radius:50%;background:var(--chip);font-style:normal;margin-right:7px}.dg-steps small{color:var(--muted);font-weight:600}@media (min-width:641px){.dg-steps{flex-wrap:wrap;justify-content:center}}.dg-steps [aria-current]{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent)}
.dg-bar{position:relative;height:30px;border-radius:99px;background:var(--chip);overflow:hidden;margin:0 0 14px;scroll-margin-top:calc(var(--hh,56px) + 8px)}.dg-bar i{position:absolute;inset:0 auto 0 0;background:color-mix(in srgb,var(--good) 45%,var(--page));transition:width .25s}.dg .tile .dg-bar b{position:relative;display:grid;place-items:center;height:100%;font-weight:800;font-size:calc(14px*var(--ts));color:var(--ink)}
.dg-say{padding:10px 14px;border-radius:12px;background:var(--chip);font-weight:700}.dg-say.good{background:var(--good-bg)}.dg-say.warn{background:var(--part-bg)}
.dg .dg-rows,.dg .dg-kinds{list-style:none;padding:0;display:grid;gap:10px}.dg-row{display:grid;grid-template-columns:84px minmax(0,1fr) auto;gap:14px;align-items:center;border:1px solid var(--line);border-radius:14px;padding:10px;background:var(--page)}.dg-row.in{border-color:var(--good)}.dg-rt p{margin:3px 0}.dg-rt small{color:var(--muted);margin-left:6px}.dg .dg-coach{margin:0;font-weight:700}
.dg-num{display:flex;align-items:center;gap:4px}.dg-num button{width:44px;height:44px;border-radius:50%;border:1px solid var(--line);background:var(--chip);color:var(--ink);font:800 22px/1 var(--f-body);cursor:pointer}.dg-num button:disabled{opacity:.35;cursor:default}.dg-num output{min-width:30px;text-align:center;font-weight:800;font-size:calc(20px*var(--ts))}
.dg-epic{display:grid;place-items:center;aspect-ratio:63/88;border-radius:8px;background:color-mix(in srgb,var(--tc) 28%,var(--page));border:2px solid var(--tc);font-size:26px}.dg-next{justify-content:space-between}.dg-hand{display:grid;grid-template-columns:repeat(7,minmax(0,100px));gap:7px}.dg-bad{list-style:none;padding:0!important}.dg-bad li{margin:10px 0!important}
.dg-nav{position:sticky;top:calc(var(--hh,56px) + 4px);z-index:5;display:flex;gap:6px;overflow-x:auto;padding:8px;margin:0 0 14px;border-radius:16px;background:var(--page);border:1px solid var(--line);scrollbar-width:none}html.hdr-min .dg-nav{top:38px}.dg-nav::-webkit-scrollbar{display:none}.dg-nav button,.dg-jump button{flex:none;min-height:44px;padding:0 14px;border-radius:99px;border:1px solid var(--line);background:var(--page);color:var(--ink);font:700 calc(14px*var(--ts)) var(--f-body);cursor:pointer}.dg-jump{display:flex;flex-wrap:wrap;gap:6px}
.dg .dg-worth{list-style:none;padding:0}.dg .tile .dg-worth span{font-size:inherit;color:inherit;opacity:1}.dg-worth li{display:grid;grid-template-columns:auto minmax(0,1fr);gap:14px;padding:8px 0;border-bottom:1px solid var(--line)}
.dg-mat{display:grid;grid-template-columns:1fr 2.4fr 1fr;grid-template-areas:"pz ac dk" "pz bn dc";gap:8px;padding:12px;border-radius:16px;background:color-mix(in srgb,var(--good) 18%,var(--page));border:1px solid var(--line)}.dg-spot{display:grid;place-content:center;text-align:center;min-height:86px;border-radius:12px;border:2px dashed var(--line);background:var(--page);font-weight:800;padding:6px;line-height:1.25}.dg-spot small{font-weight:600}.pz{grid-area:pz}.ac{grid-area:ac;border:3px solid var(--accent)}.dk{grid-area:dk}.bn{grid-area:bn}.dc{grid-area:dc}
.dg-read{display:grid;grid-template-columns:230px minmax(0,1fr);gap:20px;align-items:start}.dg-chain,.dg-pics{display:flex;align-items:center;justify-content:center;gap:12px;margin:12px 0}.dg figure{margin:0;width:150px;min-width:0}.dg figcaption{text-align:center;font-size:calc(14px*var(--ts));margin-top:4px}.dg .tile .dg-chain figcaption b{display:block}.dg-chain>span,.dg-pics>span{font-size:28px;color:var(--muted)}
.dg-pics.join1{display:grid;grid-template-columns:200px;gap:4px}.dg-pics.join1 figure{width:200px}.dg-pics.join1 img{aspect-ratio:88/63}.dg-pics.join1 figure:first-child{display:flex;flex-direction:column-reverse}.dg-pics.join1 figure:first-child figcaption{margin:0 0 4px}.dg-cost{display:inline-flex;gap:3px;vertical-align:-3px;margin:0 3px}.dg-pics.join2{display:grid;grid-template-columns:repeat(2,130px);gap:6px}.dg-pics.join2 figure{width:130px}
.dg-kinds li{display:grid;grid-template-columns:84px minmax(0,1fr);gap:14px;align-items:center;margin:0!important}.dg-dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px 16px}.dg-dl dt{font-weight:800}.dg-dl dd{margin:0}
.dg-zoom{border:0;border-radius:18px;padding:16px;background:var(--page);color:var(--ink);max-width:min(760px,94vw);max-height:92vh;overflow:auto;font-size:calc(16px*var(--ts));line-height:1.5}.dg-zoom[open]{display:grid;grid-template-columns:minmax(0,330px) minmax(0,1fr);gap:18px}.dg-zoom img{width:100%;border-radius:14px}.dg-zoom::backdrop{background:rgba(8,12,24,.62)}
@media (max-width:640px){.dg .tile{padding:14px}.dg-deck{grid-template-columns:1fr;gap:12px}.dg-star{width:150px;margin:0 auto}.dg-star.two{width:220px}.dg-row{grid-template-columns:64px minmax(0,1fr);gap:8px 12px}.dg-num{grid-column:1/-1;justify-content:center;gap:14px}.dg-read{grid-template-columns:1fr}.dg-read>div{width:190px;margin:0 auto}.dg-hand{grid-template-columns:repeat(4,1fr)}.dg-mat{padding:8px;gap:6px}.dg-spot{font-size:calc(14px*var(--ts));min-height:74px}.dg-acts .btn{flex:1 1 auto;justify-content:center;text-align:center}.dg-zoom[open]{grid-template-columns:1fr}.dg-zoom img{width:min(100%,260px);margin:0 auto}.dg-chain{gap:6px}.dg-dl{grid-template-columns:1fr;gap:2px}.dg-dl dd{margin:0 0 8px}}
`; document.head.appendChild(s); }
window.PPBGuide = {show, reset: () => { drawn = ''; }};
if (here()) BT.render();
})();
