/* ---------- v57. Virtual cards are not in it.
   Type comes from public/cardtypes.json (TCGplayer's Card Type via TCGCSV, tools/build-types.mjs), rarity from setinfo.json (cardtypes
   fills the sets it has none for), age from the set's release date. Filters are kept in prefs.coll, so Back lands on the same list. */
let collData = null, collWait = null, collN = 300;
const COLL0 = {q: '', min: '', max: '', from: '', to: '', set: '', type: '', rar: '', lang: '', qty: '', sort: 'each'};
const collF = () => { const f = prefs.coll && typeof prefs.coll === 'object' ? prefs.coll : (prefs.coll = {}); for (const k in COLL0) if (!(k in f)) f[k] = COLL0[k]; return f; };
function collLoad(){
  if (collData) return Promise.resolve(collData);
  if (collWait) return collWait;
  setInfoFile = setInfoFile || fetch('/setinfo.json?v=' + DATA_V.setinfo, {credentials:'same-origin'}).then(r => r.ok ? r.json() : {sets:{}}).catch(() => ({sets:{}}));
  const types = fetch('/cardtypes.json?v=' + DATA_V.types, {credentials:'same-origin'}).then(r => r.ok ? r.json() : {sets:{}}).catch(() => ({sets:{}}));
  return collWait = Promise.all([setInfoFile, types]).then(([info, ty]) => (collData = {info: info.sets || {}, ty: ty.sets || {}, tl: ty._t || {}}));
}
/* v172 (app review 3 and 5): on phones each card is one tidy row (picture, name and set, price, copies), and everything but the name
   box and the sort folds behind a Filters button, so the first cards show without scrolling. What is folded away is never hidden: the
   button counts the filters that are on and each one is a chip that takes it off. Computers see none of this. Whether the filters are
   open and how many rows are drawn is kept in this page's place in the browser's history, so Back finds the same height again. */
let collOpen = false, collEntry = null;
const COLL_FILT = ['min', 'max', 'from', 'to', 'set', 'type', 'rar', 'lang', 'qty'];
const collOn = f => COLL_FILT.filter(k => f[k] !== '' && f[k] != null && !(k === 'set' && !SETS[f[k]]));
function collChip(f, k){ const v = f[k], sym = inCad() ? 'CA$' : 'US$';
  return {min: `From ${sym}${v}`, max: `Up to ${sym}${v}`, from: `From ${v}`, to: `Up to ${v}`, set: SETS[v] ? SETS[v].name : v, type: v === '_poke' ? 'Pokémon' : v === '_none' ? 'Type not known' : v,
    rar: v === '_none' ? 'Rarity not known' : v, lang: v, qty: (COLL_QTY.find(q => q[0] === String(v)) || [0, v])[1]}[k]; }
function collKeep(){
  if (location.hash !== '#collection') return; const v = (collOpen ? 'o' : 'c') + (collN > 1e8 ? 'all' : collN), st = history.state || {};
  if (st.coll !== v) try { history.replaceState({...st, coll: v}, ''); } catch { /* Safari allows only so many a minute */ }
  collEntry = v;
}
function collBack(){ const v = (history.state || {}).coll; if (v === collEntry && v) return; const m = /^([oc])(all|\d+)$/.exec(v || '');
  collOpen = !!m && m[1] === 'o'; collN = !m ? 300 : m[2] === 'all' ? 1e9 : +m[2]; collEntry = v || null; }
function collFold(open, back){
  collOpen = open; collKeep(); const deck = $('.collbar'), b = $('#collfbtn'); if (!deck) return;
  deck.classList.toggle('open', open); b.setAttribute('aria-expanded', open);
  if (back){ b.focus({preventScroll: true}); if (deck.getBoundingClientRect().top < 60) deck.scrollIntoView({block: 'start'}); }
}
const collLang = code => /^Japanese /.test(SETS[code].name) ? 'Japanese' : 'English';
function collRows(){
  const D = collData || {info: {}, ty: {}, tl: {}}, out = [];
  for (const code in owned){ const s = SETS[code], c0 = owned[code] && owned[code].c; if (!s || !c0) continue;
    const inf = D.info[code] || {}, tys = D.ty[code] || {}, up = JOIN[code] || s.subOf, rel = inf.released || s.released || (up && D.info[up] && D.info[up].released) || '';   // 30CC, Trainer Galleries: the main set's date
    for (const num in c0){ const h = c0[num] || {}; let c = null;
      for (const f in h){ const n = +h[f] || 0; if (n <= 0) continue;
        c = c || cardOf(code, +num); if (!c) break;
        const t = tys.t && tys.t[c.num], type = t ? t.split('').map(x => D.tl[x] || x).join('/') : '';
        const each = priceOf(c, f);
        out.push({code, c, f, n, each, total: each != null ? each * n : null, rel, type,
          rar: (inf.rar && inf.rar[c.num]) || (tys.r && tys.r[c.num]) || '', lang: collLang(code)}); } } }
  return out;
}
const collTypeOk = (r, t) => !t ? true : t === '_poke' ? !!r.type && r.type !== 'Trainer' && r.type !== 'Energy' : t === '_none' ? !r.type : r.type.split('/').includes(t);
function collFilter(all, f){
  const toUsd = v => { if (v === '' || v == null || isNaN(+v)) return null; return inCad() ? +v / FXR : +v; };
  const lo = toUsd(f.min), hi = toUsd(f.max), q = norm(f.q || ''), qn = +f.qty || 0;
  const rows = all.filter(r => (!q || norm(r.c.name).includes(q))
    && (lo == null || (r.each || 0) >= lo) && (hi == null || (r.each ?? 0) <= hi)
    && (!f.from || (r.rel && r.rel.slice(0, 4) >= f.from)) && (!f.to || (r.rel && r.rel.slice(0, 4) <= f.to))
    && (!f.set || r.code === f.set) && collTypeOk(r, f.type) && (!f.rar || (f.rar === '_none' ? !r.rar : r.rar === f.rar))
    && (!f.lang || r.lang === f.lang) && (!qn || (qn === 1 ? r.n === 1 : r.n >= qn)));
  const by = {
    each: (a, b) => (b.each ?? -1) - (a.each ?? -1) || (b.total ?? 0) - (a.total ?? 0),
    cheap: (a, b) => (a.each ?? Infinity) - (b.each ?? Infinity),
    total: (a, b) => (b.total ?? -1) - (a.total ?? -1) || (b.each ?? -1) - (a.each ?? -1),
    qty: (a, b) => b.n - a.n || (b.each ?? -1) - (a.each ?? -1),
    new: (a, b) => (b.rel || '').localeCompare(a.rel || '') || (b.each ?? -1) - (a.each ?? -1),
    old: (a, b) => (a.rel || '9999').localeCompare(b.rel || '9999') || (b.each ?? -1) - (a.each ?? -1),
    name: (a, b) => a.c.name.localeCompare(b.c.name) || (b.each ?? -1) - (a.each ?? -1),
    up: (a, b) => (b.chg ?? -Infinity) - (a.chg ?? -Infinity) || (b.each ?? -1) - (a.each ?? -1),   // v179; no history goes last
    down: (a, b) => (a.chg ?? Infinity) - (b.chg ?? Infinity) || (b.each ?? -1) - (a.each ?? -1),
    set: (a, b) => SETS[a.code].name.localeCompare(SETS[b.code].name) || a.c.num - b.c.num,
  }[f.sort] || ((a, b) => (b.each ?? -1) - (a.each ?? -1));
  if (f.sort === 'up' || f.sort === 'down') for (const r of rows) r.chg = pxtUsd(r);
  return rows.sort(by);
}
const COLL_SORT = [['each', 'Value each, highest first'], ['total', 'Value of all copies, highest first'], ['cheap', 'Value each, lowest first'], ['up', 'Biggest rise in 30 days'], ['down', 'Biggest drop in 30 days'], ['qty', 'Most copies first'], ['new', 'Newest sets first'], ['old', 'Oldest sets first'], ['name', 'Name A to Z'], ['set', 'Set, then card number']];
const COLL_QTY = [['', 'Any number'], ['1', 'Just 1 copy'], ['2', '2 or more (doubles)'], ['3', '3 or more'], ['4', '4 or more'], ['10', '10 or more']];
function renderColl(){
  if (!collData){ $('#main').innerHTML = '<h1>My whole collection</h1><p class="empty">Loading your cards…</p>'; collLoad().then(() => { if (view.name === 'coll') renderColl(); }); return; }
  collBack();
  const f = collF(), all = collRows();
  const cnt = (key, val) => all.reduce((m, r) => { const k = key(r); if (k !== '' && k != null) m.set(k, (m.get(k) || 0) + r.n); return m; }, new Map());
  const opt = (v, label, cur) => `<option value="${esc(v)}"${String(cur) === String(v) ? ' selected' : ''}>${esc(label)}</option>`;
  const years = [...new Set(all.map(r => r.rel.slice(0, 4)).filter(Boolean))].sort();
  const sets = [...cnt(r => r.code)].sort((a, b) => SETS[a[0]].name.localeCompare(SETS[b[0]].name));
  const types = cnt(r => r.type), typeList = [...new Set([...types.keys()].flatMap(t => t.split('/')))];
  const ORDER_T = ['Grass','Fire','Water','Lightning','Psychic','Fighting','Darkness','Metal','Dragon','Fairy','Colorless','Trainer','Energy'];
  typeList.sort((a, b) => ORDER_T.indexOf(a) - ORDER_T.indexOf(b));
  const tn = t => all.reduce((n, r) => n + (r.type.split('/').includes(t) ? r.n : 0), 0);
  const rars = [...cnt(r => r.rar)].sort((a, b) => a[0].localeCompare(b[0])), noRar = all.some(r => !r.rar), noType = all.some(r => !r.type);
  const langs = [...cnt(r => r.lang)];
  const sym = inCad() ? 'CA$' : 'US$';
  $('#main').innerHTML = `<h1>My whole collection</h1>
    <p class="sub">Every real card you own, across all your sets. One row per card and finish. Virtual cards from Ripparoo aren’t in it. Tap a name to open the card, or a set to go to it.</p>
    <div class="coll-top" id="colltop"></div>
    ${dexBar('Filter', `
      <input type="search" id="collq" placeholder="Find a card by name" value="${esc(f.q)}" aria-label="Find a card by name"><button type="button" class="btn collf" id="collfbtn" aria-expanded="${collOpen}" aria-controls="collfilters">Filters</button>
      <select data-coll="sort" aria-label="Sort">${COLL_SORT.map(([v, l]) => opt(v, l, f.sort)).join('')}</select>
      <div class="collchips" id="collchips" role="group" aria-label="Filters that are on"></div>
      <div class="collfilters" id="collfilters"><span class="dxc-lbl coll-val">Value each (${sym})<input type="number" min="0" step="0.01" inputmode="decimal" data-collin="min" value="${esc(f.min)}" placeholder="from" aria-label="Lowest value each, ${sym}"><input type="number" min="0" step="0.01" inputmode="decimal" data-collin="max" value="${esc(f.max)}" placeholder="to" aria-label="Highest value each, ${sym}"></span>
      <span class="dxc-lbl">Released<select data-coll="from" aria-label="Set released from year">${opt('', 'any year', f.from)}${years.map(y => opt(y, 'from ' + y, f.from)).join('')}</select><select data-coll="to" aria-label="Set released up to year">${opt('', 'to now', f.to)}${years.map(y => opt(y, 'to ' + y, f.to)).join('')}</select></span>
      <select data-coll="set" aria-label="Set">${opt('', `All sets (${sets.length})`, f.set)}${sets.map(([k, n]) => opt(k, `${SETS[k].name} (${n})`, f.set)).join('')}</select>
      <select data-coll="type" aria-label="Type">${opt('', 'All types', f.type)}${opt('_poke', 'Pokémon (any type)', f.type)}${typeList.map(t => opt(t, `${t} (${tn(t)})`, f.type)).join('')}${noType ? opt('_none', 'Type not known', f.type) : ''}</select>
      <select data-coll="rar" aria-label="Rarity">${opt('', 'All rarities', f.rar)}${rars.map(([k, n]) => opt(k, `${k} (${n})`, f.rar)).join('')}${noRar ? opt('_none', 'Rarity not known', f.rar) : ''}</select>
      <select data-coll="lang" aria-label="Language">${opt('', 'All languages', f.lang)}${langs.map(([k, n]) => opt(k, `${k} (${n})`, f.lang)).join('')}</select>
      <select data-coll="qty" aria-label="How many copies">${COLL_QTY.map(([v, l]) => opt(v, l, f.qty)).join('')}</select>
      <button type="button" class="btn" id="collclear">Clear filters</button><button type="button" class="btn collf" id="colldone">Show cards</button></div>`, 'gfilters collbar' + (collOpen ? ' open' : ''))}
    <div id="collres"></div>`;
  collDraw(all);
  const qi = $('#collq'); let qt = 0; qi.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => { collF().q = qi.value; savePrefs(); collN = 300; collDraw(); }, 200); });
  for (const el of document.querySelectorAll('[data-collin]')){ let t = 0; el.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { collF()[el.dataset.collin] = el.value; savePrefs(); collN = 300; collDraw(); }, 300); }); }
}
function collDraw(all){
  const box = $('#collres'), top = $('#colltop'); if (!box) return;
  if (!trd.got['1M'] && ['up', 'down'].includes(collF().sort)) pxLoad().then(PX => { if (PX && view.name === 'coll') collDraw(); });
  all = all || collRows(); const f = collF(), rows = collFilter(all, f);
  const sum = L => L.reduce((t, r) => t + (r.total || 0), 0), n = L => L.reduce((t, r) => t + r.n, 0);
  const filtered = rows.length !== all.length, noPrice = rows.filter(r => r.each == null).length;
  top.innerHTML = `<div class="tile coll-sum"><div><span>Whole collection</span><b>${money(sum(all))}</b><small>${n(all).toLocaleString()} cards · ${all.length.toLocaleString()} different card-and-finish rows</small></div>
    ${filtered ? `<div><span>Matching your filters</span><b>${money(sum(rows))}</b><small>${n(rows).toLocaleString()} cards · ${rows.length.toLocaleString()} rows</small></div>` : ''}</div>`;
  collKeep();
  const on = collOn(f), fb = $('#collfbtn'); fb.textContent = on.length ? `Filters · ${on.length}` : 'Filters'; fb.classList.toggle('on', on.length > 0);
  $('#colldone').textContent = rows.length ? `Show ${n(rows).toLocaleString()} card${n(rows) === 1 ? '' : 's'}` : 'No cards match';
  $('#collchips').innerHTML = on.map(k => `<button type="button" data-colloff="${k}" aria-label="Take off the filter ${esc(collChip(f, k))}">${esc(collChip(f, k))} <span aria-hidden="true">✕</span></button>`).join('') + (on.length > 1 ? '<button type="button" data-colloff="all">Clear all</button>' : '');
  const show = rows.slice(0, collN);
  box.innerHTML = !all.length ? '<p class="empty">You haven’t added any cards yet. Open a set and tap + on the cards you have.</p>'
    : !rows.length ? '<p class="empty">No card matches these filters. Try Clear filters.</p>'
    : `<p class="hint">${rows.length > show.length ? `Showing ${show.length} of ${rows.length.toLocaleString()} rows.` : `${rows.length.toLocaleString()} row${rows.length === 1 ? '' : 's'}.`}${noPrice ? `<span class="coll-pc"> ${noPrice} ha${noPrice === 1 ? 's' : 've'} no price yet and count as $0.</span>` : ''}<span class="coll-pc"> Prices are ungraded market prices in ${curName()}.</span><span class="coll-ph"> Prices in ${curName()}, ${f.sort === 'total' ? 'all copies together' : 'for one copy'}.</span></p>
    <div class="tablebox findres collres${f.sort === 'total' ? ' bytotal' : ''}"><table><thead><tr><th>Card</th><th>No.</th><th>Set</th><th>Released</th><th>Type</th><th>Rarity</th><th>Finish</th><th class="r">Copies</th><th class="r">Each</th><th class="r">All copies</th><th class="r">30 days</th></tr></thead><tbody>${show.map(r => { const s = SETS[r.code], c = r.c, k = `${r.code}|${c.num}|${r.f}`;
      return `<tr class="owned"><td><button class="thumbbtn" data-view="${esc(k)}" tabindex="-1" aria-label="Open ${esc(c.name)}${LITE ? '' : ' in the 3D viewer'}"><img ${thumbAttrs(r.code, c, true)} src="/art/${encodeURIComponent(r.code)}/${c.num}?s=small&v=3" alt="" loading="lazy" decoding="async" data-err="hide"></button><button class="cname-btn" data-view="${esc(k)}" title="Open ${V3D}">${esc(c.name)}</button><span class="coll-ph coll-sub"><i>${esc(s.name)}</i> · ${numLabel(s, c)}</span></td>
        <td class="num">${numLabel(s, c)}</td><td><button class="linkbtn" data-set="${esc(r.code)}">${esc(s.name)}</button>${r.lang === 'Japanese' ? ' <small class="hint">JP</small>' : ''}</td><td class="num">${r.rel ? esc(fmtDay(r.rel) + ' ' + r.rel.slice(0, 4)) : '<span class="hint">—</span>'}</td>
        <td>${r.type ? esc(r.type) : '<span class="hint">—</span>'}</td><td>${r.rar ? esc(r.rar) : '<span class="hint">—</span>'}</td><td>${esc(FIN_LABEL[r.f] || r.f)}</td>
        <td class="r num"><span class="coll-ph">${pxtChip(k)}</span>${r.f === 'R' ? '' : `<span class="coll-ph coll-fin">${esc(FIN_LABEL[r.f] || r.f)}</span>`}<span class="coll-n">×${r.n}</span></td><td class="r num">${money(r.each)}</td><td class="r num"><b>${money(r.total)}</b></td><td class="r num">${pxtChip(k, true)}</td></tr>`; }).join('')}</tbody></table></div>
    ${rows.length > show.length ? `<p class="coll-more"><button type="button" class="btn" id="collmore">Show ${Math.min(300, rows.length - show.length)} more</button> <button type="button" class="btn" id="collall">Show all ${rows.length.toLocaleString()}</button></p>` : ''}`;
}
document.addEventListener('change', e => { const t = e.target; if (!t.matches || !t.matches('[data-coll]')) return; collF()[t.dataset.coll] = t.value; savePrefs(); collN = 300; collDraw(); });
document.addEventListener('click', e => {
  if (e.target.closest('#collmore')){ collN += 300; collDraw(); return; }
  if (e.target.closest('#collall')){ collN = 1e9; collDraw(); return; }
  if (e.target.closest('#collfbtn')){ collFold(!collOpen); return; }
  if (e.target.closest('#colldone')){ collFold(false, true); return; }
  const off = e.target.closest('[data-colloff]'); if (off){ const k = off.dataset.colloff; for (const x of k === 'all' ? COLL_FILT : [k]) collF()[x] = ''; savePrefs(); collN = 300; collKeep(); renderColl(); $('#collfbtn').focus({preventScroll: true}); return; }
  if (e.target.closest('#collclear')){ prefs.coll = {...COLL0, sort: collF().sort}; savePrefs(); collN = 300; collKeep(); renderColl(); }
});
