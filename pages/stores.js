/* v157: The real-store parts,
   on the Want list page. They were in the play-money shop (public/shop.js, v62): the best deals today, the store rankings window and the
   incoming orders. New here: a where-to-buy line under every item still to get. Binder page only; core.js renderBuy() calls
   wantStores() and wantBuy(). Real prices come from /api/stores (src/stores.js, read once a day). Orders stay where they were saved,
   in the game record (vstate.shop.orders), so none were lost in the move. */
const ws = {list: null, photos: {}, loading: null, offers: null, info: null, ordOpen: false, ordAdd: false};
const wsKind = t => /case|display/i.test(t) ? 'case' : /booster box/i.test(t) ? 'box' : /ETB/.test(t) ? 'etb' : /blister/i.test(t) ? 'blister' : /pack/i.test(t) && !/bundle/i.test(t) ? 'pack' : /bundle|surprise|tin/i.test(t) ? 'bundle' : 'coll';
/* ---------- where to buy one item ---------- */
const wantAsk = b => ({id: 'want-' + b.id, name: b.name, type: SEALED_KIND(b.name)});
const wantLine = (list, b) => list && list.length ? storeLine(list) + storeCmp(b, list.find(o => o.inStock)) : `<span class="st-line st-out">None of the ${STORES_N} stores we check lists this today.</span>`;
function wantBuy(b){
  if (b.kind === 'sealed'){ const got = STO.got.get('want-' + b.id + '|3');
    return `<span class="wbuy" data-wbuy="${esc(b.id)}">${got ? wantLine(got, b) : '<span class="st-line st-out">🏪 Checking the stores…</span>'}</span>`; }
  const s = SETS[b.set], c = s && cardOf(b.set, +b.num), q = encodeURIComponent('Pokemon ' + b.name + ' ' + (c ? numLabel(s, c) : b.num));
  const link = (href, t) => `<a href="${href}${q}" target="_blank" rel="noopener noreferrer" aria-label="Look for ${esc(b.name)} at ${t}">${t} ↗</a>`;
  return `<span class="wbuy wbuy-l"><span>🏪 Buy:</span>${link('https://store.401games.ca/pages/search-results?q=', '401 Games')}${link('https://www.tcgplayer.com/search/pokemon/product?productLineName=pokemon&amp;q=', 'TCGplayer')}${link('https://www.ebay.ca/sch/i.html?_nkw=', 'eBay.ca')}</span>`;
}
// v180: on Home only the ones with a target are asked for, so its line can say a store reached one
function wantOffers(){
  const need = buy.filter(b => b.kind === 'sealed' && !b.got && (view.name === 'buy' || b.target > 0)); if (!need.length) return; const was = pxNews();
  storeOffers(need.map(wantAsk)).then(m => { if (pxNews() !== was && ['buy', 'overview'].includes(view.name)) return render();
    document.querySelectorAll('[data-wbuy]').forEach(el => { const id = el.dataset.wbuy, l = m['want-' + id]; if (l){ const h = wantLine(l, buy.find(b => b.id === id)); if (el.innerHTML !== h) el.innerHTML = h; } }); });
}
/* ---------- the sections under the list ---------- */
function wantStores(){
  const box = document.getElementById('wstores'); if (!box) return;
  if (!box.firstChild) box.innerHTML = '<section class="ws-deals tile" id="wdeals" aria-label="Best deals today"><h2>🏷️ Best deals today</h2><p class="hint">Reading today’s store prices…</p></section><section class="ws-ord tile" id="word" aria-label="Incoming orders"></section>';
  wantOrders(); wantOffers(); wantDeals();
}
function wsLoad(){
  return ws.loading || (ws.loading = Promise.all([fetch('/store.json', {credentials: 'same-origin'}).then(r => r.ok ? r.json() : Promise.reject(new Error('store.json ' + r.status))),
    fetch('/shop-img/sources.json', {credentials: 'same-origin'}).then(r => r.ok ? r.json() : {}).catch(() => ({}))])
    .then(([j, ph]) => { ws.photos = (ph && ph.photos) || {}; ws.list = j.products.filter(p => p.packs && !p.child && p.code && gameSet(p.code)); })
    .catch(e => { ws.loading = null; throw e; }));
}
const wsOffers = () => wsLoad().then(() => ws.offers || storeOffers(ws.list.map(p => ({id: 'deal-' + p.id, name: p.name, type: p.type})), 25).then(m => (ws.offers = m)));
// the in-stock Canadian offers furthest below MSRP (or below market when there is no MSRP), mixed so one kind can't fill the list
function dealRows(list, m){
  const rows = [];
  for (const p of list){ const o = (m['deal-' + p.id] || []).find(x => x.inStock && x.cur === 'CAD' && x.cad != null), ref = p.msrp || p.market;
    if (o && ref && o.usd != null) rows.push({p, o, ratio: o.usd / ref, vs: p.msrp ? 'MSRP' : 'market', kind: wsKind(p.type)}); }
  rows.sort((a, b) => a.ratio - b.ratio);
  const top = [], byK = {}, seen = new Set();
  for (const r of rows){ if (top.length >= 6) break; const k = r.p.set + '|' + r.kind; if (seen.has(k) || (byK[r.kind] || 0) >= 2) continue; seen.add(k); byK[r.kind] = (byK[r.kind] || 0) + 1; top.push(r); }
  for (const r of rows){ if (top.length >= 6) break; if (!top.includes(r)) top.push(r); }
  return top;
}
function wantDeals(){
  const put = h => { const el = document.getElementById('wdeals'); if (el) el.innerHTML = '<h2>🏷️ Best deals today <small>live Canadian store prices, read once a day</small></h2>' + h; };
  wsOffers().then(m => { const top = dealRows(ws.list, m), el = document.getElementById('wdeals'); if (!el || el.dataset.n === String(top.length)) return; el.dataset.n = top.length;
    const cue = r => { const pc = Math.round(Math.abs(1 - r.ratio) * 100); return pc < 1 ? `about ${r.vs}` : `${pc}% ${r.ratio < 1 ? 'under' : 'over'} ${r.vs}`; };
    put(!top.length ? '<p class="hint">No Canadian store price to compare today.</p>' : `<ol class="ws-list">${top.map(r => { const ph = ws.photos[r.p.id];
      return `<li><a class="ws-deal" href="${esc(r.o.url)}" target="_blank" rel="noopener noreferrer">${ph ? `<img src="/shop-img/${esc(ph.file)}" alt="" loading="lazy" decoding="async" data-err="hide">` : '<span class="ws-noimg" aria-hidden="true">📦</span>'}
        <span class="ws-txt"><span class="ws-name">${esc(r.p.name)}</span><span class="ws-sub">${esc(r.o.store)}${r.o.pre ? ' · pre-order' : ''}</span><span class="ws-price">CA$${Number(r.o.cad).toFixed(2)} <span class="ws-cue${r.ratio <= 1.02 ? ' good' : ''}">${esc(cue(r))}</span></span></span><span aria-hidden="true">↗</span></a></li>`; }).join('')}</ol>
      <p class="hint">Ranked by how far the cheapest in-stock Canadian store price is below MSRP, or below market price when we have no MSRP. US stores are left out because their prices don’t include shipping and duty. Check the store’s page before you buy.</p>`);
  }).catch(() => put('<p class="hint">Couldn’t read the store prices. Open the Want list again to try once more.</p>'));
}
/* ---------- incoming orders ---------- */
const ORD_ST = ['Waiting', 'In transit', 'Delivered'];
const wsOrders = () => (vstate.shop && Array.isArray(vstate.shop.orders) ? vstate.shop.orders : []);
function wsOrdSave(list){ vstate.shop = vstate.shop || {}; vstate.shop.orders = list; saveVState(); wantOrders(true); }
function wantOrders(force){
  const el = document.getElementById('word'); if (!el || (!force && el.contains(document.activeElement))) return;   // not while a form is being filled in
  const list = wsOrders(), n = list.filter(o => o.status !== 'Delivered').length, open = ws.ordOpen || ws.ordAdd;
  const h = `<div class="ws-ordh"><button type="button" class="ws-tog" data-wsord="tog" aria-expanded="${open}"><span>📦 Incoming orders</span><span class="pill${n ? '' : ' no'}">${!vstateLoaded ? 'Loading…' : n ? n + ' on the way' : 'None waiting'}</span><span class="ws-chv" aria-hidden="true">${open ? '▾' : '▸'}</span></button>${open && vstateLoaded ? `<button type="button" class="btn ghost" data-wsord="add">${ws.ordAdd ? 'Cancel' : '+ Add order'}</button>` : ''}</div>
    ${!open ? '' : `${ws.ordAdd ? `<form class="ws-form" data-wsform>
      <input type="text" name="store" placeholder="Store" aria-label="Store" required maxlength="80"><input type="text" name="item" placeholder="What you ordered" aria-label="What you ordered" required maxlength="140">
      <select name="status" aria-label="Status"><option>Waiting</option><option>In transit</option></select><input type="date" name="eta" aria-label="Expected delivery date">
      <input type="url" name="tracking" placeholder="Tracking link (optional)" aria-label="Tracking link"><button type="submit" class="btn">Save order</button></form>` : ''}
    ${list.length ? `<ul class="ws-list one">${list.map(o => `<li class="ws-row${o.status === 'Delivered' ? ' done' : ''}"><span class="ws-txt"><span class="ws-name">${esc(o.item)}</span><span class="ws-sub">${esc(o.store)}${o.eta ? ' · expected ' + esc(o.eta) : ''}${/^https?:/i.test(o.tracking || '') ? ` · <a href="${esc(o.tracking)}" target="_blank" rel="noopener noreferrer">Track ↗</a>` : ''}</span></span>
      <button type="button" class="want" data-wsst="${esc(o.id)}" title="Tap to change the status">${esc(o.status || 'Waiting')}</button><button type="button" class="x" data-wsdel="${esc(o.id)}" aria-label="Remove the order for ${esc(o.item)}">×</button></li>`).join('')}</ul>` : '<p class="hint">Keep track of real orders that are waiting to ship or on their way.</p>'}`}`;
  if (el.innerHTML !== h) el.innerHTML = h;
}
document.addEventListener('click', e => { const t = e.target.closest('[data-wsord],[data-wsst],[data-wsdel]'); if (!t || !vstateLoaded) return;
  if (t.dataset.wsord === 'tog'){ ws.ordOpen = !(ws.ordOpen || ws.ordAdd); ws.ordAdd = false; wantOrders(true); }
  else if (t.dataset.wsord){ ws.ordAdd = !ws.ordAdd; ws.ordOpen = true; wantOrders(true); }
  else if (t.dataset.wsst) wsOrdSave(wsOrders().map(o => o.id === t.dataset.wsst ? {...o, status: ORD_ST[(ORD_ST.indexOf(o.status) + 1) % ORD_ST.length], updated: today()} : o));
  else wsOrdSave(wsOrders().filter(o => o.id !== t.dataset.wsdel));
  const sel = t.dataset.wsord ? `[data-wsord="${t.dataset.wsord}"]` : t.dataset.wsst ? `[data-wsst="${CSS.escape(t.dataset.wsst)}"]` : '[data-wsord="tog"]';
  document.querySelector(sel)?.focus({preventScroll: true}); });
document.addEventListener('submit', e => { if (!e.target.matches('[data-wsform]')) return; e.preventDefault(); if (!vstateLoaded) return;
  const f = new FormData(e.target), v = k => String(f.get(k) || '').trim(); if (!v('store') || !v('item')) return;
  ws.ordAdd = false; ws.ordOpen = true; wsOrdSave([{id: newId(), store: v('store'), item: v('item'), status: v('status') || 'Waiting', eta: v('eta'), tracking: v('tracking'), updated: today()}, ...wsOrders()]);
  document.querySelector('[data-wsord="add"]')?.focus({preventScroll: true}); });
/* ---------- store rankings: a score out of 100 for each store, from today's prices ---------- */
function rankStores(info, m){
  const st = new Map(((info && info.stores) || []).map(s => [s.id, {name: s.name, city: s.city || '', cur: s.cur || 'CAD', base: s.base || '', day: s.day, inStock: 0, wins: 0, ratios: []}]));
  for (const p of ws.list || []){ const os = ((m && m['deal-' + p.id]) || []).filter(x => x.inStock); if (!os.length) continue;
    const win = os.find(x => x.cur === 'CAD') || os[0], ref = p.msrp || p.market, seen = new Set(); if (st.has(win.sid)) st.get(win.sid).wins++;
    for (const o of os){ const r = st.get(o.sid); if (!r || seen.has(o.sid)) continue; seen.add(o.sid); r.inStock++; if (ref && o.usd != null) r.ratios.push(Math.max(.5, Math.min(2.5, o.usd / ref))); } }
  const grade = n => n >= 90 ? 'A+' : n >= 82 ? 'A' : n >= 74 ? 'B+' : n >= 66 ? 'B' : n >= 55 ? 'C' : 'D';
  return [...st.values()].map(r => { if (!r.inStock) return {...r, avg: null, score: null, grade: '–'};
    const avg = r.ratios.length ? r.ratios.reduce((a, b) => a + b, 0) / r.ratios.length : null;
    const price = avg == null ? 25 : avg <= 1 ? Math.min(50, 40 + (1 - avg) * 50) : Math.max(0, 40 - (avg - 1) * 50);
    const score = Math.round(price + Math.min(25, Math.sqrt(r.wins) * 6.5) + Math.min(15, Math.sqrt(r.inStock) * 2.5) + (r.cur === 'CAD' ? 10 : 0));
    return {...r, avg, score, grade: grade(score)}; })
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.wins - a.wins || b.inStock - a.inStock || a.name.localeCompare(b.name));
}
function openRankings(){
  if (document.querySelector('.ws-veil')) return; const was = document.activeElement;
  const w = document.createElement('div'); w.className = 'ws-veil';
  const shell = h => { w.innerHTML = `<div class="ws-box tile" role="dialog" aria-modal="true" aria-label="Store rankings"><button type="button" class="ws-x" data-wsclose aria-label="Close">✕</button>${h}</div>`; w.querySelector('.ws-x').focus(); };
  const close = () => { w.remove(); document.documentElement.style.overflow = ''; document.removeEventListener('keydown', key, true); if (was && was.isConnected) was.focus({preventScroll: true}); };
  const key = e => { if (e.key === 'Escape'){ e.stopPropagation(); close(); }
    if (e.key === 'Tab'){ const f = [...w.querySelectorAll('a[href],button')], a = document.activeElement; if (e.shiftKey ? a === f[0] : a === f[f.length - 1]){ e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } } };
  w.addEventListener('click', e => { if (e.target === w || e.target.closest('[data-wsclose]')) close(); });
  document.body.appendChild(w); document.documentElement.style.overflow = 'hidden'; document.addEventListener('keydown', key, true);
  shell('<h2>🏆 Store rankings</h2><p class="hint">Reading today’s store prices…</p>');
  const info = ws.info ? Promise.resolve(ws.info) : fetch('/api/stores', {credentials: 'same-origin', cache: 'no-store'}).then(r => r.ok ? r.json() : Promise.reject(new Error('stores ' + r.status))).then(j => (ws.info = j));
  Promise.all([info, wsOffers()]).then(([inf, m]) => { if (!w.isConnected) return; const rows = rankStores(inf, m), day = (inf.run && inf.run.day) || (rows.find(r => r.day) || {}).day || '';
    const avg = r => { const d = Math.round((r.avg - 1) * 100); return d === 0 ? 'at MSRP or market' : Math.abs(d) + (d < 0 ? '% under' : '% over'); };
    shell(`<h2>🏆 Store rankings <small>${rows.length} stores${day ? ' · read ' + esc(fmtDate(day)) : ''}</small></h2>${rows.length ? `<ol class="ws-list one">${rows.map((r, i) => `<li class="ws-row${r.score == null ? ' done' : ''}"><span class="ws-n">${r.score != null ? '#' + (i + 1) : '–'}</span>
      <span class="ws-txt">${r.base ? `<a class="ws-name" href="${esc(r.base)}" target="_blank" rel="noopener noreferrer">${esc(r.name)} ↗</a>` : `<span class="ws-name">${esc(r.name)}</span>`}<span class="ws-sub">${r.city ? esc(r.city) + ' · ' : ''}${r.cur === 'USD' ? 'US store, + shipping and duty' : 'Canadian store'}</span>
      <span class="ws-sub">${r.inStock ? `${r.avg != null ? 'Average ' + avg(r) + ' · ' : ''}${r.wins} best price${r.wins === 1 ? '' : 's'} · ${r.inStock} in stock` : 'Nothing we track in stock today'}</span></span><span class="ws-score">${r.score ?? '–'}<small>${r.score != null ? r.grade : ''}</small></span></li>`).join('')}</ol>` : '<p class="hint">No store prices yet.</p>'}
      <p class="hint">Score out of 100: 50 for price against MSRP or market, 25 for best prices, 15 for how much is in stock, 10 for a Canadian store (no duty). Updated once a day from the stores’ own sites.</p>`);
  }).catch(() => { if (w.isConnected) shell('<h2>🏆 Store rankings</h2><p class="hint">Couldn’t read the store prices. Close this and try again in a moment.</p>'); });
}
document.addEventListener('ppb:rankings', openRankings);
