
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
