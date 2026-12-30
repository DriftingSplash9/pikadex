/* ---------- v173: Two pages under Cards, for real cards only.
   #duplicates: A spare is a copy past the first of that card and finish, the same rule
   the Trade Counter's "all my doubles" uses. Ticked spares go on the Trade Counter's swap pile, and only when the button is pressed:
   the pile is what other people can see, so nothing is put there by opening or ticking. The button changes the pile's cards only,
   never who may see it (the server keeps `on`, `who` and `spares` when they aren't sent).
   #closest: the ten started sets nearest to done. What is typed, picked and drawn on Duplicates is kept in history.state.dup, beside
   scrollkeep.js's place, so Back finds a page of the same height. ---------- */
const DUP0 = {q: '', set: '', n: 200};
const dup = {...DUP0, entry: null, sel: new Set(), pile: null, at: 0, err: false, busy: false, last: null, note: ''};
const DUP_SORT = [['spare', 'Value of spares, highest first'], ['each', 'Value each, highest first'], ['qty', 'Most spares first'], ['name', 'Name A to Z'], ['set', 'Set, then card number']];
const dupKey = r => `${r.code}|${r.c.num}|${r.f}`;
const dupAll = () => collRows().filter(r => r.n >= 2).map(r => ({...r, k: dupKey(r), spare: r.n - 1, val: r.each != null ? r.each * (r.n - 1) : null}));
const dupPiled = r => Math.min(r.spare, (dup.pile && dup.pile.items[r.k]) || 0);
const dupLeft = r => r.spare - dupPiled(r);
const dupN = (n, w = 'spare') => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;
function dupPick(all, o, sort){
  const q = norm(o.q || ''), by = {each: (a, b) => (b.each ?? -1) - (a.each ?? -1), qty: (a, b) => b.spare - a.spare || (b.val ?? -1) - (a.val ?? -1),
    name: (a, b) => a.c.name.localeCompare(b.c.name) || (b.val ?? -1) - (a.val ?? -1), set: (a, b) => SETS[a.code].name.localeCompare(SETS[b.code].name) || a.c.num - b.c.num};
  return all.filter(r => (!o.set || r.code === o.set) && (!q || norm(r.c.name).includes(q))).sort(by[sort] || ((a, b) => (b.val ?? -1) - (a.val ?? -1)));
}
function dupKeep(){
  if (location.hash !== '#duplicates') return; const v = JSON.stringify([dup.q, dup.set, dup.n]);
  if ((history.state || {}).dup !== v) try { history.replaceState({...(history.state || {}), dup: v}, ''); } catch { /* Safari allows only so many a minute */ }
  dup.entry = v;
}
function dupBack(){
  const v = (history.state || {}).dup; if (v && v === dup.entry) return;
  let a = null; try { a = JSON.parse(v); } catch {}
  const [q, set, n] = Array.isArray(a) ? a : [DUP0.q, DUP0.set, DUP0.n]; Object.assign(dup, {q, set, n, entry: v || null});
  if (!v){ dup.sel.clear(); dup.last = null; dup.note = ''; }   // opened anew
}
async function pileCall(items){
  const r = await fetch('/api/trade/mine', {method: items ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store', headers: {'Content-Type': 'application/json', 'X-Req': '1'}, body: items ? JSON.stringify({items}) : undefined});
  if (!r.ok) throw new Error('http ' + r.status); const j = await r.json();
  dup.pile = {on: j.on === true, who: j.who, spares: j.spares === true, items: j.items || {}}; dup.at = Date.now(); dup.err = false; return dup.pile;
}
function pileLoad(){ if (dup.busy || Date.now() - dup.at < 20000) return; dup.at = Date.now();
  pileCall().catch(() => { dup.err = true; }).then(() => { if (view.name === 'dupes') dupDraw(); }); }
// the pile is read again just before it is changed, so a card put there from another tab or phone is kept
async function dupPut(){
  const rows = dupAll().filter(r => dup.sel.has(r.k)); if (!rows.length || dup.busy) return;
  dup.busy = true; dup.note = ''; dupBar();
  try { const items = {...(await pileCall()).items}, was = {};
    for (const r of rows) if ((items[r.k] || 0) < r.spare){ was[r.k] = items[r.k] || 0; items[r.k] = r.spare; }
    const now = (await pileCall(items)).items, put = {}; let n = 0;
    for (const k in was){ const d = (now[k] || 0) - was[k]; if (d > 0){ n += d; put[k] = {was: was[k], now: now[k]}; } }
    dup.last = n ? {put, n} : null; dup.sel.clear();
    dup.note = n ? `${dupN(n)} put on your swap pile.` : 'Those spares were already on your swap pile.';
  } catch { dup.note = 'Couldn’t reach the Trade Counter. Check your swap pile there, or try again.'; }
  dup.busy = false; if (view.name === 'dupes'){ dupDraw(); ($('#dupundo') || $('#dupput'))?.focus({preventScroll: true}); }
}
async function dupUndo(){
  const L = dup.last; if (!L || dup.busy) return; dup.busy = true; dupBar();
  try { const items = {...(await pileCall()).items};
    for (const k in L.put) if (items[k] === L.put[k].now){ if (L.put[k].was) items[k] = L.put[k].was; else delete items[k]; }   // one changed since then is left alone
    await pileCall(items); dup.last = null; dup.note = 'Taken off your swap pile again.';
  } catch { dup.note = 'Couldn’t reach the Trade Counter, so the undo may not have happened. Try again.'; }
  dup.busy = false; if (view.name === 'dupes') dupDraw();
}
const pileSay = () => dup.err ? 'Couldn’t read your swap pile. Reload to try again.' : !dup.pile ? 'Reading your swap pile…'
  : !dup.pile.on ? 'Your swap pile is closed: nobody else sees it.'
  : `Your swap pile is open: ${dup.pile.who === 'all' ? 'everyone who signs in' : 'the people you let compare binders'} can see what’s on it.${dup.pile.spares ? ' It already offers all your doubles.' : ''}`;
function renderDupes(){
  dupBack(); pileLoad();
  const all = dupAll(), sets = [...all.reduce((m, r) => m.set(r.code, (m.get(r.code) || 0) + r.spare), new Map())].sort((a, b) => SETS[a[0]].name.localeCompare(SETS[b[0]].name));
  if (dup.set && !sets.some(s => s[0] === dup.set) && ownedReady) dup.set = '';
  const opt = (v, l, cur) => `<option value="${esc(v)}"${cur === v ? ' selected' : ''}>${esc(l)}</option>`, ae = document.activeElement, typing = ae && ae.id === 'dupq' ? ae.selectionStart : null;
  $('#main').innerHTML = `<h1>My duplicates</h1>
    <p class="sub">Every real card you have two or more of in the same finish. You always keep one: only the extra copies count as spares. Tick the ones you’d trade.</p>
    <div class="tile coll-sum dup-sum" id="dupsum"></div>
    ${dexBar('Find', `<input type="search" id="dupq" placeholder="Find a card by name" value="${esc(dup.q)}" aria-label="Find a card by name">
      <select id="dupset" aria-label="Set">${opt('', `All sets (${sets.length})`, dup.set)}${sets.map(([k, n]) => opt(k, `${SETS[k].name} (${n})`, dup.set)).join('')}</select>
      <select id="dupsort" aria-label="Sort">${DUP_SORT.map(([v, l]) => opt(v, l, prefs.dupSort || 'spare')).join('')}</select>`, 'dupdeck')}
    <div id="dupres"></div><div class="dupbar tile" id="dupbar" role="group" aria-label="Swap pile"></div>`;
  dupDraw(all);
  const q = $('#dupq'); q.addEventListener('input', () => { dup.q = q.value; dup.n = DUP0.n; dupDraw(); });
  if (typing != null){ q.focus({preventScroll: true}); q.setSelectionRange(typing, typing); }
}
function dupDraw(all){
  const box = $('#dupres'); if (!box) return; all = all || dupAll(); dupKeep();
  const have2 = new Map(all.map(r => [r.k, r])); for (const k of dup.sel) if (!have2.has(k) || (dup.pile && !dupLeft(have2.get(k)))) dup.sel.delete(k);
  const rows = dupPick(all, dup, prefs.dupSort), show = rows.slice(0, dup.n), sum = L => L.reduce((t, r) => t + (r.val || 0), 0), n = L => L.reduce((t, r) => t + r.spare, 0), un = all.filter(r => r.each == null).length;
  $('#dupsum').innerHTML = `<div><span>All spares</span><b>${money(sum(all))}</b><small>${dupN(n(all))} of ${dupN(all.length, 'card')}${un ? ` · ${un} with no price yet` : ''}</small></div>
    ${rows.length !== all.length ? `<div><span>Showing</span><b>${money(sum(rows))}</b><small>${dupN(n(rows))} of ${dupN(rows.length, 'card')}</small></div>` : ''}<p class="dup-pile">${pileSay()} <a href="/trade#real">Open the Trade Counter ›</a></p>`;
  const free = rows.filter(r => dupLeft(r)), allOn = free.length > 0 && free.every(r => dup.sel.has(r.k));
  box.innerHTML = !ownedReady ? '<p class="empty">Loading your cards…</p>' : !all.length ? '<p class="empty">No duplicates yet. When you have two of the same card in the same finish, it shows here.</p>'
    : !rows.length ? '<p class="empty">No duplicate matches. Clear the name or pick another set.</p>'
    : `<p class="dup-all"><button type="button" class="want" id="dupall"${free.length ? '' : ' disabled'}>${allOn ? 'Untick all' : `Tick all ${free.length.toLocaleString()}`}</button></p>
    <ul class="dupl">${show.map(r => { const s = SETS[r.code], fin = FIN_LABEL[r.f] || r.f, on = dupPiled(r), left = r.spare - on, id = `${esc(r.code)}|${r.c.num}`;
      return `<li class="dup tile${dup.sel.has(r.k) ? ' on' : ''}"><label class="dup-ck"><input type="checkbox" data-dup="${esc(r.k)}"${dup.sel.has(r.k) ? ' checked' : ''}${left ? '' : ' disabled'} aria-label="Choose ${esc(dupN(left || r.spare))} of ${esc(r.c.name)}, ${esc(fin)}, ${esc(s.name)}"></label>
        <button type="button" class="thumbbtn" data-view="${id}" tabindex="-1" aria-label="Open ${esc(r.c.name)}"><img ${thumbAttrs(r.code, r.c, true)} src="/art/${encodeURIComponent(r.code)}/${r.c.num}?s=small&v=3" alt="" loading="lazy" decoding="async" data-err="hide"></button>
        <span class="dup-t"><button type="button" class="cname-btn" data-view="${id}" title="Open ${V3D}">${esc(r.c.name)}</button><span class="dup-s"><i>${esc(s.name)}</i> · ${numLabel(s, r.c)}</span><span class="dup-s">${esc(fin)} · you have ${r.n}</span></span>
        <span class="dup-v"><b>${money(r.val)}</b><span>${dupN(r.spare)}</span><span class="dup-on">${on ? (left ? `${on} on pile` : 'On your pile') : r.spare > 1 && r.each != null ? money(r.each) + ' each' : ''}</span></span></li>`; }).join('')}</ul>
    ${rows.length > show.length ? `<p class="coll-more"><button type="button" class="btn" id="dupmore">Show ${Math.min(200, rows.length - show.length)} more of ${rows.length.toLocaleString()}</button></p>` : ''}`;
  dupBar(all);
}
function dupBar(all){
  const el = $('#dupbar'); if (!el) return; const rows = (all || dupAll()).filter(r => dup.sel.has(r.k)), n = rows.reduce((t, r) => t + dupLeft(r), 0), v = rows.reduce((t, r) => t + (r.each || 0) * dupLeft(r), 0);
  el.hidden = !n && !dup.busy && !dup.note && !dup.last;   // nothing ticked: it would only cover the cards
  el.innerHTML = `<span class="dup-say" role="status">${dup.busy ? 'Saving…' : n ? `${dupN(n)} ticked · ${money(v)}` : esc(dup.note || '')}</span>
    ${dup.last && !n && !dup.busy ? '<button type="button" class="btn ghost" id="dupundo">Undo</button>' : `<button type="button" class="btn" id="dupput"${n && !dup.busy && !dup.err ? '' : ' disabled'}>Put on my swap pile</button>`}`;
}
document.addEventListener('change', e => { const t = e.target; if (view.name !== 'dupes') return;
  if (t.dataset.dup){ t.checked ? dup.sel.add(t.dataset.dup) : dup.sel.delete(t.dataset.dup); t.closest('.dup').classList.toggle('on', t.checked); dup.note = ''; dup.last = null;
    const b = $('#dupall'), free = dupPick(dupAll(), dup).filter(r => dupLeft(r)); if (b) b.textContent = free.every(r => dup.sel.has(r.k)) ? 'Untick all' : `Tick all ${free.length.toLocaleString()}`; dupBar(); }
  else if (t.id === 'dupset'){ dup.set = t.value; dup.n = DUP0.n; dupDraw(); }
  else if (t.id === 'dupsort'){ prefs.dupSort = t.value; savePrefs(); dupDraw(); } });
document.addEventListener('click', e => { if (view.name !== 'dupes') return; const t = e.target;
  if (t.closest('#dupmore')){ dup.n += 200; dupDraw(); }
  else if (t.closest('#dupput')) dupPut();
  else if (t.closest('#dupundo')) dupUndo();
  else if (t.closest('#dupall')){ const free = dupPick(dupAll(), dup).filter(r => dupLeft(r)), off = free.every(r => dup.sel.has(r.k)); for (const r of free) off ? dup.sel.delete(r.k) : dup.sel.add(r.k); dup.note = ''; dup.last = null; dupDraw(); $('#dupall').focus({preventScroll: true}); } });

/* ---------- #closest ---------- */
const CLOSE_BY = [['main', 'Main set'], ['full', 'With secret rares']];
// started, not finished, whole list known; nearest by share, then by how few cards are left
function closeRows(by){
  return ORDER.filter(k => realShown(k) && !SETS[k].partial).map(k => { const st = stats(k), got = st[by], of = st['n' + by]; return {k, got, of, left: of - got}; })
    .filter(r => r.got && r.left > 0).sort((a, b) => b.got / b.of - a.got / a.of || a.left - b.left || SETS[a.k].name.localeCompare(SETS[b.k].name)).slice(0, 10);
}
function renderClosest(){
  const by = prefs.closeBy === 'full' ? 'full' : 'main', rows = closeRows(by);
  $('#main').innerHTML = `<h1>Closest to complete</h1><p class="sub">The sets you’ve started that are nearest to done, in any finish. Tap one to open it.</p>
    <div class="seg closeseg" role="group" aria-label="Count">${CLOSE_BY.map(([v, l]) => `<button type="button" data-closeby="${v}" aria-pressed="${v === by}">${l}</button>`).join('')}</div>
    ${!ownedReady ? '<p class="empty">Loading your cards…</p>' : !rows.length ? '<p class="empty">Nothing here yet. Add a few cards to a set and it shows up.</p>'
    : `<ul class="closel">${rows.map(r => { const miss = wantMissing(r.k, by), cost = miss.reduce((t, x) => t + (x.c.reg || 0), 0);
      return `<li class="tile"><button type="button" class="close-go" data-set="${esc(r.k)}">${catSym(r.k)}<span class="close-n">${esc(SETS[r.k].name)}</span><b>${Math.min(99, pct(r.got, r.of))}%</b><span class="mini" aria-hidden="true"><i style="width:${(r.got / r.of * 100).toFixed(1)}%"></i></span><span class="close-s">${r.got} of ${r.of} · ${dupN(r.left, 'card')} to go · about ${money(cost)}</span></button>${wantMissHtml(r.k, by)}</li>`; }).join('')}</ul>`}`;
  catLoad().then(() => { if (view.name === 'closest' && !renderClosest.sym){ renderClosest.sym = 1; renderClosest(); } }).catch(() => {});
}
document.addEventListener('click', e => { const b = e.target.closest('[data-closeby]'); if (!b) return; prefs.closeBy = b.dataset.closeby; savePrefs(); renderClosest(); document.querySelector(`[data-closeby="${prefs.closeBy}"]`)?.focus({preventScroll: true}); });
