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
