/* v37 Virtual trades, the ✦ Virtual cards half of the Trade corner (/trade). . One person offers some of their virtual cards, PSA slabs
   and game money for some of the other's; nothing moves until the other accepts, then the server moves it all (/api/vtrade,
   src/worker.js vtApi). Each person chooses who can see their virtual binder and send them offers (off until they choose). */
(() => {
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const ME = window.PPB_ME || {id: '', name: '', role: ''};
const LSK = k => { const u = ME.id; return u && u !== 'owner' ? 'u.' + u + '.' + k : k; };
const prefs = (() => { try { return JSON.parse(localStorage.getItem(LSK('ppb-prefs')) || '{}'); } catch { return {}; } })();
const FXR = prefs.cur === 'CAD' && prefs.fx && prefs.fx.rate > 0 ? prefs.fx.rate : 0;
const amt = v => FXR ? 'CA$' + (v * FXR).toFixed(2) : '$' + v.toFixed(2);
const money = v => v == null ? 'no price yet' : prefs.hide ? (FXR ? 'CA$ ••' : '$ ••') : '~' + (FXR ? 'CA$' + (v * FXR).toFixed(2) : 'US$' + v.toFixed(2));
const gm = v => prefs.hide ? '$ ••' : '$' + (+v || 0).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});   // game money is always game dollars
const FIN = {R:'Regular',H:'Holo',RH:'Reverse holo',PB:'Poké Ball',MB:'Master Ball',ES:'Energy',FB:'Friend Ball',LB:'Love Ball',QB:'Quick Ball',DB:'Dusk Ball',TR:'Rocket','1st':'1st Edition'};
const say = (el, text, ok) => { el.textContent = text; el.className = 'msg ' + (ok ? 'ok' : 'bad'); };
async function call(method, path, body){
  const r = await fetch(path, {method, credentials: 'same-origin', cache: 'no-store', headers: {'Content-Type': 'application/json', 'X-Req': '1'}, body: body ? JSON.stringify(body) : undefined});
  if (r.status === 401){ location.href = '/'; throw new Error('signed out'); }
  let j = {}; try { j = await r.json(); } catch {}
  if (!r.ok) throw Object.assign(new Error(j.detail || j.error || 'http ' + r.status), {code: j.error});
  return j;
}
let SETS = {};
const setsP = fetch('/sets.json', {credentials: 'same-origin'}).then(r => r.json()).then(j => { SETS = j.sets || {}; }).catch(() => {});
const cardOf = (s, n) => { const S = SETS[s]; return S && S.cards ? S.cards.find(c => +c.num === +n) : null; };
const setName = s => SETS[s] ? SETS[s].name : s;
const cardName = (s, n) => { const c = cardOf(s, n); return c ? c.name : '#' + n; };
const art = (s, n) => { const S = SETS[s]; if (S && S.img) return S.img[n] ? `/timg/${S.img[n].split('/').map(encodeURIComponent).join('/')}/low.webp` : ''; return `/art/${encodeURIComponent(s)}/${n}?s=small&v=3`; };
const img = (s, n) => { const u = art(s, n); return u ? `<img src="${esc(u)}" alt="" loading="lazy" decoding="async" data-err="hide">` : '<img alt="">'; };

/* ---------- real / virtual switch ---------- */
function showKind(){ const v = location.hash === '#virtual';
  $('#realpane').hidden = v; $('#virtpane').hidden = !v;
  $('#k-real').setAttribute('aria-current', v ? 'false' : 'page'); $('#k-virt').setAttribute('aria-current', v ? 'page' : 'false');
  if (v && !D) load(); }
addEventListener('hashchange', showKind);

/* ---------- data ---------- */
let D = null, who = '';
const basket = {get: {cards: new Map(), slabs: new Set(), money: 0}, give: {cards: new Map(), slabs: new Set(), money: 0}};
const q = {get: '', give: ''};
async function load(){
  await setsP;
  try { D = await call('GET', '/api/vtrade'); D.u = newest(); } catch { $('#offers').innerHTML = '<p class="hint">Couldn’t load trades just now. Reload to try again.</p>'; return; }
  drawWho(); drawOffers();
  // an offer of mine that the other person accepted since I last looked: play the swap for me too
  const SEEN = LSK('ppb-vtrade-seen'), seen = +localStorage.getItem(SEEN) || 0, news = D.offers.filter(o => o.mine && o.status === 'done' && o.updated > seen);
  if (D.offers.length) localStorage.setItem(SEEN, String(Math.max(seen, ...D.offers.map(o => o.updated))));
  if (seen && news.length) { const o = news[0]; show(o.give, o.get, o.other).then(() => say($('#moffer'), `${o.other} said yes! Your new cards are in your Virtual Collections.`, true)); }
  const sel = $('#vto'), keep = who;
  sel.innerHTML = D.people.length ? D.people.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('') : '<option value="">Nobody yet</option>';
  who = D.people.some(p => p.id === keep) ? keep : (D.people[0] ? D.people[0].id : ''); sel.value = who;
  drawMaker();
}
/* v101: the counter keeps itself current. While the page is in view it asks, every 20 seconds and on coming back to it, only
   whether any offer changed (one small number); then it reads everything again, without touching a trade being built. */
const newest = () => D.offers.reduce((a, o) => Math.max(a, o.updated), 0);
let looking = false, sending = false;
async function look(){
  if (!D || looking || sending || document.hidden || location.hash !== '#virtual' || document.querySelector('#swap,#ask')) return;
  looking = true;
  try {
    const { u } = await call('GET', '/api/vtrade/offers'); if (u === D.u) return;
    const next = await call('GET', '/api/vtrade'); if (sending || document.querySelector('#swap,#ask')) return;   // they acted meanwhile: next time
    const was = new Map(D.offers.map(o => [o.id, o.status])); D = next; D.u = newest();
    localStorage.setItem(LSK('ppb-vtrade-seen'), String(Math.max(+localStorage.getItem(LSK('ppb-vtrade-seen')) || 0, D.u)));
    drawWho(); drawOffers(); keepMaker();
    const fresh = D.offers.find(o => !o.mine && o.status === 'open' && !was.has(o.id)), ans = D.offers.find(o => o.mine && o.status !== 'open' && was.get(o.id) === 'open');
    if (ans && ans.status === 'done') { const f = document.activeElement; await show(ans.give, ans.get, ans.other); if (f && f.isConnected) f.focus({preventScroll: true}); say($('#moffer'), `${ans.other} said yes! Your new cards are in your Virtual Collections.`, true); }
    else if (ans && ans.status === 'declined') say($('#moffer'), `${ans.other} said no deal this time.`);
    else if (fresh) say($('#moffer'), `${fresh.other} just sent you an offer!`, true);
  } catch { /* offline for a moment: the next look tries again */ } finally { looking = false; }
}
setInterval(look, 20000);
document.addEventListener('visibilitychange', look); addEventListener('focus', look);
// after a quiet refresh: the picked cards, typed note and scroll stay; what someone no longer has comes out of the offer
function keepMaker(){
  const sel = $('#vto'), P = person();
  sel.innerHTML = D.people.length ? D.people.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('') : '<option value="">Nobody yet</option>';
  if (!P || !$('#pget')){ who = P ? who : D.people[0] ? D.people[0].id : ''; sel.value = who; for (const s of ['get', 'give']){ basket[s].cards.clear(); basket[s].slabs.clear(); basket[s].money = 0; } return drawMaker(); }
  sel.value = who;
  for (const [side, from] of [['get', P], ['give', D.me]]){ const B = basket[side], top = $('#p' + side).scrollTop;
    for (const [k, n] of [...B.cards]){ const [s, num, f] = k.split('|'), have = from.cards[s]?.[num]?.[f] || 0; if (have < 1) B.cards.delete(k); else if (n > have) B.cards.set(k, have); }
    for (const c of [...B.slabs]) if (!from.slabs.some(x => x.cert === c)) B.slabs.delete(c);
    redrawSide(side); $('#p' + side).scrollTop = top; }
  $('#vwallet').textContent = gm(D.me.wallet);
}
function drawWho(){
  const w = D.me.on ? D.me.who : 'off';
  for (const r of document.querySelectorAll('input[name=vwho]')) r.checked = r.value === w;
  const st = $('#vstate'); st.textContent = D.me.on ? 'Open' : 'Closed'; st.className = 'state' + (D.me.on ? ' on' : '');
}
$('#vwho').addEventListener('change', async e => { if (e.target.name !== 'vwho' || !D) return; const v = e.target.value;
  try { const j = await call('POST', '/api/vtrade/me', v === 'off' ? {on: false} : {on: true, who: v}); D.me.on = j.on; D.me.who = j.who; drawWho();
    say($('#mvwho'), j.on ? (j.who === 'all' ? 'Window open! Every collector can peek at your virtual cards and send you offers.' : 'Window open for your binder buddies. They can peek and send you offers.') : 'Window closed. Nobody can peek or send you offers.', true); }
  catch { say($('#mvwho'), 'Couldn’t save just now. Try again in a moment.'); drawWho(); } });

/* ---------- offers ---------- */
const val = (k) => D.usd[k] ?? null;
function sideList(s){
  const li = [];
  for (const c of s.cards) li.push(`<li>${c.n > 1 ? c.n + ' × ' : ''}${esc(cardName(c.set, c.num))} <span class="hint" style="margin:0">${esc(setName(c.set))} #${c.num} · ${esc(FIN[c.f] || c.f)} · ${esc(money(val(`${c.set}|${c.num}|${c.f}`)))}</span></li>`);
  for (const sl of s.slabs) li.push(`<li>PSA ${esc(sl.grade ?? '?')} slab: ${sl.set ? esc(cardName(sl.set, sl.num)) + ` <span class="hint" style="margin:0">${esc(setName(sl.set))} #${sl.num} · game value ${esc(sl.v != null ? gm(sl.v) : '?')}</span>` : 'a slab no longer in either binder'}</li>`);
  if (s.money) li.push(`<li>${esc(gm(s.money))} game money</li>`);
  return li.length ? `<ul>${li.join('')}</ul>` : '<p class="hint">Nothing</p>';
}
/* The swap show: my card and theirs spin across and change sides */
function face(side){ const c = side.cards[0]; if (c) return {u: art(c.set, c.num), n: (c.n > 1 ? c.n + ' × ' : '') + cardName(c.set, c.num)};
  const sl = side.slabs[0]; if (sl && sl.set) return {u: art(sl.set, sl.num), n: 'PSA ' + (sl.grade ?? '') + ' ' + cardName(sl.set, sl.num)};
  return {u: '', n: side.money ? gm(side.money) : 'a gift'}; }
function more(side){ const n = side.cards.reduce((a, c) => a + c.n, 0) + side.slabs.length - 1; return n > 0 ? ` +${n} more` : ''; }
function show(mine, theirs, other){
  return new Promise(res => {
    const a = face(mine), b = face(theirs), el = document.createElement('div');
    el.id = 'swap'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Trade complete');
    const bg = f => f.u ? `style="background-image:url('${esc(f.u)}')"` : '';
    el.innerHTML = `<div class="stage"><div class="c a" ${bg(a)}>${a.u ? '' : `<span class="n" style="top:90px">${esc(a.n)}</span>`}</div><div class="c b" ${bg(b)}>${b.u ? '' : `<span class="n" style="top:90px">${esc(b.n)}</span>`}</div>
      <div class="flash"></div><div class="who l">You</div><div class="who r">${esc(other)}</div>
      <div class="done">Trade complete!<small>You got ${esc(b.n)}${esc(more(theirs))}</small></div>
      <button class="btn main ok" type="button">Nice!</button></div>`;
    document.body.appendChild(el); requestAnimationFrame(() => el.classList.add('on'));
    const btn = el.querySelector('.ok'); setTimeout(() => btn.focus(), 50);
    const close = () => { el.classList.remove('on'); setTimeout(() => { el.remove(); res(); }, 250); };
    btn.addEventListener('click', close); el.addEventListener('keydown', e => { if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); if (e.key === 'Escape') close(); } });
  });
}
// everything on one side in rough dollars: cards, graded cards (their game value, v101) and game money
function sideVal(s){ let v = s.money || 0; for (const c of s.cards) v += (val(`${c.set}|${c.num}|${c.f}`) || 0) * c.n; for (const x of s.slabs) v += +x.v || 0; return v; }
const WHY = {gave_away: 'it no longer had everything offered', they_lack: 'the other side no longer had everything asked for', busy: 'something went wrong part way'};
const STATUS = {open: '⏳ Waiting for an answer', done: '✅ Traded', declined: '🙅 Declined', cancelled: '↩️ Taken back', failed: '⚠️ Didn’t go through', busy: '🔄 Going through…'};
// v101: "are you sure?" on the page itself. The browser's own pop-up can be blocked, and couldn't show what changes hands
function ask(html, yes, no){
  return new Promise(res => {
    const d = document.createElement('dialog'); d.id = 'ask'; d.className = 'tile'; d.setAttribute('aria-labelledby', 'askh');
    d.innerHTML = `${html}<div class="acts"><button class="btn" type="button" data-a="">${esc(no)}</button><button class="btn main" type="button" data-a="1">${esc(yes)}</button></div>`;
    document.body.appendChild(d); let out = false;
    d.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) { out = !!b.dataset.a; d.close(); } });
    d.addEventListener('close', () => { d.remove(); res(out); });
    d.showModal(); d.querySelector('[data-a=""]').focus();
  });
}
function drawOffers(){
  const wasOpen = !!$('#offers details[open]');
  const open = D.offers.filter(o => o.status === 'open'), past = D.offers.filter(o => o.status !== 'open').slice(0, 15);
  const one = o => { const you = o.mine ? o.give : o.get, them = o.mine ? o.get : o.give;
    return `<div class="offer${o.mine ? '' : ' in'}"><div><b>${o.mine ? 'Your offer to ' + esc(o.other) : '📣 ' + esc(o.other) + ' wants to trade!'}</b> · <span class="hint" style="margin:0">${STATUS[o.status] || o.status}${o.status === 'failed' && o.why ? ': ' + esc(WHY[o.why] || o.why) : ''} · ${new Date(o.updated).toLocaleString()}</span></div>
      ${o.note ? `<p class="hint">“${esc(o.note)}”</p>` : ''}
      <div class="two"><div><b>You hand over</b>${sideList(you)}<span class="hint" style="margin:0">Worth about ${esc(money(sideVal(you)))}</span></div><div><b>You get back</b>${sideList(them)}<span class="hint" style="margin:0">Worth about ${esc(money(sideVal(them)))}</span></div></div>
      ${o.status === 'open' ? `<div class="acts">${o.mine ? `<button class="btn" data-vact="cancel" data-id="${esc(o.id)}">Take my offer back</button>` : `<button class="btn main" data-vact="accept" data-id="${esc(o.id)}">🔄 Trade!</button><button class="btn" data-vact="decline" data-id="${esc(o.id)}">No deal</button>`}</div>` : ''}</div>`; };
  $('#offers').innerHTML = (open.length ? open.map(one).join('') : '<div class="empty"><span class="big" aria-hidden="true">📭</span><span><b>Nothing in the inbox yet.</b><br>Build a trade below, or wait for someone to send you one.</span></div>')
    + (past.length ? `<details style="margin-top:10px"${wasOpen ? ' open' : ''}><summary><b>Past trades and offers</b> <span class="hint">(${past.length})</span></summary>${past.map(one).join('')}</details>` : '')
    + '<p class="msg" id="moffer" role="status" aria-live="polite"></p>';
}
$('#offers').addEventListener('click', async e => { const b = e.target.closest('[data-vact]'); if (!b) return;
  const act = b.dataset.vact, id = b.dataset.id;
  const o = D.offers.find(x => x.id === id); if (!o) return;
  if (act === 'accept' && !await ask(`<h2 id="askh">Trade with ${esc(o.other)}?</h2><div class="two"><div><b>You hand over</b>${sideList(o.get)}</div><div><b>You get back</b>${sideList(o.give)}</div></div>
    <p>Everything swaps straight away. You can’t undo it, but you can always offer to trade back.</p>`, '🔄 Yes, trade!', 'Not yet')) { const k = $(`[data-vact=accept][data-id="${id}"]`); if (k) k.focus(); return; }
  b.disabled = true; sending = true;
  try { await call('POST', `/api/vtrade/offers/${id}/${act}`, {});
    if (act === 'accept' && o) await show(o.get, o.give, o.other);   // o.get is what I (the person offered) hand over
    await load();
    say($('#moffer'), act === 'accept' ? 'Trade complete! Your new cards are in your Virtual Collections.' : act === 'decline' ? 'No deal. They’ll see you said no.' : 'Offer taken back.', true); }
  catch (x){ await load(); say($('#moffer'), x.message || 'Couldn’t do that just now.'); } finally { sending = false; } });

/* ---------- make an offer ---------- */
function rows(cards, slabs, side){
  const term = q[side].trim().toLowerCase(), out = [];
  for (const s in cards) for (const n in cards[s]) for (const f in cards[s][n]){ const nm = cardName(s, n), have = cards[s][n][f], k = `${s}|${n}|${f}`;
    if (term && !nm.toLowerCase().includes(term) && !setName(s).toLowerCase().includes(term) && String(n) !== term) continue;
    out.push({k, s, n: +n, f, nm, have, v: val(k)}); }
  out.sort((a, b) => (b.v ?? -1) - (a.v ?? -1) || a.nm.localeCompare(b.nm));
  const B = basket[side], sl = slabs.filter(x => !term || cardName(x.set, x.num).toLowerCase().includes(term) || 'psa slab'.includes(term));
  return `${sl.length ? `<table><tbody>${sl.map(x => `<tr><td>${img(x.set, x.num)}</td><td><b>PSA ${esc(x.grade)} ${esc(cardName(x.set, x.num))}</b><br><span class="hint" style="margin:0">${esc(setName(x.set))} #${x.num} · game value ${esc(x.v != null ? gm(x.v) : '?')}</span></td>
      <td class="r"><button class="btn sm" data-slab="${esc(x.cert)}" data-side="${side}" aria-pressed="${B.slabs.has(x.cert)}">${B.slabs.has(x.cert) ? '✓ In the offer' : '+ Add'}</button></td></tr>`).join('')}</tbody></table>` : ''}
    <table><tbody>${out.slice(0, 80).map(r => { const inb = B.cards.get(r.k) || 0;
      return `<tr><td>${img(r.s, r.n)}</td><td><b>${esc(r.nm)}</b><br><span class="hint" style="margin:0">${esc(setName(r.s))} #${r.n} · ${esc(FIN[r.f] || r.f)} · ${r.have} cop${r.have === 1 ? 'y' : 'ies'} · ${esc(money(r.v))}</span></td>
      <td class="r"><button class="btn sm" data-add="${esc(r.k)}" data-side="${side}" ${inb >= r.have ? 'disabled' : ''} aria-label="Add ${esc(r.nm)} to the offer">${inb ? `+ (${inb})` : '+ Add'}</button></td></tr>`; }).join('')}</tbody></table>
    ${out.length > 80 ? `<p class="hint">Showing 80 of ${out.length}. Type to narrow it down.</p>` : !out.length && !sl.length ? '<p class="hint">No cards match.</p>' : ''}`;
}
function basketHtml(side, cards){
  const B = basket[side], li = [];
  for (const [k, n] of B.cards){ const [s, num, f] = k.split('|'); li.push(`<li><span>${n > 1 ? n + ' × ' : ''}${esc(cardName(s, num))} <span class="hint" style="margin:0">#${num} ${esc(FIN[f] || f)} · ${esc(money(val(k)))}</span></span><button class="btn sm" data-rm="${esc(k)}" data-side="${side}" aria-label="Take one ${esc(cardName(s, num))} out">−</button></li>`); }
  for (const c of B.slabs){ const x = (side === 'give' ? D.me.slabs : (person() || {slabs: []}).slabs).find(s => s.cert === c); if (x) li.push(`<li><span>PSA ${esc(x.grade)} ${esc(cardName(x.set, x.num))}</span><button class="btn sm" data-slab="${esc(c)}" data-side="${side}" aria-pressed="true" aria-label="Take the slab out">−</button></li>`); }
  return li.length ? `<ul class="basket">${li.join('')}</ul>` : '<p class="hint">Nothing picked yet. Tap + Add below.</p>';
}
const person = () => D && D.people.find(p => p.id === who);
const basketVal = side => { let v = 0; for (const [k, n] of basket[side].cards) v += (val(k) || 0) * n;
  const from = side === 'give' ? D.me.slabs : (person() || {slabs: []}).slabs; for (const c of basket[side].slabs) v += +(from.find(x => x.cert === c) || {}).v || 0; return v; };
function drawMaker(){
  const P = person();
  if (!P){ $('#maker').innerHTML = '<div class="empty"><span class="big" aria-hidden="true">🪟</span><span><b>No trade windows open to you yet.</b><br>When another collector opens theirs, you can pick from their cards right here.</span></div>'; return; }
  $('#maker').innerHTML = `<div class="cols">
    <div class="side"><h3>🎯 I want from ${esc(P.name)}</h3><div id="bget">${basketHtml('get')}</div>
      <label style="display:flex;gap:8px;align-items:center;margin:6px 0">Plus their game money <input type="number" min="0" step="0.01" inputmode="decimal" id="mget" value="${basket.get.money || ''}" style="width:9em"></label>
      <input type="search" placeholder="Find in ${esc(P.name)}’s binder" data-q="get" value="${esc(q.get)}" aria-label="Find a card in ${esc(P.name)}’s Virtual Collections" style="width:100%">
      <div class="pick" id="pget">${rows(P.cards, P.slabs, 'get')}</div></div>
    <div class="side"><h3>🎁 I’ll hand over</h3><div id="bgive">${basketHtml('give')}</div>
      <label style="display:flex;gap:8px;align-items:center;margin:6px 0">Plus my game money <input type="number" min="0" step="0.01" inputmode="decimal" id="mgive" value="${basket.give.money || ''}" style="width:9em"></label>
      <p class="hint" style="margin:0 0 6px">In your wallet: <span id="vwallet">${esc(gm(D.me.wallet))}</span></p>
      <input type="search" placeholder="Find in my Virtual Collections" data-q="give" value="${esc(q.give)}" aria-label="Find a card in my Virtual Collections" style="width:100%">
      <div class="pick" id="pgive">${rows(D.me.cards, D.me.slabs, 'give')}</div></div></div>
    <div class="see" id="fair" aria-live="polite"></div>
    <label for="vnote">A note for ${esc(P.name)} (optional)</label><input id="vnote" maxlength="200" style="width:100%" autocomplete="off">
    <p><button class="btn main" id="vsend">📨 Send it to the counter</button></p><p class="msg" id="msend" role="status" aria-live="polite"></p>`;
  drawFair();
}
// the fairness see-saw: tips toward the heavier side (card prices plus game money, both as rough dollars)
function drawFair(){
  const f = $('#fair'); if (!f) return;
  if (prefs.hide){ f.innerHTML = '<span class="hint" style="grid-column:1/-1">Prices hidden (Hide $ is on).</span>'; return; }
  const ma = basket.get.money, mb = basket.give.money, a = basketVal('get') + ma, b = basketVal('give') + mb;
  const tilt = a + b ? Math.max(-12, Math.min(12, (a - b) / Math.max(a, b) * 12)) : 0;
  const gets = basket.get.cards.size + basket.get.slabs.size + (ma ? 1 : 0), gives = basket.give.cards.size + basket.give.slabs.size + (mb ? 1 : 0);
  const words = !gets && !gives ? 'Pick some cards to see if it’s fair' : !gives ? 'A gift? Add something of yours to make it a trade.' : !gets ? 'You’re giving it away! Pick something of theirs too.'
    : Math.abs(a - b) <= Math.max(0.25, 0.15 * Math.max(a, b)) ? '⚖️ Looks fair!' : a > b ? 'You’re asking for more. Sweeten it?' : 'You’re giving more. Generous!';
  f.innerHTML = `<span class="l">I get<small>about ${esc(amt(basketVal('get')))}${ma ? ' + ' + esc(gm(ma)) : ''}</small></span><span style="text-align:center"><span class="beam" style="display:block;transform:rotate(${(-tilt).toFixed(1)}deg)"></span><span class="pivot" aria-hidden="true"></span><small style="color:var(--muted)">${esc(words)}</small></span><span>I give<small>about ${esc(amt(basketVal('give')))}${mb ? ' + ' + esc(gm(mb)) : ''}</small></span>`;
}
function redrawSide(side){ const P = person(); if (!P) return;
  $('#b' + side).innerHTML = basketHtml(side);
  $('#p' + side).innerHTML = side === 'get' ? rows(P.cards, P.slabs, 'get') : rows(D.me.cards, D.me.slabs, 'give'); drawFair(); }
$('#vto').addEventListener('change', e => { who = e.target.value; for (const s of ['get', 'give']){ basket[s].cards.clear(); basket[s].slabs.clear(); basket[s].money = 0; } basket.give.money = 0; q.get = ''; drawMaker(); });
$('#maker').addEventListener('click', async e => {
  const t = e.target.closest('button'); if (!t) return; const side = t.dataset.side;
  if (t.dataset.add){ const B = basket[side].cards; B.set(t.dataset.add, (B.get(t.dataset.add) || 0) + 1); return redrawSide(side); }
  if (t.dataset.rm){ const B = basket[side].cards, n = (B.get(t.dataset.rm) || 0) - 1; if (n > 0) B.set(t.dataset.rm, n); else B.delete(t.dataset.rm); return redrawSide(side); }
  if (t.dataset.slab){ const B = basket[side].slabs; B.has(t.dataset.slab) ? B.delete(t.dataset.slab) : B.add(t.dataset.slab); return redrawSide(side); }
  if (t.id === 'vsend'){ const m = $('#msend'), side = s => ({cards: [...basket[s].cards].map(([k, n]) => { const [set, num, f] = k.split('|'); return {set, num: +num, f, n}; }), slabs: [...basket[s].slabs], money: basket[s].money});
    t.disabled = true; sending = true;
    try { await call('POST', '/api/vtrade/offers', {to: who, give: side('give'), get: side('get'), note: $('#vnote').value});
      for (const s of ['get', 'give']){ basket[s].cards.clear(); basket[s].slabs.clear(); basket[s].money = 0; }
      await load(); say($('#msend'), 'Sent! It’s in their trade inbox. Nothing moves until they say yes.', true); }
    catch (x){ t.disabled = false; say(m, x.message || 'Couldn’t send it just now.'); } finally { sending = false; } }
});
let qt = 0;
$('#maker').addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.q){ q[t.dataset.q] = t.value; clearTimeout(qt); qt = setTimeout(() => { const P = person(); if (!P) return; const s = t.dataset.q; $('#p' + s).innerHTML = s === 'get' ? rows(P.cards, P.slabs, 'get') : rows(D.me.cards, D.me.slabs, 'give'); }, 200); }
  if (t.id === 'mget' || t.id === 'mgive'){ basket[t.id === 'mget' ? 'get' : 'give'].money = Math.max(0, Math.round((+t.value || 0) * 100) / 100); drawFair(); }
});
showKind();
})();
