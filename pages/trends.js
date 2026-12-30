/* ---------- v179: A small chart of the collection's value and the week's biggest risers and fallers. Whole collection and set pages: a 30-day
   change beside the price. All of it from one answer of /api/prices (r=1M), read once per page load, and the sums in public/pxcalc.js,
   so the figures agree with Price history. A card with no history yet says so, it never shows 0%. */
const trd = {got: {}, wait: {}, days: 30};
function pxLoad(r = '1M'){
  if (trd.got[r]) return Promise.resolve(trd.got[r]);
  return trd.wait[r] || (trd.wait[r] = fetch('/api/prices?r=' + r, {credentials: 'same-origin', cache: 'no-store'}).then(x => x.ok ? x.json() : null).catch(() => null).then(j => {
    delete trd.wait[r]; if (j && j.days && j.items) trd.got[r] = j; return trd.got[r] || null; }));
}
// one owned card in one finish as the sums want it
const pxItem = (code, c, f, n) => ({k: PXC.live(c, f) ? `c|${code}|${c.num}|${f}` : '', n, now: priceOf(c, f) ?? null, code, c, f});
// every owned card of a set (its Classic Collection too), the way stats() counts them; num = one card, fin = one finish
function pxOwned(code, num, fin){
  const out = [];
  for (const k of num ? [code] : [code, JOINED[code]]){ const s = SETS[k]; if (!s) continue;
    for (const c of num ? [cardOf(k, +num)].filter(Boolean) : s.cards){ const h = have(k, c.num);
      for (const f of finsWithOwned(c, k, h)) if ((!fin || f === fin) && cnt(h, f) > 0) out.push(pxItem(k, c, f, cnt(h, f))); } }
  return out;
}
const pxSealed = () => slItems().filter(x => +x.qty > 0).map(x => ({k: 's|' + x.id, n: +x.qty, now: +x.usd || null, x}));
const pxAll = () => [...ORDER.filter(realShown).flatMap(k => pxOwned(k)), ...(sealedLoaded ? pxSealed() : [])];

/* ---- the 30-day change on a row: ref = "SET", "SET|number" or "SET|number|finish" ---- */
const pxFlat = x => Math.abs(x.pc ?? 0) < .05;
function pxtHtml(ref, bare){
  const PX = trd.got['1M']; if (!PX) return '&nbsp;';
  const [code, num, f] = ref.split('|'), x = PXC.change(PX, pxOwned(code, num, f), 30);
  if (x.none || x.fresh) return `<span class="hint">${x.fresh ? 'History starts today' : 'No history yet'}</span>`;
  if (x.pc == null) return '<span class="hint">–</span>';
  const up = x.pc > 0, flat = pxFlat(x), span = `<small>${x.span}<span aria-hidden="true">d</span><span class="vh"> days</span></small>`;
  return `<span class="${flat ? '' : up ? 'up' : 'dn'}" title="${flat ? 'No change' : (up ? 'Up ' : 'Down ') + money(Math.abs(x.d))} since ${esc(fmtDay(x.from))}">${flat ? 'No change' : `<span aria-hidden="true">${up ? '▲' : '▼'}</span><span class="vh">${up ? 'up' : 'down'} </span>${Math.abs(x.pc).toFixed(1)}%`}${bare && x.span >= 28 ? '' : ' ' + span}</span>`;
}
function pxtChip(ref, bare){ if (!trd.got['1M']) pxLoad().then(PX => { if (PX) pxtSoon(); }); return `<span class="pxt" data-pxt="${esc(ref)}"${bare ? ' data-bare' : ''}>${pxtHtml(ref, bare)}</span>`; }
let pxtT = 0;
function pxtSoon(){ if (pxtT) return; pxtT = setTimeout(() => { pxtT = 0;
  // rows a phone has lifted out of a long set's table (setWindow) are filled in too
  for (const r of [document, ...[...document.querySelectorAll('#main table.setcards tbody')].map(b => b.kept).filter(Boolean)])
    for (const el of r.querySelectorAll('[data-pxt]')) el.innerHTML = pxtHtml(el.dataset.pxt, 'bare' in el.dataset); }, 0); }
// the change of one copy over 30 days, for the collection's two sorts; null when there is no history
function pxtUsd(r){ const PX = trd.got['1M']; if (!PX) return null; const x = PXC.change(PX, [pxItem(r.code, r.c, r.f, 1)], 30); return x.d ?? null; }

/* ---- Home ----
   v40, v74 sealed too: the line under
   the big number. v179: from the same sums as the chart. Runs again when the sealed list arrives (ovValSync). */
async function ovChange(){
  if (!trd.got['1M']) await pxLoad();
  const el = document.getElementById('ovchg'); if (!el || !ownedReady) return;
  const PX = trd.got['1M'], list = PX ? pxAll() : [];
  const one = (lbl, n) => { const x = PXC.change(PX, list, n); if (x.d == null) return ''; const up = x.d > .005, dn = x.d < -.005;
    return `<span class="${up ? 'up' : dn ? 'down' : 'flat'}" title="Change since ${esc(fmtDay(x.from))}, with the cards and sealed boxes you have today"><i aria-hidden="true">${up ? '▲' : dn ? '▼' : '•'}</i>${lbl} ${up ? '+' : dn ? '−' : ''}${money(Math.abs(x.d))} <small>(${up ? '+' : dn ? '−' : ''}${Math.abs(x.pc ?? 0).toFixed(1)}%)</small></span>`; };
  el.innerHTML = PX ? one('Today', 1) + one('This week', 7) : '';
  ovTrendDraw(list);
}
const ovTrendHtml = () => `<div class="ovtr-c"><div class="ovtr-h"><h2 id="ovtrh">Value over time</h2><div class="cpx-r" role="group" aria-label="Time range">${[7, 30, 90].map(n => `<button type="button" data-ovtr="${n}" aria-pressed="${trd.days === n}">${n} days</button>`).join('')}</div></div>
    <p class="cpx-p" id="ovtrp" aria-live="polite">&nbsp;</p><div class="ovtr-s" id="ovtrs"></div><p class="hint" id="ovtrn">&nbsp;</p></div>
  <div class="ovtr-m" id="ovtrm"></div>`;
function ovTrendDraw(list = pxAll()){
  const box = document.getElementById('ovtr'); if (!box || box.hidden) return;
  const $1 = id => document.getElementById(id), PX = trd.got[trd.days > 30 ? '3M' : '1M'];
  for (const b of box.querySelectorAll('[data-ovtr]')) b.setAttribute('aria-pressed', +b.dataset.ovtr === trd.days);
  if (!PX){ $1('ovtrs').innerHTML = `<p class="hint">${trd.wait['1M'] || trd.wait['3M'] ? 'Loading…' : 'Couldn’t load the price history. <button type="button" class="linkbtn" data-ovtr="' + trd.days + '">Try again</button>'}</p>`; return; }
  const x = PXC.change(PX, list, trd.days), P = $1('ovtrp'), N = $1('ovtrn');
  if (x.d == null){ P.innerHTML = `<span>${x.fresh ? 'History starts today' : 'No history yet'}</span>`; N.textContent = '';
    $1('ovtrs').innerHTML = `<p class="hint">${x.fresh ? 'The first daily prices are in. The chart starts with tomorrow’s.' : 'Your cards are priced once a day. The chart starts after the first readings.'}</p>`; $1('ovtrm').hidden = true; return; }
  const flat = Math.abs(x.d) < .005, days = x.span === 1 ? 'day' : x.span + ' days';
  P.innerHTML = `<span class="ch ${flat ? '' : x.d > 0 ? 'up' : 'dn'}">${flat ? 'No change' : (x.d > 0 ? '▲ ' : '▼ ') + money(Math.abs(x.d)) + (x.pc != null ? ` (${Math.abs(x.pc).toFixed(1)}%)` : '')}</span> <span>${x.span < trd.days - 7 || (trd.days === 7 && x.span < 7) ? `in ${days}; readings go back to ${esc(fmtDay(x.from))}` : `in ${days}`}</span>`;
  N.innerHTML = `Worked out with the cards and sealed boxes you have today.${LITE ? '' : ' <a href="/prices.html">See everything in Price history ›</a>'}`;
  ovTrendChart(PX, PXC.series(PX, list, trd.days));
  ovMovers(list);
}
// the chart is drawn at its real width, so its lettering keeps its size
let ovC = null;
function ovTrendChart(PX, pts){
  const el = document.getElementById('ovtrs'), W = Math.max(240, Math.round(el.clientWidth)), H = 150, T = 10, B = 24, R = 8, t = i => Date.parse(PX.days[i] + 'T12:00:00Z');
  const v = pts.map(p => p[1]); let y0 = Math.min(...v), y1 = Math.max(...v); const pad = (y1 - y0) * .12 || Math.max(.05, y1 * .05); y0 = Math.max(0, y0 - pad); y1 += pad;
  const ts = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ts')) || 1, lab = [y1, (y0 + y1) / 2, y0].map(axisMoney), L = Math.ceil(Math.max(...lab.map(s => s.length)) * 7.4 * ts) + 12, x0 = t(pts[0][0]), x1 = t(pts[pts.length - 1][0]);
  const X = i => L + (t(i) - x0) / (x1 - x0 || 1) * (W - L - R), Y = u => T + (1 - (u - y0) / (y1 - y0)) * (H - T - B), end = pts[pts.length - 1], xy = pts.map(p => X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' ');
  ovC = {W, p: pts.map(p => [X(p[0]), Y(p[1]), PX.days[p[0]], p[1]])};
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(`Collection value, ${fmtDay(PX.days[pts[0][0]])} to ${fmtDay(PX.days[end[0]])}: ${money(pts[0][1])} to ${money(end[1])}`)}">
    ${[y1, (y0 + y1) / 2, y0].map((u, i) => `<line class="g" x1="${L}" x2="${W - R}" y1="${Y(u).toFixed(1)}" y2="${Y(u).toFixed(1)}"/><text x="${L - 7}" y="${(Y(u) + 4).toFixed(1)}" text-anchor="end">${lab[i]}</text>`).join('')}
    <text x="${L}" y="${H - 5}">${esc(fmtDay(PX.days[pts[0][0]]))}</text><text x="${W - R}" y="${H - 5}" text-anchor="end">${esc(fmtDay(PX.days[end[0]]))}</text>
    <polyline points="${xy}"/><circle class="d" cx="${X(end[0]).toFixed(1)}" cy="${Y(end[1]).toFixed(1)}" r="4"/><g class="hv" visibility="hidden"><line y1="${T}" y2="${H - B}"/><circle r="4.5"/></g></svg><span class="ovtr-t" hidden></span>`;
}
function ovTrendHover(e){
  const el = document.getElementById('ovtrs'), hv = el && el.querySelector('.hv'), tip = el && el.querySelector('.ovtr-t'); if (!hv || !ovC) return;
  const on = el.contains(e.target); hv.setAttribute('visibility', on ? 'visible' : 'hidden'); tip.hidden = !on; if (!on) return;
  const r = el.getBoundingClientRect(), x = e.clientX - r.left, p = ovC.p.reduce((a, b) => Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a);
  hv.firstChild.setAttribute('x1', p[0]); hv.firstChild.setAttribute('x2', p[0]); hv.lastChild.setAttribute('cx', p[0]); hv.lastChild.setAttribute('cy', p[1]);
  tip.innerHTML = `${esc(fmtDay(p[2]))} <b>${money(p[3])}</b>`; const left = p[0] < ovC.W / 2; tip.style.left = left ? p[0] + 10 + 'px' : 'auto'; tip.style.right = left ? 'auto' : ovC.W - p[0] + 10 + 'px';
}
document.addEventListener('pointermove', ovTrendHover, {passive: true}); document.addEventListener('pointerdown', ovTrendHover, {passive: true});
let ovRz = 0; addEventListener('resize', () => { clearTimeout(ovRz); ovRz = setTimeout(() => { const el = document.getElementById('ovtrs'); if (el && ovC && Math.abs(el.clientWidth - ovC.W) > 4) ovTrendDraw(); }, 200); });
// The week's biggest risers and fallers
function ovMovers(list){
  const el = document.getElementById('ovtrm'), PX = trd.got['1M']; el.hidden = !PX; if (!PX) return;
  const M = PXC.movers(PX, list, 7), from = PX.days[PXC.back(PX, 7)];
  const row = ({it, d, pc}) => { const up = d > 0, n = it.n > 1 ? ' · ×' + it.n : '', by = `<span class="ovmv-d ${up ? 'up' : 'dn'}"><b>${up ? '+' : '−'}${money(Math.abs(d))}</b>${pc == null ? '' : `<small>${up ? '+' : '−'}${Math.abs(pc).toFixed(1)}%</small>`}</span>`;
    return it.x ? `<li><a class="ovmv" href="#sealed"><span class="ovmv-i" aria-hidden="true">📦</span><span class="ovmv-n"><b>${esc(it.x.name)}</b><small>Sealed${n}</small></span>${by}</a></li>`
      : `<li><button type="button" class="ovmv" data-view="${esc(it.code)}|${it.c.num}|${esc(it.f)}"><img ${thumbAttrs(it.code, it.c, true)} src="/art/${encodeURIComponent(it.code)}/${it.c.num}?s=small&v=3" alt="" loading="lazy" decoding="async" data-err="hide"><span class="ovmv-n"><b>${esc(it.c.name)}</b><small>${esc(SETS[it.code].name)} · ${esc(FIN_NAME[it.f] || FIN_LABEL[it.f] || it.f)}${n}</small></span>${by}</button></li>`; };
  const part = (t, L, none) => `<div><h3>${t}</h3>${L.length ? `<ul>${L.slice(0, 3).map(row).join('')}</ul>` : `<p class="hint">${none}</p>`}</div>`;
  el.innerHTML = `<h2>Biggest changes this week</h2>${M.length ? `<div class="ovtr-2">${part('Went up', M.filter(m => m.d > 0), 'Nothing went up.')}${part('Went down', M.filter(m => m.d < 0), 'Nothing went down.')}</div><p class="hint">Since ${esc(fmtDay(from))}, all your copies together.</p>` : `<p class="hint">No price has changed since ${esc(fmtDay(from))}.</p>`}`;
}
document.addEventListener('click', e => { const b = e.target.closest('[data-ovtr]'); if (!b) return;
  trd.days = +b.dataset.ovtr; const r = trd.days > 30 ? '3M' : '1M'; if (!trd.got[r]) pxLoad(r).then(() => ovTrendDraw()); ovTrendDraw(); });
