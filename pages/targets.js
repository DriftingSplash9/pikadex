/* v180 (step 3 of the price plan, 30 Dec 2026): one price target per wanted item. There were two alert systems: a US$ target on the
   Price history page and a list of "price alerts" with CA$ limits under the Want list. Now the Want list item holds the one target,
   set from its row, its card page or Price history. The amount is kept as typed: {target, targetCur: 'CAD' | 'USD'} (no targetCur =
   US$, as older ones were saved), so a CA$ target never moves with the exchange rate. The rule for "at your target" is PXC.met
   (public/pxcalc.js). It is met by today's market price or by a Canadian store that has it in stock; a US store's price leaves out
   shipping and duty, so it never counts. Binder page only. */
let tg = null;       // the open target form: {key, v (as typed), cur, was, err}; key = 'b|<item id>' or, not wanted yet, 'c|SET|num|finish'
let wx = null;       // the open "anything else" form: {name, url, notes, v, cur, from, err}
let buyShow = '';    // which part of the Want list shows: '' all, 'target', 'news'
try { buyShow = sessionStorage.getItem(LSK('ppb-buyshow')) || ''; } catch {}
const buyShowSet = v => { buyShow = v; try { sessionStorage.setItem(LSK('ppb-buyshow'), v); } catch {} };
const curNow = () => inCad() ? 'CAD' : 'USD';
const inCur = (v, cur) => (cur === 'CAD' ? 'CA$' : '$') + (hideVals ? ' ••' : NF2.format(v));
const tgTxt = b => { const t = PXC.shown(b, curNow(), FXR); return t ? inCur(t.v, t.cur) : ''; };
// what was typed as an amount, null for nothing, NaN for something else; "1,200.50", "CA$120" and "120,50" all work
function tgNum(s){ s = String(s).trim(); if (!s) return null; s = s.replace(/^(CA|US)?\s*\$/i, '').replace(/\s/g, ''); if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.'); s = s.replace(/,(?=\d{3}(\D|$))/g, '');
  const n = /^\d*\.?\d+$|^\d+\.$/.test(s) ? Math.round(+s * 100) / 100 : NaN; return n > 0 && n <= 1e6 ? n : NaN; }
// today's market price of a wanted item in US$, or null when nobody has read one (a stand-in price never meets a target)
function pxNow(b){ const w = pxwOf(b); if (w && w.now != null) return w.now; if (b.kind === 'sealed') return null;
  const c = SETS[b.set] && cardOf(b.set, +b.num), f = b.finish || 'R'; return c && PXC.live(c, f) ? priceOf(c, f) : null; }
const wantTop = b => b.kind === 'sealed' ? (STO.got.get('want-' + b.id + '|3') || []).find(o => o.inStock) || null : null;   // Canadian stores come first
function tgHit(b){ if (b.got || !(b.target > 0)) return ''; if (PXC.met(b, pxNow(b), FXR)) return 'market';
  const o = wantTop(b); return o && o.cur === 'CAD' && PXC.met(b, o.usd, FXR, o.cad) ? 'store' : ''; }
const pxFlags = b => (pxwOf(b) || {flags: []}).flags.length > 0;
// Home's line and the Want list's: how many are at their target, and how many others got cheaper
function pxNews(){ const L = buy.filter(b => !b.got), hit = L.filter(tgHit).length, drop = L.filter(b => !tgHit(b) && pxFlags(b)).length;
  return [hit ? `🎯 ${hit} at your target` : '', drop ? `📉 ${drop} price drop${drop === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · '); }
function watchPill(b){ if (b.got) return ''; const w = pxwOf(b), hit = tgHit(b), out = [], p = v => Math.abs(Math.round(v * 100)) + '%';
  if (hit) out.push(`<span class="pxw hit">🎯 At your target${hit === 'store' ? ' in a store' : ''}</span>`);
  if (w){ if (w.pAdd != null && w.pAdd <= -.005) out.push(`<span class="pxw ${w.flags.includes('drop') ? 'hit' : 'dn'}">▼ ${p(w.pAdd)} since added</span>`);
    else if (w.p7 != null && w.p7 <= -.05) out.push(`<span class="pxw hit">▼ ${p(w.p7)} this week</span>`);
    else if (w.pAdd != null && w.pAdd >= .005) out.push(`<span class="pxw up">▲ ${p(w.pAdd)} since added</span>`);
    if (w.flags.includes('low')) out.push('<span class="pxw hit">Lowest in 90 days</span>'); }
  return out.length ? '<br>' + out.join(' ') : ''; }
// how a store's price compares with today's market price; nothing when either is missing
function storeCmp(b, o){ const m = b && b.kind === 'sealed' ? pxNow(b) : null; if (!o || o.usd == null || !(m > 0)) return '';
  const d = o.usd - m, pc = Math.round(Math.abs(d) / m * 100), us = o.cur === 'USD' ? ', before shipping and duty' : '';
  return `<span class="st-cmp${d < 0 && pc >= 2 && !us ? ' good' : ''}">${pc < 2 ? 'About the market price' : `${hideVals ? '' : money(Math.abs(d)) + ' '}${hideVals ? pc + '%' : `(${pc}%)`} ${d < 0 ? 'below' : 'above'} market`}${us}</span>`; }

/* ---------- the one control ---------- */
const tgItem = key => key.startsWith('b|') ? buy.find(b => 'b|' + b.id === key) : null;
function tgHtml(key, name){
  const b = tgItem(key), on = b && b.target > 0;
  if (!tg || tg.key !== key) return `<span class="tg" data-tg="${esc(key)}"><button type="button" class="want tgb${on ? ' on' : ''}" data-tgopen aria-label="${on ? `Target price for ${esc(name)}: ${esc(tgTxt(b))}. Change it` : `Set a target price for ${esc(name)}`}">🎯 ${on ? 'Target ' + esc(tgTxt(b)) : 'Set target'}</button></span>`;
  return `<span class="tg" data-tg="${esc(key)}"><form class="tgf" data-nosubmit><label>Target price, ${tg.cur === 'CAD' ? 'CA$' : 'US$'}<input id="tgin" inputmode="decimal" autocomplete="off" maxlength="14" value="${esc(tg.v)}" placeholder="e.g. 120"${tg.err ? ' aria-invalid="true" aria-describedby="tgerr"' : ''}></label>
    <span class="tga"><button class="btn" type="submit">Save</button>${on ? `<button class="btn ghost" type="button" data-tgclear>Clear</button>` : ''}<button class="btn ghost" type="button" data-tgclose>Cancel</button></span>${tg.err ? `<span class="warn" id="tgerr" role="alert">${esc(tg.err)}</span>` : ''}</form></span>`;
}
const tgBox = key => [...document.querySelectorAll('[data-tg]')].find(e => e.dataset.tg === key);
function tgDraw(key, focus){ const e = tgBox(key); if (!e) return; const b = tgItem(key); e.outerHTML = tgHtml(key, b ? b.name : (cardOf(key.split('|')[1], +key.split('|')[2]) || {}).name || '');
  if (focus){ const n = tgBox(key).querySelector(focus); if (n){ n.focus({preventScroll: true}); if (n.select) n.select(); } } }
// a page that redraws itself keeps the box being typed in: call before, then call what it returns
function tgKeep(){ const a = document.activeElement, id = a && ['spq', 'tgin', 'wxname', 'wxurl', 'wxnotes', 'wxt'].includes(a.id) ? a.id : '', at = id ? [a.selectionStart, a.selectionEnd] : null;
  return () => { const n = id && document.getElementById(id); if (n){ n.focus({preventScroll: true}); try { n.setSelectionRange(...at); } catch {} } }; }
function tgOpen(key){ const was = tg && tg.key; const b = tgItem(key), t = b ? PXC.shown(b, curNow(), FXR) : null, v = t ? t.v.toFixed(2) : '';
  tg = {key, v, was: v, cur: t ? t.cur : curNow(), err: ''}; if (was && was !== key) tgDraw(was); tgDraw(key, '#tgin'); }
function tgShut(){ const k = tg && tg.key; tg = null; if (k) tgDraw(k, '[data-tgopen]'); }
async function tgSave(clear){
  const T = tg; if (!T) return; const n = clear ? null : tgNum(T.v);
  if (Number.isNaN(n)){ T.err = 'Type an amount, like 120 or 89.50.'; tgDraw(T.key, '#tgin'); return; }
  if (!clear && T.v === T.was || n == null && T.key.startsWith('c|')) return tgShut();
  if (!db) return status('Targets need your collection store, which isn’t reachable here.', true);
  const body = {target: n, targetCur: n == null ? null : T.cur}, add = T.key.startsWith('c|'); let id = T.key.slice(2); T.err = ''; tg = null;
  try {   // the list's own listener draws the page again
    if (!add) await db.doc('buylist/' + id).update(body);
    else { const [, code, num, f] = T.key.split('|'), ex = inBuy(code, +num); id = ex ? ex.id : buyKey(code, +num); await (ex ? db.doc('buylist/' + id).update(body) : db.doc('buylist/' + id).set({...buyDoc(code, +num, f), ...body})); }
    status(n == null ? 'Target cleared.' : add ? 'Target saved, and the card is on your Want list.' : 'Target saved.'); tgDraw('b|' + id, '[data-tgopen]');
  } catch { T.err = 'Couldn’t save that. Try again.'; tg = T; tgDraw(T.key, '#tgin'); }
}
document.addEventListener('click', e => { const o = e.target.closest('[data-tgopen]'); if (o) return tgOpen(o.closest('[data-tg]').dataset.tg);
  if (e.target.closest('[data-tgclose]')) return tgShut(); if (e.target.closest('[data-tgclear]')) return tgSave(true);
  const w = e.target.closest('[data-cwant]'); if (w){ const [code, num, f] = w.dataset.cwant.split('|'); toggleWant(code, +num, f); } });
document.addEventListener('input', e => { if (e.target.id === 'tgin' && tg) tg.v = e.target.value; });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && e.target.id === 'tgin'){ e.stopPropagation(); tgShut(); } }, true);
document.addEventListener('submit', e => { if (e.target.matches('.tgf')){ e.preventDefault(); tgSave(); } });

/* ---------- the card page: want it, and at what price ---------- */
function cardWant(code, num, f){ const c = cardOf(code, num), b = inBuy(code, num); if (!c) return '';
  return `<button type="button" class="want" data-cwant="${esc(code)}|${num}|${esc(f)}" aria-pressed="${!!b}">${b ? '★ On Want list' : '☆ Want'}</button>${b && b.got ? '' : tgHtml(b ? 'b|' + b.id : `c|${code}|${num}|${f}`, c.name)}${b && !b.got ? watchPill(b).replace('<br>', '') : ''}${b && (b.finish || 'R') !== f ? `<span class="hint">You want the ${esc(FIN_LABEL[b.finish || 'R'] || b.finish)} one.</span>` : ''}`; }
const cwFin = () => { const c = cardOf(vsel.code, vsel.num), F = c ? finsOf(c, vsel.code) : ['R']; return F.includes(vsel.pf) ? vsel.pf : c ? defaultFinishOf(c, vsel.code) : 'R'; };
function cardWantDraw(){ const e = document.getElementById('cwant'); if (!e || !vsel) return; const back = tgKeep(), a = document.activeElement, w = a && a.matches('[data-cwant]');
  e.innerHTML = cardWant(vsel.code, vsel.num, cwFin()); back(); if (w) e.querySelector('[data-cwant]').focus({preventScroll: true}); }

/* ---------- anything else: a shop sale, an import, something the price list doesn't have ----------
   Kept as {kind: 'sealed'} with no product id: no daily price, but the stores are searched by its name. Pika Mart's "Add to Want list"
   opens it filled in (sessionStorage, shop.js), with the MSRP as the starting target. */
function wxFromShop(){ try { const raw = sessionStorage.getItem('ppb-wlpre'); if (!raw) return; sessionStorage.removeItem('ppb-wlpre'); const q = JSON.parse(raw);
  wx = {name: q.name || '', url: q.url || '', notes: q.notes || '', v: q.msrp_usd ? (q.msrp_usd * (inCad() ? FXR : 1)).toFixed(2) : '', cur: curNow(), from: 'shop', err: ''}; } catch {} }
function wxHtml(){ if (!wx) return '';
  const f = (id, k, label, more) => `<label${k === 'v' ? '' : ' class="wx-w"'}>${label}<input id="${id}" data-wx="${k}" value="${esc(wx[k])}" ${more}></label>`;
  return `<form class="sp wxf" data-nosubmit aria-label="Add anything else">${wx.from === 'shop' ? `<p class="wx-from">Filled in from Pika Mart. Check it, then press Add.${wx.v ? ' The target starts at its retail price (MSRP).' : ''}</p>` : '<p class="hint wx-w">For something the price list doesn’t have. It gets no daily market price, but the stores are checked for its name each day.</p>'}
    ${f('wxname', 'name', 'Name', 'maxlength="200" placeholder="e.g. Costco 30th Celebration box" autocomplete="off"')}${f('wxurl', 'url', 'Link (optional)', 'type="url" maxlength="500" placeholder="https://"')}${f('wxnotes', 'notes', 'Notes (optional)', 'maxlength="1000"')}${f('wxt', 'v', `Target price, ${wx.cur === 'CAD' ? 'CA$' : 'US$'} (optional)`, 'inputmode="decimal" maxlength="14" autocomplete="off"')}
    <span class="tga"><button class="btn" type="submit">Add</button><button class="btn ghost" type="button" data-wxclose>Cancel</button></span>${wx.err ? `<span class="warn wx-w" role="alert">${esc(wx.err)}</span>` : ''}</form>`; }
const wxSub = b => (/^https?:\/\//i.test(b.url || '') ? `<br><a class="wx-link" href="${esc(b.url)}" target="_blank" rel="noopener noreferrer">Link ↗</a>` : '') + (b.notes ? `<br><span class="sub wx-note">${esc(b.notes)}</span>` : '');
async function wxSave(){
  const n = tgNum(wx.v), url = wx.url.trim(), bad = !wx.name.trim() ? ['Give it a name.', 'wxname'] : url && !/^https?:\/\//i.test(url) ? ['The link must start with https://', 'wxurl'] : Number.isNaN(n) ? ['Type the target as an amount, like 120 or 89.50.', 'wxt'] : null;
  if (bad){ wx.err = bad[0]; renderBuy(); document.getElementById(bad[1]).focus(); return; }
  if (!db) return status('The Want list needs your collection store, which isn’t reachable here.', true); const keep = wx;
  try { wx = null; await db.doc('buylist/x-' + newId()).set({kind: 'sealed', name: keep.name.trim(), url, notes: keep.notes.trim(), img: '', phase: 'Wishlist', addUsd: null, target: n, targetCur: n == null ? null : keep.cur, got: false, added: new Date().toISOString()}); status('Added to your Want list.'); renderBuy(); }
  catch { wx = {...keep, err: 'Couldn’t add that. Try again.'}; renderBuy(); }
}
document.addEventListener('input', e => { const k = e.target.dataset && e.target.dataset.wx; if (k && wx) wx[k] = e.target.value; });
document.addEventListener('submit', e => { if (e.target.matches('.wxf')){ e.preventDefault(); wxSave(); } });
document.addEventListener('click', e => {
  if (e.target.closest('#wxopen')){ wx = wx ? null : {name: '', url: '', notes: '', v: '', cur: curNow(), from: '', err: ''}; renderBuy(); const n = document.getElementById(wx ? 'wxname' : 'wxopen'); if (n) n.focus({preventScroll: true}); return; }
  if (e.target.closest('[data-wxclose]')){ wx = null; renderBuy(); return; }
  const s = e.target.closest('[data-buyshow]'); if (s){ buyShowSet(s.dataset.buyshow); renderBuy(); const n = document.querySelector(`[data-buyshow="${buyShow}"]`); if (n) n.focus({preventScroll: true}); } });

/* ---------- the filter over the list ---------- */
const BUY_SHOW = {target: b => !b.got && b.target > 0, news: b => !b.got && (!!tgHit(b) || pxFlags(b))};
function buyChips(){ const n = k => buy.filter(BUY_SHOW[k]).length, t = n('target'), d = n('news');
  if (buyReady && buyShow && !(buyShow === 'target' ? t : d) && (buyShow === 'target' || pxw)) buyShowSet('');
  if (!t && !d) return ''; const c = (k, s) => `<button type="button" class="btn${buyShow === k ? '' : ' ghost'}" data-buyshow="${k}" aria-pressed="${buyShow === k}">${s}</button>`;
  return `<div class="chips buychips" role="group" aria-label="Show">${c('', `All ${buy.length}`)}${t ? c('target', `🎯 With a target ${t}`) : ''}${d ? c('news', `📉 Dropped or at target ${d}`) : ''}</div>`; }

/* ---------- the Want list page ---------- */
function renderBuy(){
  wxFromShop(); const sold = $('#wstores'), chips = buyChips(), back = tgKeep(), show = BUY_SHOW[buyShow] || (() => true);
  const phases = []; for (const b of buy) if (show(b) && !phases.includes(b.phase)) phases.push(b.phase);
  phases.sort((a,b) => (a === 'Wishlist') - (b === 'Wishlist') || a.localeCompare(b));
  const open = buy.filter(b => !b.got), cost = open.reduce((n,b) => n + bCost(b), 0);
  const sk = b => b.kind === 'sealed' ? '~' + b.name : b.set + b.num;
  const body = phases.map(ph => { const items = buy.filter(b => b.phase === ph && show(b)).sort((a,b) => sk(a).localeCompare(sk(b), undefined, {numeric:true}));
    const left = items.filter(b => !b.got).reduce((n,b) => n + bCost(b), 0);
    return `<tr class="phase"><td colspan="7">${esc(ph)} <span class="mono" style="font-weight:500;color:var(--muted)">· ${items.filter(b=>!b.got).length} to get · ${money(left)}</span></td></tr>` + items.map(b => { const s = SETS[b.set], sl = b.kind === 'sealed';
      const no = sl ? (tcgImg(b.img) ? `<img class="bthumb" src="${esc(tcgImg(b.img))}" alt="" loading="lazy" data-err="hide">` : '📦') : s ? numLabel(s,{num:b.num}) : esc(b.num);
      const sub = sl ? (b.pid ? esc(SEALED_KIND(b.name)) + ' · ' + esc(b.gname || '') : 'No daily market price') : esc(s ? s.name : b.set) + ((b.finish || 'R') !== 'R' ? ' · ' + esc(FIN_LABEL[b.finish] || b.finish) : '') + (b.rarity ? ' · ' + esc(b.rarity) : '');
      return `<tr class="${b.got?'got':''}"><td class="gotc"><label class="gotl"><input type="checkbox" id="got-${esc(b.id)}" data-got="${esc(b.id)}" ${b.got?'checked':''} aria-label="Got ${esc(b.name)}"></label></td><td class="num">${no}</td><td>${!sl && s && cardOf(b.set, +b.num) ? `<button type="button" class="cname-btn" data-view="${esc(b.set)}|${+b.num}|${esc(b.finish || 'R')}" title="Open ${V3D}">${esc(b.name)}</button>` : `<span class="cname">${esc(b.name)}</span>`}<br><span class="sub" style="font-size:12px">${sub}</span>${sl ? wxSub(b) : ''}${watchPill(b)}${b.got ? '' : '<br>' + tgHtml('b|' + b.id, b.name) + wantBuy(b)}</td><td class="r num">${b.shopPrice != null ? cad(b.shopPrice) : '–'}</td><td>${b.stock ? `<span class="pill ${/yes/i.test(b.stock)?'':'no'}">${esc(b.stock)}</span>` : ''}</td><td class="r num">${money(bMarket(b))}</td><td class="r"><button class="x" data-del="${esc(b.id)}" aria-label="Remove ${esc(b.name)} from the Want list">×</button></td></tr>`; }).join(''); }).join('');
  const shop = buy.some(b => b.shopPrice != null || b.stock);   // v78: the shop columns only show to someone whose list has those prices
  $('#main').innerHTML = `
    <h1>Want list</h1>
    <p class="sub">What you want, and where to buy it. ${open.length} item${open.length === 1 ? '' : 's'} to get · about ${money(cost)} (${curName()}) at the best price listed.</p>
    ${helpQ('buy', 'Ticking a card adds one copy to your collection, in the finish you want; ticking a box, pack or tin just marks it bought.', `Press 🎯 Set target on anything to say what you’d pay. It shows 🎯 At your target when today’s market price, or a Canadian store that has it in stock, is at or under that. A target stays in the currency you typed it in.`, `Prices are read once a day. A green ▼ means the TCGplayer market price fell ${pxw ? Math.round(pxw.drop * 100) : 5}% or more since you added the item or over the last week. For boxes, packs and tins, the store line also says how that store’s price compares with the market price.`, (shop ? 'Shop prices and stock are typed in by you, in CA$. ' : '') + `Market is the latest daily TCGplayer market price (US$, shown in ${curName()}); a card not yet read by the price watch shows its 29 Nov value. Totals count the shop price where there is one, converted at ${FXR ? FXR + ' (Bank of Canada, ' + esc(FXD) + ')' : '1.43'} CA$ per US$.`)}
    ${dexBar('Tools', `<button class="btn" id="spopen" aria-expanded="${sp.open}">${sp.open ? '✕ Close' : '📦 Add a box, pack or tin'}</button><button class="btn" id="wxopen" aria-expanded="${!!wx}">${wx ? '✕ Close' : '✎ Add anything else'}</button><a class="btn" href="/prices.html#watch">📈 Price charts</a><button type="button" class="btn" data-rank>🏆 Store rankings</button>`, 'buybar')}
    ${spHtml()}${wxHtml()}${chips}
    <div class="tablebox"><table class="buyt wantt${shop ? '' : ' noshop'}"><thead><tr><th>Got</th><th>No.</th><th>Item</th><th class="r">Shop</th><th>In stock</th><th class="r">Market</th><th></th></tr></thead><tbody>${body || '<tr><td colspan="7" class="empty">Nothing here yet. Open a set and press “+ Want list” on a card you want, or add a box, pack or tin above.</td></tr>'}</tbody></table></div>
    <div id="wstores"></div>
`;
  if (sold && sold.firstChild) $('#wstores').replaceWith(sold); wantStores();
  back();
  loadWatch();
}
