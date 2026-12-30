/* built by tools/pages/build.mjs from pages/compare.js + pages/collection.js + pages/dupes.js + pages/find.js + pages/stores.js + pages/targets.js + pages/help.js + pages/trends.js + pages/binder.js: edit those, not this file. Runs after /p/core.js. */
/* ===== pages/compare.js ===== */
/* ---------- v42: Compare binders inside the binder --------------------------------------------------------
   "the binder comparison needs a header and dashboard of stats. my left column can be duplicated with the other persons binder so we can
   easily compare and when we go into a set we should see which of us have and how many duplicates. Isn't that page for the comparison
   look out of place with the rest of the webapp?" It was a page of its own (/compare, now sent here). Here it has the site's header,
   scenery and set list. #compare picks a person; #cmp/<id> is the dashboard; #cmp/<id>/<set> is one set, card by card.
   Privacy as before (/api/compare): only people who let you compare, only which real cards and how many. Nothing about their prices,
   so no value of their binder is shown either. */
// cards one side has and the other has none of (any finish), and spares, set by set
function cmpGives(from, to, code){ let n = 0, sp = 0;
  for (const k of [code, JOINED[code]]){ const S = SETS[k]; if (!S) continue; const a = (from && from[k]) || {}, b = (to && to[k]) || {};
    for (const c of S.cards){ const x = cmpN(a[c.num]); if (x && !cmpN(b[c.num])){ n++; if (x > 1) sp++; } } }
  return {n, sp};
}
async function cmpCall(method, path, body){
  const r = await fetch(path, {method, credentials: 'same-origin', cache: 'no-store', headers: {'Content-Type': 'application/json', 'X-Req': '1'}, body: body ? JSON.stringify(body) : undefined});
  let j = {}; try { j = await r.json(); } catch {}
  if (!r.ok) throw Object.assign(new Error(j.detail || j.error || 'http ' + r.status), {code: j.error});
  return j;
}
async function cmpLoad(){
  if (!cmp.share){ try { cmp.share = await cmpCall('GET', '/api/share'); } catch { cmp.share = {allow: [], allowsMe: []}; } if (view.name === 'compare') renderCompare(); }
  if (cmp.want && cmp.want !== cmp.who && !cmp.busy && cmp.failed !== cmp.want){ cmp.busy = true; cmp.err = '';
    try { cmp.data = await cmpCall('GET', '/api/compare/' + encodeURIComponent(cmp.want)); cmp.who = cmp.want; }
    catch (x){ cmp.data = null; cmp.who = ''; cmp.failed = cmp.want; cmp.err = x.code === 'not_shared' && x.message ? x.message : x.code === 'not_found' || x.code === 'forbidden' ? 'You can’t compare with that name. They need to let you first.' : 'Couldn’t compare just now. Try again.'; }
    cmp.busy = false; if (view.name === 'compare'){ renderSetList(); renderCompare(); } }
}
const cmpInit = n => esc(String(n || '?').trim().slice(0, 1).toUpperCase());
function cmpPeople(){
  const S = cmp.share || {allowsMe: []};
  return `<div class="tile cmp-people">${S.allowsMe.length ? S.allowsMe.map(p => `<a class="cmp-chip" href="#cmp/${encodeURIComponent(p.id)}" aria-current="${cmp.want === p.id}"><span class="cmp-av">${cmpInit(p.name)}</span>${esc(p.name)}</a>`).join('')
    : '<p class="hint">Nobody has let you compare yet. Ask them to open Compare binders and type your sign-in name under “Who can compare with me”.</p>'}
    ${ME.role === 'admin' ? `<form class="cmp-other" id="cmpother"><input id="cmponame" placeholder="Or type a sign-in name (admin)" aria-label="Sign-in name to compare with" autocomplete="off"><button class="btn ghost">Compare</button></form>` : ''}</div>`;
}
function cmpSharePanel(){
  const S = cmp.share || {allow: []};
  return `<details class="tile cmp-share"${S.allow.length ? '' : ' open'}><summary><h2>Who can compare with me</h2><span class="hint">${S.allow.length ? S.allow.length + ' ' + (S.allow.length === 1 ? 'person' : 'people') : 'nobody yet'}</span></summary>
    <p class="sub">They see which cards are in your real binder and how many copies. Nothing else: no prices, Want list, sealed boxes, photos or virtual cards.</p>
    ${S.allow.length ? `<ul class="cmp-allow">${S.allow.map(p => `<li><span class="cmp-av">${cmpInit(p.name)}</span><b>${esc(p.name)}</b><button class="btn ghost" data-cmpstop="${esc(p.id)}">Stop</button></li>`).join('')}</ul>` : ''}
    <form class="cmp-add" id="cmpadd"><input id="cmpaname" placeholder="Their sign-in name" aria-label="Their sign-in name" autocomplete="off"><button class="btn">Let them compare with me</button></form><p class="msg" id="cmpmsg" role="status"></p></details>`;
}
function cmpHead(C){
  const nm = C ? esc(C.them.name) : ''   // v54: escaped once, here; every use below is HTML;
  return `<header class="tile cmp-hero"><div class="cmp-vs"><span class="cmp-av big me">${cmpInit(ME.name || 'Me')}</span><span class="cmp-x">⇄</span><span class="cmp-av big th">${C ? cmpInit(nm) : '?'}</span></div>
    <div><h1>${C ? `You &amp; ${nm}` : 'Compare binders'}</h1><p class="sub">${C ? `Your real binder next to ${nm}’s: who has what, who needs what, and the spares you could swap.` : 'Pick someone who has let you compare.'} <a href="/trade">Trade Counter ›</a></p></div></header>`;
}
function renderCompare(){
  cmpLoad();
  const C = cmpLive();
  if (C && cmp.set) return renderCmpSet(C, cmp.set);
  let body = '';
  if (cmp.want && !C) body = cmp.err ? `<div class="note">${esc(cmp.err)}</div>` : '<p class="empty">Comparing…</p>';
  else if (C){
    const me = C.me.sets, th = C.them.sets, nm = esc(C.them.name), codes = ORDER.filter(k => !joinedAway(k) && SETS[k] && !SETS[k].partial);
    const rows = codes.map(k => ({k, a: cmpSetStats(me, k), b: cmpSetStats(th, k), get: cmpGives(th, me, k), give: cmpGives(me, th, k)})).filter(r => r.a.full || r.b.full);
    const sum = (f) => rows.reduce((t, r) => t + f(r), 0);
    const tiles = [['Cards', sum(r => r.a.copies), sum(r => r.b.copies)], ['Different cards', sum(r => r.a.full), sum(r => r.b.full)], ['Sets started', rows.filter(r => r.a.full).length, rows.filter(r => r.b.full).length], ['Spare copies', sum(r => r.a.spares), sum(r => r.b.spares)]];
    const get = sum(r => r.get.n), give = sum(r => r.give.n), both = rows.filter(r => r.a.full && r.b.full).length;
    rows.sort((x, y) => (y.get.n + y.give.n) - (x.get.n + x.give.n) || SETS[x.k].name.localeCompare(SETS[y.k].name));
    const pb = st => { const p = !st.nfull ? 0 : st.full >= st.nfull ? 100 : Math.min(99, pct(st.full, st.nfull)); return `<span class="cmp-bar"><i style="width:${p}%"></i></span><b>${p}%</b>`; };
    body = `<section class="cmp-dash">${tiles.map(([l, a, b]) => `<div class="tile cmp-kpi"><span class="l">${l}</span><span class="v"><b class="me">${a.toLocaleString()}</b><small>you</small></span><span class="v"><b class="th">${b.toLocaleString()}</b><small>${nm}</small></span></div>`).join('')}
        <div class="tile cmp-kpi hl"><span class="l">${nm} has, you need</span><b class="big">${get.toLocaleString()}</b><small>cards you have no copy of</small></div>
        <div class="tile cmp-kpi hl"><span class="l">You have, ${nm} needs</span><b class="big">${give.toLocaleString()}</b><small>cards ${nm} has no copy of</small></div>
        <div class="tile cmp-kpi"><span class="l">Sets you both collect</span><b class="big">${both}</b></div></section>
      <section class="tile cmp-sets"><h2>Set by set</h2><p class="hint">Sets with the most to swap come first. Open one to see every card, who has it and the spares.</p>
        <div class="tablebox"><table class="cmp-t"><thead><tr><th>Set</th><th>You</th><th>${nm}</th><th class="r" title="${nm} has, you need">You could get</th><th class="r" title="You have, ${nm} needs">You could give</th></tr></thead><tbody>
        ${rows.map(r => `<tr><td><a href="#cmp/${encodeURIComponent(cmp.who)}/${encodeURIComponent(r.k)}">${esc(SETS[r.k].name)}</a></td><td class="cmp-p me">${pb(r.a)}</td><td class="cmp-p th">${pb(r.b)}</td><td class="r num">${r.get.n || '–'}${r.get.sp ? ` <small>${r.get.sp} spare</small>` : ''}</td><td class="r num">${r.give.n || '–'}${r.give.sp ? ` <small>${r.give.sp} spare</small>` : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Neither of you has real cards yet.</td></tr>'}
        </tbody></table></div><p class="hint">“Need” means no copy in any finish. “Spare” means 2 or more copies.</p></section>`;
  }
  $('#main').innerHTML = `<div class="cmpview">${cmpHead(C)}${cmpPeople()}${body}${cmpSharePanel()}</div>`;
}
function renderCmpSet(C, code){
  const S = SETS[code], nm = esc(C.them.name), me = C.me.sets, th = C.them.sets;
  const list = [code, JOINED[code]].filter(k => SETS[k]).flatMap(k => SETS[k].cards.map(c => ({k, c, a: (me[k] || {})[c.num] || {}, b: (th[k] || {})[c.num] || {}})));
  const F = {all: () => true, get: x => cmpN(x.b) && !cmpN(x.a), give: x => cmpN(x.a) && !cmpN(x.b), both: x => cmpN(x.a) && cmpN(x.b), spare: x => cmpN(x.a) > 1 || cmpN(x.b) > 1, none: x => !cmpN(x.a) && !cmpN(x.b)};
  const cnt2 = f => list.filter(F[f]).length, f = F[cmp.f] ? cmp.f : 'all', shown = list.filter(F[f]);
  const a = cmpSetStats(me, code), b = cmpSetStats(th, code);
  const fins = h => Object.entries(h).filter(([, n]) => +n > 0).map(([fi, n]) => `${esc(FIN_LABEL[fi] || fi)} ×${n}`).join(', ');
  const side = (cls, who, h) => { const n = cmpN(h); return `<span class="cmp-has ${cls}${n ? '' : ' no'}${n > 1 ? ' spr' : ''}" title="${who}: ${n ? fins(h) : 'none'}">${n ? `<b>${who === 'You' ? 'You' : nm}</b> ×${n}${n > 1 ? `<i>+${n - 1} spare</i>` : ''}` : `<b>${who === 'You' ? 'You' : nm}</b> –`}</span>`; };
  $('#main').innerHTML = `<div class="cmpview">
    <a class="backsets" href="#cmp/${encodeURIComponent(cmp.who)}">← You &amp; ${nm}</a>
    <header class="tile cmp-hero sm"><div class="cmp-vs"><span class="cmp-av me">${cmpInit(ME.name || 'Me')}</span><span class="cmp-x">⇄</span><span class="cmp-av th">${cmpInit(C.them.name)}</span></div>
      <div><h1>${esc(S.name)}</h1><p class="sub">You have ${a.full} of ${a.nfull} · ${nm} has ${b.full} of ${b.nfull}${JOINED[code] && SETS[JOINED[code]] ? ' (with the gold-border Classic Collection)' : ''}</p></div></header>
    ${dexBar('Show', `<div class="seg cmp-f" role="group" aria-label="Show">${[['all','All'],['get',`${nm} has, you need`],['give',`You have, ${nm} needs`],['both','You both have'],['spare','Spares'],['none','Neither of you']].map(([k, t]) => `<button data-cmpf="${k}" aria-pressed="${f === k}">${t} <small>${cnt2(k)}</small></button>`).join('')}</div>`)}
    ${shown.length ? `<div class="cgrid cmp-grid">${shown.map(x => { const ha = cmpN(x.a), hb = cmpN(x.b), tag = hb && !ha ? 'get' : ha && !hb ? 'give' : '';
      return `<div class="ctile cmp-tile ${ha || hb ? 'own' : 'miss'}${tag ? ' ' + tag : ''}"><button type="button" class="cmp-art" data-view="${esc(x.k)}|${x.c.num}" aria-label="Open ${esc(x.c.name)}${LITE ? '' : ' in the 3D viewer'}"><span class="ct-art">${cardTileArt(x.k, x.c)}</span></button>
        <span class="ct-row"><b class="ct-name">${esc(x.c.name)}</b><span class="num">${numLabel(SETS[x.k], x.c)}</span></span>
        <span class="cmp-two">${side('me', 'You', x.a)}${side('th', esc(C.them.name), x.b)}</span></div>`; }).join('')}</div>` : '<p class="empty">No cards here.</p>'}</div>`;
}
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-cmpset],[data-cmpf],[data-cmpstop]'); if (!t) return;
  if (t.dataset.cmpset){ location.hash = 'cmp/' + encodeURIComponent(cmp.who) + '/' + encodeURIComponent(t.dataset.cmpset); return; }
  if (t.dataset.cmpf){ cmp.f = t.dataset.cmpf; renderCompare(); const nb = document.querySelector(`[data-cmpf="${t.dataset.cmpf}"]`); if (nb) nb.focus({preventScroll: true}); return; }
  if (t.dataset.cmpstop){ try { await cmpCall('POST', '/api/share', {name: t.dataset.cmpstop, on: false}); cmp.share = null; await cmpLoad(); renderCompare(); toast('Stopped. They can’t compare with you now.'); } catch { toast('Couldn’t change that just now.'); } }
});
document.addEventListener('submit', async e => {
  if (e.target.id === 'cmpother'){ e.preventDefault(); const v = $('#cmponame').value.trim().toLowerCase().replace(/[^a-z0-9_]/g, ''); if (v) location.hash = 'cmp/' + encodeURIComponent(v); return; }
  if (e.target.id === 'cmpadd'){ e.preventDefault(); const m = $('#cmpmsg');
    try { await cmpCall('POST', '/api/share', {name: $('#cmpaname').value, on: true}); cmp.share = null; await cmpLoad(); renderCompare(); toast('Done. They can compare with you now.'); }
    catch (x){ if (m) m.textContent = x.code === 'not_found' ? 'Nobody signs in with that name.' : x.code === 'bad_name' ? 'Type the name they sign in with (not your own).' : 'Couldn’t change that just now.'; } }
});

/* ===== pages/collection.js ===== */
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

/* ===== pages/dupes.js ===== */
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

/* ===== pages/find.js ===== */

let fsAll = null, fsSetsL = null, fsT = 0, fsSeal = {key: '', busy: false, err: '', items: []}, fsPx = 0;
const FS_TYPES = ['Booster box', 'Case', 'ETB', 'Bundle', 'Tin', 'Collection', 'Blister', 'Pack'];
const fsKey = s => String(s).split('/')[0].toUpperCase().replace(/^([A-Z]*)0+(?=\d)/, '$1');
const fsYear = e => (e.d || '').slice(0, 4);
function fsBuild(){
  fsSetsL = CAT.sets.slice();
  for (const k of ORDER) if (!CAT.byK[k] && !/^tj?\./.test(k)){ const r = (typeof relOf === 'function' && relOf(k)) || ''; fsSetsL.push({id: k, k, code: k, n: SETS[k].name, d: r, e: eraOf(k), p: SETS[k].printed, a: k}); }
  fsAll = [];
  for (const e of fsSetsL){
    e.st = norm(e.n); e.ct = norm(e.a || '') || norm(e.k || '');
    if (e.k && SETS[e.k]){ const S = SETS[e.k]; for (const c of S.cards){ const l = numLabel(S, c); fsAll.push({e, num: c.num, name: c.name, nk: norm(c.name), no: fsKey(l), pr: !!S.promo}); } }
    else if (e.c){ const seen = new Set(); let next = 1000;
      for (const x of e.c){ const [no, name] = x.split('|'); let n = parseInt(no, 10); if (!n || seen.has(n)) n = ++next; seen.add(n); fsAll.push({e, num: n, name, nk: norm(name), no: fsKey(decodeURIComponent(no))}); } }
  }
}
// a catalogue set, made ready to show (same card numbers as toSetDef in cosmos.js and catSet in the Worker)
function fsInstall(e){
  if (SETS[e.code] || !e.c) return;
  const seen = new Set(); let next = 1000;
  installSet(e.code, {name: e.n, printed: e.p, era: e.e, lang: 'en', id: e.id, released: e.d, cards: e.c.map((x, i) => {
    const [no, name, gone] = x.split('|'); let n = parseInt(no, 10); if (!n || seen.has(n)) n = ++next; seen.add(n);
    return [n, name, gone ? '' : e.im + '/' + no, /^\d+$/.test(no) ? '' : decodeURIComponent(no), parseInt((e.f || '')[i] || '0', 16)]; })}, true);
}
function fsNumOk(x, q){
  const [a, b] = q.toUpperCase().replace(/\s/g, '').split('/');
  if (b && /^\d+$/.test(b) && +b !== +x.e.p) return false;
  if (!a) return !!b;
  const k = fsKey(a); return x.no === k || (x.pr && String(x.num) === k);
}
function fsWords(){ return fsS.q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/\s+/).map(w => ({w: norm(w), raw: w})).filter(t => t.w); }
/* v171: "SVI 25", "svi25", "SVI EN 025/198" and "SWSH223" name one card. The letters are the
   set's, as printed on the card or as the binder knows it; two sets can share them (TR is Team Rocket and Team Rocket Returns). */
let fsCodes = null;
function fsCodeMap(){
  if (fsCodes) return fsCodes; fsCodes = new Map();
  for (const e of fsSetsL) for (const c of new Set([e.a, e.k, String(e.a || '').split(':')[0]].map(norm))) if (c) (fsCodes.get(c) || fsCodes.set(c, []).get(c)).push(e);
  return fsCodes;
}
const FS_NO = /^[a-z]{0,4}\d+[a-z]?(\/[a-z]{0,4}\d+)?$/i;
function fsDirect(q){
  const w = q.trim().replace(/#/g, ' ').replace(/\s*\/\s*/g, '/').split(/[\s-]+/).filter(Boolean), M = fsCodeMap(), want = [], sets = new Set();
  if (w.length > 2 && /^en$/i.test(w[w.length - 2])) w.splice(-2, 1);   // the EN printed between the letters and the number
  const no = w[w.length - 1] || '';
  if (w.length > 1){ if (FS_NO.test(no)) for (const e of M.get(norm(w.slice(0, -1).join(''))) || []) want.push([e, no]); }
  else for (let i = 2; i < no.length; i++) if (FS_NO.test(no.slice(i))) for (const e of M.get(norm(no.slice(0, i))) || []) want.push([e, no.slice(i)]);
  const own = w.length === 1 && /^[a-z]+\d+$/i.test(no) ? fsKey(no) : '', seen = new Set(), hits = [];
  for (const [e] of want) sets.add(e);
  for (const x of fsAll) if ((own && x.no === own) || want.some(([e, n]) => e === x.e && fsNumOk(x, n))){ const id = x.e.code + '|' + x.num; if (!seen.has(id)){ seen.add(id); hits.push(x); } }
  return {hits, sets: [...sets], no};
}
// a word no card and no set has ("charzard"): the closest words that do exist, one to three of them. One slip in a short word, up to three in a long one.
let fsVoc = null;
function fsVocab(){
  if (fsVoc) return fsVoc; fsVoc = new Map();
  const add = (t, n) => { for (const d of String(t).split(/[\s\-–—\/&:]+/)){ const w = norm(d); if (w.length > 2 && !/^\d+$/.test(w)){ const v = fsVoc.get(w); if (v) v.n += n; else fsVoc.set(w, {w, d: d.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, ''), n}); } } };
  for (const x of fsAll) add(x.name, 1); for (const e of fsSetsL) add(e.n, 1);
  return fsVoc;
}
// how many letters must be added, dropped, changed or swapped to turn a into b, or into the start of b (still typing); over max it stops counting
function fsDist(a, b, max){
  if (a.length - b.length > max) return max + 1;
  let p2 = [], p = [], c = []; for (let j = 0; j <= b.length; j++) p[j] = j;
  for (let i = 1; i <= a.length; i++){ c = [i]; let low = i;
    for (let j = 1; j <= b.length; j++){ const k = a[i - 1] === b[j - 1] ? 0 : 1; let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + k);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
      c[j] = v; if (v < low) low = v; }
    if (low > max) return max + 1; p2 = p; p = c; }
  let start = Infinity; for (let j = Math.max(0, a.length - max); j < b.length; j++) if (p[j] < start) start = p[j];
  return Math.min(p[b.length], start + .5);
}
function fsNear(w){
  if (w.length < 4 || /\d/.test(w)) return [];
  const max = w.length < 6 ? 1 : w.length < 9 ? 2 : 3, L = []; let best = max;
  for (const v of fsVocab().values()){ const d = fsDist(w, v.w, best); if (d <= best){ best = d; L.push({v, d}); } }
  const first = x => x.v.w[0] === w[0] ? 0 : 1;
  return L.filter(x => x.d === best).sort((a, b) => first(a) - first(b) || b.v.n - a.v.n).slice(0, 3).map(x => x.v);
}
// the words again, with each one nobody knows swapped for its closest; null when every word is known or nothing is close
function fsGuess(T){
  let hit = 0, miss = 0; const say = [];
  const out = T.map(t => { if (/\d/.test(t.w) || fsCodeMap().has(t.w) || fsAll.some(x => x.nk.includes(t.w)) || fsSetsL.some(e => e.st.includes(t.w))) return t;
    const near = fsNear(t.w); if (!near.length){ miss++; return t; } hit++; say.push(...near.map(v => v.d)); return {...t, alt: near.map(v => v.w)}; });
  return hit && !miss ? {T: out, say} : null;
}
function fsMatch(){
  const T = fsWords(), out = fsFind(T); fsSay = ''; if (!out) return null;
  const D = fsS.q.trim() && !fsS.num.trim() ? fsDirect(fsS.q) : {hits: [], sets: []};
  if (D.hits.length){ const d = new Set(D.hits), top = D.hits.filter(x => !fsS.era || x.e.e === fsS.era); return [...top.map(x => ({x, r: -1})), ...out.filter(h => !d.has(h.x))]; }
  if (out.length || !T.length) return out;
  const G = fsGuess(T), near = G ? fsFind(G.T) : [];
  if (near.length) fsSay = `Nothing is called “${esc(fsS.q.trim())}”. These are the closest: ${esc(G.say.join(', '))}.`;
  else if (D.sets.length) fsSay = `${esc(D.sets.map(e => e.n).join(' and '))} ${D.sets.length > 1 ? 'have' : 'has'} no card ${esc(D.no)}.`;
  return near;
}
let fsSay = '';
function fsFind(T){
  const num = fsS.num.trim(), full = norm(fsS.q), out = [];
  if (!T.length && !num && !fsS.set) return null;
  for (const x of fsAll){
    if (fsS.era && x.e.e !== fsS.era) continue;
    if (num && !fsNumOk(x, num)) continue;
    let ok = true, inName = 0;
    for (const t of T){ if (t.alt ? t.alt.some(w => x.nk.includes(w)) : x.nk.includes(t.w)) inName++; else if (t.alt ? !t.alt.some(w => x.e.st.includes(w)) : !(x.e.st.includes(t.w) || x.e.ct === t.w || (/\d/.test(t.w) && fsNumOk(x, t.raw)))){ ok = false; break; } }
    if (!ok) continue;
    out.push({x, r: (!T.length ? 0 : x.nk === full ? 0 : (T[0].alt || [T[0].w]).some(w => x.nk.startsWith(w)) ? 1 : inName ? 2 : 3) + (inName && inName < T.length ? .5 : 0)});   // “charizard ex”: the ex cards before a Charizard from the set whose code is EX
  }
  return out;
}
const fsDir = () => fsS.order === 'new' ? -1 : 1;
const fsCmpSet = (a, b) => (a.d || '9999').localeCompare(b.d || '9999') * fsDir() || a.n.localeCompare(b.n);
function fsTile(e, n){
  const on = fsS.set === e.id;
  return `<button type="button" class="fs-set" data-fsset="${esc(e.id)}" aria-pressed="${on}" title="${esc(e.n)}${fsYear(e) ? ', ' + fsYear(e) : ''}">${catSym(e.k || e.id, e)}<span class="fs-sn">${esc(e.n)}</span><small>${[fsYear(e), e.id === 'base1' ? 'no symbol on the card' : e.a && e.s != null ? esc(e.a) : '', n > 1 ? n + ' cards' : ''].filter(Boolean).join(' · ')}</small></button>`;
}
function fsStrip(hits){
  const pick = fsS.set && fsSetsL.find(e => e.id === fsS.set);
  if (pick) return `<div class="fs-picked">${catSym(pick.k || pick.id, pick)}<span><b>${esc(pick.n)}</b><small>${[fsYear(pick), esc(pick.e), pick.a ? 'code ' + esc(pick.a) : ''].filter(Boolean).join(' · ')}</small></span><button type="button" class="btn ghost" data-fsset="">All sets</button></div>`;
  if (hits){ const n = new Map(); for (const h of hits) n.set(h.x.e, (n.get(h.x.e) || 0) + 1);
    if (n.size < 2) return '';
    return `<h2 id="fssym" tabindex="-1">Or find it by its symbol</h2><p class="sub">Holding the card? These ${n.size} sets have a match. The symbol is beside the card number at the bottom of the card, or under the right corner of the picture on the oldest ones. A card from 1999 with no symbol is Base Set.</p><div class="fs-sets">${[...n.keys()].sort(fsCmpSet).map(e => fsTile(e, n.get(e))).join('')}</div>`; }
  const L = fsSetsL.filter(e => (!fsS.era || e.e === fsS.era) && (fsS.kind === 'card' || e.g)).sort(fsCmpSet), by = new Map();
  for (const e of L) (by.get(e.e) || by.set(e.e, []).get(e.e)).push(e);
  if (by.has('Miscellaneous')){ const m = by.get('Miscellaneous'); by.delete('Miscellaneous'); by.set('Miscellaneous', m); }
  return `<h2>${fsS.kind === 'sealed' ? 'Pick a set' : 'Or pick a set by its symbol'}</h2>${[...by].map(([era, l]) => `<h3>${esc(era)}</h3><div class="fs-sets">${l.map(e => fsTile(e, 0)).join('')}</div>`).join('')}`;
}
const fsFinSel = {};
function fsRow(h){
  const e = h.x.e, code = e.code, num = h.x.num; fsInstall(e); const S = SETS[code], c = cardOf(code, num); if (!c) return '';
  const F = finsOf(c, code), id = code + '|' + num, f = F.includes(fsFinSel[id]) ? fsFinSel[id] : F[0], H = have(code, num), n = cnt(H, f), all = finsWithOwned(c, code, H).reduce((t, k) => t + cnt(H, k), 0), art = realArtUrl(code, num, true), w = inBuy(code, num);
  return `<li class="fs-r" data-fsr="${esc(id)}">
    <span class="fs-pic">${art ? `<img src="${art}" alt="" loading="lazy" decoding="async" data-err="rm">` : ''}</span>
    <div class="fs-tx"><button type="button" class="fs-n" data-view="${esc(id)}">${esc(c.name)}</button><span class="fs-in">${catSym(e.k || e.id, e)}<span>${esc(S.name)}<small>${esc(numLabel(S, c))}${fsYear(e) ? ' · ' + fsYear(e) : ''}</small></span></span>
      <span class="fs-pl"><span class="fs-p" data-fspx>${fsPrice(S, c, f)}</span>${all ? `<b class="fs-have">You have ${all}</b>` : ''}</span></div>
    <div class="fs-act">${F.length > 1 ? `<select data-fsfin aria-label="Finish">${F.map(k => `<option value="${esc(k)}"${k === f ? ' selected' : ''}>${esc(FIN_LABEL[k] || k)}</option>`).join('')}</select>` : `<span class="fs-f1">${esc(FIN_LABEL[f] || f)}</span>`}
      ${n ? `<span class="fs-q"><button type="button" data-fsdo="less" aria-label="One less">−</button><b aria-label="${n} owned">${n}</b><button type="button" data-fsdo="add" aria-label="One more">+</button></span>` : '<button type="button" class="btn" data-fsdo="add">+ I have it</button>'}
      <button type="button" class="want" data-fsdo="want" aria-pressed="${!!w}">${w ? '★ Wanted' : '☆ Want'}</button></div></li>`;
}
function fsPrice(S, c, f){ const p = priceOf(c, f); return p != null ? money(p) : c.eur != null ? (hideVals ? '€ ••' : '€' + (+c.eur).toFixed(2)) : S.tcg && !c.priced ? 'Checking price…' : 'No price yet'; }
// how many cards to show at first: few enough that the symbols below them are near
const fsFew = () => matchMedia('(max-width:820px)').matches ? 6 : 12;
// what is searched for is kept in this page's place in the browser's history, so Back finds the same list after a reload or another page too
const FS_KEEP = ['kind', 'q', 'num', 'set', 'era', 'type', 'order', 'n'];
function fsKeep(){
  if (location.hash !== '#find') return; const v = JSON.stringify(FS_KEEP.map(k => fsS[k])), st = history.state || {};
  if (st.fs !== v) try { history.replaceState({...st, fs: v}, ''); } catch { /* Safari allows only so many a minute; the next one will do */ }
}
function fsBack(){ try { const v = JSON.parse((history.state || {}).fs || 'null'); if (v) FS_KEEP.forEach((k, i) => { if (typeof v[i] === typeof fsS[k]) fsS[k] = v[i]; }); } catch { /* start fresh */ } }
// Enter (or a search that arrives in the address) with one card's set code and number opens that card
function fsGo(){
  if (fsS.kind !== 'card' || fsS.num.trim() || !fsAll) return false;
  const D = fsDirect(fsS.q); if (D.hits.length !== 1) return false;
  const x = D.hits[0]; fsInstall(x.e); if (!cardOf(x.e.code, x.num)) return false;
  fsKeep(); vres = null; vlist = false; pickCard(x.e.code, x.num); openCard(); window.scrollTo(0, 0); return true;
}
function fsDraw(){
  const box = $('#fsres'), strip = $('#fsstrip'); if (!box || !fsAll) return;
  document.querySelectorAll('[data-fskind]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.fskind === fsS.kind)));
  $('#fsform').classList.toggle('sealed', fsS.kind === 'sealed'); $('#fsq').placeholder = fsS.kind === 'sealed' ? 'Evolving Skies booster box' : 'Squirtle or SVI 25';
  if (!fsS.n) fsS.n = fsFew();
  fsKeep();
  const hits = fsS.kind === 'sealed' ? null : fsMatch(), under = !!hits && !fsS.set;   // the cards first, then the symbols of their sets
  if (under !== !!(box.compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING)) box[under ? 'after' : 'before'](strip);
  if (fsS.kind === 'sealed') return fsDrawSealed();
  strip.innerHTML = fsStrip(hits);
  if (!hits){ box.innerHTML = ''; return; }
  const L = fsS.set ? hits.filter(h => h.x.e.id === fsS.set) : hits;
  L.sort((a, b) => a.r - b.r || fsCmpSet(a.x.e, b.x.e) || a.x.num - b.x.num);
  const syms = strip.querySelector('#fssym') ? strip.querySelectorAll('.fs-set').length : 0;
  box.innerHTML = `<div class="fs-top"><h2 role="status">${L.length ? L.length.toLocaleString() + (L.length === 1 ? ' card' : ' cards') : 'No card matches'}</h2>${syms ? `<button type="button" class="btn ghost" data-fssym>Find it by symbol (${syms} sets) ↓</button>` : ''}</div>${fsSay ? `<p class="sub">${fsSay}</p>` : L.length ? '' : '<p class="sub">Try fewer letters of the name, or clear the number or set.</p>'}<ul class="fs-list">${L.slice(0, fsS.n).map(fsRow).join('')}</ul>${L.length > fsS.n ? `<button type="button" class="btn ghost" data-fsmore>Show ${Math.min(40, L.length - fsS.n)} more</button>` : ''}`;
  fsPrices();
}
// prices of cards outside the daily price list, read as they are shown, four at a time
async function fsPrices(){
  const me = ++fsPx, q = [...document.querySelectorAll('#fsres [data-fsr]')].map(li => li.dataset.fsr);
  await Promise.all([0, 1, 2, 3].map(async () => { for (let id; me === fsPx && (id = q.shift());){
    const [code, num] = id.split('|'), S = SETS[code], c = cardOf(code, +num); if (!S || !S.tcg || !c || c.priced || c.reg != null) continue;
    await tcgPrice(S, c); fsPxShow(id); } }));
}
function fsPxShow(id){
  const li = document.querySelector(`#fsres [data-fsr="${CSS.escape(id)}"]`), [code, num] = id.split('|'), c = cardOf(code, +num); if (!li || !c) return;
  const s = li.querySelector('[data-fsfin]'); li.querySelector('[data-fspx]').textContent = fsPrice(SETS[code], c, s ? s.value : finsOf(c, code)[0]);
}
/* ---- boxes, cases and other sealed products ---- */
const FS_WORD = {etb: 'elite trainer box', upc: 'ultra premium collection', bb: 'booster box'};
function fsSealPlan(){
  const T = fsWords().flatMap(t => FS_WORD[t.w] ? FS_WORD[t.w].split(' ').map(w => ({w})) : [t]), pick = fsS.set && fsSetsL.find(e => e.id === fsS.set);
  if (pick) return {sets: [pick], T};
  const plain = /^(booster|box|boxes|case|cases|elite|trainer|bundle|tin|tins|collection|blister|pack|packs|premium|ultra|display|set|the|and|of)$/;
  let best = 0; const sc = []; for (const e of fsSetsL){ if (!e.g || (fsS.era && e.e !== fsS.era)) continue; const m = T.filter(t => !plain.test(t.w) && (e.ct === t.w || (t.w.length > 2 && e.st.includes(t.w)))); if (m.length){ sc.push({e, n: m.length, m}); best = Math.max(best, m.length); } }
  const top = sc.filter(s => s.n === best).sort((a, b) => a.e.st.length - b.e.st.length).slice(0, 4);
  return {sets: top.map(s => s.e), T: top.length ? T.filter(t => !top[0].m.includes(t)) : T};
}
async function fsDrawSealed(){
  const box = $('#fsres'), strip = $('#fsstrip'), P = fsSealPlan(), key = P.sets.map(e => e.g).join(',');
  strip.innerHTML = fsS.set || !P.sets.length ? fsStrip(null) : '';
  if (!P.sets.length){ box.innerHTML = fsS.q.trim() ? '<p class="sub">No set has that name. Type part of the set’s name, or pick a set above.</p>' : ''; return; }
  if (fsSeal.key !== key){ fsSeal = {key, busy: true, err: '', items: []}; fsSealHtml(P);
    try { const seen = new Set(), got = await Promise.all(P.sets.map(e => spGet('/api/px/sealed?g=' + e.g).then(j => (j.items || []).map(x => ({...x, e})))));
      if (fsSeal.key !== key) return; fsSeal.items = got.flat().filter(x => !seen.has(x.pid) && seen.add(x.pid)); }
    catch { if (fsSeal.key !== key) return; fsSeal.err = 'Couldn’t load the boxes just now. Try again in a moment.'; }
    fsSeal.busy = false; return fsDraw(); }
  fsSealHtml(P); if (fsSeal.err) fsSeal.key = '';
}
function fsSealHtml(P){
  const box = $('#fsres'); if (!box) return;
  const L = fsSeal.items.filter(x => { const n = norm(x.name); return P.T.every(t => n.includes(t.w.replace(/(box|case|tin|pack)(es|s)$/, '$1'))) && (!fsS.type || SEALED_KIND(x.name) === fsS.type); });
  const types = FS_TYPES.filter(t => fsSeal.items.some(x => SEALED_KIND(x.name) === t));
  box.innerHTML = `${types.length > 1 ? `<div class="chips" role="group" aria-label="Kind of product"><button type="button" data-fstype="" aria-pressed="${!fsS.type}">Everything</button>${types.map(t => `<button type="button" data-fstype="${t}" aria-pressed="${fsS.type === t}">${t}</button>`).join('')}</div>` : ''}
    <h2 role="status">${fsSeal.busy ? 'Loading…' : fsSeal.err ? esc(fsSeal.err) : L.length ? L.length + (L.length === 1 ? ' product' : ' products') : 'Nothing matches'}</h2>
    <ul class="fs-list">${L.map(fsSealRow).join('')}</ul>`;
}
function fsSealRow(x){ const w = buy.some(b => b.id === 't-' + x.pid);
      return `<li class="fs-r" data-fspid="${x.pid}"><span class="fs-pic">${x.img ? `<img src="${esc(x.img)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-err="rm">` : ''}</span><div class="fs-tx"><b class="fs-n">${esc(x.name)}</b><span class="fs-in">${catSym(x.e.k || x.e.id, x.e)}<span>${esc(x.e.n)}<small>${esc(SEALED_KIND(x.name))}${fsYear(x.e) ? ' · ' + fsYear(x.e) : ''}</small></span></span><span class="fs-p">${x.usd != null ? money(x.usd) : 'No price yet'}</span></div>
        <div class="fs-act"><button type="button" class="btn" data-fsbox="have">+ I have it</button><button type="button" class="want" data-fsbox="want" aria-pressed="${w}">${w ? '★ Wanted' : '☆ Want'}</button></div></li>`;
}
/* ---- v95: The same boxes on a set's own page ----
   A closed box above the cards, like "Add cards by number"; the list is asked for when it is opened, so the page itself loads as before. */
const setSeal = {code: '', open: false, busy: false, err: '', items: null};
function setSealBox(code){
  if (setSeal.code !== code) Object.assign(setSeal, {code, open: false, busy: false, err: '', items: null});
  const e = CAT && (CAT.byK[code] || CAT.byId[code.replace(/^t\./, '')]);
  const s = SETS[code];
  if (/^Japanese /.test(s.name) || (s.tcg && s.tcg.lang && s.tcg.lang !== 'en') || (CAT && !(e && e.g))) return '';   // the price list covers English sets
  return `<details class="addnum setseal"${setSeal.open ? ' open' : ''}><summary>📦 Sealed products in this set</summary><div class="an-in" id="setseal">${setSealHtml()}</div></details>`;
}
function setSealHtml(){
  const S = setSeal;
  if (S.busy) return '<p class="sub" role="status">Loading…</p>';
  if (S.err) return `<p class="sub" role="status">${esc(S.err)}</p>`;
  if (!S.items) return '';
  if (!S.items.length) return '<p class="sub">No sealed products are listed for this set yet.</p>';
  return `<p class="hint">${S.items.length} ${S.items.length === 1 ? 'product' : 'products'}, with TCGplayer’s market price.</p><ul class="fs-list">${S.items.map(fsSealRow).join('')}</ul>`;
}
const setSealDraw = () => { const o = document.getElementById('setseal'); if (o) o.innerHTML = setSealHtml(); };
async function setSealLoad(){
  const S = setSeal, code = S.code; if (S.busy || S.items) return;
  S.busy = true; S.err = ''; setSealDraw();
  let items = null; const mine = () => setSeal.code === code;
  try { await catLoad(); const e = CAT.byK[code] || CAT.byId[code.replace(/^t\./, '')];
    const at = x => { const i = FS_TYPES.indexOf(SEALED_KIND(x.name)); return i < 0 ? 99 : i; };
    items = e && e.g ? ((await spGet('/api/px/sealed?g=' + e.g)).items || []).map(x => ({...x, e})).sort((a, b) => at(a) - at(b) || (b.usd || 0) - (a.usd || 0)) : []; }
  catch { if (mine()) S.err = 'Couldn’t load the sealed products just now. Close this and open it again in a moment.'; }
  if (!mine()) return; S.busy = false; S.items = items; setSealDraw();
}
document.addEventListener('toggle', e => { if (!(e.target.matches && e.target.matches('details.setseal'))) return; setSeal.open = e.target.open; if (setSeal.open) setSealLoad(); }, true);
async function fsBox(li, what){
  const x = (li.closest('.setseal') ? setSeal.items || [] : fsSeal.items).find(i => i.pid === +li.dataset.fspid); if (!x) return;
  if (what === 'have'){ slS = {q: x.name, busy: false, err: '', data: null, pick: null, seq: slS.seq + 1}; location.hash = 'sealed'; setTimeout(() => { slSearch(); const i = $('#slqf'); if (i) i.scrollIntoView({block: 'center'}); }, 80); return; }
  if (!db) return status('The Want list needs your collection store, which isn’t reachable here.', true);
  const id = 't-' + x.pid;
  try { const ex = buy.find(b => b.id === id); if (ex) await wantOff(ex);
    else await db.doc('buylist/' + id).set({kind: 'sealed', pid: x.pid, group: x.e.g, gname: x.e.n, name: x.name, img: x.img || '', phase: 'Wishlist', addUsd: x.usd ?? null, target: null, got: false, added: new Date().toISOString()}); }
  catch { status('Couldn’t update the Want list. Try again.', true); }
}
/* ---- the page ---- */
function renderFind(){
  if (!$('#fsform')){
    if (!fsS.go) fsBack();
    $('#main').innerHTML = `<h1>Search</h1>
      <form id="fsform" class="fs-form" role="search" data-nosubmit>
        <div class="seg fs-kind" role="group" aria-label="What to search"><button type="button" data-fskind="card">🎴 Cards</button><button type="button" data-fskind="sealed">📦 Boxes &amp; cases</button></div>
        <label class="fs-q1"><span>Name</span><input id="fsq" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Squirtle or SVI 25" value="${esc(fsS.q)}"></label>
        <label class="fs-q2"><span>Number</span><input id="fsnum" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="characters" placeholder="63 or 63/102" value="${esc(fsS.num)}"></label>
        <label class="fs-q3"><span>Era</span><select id="fsera"><option value="">Every era</option></select></label>
        <label class="fs-q4"><span>Order</span><select id="fsorder"><option value="old">Oldest first</option><option value="new">Newest first</option></select></label>
        <button type="submit" class="fs-sub" tabindex="-1">Search</button>
      </form><div id="fsmsg" class="sub">Loading every set…</div><section id="fsstrip" aria-label="Sets"></section><section id="fsres" aria-label="Results"></section>`;
    $('#fsorder').value = fsS.order;
    if (matchMedia('(pointer:fine)').matches) $('#fsq').focus({preventScroll: true});
  }
  catLoad().then(() => { const m = $('#fsmsg'); if (!m) return; m.hidden = true; if (!fsAll) fsBuild();
    const s = $('#fsera'); if (s.options.length < 2){ s.insertAdjacentHTML('beforeend', [...new Set(fsSetsL.map(e => e.e))].map(x => `<option>${esc(x)}</option>`).join('')); s.value = fsS.era; }
    const go = fsS.go; fsS.go = 0; if (go && fsGo()) return;
    fsDraw();
  }).catch(() => { const m = $('#fsmsg'); if (m) m.textContent = 'Couldn’t load the list of sets. Check your connection and open Search again.'; });
}
document.addEventListener('input', e => { const t = e.target; if (t.id !== 'fsq' && t.id !== 'fsnum') return;
  fsS[t.id === 'fsq' ? 'q' : 'num'] = t.value; fsS.n = 0; clearTimeout(fsT); fsT = setTimeout(fsDraw, 160); });
document.addEventListener('change', e => { const t = e.target;
  if (t.id === 'fsera'){ fsS.era = t.value; fsS.set = ''; fsDraw(); } else if (t.id === 'fsorder'){ fsS.order = t.value; fsDraw(); }
  else if (t.matches && t.matches('[data-fsfin]')){ const li = t.closest('[data-fsr]'); fsFinSel[li.dataset.fsr] = t.value; fsDraw(); } });
document.addEventListener('submit', e => { if (e.target.id === 'fsform'){ const a = document.activeElement; if (a && a.blur) a.blur(); clearTimeout(fsT); if (!fsAll){ fsS.go = 1; return; } if (!fsGo()) fsDraw(); } });
document.addEventListener('click', e => { const t = e.target.closest('[data-fskind],[data-fsset],[data-fssym],[data-fsmore],[data-fsdo],[data-fstype],[data-fsbox]'); if (!t) return;
  if (t.dataset.fskind){ fsS.kind = t.dataset.fskind; fsS.set = ''; fsS.type = ''; fsDraw(); return; }
  if ('fsset' in t.dataset){ fsS.set = t.dataset.fsset; fsS.n = fsS.set ? 40 : 0; fsDraw(); const m = $('#fsform'); if (fsS.set && m && m.getBoundingClientRect().top < 0) m.scrollIntoView({block: 'start'}); return; }
  if ('fssym' in t.dataset){ const h = $('#fssym'); if (h){ h.scrollIntoView({block: 'start'}); h.focus({preventScroll: true}); } return; }
  if ('fsmore' in t.dataset){ fsS.n += 40; fsDraw(); return; }
  if ('fstype' in t.dataset){ fsS.type = t.dataset.fstype; fsDraw(); return; }
  if (t.dataset.fsbox){ fsBox(t.closest('[data-fspid]'), t.dataset.fsbox); return; }
  const li = t.closest('[data-fsr]'), [code, n] = li.dataset.fsr.split('|'), num = +n, s = li.querySelector('[data-fsfin]'), f = s ? s.value : finsOf(cardOf(code, num), code)[0], act = t.dataset.fsdo;
  if (act !== 'less') trackSet(code);
  if (act === 'add' || act === 'less'){ bump(code, num, f, act === 'add' ? 1 : -1); fsDraw(); const b = document.querySelector(`#fsres [data-fsr="${CSS.escape(li.dataset.fsr)}"] [data-fsdo="${act}"]`) || document.querySelector(`#fsres [data-fsr="${CSS.escape(li.dataset.fsr)}"] [data-fsdo="add"]`); if (b) b.focus({preventScroll: true}); }
  else toggleWant(code, num, f);
});
// the search button in the header, on this page: the box is ready to type in at once (an iPhone opens its keyboard only from inside the tap itself)
document.addEventListener('click', e => { if (!e.target.closest('#findbtn') || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || !ORDER.length) return;
  e.preventDefault(); if (location.hash !== '#find'){ location.hash = 'find'; route(); }
  const i = $('#fsq'); if (!i) return; window.scrollTo(0, 0); i.focus({preventScroll: true}); i.select(); });

/* ===== pages/stores.js ===== */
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

/* ===== pages/targets.js ===== */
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

/* ===== pages/help.js ===== */
/* v177 Help:
   v178:
   TO CHANGE A QUESTION, change HELP: [heading, [[id, question, answer in HTML], ...]]. The id keeps an open answer open after Back. */
const HELP = [
  ['Your real cards', [
    ['add', 'How do I add my cards?', `<p>There are three ways, all under <b>Add</b>:</p><ul><li><b>Press +.</b> Open a set from <a href="#sets">Cards</a> and press + beside each card you have. Each finish has its own count.</li><li><b>Take a photo.</b> <a href="#snap">Snap</a> reads one card, a few loose cards or a whole binder page. Check the finishes before you add them: a photo can’t always show them.</li><li><b>Type the numbers.</b> <a href="#addnum">Type numbers</a> takes a list like <code>4, 7, 12x2, 20-25</code>. A letter after the number picks the finish, so <code>15r</code> is a reverse holo.</li></ul>`],
    ['import', 'Can I bring in a list from another app?', '<p>Yes. Export your collection from that app as a CSV file, then choose it on <a href="#import">Import cards</a>. You see every change before anything is saved, along with any rows that couldn’t be matched, and you can undo it afterwards.</p><p>It was tested with real lists from Collectr, TCGplayer, TCG Collector, PriceCharting and Sorted. A spreadsheet of your own works too if each row has a card name, number and set.</p>'],
    ['wrong', 'I added the wrong card. How do I take it off?', '<p>Open its set, find the card and press − until the count is right.</p>'],
    ['find', 'How do I find one card?', '<p>Press the 🔍 at the top and type a name, a number or a set. It finds sealed boxes and packs too.</p>'],
    ['missing', 'Which cards am I missing?', '<p>Open a set and choose <b>Missing</b>. You can put every missing card on your Want list in one press, or print the list to take to a shop. <a href="#closest">Closest to complete</a> shows which set is nearest to done.</p>'],
    ['doubles', 'Where are my doubles?', '<p><a href="#duplicates">My duplicates</a> lists every card you have two or more of in the same finish, and what the extra copies are worth.</p>'],
  ]],
  ['Prices', [
    ['where', 'Where do the prices come from?', '<p>Card prices are TCGplayer market prices, read once a day. They are a guide, and a shop will usually offer you less.</p><p>If a card shows no price, there wasn’t one to read.</p>'],
    ['cad', 'Can I see Canadian dollars?', '<p>Yes. Switch between US$ and CA$ in the Menu. Canadian amounts use the Bank of Canada’s daily rate.</p>'],
    ['trend', 'Is a card going up or down?', '<p>Tap the card: its price and a chart are together, for the finish you tapped. The <a href="#collection">whole collection</a> and every set page show the change over 30 days, and Home shows the value of everything over time with the week’s biggest changes.</p><p>A card gets its first daily price the day after you add it. Until then it says there is no history yet.</p>'],
    ['hide', 'Can I hide what my cards are worth?', '<p>Yes. <b>Hide prices</b> in the Menu takes the amounts off the screen. Press it again to bring them back.</p>'],
  ]],
  ['Packs and game money', [
    ['money', 'Does the game cost real money?', '<p>No. Packs, grading and prizes all use game money, and it can’t be bought or cashed out. New players start with $50,000.</p>'],
    ['more', 'How do I get more game money?', '<p>Claim your daily prize on <b>Home</b> or in <a href="/packs#game">Ripparoo</a>. It starts at $10,000 and climbs to $100,000 when you come back five days in a row. Miss a day and it starts over. You can also sell cards you pulled: <b>Sell my doubles</b> in <a href="/packs#vbinder">Virtual Collections</a> keeps one of each.</p>'],
    ['mixed', 'Do virtual cards mix with my real ones?', '<p>No. Cards you pull go to your Virtual Collections. Your real binder only changes when you change it.</p>'],
    ['closed', 'The page closed while I was opening a pack. Are my cards gone?', '<p>No. The cards in that pack are kept. Open <a href="/packs#vbinder">Virtual Collections</a> and they’ll be there.</p>'],
  ]],
  ['Battle and trading', [
    ['learn', 'I’ve never played the card game. Where do I start?', '<p>Read <a href="/battle#howto">How to play</a>, then start a <b>Learner</b> game in <a href="/battle">Battle</a>. It has smaller decks and shorter games, and the coach suggests what to do. You can turn the coach down or off.</p>'],
    ['friend', 'Can I play or trade with someone I know?', '<p>Yes, if they have a Pikadex account. <a href="/battle">Battle</a> has online matches. The <a href="/trade">Trade Counter</a> swaps virtual cards on the spot and helps you plan swaps of real ones.</p>'],
    ['invite', 'How does someone get an account?', '<p>Pikadex is by invitation. Ask the owner for an invite code. Each code works once.</p>'],
  ]],
  ['Your account', [
    ['who', 'Who can see my cards?', '<p>Other people only see what you share: your binder’s card counts with those you allow in <a href="#compare">Compare binders</a>, and what you put out at the <a href="/trade">Trade Counter</a>. Both are off until you turn them on.</p><p>The owner runs the site. They can see totals for each account, such as how many cards are in it and its game money.</p>'],
    ['pass', 'I forgot my passphrase.', '<p>Ask the owner to set a new one. Nobody can read the old one, not even them. Once you’re in, change it in <a href="/account">My account</a>.</p>'],
    ['data', 'Can I get a copy of my data, or delete my account?', '<p>Both are in <a href="/account">My account</a>. Deleting is for good.</p><p>To put a copy back, choose the zip file on <a href="#import">Import cards</a>. It brings back your cards, Want list, sealed products and card photos, but not game money, virtual cards, trades or battles.</p>'],
    ['read', 'The text is small, or the background is distracting.', '<p>The Menu has <b>Text size</b>, <b>Plain background</b> and <b>Still screen</b>. It can also hide the header for more room: the clip at the top brings it back.</p>'],
  ]],
];
const HLP_TOPICS = [['question', 'A question'], ['problem', 'A problem'], ['idea', 'An idea']], HLP_MAX = 2000, HLP_DRAFT = () => LSK('ppb-helpdraft');
const hlp = {open: new Set(), d: {topic: 'question', text: '', email: '', id: ''}, mine: null, all: null, busy: false, say: '', bad: false, err: ''};
const hlpId = () => Date.now().toString(36) + [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(36).padStart(2, '0')).join('');
const hlpWhen = t => new Date(t).toLocaleString(undefined, {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'});
const hlpTopic = t => (HLP_TOPICS.find(x => x[0] === t) || ['', 'Message'])[1];
function hlpSave(){ try { if (hlp.d.text || hlp.d.email) localStorage.setItem(HLP_DRAFT(), JSON.stringify(hlp.d)); else localStorage.removeItem(HLP_DRAFT()); } catch { /* private browsing: the words are still on the page */ } }
async function hlpCall(path, body){
  const r = await fetch(path, {method: body ? 'POST' : 'GET', headers: {'Content-Type': 'application/json', 'X-Req': '1'}, body: body && JSON.stringify(body), credentials: 'same-origin', cache: 'no-store'});
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error('help'), {detail: j.detail}); return j;
}
function renderHelp(){
  if ($('#hlpform')) return;   // already here: saved cards arriving in the background must not disturb someone who is typing
  try { const o = JSON.parse((history.state || {}).hlp || '[]'); hlp.open = new Set(Array.isArray(o) ? o : []); } catch { hlp.open = new Set(); }
  try { const d = JSON.parse(localStorage.getItem(HLP_DRAFT()) || 'null'); if (d && typeof d.text === 'string') hlp.d = {topic: hlpTopic(d.topic) === 'Message' ? 'question' : d.topic, text: d.text.slice(0, HLP_MAX), email: String(d.email || '').slice(0, 254), id: String(d.id || '')}; } catch { /* no draft */ }
  hlp.say = ''; hlp.bad = false;
  $('#main').innerHTML = `<div class="hlp"><h1>Help</h1>
    <div class="hlp-top"><button type="button" class="btn" id="tourbtn">Show me around</button><button type="button" class="btn ghost" id="hlpgo">Write to the owner</button></div>
    ${ME.role === 'admin' ? '<section class="hlp-p" id="hlpall" aria-label="Messages from members"></section>' : ''}
    <div class="hlp-qs">${HELP.map(([h, qs]) => `<section class="hlp-p"><h2>${h}</h2>${qs.map(([id, q, a]) => `<details data-hlp="${id}"${hlp.open.has(id) ? ' open' : ''}><summary>${q}</summary><div>${a}</div></details>`).join('')}</section>`).join('')}</div>
    <section class="hlp-p" id="hlpwrite"><h2 id="hlpwh" tabindex="-1">Write to the owner</h2><form class="hlp-form" id="hlpform" novalidate>
      <div class="seg" role="group" aria-label="What is it about?">${HLP_TOPICS.map(([v, l]) => `<button type="button" data-hlptopic="${v}" aria-pressed="${v === hlp.d.topic}">${l}</button>`).join('')}</div>
      <label for="hlptext">Your message</label><textarea id="hlptext" rows="6" maxlength="${HLP_MAX}" aria-describedby="hlpnote">${esc(hlp.d.text)}</textarea>
      <label for="hlpmail">Your email address, if you’d like a reply</label><input id="hlpmail" type="email" autocomplete="email" autocapitalize="none" spellcheck="false" maxlength="254" aria-describedby="hlpnote">
      <p class="hint" id="hlpnote">The owner gets your name, your message and the kind of device you’re on. He writes back by email, so leave your address if you want an answer. Other members can’t see it.</p>
      <div class="hlp-send"><button type="submit" class="btn" id="hlpsend">Send</button><span id="hlpsay" role="status"></span></div></form><div id="hlpmine"></div></section></div>`;
  $('#hlpmail').value = hlp.d.email; hlpDraw(); hlpLoad();
}
function hlpDraw(){
  const b = $('#hlpsend'), s = $('#hlpsay'), m = $('#hlpmine'), a = $('#hlpall'); if (!b) return;
  b.disabled = hlp.busy; b.textContent = hlp.busy ? 'Sending…' : 'Send'; s.textContent = hlp.say; s.classList.toggle('bad', hlp.bad);
  m.innerHTML = hlp.mine && hlp.mine.length ? `<h3>Messages you sent</h3><ul class="hlp-msgs">${hlp.mine.map(x => `<li><p class="hlp-meta"><b>${hlpTopic(x.topic)}</b> ${hlpWhen(x.at)} · ${x.read ? 'Read' : 'Sent'}</p><p class="hlp-text">${esc(x.text)}</p></li>`).join('')}</ul>` : '';
  if (a) a.innerHTML = `<h2>Messages</h2>${hlp.err ? `<p class="hlp-none">${hlp.err}</p>` : !hlp.all ? '<p class="hlp-none">Loading messages…</p>' : !hlp.all.length ? '<p class="hlp-none">No messages yet. When someone writes to you from this page, it shows here.</p>'
    : `<ul class="hlp-msgs">${hlp.all.map((x, i) => `<li class="${x.read ? '' : 'new'}"><p class="hlp-meta"><b>${esc(x.name)}</b> ${hlpTopic(x.topic)} · ${hlpWhen(x.at)}${x.device ? ' · ' + esc(x.device) : ''}${x.mailed === false ? ' · Not emailed to you' : ''}</p><p class="hlp-text">${esc(x.text)}</p>${x.email ? `<p class="hlp-reply"><a href="mailto:${esc(encodeURIComponent(x.email).replace('%40', '@'))}?subject=${encodeURIComponent('Your message on Pikadex')}">Reply to ${esc(x.email)}</a></p>` : ''}<button type="button" class="want" data-hlpread="${i}">${x.read ? 'Mark as new' : 'Mark as read'}</button></li>`).join('')}</ul>`}`;
}
async function hlpLoad(){
  const mine = hlpCall('/api/help').then(j => { hlp.mine = j.mine; }).catch(() => { /* only a record of what was sent: the form works without it */ });
  const all = ME.role === 'admin' && hlpCall('/api/admin/help').then(j => { hlp.all = j.all; hlp.err = ''; helpDot(j.all.filter(x => !x.read).length); }).catch(() => { hlp.err = 'Couldn’t load the messages. Reload to try again.'; });
  await Promise.all([mine, all]); hlpDraw();
}
async function hlpSend(){
  if (hlp.busy) return; const t = $('#hlptext'), m = $('#hlpmail'); hlp.d.text = t.value; hlp.d.email = m.value.trim();
  if (!t.value.trim()){ hlp.say = 'Write a few words first.'; hlp.bad = true; hlpDraw(); t.focus(); return; }
  if (!m.checkValidity()){ hlp.say = 'That email address doesn’t look right. Check it, or leave it empty.'; hlp.bad = true; hlpDraw(); m.focus(); return; }
  if (!hlp.d.id) hlp.d.id = hlpId();   // kept with the draft until it's sent, so trying again can't send it twice
  hlpSave(); hlp.busy = true; hlp.say = ''; hlp.bad = false; hlpDraw(); const sent = {...hlp.d};
  try {
    const j = await hlpCall('/api/help', {id: sent.id, topic: sent.topic, text: sent.text, email: sent.email}); hlp.mine = [j.sent, ...(hlp.mine || []).filter(x => x.id !== j.sent.id)];
    const now = $('#hlptext'), more = hlp.d.text !== sent.text;   // words typed while it was sending stay
    hlp.d = {topic: hlp.d.topic, text: more ? hlp.d.text : '', email: hlp.d.email, id: ''}; if (now && !more) now.value = ''; hlpSave(); hlp.say = 'Sent. Thank you!';
  } catch (e) { hlp.bad = true; hlp.say = e.detail || 'That didn’t send. Your message is still here, so try again in a moment.'; }
  hlp.busy = false; hlpDraw(); if (!hlp.bad && ME.role === 'admin') hlpLoad();
}
document.addEventListener('submit', e => { if (e.target.id === 'hlpform'){ e.preventDefault(); hlpSend(); } });
document.addEventListener('input', e => { const k = {hlptext: 'text', hlpmail: 'email'}[e.target.id]; if (!k) return; if (!hlp.busy) hlp.d.id = ''; hlp.d[k] = e.target.value; hlpSave(); if (hlp.say && !hlp.busy){ hlp.say = ''; hlp.bad = false; hlpDraw(); } });
document.addEventListener('toggle', e => {
  const d = e.target; if (!d.matches || !d.matches('[data-hlp]') || location.hash !== '#help') return; const id = d.dataset.hlp; if (d.open === hlp.open.has(id)) return;
  if (d.open) hlp.open.add(id); else hlp.open.delete(id);
  try { history.replaceState({...(history.state || {}), hlp: JSON.stringify([...hlp.open])}, ''); } catch { /* Safari allows only so many a minute */ }
}, true);
document.addEventListener('click', async e => {
  if (view.name !== 'help') return; const t = e.target, topic = t.closest('[data-hlptopic]'), rd = t.closest('[data-hlpread]');
  if (t.closest('#hlpgo')){ $('#hlpwrite').scrollIntoView({block: 'start'}); $('#hlpwh').focus({preventScroll: true}); }
  else if (topic){ hlp.d.topic = topic.dataset.hlptopic; if (!hlp.busy) hlp.d.id = ''; hlpSave(); document.querySelectorAll('[data-hlptopic]').forEach(b => b.setAttribute('aria-pressed', String(b === topic))); }
  else if (rd){
    const i = +rd.dataset.hlpread, x = hlp.all[i]; rd.disabled = true;
    try { await hlpCall('/api/admin/help', {user: x.user, id: x.id, read: !x.read}); x.read = !x.read; helpDot(hlp.all.filter(y => !y.read).length); hlpDraw(); const b = document.querySelector(`[data-hlpread="${i}"]`); if (b) b.focus({preventScroll: true}); }
    catch { rd.disabled = false; toast('That didn’t save. Try again.'); }
  }
});

/* ===== pages/trends.js ===== */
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

/* ===== pages/binder.js ===== */
/* Binder page only (after core.js, compare.js and collection.js). The set screens themselves are in core.js, so the Packs page can open a card in
   the 3D viewer and show a set as a virtual binder. This page loads no pack game, shop or Battle code. */
// v31: the drawn card sprites (sprites.json, 2.4 MB) are only for the 3D viewer's cards that have no scan, so the Binder page
// fetches them the first time the viewer opens instead of on every load.
let sprAsked = false;
function wantSprites(){ if (sprAsked) return; sprAsked = true;
  fetch('sprites.json').then(r => r.ok ? r.json() : null).then(j => { if (!j) return; SPR = j; if (view.name === 'view') render(); }).catch(() => {}); }
addEventListener('hashchange', () => { if (view.name === 'view') wantSprites(); });
start();
try { if (sessionStorage.getItem('ppb-open-rankings')){ sessionStorage.removeItem('ppb-open-rankings'); setTimeout(openRankings, 0); } } catch {}   // Store rankings, pressed on the Packs or Battle page (v157)
if (/^#(view$|card-)/.test(location.hash)) wantSprites();
