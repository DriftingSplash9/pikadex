/* built by tools/pages/build.mjs from pages/packs.js + pages/packs-boot.js: edit those, not this file. Runs after /p/core.js. */
/* ===== pages/packs.js ===== */

/* ---------- pack game (play money only; never changes the collection) ---------- */
const game = Object.assign({price:12, lo:2, hi:15, odds:[75,20,5], mode:'random', buyback:85, n:1000, size:9, energy:true, sim:null, last:null, pulls:[], wallet:100, ret:90, myN:1}, prefs.game || {});
game.sim = null; game.last = null; game.pulls = [];
// v12: Chalk drawings of Charizard (left, turned to face right) and Lucario (right) squaring off across the playmat,
// made from the site's own sprites with an SVG chalk filter; only where the screen has room beside the table.
// v19.4: drawn as smooth glowing outlines (filter #neon), Charizard in ember gold, Lucario in aura blue
function opChalk(el){ if (!SPR) wantChalk(); if (!SPR || !SPR[6] || !SPR[448] || el.querySelector('.chalk')) return;
  if (!document.getElementById('chalkfx')) document.body.insertAdjacentHTML('beforeend', `<svg id="chalkfx" width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="chalk" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">
    <feGaussianBlur in="SourceAlpha" stdDeviation="1.6" result="b"/><feComponentTransfer in="b" result="sil"><feFuncA type="linear" slope="8" intercept="-3.5"/></feComponentTransfer>
    <feMorphology in="sil" operator="dilate" radius="2.2" result="d"/><feComposite in="d" in2="sil" operator="out" result="ring"/>
    <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -2 -2 -2 1 .1" result="ink"/>
    <feGaussianBlur in="ink" stdDeviation="0.9" result="inkb"/><feComponentTransfer in="inkb" result="lines"><feFuncA type="linear" slope="4" intercept="-1.6"/></feComponentTransfer>
    <feMerge result="all"><feMergeNode in="ring"/><feMergeNode in="lines"/></feMerge>
    <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="4" result="wob"/><feDisplacementMap in="all" in2="wob" scale="3.5" xChannelSelector="R" yChannelSelector="G" result="wobbly"/>
    <feTurbulence type="fractalNoise" baseFrequency="1.3" numOctaves="1" seed="9" result="grain"/><feColorMatrix in="grain" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -1.3 1.45" result="grainA"/>
    <feComposite in="wobbly" in2="grainA" operator="in" result="gr"/><feFlood flood-color="#f4fff6"/><feComposite in2="gr" operator="in"/></filter>
    <filter id="neon" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
    <feGaussianBlur in="SourceAlpha" stdDeviation="5" result="b"/><feComponentTransfer in="b" result="sil"><feFuncA type="linear" slope="12" intercept="-5.5"/></feComponentTransfer>
    <feMorphology in="sil" operator="dilate" radius="2.5" result="d"/><feComposite in="d" in2="sil" operator="out" result="ring"/>
    <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -2 -2 -2 1 .1" result="ink"/>
    <feGaussianBlur in="ink" stdDeviation="1.5" result="inkb"/><feComponentTransfer in="inkb" result="lines"><feFuncA type="linear" slope="5" intercept="-1.7"/></feComponentTransfer>
    <feComposite in="lines" in2="sil" operator="in" result="lines2"/>
    <feComponentTransfer in="sil" result="fill"><feFuncA type="linear" slope=".1"/></feComponentTransfer>
    <feMerge result="all"><feMergeNode in="fill"/><feMergeNode in="ring"/><feMergeNode in="lines2"/></feMerge>
    <feFlood flood-color="#ffffff"/><feComposite in2="all" operator="in"/></filter></svg>`);
  el.insertAdjacentHTML('afterbegin', `<div class="chalk" aria-hidden="true"><img class="ch-l" src="${SPR[6]}" alt=""><img class="ch-r" src="${SPR[448]}" alt=""></div>`); }
function saveGame(){ const {price,lo,hi,odds,mode,buyback,n,wallet,size,energy,ret,myN,view} = game; prefs.game = {price,lo,hi,odds,mode,buyback,n,wallet,size,energy,ret,myN,view}; savePrefs(); opBal(); }
function gamePool(){
  const all = [], tiers = [[],[],[]];
  for (const code of ORDER){ const o = owned[code]; if (!o || !o.c) continue;
    for (const num in o.c){ const c = cardOf(code, +num); if (!c) continue;
      for (const f in o.c[num]){ const k = +o.c[num][f] || 0; if (!k) continue; const v = priceOf(c,f) ?? c.reg; if (v == null) continue;
        const e = {code, num:+num, f, v}; const t = v >= game.hi ? 2 : v >= game.lo ? 1 : 0;
        for (let i = 0; i < k; i++){ const ei = {...e}; all.push(ei); tiers[t].push(ei); } } } }
  return {all, tiers};
}
const meanV = a => a.length ? a.reduce((n,e) => n + e.v, 0) / a.length : 0;
function gameOdds(pool){ // tier odds, renormalised over tiers that have cards
  if (game.mode === 'random') return pool.tiers.map(t => pool.all.length ? t.length / pool.all.length : 0);
  const w = game.odds.map((p,i) => pool.tiers[i].length ? Math.max(0,+p||0) : 0), s = w.reduce((a,b) => a+b, 0);
  return w.map(x => s ? x / s : 0);
}
function gameEV(pool){ const p = gameOdds(pool); return p.reduce((n,pi,i) => n + pi * meanV(pool.tiers[i]), 0); }
function drawPack(pool){ // `size` different copies (no repeats inside one pack), best first
  const out = [], used = new Set(), size = Math.max(1, Math.min(30, Math.round(game.size) || 1));
  for (let i = 0, tries = 0; out.length < size && tries < size * 50; tries++){ const e = drawOne(pool); if (used.has(e) && pool.all.length > size) continue; used.add(e); out.push(e); }
  return out.sort((a,b) => b.v - a.v);
}
const packV = pk => pk.reduce((n,e) => n + e.v, 0);
function drawOne(pool){
  const p = gameOdds(pool); let r = Math.random(), t = 0;
  for (; t < 2; t++){ if (r < p[t]) break; r -= p[t]; }
  if (!pool.tiers[t].length) t = [2,1,0].find(i => pool.tiers[i].length);
  const L = pool.tiers[t]; return L[Math.floor(Math.random() * L.length)];
}
function runSim(){
  const pool = gamePool(); if (!pool.all.length) return;
  const n = game.n, vals = []; let best = null;
  for (let i = 0; i < n; i++){ const pk = drawPack(pool), v = packV(pk); vals.push(v); if (!best || pk[0].v > best.v) best = pk[0]; }
  const avg = vals.reduce((a,b) => a+b, 0) / n, wins = vals.filter(v => v > game.price).length;
  const sorted = vals.slice().sort((a,b) => a-b);
  game.sim = {n, avg, wins, best, median: sorted[Math.floor(n/2)], total: vals.reduce((a,b) => a+b, 0)};
  renderGame();
}
// v11: a small foil badge, so holos and reverse holos are easy to spot in packs and in the virtual binder
const FIN_BADGE = {H:'HOLO', RH:'REVERSE HOLO', '1st':'1ST EDITION', PB:'POKÉ BALL', MB:'MASTER BALL', ES:'ENERGY FOIL', FB:'FRIEND BALL', LB:'LOVE BALL', QB:'QUICK BALL', DB:'DUSK BALL', TR:'ROCKET FOIL'};
const FIN_SHORT = {H:'HOLO', RH:'REV', '1st':'1ST', ES:'FOIL', TR:'FOIL'};
const isFoil = f => !!FIN_BADGE[f];
function faceHtml(code, num, f, small){
  const s = SETS[code], c = cardOf(code,num), ph = photos[code + '-' + num];
  const label = {...FIN_LABEL, FA:'Full art', GD:'Gold'};
  return `<div class="gen"><div class="gn">${esc(c.name)}</div><div class="art">${artHtml(c)}</div><div class="fin">${esc(label[f] || f)}</div><div class="meta"><span>${esc(s.name)}</span><span>${numLabel(s,c)}</span></div></div>` + (ph ? `<img class="face" src="/_blob/${esc(ph.asset)}" alt="">` : '') + realArt(code, num, small);
}
function openPack(){
  const pool = gamePool(); if (!pool.all.length) return;
  if (game.wallet < game.price){ game.msg = 'Not enough play money. Tap “Reset play money” to start again.'; return renderGame(); }
  game.wallet = +(game.wallet - game.price).toFixed(2);
  const pk = drawPack(pool); game.last = {...pk[0], pack:pk, v:packV(pk), done:false}; game.msg = ''; saveGame(); renderGame(); showOpening(pk);
}
function settle(sell){
  const l = game.last; if (!l || l.done) return;
  l.done = true; l.sold = sell;
  if (sell) game.wallet = +(game.wallet + l.v * game.buyback / 100).toFixed(2);
  game.pulls.unshift({...l}); game.pulls = game.pulls.slice(0, 30); saveGame(); renderGame();
}
/* v51. My-cards packs now play like the Fantasy packs:
   the same game money (vstate.wallet) and daily prize, kept cards go into the virtual binder, good pulls can be graded. Three packs,
   each priced from what it holds at the return you pick, so nothing needs setting; the setup Pikadex only tweaks it. */
const MY_PACKS = [
  {id:'azure', name:'Azure Pack', word:'AZURE', odds:[78,18,4], blurb:'Mostly your everyday cards, now and then a high one'},
  {id:'verdant', name:'Verdant Pack', word:'VERDANT', odds:[60,30,10], blurb:'More mid cards, a better shot at a high one'},
  {id:'crimson', name:'Crimson Pack', word:'CRIMSON', odds:[40,35,25], blurb:'The big one: a high card in about every fourth slot'}];
const myOdds = (pool, odds) => { const w = odds.map((x, i) => pool.tiers[i].length ? x : 0), t = w.reduce((a, b) => a + b, 0); return w.map(x => t ? x / t : 0); };
const myEV = (pool, mp) => myOdds(pool, mp.odds).reduce((n, pi, i) => n + pi * meanV(pool.tiers[i]), 0) * mySize();
const mySize = () => Math.max(1, Math.min(15, Math.round(game.size) || 1));
const myRet = () => Math.max(50, Math.min(150, +game.ret || 90));
const myPrice = (pool, mp) => { const v = myEV(pool, mp) / (myRet() / 100); return v >= 10 ? Math.round(v) : Math.max(.5, Math.round(v * 2) / 2); };
const myMax = () => matchMedia('(pointer:coarse), (max-width:820px)').matches ? 2 : 3;   // v29.5's phone limit: two boards on a phone
function myPack(pool, mp){ const p = myOdds(pool, mp.odds), out = [], used = new Set(), size = mySize();
  for (let tries = 0; out.length < size && tries < size * 60; tries++){ let r = Math.random(), t = 0; for (; t < 2; t++){ if (r < p[t]) break; r -= p[t]; }
    if (!pool.tiers[t].length) t = [2,1,0].find(k => pool.tiers[k].length); const L = pool.tiers[t], e = L[Math.floor(Math.random() * L.length)];
    if (used.has(e) && pool.all.length > size) continue; used.add(e); out.push({code:e.code, num:e.num, f:e.f, v:e.v}); }
  return out; }
function buyMine(id){
  const mp = MY_PACKS.find(x => x.id === id), pool = gamePool(); if (!mp || !pool.all.length) return;
  if (!db || !vstateLoaded){ fp.msg = 'Your game wallet isn’t reachable in this view. Reload the page to try again.'; return renderGame(); }
  const n = Math.max(1, Math.min(myMax(), +game.myN || 1)), each = myPrice(pool, mp), cost = +(each * n).toFixed(2);
  if (vstate.wallet < cost){ fp.msg = `Not enough game money for ${n === 1 ? 'that pack' : n + ' packs'}. Claim your daily prize for more.`; return renderGame(); }
  const packs = Array.from({length:n}, () => myPack(pool, mp)).filter(p => p.length); if (!packs.length) return;
  vstate.wallet = +(vstate.wallet - cost).toFixed(2); vstate.opened += packs.length; vstate.spent = +(vstate.spent + cost).toFixed(2); saveVState(); fp.msg = '';
  const rest = packs.slice(1);
  showOpening(packs[0], {tier:mp.id + ' myp', title:mp.name, price:each, energy:false, sellRate:game.buyback, keepLabel:'Add all to my Virtual Collections', isNew: vbIsNew, special:true,
    morePrice:+(each * rest.length).toFixed(2), more(){ return rest.length ? rest : null; },
    settle(sell, total){ const all = packs.flat();
      if (sell){ vstate.wallet = +(vstate.wallet + total * game.buyback / 100).toFixed(2); vstate.sold = +(vstate.sold + total * game.buyback / 100).toFixed(2); }
      else { addToVB(all.filter(e => !e.slab && !e.graded)); vstate.won = +(vstate.won + total).toFixed(2); }
      fp.recent.unshift({tier: mp.name + (packs.length > 1 ? ' ×' + packs.length : ''), total, sold:sell, best: all.slice().sort((a,b) => b.v - a.v)[0]}); fp.recent = fp.recent.slice(0, 12); saveVState(); },
    canAgain: () => vstate.wallet >= cost, again(){ closeOpening(false, true); buyMine(mp.id); }});
  if (rest.length) addMorePacks();   // the 2nd and 3rd pack join before the tear, as with the Fantasy packs' offer
}
function myPackArt(mp){ return `<div class="shop-pk myp t-${mp.id}" aria-hidden="true"><div class="spk-in"><div class="spk-crimp"></div><div class="myp-metal"></div><div class="spk-ball">${PK_BALL}</div><div class="myp-crest">✦</div><div class="spk-brand">MY BINDER</div><div class="spk-word myp-logo">PIKADEX</div><div class="myp-sub">${esc(mp.word)}</div><div class="myp-motes">${Array.from({length:7}, (_, i) => `<i style="left:${10 + (i * 37) % 80}%;top:${18 + (i * 29) % 70}%;animation-delay:${(i * .53 % 3).toFixed(2)}s"></i>`).join('')}</div><div class="spk-foil"></div><div class="spk-crimp b"></div></div></div>`; }
function renderPractice(){
  const pool = gamePool(), size = mySize(), ret = myRet(), N = Math.max(1, Math.min(myMax(), +game.myN || 1)), {n:vbn, v:vbv} = vbCount();
  const tierName = ['Low', 'Mid', 'High'], range = [`under ${money(game.lo)}`, `${money(game.lo)} – ${money(game.hi)}`, `${money(game.hi)}+`];
  const row = (lbl, key, attrs, val) => `<label class="myd-row"><span>${lbl}</span><input type="number" data-g="${key}" ${attrs} value="${val}"></label>`;
  const spark = n => Array.from({length:n}, (_, i) => `<i style="left:${6 + (i * 37) % 88}%;top:${6 + (i * 53) % 84}%;animation-delay:${(i * .41 % 2.6).toFixed(2)}s"></i>`).join('');
  const dex = `<div class="dexwrap"><section class="dexdev has-bar mydex" aria-label="Pack setup">
    <div class="dx-half dx-l">
      <div class="dx-top"><span class="dx-lens" aria-hidden="true"></span><span class="dx-led r" aria-hidden="true"></span><span class="dx-led y" aria-hidden="true"></span><span class="dx-led g" aria-hidden="true"></span>
        <div class="seg srcseg" role="group" aria-label="How many packs at once">${[1,2,3].map(k => `<button data-myn="${k}" aria-pressed="${N === k}" ${k > myMax() ? 'disabled title="Three at once is for a computer screen"' : ''}>${k} pack${k > 1 ? 's' : ''}</button>`).join('')}</div></div>
      <div class="dx-lcd myd-form">${DXLF}<div class="dx-cl">Pack setup</div>
        ${row('Cards in a pack', 'size', 'min="1" max="15" step="1"', size)}
        ${row('Player gets back %', 'ret', 'min="50" max="150" step="5"', ret)}
        ${row('Sell-back rate %', 'buyback', 'min="0" max="100" step="5"', game.buyback)}
        ${row('Low cards end at $', 'lo', 'min="0" step="0.5"', game.lo)}
        ${row('High cards start at $', 'hi', 'min="0" step="1"', game.hi)}
        <div class="dx-cs">Pack prices follow these: a pack costs what its cards are worth on average, divided by the “gets back” %. 90% is about what real packs give.</div></div>
    </div>
    <div class="dx-hinge" aria-hidden="true"></div>
    <div class="dx-half dx-r"><div class="dx-dash">
      <div class="dx-lcd">${DXLF}<div class="dx-cl">Your cards</div>${[0,1,2].map(i => `<div class="dx-kv"><span>${tierName[i]} <small>${range[i]}</small></span><b>${pool.tiers[i].length.toLocaleString()} · avg ${money(meanV(pool.tiers[i]))}</b></div>`).join('')}
        <div class="dx-cs">Every copy you own goes in the draw. Your real collection never changes.</div></div>
      <div class="dx-lcd">${DXLF}<div class="dx-cl">Pack prices</div>${MY_PACKS.map(mp => `<div class="dx-kv"><span>${esc(mp.name)}</span><b>${pool.all.length ? money(myPrice(pool, mp)) : '–'} <small>avg ${money(myEV(pool, mp))}</small></b></div>`).join('')}
        <div class="dx-cs">${size} card${size === 1 ? '' : 's'} a pack · ${N} at once</div></div>
    </div></div></section></div>`;
  return `<div class="pg-bar tile"><div class="pg-money"><span class="lbl">Game money</span><b>${vstateLoaded ? money(vstate.wallet) : '…'}</b><small>shared with the Fantasy packs · ${(vstate.opened || 0).toLocaleString()} packs opened</small></div>
      ${chipHtml()}
      <a class="pg-vb" href="#vbinder"><span class="vbj-ic" aria-hidden="true">📒</span><span><b>Virtual Collections</b><small>${vbn.toLocaleString()} cards · ${money(vbv)}</small></span><span class="vbj-go" aria-hidden="true">›</span></a></div>
    ${fp.msg ? `<div class="note">${esc(fp.msg)}</div>` : ''}
    ${!pool.all.length ? '<p class="note">No priced cards in your collection yet, so there is nothing to put in a pack.</p>' : ''}
    ${dex}
    <div class="pg-shelf myshelf">${MY_PACKS.map((mp, i) => { const each = pool.all.length ? myPrice(pool, mp) : 0, cost = each * N, ok = pool.all.length && vstateLoaded && vstate.wallet >= cost;
      return `<button type="button" class="pg-pack lv${i + 2} myp-card t-${mp.id}" data-mybuy="${mp.id}" ${ok ? '' : 'disabled'} aria-label="Open ${N === 1 ? 'a ' + esc(mp.name) : N + ' ' + esc(mp.name) + 's'} for ${money(cost)}">
        <div class="pg-stage" aria-hidden="true"><div class="pg-rays"></div><div class="pg-sp">${spark(6 + i * 3)}</div>${myPackArt(mp)}</div>
        <span class="pg-info"><span class="pg-name">${esc(mp.name)}</span><span class="pg-price">${money(each)}${N > 1 ? ` <small>×${N} = ${money(cost)}</small>` : ''}</span>
        <span class="pg-go">${!vstateLoaded ? 'Loading…' : !pool.all.length ? 'No cards yet' : ok ? (N === 1 ? 'Tap to open' : `Tap to rip ${N}`) : 'Need ' + money(cost - vstate.wallet) + ' more'}</span><span class="myp-blurb">${esc(mp.blurb)}</span></span></button>`; }).join('')}</div>
    ${fp.recent.length ? `<h2>This session</h2><ul class="pulls">${fp.recent.map(r => `<li><span>${esc(r.tier)} · best: ${esc(cardOf(r.best.code,r.best.num).name)} <small class="hint">${money(r.best.v)}</small></span><span class="num">${money(r.total)} · ${r.sold ? 'sold' : 'kept'}</span></li>`).join('')}</ul>` : ''}
    <p class="hint vbfoot">Packs are made from copies of cards you own. What you keep goes into your <a href="#vbinder">Virtual Collections</a>; your real collection doesn’t change.</p>`;
}
function flash(strength){ const f = op && op.el.querySelector('.op-flash'); if (!f || RM) return; f.animate([{opacity:strength},{opacity:0}],{duration:600,easing:'ease-out'}); }
function banner(text){ if (!op) return; const b = document.createElement('div'); b.className = 'banner'; b.textContent = text; op.el.appendChild(b);
  b.animate([{transform:'translate(-50%,-50%) scale(.4)',opacity:0},{transform:'translate(-50%,-50%) scale(1.1)',opacity:1,offset:.25},{transform:'translate(-50%,-50%) scale(1)',opacity:1,offset:.75},{transform:'translate(-50%,-60%) scale(1)',opacity:0}],{duration:RM ? 1200 : 1600}).onfinish = () => b.remove(); }
// v11 energy: real basic energy card scans instead of the old "Filler" placeholder.
// If the scan can't load, the .egen face underneath is our own glowing-orb design in that type's colour.
// v11.1: six real basic-energy series mixed together, each pack picks one card at random.
// TCGdex scans go through /timg/; Scarlet & Violet and Mega Evolution energies aren't on TCGdex, so they come from Limitless TCG through /limg/.
const E_HUE = {Grass:120, Fire:12, Water:205, Lightning:48, Psychic:275, Fighting:25, Darkness:190, Metal:210, Fairy:330};
const E9 = ['Grass','Fire','Water','Lightning','Psychic','Fighting','Darkness','Metal','Fairy'];
const E_SERIES = [
  {name:'Base Set', types:['Fighting','Fire','Grass','Lightning','Psychic','Water'], url:(i) => `/timg/en/base/base1/${97 + i}/high.webp`},
  {name:'XY', types:E9, url:(i) => `/timg/en/xy/xy1/${132 + i}/high.webp`},
  {name:'Sun & Moon', types:E9, url:(i) => `/timg/en/sm/sm1/${164 + i}/high.webp`},
  {name:'Scarlet & Violet', types:E9.slice(0, 8), url:(i) => `/limg/SVE/SVE_${String(1 + i).padStart(3, '0')}_R_EN.png`},
  {name:'Mega Evolution', types:E9.slice(0, 8), url:(i) => `/limg/MEE/MEE_${String(1 + i).padStart(3, '0')}_R_EN.png`},
  {name:'Mega Evolution, watercolour', types:E9.slice(0, 8), url:(i) => `/limg/MEE/MEE_${String(9 + i).padStart(3, '0')}_R_EN.png`}];
const ENERGY = E_SERIES.flatMap(s => s.types.map((t, i) => ({t, hue:E_HUE[t], series:s.name, url:s.url(i)})));
const energyUrl = (et, small) => { const u = ENERGY[et].url; return !small ? u : /\/high\.webp$/.test(u) ? u.replace(/high\.webp$/, 'low.webp') : u.replace(/\.png$/, '_SM.png'); };
// a series first, then a type, so series with fewer cards come up as often as the others
const pickEnergy = () => { const s = E_SERIES[Math.floor(Math.random() * E_SERIES.length)], i = Math.floor(Math.random() * s.types.length); return ENERGY.findIndex(e => e.series === s.name && e.t === s.types[i]); };
// v20.9: a phone's rip boards use the small scans (a big energy PNG is 736×1024, its small one 274×381); data-hi keeps the big one for "see it big"
function energyFace(et, small){ const {t, hue, series} = ENERGY[et], hi = energyUrl(et), u = small ? energyUrl(et, true) : hi;
  return `<div class="gen egen" style="--hue:${hue}"><div class="gn">${t} Energy</div><div class="eorb"><span></span></div><div class="meta"><span>${esc(series)}</span><span>$0</span></div></div><img class="face real" src="${u}"${u !== hi ? ` data-hi="${hi}"` : ''} alt="${t} Energy, ${esc(series)}" decoding="async" data-err="rm">`; }
// glint() (the 30th Celebration border classes) lives in core.js since v58, so the big viewer uses it too
function mcHtml(e, energy, small){
  const et = energy ? (e.et ?? 0) : 0;
  const front = energy ? energyFace(et, small) + '<div class="shine"></div>'
                       : faceHtml(e.code, e.num, e.f, small) + '<div class="shine"></div>' + finBadge(e.f);
  return `<div class="mc ${energy ? 'is-energy' : 'f-' + esc(e.f)}" style="--hue:${energy ? ENERGY[et].hue : hueOf(e.code)}"><div class="back"></div><div class="front card3d f-${energy ? 'R' : esc(e.f)}${energy ? '' : glint(e.code, e.num)}" style="width:auto;box-shadow:none;transform:rotateY(180deg)">${front}</div></div>`;
}
// v12.1: the header buttons drop their words on phones (the icon stays), so the header fits one line
const speedLbl = () => `<span aria-hidden="true">${prefs.rvFast ? '2×' : '1×'}</span><span class="lb"> speed</span>`;
const showLbl = () => prefs.showcase === false ? '🔍<span class="lb"> Big view off</span>' : '🔍<span class="lb"> Big view on</span>';
const muteLbl = () => prefs.mute ? '🔇<span class="lb"> Sound off</span>' : '🔊<span class="lb"> Sound on</span>';
// v169: Ripparoo's music has its own button (public/ripfx.js), and the background takes the colour of the pack: its set's when every card
// comes from one set, the pack's own when it draws from many. The glow behind it takes the colour of each good card as it is turned over.
const ripBtn = cls => window.RIP ? window.RIP.btn(cls) : '';
const setHue = code => (window.RIP && window.RIP.hue(code)) ?? hueOf(code);
const TIER_HUE = {lucky:320, spark:195, aura:265, master:42, practice:205, azure:210, verdant:140, crimson:352};
function opTint(el, cfg, queue){ const codes = new Set(queue.filter(q => !q.energy).map(q => q.code));
  el.style.setProperty('--rh', codes.size === 1 ? setHue([...codes][0]) : TIER_HUE[String(cfg.tier).split(' ')[0]] ?? 205); }
function opGlow(q, rr){ const g = op && op.el.querySelector('.op-glow'); if (!g || q.quiet) return; g.style.setProperty('--gh', setHue(q.code));
  if (!RM) g.animate([{opacity:rr === 'ultra' ? 1 : rr === 'rare' ? .9 : .7}, {opacity:.35}], {duration:rr === 'ultra' ? 3200 : 2000, easing:'ease-out'}); }
// v19.4: The deal order for one or two packs. Each pack: its energy first, then its cards cheapest first, the two halves of a
// pair one after the other (v16.1), the best card last. Every card knows its pack (pk 0 or 1); the last card of each pack is marked.
// v19.5
// v77: the 2× button halves every wait
function opK(){ return !op ? 1 : (op.n === 3 ? .85 : op.n === 2 ? .9 : 1) * (prefs.rvFast ? .5 : 1); }
function opOrder(pack){
  const order = pack.slice().sort((a,b) => a.v - b.v); order.forEach(e => { e.quiet = false; e.psych = false; });
  for (let i = 0; i < order.length; i++){ const a = order[i]; if (a.pairOf == null) continue;
    const j = order.findIndex((b, k) => k > i && b.code === a.code && b.num === a.pairOf); if (j < 0) continue;
    const [b] = order.splice(j, 1); if (b.num < a.num){ order.splice(i, 0, b); i++; } else order.splice(i + 1, 0, b); i++; }
  // v19.5: In about three packs in ten a $20+
  // card that isn't the best comes out early, quietly; now and then (1 in 12) it's the best card itself, and the last card is the next best.
  const lone = e => e.pairOf == null && !order.some(x => x.code === e.code && x.pairOf === e.num);
  if (order.length > 4){ const n = order.length, big = order.filter((e, i) => i < n - 1 && e.v >= 20 && lone(e));
    let pickE = null; if (big.length && Math.random() < .3) pickE = big[Math.floor(Math.random() * big.length)];
    else if (order[n - 1].v >= 20 && lone(order[n - 1]) && Math.random() < 1 / 12) pickE = order[n - 1];
    if (pickE){ order.splice(order.indexOf(pickE), 1); order.splice(1 + Math.floor(Math.random() * Math.max(1, Math.floor(n / 2) - 1)), 0, pickE); pickE.quiet = true; } }
  return order; }
function opQueue(packs, energy){ const out = [];
  packs.forEach((p, k) => { if (energy) out.push({energy:true, v:0, et:pickEnergy(), pk:k});
    const o = opOrder(p); o.forEach(e => { e.pk = k; e.last = false; }); if (o.length) o[o.length - 1].last = true; out.push(...o); });
  return out; }

const PK_BALL = '<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="50" cy="50" r="46"/><path d="M4 50h30M66 50h30"/><circle cx="50" cy="50" r="16"/><circle cx="50" cy="50" r="8.5"/></svg>';
function pkHtml(cfg, n, k){
  const sp = RM ? '' : Array.from({length:9}, (_, i) => `<i style="left:${8 + (i * 41) % 84}%;top:${10 + (i * 29) % 80}%;animation-delay:${(i * .37 % 2.2).toFixed(2)}s"></i>`).join('');
  return `<div class="pk idle t-${esc(cfg.tier)}" id="${k ? 'pkx' + k : 'pk'}" data-pk="${k}" role="button" tabindex="0" aria-label="Tear open the pack">
        <div class="pk-top"></div><div class="pk-body"></div><div class="pk-shade"></div><div class="pk-ball" aria-hidden="true">${PK_BALL}</div><div class="pk-foil"></div>
        ${cfg.special ? `<div class="myp-metal" aria-hidden="true"></div><div class="myp-crest" aria-hidden="true">✦</div><div class="myp-motes" aria-hidden="true">${Array.from({length:9}, (_, i) => `<i style="left:${8 + (i * 37) % 84}%;top:${14 + (i * 29) % 72}%;animation-delay:${(i * .53 % 3).toFixed(2)}s"></i>`).join('')}</div>` : ''}
        <div class="pk-title"><span class="pk-brand">${cfg.special ? 'MY BINDER' : 'PIKADEX'}</span><span class="pk-name${cfg.special ? ' myp-logo' : ''}">${cfg.special ? 'PIKADEX' : esc(cfg.title.toUpperCase())}</span>${cfg.special ? `<span class="myp-sub">${esc(cfg.title.replace(/ Pack.*$/, '').toUpperCase())}</span>` : ''}</div>
        <div class="pk-foot">${n} CARDS</div><div class="pk-sp" aria-hidden="true">${sp}</div></div>`; }
// v19.4: Before tearing, one tap buys a second pack of the same kind at half
// price. Both packs tear together and deal from one deck: the first pack's cards onto the first board, then the second's onto a second board.
function addMorePacks(){
  if (!op || op.torn || (op.n || 1) > 1 || !op.cfg.more) return;
  const more = op.cfg.more(); if (!more || !more.length) return;
  op.packs.push(...more); op.n = op.packs.length; op.two = true; op.pack = op.packs.flat();
  op.cfg.price = +(op.cfg.price + op.cfg.morePrice).toFixed(2); const base = op.cfg.title; op.cfg.title += ' ×' + op.n;
  if (more.some(p => p.god)) op.cfg.god = true;
  op.queue = opQueue(op.packs, op.cfg.energy);
  op.ready = opPreload(op.queue); if (op.cfg.isNew) saveVState(); opMark();
  const row = op.el.querySelector('#pkrow'), cnt = k => op.queue.filter(q => (q.pk || 0) === k).length;
  row.querySelector('.pk-foot').textContent = cnt(0) + ' CARDS';
  more.forEach((p, i) => row.insertAdjacentHTML('beforeend', pkHtml({...op.cfg, title: base}, cnt(i + 1), i + 1)));
  row.classList.add('two'); op.el.classList.add('two'); if (op.n === 3){ row.classList.add('three'); op.el.classList.add('three'); }
  const b = op.el.querySelector('#pkmore'); if (b) b.remove(); op.el.scrollTop = 0;
  op.el.querySelector('.pk-hint').textContent = op.n === 3 ? 'Tap any pack to tear all three open' : 'Tap either pack to tear them both open';
  op.el.querySelector('#optot').textContent = `${op.cfg.title}: ${op.cfg.priceText || money(op.cfg.price)}`; opBal(); sfx.pop();
  if (!RM) [...row.children].slice(1).forEach((nb, i) => { nb.animate([{transform:'translateX(60px) scale(.7) rotate(8deg)', opacity:0},{transform:'none', opacity:1}], {duration:520, delay:i * 140, easing:'cubic-bezier(.2,1.3,.4,1)', fill:'backwards'});
    setTimeout(() => { const r = nb.getBoundingClientRect(); sparks(r.left + r.width / 2, r.top + r.height / 2, 40, true); }, i * 140); });
}
function showOpening(pack, cfg){
  cfg = cfg || {tier:'practice', title:'Binder Booster', price:game.price, energy:false, sellRate:game.buyback, keepLabel:'Keep the pack', settle:(sell) => settle(sell), canAgain:() => game.wallet >= game.price, again:() => { closeOpening(false, true); openPack(); }};
  const queue = opQueue([pack], cfg.energy);
  const el = document.createElement('div'); el.className = 'opening'; el.dataset.mat = 'classic'; el.setAttribute('role','dialog'); el.setAttribute('aria-label','Opening a pack');
  opTint(el, cfg, queue);
  el.innerHTML = `<div class="op-flash"></div><div class="op-glow" aria-hidden="true"></div>
    <div class="op-top"><span class="tot" id="optot">${esc(cfg.title)}: ${esc(cfg.priceText || money(cfg.price))}</span><span class="opbal" id="opbal"></span><span class="op-btns"><button id="opspeed" aria-label="Double speed" aria-pressed="${!!prefs.rvFast}">${speedLbl()}</button> <button id="opshow" aria-label="Show each card big as it turns over" aria-pressed="${prefs.showcase !== false}">${showLbl()}</button> ${ripBtn()} <button id="opmute" aria-label="${prefs.mute ? 'Sound off' : 'Sound on'}">${muteLbl()}</button> <button id="opclose" aria-label="Close">✕<span class="lb"> Close</span></button></span></div>
    <div class="op-body" id="opbody">
      <div class="pk-wrap"><div class="pk-row" id="pkrow">${pkHtml(cfg, queue.length, 0)}</div>
        <div class="pk-floor" aria-hidden="true"></div>
        <div class="pk-hint">Tap the pack to tear it open</div>
        ${cfg.more && cfg.canMore && cfg.canMore() ? `<button class="btn pk-second" id="pkmore">${esc(cfg.moreLabel)}</button>` : ''}</div>
    </div>`;
  document.body.appendChild(el); document.documentElement.style.overflow = 'hidden'; pushLayer();
  op = {el, queue, i:0, total:0, busy:false, done:false, pack, packs:[pack], cfg, lite: OP_LITE(), pid: newId()}; vsPacks.add(op.pid);
  opChalk(el); opBal(); loadRel();
  // v11: start fetching every card picture now, while the pack is still sealed
  op.ready = opPreload(queue); if (window.PPBFX) setTimeout(window.PPBFX.warm, 200);
  // v20.9: the unopened cards are saved with the wallet (vstate.pend), so a reload mid-open still lands them in the binder
  if (cfg.isNew) saveVState(); opMark();
  el.querySelector('#pk').focus();
}
function opPreload(queue){ const sm = !!(op && op.lite);
  return Promise.all(queue.map(q => q.energy ? preloadImg(energyUrl(q.et, sm)) : preloadCard(q.code, q.num, sm))); }
function bootCheck(){
  if (bootChecked || !vstateLoaded || !vbLoaded || !db) return; bootChecked = true;
  let mark = null, kick = null; try { mark = JSON.parse(sessionStorage.getItem(LSK('ppb-op')) || 'null'); sessionStorage.removeItem(LSK('ppb-op')); kick = JSON.parse(localStorage.getItem(LSK('ppb-kick')) || 'null'); localStorage.removeItem(LSK('ppb-kick')); } catch {}
  const nav = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0] || {}).type || '';
  if (kick) errLog('signedOutMidUse', {was: kick});
  const p = vstate.pend;
  if (mark || p) errLog('reloadMidOpen', {nav, mark, pend: p ? {at:p.at, title:p.title, n:(p.cards || []).length} : null});
  if (p && !op) recoverPend(p);
  queueTidy(400); // v29: no doubles, valuable cards graded
}
function recoverPend(p){
  const cards = pendKeep(p); saveVState();
  if (!cards.length) return;
  const best = cards.slice().sort((a, b) => b.v - a.v)[0], bc = best && cardOf(best.code, best.num);
  fp.msg = `The page reloaded while “${p.title || 'a pack'}” was open, so its ${cards.length} card${cards.length === 1 ? '' : 's'} went into your Virtual Collections${bc ? `: best card ${bc.name}, ${money(best.v)}` : ''}.`;
  toast(fp.msg); if (view.name === 'game') renderGame();
}
// v27: the site header shows above the rip screen, so a tap on one of its links closes the pack (kept, as on any early close) and goes there
addEventListener('hashchange', () => { if (op) closeOpening(false, false, true); });
function closeOpening(fromPop, keepLayer, noRender){ if (!op) return; if (!fromPop && !keepLayer) dropLayer();
  // v10.7: leaving early never loses a pack: the rest is kept quietly (any unrevealed slab goes to the vault)
  if (!op.settled){ const early = !op.done;
    if (early){ for (const q of op.queue) if (q.slab && !q.done){ vaultSlab(q); q.done = 'vault'; }
      op.total = op.queue.filter(q => !q.energy && !q.slab).reduce((n, q) => n + q.v, 0); }
    op.settled = true; op.cfg.settle(false, op.total);
    if (early){ const best = op.queue.filter(q => !q.energy).sort((a, b) => b.v - a.v)[0], bc = best && cardOf(best.code, best.num);
      toast(`Pack added to your binder${bc ? `: best card ${bc.name}, ${money(best.v)}` : ''}.`); } } const after = op.cfg.after; op.playing = false; op.el.remove(); op = null; opMark(); document.documentElement.style.overflow = ''; if (!noRender) (after || renderGame)(); queueTidy(); }
async function tearPack(){
  if (!op || op.torn) return; op.torn = true; sfx.unlock();
  const pks = [...op.el.querySelectorAll('.pk')], pk = pks[0]; const b2 = op.el.querySelector('#pkmore'); if (b2) b2.remove();
  pks.forEach(p => { p.classList.remove('idle'); p.classList.add('shake'); }); sfx.rustle();
  await new Promise(r => setTimeout(r, RM ? 50 : 450));
  op.el.classList.add('lit'); sfx.tear(); if (window.PPBFX) window.PPBFX.tear(pks); const r = pk.getBoundingClientRect();
  for (const top of pks.map(p => p.querySelector('.pk-top'))) top.animate([{transform:'none'},{transform:'translate(60px,-160px) rotate(35deg)', opacity:0}],{duration:RM ? 1 : 650, easing:'cubic-bezier(.2,.7,.3,1)', fill:'forwards'});
  setTimeout(() => { flash(1); for (const p of pks){ const q = p.getBoundingClientRect(); sparks(q.left + q.width/2, q.top + q.height*0.15, 46, true); } sfx.pop(); if (op && op.cfg.god){ banner('KILLER PACK!'); sfx.big(); sparks(r.left + r.width/2, r.top + r.height*0.4, 80, true); } }, RM ? 0 : 180);
  await new Promise(r2 => setTimeout(r2, RM ? 50 : 650));
  pks.slice(1).forEach(p => p.animate([{transform:'none',opacity:1},{transform:'translateY(120px) scale(.9)',opacity:0}],{duration:RM ? 1 : 420, fill:'forwards'}));
  const a = pk.animate([{transform:'none',opacity:1},{transform:'translateY(120px) scale(.9)',opacity:0}],{duration:RM ? 1 : 420, fill:'forwards'});
  await a.finished.catch(() => {});
  // v11: wait for the pictures (up to 8 s on a slow connection) so no card flips over to the plain placeholder
  if (!op) return; let ready = false; op.ready.then(() => { ready = true; });
  await new Promise(r => setTimeout(r, 0));
  if (!ready){ const h = op.el.querySelector('.pk-hint'); if (h) h.remove();
    const sp = document.createElement('div'); sp.className = 'pk-wait'; sp.setAttribute('role','status'); sp.textContent = 'Getting your cards ready…'; op.el.querySelector('#opbody').appendChild(sp);
    await withTimeout(op.ready, 8000); sp.remove(); }
  if (!op) return;
  buildTable();
  // v27:
  // the cards start flipping on their own; the Pause button under the deck stops them
  setTimeout(() => { if (op && !op.done) opPlay(true); }, RM ? 0 : 350);
}
/* v27: The reveal screen. One pack: deck and Pause on the left, the 3×3 page as tall as the window in the middle,
   a live panel on the right (running value against the pack price, cards left, new cards, best pull, balance) that ends with Keep / Sell.
   Several packs: deck and Pause on the left, no text under the boards, the boards as big as the window allows. The site header stays on top. */
function buildTable(){
  const n = op.n || 1, cnt = k => op.queue.filter(q => !q.energy && (q.pk || 0) === k).length, sl = k => Math.max(cnt(k) <= 6 ? 6 : 9, Math.ceil(cnt(k) / 3) * 3); // v28: a five-card pack (30th Celebration, Japanese) gets a 3×2 page
  const sizes = Array.from({length:n}, (_, k) => sl(k)), bases = sizes.map((_, k) => sizes.slice(0, k).reduce((a, b) => a + b, 0));
  const board = k => `<div class="binder" id="binder${k ? k + 1 : ''}" style="--rows:${sizes[k]/3};--rows2:${Math.ceil(sizes[k]/5)}"${n > 1 ? ` aria-label="Pack ${k + 1}"` : ''}>${Array.from({length:sizes[k]}, (_,i) => `<div class="slot" data-slot="${bases[k] + i}"></div>`).join('')}</div>`;
  const eslot = k => op.cfg.energy ? `<div class="rv-e"><div class="energy-slot" id="eslot${k ? k + 1 : ''}" title="Energy goes here"></div><div class="deck-n">${n > 1 ? 'energy ' + (k + 1) : 'energy'}</div></div>` : '';
  const res = `<div class="op-result" id="opres" aria-live="polite"></div><div class="op-ctl" id="opctl"></div>`;
  const cards = op.queue.filter(q => !q.energy).length;
  const panel = n > 1 ? '' : `<aside class="rv-panel" id="rvpanel" aria-label="This pack so far">
      <div class="rv-k">Opening</div><div class="rv-title">${esc(op.cfg.title)}</div>
      <div class="rv-big"><small>Pulled so far</small><b id="rvsofar">${money(0)}</b><span id="rvvs">of the ${esc(op.cfg.priceText || money(op.cfg.price))} pack price</span></div>
      <div class="rv-bar" aria-hidden="true"><i id="rvbar"></i></div>
      <dl class="rv-rows"><div><dt>Cards</dt><dd id="rvcount">0 of ${cards}</dd></div><div><dt>New for your binder</dt><dd id="rvnew">0</dd></div><div id="rvbalrow"><dt>Balance</dt><dd id="rvbal"></dd></div></dl>
      <div class="rv-best" id="rvbest" hidden><small>Best pull</small><b></b><span></span></div>
      ${res}</aside>`;
  op.el.classList.add('rv'); op.el.classList.toggle('rv1', n === 1);
  op.el.querySelector('#opbody').innerHTML = `<div class="tablewrap"><div class="table">
      <div class="deckcol"><div class="deck" id="deck" role="button" tabindex="0" aria-label="Flip the next card">${op.queue.slice(0,3).map(() => `<div class="mc"><div class="back"></div></div>`).join('')}</div>
        <div class="deck-n" id="deckn">${op.queue.length} left</div>
        <div class="rv-ctl" id="rvctl" role="group" aria-label="Reveal controls"><button type="button" class="rv-play" id="opplay" aria-pressed="false">${playLbl(false)}</button>
        <button type="button" class="rv-play rv-flop" id="opflop" aria-label="Flop: turn every card face up at once">Flop</button>
        <button type="button" class="rv-play rv-bestbtn" id="opbest" aria-label="Skip to this pack’s best card">Best card</button></div>
        ${op.cfg.energy ? `<div class="rv-es">${sizes.map((_, k) => eslot(k)).join('')}</div>` : ''}
        ${n > 1 ? res : ''}</div>
      ${n > 1 ? `<div class="binders n${n}" style="--n:${n}">${sizes.map((_, k) => board(k)).join('')}</div>` : board(0)}
      ${panel}
    </div></div>`;
  // v90: The big card covered every button, so there was
  // only the half second between cards. The buttons now sit above the show (a bar at the bottom on phones), with the speed button in it.
  const sp = op.el.querySelector('#opspeed'); if (sp){ sp.classList.add('rv-play', 'rv-spd'); op.el.querySelector('#rvctl').prepend(sp); }
  op.slotN = sizes.map(() => 0); op.slotBase = bases; op.el.querySelector('#deck').focus({preventScroll:true}); rvStats();
}
const playLbl = on => on ? '<span aria-hidden="true">⏸</span> Pause' : '<span aria-hidden="true">▶</span> Play';
function rvStats(){
  const pn = op && op.el.querySelector('#rvpanel'); if (!pn) return;
  const P = +op.cfg.price || 0, cards = op.queue.filter(q => !q.energy), seen = cards.filter(q => op.slotOf && op.slotOf.has(q) && !q.graded);
  pn.querySelector('#rvsofar').textContent = money(op.total); pn.querySelector('.rv-big small').textContent = op.done ? 'Pack total' : 'Pulled so far';
  pn.querySelector('#rvbar').style.width = (P ? Math.min(100, op.total / P * 100) : 0).toFixed(1) + '%';
  pn.classList.toggle('win', P > 0 && op.total > P);
  pn.querySelector('#rvcount').textContent = `${cards.filter(q => op.slotOf && op.slotOf.has(q)).length} of ${cards.length}`;
  pn.querySelector('#rvnew').textContent = op.newCount || 0;
  const bal = op.el.querySelector('#opbal'), bt = bal ? bal.textContent.replace(/^Balance\s*/, '') : '';
  pn.querySelector('#rvbal').textContent = bt; pn.querySelector('#rvbalrow').hidden = !bt;
  const best = seen.filter(q => !q.slab).sort((a, b) => b.v - a.v)[0], bb = pn.querySelector('#rvbest');
  if (best){ const c = cardOf(best.code, best.num), s = SETS[best.code]; bb.hidden = false; bb.className = 'rv-best r-' + rarityOf(best.v);
    bb.querySelector('b').textContent = c.name; bb.querySelector('span').textContent = `${money(best.v)} · ${s.name}${isFoil(best.f) ? ' · ' + (FIN_LABEL[best.f] || best.f) : ''}`; }
}
// play / pause: the deck deals on its own until the pack is empty, waiting out each card's show, any big view and any grading result
function opPlay(on){
  if (!op || op.done) on = false; if (!op) return;
  op.playing = on; const b = op.el.querySelector('#opplay');
  if (b){ b.innerHTML = playLbl(on); b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? 'Pause the reveal' : 'Play the reveal'); }
  // v90: Pause keeps the card that is up on screen until you tap it or press Play
  if (on){ if (op.scHeld && op.scEnd) op.scEnd(); } else if (op.scHold) op.scHold();
  if (on && !op.looping) autoLoop();
}
async function autoLoop(){
  const o = op; if (!o) return; o.looping = true;
  try {
    while (op === o && o.playing && o.i < o.queue.length){
      while (op === o && (o.el.querySelector('.zoom') || o.busy)) await new Promise(r => setTimeout(r, 150));
      if (op !== o || !o.playing) break;
      await dealNext();
      if (op === o && o.playing) await new Promise(r => setTimeout(r, RM ? 0 : 450 * opK()));   // v51: was 200 ms
    }
  } finally { o.looping = false; }
}
// v28:
// stops the show and deals the rest straight into their slots, no full-screen views or build-ups. A GEM 10 slab still asks Keep or Sell.
async function opFlop(){
  const o = op; if (!o || o.done || o.flop) return; o.flop = true; opPlay(false);
  const fb = o.el.querySelector('#opflop'); if (fb) fb.disabled = true;
  if (o.scEnd) o.scEnd(); if (o.srSkip) o.srSkip();
  while (op === o && o.i < o.queue.length){
    while (op === o && (o.busy || o.el.querySelector('.zoom'))){ if (o.scEnd) o.scEnd(); if (o.srSkip) o.srSkip(); await new Promise(r => setTimeout(r, 40)); }
    if (op !== o) return; await dealNext(); }
}
// v77: skip to the best card (always the last of its pack): the cards before it land face up with no shows, then it gets its full reveal
async function opBest(){
  const o = op; if (!o || o.done || o.flop) return;
  const n = o.queue.findIndex((q, i) => i >= o.i && q.last && !q.energy); if (n < 0 || (o.busy && o.i === n)) return;
  const was = o.playing, btns = [...o.el.querySelectorAll('#opbest,#opflop')];
  o.flop = true; opPlay(false); btns.forEach(b => { b.disabled = true; });
  while (op === o && (o.i < n || o.busy || o.el.querySelector('.zoom'))){
    while (op === o && (o.busy || o.el.querySelector('.zoom'))){ if (o.scEnd) o.scEnd(); if (o.srSkip) o.srSkip(); await new Promise(r => setTimeout(r, 40)); }
    if (op !== o) return; if (o.i < n) await dealNext(); }
  if (op !== o) return;
  o.flop = false; btns.forEach(b => { b.disabled = false; });
  if (o.i === n) await dealNext();
  if (op === o && was && !o.done) opPlay(true);
}
function deckTap(){ if (!op || op.done) return; if (op.playing) opPlay(false); else dealNext(); }
// v10.9: rarity by value, for the reveal effects
const rarityOf = v => v >= 100 ? 'ultra' : v >= 20 ? 'rare' : v >= 5 ? 'uncommon' : 'common';
// v11: Special reveals. A pull is special at $100+, or at $15+ and 60% of the pack price.
// Six shows, picked at random (never the same one twice in a row). Tap, Space or Enter skips to the card.
const SR_KINDS = ['starfall', 'ball', 'portal', 'silhouette', 'thunder', 'petals'];
const SR_TEXT = {starfall:'A wish upon a falling star…', ball:'Something’s wiggling inside…', portal:'A rainbow portal opens…', silhouette:'Who could it be…?', thunder:'The air is crackling…', petals:'Petals on the breeze…'};
let srLast = '';
const isSpecial = q => q.v >= 100 || q.v >= Math.max(15, ((op && op.cfg.price) || 5) * 0.6);
function twinkles(el, n){ if (RM) return;
  for (let i = 0; i < n; i++){ const t = document.createElement('i'); t.className = 'twk'; t.style.left = (8 + Math.random() * 84) + '%'; t.style.top = (6 + Math.random() * 88) + '%';
    t.style.animationDelay = (Math.random() * .7).toFixed(2) + 's'; el.appendChild(t); setTimeout(() => t.remove(), 2000); } }
async function specialReveal(q){
  let kind; do { kind = SR_KINDS[Math.floor(Math.random() * SR_KINDS.length)]; } while (kind === srLast);
  srLast = kind;
  const c = cardOf(q.code, q.num), s = SETS[q.code], r = rarityOf(q.v), root = op.el;
  const w = document.createElement('div'); w.className = `sr sr-${kind} r-${r}`; w.setAttribute('role', 'button'); w.setAttribute('aria-label', 'Special pull. Tap to skip.');
  w.innerHTML = `<div class="sr-fx" aria-hidden="true"></div><div class="sr-flash" aria-hidden="true"></div><div class="sr-k">${SR_TEXT[kind]}</div>
    <div class="sr-stage"><div class="sr-orb" aria-hidden="true"><i></i></div><div class="sr-mc">${mcHtml(q)}</div></div>
    <div class="sr-n"><b>${esc(c.name)}</b><small>${esc(s.name)} · ${numLabel(s, c)}${isFoil(q.f) ? ' · ' + esc(FIN_LABEL[q.f] || q.f) : ''}</small><span class="sr-v">${money(q.v)}</span></div>
    <div class="sr-tap">Tap to skip</div>`;
  root.appendChild(w);
  // v77: at 2× the show's own animations run twice as fast too, so they still end with the waits
  (function rate(){ if (!w.isConnected) return; if (prefs.rvFast) w.getAnimations({subtree:true}).forEach(a => { if (a.playbackRate === 1) a.playbackRate = 2; }); requestAnimationFrame(rate); })();
  let skip = false, wake = null;
  const wait = ms => skip ? Promise.resolve() : new Promise(res => { const t = setTimeout(res, ms * opK()); wake = () => { clearTimeout(t); res(); }; });
  const doSkip = () => { skip = true; if (wake) wake(); }; if (op) op.srSkip = doSkip;
  w.addEventListener('click', ev => { ev.stopPropagation(); doSkip(); });
  const fx = w.querySelector('.sr-fx'), box = w.querySelector('.sr-mc'), mc = box.querySelector('.mc'), ball = w.querySelector('.sr-orb');
  const sprinkle = (cls, n, fn) => { for (let i = 0; i < n; i++){ const d = document.createElement('i'); d.className = cls; fn(d, i); fx.appendChild(d); } };
  const flashIt = (o, ms) => w.querySelector('.sr-flash').animate([{opacity:o}, {opacity:0}], {duration:ms || 500, easing:'ease-out'});
  const shake = () => w.querySelector('.sr-stage').animate([{transform:'none'},{transform:'translate(-7px,3px)'},{transform:'translate(6px,-4px)'},{transform:'translate(-4px,2px)'},{transform:'none'}], {duration:380});
  await wait(60);
  if (kind === 'starfall'){
    sprinkle('sr-star', 26, (d) => { d.style.left = (Math.random() * 110 - 5) + '%'; d.style.animationDelay = (Math.random() * 2.2).toFixed(2) + 's'; d.style.animationDuration = (0.9 + Math.random() * 0.9).toFixed(2) + 's'; });
    sfx.whoosh();
    box.animate([{transform:'translate(-30vw,-70vh) rotate(-25deg) scale(.4)'}, {transform:'translate(6vw,-10vh) rotate(6deg) scale(.85)', offset:.7}, {transform:'none'}], {duration:2100, easing:'cubic-bezier(.25,.8,.3,1)', fill:'backwards'});
    await wait(2200);
  } else if (kind === 'ball'){
    box.style.opacity = 0; ball.animate([{transform:'translateY(-60vh)'}, {transform:'translateY(0)', offset:.7}, {transform:'translateY(-30px)', offset:.85}, {transform:'translateY(0)'}], {duration:700, easing:'ease-in'});
    await wait(800);
    for (let i = 0; i < 3 && !skip; i++){ sfx.click(); ball.animate([{transform:'rotate(0)'}, {transform:'rotate(-22deg)'}, {transform:'rotate(18deg)'}, {transform:'rotate(0)'}], {duration:420, easing:'ease-in-out'}); await wait(620); }
    if (!skip){ sfx.click(); ball.classList.add('lit'); await wait(350); }
    ball.animate([{transform:'scale(1)', opacity:1}, {transform:'scale(2.2)', opacity:0}], {duration:320, fill:'forwards'});
    box.style.opacity = ''; box.animate([{transform:'scale(.15)'}, {transform:'scale(1.08)', offset:.7}, {transform:'none'}], {duration:520, easing:'cubic-bezier(.2,1.4,.4,1)'});
  } else if (kind === 'portal'){
    sfx.whoosh();
    box.animate([{transform:'scale(.05) rotateY(-1080deg)', opacity:0}, {transform:'scale(.05) rotateY(-1080deg)', opacity:0, offset:.25}, {transform:'scale(1) rotateY(0)', opacity:1}], {duration:2300, easing:'cubic-bezier(.3,.7,.3,1)', fill:'backwards'});
    await wait(2350);
  } else if (kind === 'silhouette'){
    mc.classList.add('flipped'); mc.style.transition = 'none'; box.classList.add('shadow');
    await wait(1900);
    box.classList.remove('shadow');
  } else if (kind === 'thunder'){
    box.classList.add('charge');
    for (let i = 0; i < 3 && !skip; i++){ await wait(i ? 520 : 450);
      const b = document.createElement('i'); b.className = 'sr-bolt'; b.style.left = (15 + Math.random() * 70) + '%'; b.style.transform = `scaleX(${Math.random() < .5 ? -1 : 1})`;
      fx.appendChild(b); setTimeout(() => b.remove(), 420); sfx.zap(); flashIt(.55, 280); shake(); }
    await wait(400); box.classList.remove('charge');
  } else { // petals
    sprinkle('sr-petal', 30, (d) => { d.style.left = (Math.random() * 100) + '%'; d.style.animationDelay = (Math.random() * 2.4).toFixed(2) + 's'; d.style.animationDuration = (2.6 + Math.random() * 1.8).toFixed(2) + 's'; d.style.setProperty('--dx', (Math.random() * 40 - 20).toFixed(0) + 'vw'); });
    sfx.chime();
    box.animate([{transform:'translateY(45vh) rotate(-8deg)', opacity:0}, {transform:'translateY(-4vh) rotate(4deg)', opacity:1, offset:.75}, {transform:'none', opacity:1}], {duration:2300, easing:'cubic-bezier(.3,.8,.3,1)', fill:'backwards'});
    await wait(2350);
  }
  // the reveal itself
  w.getAnimations({subtree:true}).forEach(a => { try { if (a.effect && a.effect.getComputedTiming().endTime !== Infinity) a.finish(); } catch(e){} });
  box.style.opacity = ''; box.classList.remove('shadow', 'charge');
  mc.style.transition = ''; mc.classList.add('flipped'); w.classList.add('shown');
  flashIt(1, 650); if (r === 'ultra') sfx.ultra(); else sfx.big();
  const br = box.getBoundingClientRect(); sparks(br.left + br.width / 2, br.top + br.height / 2, r === 'ultra' ? 110 : 70, true);
  banner(r === 'ultra' ? 'ULTRA RARE!' : r === 'rare' ? 'RARE!' : 'BIG HIT!');
  if (isFoil(q.f)) setTimeout(() => twinkles(box, 14), 300);
  skip = false; await wait(r === 'ultra' ? 2800 : 2100);
  if (op) op.srSkip = null;
  w.classList.add('out'); await new Promise(res => setTimeout(res, 320)); w.remove();
}
const rmFast = () => RM || !!(op && op.flop);
async function dealNext(){
  if (!op || op.busy || op.i >= op.queue.length) return; op.busy = true;
  const q = op.queue[op.i], deck = op.el.querySelector('#deck'), o0 = op, RM = rmFast(); // v28: Flop deals with no shows
  if (op.joke){ op.joke = false; op.el.querySelector('#opres').textContent = ' '; }
  // the best card always comes out last: build suspense, with the glow colour hinting at what's coming
  if (q.last && !q.energy && !RM){
    const r = q.slab ? 'ultra' : rarityOf(q.v); deck.classList.add('suspense', 'hint-' + r);
    op.el.querySelector('#opres').textContent = (op.two ? 'Pack ' + ((q.pk || 0) + 1) + ': ' : '') + (r === 'common' ? 'Last card…' : r === 'uncommon' ? 'Last card… something’s shimmering!' : r === 'rare' ? 'Last card… it’s glowing gold!' : 'Last card… WHOA, it’s glowing like a rainbow!');
    sfx.twinkle(); await new Promise(res => setTimeout(res, (r === 'common' ? 500 : r === 'uncommon' ? 900 : 1400) * opK()));
    deck.classList.remove('suspense');
  }
  // v19.5: About one bulk card in eight
  // (never a pack's last card, at most one a pack) gets a slow glowing build-up first.
  else if (!q.energy && !q.slab && !q.quiet && !RM && rarityOf(q.v) === 'common' && !(op.psyched || []).includes(q.pk || 0) && Math.random() < .125){
    (op.psyched = op.psyched || []).push(q.pk || 0); q.psych = true;
    const hint = Math.random() < .5 ? 'rare' : 'ultra'; deck.classList.add('suspense', 'hint-' + hint);
    op.el.querySelector('#opres').textContent = hint === 'ultra' ? 'Wait… is that a rainbow glow?!' : 'Ooh… this one’s glowing gold…';
    sfx.twinkle(); await new Promise(res => setTimeout(res, 1700 * opK())); deck.classList.remove('suspense', 'hint-' + hint);
  }
  if (op !== o0) return; // v27: the pack was closed during the build-up
  op.i++;
  const k = q.pk || 0, target = q.energy ? op.el.querySelector(k ? '#eslot' + (k + 1) : '#eslot') : op.el.querySelector(`[data-slot="${op.slotBase[k] + op.slotN[k]++}"]`);
  if (k && !q.energy && op.slotN[k] === 1 && target) target.closest('.binder').scrollIntoView({block:'nearest', behavior: RM ? 'auto' : 'smooth'});
  if (!q.energy){ op.slotOf = op.slotOf || new Map(); op.slotOf.set(q, target); }
  // v20.9: on a phone the slot gets the small scan; the next few cards' big scans load ahead for their full-screen show
  if (op.lite) for (const nx of op.queue.slice(op.i - 1, op.i + 2)) if (!nx.energy) preloadCard(nx.code, nx.num);
  target.insertAdjacentHTML('beforeend', mcHtml(q, q.energy, op.lite) + (q.energy ? '' : `<div class="val">${money(q.v)}</div>`));
  const mc = target.querySelector('.mc'), dr = deck.getBoundingClientRect(), tr = target.getBoundingClientRect();
  // v19.2: A card that gets the big show
  // goes straight from the deck to full screen, turning face up as it grows, then rests in its slot. It is never dealt face down first.
  const special = !q.energy && !q.slab && !RM && !q.quiet && isSpecial(q);
  const shown = !q.energy && !q.slab && !special && !RM && prefs.showcase !== false;
  sfx.deal();
  const dx = dr.left + dr.width/2 - (tr.left + tr.width/2), dy = dr.top + dr.height/2 - (tr.top + tr.height/2), sc = dr.width / tr.width;
  if (shown) mc.style.visibility = 'hidden';
  else if (!op.flop) await mc.animate([{transform:`translate(${dx}px,${dy}px) scale(${sc}) rotate(-6deg)`},{transform:'none'}],{duration:RM ? 1 : 380 * opK(), easing:'cubic-bezier(.2,.8,.2,1)'}).finished.catch(() => {});
  const left = op.queue.length - op.i; op.el.querySelector('#deckn').textContent = left ? `${left} left` : 'empty';
  if (!left) deck.style.visibility = 'hidden'; else if (left < 3) deck.querySelectorAll('.mc')[left]?.remove();
  if (!shown && !op.flop) await new Promise(r => setTimeout(r, RM ? 0 : 120 * opK()));
  if (!op.flop) await imgsReady(mc, q.energy ? 2000 : 4000);
  if (op && op.lite && (special || shown)) await withTimeout(preloadCard(q.code, q.num), 2500);
  if (!op) return;
  // v11: special pulls get one of several reveal shows, picked at random, before they land in the binder page
  if (special){ await specialReveal(q); if (!op) return; }
  // v18.9: the card flies up face down, turns over on the way and rests face up full screen, then drops back into its slot face up
  if (shown){ sfx.flip(); await showcase(q, target, !!(op.cfg.isNew && op.cfg.isNew(q)), deck); if (!op) return; mc.style.transition = 'none'; }
  if (!q.energy) target.classList.add('r-' + (q.slab ? 'ultra' : rarityOf(q.v)));
  if (!q.energy && isFoil(q.f)) target.classList.add('foil');
  mc.classList.add('flipped'); if (!special && !shown) sfx.flip();
  if (shown){ void mc.offsetWidth; mc.style.transition = ''; mc.style.visibility = ''; }
  target.setAttribute('role','button'); target.tabIndex = 0; target.classList.add('zoomable');
  target.setAttribute('aria-label', 'See ' + (q.energy ? 'the energy card' : cardOf(q.code, q.num).name) + ' big');
  if (!op.flop) await new Promise(r => setTimeout(r, RM || special || shown ? 0 : 1100 * opK()));   // v51: was 420 ms, for when the big show is off
  if (q.slab){
    target.classList.add('shown','big','gem'); target.insertAdjacentHTML('beforeend', '<span class="newtag gemtag">GEM 10</span>');
    const o = op, choice = await slabWow(q); if (op !== o) return;   // v99: the pack was closed meanwhile
    if (choice === 'sell'){ const sv = +(q.v * 0.8).toFixed(2); vstate.wallet = +(vstate.wallet + sv).toFixed(2); vstate.sold = +(vstate.sold + sv).toFixed(2); q.done = 'sold'; target.querySelector('.val').textContent = 'Sold ' + money(sv); }
    else { vaultSlab(q); q.done = 'vault'; target.querySelector('.val').textContent = 'In your binder'; }
    saveVState();
  } else if (!q.energy){
    op.total += q.v; const P = op.cfg.price;
    const big = q.v >= Math.max(20, P * 0.6), hit = !big && q.v >= Math.max(5, P * 0.15);
    target.classList.add('shown'); if (hit) target.classList.add('hit'); if (big) target.classList.add('big');
    if (op.cfg.isNew && op.cfg.isNew(q)){ target.classList.add('new'); target.insertAdjacentHTML('beforeend', '<span class="newtag">NEW</span>'); op.newCount = (op.newCount || 0) + 1; } // v169: no chime for a card that is only new
    if (q.gem){ target.classList.add('gemc'); target.insertAdjacentHTML('beforeend', '<span class="mintag" title="Grade it and it comes back a Gem Mint 10">✦ Looks mint</span>'); }
    const r = target.getBoundingClientRect();
    const rr = rarityOf(q.v); if (hit || big || special) opGlow(q, rr);
    if (special){ sparks(r.left + r.width/2, r.top + r.height/2, 30, true); }
    else if (q.quiet){ /* v19.5: an early big card, no fanfare */ }
    else if (op.flop && rr !== 'ultra'){ /* v28: flopped, the end-of-pack spotlight does the cheering */ }
    else if (rr === 'ultra'){ sfx.ultra(); flash(1); sparks(r.left + r.width/2, r.top + r.height/2, 110, true); banner('ULTRA RARE!');
      if (!RM) op.el.animate([{transform:'none'},{transform:'translate(-8px,4px)'},{transform:'translate(7px,-5px)'},{transform:'translate(-5px,3px)'},{transform:'none'}], {duration:450}); }
    else if (rr === 'rare' || big){ sfx.big(); flash(.8); sparks(r.left + r.width/2, r.top + r.height/2, 60, true); banner(rr === 'rare' ? 'RARE!' : 'BIG HIT!'); }
    else if (hit){ sfx.hit(); sparks(r.left + r.width/2, r.top + r.height/2, 22, false); }
    if (!special && isFoil(q.f)){ sfx.twinkle(); twinkles(target, fpKind(q.f) === 'holo' ? 10 : 6); }
    op.el.querySelector('#optot').textContent = `${op.cfg.title}: ${money(op.cfg.price)} · So far: ${money(op.total)}`;
    if (q.psych){ op.el.querySelector('#opres').textContent = `Ha! Just a ${money(q.v)} card. Got you.`; op.joke = true; }
  }
  rvStats();
  op.busy = false;
  if (op.i >= op.queue.length) finishPack();
}
// v18.7:
// each flipped card fills the screen, holds, then shrinks back into its slot. A tap cuts it short.
function showcase(q, slot, isNew, fromEl){
  if (!op || RM) return Promise.resolve();
  // v18.8: 500 ms up, 550 ms held, 450 ms down.
  // v18.9: a slower 850 ms rise that turns the card over, 500 ms held, 450 ms down
  // v23.9: 520 ms up, 250 ms held, 360 ms down
  // v51: 620 ms up, 1.8 s held (2.6 s for a $20+ card), 420 ms down. A tap still cuts it short.
  const c = cardOf(q.code, q.num), s = SETS[q.code], r = rarityOf(q.v), UP = 620 * opK(), HOLD = (q.v >= 20 ? 2600 : 1800) * opK(), DOWN = 420 * opK();
  const w = document.createElement('div'); w.className = 'spot showcase r-' + r; w.setAttribute('role','button'); w.setAttribute('aria-label', c.name + ', shown big. Tap to continue.');
  w.innerHTML = `<div class="spot-in"><div class="sc-fly"><div class="sc-flip"><div class="spot-card card3d f-${esc(q.f)}${glint(q.code, q.num)}" style="--hue:${hueOf(q.code)}">${faceHtml(q.code, q.num, q.f)}<div class="shine"></div><div class="gloss"></div></div><div class="mc sc-mc"><div class="back"></div></div></div></div>
    <div class="spot-n"><b>${esc(c.name)}</b><small>${esc(s.name)} · ${numLabel(s,c)}${isFoil(q.f) ? ' · ' + esc(FIN_LABEL[q.f] || q.f) : ''}</small></div><div class="spot-v">${money(q.v)}${isNew ? ' <span class="zoom-new">NEW!</span>' : ''}</div></div>`;
  op.el.appendChild(w);
  const fly = w.querySelector('.sc-fly'), to = fly.getBoundingClientRect(), from = (slot.querySelector('.mc') || slot).getBoundingClientRect();
  const start = fromEl ? fromEl.getBoundingClientRect() : from; // v19.2: rises from the deck, comes down into the slot
  const tf = (b = from) => `translate(${b.left + b.width/2 - (to.left + to.width/2)}px,${b.top + b.height/2 - (to.top + to.height/2)}px) scale(${b.width / to.width})`;
  const ease = 'cubic-bezier(.22,1,.36,1)', info = [...w.querySelectorAll('.spot-n,.spot-v')];
  w.animate([{opacity:0},{opacity:1}], {duration:UP * .8, easing:'ease-out'});
  fly.animate([{transform:tf(start) + ' rotate(-4deg)', offset:0},{transform:'translateY(-8px) scale(1.03) rotate(.6deg)', offset:.78},{transform:'none', offset:1}], {duration:UP, easing:'cubic-bezier(.45,.05,.25,1)'});
  w.querySelector('.sc-flip').animate([{transform:'perspective(1400px) rotateY(180deg)', offset:0},{transform:'perspective(1400px) rotateY(180deg)', offset:.15},{transform:'perspective(1400px) rotateY(-8deg)', offset:.8},{transform:'perspective(1400px) rotateY(0deg)', offset:1}], {duration:UP, easing:'ease-in-out'});
  info.forEach((el, i) => el.animate([{opacity:0, transform:'translateY(14px)'},{opacity:1, transform:'none'}], {duration:320, delay:UP * .7 + i * 70, easing:ease, fill:'backwards'}));
  return new Promise(res => {
    let done = false, t;
    const o = op, end = () => { if (done) return; done = true; clearTimeout(t); o.scHeld = false; o.scHold = null;
      const a = fly.animate([{transform:'none'},{transform:tf()}], {duration:DOWN, easing:'cubic-bezier(.65,0,.35,1)', fill:'forwards'});
      info.forEach(el => el.animate([{opacity:1},{opacity:0}], {duration:DOWN * .5, fill:'forwards'}));
      w.animate([{opacity:1},{opacity:0}], {duration:DOWN, easing:'ease-in', fill:'forwards'});
      a.finished.catch(() => {}).then(() => { w.remove(); res(); }); setTimeout(() => { if (w.isConnected) w.remove(); res(); }, DOWN + 300); };
    t = setTimeout(end, UP + HOLD);
    w.addEventListener('click', ev => { ev.stopPropagation(); end(); });
    o.scEnd = end; o.scHeld = false; o.scHold = () => { if (!done){ clearTimeout(t); o.scHeld = true; } };
  });
}
async function flipRest(){ if (op) op.resting = true; while (op && op.i < op.queue.length){
  while (op && op.el.querySelector('.zoom')) await new Promise(r => setTimeout(r, 200)); if (!op) return;
  await dealNext(); await new Promise(r => setTimeout(r, RM ? 0 : 160 * opK())); } }
// v11.1: Tap (or Enter on) any flipped card in the pack to see it big, for reading the small print
function zoomCard(slot){
  if (!op || op.el.querySelector('.zoom')) return;
  const mc = slot.querySelector('.mc.flipped'), fr = mc && mc.querySelector('.front'); if (!fr) return;
  const q = slot.id === 'eslot' ? op.queue.find(x => x.energy) : op.queue.find(x => op.slotOf && op.slotOf.get(x) === slot);
  let info = '';
  if (q && !q.energy){ const c = cardOf(q.code, q.num), s = SETS[q.code];
    info = `<div class="zoom-name">${esc(c.name)}</div><div class="zoom-set">${esc(s.name)}<span>${numLabel(s,c)}</span></div>
      <div class="zoom-val">${q.slab ? 'GEM 10 · ' : ''}${money(q.v)}${slot.classList.contains('new') ? '<span class="zoom-new">NEW!</span>' : ''}</div>`;
    // v16.1: Grade straight from the big view, same rules as the Grade button under the card
    const gb = slot.querySelector('.gradebtn');
    if (gb && !gb.disabled) info += `<button class="btn zoom-grade" type="button" data-zgrade="${esc(gb.dataset.grade)}">Grade it · ${money(gradeFee(q.v))}</button><div class="zoom-tap">${q.gem ? 'This one looks mint: graded, it comes back a Gem Mint 10.' : 'Comes back graded 6 to 10'}. Every grade can go in your binder, or you can sell it. PSA ${psaTier(q.v)[2]} service price.</div>`;
    else if (op.done && !op.settled && op.cfg.isNew && !q.slab && !q.graded && q.v < GRADING.min) info += `<div class="zoom-tap">Grading is for cards worth ${money(GRADING.min).replace('.00','')} or more.</div>`; }
  else { const n = fr.querySelector('.gn'); info = `<div class="zoom-name">${esc(n ? n.textContent : 'Energy')}</div><div class="zoom-set">Basic energy</div>`; }
  const f = [...fr.classList].find(c => c.startsWith('f-')) || 'f-R';
  const w = document.createElement('div'); w.className = 'spot zoom'; w.setAttribute('role','dialog'); w.setAttribute('aria-modal','true'); w.setAttribute('aria-label','Card, shown big');
  w.setAttribute('style', mc.getAttribute('style') || '');
  w.innerHTML = `<div class="spot-in"><div class="rockwrap"><div class="spot-card card3d rock ${f}${q && !q.energy ? glint(q.code, q.num) : ''}" style="${esc(mc.getAttribute('style') || '')}">${fr.innerHTML}<div class="gloss"></div></div></div>
    <div class="zoom-info">${info}<button class="btn zoom-x" type="button">Close</button><div class="zoom-tap">Tap anywhere or press Esc to go back</div></div></div>`;
  w.querySelectorAll('img[data-hi]').forEach(im => { im.src = im.dataset.hi; }); // v20.9: the big scan for the big view
  op.el.appendChild(w); op.zoomFrom = slot; w.querySelector('.zoom-x').focus({preventScroll:true});
  w.addEventListener('click', ev => { ev.stopPropagation(); const zg = ev.target.closest('[data-zgrade]'); unzoom();
    if (zg){ const b = op && op.el.querySelector(`.gradebtn[data-grade="${zg.dataset.zgrade}"]`); if (b) gradeCard(+zg.dataset.zgrade, b); else { toast('That card’s Grade button is gone, so it may already be graded or the pack kept.'); } } });
}
function unzoom(){ const w = op && op.el.querySelector('.zoom'); if (!w) return false;
  w.classList.add('out'); setTimeout(() => w.remove(), 250); const s = op.zoomFrom; op.zoomFrom = null; if (s && s.isConnected) s.focus({preventScroll:true}); return true; }
function spotlight(){
  if (!op || RM) return; const best = op.queue.filter(q => !q.energy && !q.slab).sort((a,b) => b.v - a.v)[0]; if (!best) return;
  const c = cardOf(best.code, best.num), s = SETS[best.code], r = rarityOf(best.v);
  const w = document.createElement('div'); w.className = 'spot r-' + r; w.setAttribute('role','button'); w.setAttribute('aria-label','Best pull. Tap to continue.');
  w.innerHTML = `<div class="spot-in"><div class="spot-k">${r === 'ultra' ? 'ULTRA RARE PULL' : r === 'rare' ? 'RARE PULL' : 'BEST PULL'}</div>
    <div class="spot-card card3d rock f-${esc(best.f)}${glint(best.code, best.num)}" style="--hue:${hueOf(best.code)}">${faceHtml(best.code, best.num, best.f)}<div class="shine"></div><div class="gloss"></div>${finBadge(best.f)}</div>
    <div class="spot-n"><b>${esc(c.name)}</b><small>${esc(s.name)} · ${numLabel(s,c)}</small></div><div class="spot-v">${money(best.v)}</div><div class="spot-tap">Tap to continue</div></div>`;
  op.el.appendChild(w); if (r !== 'common') sparks(innerWidth/2, innerHeight*.4, r === 'ultra' ? 90 : 40, true);
  const go = () => { if (!w.isConnected) return; w.classList.add('out'); setTimeout(() => w.remove(), 300); };
  w.addEventListener('click', ev => { ev.stopPropagation(); go(); }); setTimeout(go, r === 'common' ? 1800 : 3200);
}
function finishPack(){
  if (!op || op.done) return; op.done = true; opPlay(false); op.el.classList.add('done'); sfx.done(); setTimeout(spotlight, 350); rvStats();
  const P = op.cfg.price, win = op.total > P;
  // v27: one pack's panel already shows the total and the new cards, so its line only says how it went
  op.el.querySelector('#opres').innerHTML = op.el.querySelector('#rvpanel') ? (win ? `<span class="rv-win">You beat the ${money(P)} price!</span>` : `Under the ${money(P)} price this time.`)
    : `${op.newCount ? `<span class="newsum">${op.newCount} new for your binder</span> · ` : ''}${op.n === 3 ? 'Three-pack total' : op.two ? 'Two-pack total' : 'Pack total'} <b>${money(op.total)}</b> · ${win ? 'beat the ' + money(P) + ' price!' : 'under the ' + money(P) + ' price.'}`;
  op.el.querySelector('#opres').insertAdjacentHTML('beforeend', '<div class="zoomhint">Tap any card to see it big.</div>');
  if (win){ banner('PROFIT!'); }
  op.el.querySelector('#opctl').innerHTML = `<button class="btn" id="opkeep">${esc(op.cfg.keepLabel)}</button><button class="btn ghost" id="opsell">Sell back for ${money(op.total * op.cfg.sellRate / 100)}</button>`;
  // v10.8: good pulls ($20+) can be sent for grading before the pack is kept or sold
  if (op.cfg.isNew && op.slotOf){ let n = 0;
    op.queue.forEach((q, i) => { const el = op.slotOf.get(q); if (!el || q.slab || q.energy || q.v < GRADING.min) return; n++;
      el.insertAdjacentHTML('beforeend', `<button class="gradebtn" data-grade="${i}" aria-label="Grade ${esc(cardOf(q.code,q.num).name)} for ${money(gradeFee(q.v))}">Grade · ${money(gradeFee(q.v))}</button>`); });
    if (n) op.el.querySelector('#opres').insertAdjacentHTML('beforeend', `<div class="gradehint">${n === 1 ? 'A good pull!' : n + ' good pulls!'} Send ${n === 1 ? 'it' : 'any of them'} for grading at PSA’s own prices (from ${money(GRADING.fee)} a card, more for cards worth over ${money(GRADING.psa[0][0]).replace('.00','')}): it comes back a PSA 6 to 10 (newer cards come back 10 more often than old ones) (you keep any grade, or sell it).${op.queue.some(q => q.gem) ? ' The one marked “✦ Looks mint” comes back a Gem Mint 10 if you grade it.' : ''} Nothing is graded unless you tap Grade.</div>`); }
}
function opTotals(){ const P = op.cfg.price;
  const tt = op.el.querySelector('#opres b'); if (tt) tt.textContent = money(op.total);
  const sb = op.el.querySelector('#opsell'); if (sb) sb.textContent = 'Sell back for ' + money(op.total * op.cfg.sellRate / 100);
  op.el.querySelector('#optot').textContent = `${op.cfg.title}: ${money(P)} · Pack after grading: ${money(op.total)}`; rvStats(); }
// v18.1: Every good pull grades on its own.
// No silent returns: a tap that can't grade says why, and the busy flag belongs to the card being graded and is always cleared.
// v18.10:
// every refusal now says why, and an error shows on screen instead of vanishing (v77: the log of each tap is gone)
async function gradeCard(i, btn){
  try { await gradeCard1(i, btn); }
  catch (e){ console.error('grading', e); toast('Grading hit an error: ' + (e && e.message || e) + '.');
    if (btn && btn.isConnected && btn.textContent === 'Grading…'){ btn.disabled = false; btn.textContent = 'Grade · ' + money(gradeFee(op.queue[i].v)); } }
}
async function gradeCard1(i, btn){
  if (!op){ toast('This pack isn’t open any more.'); return; } const q = op.queue[i];
  if (!q){ toast('Couldn’t find that card in the pack. Close and reopen the big view, then try again.'); return; }
  if (q.graded){ toast('That card is already graded.'); return; }
  if (q.slab){ toast('That card is already a graded slab.'); return; }
  if (q.v < GRADING.min){ toast(`Grading is for cards worth ${money(GRADING.min)} or more.`); return; }
  if (op.settled){ toast('This pack is already in your binder, so its cards can’t be graded now.'); return; }
  if (op.grading && op.grading !== q && op.el.querySelector('.slabwow')){ toast('One card at a time: finish the grading result that’s open first.'); return; }
  if (!vstateLoaded){ toast('Your game wallet isn’t loaded yet. Try again in a moment.'); return; }
  const fee = gradeFee(q.v);
  if (vstate.wallet < fee){ toast(`Grading this card costs ${money(fee)} (PSA ${psaTier(q.v)[2]}) and you have ${money(vstate.wallet)} of game money.`); return; }
  const o = op, el = o.slotOf.get(q); o.grading = q;
  try {
    btn.disabled = true; btn.textContent = 'Grading…';
    vstate.wallet = +(vstate.wallet - fee).toFixed(2); vstate.spent = +(vstate.spent + fee).toFixed(2); vstate.graded = (vstate.graded || 0) + 1;
    q.graded = true; o.total = +(o.total - q.v).toFixed(2); opTotals();
    const yr = setYear(q.code), g = q.gem ? 10 : rollGrade(yr), m = gradeMult(g, q.v, yr);
    const sl = {...q, raw:q.v, v:+(q.v * m).toFixed(2), mult:m, grade:g, fee, slab:{cert: newCert(), date: today()}};
    delete sl.gem;
    vaultSlab(sl); // in the vault straight away, so closing mid-reveal never loses the card or the fee
    btn.remove(); if (el){ el.classList.add('graded'); const mt = el.querySelector('.mintag'); if (mt) mt.remove(); }
    const choice = await slabWow(sl, true), val = el && el.querySelector('.val');
    if (choice === 'sell'){ const sv = +(sl.v * 0.8).toFixed(2); if (!dropSlab(null, sl.slab.cert)) return;   // v99: no slab, no money
      vstate.wallet = +(vstate.wallet + sv).toFixed(2); vstate.sold = +(vstate.sold + sv).toFixed(2); if (val) val.textContent = `${g} · sold ${money(sv)}`; }
    else if (val) val.textContent = `Graded ${g} · in your binder`;
    saveVState();
  } finally { if (o.grading === q) o.grading = null; }
}
// v18.1: the Grade button whose spot a press landed on, whatever was drawn on top of it (a neighbouring card's glow, sparkles, a tag)
function gradeBtnAt(x, y){
  if (!op || !op.done || op.settled) return null;
  for (const b of op.el.querySelectorAll('.gradebtn:not(:disabled)')){ const r = b.getBoundingClientRect();
    if (r.width && x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 4 && y <= r.bottom + 4) return b; }
  return null;
}
function opAgain(){ op.cfg.again(); }
document.addEventListener('click', e => {
  if (!op) return;
  // v16.2/v18.1: a press on a Grade button's spot grades that card, whatever element took the click
  // (v16.2 only looked inside the card that was hit, so a neighbour's glow or a tag on top made the button dead)
  if (op.el.contains(e.target) && !e.target.closest('.zoom,.slabwow,.spot')){ const gb = gradeBtnAt(e.clientX, e.clientY);
    if (gb){ e.preventDefault(); e.stopPropagation(); gradeCard(+gb.dataset.grade, gb); return; }
  }
  const t = e.target.closest('button,[role=button]'); if (!t || !op.el.contains(t)) return;
  if (t.closest('.zoom')) return;
  if (t.classList.contains('zoomable')){ zoomCard(t); return; }
  if (t.id === 'pkmore') addMorePacks();
  else if (t.classList.contains('pk')) tearPack();
  else if (t.id === 'deck') deckTap();
  else if (t.id === 'opplay') opPlay(!op.playing);
  else if (t.id === 'opflop') opFlop();
  else if (t.id === 'opbest') opBest();
  else if (t.id === 'opnext') dealNext();
  else if (t.id === 'opall') flipRest();
  else if (t.id === 'opmute'){ prefs.mute = !prefs.mute; savePrefs(); t.innerHTML = muteLbl(); t.setAttribute('aria-label', prefs.mute ? 'Sound off' : 'Sound on'); }
  else if (t.id === 'opspeed'){ prefs.rvFast = !prefs.rvFast; savePrefs(); t.innerHTML = speedLbl(); t.setAttribute('aria-pressed', String(!!prefs.rvFast)); }
  else if (t.id === 'opshow'){ prefs.showcase = prefs.showcase === false; savePrefs(); t.innerHTML = showLbl(); t.setAttribute('aria-pressed', String(prefs.showcase)); if (!prefs.showcase && op.scEnd) op.scEnd(); }
  else if (t.id === 'opclose'){ closeOpening(); }
  else if (t.id === 'opkeep' || t.id === 'opsell'){ if (op.settled || op.grading) return; op.settled = true; op.el.querySelectorAll('.gradebtn,.gradehint').forEach(b => b.remove()); op.cfg.settle(t.id === 'opsell', op.total); const again = op.cfg.canAgain();
    op.el.querySelector('#opctl').innerHTML = `${again ? `<button class="btn" id="opagain">${op.cfg.againLabel ? esc(op.cfg.againLabel()) : `Open another (${money(op.cfg.price)})`}</button>` : ''}${t.id === 'opkeep' && op.cfg.isNew ? '<button class="btn ghost" id="opbinder">See my binder</button>' : ''}<button class="btn ghost" id="opclose">${esc(op.cfg.backLabel || 'Back to the game')}</button>`; }
  else if (t.id === 'opbinder'){ fp.bset = ''; fp.page = 0; fp.sort = 'set'; fp.only = '';
    // closing pops the pack's history entry; change page only after that, or the pop would undo it
    const go = () => { location.hash = 'vbinder'; }, willPop = layerOn && history.state && history.state.ppbLayer;
    if (willPop) window.addEventListener('popstate', () => setTimeout(go, 0), {once:true}); closeOpening(); if (!willPop) go(); }
  else if (t.id === 'opagain') opAgain();
  else if (t.dataset.grade != null) gradeCard(+t.dataset.grade, t);
}, true);
document.addEventListener('keydown', e => {
  if (!op) return;
  if (e.key !== 'Escape' && e.target.closest && e.target.closest('.rv-ctl,.op-top') && !op.el.querySelector('.zoom')) return;   // v90: the buttons work during a show too
  if (op.el.querySelector('.showcase') && (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter')){ e.preventDefault(); op.scEnd && op.scEnd(); return; }
  if (op.el.querySelector('.zoom') && (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter')){ e.preventDefault(); unzoom(); return; }
  if ((e.key === ' ' || e.key === 'Enter') && !op.srSkip && e.target.classList && e.target.classList.contains('zoomable')){ e.preventDefault(); zoomCard(e.target); return; }
  if (e.key === 'Escape'){ e.preventDefault(); closeOpening(); return; }
  if (e.key === ' ' || e.key === 'Enter'){ if (op.srSkip){ e.preventDefault(); op.srSkip(); return; } if (e.target.closest && e.target.closest('button:not(#opnext)')) return; e.preventDefault(); if (!op.torn) tearPack(); else if (!op.done) opPlay(!op.playing); }
});


/* ---------- fantasy packs: any card from any set you own cards in; wins go to a virtual binder ---------- */
/* PACK-CONFIG START (tools/test/pack-sim.js reads this block, so the odds table always matches the live config) */
// v16: Packs and blisters draw only from these sets,
// so repeats and duplicates actually turn up. Every Mega Evolution era set plus 30th Celebration.
// v19.4: null means every set the site has
const FP_SETS = null;
// v10.8: a 7th band for the four $1,000+ cards, so the very top can be aimed at on its own
const FP_BANDS = [[0,1],[1,5],[5,20],[20,100],[100,300],[300,1000],[1000,1e9]];
const FP_BAND_NAME = ['Bulk (under $1)','$1–5','$5–20','$20–100','$100–300','$300–1,000','$1,000+'];
// v10.3: cheaper packs, most of them duds, with a long tail of big wins.
// Tuned (in US dollars) by simulating 200,000 packs per tier on the full price list: about 80% average return,
// a pack beats its price roughly 1 time in 5 to 8, and 1 in 250 is a killer pack where every slot is $20+.
const FP_GOD = [[3,.80],[4,.17],[5,.025],[6,.005]];
// v11: packs are laid out like real boosters. Bulk slots hold plain (non-foil) cards, one slot is always a reverse holo
// (or a ball/pattern foil), and holos turn up in the rare and hit slots. A slot is a band number, a list of [band, odds],
// or {k, b} where k picks the kind of card ('plain', 'rev', 'holo' or 'any') and b is a band or a list of [band, odds].
const RARE_RX = /\b(ex|EX|GX|V|VMAX|VSTAR|BREAK|Prism Star|Radiant|Shining)\b/;
const fpKind = f => f === 'R' ? 'plain' : f === 'H' || f === '1st' ? 'holo' : 'rev';
const slotSpec = s => s && typeof s === 'object' && !Array.isArray(s) ? s : {k:'any', b:s};
const P0 = {k:'plain', b:0}, REV = {k:'rev', b:[[0,.7],[1,.25],[2,.04],[3,.01]]};
// v11: The Lucky Pack now has
// a reverse holo slot, a holo rare slot and a lucky slot, so a third of packs beat $5 and a few go well past it.
// v10.8: every tier has a long shot at about 10× its price, tuned with tools/test/pack-sim.js
// v16:
// re-tuned on the 30th Celebration + Mega Evolution pool. The filler slots are cheaper, so a typical pack is worth less,
// and that value moves into the hit slots: $100+ and $300+ cards, killer packs and Gem Mint slabs all come up several times
// more often. The pool's dearest card is about US$564, so there is no $1,000+ band to aim at any more.
const FP_TIERS = [
  {id:'lucky', name:'Lucky Pack', price:5, sell:80, god:1/400, godSlot:[[1,.45],[2,.45],[3,.10]],
   blurb:'9 cards from 30th Celebration and the Mega Evolution sets: mostly bulk, a reverse holo, a holo and a lucky slot that can land a $300+ chase card.',
   slots:[P0,P0,P0,P0,P0, P0,
     {k:'rev', b:0},
     {k:'holo', b:[[0,.95],[1,.05]]},
     {k:'any', b:[[0,.9889],[3,.008],[4,.0025],[5,.0006]]}]},
  {id:'spark', name:'Pocket Pack', price:25, sell:80, god:1/200, gem:1/100, blurb:'Mostly bulk, a reverse holo, two bonus cards and a hit slot that can land $20+, $100+ or a $300+ chase card.',
   slots:[P0,P0,P0,P0,P0, REV, [[0,.7],[1,.3]],[[0,.7],[1,.3]], [[0,.2],[1,.396],[2,.25],[3,.13],[4,.02],[5,.004]]]},
  {id:'aura', name:'Super Booster', price:100, sell:80, god:1/150, gem:1/60, blurb:'A reverse holo, two $1–5 cards, two bonus cards and a hit slot that’s $20+ half the time and $100+ one time in five.',
   slots:[P0,P0,P0, REV, 1,1, [[1,.5],[2,.5]], [[1,.5],[2,.5]], [[2,.5],[3,.3],[4,.17],[5,.03]]]},
  {id:'master', name:'Ultra Booster', price:250, sell:80, god:1/120, gem:1/30, godSlot:[[3,.55],[4,.30],[5,.15]], blurb:'A reverse holo, $1–20 bonus cards and a chase slot that’s always $20+, $100+ more than a third of the time, and a $300+ chase card nearly one time in five.',
   slots:[P0,P0, REV, 1,1,2, [[1,.5],[2,.5]], [[2,.8],[3,.2]], [[3,.62],[4,.20],[5,.18]]]},
  // v19.4. v19.5 ():
  // 9 cards and an energy. No bulk: two $1–5 cards, three $1–20, two $5–100, a $20+ slot and a chase slot that can land $1,000+.
  {id:'blister', name:'Blister', price:500, sell:80, gem:1/20, blurb:'Nine big cards, no bulk.',
   slots:[1,1, [[1,.5],[2,.5]],[[1,.5],[2,.5]],[[1,.5],[2,.5]], [[2,.6],[3,.4]],[[2,.6],[3,.4]], [[3,.7],[4,.27],[5,.03]], [[3,.37],[4,.4],[5,.2],[6,.03]]]},
];
// Gem Mint 10 slabs: the game's own estimate of a graded copy, raw price × these (not a market quote)
const GEM_MULT = v => v >= 300 ? 5 : v >= 100 ? 4 : 3;
// Half grades are this game's own scale. Graded value = raw × these, a made-up game rule like GEM_MULT (not a market quote).
// v18.4: the fee is
// PSA's per-card price for the cheapest service whose Max Insured Value covers the card, as listed on
// https://www.psacard.com/services/tradingcardgrading (read 5 Dec 2026, US$). Bulk ($31.99) is left out: it needs a paid
// Collectors Club membership and 15+ cards. The card's market price stands in for the value you'd declare to PSA.
// Check that page and update these when PSA changes its prices.
// v19.6: PSA gives whole
// grades here (no 9.5, which PSA doesn't award), and the odds depend on when the card's set came out. Read 6 Dec 2026:
// pokeinvest.io/gem-rates puts PSA 10s at 62.5% of graded 2023+ cards and 13.3% of pre-2003 cards; its Base Set page has
// 9.3% PSA 10 and 23.7% PSA 9 (265,043 of 1,117,051); gradingmetric.com's submission sample (modern Pokémon 2022–25) came
// back 21.5% PSA 10, 45.3% PSA 9, 33.2% 8 or lower. Population reports run high (people only send cards that look perfect)
// and one submitter's results run low, so these sit between them. A pulled card is fresh from the pack, so the odds are for
// pack-fresh cards. Graded value = raw × mult: the game's own estimate (not a market quote); a PSA 9 of a modern card is worth
// about raw, and a PSA 10 of an old card is worth many times raw.
const GRADING = {min:20,
  eras:[
    {from:2020, name:'Sword & Shield on', odds:[[6,.02],[7,.04],[8,.11],[9,.38],[10,.45]], mult:{6:.45, 7:.55, 8:.7, 9:1.1, 10:2.5}},
    {from:2011, name:'2011–2019', odds:[[6,.04],[7,.07],[8,.17],[9,.40],[10,.32]], mult:{6:.5, 7:.6, 8:.8, 9:1.3, 10:3.5}},
    {from:2003, name:'2003–2010', odds:[[6,.06],[7,.10],[8,.24],[9,.40],[10,.20]], mult:{6:.5, 7:.65, 8:.9, 9:1.6, 10:5}},
    {from:0, name:'before 2003', odds:[[6,.15],[7,.17],[8,.30],[9,.28],[10,.10]], mult:{6:.55, 7:.75, 8:1.1, 9:2.5, 10:10}}],
  psa:[[500,39.99,'Value'],[1000,59.99,'Standard'],[1500,79.99,'Priority'],[2500,199,'Express'],[5000,349,'Super Express'],[10000,599,'Premier']], psaRead:'5 Dec 2026'};
GRADING.fee = GRADING.psa[0][1]; // the lowest fee, for "from …" wording
const psaTier = v => GRADING.psa.find(t => v <= t[0]) || GRADING.psa[GRADING.psa.length - 1];
const gradeFee = v => psaTier(v)[1];
// PSA's own names; the half grades stay only so slabs graded before v19.6 still have a label
const GRADE_NAME = {10:'GEM MINT', 9.5:'MINT+', 9:'MINT', 8.5:'NM-MT+', 8:'NM-MT', 7.5:'NEAR MINT+', 7:'NEAR MINT', 6:'EX-MT'};
const gradeEra = year => GRADING.eras.find(e => year >= e.from) || GRADING.eras[GRADING.eras.length - 1];
const gradeMult = (g, v, year) => g === 10 && year >= 2020 && v >= 100 ? 3 : gradeEra(year).mult[g];
/* PACK-CONFIG END */
function rollGrade(year){ const odds = gradeEra(year).odds; let r = Math.random(); for (const [g,p] of odds){ if (r < p) return g; r -= p; } return odds[odds.length - 1][0]; }
// a set's release year, from public/setinfo.json (loaded when a pack opens); a set it doesn't know counts as new
let REL = null;
function loadRel(){ if (REL) return; setInfoFile = setInfoFile || fetch('/setinfo.json?v=' + DATA_V.setinfo, {credentials:'same-origin'}).then(r => r.ok ? r.json() : {sets:{}}).catch(() => ({sets:{}}));
  setInfoFile.then(f => { const m = {}; for (const [k, v] of Object.entries((f && f.sets) || {})) if (v && v.released) m[k] = +String(v.released).slice(0, 4); REL = m; }); }
const setYear = code => (REL && REL[code]) || new Date().getFullYear();
function untilMidnight(){ const n = new Date(), m = new Date(n); m.setHours(24,0,0,0); const s = Math.max(0, Math.round((m - n) / 1000));
  return [Math.floor(s/3600), Math.floor(s/60) % 60, s % 60].map(x => String(x).padStart(2,'0')).join(':'); }
setInterval(() => { const el = document.getElementById('chipcd'); if (!el) return; const t = untilMidnight(); el.textContent = t;
  if (t === '00:00:00' && view.name === 'game' && !op) setTimeout(renderGame, 1500); }, 1000);
// v32: the coin is small, so from 10,000 up its amount is short ("$25K", "CA$14.4K", "CA$108K"): the full "CA$107,780" ran out of the
// coin and over the words beside it. The button's aria-label still says the full amount.
function chipMoney(v){ const t = money(v).replace('.00',''), m = t.match(/^(\D*)([\d,]+)(\.\d+)?$/); if (!m) return t;
  const n = +m[2].replace(/,/g, ''); if (n < 10000) return t;
  const k = n / 1000; return m[1] + (k >= 100 || k % 1 === 0 ? Math.round(k) : k.toFixed(1).replace(/\.0$/, '')) + 'K'; }
function chipHtml(){
  if (!vstateLoaded) return '';
  const s = streakInfo(), amt = dailyAmt(s.day), run = s.claimed ? s.day : s.day - 1;
  // the dots show this week of the run: five, filled up to today's place in it
  const base = Math.floor(Math.max(0, s.day - 1) / 5) * 5;
  const dots = [1,2,3,4,5].map(i => base + i).map(d => `<i class="${d <= run ? 'on' : ''}${!s.claimed && d === s.day ? ' next' : ''}"></i>`).join('');
  const nextAmt = s.claimed ? dailyAmt(s.day + 1) : amt;
  return `<div class="daily tile">
    <button class="chip d${(Math.max(1, s.day) - 1) % 5 + 1}${s.claimed ? ' used' : ''}" id="claim" ${s.claimed ? 'disabled aria-disabled="true"' : ''} aria-label="${'Day ' + s.day + ' ' + chipMoney(amt) + (s.claimed ? ', claimed today' : ': claim ' + money(amt))}">
      <span class="chip-face"><small>DAY ${s.day}</small><b>${chipMoney(amt)}</b></span></button>
    <div class="claimtxt${s.claimed ? ' used' : ''}" aria-hidden="true">${s.claimed ? 'Claimed!' : 'Claim'}</div>
    <div class="streak" role="img" aria-label="Streak: ${run} day${run === 1 ? '' : 's'} in a row">${dots}</div>
    <p class="hint">${s.claimed ? `Next claim in <b id="chipcd">${untilMidnight()}</b>. Day ${s.day + 1} pays ${money(nextAmt).replace('.00','')}.` : `Five days in a row: ${LADDER.map((a, i) => (i === (Math.max(1, s.day) - 1) % 5 ? '<b>' : '') + money(a).replace('.00','') + (i === (Math.max(1, s.day) - 1) % 5 ? '</b>' : '')).join(' → ')}, then back to ${money(LADDER[0]).replace('.00','')}. Miss a day and it starts again at day 1.`}</p>
  </div>`;
}
function fpItem(code, c, f){ // when both R and H share one price, keep one copy; holo-only cards keep H
  if (f === 'H' && c.h == null && finsOf(c, code).includes('R')) return null;
  const v = priceOf(c,f); if (v == null) return null;
  const ff = f === 'R' && (c.rh == null || RARE_RX.test(c.name)) ? 'H' : f;
  return {code, num:c.num, f:ff, v};
}
function setBands(code){ const bands = FP_BANDS.map(() => []);
  for (const c of SETS[code].cards) for (const f of finsOf(c, code)){ const e = fpItem(code, c, f); if (!e) continue; const b = FP_BANDS.findIndex(([lo,hi]) => e.v >= lo && e.v < hi); if (b >= 0) bands[b].push(e); }
  return bands; }
function fpPool(){
  const sets = (FP_SETS ? FP_SETS.filter(k => SETS[k]) : Object.keys(SETS)).filter(gameSet); // v24: no McDonald's. v19.4: every set again (v16 to v19.3: 30th Celebration + Mega Evolution only)
  const key = sets.join(','); if (fpCache && key === fpKey) return fpCache;
  // v11: one set of price bands per kind of card (plain, rev, holo) plus 'any', so a slot can ask for a reverse holo
  const kinds = {any: FP_BANDS.map(() => []), plain: FP_BANDS.map(() => []), rev: FP_BANDS.map(() => []), holo: FP_BANDS.map(() => [])};
  for (const code of sets) for (const c of SETS[code].cards) for (const f of finsOf(c, code)){
    const e = fpItem(code, c, f); if (!e) continue;
    const b = FP_BANDS.findIndex(([lo,hi]) => e.v >= lo && e.v < hi); if (b >= 0){ kinds.any[b].push(e); kinds[fpKind(e.f)][b].push(e); }
  }
  const bands = kinds.any;
  fpKey = key; fpCache = {sets, bands, kinds, mean: bands.map(meanV), kmean: Object.fromEntries(Object.entries(kinds).map(([k,v]) => [k, v.map(meanV)])), n: bands.reduce((a,b) => a + b.length, 0)};
  return fpCache;
}
function slotBand(slot){ slot = slotSpec(slot).b; if (typeof slot === 'number') return slot; let r = Math.random(); for (const [b,p] of slot){ if (r < p) return b; r -= p; } return slot[slot.length-1][0]; }
const oddsTxt = p => p >= .01 ? +(p*100).toFixed(1) + '%' : '1 in ' + Math.round(1 / p).toLocaleString('en-US');
const slotOdds = s => { const b = slotSpec(s).b; return typeof b === 'number' ? [[b, 1]] : b; };
function fpEV(tier, pool){ return tier.slots.reduce((n,s) => { const m = (pool.kmean && pool.kmean[slotSpec(s).k]) || pool.mean; return n + slotOdds(s).reduce((t,[b,p]) => t + p * (m[b] || pool.mean[b]), 0); }, 0); }
// chance that a pack holds at least one card from band `b0` up (not counting killer packs)
function fpChanceAtLeast(tier, b0){ let miss = 1; for (const s of tier.slots) miss *= 1 - slotOdds(s).reduce((t,[b,p]) => t + (b >= b0 ? p : 0), 0); return 1 - miss; }
function drawFantasy(tier){
  const god = Math.random() < (tier.god || 0);
  // v64.1: Each card is a fresh copy, like the shop's rollPack since v20.5.
  // drawSlots hands out the pool's own objects, and the rip screen writes which board a card belongs to onto the card (opQueue sets e.pk),
  // so when two Fantasy packs in one opening shared a card, both copies landed on the later board (Blister ×3 boards of 9, 8 and 10).
  const pack = drawSlots(god ? tier.slots.map(() => tier.godSlot || FP_GOD) : tier.slots, fpPool().kinds).map(e => ({...e}));
  pack.god = god;
  // v18.1: The lucky card no longer
  // arrives already slabbed.
  if (Math.random() < (tier.gem || 0)){
    const best = pack.filter(e => e.v >= GRADING.min).sort((a,b) => b.v - a.v)[0];
    if (best) pack[pack.indexOf(best)] = {...best, gem:true};
  }
  return pack;
}
function slabHtml(e, big){
  const s = SETS[e.code], c = cardOf(e.code, e.num);
  return `<div class="slab${big ? ' big' : ''}"><div class="slab-lbl"><div class="sl-l"><b>${esc(c.name)}</b><small>${esc(s.name)} · ${numLabel(s,c)} · ${esc(FIN_LABEL[e.f] || e.f)}</small><small>Cert ${esc(e.slab.cert)}</small></div><div class="sl-r"><span>${GRADE_NAME[e.grade ?? 10]}</span><b>${e.grade ?? 10}</b></div></div>
    <div class="slab-win"><div class="card3d f-${esc(e.f)}" style="width:auto;box-shadow:none;--hue:${hueOf(e.code)}">${faceHtml(e.code, e.num, e.f)}<div class="shine"></div></div></div>${big ? '<div class="slab-brand">PIKADEX GRADING · AUTHENTIC</div>' : ''}</div>`;
}
function slabWow(q, graded){
  return new Promise(res => {
    const raw = q.raw, sellV = +(q.v * 0.8).toFixed(2), g = q.grade ?? 10, top = g === 10;
    const w = document.createElement('div'); w.className = 'slabwow big' + (graded && !top ? ' calm' : ''); w.style.setProperty('--hue', hueOf(q.code)); w.setAttribute('role','dialog'); w.setAttribute('aria-label', graded ? 'Grading result' : 'Graded slab pulled');
    const head = !graded ? 'WOW!' : g === 10 ? 'GEM MINT!' : g === 9.5 ? 'WOW, 9.5!' : g >= 9 ? 'Nice, a 9!' : g >= 8 ? 'Graded!' : 'Back from grading, a bit worn';
    w.innerHTML = `<div class="sw-in"><div class="rockwrap"><div class="rock slabrock">${slabHtml(q, true)}<div class="gloss"></div></div></div><div class="sw-info"><div class="sw-wow">${head}</div><p class="sw-sub">${graded ? `It came back <b>${g} ${esc(GRADE_NAME[g])}</b>` : 'This one came back <b>graded Gem Mint 10</b>'}</p>
      <p class="sw-val">Raw ${money(raw)} × ${q.mult} = <b>${money(q.v)}</b> <small>est. graded value${q.fee ? ` (grading cost ${money(q.fee).replace('.00','')})` : ''}</small></p>
      <div class="sw-ctl"><button class="btn" data-sw="ship">📒 Put it in my binder</button><button class="btn ghost" data-sw="sell">Sell it for ${money(sellV)}</button></div></div></div>`;   // v34: every grade can be kept
    (op ? op.el : document.body).appendChild(w);
    if (graded && !top){ sfx.hit(); } else { sfx.ultra(); flash(1); }
    if (!RM && (!graded || top)) for (let k = 0; k < 3; k++) setTimeout(() => sparks(innerWidth/2 + (k-1) * innerWidth/4, innerHeight * .35, 50, true), k * 220);
    // v30.2: A grade below 10 has no
    // "ship" button, so focusing it threw before the click handler was set and "Sell it back" did nothing. Wire the buttons first,
    // then focus the first one; Escape picks the first button too.
    const done = v => { if (!w.isConnected) return; w.remove(); document.removeEventListener('keydown', key, true); res(v); };
    const key = ev => { if (ev.key === 'Escape'){ ev.preventDefault(); ev.stopPropagation(); done(w.querySelector('[data-sw]').dataset.sw); } };
    w.addEventListener('click', ev => { const b = ev.target.closest('[data-sw]'); if (!b) return; ev.stopPropagation(); done(b.dataset.sw); });
    document.addEventListener('keydown', key, true);
    const first = w.querySelector('[data-sw]'); if (first) first.focus();
  });
}
// v63: every slab gets its own cert number, never one another slab already has, so two graded copies of the same card
// never share an id (selling, trading or the result screen's "Sell it" finds exactly one slab by cert).
function newCert(){ const used = new Set((vstate.slabs || []).map(x => String(x.cert))); let c;
  do { c = String(Math.floor(1e7 + Math.random() * 9e7)); } while (used.has(c)); return c; }
// removes just one slab: this object if it is in the vault, else the first with this cert
function dropSlab(sl, cert){ const a = vstate.slabs || []; let i = sl ? a.indexOf(sl) : -1; if (i < 0 && cert != null) i = a.findIndex(x => String(x.cert) === String(cert));
  if (i >= 0) a.splice(i, 1); return i >= 0; }
function vaultSlab(q){ vstate.slabs = vstate.slabs || []; vstate.slabs.unshift({code:q.code, num:q.num, f:q.f, raw:q.raw, v:q.v, mult:q.mult, grade:q.grade ?? 10, cert:q.slab.cert, date:q.slab.date}); saveVState(); }
function drawSlots(slots, pools){ // pools: price bands (a set blister) or, v11, {any, plain, rev, holo} bands
  const out = [], used = new Set(), kinds = Array.isArray(pools) ? {any: pools} : pools;
  for (const s of slots){ let bands = kinds[slotSpec(s).k] || kinds.any, b = slotBand(s);
    while (b > 0 && !bands[b].length) b--; if (!bands[b].length){ bands = kinds.any; } if (!bands[b].length) b = bands.findIndex(x => x.length); if (b < 0) continue; const L = bands[b];
    let e, k = 0; do { e = L[Math.floor(Math.random() * L.length)]; } while ((used.has(e) || out.some(x => x.code === e.code && x.num === e.num && x.f === e.f)) && ++k < 20); used.add(e); out.push(e);
    // v16.1: two-card pictures (e.g. Delta Reign's Legendary Pyroduct 94/95) come out as a pair.
    // Either half brings the other, so a pair turns up about twice as often as a single card of its price.
    const pr = pairOf(e.code, e.num), pn = pr && pr.find(n => n !== e.num);
    if (pn != null && !out.some(x => x.code === e.code && x.num === pn)){
      const pc = cardOf(e.code, pn), pe = pc && (fpItem(e.code, pc, e.f === 'RH' ? 'RH' : 'R') || fpItem(e.code, pc, 'R'));
      if (pe){ e = {...e, pairOf: pn}; out[out.length - 1] = e; out.push({...pe, pairOf: e.num}); } } }
  return out;
}
function vbIsNew(e){ const h = vbHave(e.code, e.num); return !(+h[e.f] > 0); }
function vbCount(){ let n = 0, v = 0; for (const code in vb) for (const num in vb[code].c) for (const f in vb[code].c[num]){ const k = +vb[code].c[num][f] || 0; if (!k) continue; const c = cardOf(code,+num); n += k; v += k * ((c && (priceOf(c,f) ?? c.reg)) || 0); }
  for (const sl of vstate.slabs || []) if (cardOf(sl.code, sl.num)){ n++; v += +sl.v || 0; } return {n, v}; }   // v34: every slab
function addToVB(pack){ vbPut(pack); saveVState(); queueTidy(); }
const BLISTER = {price:5, sell:80, slots:[0,0,[[0,.55],[1,.33],[2,.09],[3,.025],[4,.005]]]};
function buyBlister(){
  const code = fp.bl && gameSet(fp.bl) ? fp.bl : null; if (!code) return;
  if (!db || !vstateLoaded){ fp.msg = 'Your game wallet isn’t reachable in this view. Reload the page to try again.'; return renderGame(); }
  if (vstate.wallet < BLISTER.price){ fp.msg = 'Not enough game money for a blister.'; return renderGame(); }
  const pack = drawSlots(BLISTER.slots, setBands(code)).map(e => ({...e})); if (!pack.length) return; // v64.1: own copies, as in drawFantasy
  vstate.wallet = +(vstate.wallet - BLISTER.price).toFixed(2); vstate.opened++; vstate.spent = +(vstate.spent + BLISTER.price).toFixed(2); saveVState(); fp.msg = '';
  const name = SETS[code].name;
  showOpening(pack, {tier:'blister', title:'Blister · ' + name, price:BLISTER.price, energy:false, sellRate:BLISTER.sell, keepLabel:'Add to my Virtual Collections', isNew: vbIsNew,
    settle(sell, total){
      if (sell){ vstate.wallet = +(vstate.wallet + total * BLISTER.sell / 100).toFixed(2); vstate.sold = +(vstate.sold + total * BLISTER.sell / 100).toFixed(2); }
      else { addToVB(pack.filter(e => !e.graded)); vstate.won = +(vstate.won + total).toFixed(2); }
      fp.recent.unshift({tier:'Blister · ' + name, total, sold:sell, best: pack.slice().sort((a,b) => b.v - a.v)[0]}); fp.recent = fp.recent.slice(0, 12); saveVState();
    },
    canAgain: () => vstate.wallet >= BLISTER.price, again(){ closeOpening(false, true); buyBlister(); }});
}
function buyFantasy(id){
  const tier = FP_TIERS.find(t => t.id === id); if (!tier) return;
  if (!db || !vstateLoaded){ fp.msg = 'Your game wallet isn’t reachable in this view. Reload the page to try again.'; return renderGame(); }
  if (vstate.wallet < tier.price){ fp.msg = `Not enough game money for a ${tier.name}. Claim your daily top-up for more.`; return renderGame(); }
  const pack = drawFantasy(tier); if (!pack.length) return;
  vstate.wallet = +(vstate.wallet - tier.price).toFixed(2); vstate.opened++; vstate.spent = +(vstate.spent + tier.price).toFixed(2); saveVState(); fp.msg = '';
  // v19.5: The Blister's offer is two more for $500; other packs, one more at half price
  // v29.5: on a phone
  // or tablet the Blister offer is one more pack (two boards), like the other packs; three boards stay on a computer
  const phoneLim = matchMedia('(pointer:coarse), (max-width:820px)').matches;
  const packs = [pack], isB = tier.id === 'blister' && !phoneLim, moreN = isB ? 2 : 1, morePrice = isB ? tier.price : +(tier.price / 2).toFixed(2);
  // v23.10: No energy cards in the Pack game, like the shop
  showOpening(pack, {tier:tier.id, title:tier.name, price:tier.price, energy:false, sellRate:tier.sell, keepLabel:'Add all to my Virtual Collections', isNew: vbIsNew, god: pack.god,
    morePrice, canMore: () => vstate.wallet >= morePrice,
    moreLabel: isB ? `Make it 3 packs for ${money(tier.price * 2).replace('.00', '')} · add ${money(morePrice).replace('.00', '')}` : `Add a 2nd pack for half price · ${money(morePrice)}`,
    more(){ if (vstate.wallet < morePrice){ toast('Not enough game money for more packs.'); return null; }
      const ps = Array.from({length:moreN}, () => drawFantasy(tier)).filter(p => p.length); if (ps.length < moreN) return null;
      vstate.wallet = +(vstate.wallet - morePrice).toFixed(2); vstate.opened += moreN; vstate.spent = +(vstate.spent + morePrice).toFixed(2); saveVState(); packs.push(...ps); return ps; },
    settle(sell, total){ const all = packs.flat();
      if (sell){ vstate.wallet = +(vstate.wallet + total * tier.sell / 100).toFixed(2); vstate.sold = +(vstate.sold + total * tier.sell / 100).toFixed(2); }
      else { addToVB(all.filter(e => !e.slab && !e.graded)); vstate.won = +(vstate.won + total).toFixed(2); }
      fp.recent.unshift({tier: tier.name + (packs.length > 1 ? ' ×' + packs.length : ''), total, sold:sell, best: all.slice().sort((a,b) => b.v - a.v)[0]}); fp.recent = fp.recent.slice(0, 12);
      saveVState();
    },
    canAgain: () => vstate.wallet >= tier.price, again(){ closeOpening(false, true); buyFantasy(tier.id); }});
}
function renderFantasy(){
  const pool = fpPool(), {n:vbn, v:vbv} = vbCount();
  const buyBtn = (attr, price, label) => !vstateLoaded ? `<button class="btn buy" ${attr} disabled>Loading…</button>`
    : vstate.wallet >= price ? `<button class="btn buy" ${attr}>${label}</button>`
    : `<button class="btn buy short" disabled>Need ${money(price - vstate.wallet)} more</button>`;
  const packArt = (id, word) => `<div class="shop-pk t-${id}" aria-hidden="true"><div class="spk-in"><div class="spk-crimp"></div><div class="spk-ball">${PK_BALL}</div><div class="spk-brand">PIKADEX</div><div class="spk-word">${esc(word)}</div><div class="spk-foil"></div><div class="spk-crimp b"></div></div></div>`;
  const vsets = vbSets(), slabs = (vstate.slabs || []).filter(sl => cardOf(sl.code, sl.num));
  // v19.3: The packs are the show. One slim bar for game money, the daily chip and the binder, then all five
  // packs in one even row (a swipe row on narrower screens), each on its own stage with light rays, sparkles and three cards it can
  // pull fanned behind it. The bling goes up with the price. "Can pull" cards come from the $300–1,000 band, which every fantasy
  // pack's last slot can land; the blister's come from its own set's $100–300 and $20–100 bands, the most a blister can land.
  const uniq = list => list.filter((e, i, a) => a.findIndex(x => x.code === e.code && x.num === e.num) === i);
  const chase = uniq(pool.bands[5].slice().sort((a, b) => b.v - a.v));
  const fanOf = (list, start) => list.length ? uniq([0, 1, 2].map(k => list[(start + k) % list.length])) : [];
  const fanHtml = cards => cards.length ? `<div class="pg-fan">${cards.map((e, i) => { const u = realArtUrl(e.code, e.num, true);
    return `<span class="pg-fc f${i}">${u ? `<img src="${u}" alt="" loading="lazy" decoding="async" data-err="rm">` : ''}</span>`; }).join('')}</div>` : '';
  const spark = n => Array.from({length:n}, (_, i) => `<i style="left:${6 + (i * 37) % 88}%;top:${6 + (i * 53) % 84}%;animation-delay:${(i * .41 % 2.6).toFixed(2)}s"></i>`).join('');
  const stage = (id, word, cards, lv) => `<div class="pg-stage" aria-hidden="true"><div class="pg-rays"></div><div class="pg-sp">${spark(3 + lv * 3)}</div>${fanHtml(cards)}${packArt(id, word)}</div>`;
  const pull = (e, lbl) => e ? `<p class="pg-pull">${lbl} <b>${esc(cardOf(e.code, e.num).name)}</b> <span class="num">${money(e.v)}</span></p>` : '';
  const LV = {lucky:1, spark:2, aura:3, master:4}, START = {lucky:9, spark:6, aura:3, master:0};
  return `
    <div class="pg-bar tile"><div class="pg-money"><span class="lbl">Game money</span><b>${vstateLoaded ? money(vstate.wallet) : '…'}</b><small>${(vstate.opened || 0).toLocaleString()} packs opened · ${money(vstate.won || 0)} in cards won</small></div>
      ${chipHtml()}
      <a class="pg-vb" href="#shop"><span class="vbj-ic" aria-hidden="true">🛒</span><span><b>Pika Mart</b><small>boxes, ETBs and packs</small></span><span class="vbj-go" aria-hidden="true">›</span></a>
      <a class="pg-vb" href="#vbinder"><span class="vbj-ic" aria-hidden="true">📒</span><span><b>Virtual Collections</b><small>${vbn.toLocaleString()} cards · ${money(vbv)}${slabs.length ? ` · ${slabs.length} PSA 10${slabs.length === 1 ? '' : 's'}` : ''}</small></span><span class="vbj-go" aria-hidden="true">›</span></a></div>
    ${fp.msg ? `<div class="note">${esc(fp.msg)}</div>` : ''}
    <div class="pg-shelf">
      ${FP_TIERS.slice().sort((a, b) => a.price - b.price).map((t, i) => { const lv = Math.min(4, i + 1), cards = fanOf(chase, (9 - i * 3 + 12) % 12), ok = vstateLoaded && vstate.wallet >= t.price;
        return `<button type="button" class="pg-pack lv${lv} t-${t.id}" data-fbuy="${t.id}" ${ok ? '' : 'disabled'} aria-label="${esc(t.name)} ${money(t.price)}: open one">
          ${stage(t.id, t.name.split(' ')[0].toUpperCase(), cards, lv)}
          <span class="pg-info"><span class="pg-name">${esc(t.name)}</span><span class="pg-price">${money(t.price)}</span>
          <span class="pg-go">${!vstateLoaded ? 'Loading…' : ok ? 'Tap to open' : 'Need ' + money(t.price - vstate.wallet) + ' more'}</span></span></button>`; }).join('')}
    </div>
    <p class="hint pg-pool">Packs draw from all ${pool.sets.length} sets: ${pool.n.toLocaleString()} cards and finishes. After you pick a pack you can add a second one for half price before you tear it. Wins go into your Virtual Collections, separate from your real collection.</p>
    ${fp.recent.length ? `<h2>This session</h2><ul class="pulls">${fp.recent.map(r => `<li><span>${esc(r.tier)} · best: ${esc(cardOf(r.best.code,r.best.num).name)} <small class="hint">${money(r.best.v)}</small></span><span class="num">${money(r.total)} · ${r.sold ? 'sold' : 'kept'}</span></li>`).join('')}</ul>` : ''}
    <p class="hint vbfoot">Everything you keep goes into your <a href="#vbinder">Virtual Collections</a>.</p>`;
}


/* ---------- v11: It lives in this
   site's own database (D1, collection vbinder, one record per set; wallet and slabs in vgame/state), behind the login. */
function vbSets(){ const tc = new Set([...vbTens().values()].map(sl => sl.code));
  return [...new Set(Object.keys(vb).concat([...tc]))].filter(code => gameSet(code) && (tc.has(code) || Object.values(vb[code].c).some(h => Object.values(h).some(k => +k > 0)))).sort((a,b) => SETS[a].name.localeCompare(SETS[b].name)); }
function vbItems(){
  const vsets = vbSets(); if (fp.bset && !vsets.includes(fp.bset)) fp.bset = '';
  const items = [];
  // v29: a PSA 10 sits in its card's pocket, in place of the raw card
  const tens = vbTens(), tl = [...tens.values()], slabN = vbSlabN();
  for (const code of (fp.bset ? [fp.bset] : vsets)){ const c0 = (vb[code] && vb[code].c) || {}, ts = tl.filter(sl => sl.code === code);
    const nums = [...new Set(Object.keys(c0).map(Number).concat(ts.map(sl => +sl.num)))].sort((a,b) => a-b);
    for (const num of nums){ const c = cardOf(code,num); if (!c) continue;
      for (const f of new Set(Object.keys(c0[num] || {}).concat(ts.filter(sl => +sl.num === num).map(sl => sl.f)))){
        const sl = tens.get(vkey(code, num, f)); if (sl){ items.push({code, num, f, k:(slabN.get(vkey(code, num, f)) || 1) + (+(c0[num] || {})[f] || 0), v:sl.v, slab:sl}); continue; }
        const k = +(c0[num] || {})[f] || 0; if (k) items.push({code, num, f, k, v: priceOf(c,f) ?? c.reg ?? 0}); } } }
  let out = fp.only === 'foil' ? items.filter(it => isFoil(it.f)) : fp.only === 'slab' ? items.filter(it => it.slab) : items;
  if (fp.sort === 'value') out = out.slice().sort((a,b) => b.v - a.v);
  else if (fp.sort === 'name') out = out.slice().sort((a,b) => cardOf(a.code,a.num).name.localeCompare(cardOf(b.code,b.num).name));
  return {vsets, items, out};
}
function pocketHtml(it, i){ const c = cardOf(it.code,it.num);
  if (it.slab){ const g = it.slab.grade ?? 10;
    return `<div class="vpocket isslab" role="button" tabindex="0" data-vbi="${i}" aria-label="View ${esc(c.name)}, PSA ${g}${GRADE_NAME[g] ? ' ' + esc(GRADE_NAME[g]) : ''}${it.k > 1 ? ', ' + it.k + ' copies' : ''}, full screen">${slabHtml({...it.slab, slab:{cert:it.slab.cert}}, false)}${it.k > 1 ? `<span class="vk">×${it.k}</span>` : ''}<span class="val">PSA ${g} · ${money(it.v)}</span>${vbRawN(it.code, it.num, it.f) ? vGradeBtn(it.code, it.num, it.f, priceOf(c, it.f) ?? c.reg ?? 0, 'vg-pocket') : ''}</div>`; }   // v63: raw copies left beside the slab can still be graded
  return `<div class="vpocket${isFoil(it.f) ? ' foil' : ''}" role="button" tabindex="0" data-vbi="${i}" aria-label="View ${esc(c.name)}${isFoil(it.f) ? ', ' + esc(FIN_LABEL[it.f] || it.f) : ''}, full screen"><div class="mc flipped"><div class="front card3d f-${esc(it.f)}${glint(it.code, it.num)}" style="width:auto;box-shadow:none;transform:rotateY(180deg);--hue:${hueOf(it.code)}">${faceHtml(it.code,it.num,it.f)}<div class="shine"></div>${finBadge(it.f)}</div></div>${it.k > 1 ? `<span class="vk">×${it.k}</span>` : ''}<span class="val">${money(it.v)}</span>${vGradeBtn(it.code, it.num, it.f, it.v, 'vg-pocket')}</div>`; }
// v20.6: Any virtual card worth GRADING.min or more can be sent for grading from
// the binder and from the big viewer. Same fee table, odds and multipliers as the rip screen; one copy leaves the binder for the slab vault.
// v29: the binder keeps one copy of each card and finish. A card worth
// agMin() or more is sent for grading on its own (PSA fee from game money): a 10 takes its pocket, a lower grade is sold back, and any
// later copy of a card that has its 10 is sold. Extra copies of cheaper cards are sold back. Everything sells at VB_SELL% of value.
const VB_SELL = 80, AG_OPTS = [0, 20, 50, 100, 250, 500];
// v34: auto-grade is off unless you pick an amount (vstate.autoGrade; the v29 vstate.agMin is no longer read). When on, it grades one
// copy of a card you have no slab of yet, and keeps the slab whatever its grade.
const agMin = () => +vstate.autoGrade || 0;
const vkey = (code, num, f) => code + '|' + num + '|' + f;
// v34: Every slab of any grade and every copy is kept. Each
// card and finish has one pocket: the best slab shows there (highest grade, then value), and ×N counts every copy, raw and graded.
// Nothing is sold unless you sell it: "Sell my doubles" keeps one copy of each card and finish (the best slab where there is one).
const slabBetter = (a, b) => ((a.grade ?? 10) - (b.grade ?? 10)) || ((+a.v || 0) - (+b.v || 0));
function vbTens(){ const m = new Map();   // the best slab of each card and finish (the name is from v29, when only 10s were kept)
  for (const sl of vstate.slabs || []) if (cardOf(sl.code, sl.num)){ const k = vkey(sl.code, sl.num, sl.f); if (!m.has(k) || slabBetter(sl, m.get(k)) > 0) m.set(k, sl); }
  return m; }
function vbSlabN(){ const m = new Map(); for (const sl of vstate.slabs || []) if (cardOf(sl.code, sl.num)){ const k = vkey(sl.code, sl.num, sl.f); m.set(k, (m.get(k) || 0) + 1); } return m; }
let tidyT = 0, tidyBusy = false;
function queueTidy(ms){ clearTimeout(tidyT); tidyT = setTimeout(vbTidy, ms ?? 150); }
async function vbTidy(){
  // v34: the tidy-up sells nothing. It only auto-grades, when that is switched on (agMin() > 0): one copy of each card worth that much
  // or more that has no slab yet, and the slab stays whatever its grade.
  const min = agMin(); if (!min) return;
  if (!db || !vstateLoaded || !vbLoaded) return;
  // never while a pack is still open or a grading result is on screen: those still decide where their cards go
  if (tidyBusy || vgBusy || (op && !op.settled) || document.querySelector('.slabwow')){ queueTidy(1500); return; }
  tidyBusy = true;
  try {
    loadRel(); try { await setInfoFile; await null; } catch(e){} // the set's year picks the grading odds
    if ((op && !op.settled) || document.querySelector('.slabwow')){ queueTidy(1500); return; }
    let wait = 0; const graded = [], touched = new Set(), tens = vbTens();
    for (const code in vb) for (const num in vb[code].c){ const h = vb[code].c[num], c = cardOf(code, +num); if (!c) continue;
      for (const f in h){ const k = +h[f] || 0, key = vkey(code, +num, f); if (!k || tens.has(key)) continue;
        const v = priceOf(c, f) ?? c.reg ?? 0; if (v < min || v < GRADING.min) continue;
        const fee = gradeFee(v); if (vstate.wallet < fee){ wait++; continue; }
        if (k > 1) h[f] = k - 1; else delete h[f]; touched.add(code);
        const yr = setYear(code), g = rollGrade(yr), m = gradeMult(g, v, yr);
        vstate.wallet = +(vstate.wallet - fee).toFixed(2); vstate.spent = +((vstate.spent || 0) + fee).toFixed(2); vstate.graded = (vstate.graded || 0) + 1;
        const sl = {code, num:+num, f, raw:v, v:+(v * m).toFixed(2), mult:m, grade:g, fee, cert: newCert(), date: today()};
        vstate.slabs = vstate.slabs || []; vstate.slabs.unshift(sl); tens.set(key, sl);
        graded.push({code, num:+num, f, g, v:sl.v, kept:true}); }
      if (!Object.keys(h).length) delete vb[code].c[num]; }
    if (!graded.length) return;
    vstate.tidy = {at: new Date().toISOString(), soldN: 0, soldV: 0, wait, graded: graded.slice(0, 20)};
    touched.forEach(saveVB); saveVState();
    const nm = x => cardOf(x.code, x.num).name;
    toast(`Auto-graded ${graded.length}: ${graded.slice(0, 6).map(x => nm(x) + ' ' + x.g).join(', ')}${graded.length > 6 ? '…' : ''}. All kept in your binder.`);
    if (view.name === 'vbinder') renderVBinder(); else if (view.name === 'game' && !op) renderGame();
  } finally { tidyBusy = false; }
}
// v34: "Sell my doubles": keeps one copy of each card and finish (the best slab where there is one, else one raw card) and sells the
// rest at VB_SELL% of value. dupPlan() says what would go, so the button can show the count and total before anything is sold.
function dupPlan(){ const tens = vbTens(), raw = [], slabs = []; let v = 0;
  for (const sl of vstate.slabs || []) if (cardOf(sl.code, sl.num) && tens.get(vkey(sl.code, sl.num, sl.f)) !== sl){ slabs.push(sl); v += +sl.v || 0; }
  for (const code in vb) for (const num in vb[code].c){ const c = cardOf(code, +num); if (!c) continue;
    for (const f in vb[code].c[num]){ const k = +vb[code].c[num][f] || 0, extra = tens.has(vkey(code, +num, f)) ? k : Math.max(0, k - 1);
      if (extra){ const pv = priceOf(c, f) ?? c.reg ?? 0; raw.push({code, num, f, n:extra}); v += extra * pv; } } }
  const n = slabs.length + raw.reduce((t, r) => t + r.n, 0);
  return {n, v: +v.toFixed(2), get: +(v * VB_SELL / 100).toFixed(2), raw, slabs}; }
function sellDoubles(){
  if (!db || !vstateLoaded || !vbLoaded){ toast('Your Virtual Collections aren’t loaded yet. Try again in a moment.'); return; }
  if (op && !op.settled){ toast('Finish the open pack first.'); return; }
  const P = dupPlan(); if (!P.n){ toast('No doubles: you have one copy of every card and finish.'); return; }
  if (!confirm(`Sell ${P.n} extra cop${P.n === 1 ? 'y' : 'ies'} for ${money(P.get)} (${VB_SELL}% of ${money(P.v)})?\n\nYou keep one copy of each card and finish: your best graded copy where you have one. This can’t be undone.`)) return;
  const touched = new Set(), gone = new Set(P.slabs);
  for (const r of P.raw){ const h = vb[r.code].c[r.num], k = (+h[r.f] || 0) - r.n; if (k > 0) h[r.f] = k; else delete h[r.f]; if (!Object.keys(h).length) delete vb[r.code].c[r.num]; touched.add(r.code); }
  if (gone.size) vstate.slabs = (vstate.slabs || []).filter(sl => !gone.has(sl));
  vstate.wallet = +(vstate.wallet + P.get).toFixed(2); vstate.sold = +((vstate.sold || 0) + P.get).toFixed(2);
  vstate.tidy = {at: new Date().toISOString(), soldN: P.n, soldV: P.get, wait: 0, graded: []};
  touched.forEach(saveVB); saveVState();
  toast(`Sold ${P.n} double${P.n === 1 ? '' : 's'} for ${money(P.get)}. One copy of each card stays.`);
  if (view.name === 'vbinder') renderVBinder();
}
document.addEventListener('click', e => { if (e.target.closest('[data-selldups]')){ e.preventDefault(); sellDoubles(); } });
const vGradeBtn = (code, num, f, v, cls) => v >= GRADING.min && !(agMin() && v >= agMin()) ? `<button type="button" class="vgrade${cls ? ' ' + cls : ''}" data-vgrade="${esc(code)}|${num}|${esc(f)}" aria-label="Grade ${esc(cardOf(code, num).name)} for ${money(gradeFee(v))}">🏅 Grade · ${money(gradeFee(v)).replace('.00', '')}</button>` : '';
let vgBusy = false;
async function gradeVirtual(code, num, f, btn){
  if (vgBusy) return;
  const c = cardOf(code, num), h0 = vb[code] && vb[code].c[num];
  if (!c || !h0 || !(+h0[f] > 0)){ toast('That card isn’t in your Virtual Collections any more.'); return; }
  if (!db || !vstateLoaded){ toast('Your game wallet isn’t loaded yet. Try again in a moment.'); return; }
  const raw = priceOf(c, f) ?? c.reg ?? 0;
  if (raw < GRADING.min){ toast(`Grading is for cards worth ${money(GRADING.min)} or more.`); return; }
  const fee = gradeFee(raw);
  if (vstate.wallet < fee){ toast(`Grading this card costs ${money(fee)} (PSA ${psaTier(raw)[2]}) and you have ${money(vstate.wallet)} of game money.`); return; }
  vgBusy = true; if (btn){ btn.disabled = true; btn.textContent = 'Grading…'; }
  try {
    loadRel(); try { await setInfoFile; await null; } catch(e){} // the set's year picks the grading odds
    const h = vb[code] && vb[code].c[num];   // v99: read again after the wait, the binder may have been reloaded
    if (!h || !(+h[f] > 0) || vstate.wallet < fee){ toast('Your binder just changed. Check the card and try again.'); return; }
    h[f] = (+h[f] || 0) - 1; if (h[f] <= 0) delete h[f]; if (!Object.keys(h).length) delete vb[code].c[num]; saveVB(code);
    vstate.wallet = +(vstate.wallet - fee).toFixed(2); vstate.spent = +(vstate.spent + fee).toFixed(2); vstate.graded = (vstate.graded || 0) + 1;
    const yr = setYear(code), g = rollGrade(yr), m = gradeMult(g, raw, yr);
    const sl = {code, num, f, raw, v:+(raw * m).toFixed(2), mult:m, grade:g, fee, slab:{cert: newCert(), date: today()}};
    vaultSlab(sl); // in the vault (and the fee spent) before the reveal, so closing it never loses the card
    const choice = await slabWow(sl, true);
    if (choice === 'sell'){ const sv = +(sl.v * 0.8).toFixed(2); if (!dropSlab(null, sl.slab.cert)) return;
      vstate.wallet = +(vstate.wallet + sv).toFixed(2); vstate.sold = +(vstate.sold + sv).toFixed(2); toast(`Sold the ${g} for ${money(sv)}.`); }
    else toast(`${c.name} came back a ${g}. It’s in its pocket in your Virtual Collections.`);
    saveVState();
  } finally { vgBusy = false; }
  queueTidy();
  if (view.name === 'vbinder') return renderVBinder();
  vbAfterChange(code, num, f);
}
// v52: The viewer lists every copy of the card and finish, raw and graded, each graded one with its own
// grade, cert and value. Keep the ones you want; sell any one of them on its own at VB_SELL% (one raw copy at a time, or one slab).
function vbCopiesHtml(code, num, f){
  const c = cardOf(code, num); if (!c) return '';
  const raw = vbRawN(code, num, f), sl = (vstate.slabs || []).filter(x => x.code === code && +x.num === +num && x.f === f).sort((a, b) => slabBetter(b, a));
  if (!raw && !sl.length) return '';
  const pv = priceOf(c, f) ?? c.reg ?? 0, gn = g => `PSA ${g}${GRADE_NAME[g] ? ' ' + GRADE_NAME[g] : ''}`;
  const gb = raw && sl.length ? vGradeBtn(code, num, f, pv, 'vcgrade') : '';
  return `<div class="vcopies"><div class="vc-h">Your copies <b>${raw + sl.length}</b><small>${raw} raw · ${sl.length} graded</small></div>
    ${raw ? `<div class="vcp"><span class="vc-n"><b>Raw ×${raw}</b><small>${money(pv)} each${sl.length ? ` · ${sl.length} already graded` : ''}</small></span><span class="vc-b">${gb}<button type="button" class="vcsell" data-vsellraw="${esc(code)}|${num}|${esc(f)}" aria-label="Sell one raw ${esc(c.name)} for ${money(pv * VB_SELL / 100)}">Sell one · ${money(pv * VB_SELL / 100)}</button></span></div>` : ''}
    ${sl.map(x => { const g = x.grade ?? 10; return `<div class="vcp vcp-slab g${String(g).replace('.', '_')}"><span class="vc-n"><b>${esc(gn(g))}</b><small>cert ${esc(x.cert)} · est. ${money(x.v)}</small></span><button type="button" class="vcsell" data-vsellslab="${esc(x.cert)}" aria-label="Sell the ${esc(gn(g))} ${esc(c.name)}, cert ${esc(x.cert)}, for ${money(x.v * VB_SELL / 100)}">Sell · ${money(x.v * VB_SELL / 100)}</button></div>`; }).join('')}
    <p class="hint">Every copy is kept and counts toward decks, graded or raw. You can grade as many copies as you have raw${raw > 1 && sl.length ? ` (${raw} left)` : ''}, and each comes back as its own slab. Sell only the ones you don’t want.</p></div>`; }
function vbAfterChange(code, num, f){
  if (view.name !== 'view' || !vsel || !vsel.virt) return;
  const {out} = vbItems(); fp.items = out;
  if (!out.length){ if (vfs) setFs(false); location.hash = fp.from || 'vbinder'; return; }
  let i = out.findIndex(it => it.code === code && it.num === num && it.f === f); if (i < 0) i = Math.min(vsel.vi, out.length - 1);
  const it = out[i]; vsel = {code:it.code, num:it.num, finish:it.f, virt:true, vi:i}; renderViewer(); }
function vbSellCopy(b){
  if (!db || !vstateLoaded || !vbLoaded){ toast('Your Virtual Collections aren’t loaded yet. Try again in a moment.'); return; }
  if (op && !op.settled){ toast('Finish the open pack first.'); return; }
  if (b.dataset.vsellslab){ const sl = (vstate.slabs || []).find(x => String(x.cert) === b.dataset.vsellslab); if (!sl) return;
    const c = cardOf(sl.code, sl.num), sv = +(sl.v * VB_SELL / 100).toFixed(2), g = sl.grade ?? 10;
    if (!confirm(`Sell your PSA ${g} ${c ? c.name : ''} (cert ${sl.cert}) for ${money(sv)}?\n\nYour other copies stay. This can’t be undone.`)) return;
    dropSlab(sl, sl.cert); vstate.wallet = +(vstate.wallet + sv).toFixed(2); vstate.sold = +((vstate.sold || 0) + sv).toFixed(2);
    saveVState(); toast(`Sold the PSA ${g} for ${money(sv)}.`); return vbAfterChange(sl.code, +sl.num, sl.f); }
  const [code, n, f] = b.dataset.vsellraw.split('|'), num = +n, h = vb[code] && vb[code].c[num], c = cardOf(code, num);
  if (!h || !(+h[f] > 0) || !c) return;
  const sv = +((priceOf(c, f) ?? c.reg ?? 0) * VB_SELL / 100).toFixed(2);
  if (!confirm(`Sell one raw ${c.name} for ${money(sv)}?\n\nYour other copies stay. This can’t be undone.`)) return;
  h[f] = +h[f] - 1; if (h[f] <= 0) delete h[f]; if (!Object.keys(h).length) delete vb[code].c[num];
  vstate.wallet = +(vstate.wallet + sv).toFixed(2); vstate.sold = +((vstate.sold || 0) + sv).toFixed(2);
  saveVB(code); saveVState(); toast(`Sold one ${c.name} for ${money(sv)}.`); vbAfterChange(code, num, f); }
document.addEventListener('click', e => { const b = e.target.closest('[data-vsellslab],[data-vsellraw]'); if (!b) return; e.stopPropagation(); e.preventDefault(); vbSellCopy(b); }, true);
document.addEventListener('click', e => { const b = e.target.closest('[data-vgrade]'); if (!b) return; e.stopPropagation(); e.preventDefault();
  const [code, num, f] = b.dataset.vgrade.split('|'); gradeVirtual(code, +num, f, b); }, true);
const vbTwo = () => innerWidth >= 1000;
let vbTwoWas = null; addEventListener('resize', () => { if (view.name !== 'vbinder') return; const t = vbTwo(); if (vbTwoWas !== null && t !== vbTwoWas) renderVBinder(); vbTwoWas = t; });
// v29: how the binder keeps itself tidy, and what the last tidy-up did
function vbRulesHtml(){ const t = vstate.tidy, P = dupPlan(), mn = agMin();
  const last = t ? `<p class="hint vbtidy"><b>Last ${t.soldN ? 'sale' : 'auto-grade'}</b> (${esc(new Date(t.at).toLocaleString([], {month:'short', day:'numeric', hour:'numeric', minute:'2-digit'}))}): ${t.graded && t.graded.length ? `graded ${t.graded.length} (${t.graded.map(x => `${esc(cardOf(x.code, x.num) ? cardOf(x.code, x.num).name : x.code + ' ' + x.num)} ${x.g}`).join(', ')}). ` : ''}${t.soldN ? `Sold ${t.soldN} for ${money(t.soldV)}.` : ''}${t.wait ? ` ${t.wait} card${t.wait === 1 ? ' waits' : 's wait'} for enough game money to grade.` : ''}</p>` : '';
  return `<div class="vbrules tile"><h2>Every card is kept</h2><p class="hint">Your binder keeps every copy you pull and every graded card, whatever its grade, so you can build decks from them later. Each card has one pocket: your best graded copy shows there, and ×2, ×3 counts all your copies. Nothing is sold unless you sell it.${mn ? ` Auto-grade is on: one copy of each card worth ${money(mn).replace('.00', '')} or more goes to PSA (the fee comes from game money) and comes back to your binder.` : ''}</p>
    <p class="hint">Going for a clean master set? Sell your doubles: you keep one copy of each card and finish (your best graded copy where you have one), and the rest sell at ${VB_SELL}% of market.</p>
    <p><button type="button" class="btn" data-selldups ${P.n ? '' : 'disabled'}>${P.n ? `Sell my doubles: ${P.n} cop${P.n === 1 ? 'y' : 'ies'} for ${money(P.get)}` : 'No doubles to sell'}</button></p>${last}</div>`; }
function renderVBinder(){ vbTwoWas = vbTwo();
  const {vsets, items, out} = vbItems(), {n:vbn, v:vbv} = vbCount(), slabs = (vstate.slabs || []).filter(sl => cardOf(sl.code, sl.num));
  fp.items = out; fp.from = 'vbinder';
  // v26: One set in binder order gives every card its pocket, empty when missing
  const GS = fp.bset && SETS[fp.bset] && fp.sort !== 'value' && fp.sort !== 'name' && !fp.only ? SETS[fp.bset] : null;
  let slots;
  if (GS){ const at = new Map(); out.forEach((it, i) => { const j = at.get(it.num); if (j == null || it.v > out[j].v) at.set(it.num, i); });
    slots = GS.cards.slice().sort((a, b) => a.num - b.num).map(c => at.has(c.num) ? {i: at.get(c.num)} : {c}); }
  else slots = out.map((it, i) => ({i}));
  const per = 9, pages = Math.max(1, Math.ceil(slots.length / per)); fp.page = Math.min(fp.page, pages - 1);
  // v28: On a wide screen the binder
  // opens as a two-page spread, odd pages on the left like a real binder; a phone keeps one page at a time
  const two = vbTwo(); if (two) fp.page -= fp.page % 2;
  const pageOf = pg => { const ps = slots.slice(pg * per, pg * per + per);
    return `<div class="vbinder virt${two ? ' vbside' : ''}" aria-label="Page ${pg + 1}">${Array.from({length:per}, (_,i) => { const sl = ps[i]; return !sl ? '<div class="vpocket empty"></div>' : sl.c ? `<div class="vpocket empty gap" title="${esc(sl.c.name)} · not pulled yet"><span class="vgap-n num">${numLabel(GS, sl.c)}</span><span class="vgap-nm">${esc(sl.c.name)}</span></div>` : pocketHtml(out[sl.i], sl.i); }).join('')}${two ? `<span class="vbpg">${pg + 1}</span>` : ''}</div>`; };
  const step = two ? 2 : 1, last = two ? pages - 1 - (pages - 1) % 2 : pages - 1;
  const posTxt = two ? (fp.page + 1 < pages ? `Pages ${fp.page + 1}–${fp.page + 2} / ${pages}` : `Page ${fp.page + 1} / ${pages}`) : `Page ${fp.page + 1} / ${pages}`;
  const gapsN = GS ? slots.filter(x => x.c).length : 0;
  const best = items.slice().sort((a,b) => b.v - a.v)[0], foils = items.filter(it => isFoil(it.f)).reduce((n, it) => n + it.k, 0);
  const loading = !vstateLoaded;
  // v14: The stats are a Supporter-style trainer card
  const L = s => loading ? '…' : s, bc = best && cardOf(best.code, best.num), bart = best ? realArtUrl(best.code, best.num, true) : '';
  const art = bart ? `<img class="tc-best" src="${bart}" alt="${esc(bc.name)}" decoding="async" data-err="swap" data-swap="span.tc-ball" data-txt="">` : '<span class="tc-ball" aria-hidden="true"></span>';
  $('#main').innerHTML = `<div class="vbtop"><div><h1>✦ Virtual Collections</h1>
    <p class="sub">Every card you’ve kept from Ripparoo, the pack game. It’s play money only, separate from your real collection, and saved in this site’s private database behind your sign-in, so it’s here on any device you sign in on.</p></div>
    <div class="tcwrap"><article class="tcard" aria-label="Your Virtual Collections as a trainer card">
      <div class="tc-in">
        <div class="tc-top"><span class="tc-kind">TRAINER</span><span class="tc-sup">Supporter</span></div>
        <h2 class="tc-name">Virtual Collections</h2>
        <div class="tc-art">${art}<i class="tc-tw a"></i><i class="tc-tw b"></i><i class="tc-tw c"></i></div>
        <div class="tc-text">
          <p>Your binder holds <b>${L(vbn.toLocaleString())} card${vbn === 1 ? '' : 's'}</b> from <b>${vsets.length} set${vsets.length === 1 ? '' : 's'}</b>, worth <b class="tc-v">${L(money(vbv))}</b> at raw market prices.</p>
          <p><b>${L(foils.toLocaleString())}</b> of them are holos or reverse holos <span class="tc-star">✦</span></p>
          <p>${best ? `Best pull: <b>${esc(bc.name)}</b>, <b class="tc-v">${money(best.v)}</b>.` : 'No best pull yet. Open a pack to find one.'}</p>
        </div>
        <p class="tc-rule">Play money only. Your real collection doesn’t change.</p>
        <div class="tc-foot"><span>Pikadex</span><span>✦ Virtual</span></div>
      </div>
    </article></div></div>
    ${dexBar('Binder', `
      <select data-fbset aria-label="Which set"><option value="">All sets (${vsets.length})</option>${vsets.map(code => `<option value="${esc(code)}" ${code === fp.bset ? 'selected' : ''}>${esc(SETS[code].name)}</option>`).join('')}</select>
      <select data-fbsort aria-label="Order"><option value="set" ${fp.sort !== 'value' && fp.sort !== 'name' ? 'selected' : ''}>Binder order (set, number)</option><option value="value" ${fp.sort === 'value' ? 'selected' : ''}>Most valuable first</option><option value="name" ${fp.sort === 'name' ? 'selected' : ''}>Name A–Z</option></select>
      <div class="seg" role="group" aria-label="Show"><button data-fbonly="" aria-pressed="${!fp.only}">All</button><button data-fbonly="foil" aria-pressed="${fp.only === 'foil'}">✦ Foils</button><button data-fbonly="slab" aria-pressed="${fp.only === 'slab'}">🏅 Graded</button></div>
      <label class="dxc-lbl">Auto-grade <select data-agmin aria-label="Auto-grade threshold">${AG_OPTS.map(a => `<option value="${a}" ${a === agMin() ? 'selected' : ''}>${a ? money(a).replace('.00', '') + ' or more' : 'Off'}</option>`).join('')}</select></label>`, 'vbhead')}
    ${GS ? `<p class="hint vbgaps">${esc(GS.name)}: ${slots.length - gapsN} of ${slots.length} cards. Empty pockets are cards you haven’t pulled yet. <button type="button" class="linkbtn" data-vbsetpage="${esc(fp.bset)}">Open the set page ›</button></p>` : ''}
    ${out.length ? `${two ? `<div class="vbspread">${pageOf(fp.page)}${fp.page + 1 < pages ? pageOf(fp.page + 1) : '<div class="vbinder virt vbside vbback" aria-hidden="true"></div>'}</div>` : pageOf(fp.page)}
      <div class="vnav"><button data-fpage="-${step}" ${fp.page ? '' : 'disabled'} aria-label="Previous page">‹</button><span class="pos">${posTxt}</span><button data-fpage="${step}" ${fp.page < last ? '' : 'disabled'} aria-label="Next page">›</button></div>
      <p class="hint" style="text-align:center">Tap a card to see it big and tilt it. Swipe or use the arrows to walk through the binder.</p>`
      : `<p class="empty">${loading ? 'Loading your binder…' : items.length ? 'No cards match. Try “All”.' : 'Your Virtual Collections are empty. Open a pack in Ripparoo and keep it to start filling it.'}</p>`}
    ${vbRulesHtml()}
    <p style="text-align:center;margin-top:18px"><a class="btn" href="#game">Open more packs ›</a></p>`;
}

function renderGame(){
  game.view = game.view || 'fantasy';
  const toggle = `<div class="seg gview" role="group" aria-label="Game mode"><button data-gview="fantasy" aria-pressed="${game.view==='fantasy'}">Fantasy packs</button><button data-gview="practice" aria-pressed="${game.view==='practice'}">My cards packs</button></div>`;
  // v51: the mode switch sits on a Pikadex console; both modes share the game money and the daily prize
  $('#main').innerHTML = `<div class="pg-head"><h1>Ripparoo <small class="pg-sub">the pack game</small></h1>${ripBtn('btn ghost')}</div>${dexBar('Mode', toggle)}${game.view === 'practice' ? renderPractice() : renderFantasy()}`;
}

/* ===== pages/packs-boot.js ===== */
/* Packs page start-up (after core.js and packs.js): load everything, the pack sprites, then hand the shop its helpers. */
// v32.1: sprites.json (2.4 MB) is no longer fetched on every Packs visit. It holds the two glowing drawings beside the
// opening table (shown only on wide screens, see .chalk in app.css) and drawn art under cards that have no scan, so it is
// fetched the first time an opening starts on a wide screen or the 3D viewer opens. Phones never download it.
let sprAsked = false;
function wantSprites(){ if (sprAsked) return; sprAsked = true;
  fetch('sprites.json').then(r => r.ok ? r.json() : null).then(j => { if (!j) return; SPR = j; if (op) opChalk(op.el); if (!op && view.name === 'view') render(); }).catch(() => {}); }
function wantChalk(){ if (matchMedia('(min-width:1200px) and (min-height:560px)').matches && !OP_LITE()) wantSprites(); }
addEventListener('hashchange', () => { if (view.name === 'view') wantSprites(); });
start();
if (/^#(view$|card-)/.test(location.hash)) wantSprites();
// v20: the Pack game shop (public/shop.js) runs outside this function, so it gets what it needs here
window.PPB = {get vstate(){ return vstate; }, get vstateLoaded(){ return vstateLoaded; }, get view(){ return view; }, get op(){ return op; }, get SETS(){ return SETS; }, get db(){ return db; },
  money, esc, sfx, sparks, toast, today, saveVState, showOpening, closeOpening, addMorePacks, addToVB, vbIsNew, drawSlots, fpPool, fpItem, fpKind,
  finsOf, cardOf, realArtUrl, renderGame, fp, RM, dexBar, PK_BALL, FP_BANDS, slotSpec,
  get ORDER(){ return ORDER; }, prefs, savePrefs, owned, eraOf, errLog, gameSet, storeOffers, storeLine, storeList};
