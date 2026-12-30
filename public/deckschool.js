/* Pikadex, v71: Deck School (/battle#decks), a hands-on tutorial on building a 60-card deck.
   Every win rate on the page comes from whole practice games in the Battle engine (simGame in public/battle.js), both sides played by
   the Rival at Hard. The big runs are made ahead by tools/build-deckschool.mjs (public/deckschool.json); the "play" buttons play new
   ones here, on the device. Deal buttons use one shuffle for both decks, so only the swapped cards differ.
   The Lab edits a copy of the saved full-rules deck and saves it only when asked. */
(() => {
'use strict';
const P = window.PPB, BT = window.PPBBattle; if (!P || !BT || !BT.school) return;
const {esc, realArtUrl, prefs} = P, S = BT.school, $ = s => document.querySelector(s);
let D = null, err = '', shown = false, runId = 0;
const st = {en: 'e8', hand: null, sw: {}, live: {}, lab: null, labRun: null, busy: '', note: '', q: '', adding: '', addErr: ''};

/* ---------- decks and games ---------- */
// {cards: {key: n}, en: {type: n}} <-> the engine's {list, energy}
const build = d => { const list = [], energy = []; for (const [k, n] of Object.entries(d.cards)){ const c = S.card(k); if (!c) throw new Error('no card data for ' + k); for (let i = 0; i < n; i++) list.push(c); }
  for (const [t, n] of Object.entries(d.en)) for (let i = 0; i < n; i++) energy.push(t); return {list, energy}; };
const sum = o => Object.values(o).reduce((a, b) => a + b, 0), size = d => sum(d.cards) + sum(d.en);
const blank = () => ({n: 0, w: 0, mull: 0, evo: 0, evoN: 0, late: 0, atk: 0, atkN: 0, dry: 0, bench: 0});
const addUp = (a, b) => { const o = {...blank(), ...(a || {})}; for (const k in o) o[k] += b[k] || 0; return o; };
// games number `from` to `to`: the same number always means the same rival and the same seed, whichever deck plays it
async function playGames(deck, rivals, from, to){
  const a = build(deck), R = rivals.map(build), o = blank();
  for (let i = from; i < to; i++){
    const r = await S.simGame(a, R[i % R.length], Math.imul(i + 1, 7919 * 31), Math.floor(i / R.length) % 2 === 0);
    if (r.crash) throw new Error(r.crash);
    o.n++; if (r.won === 'a') o.w++; else if (r.why === 'bench') o.bench++; if (r.mull) o.mull++;
    if (r.evo){ o.evo += r.evo; o.evoN++; } if (!r.evo || r.evo > 3) o.late++; if (r.atk){ o.atk += r.atk; o.atkN++; } o.dry += r.dry; }
  return o;
}
const win = r => 100 * r.w / r.n, one = x => x.toFixed(1);
const summary = r => ({games: r.n, win: +one(win(r)), mulligan: +one(100 * r.mull / r.n), firstEvolution: +(r.evo / r.evoN).toFixed(2), late: +one(100 * r.late / r.n), firstAttack: +(r.atk / r.atkN).toFixed(2), dryTurns: +(r.dry / r.n).toFixed(2), noPokemon: +one(100 * r.bench / r.n)});
// 95% margin on the difference between two win rates
const margin = (a, b) => { const v = r => { const p = r.w / r.n; return p * (1 - p) / r.n; }; return 196 * Math.sqrt(v(a) + v(b)); };
// chance of at least k of n copies in the first `seen` cards of 60
function atLeast(k, n, seen, tot = 60){ const lf = m => { let s = 0; for (let i = 2; i <= m; i++) s += Math.log(i); return s; }, C = (a, b) => b < 0 || b > a ? -Infinity : lf(a) - lf(b) - lf(a - b);
  let p = 0; for (let j = k; j <= Math.min(n, seen); j++) p += Math.exp(C(n, j) + C(tot - n, seen - j) - C(tot, seen)); return 100 * p; }
const pct = x => x > 0 && x < 1 ? 'under 1%' : x < 100 && x > 99 ? 'over 99%' : Math.round(x) + '%';

window.PPBSchool = {show, playGames, addUp, summary, build, atLeast};
if (window.PPB_SERVER) return;

/* ---------- lessons ---------- */
const ENS = [['e4', 4], ['e6', 6], ['e8', 8], ['e10', 10], ['base', 12], ['e14', 14], ['e16', 16], ['e18', 18], ['e20', 20]];
const SWAPS = [
  {id: 'split', t: 'Same 12 Energy, but two types', why: 'Not one Pokémon or Trainer changed. Half the Energy is now Water, and Charizard ex, Ninetales and Moltres all need Fire. Half your Energy cards can’t pay for the attack.', stat: r => [`First attack, on average`, `turn ${one(r.atk / r.atkN)}`],
    tip: 'Before you add a second type, check the Energy symbols beside the attacks you really use.'},
  {id: 'e8', t: 'Take out 4 Energy, add 4 cards that draw or search', why: 'More draw cards sounds safe, but with 8 Energy the deck spends more turns with nothing to attach.', stat: r => ['Turns with no Energy to attach (first 5)', one(r.dry / r.n)],
    tip: 'If you keep running out of Energy, add Energy before you add more draw.'},
  {id: 'nores', t: 'Swap 4 Professor’s Research for 4 healing cards', why: 'Healing feels useful, but it doesn’t find anything. Without the big draw, every other card arrives later.', stat: r => ['First attack, on average', `turn ${one(r.atk / r.atkN)}`],
    tip: 'Fill your draw Supporters first. Healing goes in with the space that’s left.'},
  {id: 'thin', t: 'Cut down to 3 Basic Pokémon', why: 'With so few Basics you often have to reshuffle your opening hand (a mulligan), and the Rival may draw an extra card for it. Lose your only Pokémon and the match is over, whatever the Prize count.', stat: r => ['Opening hands with no Basic', pct(100 * r.mull / r.n)],
    tip: 'Count your Basics. Eight gives you one in the opening hand about two times in three; ten to twelve is safer.'},
  {id: 'top', t: 'Turn the evolution line upside down (2-3-4)', why: 'Two Charmander and four Charizard ex looks stronger. But a Charizard ex in your hand does nothing until a Charmander has been in play for a turn.', stat: r => ['Lost by running out of Pokémon', pct(100 * r.bench / r.n)],
    tip: 'Build evolution lines like a pyramid: most copies at the bottom, such as 4-2-3 with Rare Candy or 4-3-2 without.'},
  {id: 'noub', t: 'Swap 4 Ultra Ball for 4 healing cards', why: 'Ultra Ball fetches any Pokémon, so evolutions turn up sooner with it. It also costs two cards from your hand, and the computer pays that price without much care, so look at the evolution number here more than the wins.', stat: r => ['Still not evolved by turn 3', pct(100 * r.late / r.n)],
    tip: 'Pay for Ultra Ball with the Energy you can’t use yet. That is the best cure for a hand full of Energy.'},
  {id: 'one', t: 'Change just 1 card: a Potion becomes an Energy', why: 'One card in 60 is a small nudge. You won’t feel it in one match, and even thousands of games barely show it. Several nudges in the same direction are what change a deck.', stat: r => ['Turns with no Energy to attach (first 5)', one(r.dry / r.n)],
    tip: 'Change one job at a time, two to four cards, then play a few matches before you change anything else.'}];
const cname = k => D.cards[k] ? D.cards[k].name : k;
function diff(a, b){ const out = [], inn = []; for (const k of new Set([...Object.keys(a.cards), ...Object.keys(b.cards)])){ const d = (b.cards[k] || 0) - (a.cards[k] || 0); if (d < 0) out.push([k, -d]); if (d > 0) inn.push([k, d]); }
  for (const t of new Set([...Object.keys(a.en), ...Object.keys(b.en)])){ const d = (b.en[t] || 0) - (a.en[t] || 0); if (d < 0) out.push(['en:' + t, -d]); if (d > 0) inn.push(['en:' + t, d]); } return {out, inn}; }
const cardImg = k => { if (k.startsWith('en:')){ const t = k.slice(3); return `<span class="bt-ecard" style="--tc:${S.color(t)}"><span class="bt-esym">${S.sym(t)}</span><b class="bt-ename">${esc(t)}</b></span>`; }
  const c = S.card(k); return `<img src="${realArtUrl(c.code, c.num, true)}" alt="${esc(c.s.name)}" loading="lazy" decoding="async" data-err="hide">`; };
const tile = (k, n, cls = '') => `<span class="ds-card ${cls}" title="${esc(k.startsWith('en:') ? k.slice(3) + ' Energy' : S.card(k).s.name)}">${cardImg(k)}${n > 1 ? `<b class="ds-n">×${n}</b>` : ''}</span>`;
const bar = (label, r, cls = '') => `<div class="ds-bar ${cls}"><span>${label}</span><i><u style="width:${win(r).toFixed(1)}%"></u></i><b>${Math.round(win(r))}%</b></div>`;
const jobs = d => { const o = {Pokémon: 0, 'Draw and search': 0, 'Other Trainers': 0, Energy: sum(d.en)}; for (const [k, n] of Object.entries(d.cards)){ const s = S.card(k).s; if (s.cat === 'Energy') o.Energy += n; else if (s.cat !== 'Trainer') o.Pokémon += n; else if (['draw', 'find', 'bench', 'candy'].includes(S.jobOf(s))) o['Draw and search'] += n; else o['Other Trainers'] += n; } return o; };
const basics = d => Object.entries(d.cards).reduce((n, [k, c]) => { const s = S.card(k).s; return n + (s.cat !== 'Trainer' && s.cat !== 'Energy' && S.isBasic(s) ? c : 0); }, 0);

// one shuffle for both decks: the shared cards keep their places and each swapped card takes the place of the one it replaced
function twoOrders(a, b){ const flat = d => [...Object.entries(d.cards).flatMap(([k, n]) => Array(n).fill(k)), ...Object.entries(d.en).flatMap(([t, n]) => Array(n).fill('en:' + t))];
  const A = flat(a), left = {}; for (const k of flat(b)) left[k] = (left[k] || 0) + 1;
  const B = A.map(k => left[k] ? (left[k]--, k) : null), rest = Object.entries(left).flatMap(([k, n]) => Array(n).fill(k)); for (let i = 0; i < B.length; i++) if (!B[i]) B[i] = rest.shift();
  const ix = A.map((_, i) => i); for (let i = ix.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [ix[i], ix[j]] = [ix[j], ix[i]]; }
  return ix.map(i => [A[i], B[i]]); }
const isMonKey = k => !k.startsWith('en:') && !['Trainer', 'Energy'].includes(S.card(k).s.cat), isBasicKey = k => isMonKey(k) && S.isBasic(S.card(k).s);
function dealHtml(cards, mark){ return `<div class="ds-hand">${cards.slice(0, 7).map((k, i) => tile(k, 1, mark && mark[i] ? 'new' : '')).join('')}</div><p class="ds-draws">Next three draws</p><div class="ds-hand draws">${cards.slice(7, 10).map((k, i) => tile(k, 1, mark && mark[i + 7] ? 'new' : '')).join('')}</div>`; }
function verdict(cards){ const e = cards.filter(k => k.startsWith('en:')).length, b = cards.slice(0, 7).filter(isBasicKey).length, evo = cards.some(k => isMonKey(k) && !isBasicKey(k));
  if (!b) return 'No Basic Pokémon in the first seven: this hand gets reshuffled, and the Rival may draw an extra card.';
  if (!e) return 'Not one Energy in ten cards. You can’t attack until one turns up.';
  if (e >= 4) return `${e} Energy in ten cards${evo ? '' : ' and no evolution'}. This is the hand you had: plenty of Energy, and only one can go on each turn.`;
  return `${e} Energy${evo ? ' and an evolution' : ', but no evolution yet'} in ten cards. ${evo ? 'A good start.' : 'You need a draw or search card to find it.'}`; }

function energyHtml(){
  const cur = ENS.find(x => x[0] === st.en), n = cur[1], r = D.decks[st.en].r, best = Math.max(...ENS.map(x => win(D.decks[x[0]].r)));
  return `<div class="ds-chart" role="group" aria-label="Pick an Energy count">${ENS.map(([id, k]) => { const w = win(D.decks[id].r); return `<button data-ds="en" data-k="${id}" aria-pressed="${id === st.en}" aria-label="${k} Energy: won ${Math.round(w)}%"><b>${Math.round(w)}%</b><i style="height:${(w / best * 100).toFixed(0)}%"></i><span>${k}</span></button>`; }).join('')}</div>
    <p class="ds-cap">Matches won with each number of Energy cards. Tap a bar.</p>
    <div class="ds-facts"><div><b>${pct(atLeast(1, n, 8))}</b><span>have an Energy by your first turn</span></div><div><b>${pct(atLeast(4, n, 10))}</b><span>get 4 or more Energy in the first 10 cards</span></div><div><b>${one(r.dry / r.n)}</b><span>of the first 5 turns have no Energy to attach</span></div></div>
    <div class="ds-acts"><button class="btn" data-ds="deal">🃏 Deal a hand with ${n} Energy</button></div>
    <div aria-live="polite">${st.hand ? `${dealHtml(st.hand)}<p class="ds-say">${verdict(st.hand)}</p>` : ''}</div>`;
}
function swapHtml(s){
  const a = D.decks.base, b = D.decks[s.id], d = diff(a, b), [lab, va] = s.stat(a.r), vb = s.stat(b.r)[1], deal = st.sw[s.id], L = st.live[s.id], dw = Math.round(win(b.r)) - Math.round(win(a.r)), close = Math.abs(win(b.r) - win(a.r)) < margin(a.r, b.r);
  return `<article class="ds-swap tile" id="ds-${s.id}"><h3>${esc(s.t)}</h3>
    <div class="ds-ch"><div><h4>Out</h4><div class="ds-mini">${d.out.map(([k, n]) => tile(k, n)).join('')}</div></div><span aria-hidden="true">→</span><div><h4>In</h4><div class="ds-mini">${d.inn.map(([k, n]) => tile(k, n)).join('')}</div></div></div>
    ${bar('Before', a.r)}${bar('After', b.r, close ? '' : dw < 0 ? 'down' : 'up')}
    <p class="ds-big">${close ? 'Too close to call' : `Wins ${Math.abs(dw)} ${dw < 0 ? 'fewer' : 'more'} in every 100 matches`}</p>
    <p class="ds-stat">${esc(lab)}: <b>${va}</b> before, <b>${vb}</b> after</p><p>${esc(s.why)}</p><p class="bt-ltip">💡 ${esc(s.tip)}</p>
    <div class="ds-acts"><button class="btn ghost" data-ds="swdeal" data-k="${s.id}">🃏 Deal both the same shuffle</button><button class="btn ghost" data-ds="swlive" data-k="${s.id}" ${st.busy ? 'disabled' : ''}>▶ Play 300 matches each</button></div>
    <div aria-live="polite">${st.busy === s.id ? `<p class="ds-prog" data-prog="1">Playing…</p>` : ''}${L ? `<div class="ds-live"><h4>Just played here: ${L.a.n} matches each</h4>${bar('Before', L.a)}${bar('After', L.b)}<p class="hint">A short run can be off by about ${Math.round(margin(L.a, L.b))} either way. Press again to add more.</p></div>` : ''}
    ${deal ? `<h4>Before</h4>${dealHtml(deal.map(x => x[0]), deal.map(x => x[0] !== x[1]))}<h4>After, same shuffle</h4>${dealHtml(deal.map(x => x[1]), deal.map(x => x[0] !== x[1]))}<p class="ds-say">${deal.some(x => x[0] !== x[1]) ? 'The outlined cards are the ones the swap changed.' : 'Same ten cards this time: the swapped cards were deeper in the deck. Deal again.'}</p>` : ''}</div></article>`;
}


const toPlain = d => { const cards = {}, en = {}; for (const x of d.list) cards[x.key] = (cards[x.key] || 0) + 1; for (const t of d.energy) en[t] = (en[t] || 0) + 1; return {cards, en}; };
function labStart(src){ const mine = src === 'mine' ? S.myDeck() : null, d = mine ? toPlain(mine) : {cards: {...D.decks.base.cards}, en: {...D.decks.base.en}};
  st.lab = {src: mine ? 'mine' : 'example', own: !!(mine && mine.own), type: mine ? mine.type : 'Fire', was: d, now: {cards: {...d.cards}, en: {...d.en}}}; st.labRun = null; }
const nameCount = (d, name) => Object.entries(d.cards).reduce((n, [k, c]) => n + (S.card(k).s.name === name ? c : 0), 0);
// The most copies of this card the deck may hold
function capOf(L, k){ const s = S.card(k).s; const most = ACE.has(s.name) ? 1 : 4; if (nameCount(L.now, s.name) >= most) return L.now.cards[k] || 0; if (L.own && s.cat !== 'Trainer' && s.cat !== 'Energy') return Math.max(S.owned(k), L.was.cards[k] || 0); return most; }
/* v74: Add a new Pokémon, Special Energy or type of Basic Energy. A card's attacks are read when it is picked. */
const ACE = new Set(['Legacy Energy', 'Neo Upper Energy', 'Enriching Energy']);   // ACE SPEC: one a deck
const MOST_FOUND = 12;
function foundHtml(){ const L = st.lab; if (!L || st.q.trim().length < 2) return ''; const all = S.finds(st.q, L.own);
  if (!all.length) return `<p class="hint">${L.own ? 'No Pokémon with that name in your binder (English cards only).' : 'No English Pokémon card with that name.'}</p>`;
  return `<ul class="ds-list">${all.slice(0, MOST_FOUND).map(x => { const n = L.now.cards[x.key] || 0, full = S.card(x.key) ? n >= capOf(L, x.key) : false;
    return `<li><span class="ds-th"><img src="${realArtUrl(x.code, x.num, true)}" alt="" loading="lazy" decoding="async" data-err="hide"></span><span class="ds-nm"><b>${esc(x.name)}</b><small>${esc(x.set)} · ${x.num}${L.own ? ` · you have ${x.copies}` : ''}${n ? ` · ${n} in the deck` : ''}</small></span><button class="btn ds-plus" data-ds="addmon" data-k="${esc(x.key)}" ${full || st.adding ? 'disabled' : ''} aria-label="Add ${esc(x.name)}, ${esc(x.set)} ${x.num}">${st.adding === x.key ? '…' : full ? 'Full' : 'Add'}</button></li>`; }).join('')}</ul>${all.length > MOST_FOUND ? `<p class="hint">${all.length - MOST_FOUND} more. Type more of the name to narrow it down.</p>` : ''}`; }
function putIn(L, k){ if ((L.now.cards[k] || 0) + 1 > capOf(L, k)) return; L.now.cards[k] = (L.now.cards[k] || 0) + 1; if (!(k in L.was.cards)) L.was.cards[k] = 0; st.labRun = null; st.note = ''; stop(); }
function labHtml(){
  const L = st.lab, mine = S.myDeck(); if (!L) return '';
  const tot = size(L.now), row = (k, n, img, name, sub, up) => `<li><span class="ds-th">${img}</span><span class="ds-nm"><b>${esc(name)}</b><small>${esc(sub)}</small></span><span class="ds-step"><button data-ds="lab" data-k="${esc(k)}" data-d="-1" ${n ? '' : 'disabled'} aria-label="One fewer ${esc(name)}">−</button><b>${n}</b><button data-ds="lab" data-k="${esc(k)}" data-d="1" ${up ? '' : 'disabled'} aria-label="One more ${esc(name)}">+</button></span></li>`;
  const keys = [...new Set([...Object.keys(L.was.cards), ...Object.keys(L.now.cards)])], grp = {mon: [], tr: []};
  for (const k of keys){ const c = S.card(k), n = L.now.cards[k] || 0, mon = !['Trainer', 'Energy'].includes(c.s.cat), job = S.jobOf(c.s); grp[mon ? 'mon' : 'tr'].push([mon ? (S.isBasic(c.s) ? 0 : /2/.test(c.s.stage || '') ? 2 : 1) : job, c.s.name, row(k, n, cardImg(k), c.s.name, mon ? (S.isBasic(c.s) ? 'Basic' : 'Evolves from ' + c.s.from) : c.s.cat === 'Energy' ? 'Special Energy' : (S.ROLE[job] || S.ROLE.other)[0], n < capOf(L, k))]); }
  const ls = l => l.sort((a, b) => String(a[0]).localeCompare(String(b[0])) || a[1].localeCompare(b[1])).map(x => x[2]).join('');
  const ens = [...new Set([...Object.keys(L.was.en), ...Object.keys(L.now.en)])].map(t => row('en:' + t, L.now.en[t] || 0, cardImg('en:' + t), t + ' Energy', 'Basic Energy, any number', true)).join('');
  const names = new Set(Object.entries(L.now.cards).filter(x => x[1] > 0).map(x => S.card(x[0]).s.name.toLowerCase())), miss = new Map();
  for (const k of keys) if (L.now.cards[k] > 0){ const c = S.card(k), w = S.needs(c.s, names); if (w) miss.set(c.s.name, w); }
  const enIn = new Set([...Object.keys(L.was.en), ...Object.keys(L.now.en)]), enMore = S.basicTypes.filter(t => !enIn.has(t));
  const inDeck = new Set(keys.map(k => S.card(k).s.name)), special = S.specials().filter(t => !inDeck.has(t.s.name)).sort((a, b) => a.s.name.localeCompare(b.s.name)), more = S.trainers().filter(t => !inDeck.has(t.s.name)).sort((a, b) => a.s.name.localeCompare(b.s.name));
  const j = jobs(L.now), en = j.Energy, bs = basics(L.now), d = diff(L.was, L.now), changed = d.out.length || d.inn.length, R = st.labRun, named = l => l.map(([k, n]) => `${n} ${k.startsWith('en:') ? k.slice(3) + ' Energy' : S.card(k).s.name}`).join(', ');
  const ok = tot === 60 && bs > 0, m = R && margin(R.a, R.b), dw = R && win(R.b) - win(R.a);
  return `<div class="bt-types" role="group" aria-label="Deck to work on"><button data-ds="labsrc" data-k="mine" aria-pressed="${L.src === 'mine'}" ${mine ? '' : 'disabled'}>📒 My deck</button><button data-ds="labsrc" data-k="example" aria-pressed="${L.src === 'example'}">🔥 Example deck</button></div>
    ${mine ? '' : '<p class="hint">You don’t have a full-rules deck yet. Build one on the Battle page and it shows up here.</p>'}
    <div class="ds-meter ${tot === 60 ? 'ok' : ''}" role="status"><b>${tot} of 60 cards</b><span>${tot === 60 ? (bs ? 'Ready to test' : 'Add at least one Basic Pokémon') : tot > 60 ? `Take out ${tot - 60}` : `Add ${60 - tot}`}</span></div>
    <div class="ds-facts"><div><b>${pct(atLeast(1, bs, 7))}</b><span>open with a Basic Pokémon (${bs} in the deck)</span></div><div><b>${pct(atLeast(1, en, 8))}</b><span>have an Energy by your first turn (${en} in the deck)</span></div><div><b>${pct(atLeast(4, en, 10))}</b><span>get 4 or more Energy in the first 10 cards</span></div></div>
    <h4>Pokémon (${j.Pokémon})</h4><ul class="ds-list">${ls(grp.mon)}</ul>
    ${[...miss].map(([a, b]) => `<p class="ds-need">⚠ ${esc(a)} evolves from ${esc(b)}, which isn’t in the deck. <button class="btn ghost" data-ds="findname" data-k="${esc(b)}">Find ${esc(b)}</button></p>`).join('')}
    <p class="ds-add"><label for="ds-find">Add a Pokémon</label><input id="ds-find" type="search" autocomplete="off" placeholder="${L.own ? 'Search your binder' : 'Search by name'}" value="${esc(st.q)}"></p>
    <div id="ds-found">${foundHtml()}</div><p class="ds-say" role="status">${esc(st.addErr)}</p><h4>Trainers and Special Energy (${sum(L.now.cards) - j.Pokémon})</h4><ul class="ds-list">${ls(grp.tr)}</ul>
    ${more.length ? `<p class="ds-add"><label for="ds-add">Add a Trainer</label><select id="ds-add"><option value="">Pick one…</option>${more.map(t => `<option value="${esc(t.key)}">${esc(t.s.name)} (${esc((S.ROLE[S.trKind(t.fx)] || S.ROLE.other)[0])})</option>`).join('')}</select></p>` : ''}
    ${special.length ? `<p class="ds-add"><label for="ds-addse">Add a Special Energy</label><select id="ds-addse"><option value="">Pick one…</option>${special.map(t => `<option value="${esc(t.key)}">${esc(t.s.name)}</option>`).join('')}</select></p>` : ''}
    <h4>Basic Energy (${sum(L.now.en)})</h4><ul class="ds-list">${ens}</ul>
    ${enMore.length ? `<p class="ds-add"><label for="ds-adden">Add another type</label><select id="ds-adden"><option value="">Pick one…</option>${enMore.map(t => `<option>${esc(t)}</option>`).join('')}</select></p>` : ''}
    <div class="ds-sum">${changed ? `<p><b>Out:</b> ${esc(named(d.out)) || 'nothing'}<br><b>In:</b> ${esc(named(d.inn)) || 'nothing'}</p>` : '<p>Use − and + to swap a few cards, then test the new deck against the old one.</p>'}
    <div class="ds-acts"><button class="btn big" data-ds="labtest" ${ok && changed && !st.busy ? '' : 'disabled'}>▶ Test it: 400 matches each</button><button class="btn" data-ds="labsave" ${ok && changed ? '' : 'disabled'}>Use this deck in Battle</button>${changed ? '<button class="btn ghost" data-ds="labreset">Undo changes</button>' : ''}${prefs.btFullOld ? '<button class="btn ghost" data-ds="labold">Put my earlier deck back</button>' : ''}</div>
    <div aria-live="polite">${st.note ? `<p class="ds-say">${esc(st.note)}</p>` : ''}${st.busy === 'lab' ? '<p class="ds-prog" data-prog="1">Playing…</p>' : ''}${R ? `<div class="ds-live"><h4>${R.a.n} matches each, against six rival decks</h4>${bar('Old deck', R.a)}${bar('New deck', R.b, Math.abs(dw) < m ? '' : dw > 0 ? 'up' : 'down')}<p class="ds-big">${Math.abs(dw) < m ? 'Too close to call' : dw > 0 ? 'The new deck wins more' : 'The old deck wins more'}</p><p class="ds-stat">First attack: turn <b>${R.a.atkN ? one(R.a.atk / R.a.atkN) : '–'}</b> before, <b>${R.b.atkN ? one(R.b.atk / R.b.atkN) : '–'}</b> after. Not evolved by turn 3: <b>${pct(100 * R.a.late / R.a.n)}</b> before, <b>${pct(100 * R.b.late / R.b.n)}</b> after.</p><p class="hint">Off by up to about ${Math.round(m)} either way. Test again to add more matches and narrow that down.</p></div>` : ''}</div></div>`;
}

/* ---------- the page ---------- */
const NAV = [['start', 'What’s in a deck'], ['energy', 'Is 8 enough?'], ['flood', 'Too much Energy'], ['swaps', 'Small changes'], ['lab', 'Your deck'], ['recipe', 'Checklist']];
function page(){
  const b = D.decks.base, j = jobs(b), e8 = D.decks.e8.r, wb = win(b.r), hi = win(D.decks.e16.r);
  return `<div class="ds"><h1 class="ds-h1">Deck School</h1><p class="sub ds-lead">Learn what each card is for, see what a few swaps do, then try it on your own deck.</p><p class="ds-lead">New to this? <a href="#howto">How to play</a> comes first, then <a href="#deck-fire">build a deck with the coach</a>. These lessons are for changing a deck you already have.</p>
  <nav class="ds-nav" aria-label="Lessons">${NAV.map(([k, t]) => `<button data-ds="go" data-k="${k}">${t}</button>`).join('')}</nav>
  <section class="tile" id="ds-start"><h2>What’s in a deck</h2><p>A deck is always 60 cards, with at most 4 of any name except Basic Energy. This is the example deck for every lesson. It has one plan: turn Charmander into Charizard ex, and attack. Its Ability, Infernal Reign, attaches up to 3 Fire Energy from the deck as it evolves.</p>
    <div class="ds-split">${Object.entries(j).map(([k, n], i) => `<span class="j${i}" style="flex:${n}"><b>${n}</b></span>`).join('')}</div><ul class="ds-key">${Object.entries(j).map(([k, n], i) => `<li class="j${i}"><b>${k}</b> ${['fight, and start the match', 'find the cards you need', 'move, rescue and heal', 'pay for attacks, one a turn'][i]}</li>`).join('')}</ul>
    <div class="ds-deck">${Object.entries(b.cards).map(([k, n]) => tile(k, n)).join('')}${Object.entries(b.en).map(([t, n]) => tile('en:' + t, n)).join('')}</div></section>
  <section class="tile" id="ds-energy"><h2>Is 8 Energy enough?</h2><p><b>Only when your cards fetch Energy for you.</b> With 8 Energy the example deck won ${Math.round(win(e8))}% of its matches. With 12 it won ${Math.round(wb)}%, and with 16 it won ${Math.round(hi)}%. From 10 up it hardly matters, because Charizard ex finds its own. Before Battle played that Ability, the same deck won 50% with 8, 60% with 12 and 64% with 16. New decks Battle builds hold 10 Basic Energy plus 2 to 4 Special Energy.</p><div id="ds-en">${energyHtml()}</div>
    <p class="hint">Tournament decks can run few Energy because their Trainers and Abilities fetch it. If nothing in your deck does, 12 to 16 is a fair middle. At 20, ${pct(atLeast(4, 20, 10))} of games start with 4 or more Energy in the first 10 cards.</p></section>
  <section class="tile" id="ds-flood"><h2>When the Energy comes first</h2><p>Sometimes the Energy arrives before the evolutions. With 10 Energy in the deck, only ${pct(atLeast(4, 10, 10))} of games put 4 or more in your first 10 cards. With 12 it’s ${pct(atLeast(4, 12, 10))}. So it’s mostly bad luck, and cutting Energy would cost you more matches than it saves.</p><p>What fixes it is finding your evolutions sooner. When a hand like that turns up:</p>
    <ol class="ds-do"><li><b>Attach one every turn</b>, even to a Benched Basic. Energy stays on when it evolves, so a Charmander with 2 Energy becomes a Charizard ex that can attack at once.</li><li><b>Pay for Ultra Ball with spare Energy.</b> It costs 2 cards and finds any Pokémon.</li><li><b>Attach first, then play Professor’s Research.</b> It discards your hand, so use what you can before you draw 7 new cards.</li><li><b>Don’t count discarded Energy as lost.</b> Super Rod and Energy Retrieval bring it back.</li><li><b>Keep Rare Candy</b> if you’re holding the Stage 2. It skips the middle step.</li></ol></section>
  <section id="ds-swaps"><div class="tile"><h2>Small changes, big results</h2><p>Each one starts from the example deck. Both versions played ${D.games.toLocaleString('en-US')} matches against the same six rival decks.</p></div>${SWAPS.map(s => `<div data-sw="${s.id}">${swapHtml(s)}</div>`).join('')}</section>
  <section class="tile" id="ds-lab"><h2>Try it on your deck</h2><p>Your saved deck doesn’t change until you press “Use this deck in Battle”.</p><div id="ds-labin">${labHtml()}</div></section>
  <section class="tile" id="ds-recipe"><h2>Checklist for a new deck</h2><ol class="ds-do"><li><b>Pick one main attacker</b> and build everything around it.</li><li><b>8 to 12 Basic Pokémon</b>, so you rarely reshuffle your opening hand.</li><li><b>Evolution lines like a pyramid:</b> 4-2-3 with 3 or 4 Rare Candy, or 4-3-2 without.</li><li><b>8 to 10 draw Supporters.</b> Start with 4 Professor’s Research.</li><li><b>8 to 10 search cards</b> such as Ultra Ball, Nest Ball and Buddy-Buddy Poffin.</li><li><b>12 to 16 Energy</b>, in one type if you can. About 10 is enough when your cards fetch Energy.</li><li><b>Fill what’s left</b> with switching, Boss’s Orders, recovery, then healing.</li><li><b>Test, then change 2 to 4 cards.</b></li></ol></section>
  <section class="tile"><p>About the numbers: these are real matches in the Battle engine, with the computer’s Hard player on both sides. You will play some hands better than it does, so trust the big gaps and ignore the small ones. The Energy tests swap Energy with draw, search, healing and switching cards to stay at 60.</p></section></div>`;
}
const here = () => P.view.name === 'battle' && P.view.sub === 'school';
async function load(){ if (D || load.on) return; load.on = true; err = '';
  try { const r = await fetch('/deckschool.json', {credentials: 'same-origin', cache: 'no-cache'}); if (!r.ok) throw new Error(r.status); const j = await r.json(); S.addCards(j.cards); D = j; }
  catch { err = 'The lessons didn’t load. Check your connection and try again.'; }
  load.on = false; if (here()){ shown = false; show(); } }
function show(){
  const m = $('#main'); if (shown && m.querySelector('.ds')) return; css();
  // opened by a tap (a new history entry) it starts at the top; Back and Forward are put in place by scrollkeep.js
  if (!m.dataset.school && !(history.state && typeof history.state.ppbY === 'number')) scrollTo(0, 0); m.dataset.school = 1;
  if (!D){ m.innerHTML = err ? `<h1>Deck School</h1><p class="bt-err">${esc(err)}</p><p><button class="btn" data-ds="retry">Try again</button></p>` : '<h1>Deck School</h1><p class="bt-load"><span class="spin"></span> Getting the lessons…</p>'; if (!err) load(); return; }
  runId++; st.busy = ''; st.note = ''; if (!st.lab || st.lab.src === 'mine' || S.myDeck()) { const keep = st.lab && diff(st.lab.was, st.lab.now); if (!keep || !(keep.out.length || keep.inn.length)) labStart(S.myDeck() ? 'mine' : 'example'); }
  m.innerHTML = page(); shown = true;
  if (!st.se){ st.se = true; S.loadSpecials().then(() => { const a = document.activeElement; if (here() && !(a && /^ds-/.test(a.id))) drawLab(); }, () => { st.se = false; }); }
}
const put = (sel, html) => { const el = $(sel); if (!el) return; const f = document.activeElement, q = f && el.contains(f) && f.dataset.ds ? `[data-ds="${f.dataset.ds}"]${f.dataset.k ? `[data-k="${CSS.escape(f.dataset.k)}"]` : ''}${f.dataset.d ? `[data-d="${f.dataset.d}"]` : ''}` : ''; el.innerHTML = html; if (q){ const n = el.querySelector(q); if (n && !n.disabled) n.focus({preventScroll: true}); } };
const drawLab = () => put('#ds-labin', labHtml()), drawSw = id => put(`[data-sw="${id}"]`, swapHtml(SWAPS.find(s => s.id === id)));
// play both decks a few games at a time, so the page keeps answering taps
async function duel(a, b, old, n, tag){
  const me = ++runId, from = old ? old.a.n : 0, base = 1e6; let A = old && old.a, B = old && old.b; st.busy = tag;
  for (let i = 0; i < n; i += 6){ const x = await playGames(a, D.rivals, base + from + i, base + from + Math.min(n, i + 6)), y = await playGames(b, D.rivals, base + from + i, base + from + Math.min(n, i + 6));
    if (me !== runId || !here()) { if (me === runId) st.busy = ''; return null; } A = addUp(A, x); B = addUp(B, y);
    const p = $('[data-prog]'); if (p) p.textContent = `Playing… ${Math.min(n, i + 6)} of ${n}`; await new Promise(r => setTimeout(r, 0)); }
  st.busy = ''; return {a: A, b: B};
}
document.addEventListener('change', e => { const id = e.target.id, k = e.target.value; if (!here() || !['ds-add', 'ds-addse', 'ds-adden'].includes(id) || !k) return; const L = st.lab;
  if (id === 'ds-adden'){ L.now.en[k] = 1; if (!(k in L.was.en)) L.was.en[k] = 0; st.labRun = null; stop(); st.note = ''; } else putIn(L, k);
  drawLab(); const el = $('#' + id); if (el) el.focus({preventScroll: true}); });
document.addEventListener('input', e => { if (!here() || e.target.id !== 'ds-find') return; st.q = e.target.value; st.addErr = ''; put('#ds-found', foundHtml()); });
async function addMon(k){ const L = st.lab; if (st.adding) return; st.adding = k; st.addErr = ''; put('#ds-found', foundHtml()); let why = '';
  try { why = await S.fetch(k); } catch { why = 'The card database didn’t answer. Try again in a minute.'; }
  st.adding = ''; if (L !== st.lab) { if (here()) put('#ds-found', foundHtml()); return; }
  st.addErr = why; if (!why) putIn(L, k); if (here()){ drawLab(); const b = $(`[data-ds="addmon"][data-k="${CSS.escape(k)}"]`); if (b && !b.disabled) b.focus({preventScroll: true}); } }
const stop = () => { if (st.busy === 'lab'){ runId++; st.busy = ''; } };
document.addEventListener('click', async e => {
  if (!here()) return; const el = e.target.closest('[data-ds]'); if (!el || el.disabled) return; const a = el.dataset.ds, k = el.dataset.k;
  if (a === 'retry'){ err = ''; shown = false; return show(); }
  if (a === 'go'){ const t = $('#ds-' + k); if (t) t.scrollIntoView({behavior: P.RM ? 'auto' : 'smooth', block: 'start'}); return; }
  if (a === 'en'){ st.en = k; st.hand = null; return put('#ds-en', energyHtml()); }
  if (a === 'deal'){ const d = D.decks[st.en]; st.hand = twoOrders(d, d).slice(0, 10).map(x => x[0]); return put('#ds-en', energyHtml()); }
  if (a === 'swdeal'){ st.sw[k] = twoOrders(D.decks.base, D.decks[k]).slice(0, 10); return drawSw(k); }
  try {
    if (a === 'swlive'){ st.busy = k; SWAPS.forEach(s => drawSw(s.id)); drawLab(); const r = await duel(D.decks.base, D.decks[k], st.live[k], 300, k); if (r) st.live[k] = r; if (here()){ SWAPS.forEach(s => drawSw(s.id)); drawLab(); } return; }
    if (a === 'labtest'){ st.busy = 'lab'; st.note = ''; SWAPS.forEach(s => drawSw(s.id)); drawLab(); const L = st.lab, r = await duel(L.was, L.now, st.labRun, 400, 'lab'); if (r) st.labRun = r; if (here()){ SWAPS.forEach(s => drawSw(s.id)); drawLab(); } return; }
  } catch (x){ st.busy = ''; try { P.errLog('deckSchool', {msg: String(x && x.message || x).slice(0, 200)}); } catch {} st.note = 'That test hit a problem and stopped.'; if (here()){ SWAPS.forEach(s => drawSw(s.id)); drawLab(); } return; }
  const L = st.lab;
  if (a === 'lab'){ const by = +el.dataset.d, o = k.startsWith('en:') ? L.now.en : L.now.cards, key = k.startsWith('en:') ? k.slice(3) : k, n = (o[key] || 0) + by; if (n < 0 || (by > 0 && o === L.now.cards && n > capOf(L, key))) return; o[key] = n; st.labRun = null; st.note = ''; stop(); return drawLab(); }
  if (a === 'addmon') return addMon(k);
  if (a === 'findname'){ st.q = k; st.addErr = ''; drawLab(); const i = $('#ds-find'); if (i){ i.focus({preventScroll: true}); i.scrollIntoView({behavior: P.RM ? 'auto' : 'smooth', block: 'center'}); } return; }
  if (a === 'labsrc'){ stop(); st.note = ''; st.addErr = ''; labStart(k); return drawLab(); }
  if (a === 'labreset'){ stop(); st.note = ''; labStart(L.src); return drawLab(); }
  if (a === 'labsave'){ const old = S.myDeck(); if (old) prefs.btFullOld = {type: old.type, ...toPlain(old), own: !!old.own, from: old.from, extra: old.extra || 0}; const d = build(clean(L.now)); S.useDeck({type: deckType(d.list, L.type), ...d, own: L.own, from: L.own && old ? old.from : undefined, extra: L.own && old ? old.extra || 0 : 0}); labStart('mine'); st.labRun = null; st.note = 'Saved. Battle will use this deck.'; return drawLab(); }
  if (a === 'labold'){ const o = prefs.btFullOld, cur = S.myDeck(); let d; try { d = build(o); } catch { st.note = 'That deck’s cards aren’t loaded on this device any more.'; return drawLab(); }
    prefs.btFullOld = cur ? {type: cur.type, ...toPlain(cur), own: !!cur.own, from: cur.from, extra: cur.extra || 0} : null; S.useDeck({type: o.type, ...d, own: o.own, from: o.from, extra: o.extra}); labStart('mine'); st.labRun = null; st.note = 'Your earlier deck is back.'; return drawLab(); }
});
// the deck's type changes only when none of its old type is left: then it is the type most of its Pokémon have
const deckType = (list, was) => { const n = {}; for (const x of list) for (const t of (x.s.types || [])) if (S.basicTypes.includes(t)) n[t] = (n[t] || 0) + 1; return n[was] ? was : (Object.entries(n).sort((a, b) => b[1] - a[1])[0] || [was])[0]; };
const clean = d => ({cards: Object.fromEntries(Object.entries(d.cards).filter(x => x[1] > 0)), en: Object.fromEntries(Object.entries(d.en).filter(x => x[1] > 0))});
let cssOn = false;
function css(){ if (cssOn) return; cssOn = true; const s = document.createElement('style'); s.textContent = `
.ds{max-width:920px;margin:0 auto;font-size:calc(16px*var(--ts));line-height:1.55}
/* The site makes every b in a tile big and green; here a b is only bold. */
.ds .tile b{display:inline;font:inherit;font-weight:800;color:inherit;margin:0}
.ds-h1{text-align:center;margin:8px 0 2px}.ds-lead{text-align:center;margin:0 auto 12px}
.ds section{scroll-margin-top:calc(var(--hh,56px) + 64px)}.ds section.tile,.ds section>.tile,.ds-swap{padding:18px;margin:0 0 16px;color:var(--ink)}
.ds h2{margin:0 0 8px;font-size:24px}.ds h3{margin:0 0 10px;font-size:20px}.ds h4{margin:16px 0 6px;font-size:calc(15px*var(--ts))}.ds p{margin:8px 0}
.ds .hint{font-size:calc(14px*var(--ts))}
.ds-nav{position:sticky;top:calc(var(--hh,56px) + 4px);z-index:5;display:flex;gap:6px;overflow-x:auto;padding:8px;margin:0 0 14px;border-radius:16px;background:var(--page);border:1px solid var(--line);scrollbar-width:none}
html.hdr-min .ds-nav{top:38px}html.hdr-min .ds section{scroll-margin-top:108px}.ds-nav::-webkit-scrollbar{display:none}
.ds-nav button{flex:none;min-height:40px;padding:0 14px;border-radius:99px;border:1px solid var(--line);background:var(--page);color:var(--ink);font:700 calc(14px*var(--ts)) var(--f-body);cursor:pointer}
.ds-card{position:relative;display:block;min-width:0}.ds-card img{width:100%;aspect-ratio:63/88;object-fit:cover;border-radius:6px;display:block;box-shadow:0 2px 6px rgba(0,0,0,.25)}.ds-card .bt-ecard{border-width:2px}.ds .ds-card .bt-esym{font-size:22px}.ds .ds-card .bt-ename{display:none}
.ds .tile .ds-card .ds-n{position:absolute;right:3px;bottom:3px;background:rgba(0,0,0,.88);color:#fff;font:800 calc(13px*var(--ts))/1.2 var(--f-mono);padding:2px 6px;border-radius:6px}
.ds-card.new{outline:3px solid var(--accent);outline-offset:2px;border-radius:6px}
.ds-deck{display:grid;grid-template-columns:repeat(auto-fill,minmax(68px,1fr));gap:8px;margin-top:14px}
.ds-hand{display:grid;grid-template-columns:repeat(7,minmax(0,84px));gap:7px;margin:8px 0}.ds-hand.draws{opacity:.92}.ds-draws{font-size:calc(14px*var(--ts));color:var(--muted);margin:10px 0 0!important}
.ds-split{display:flex;gap:3px;height:42px;margin:12px 0 8px}.ds-split span{display:grid;place-items:center;border-radius:8px;color:#fff;font-size:calc(16px*var(--ts));background:var(--jc)}.ds .tile .ds-split b{color:#fff}
.ds .j0{--jc:#2458b8}.ds .j1{--jc:#7a3fa8}.ds .j2{--jc:#56606f}.ds .j3{--jc:#b5400f}
.ds-key{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:4px 14px}.ds-key li{display:flex;gap:7px;align-items:baseline;line-height:1.4}.ds .tile .ds-key b{flex:none}.ds-key li::before{content:"";flex:none;width:12px;height:12px;border-radius:4px;background:var(--jc)}
.ds-chart{display:grid;grid-template-columns:repeat(9,1fr);gap:5px;height:210px;margin:14px 0 4px}
.ds-chart button{display:grid;grid-template-rows:auto 1fr auto;justify-items:center;gap:4px;border:0;background:none;color:var(--ink);padding:0;cursor:pointer;min-width:0;font:inherit}
.ds .tile .ds-chart b{font-size:calc(13px*var(--ts))}.ds-chart i{align-self:end;width:100%;border-radius:7px 7px 3px 3px;background:color-mix(in srgb,var(--accent) 38%,var(--page))}.ds-chart button[aria-pressed="true"] i{background:var(--accent)}
.ds-chart span{font-weight:800;width:100%;text-align:center;border-radius:8px;padding:3px 0}.ds-chart button[aria-pressed="true"] span{background:var(--ink);color:var(--page)}
.ds-cap{text-align:center;font-size:calc(14px*var(--ts));color:var(--muted)}
.ds-facts{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:14px 0}.ds-facts div{border:1px solid var(--line);border-radius:14px;padding:10px 12px;background:var(--page)}.ds .tile .ds-facts b{display:block;font-size:24px;line-height:1.2}.ds-facts span{font-size:calc(14px*var(--ts));color:var(--ink)}
.ds-acts{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 4px}.ds-acts .btn{min-height:44px}
.ds-say{font-weight:700}.ds-do{padding-left:24px;margin:8px 0}.ds-do li{margin:9px 0}
.ds-ch{display:grid;grid-template-columns:1fr auto 1fr;gap:12px;align-items:center;margin-bottom:12px}.ds-ch>span{font-size:26px}.ds-ch h4{margin:0 0 6px}.ds-mini{display:flex;flex-wrap:wrap;gap:7px}.ds-mini .ds-card{width:62px}
.ds-bar{display:grid;grid-template-columns:76px 1fr 48px;gap:10px;align-items:center;margin:7px 0}.ds-bar i{height:18px;border-radius:99px;background:color-mix(in srgb,var(--ink) 13%,transparent);overflow:hidden}.ds-bar u{display:block;height:100%;border-radius:99px;background:#5f79a8}.ds-bar.down u{background:#cf4a2c}.ds-bar.up u{background:#2f9a57}.ds .tile .ds-bar b{text-align:right}
.ds-big{font:800 22px/1.25 var(--f-display);margin:12px 0 4px!important}.ds-live{border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin:12px 0;background:var(--page)}.ds-live h4{margin-top:0}
.ds-meter{display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 12px;padding:12px 14px;border-radius:14px;border:2px solid #cf4a2c;background:var(--page);font-size:calc(17px*var(--ts))}.ds-meter.ok{border-color:#2f9a57}
.ds-list{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:6px 16px}.ds-list li{display:flex;align-items:center;gap:10px;border-bottom:1px solid var(--line);padding:6px 0;min-width:0}
.ds-th{width:38px;flex:none}.ds-th img{width:100%;aspect-ratio:63/88;border-radius:4px;display:block}.ds .ds-th .bt-esym{font-size:calc(16px*var(--ts))}.ds .ds-th .bt-ename{display:none}.ds .ds-th .bt-ecard{border-width:1px}
.ds-nm{flex:1;min-width:0;line-height:1.3}.ds .tile .ds-nm b{display:block}.ds-nm small{font-size:calc(13px*var(--ts));color:var(--muted)}
.ds-step{display:flex;align-items:center;gap:4px;flex:none}.ds .tile .ds-step b{min-width:24px;text-align:center}.ds-step button{width:44px;height:44px;border-radius:12px;border:1px solid var(--line);background:var(--page);color:var(--ink);font-size:22px;font-weight:700;cursor:pointer}.ds-step button:disabled{opacity:.35}
.ds-add input{min-height:44px;flex:1 1 200px;min-width:0;max-width:420px;font-size:calc(16px*var(--ts));border-radius:12px;border:1px solid var(--line);background:var(--page);color:var(--ink);padding:0 12px}.ds-plus{flex:none;min-width:64px;min-height:44px;justify-content:center}.ds-need{border-left:4px solid #c98a00;padding:4px 0 4px 10px}.ds-need .btn{min-height:44px}
.ds-add{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.ds-add label{font-weight:700}.ds-add select{min-height:44px;font-size:calc(16px*var(--ts));max-width:100%;border-radius:12px;border:1px solid var(--line);background:var(--page);color:var(--ink);padding:0 10px}

@media (max-width:640px){.ds section.tile,.ds section>.tile,.ds-swap{padding:14px}.ds-hand{gap:4px}.ds-facts{gap:6px}.ds-facts div{padding:8px}.ds .tile .ds-facts b{font-size:20px}.ds-facts span{display:block;line-height:1.3;font-size:calc(13px*var(--ts))}.ds-chart{gap:3px;height:180px}.ds-mini .ds-card{width:50px}.ds-acts .btn{flex:1 1 100%;justify-content:center}.ds-list{grid-template-columns:1fr}}
`; document.head.appendChild(s); }
if (here()) BT.render();
})();
