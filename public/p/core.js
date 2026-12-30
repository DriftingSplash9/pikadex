/* built by tools/pages/build.mjs from pages/core.js: edit that, not this file */
/* Pikadex: the shared core of all three pages (v31, 12 Dec 2026). It holds the header, saving, card maths, the
   collection screens and the small game state the screens read (vstate, vb, fp, op). The pack game itself is pages/packs.js,
   Battle is public/battle.js. PAGE says which page this is (the <html data-page> the build writes). */
const PAGE = document.documentElement.dataset.page || 'binder';
// v63 (audit 7): the hashes now come from the page itself (<html data-v=>,
// written by build.mjs), so a price or data change no longer changes core.js (95 KB) as well. sets.json is served to the pages as
// 8 parts (/sets/c0.json ... c7.json, each set always in the same part), so a change to one set re-downloads one part, not 900 KB.
// types: /cardtypes.json (v57, tools/build-types.mjs); cosmos: /p/cosmos.js, the Multiverse (loaded on demand)
const DATA_V = (() => { const o = {sets: [], setinfo: '', cosmos: '', types: ''};
  for (const kv of (document.documentElement.dataset.v || '').split(';')){ const i = kv.indexOf('='); if (i < 1) continue; const k = kv.slice(0, i), v = kv.slice(i + 1); o[k] = k === 'sets' ? v.split(',').filter(Boolean) : v; }
  return o; })();
// v53: the phone version (html.lite, set by public/see.js): no 3D viewer screen, Multiverse or Price history
const LITE = document.documentElement.classList.contains('lite');
// which page each view lives on, and that page's address
const PAGE_URL = {binder: '/', packs: '/packs', battle: '/battle'};
const pageOfView = name => ['game', 'shop', 'vbinder'].includes(name) ? 'packs' : name === 'battle' ? 'battle'
  : name === 'view' && PAGE === 'packs' ? 'packs' : name === 'set' && PAGE === 'packs' ? 'packs' : 'binder';
const FIN_LABEL = {R:'Reg',H:'Holo',RH:'Rev',PB:'Poké Ball',MB:'Master Ball',ES:'Energy',FB:'Friend Ball',LB:'Love Ball',QB:'Quick Ball',DB:'Dusk Ball',TR:'Rocket','1st':'1st Ed'};
const FIN_NAME = {R:'Regular', RH:'Reverse holo', '1st':'1st Edition'};
const EXTRA = ['PB','MB','ES','FB','LB','QB','DB','TR','1st'];
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let hideVals = false;
// v13: one switch in the header shows every money() amount in US$ (as stored) or CA$ at the Bank of Canada's daily rate (FXR).
let CUR = 'USD', FXR = null, FXD = '';
const inCad = () => CUR === 'CAD' && FXR > 0;
const curName = () => inCad() ? 'CA$' : 'US$';
// v56: one formatter, made once. toLocaleString with options builds a new one on every call, which was 0.6 s of a
// 295-card set page on a slow phone. Same output.
const NF2 = new Intl.NumberFormat('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const money = v => v == null ? '–' : hideVals ? (inCad() ? 'CA$ ••' : '$ ••') : inCad() ? 'CA$' + NF2.format(v * FXR) : '$' + NF2.format(v);
// v10.6: prices are shown in US dollars. sets.json was built in CAD at 1.43 per US dollar, so it's converted back on load;
// Shop prices are real Canadian prices, shown as CA$ and converted at the same rate for totals.
const FX = PXC.FX;
const cad = v => v == null ? '–' : hideVals ? 'CA$ ••' : 'CA$' + v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
// v30: an entry's latest daily TCGplayer price from the price watch wins; boxes, packs and tins fall back to their price when added
function bMarket(b){ const w = pxwOf(b); if (w && w.now != null) return w.now; if (b.kind === 'sealed') return b.addUsd ?? null; const c = SETS[b.set] && cardOf(b.set, b.num); const v = c ? priceOf(c, b.finish || 'R') : null; return v ?? (b.market != null ? +(b.market / FX).toFixed(2) : null); }
function bCost(b){ return b.shopPrice != null ? b.shopPrice / (FXR || FX) : (bMarket(b) ?? 0); }
const pct = (a,b) => b ? Math.round(a / b * 100) : 0;

let SETS = {}, ORDER = [], META = '';
const owned = {};       // code -> {c:{num:{R,H,...}}, p:{num:1}}
let buy = [];           // [{id,...}]
let db = null, view = {name:'overview', set:null}, filter = 'all', cardq = '', showN = 400;
// v32.2: a rarity (or, with no rarity list, a price band) picked in the set page's Pika-dex panel; {code, key} or null
let rarPick = null;
// v33 accounts: who is signed in (the Worker puts window.PPB_ME = {id, name, role} in every page). Browser storage is kept apart
// per person on a shared device
const ME = window.PPB_ME || {id:'owner', name:'', role:'admin'};
const LSK = k => { const u = (window.PPB_ME || {}).id; return u && u !== 'owner' ? 'u.' + u + '.' + k : k; };
const prefs = (() => { try { return JSON.parse(localStorage.getItem(LSK('ppb-prefs')) || '{}'); } catch { return {}; } })();
const savePrefs = () => { try { localStorage.setItem(LSK('ppb-prefs'), JSON.stringify(prefs)); } catch {} };
// the sign-in page offers the names that signed in on this device (newest first), so nobody's name is listed on the open page
(() => { if (!ME.name) return; try { const L = JSON.parse(localStorage.getItem('ppb-who') || '[]'); const n = [ME.name, ...(Array.isArray(L) ? L : []).filter(x => String(x).toLowerCase() !== ME.name.toLowerCase())].slice(0, 8);
  localStorage.setItem('ppb-who', JSON.stringify(n)); } catch {} })();
(() => { const n = document.getElementById('mnname'); if (n && ME.name) n.textContent = ME.name; const a = document.getElementById('mnsub'); if (a) a.textContent = ME.role === 'admin' ? 'Accounts and invites' : ME.name ? 'My account' : 'Name and passphrase'; })();
// v29.2: The ˄ button at the end of the
// header tucks it away and leaves a small paper clip at the top of the window; tap the clip to bring the header back. Remembered.
const hdrMin = on => { document.documentElement.classList.toggle('hdr-min', on); prefs.hdrMin = on; savePrefs(); };
document.documentElement.classList.toggle('hdr-min', !!prefs.hdrMin);
document.getElementById('hdrmin').addEventListener('click', e => { e.stopPropagation(); if (typeof menu === 'function') try { menu(false); } catch(_){} hdrMin(true); });
document.getElementById('hdrpeek').addEventListener('click', () => hdrMin(false));
// v29.3: A round button at the bottom right, shown once you scroll down
{ const tt = document.getElementById('totop'), show = () => tt.classList.toggle('on', scrollY > 400);
  addEventListener('scroll', show, {passive: true}); addEventListener('hashchange', () => setTimeout(show, 50)); show();
  tt.addEventListener('click', () => scrollTo({top: 0, behavior: (window.PPB_still ? window.PPB_still() : matchMedia('(prefers-reduced-motion: reduce)').matches) ? 'auto' : 'smooth'})); }
hideVals = !!prefs.hide; $('#hidevals').setAttribute('aria-pressed', String(hideVals));
// v22.5: A CA$ setting saved before this is reset once; a CA$ tap after it sticks.
if (prefs.cur === 'CAD' && prefs.curUS1) CUR = 'CAD'; else if (!prefs.curUS1){ prefs.curUS1 = 1; prefs.cur = 'USD'; } if (prefs.fx && prefs.fx.rate > 0){ FXR = prefs.fx.rate; FXD = prefs.fx.date || ''; }
function curButtons(){ for (const b of document.querySelectorAll('[data-cur]')) b.setAttribute('aria-pressed', String(b.dataset.cur === CUR)); }
curButtons();
const photos = {};      // "CODE-num" -> {asset, finish}
let assets = null, sampler = null;

// v91: the words are for screen readers (and shown when something is wrong); the three lights beside the name show the same thing
function status(t, warn){ const el = $('#status'); el.textContent = t; el.classList.toggle('warn', !!warn); $('header.top').dataset.save = warn ? 'bad' : /^(Saving|Loading)/.test(t) ? 'busy' : 'ok'; }

/* ---------- card maths ---------- */
// Sets where every card is printed holo/foil (no non-holo Regular print exists)
const ALL_HOLO_SETS = new Set(['30C','30CC','CEL','SHFSV','HIFSV','CRZGG','BRSTG','ASRTG','LORTG','SITTG','GENRC','LTRRC','SWSHP']);
// Eras where every regular 'Rare' card is guaranteed holo (Scarlet & Violet onward)
const SV_HOLO_RARE_ERAS = new Set(['Mega Evolution','Scarlet & Violet']);
const HOLO_RAR_RX = /holo|double rare|ultra|illustration|hyper|secret|rainbow|shiny|ace spec|rare ace|radiant|amazing|shining|prism|break|prime|legend|pikachu rare|futuristic|rgb rare|black white|mega_attack|promo/i;
const HOLO_NAME_RX = /\b(ex|gx|v|vmax|vstar|break|lv\.?\s*x|prime|legend|prism star|radiant|shining)\b|[★◇]/i;
function cardRarOf(code, num){
  const m = code && typeof setInfoMemo !== 'undefined' && setInfoMemo[code];
  if (m && m.rar && m.rar[num]) return m.rar[num];
  const r = code && typeof relFile !== 'undefined' && relFile && relFile[code];
  return (r && r.rar && r.rar[num]) || '';
}
function isHoloBase(c, code){
  if (!c) return false;
  if (c.fm) return !(c.fm & 1) && !!(c.fm & 2);
  if (code && ALL_HOLO_SETS.has(code)) return true;
  const s = code && SETS[code];
  if (s && /^McDonald/.test(s.name)) return false;
  if (c.h != null) return false;
  const rar = code ? cardRarOf(code, c.num) : '';
  if (rar){
    if (HOLO_RAR_RX.test(rar)) return true;
    if (rar === 'Rare' && code && SV_HOLO_RARE_ERAS.has(eraOf(code))) return true;
    if (rar === 'Common' || rar === 'Uncommon' || rar === 'Rare') return false;
  }
  if (s && s.printed && c.num > s.printed) return true;
  if (HOLO_NAME_RX.test(c.name || '')) return true;
  return false;
}
function defaultFinishOf(c, code){ return isHoloBase(c, code) ? 'H' : 'R'; }
function finsOf(c, code){
  if (!c) return ['R'];
  if (c.fm) return [[1, 'R'], [2, 'H'], [4, 'RH'], [8, '1st']].filter(x => c.fm & x[0]).map(x => x[1]);   // v91: the printings the catalogue knows for an old card
  const s = code && SETS[code];
  const f = [];
  if (code && ALL_HOLO_SETS.has(code)) f.push('H');
  else if (c.h != null || (s && /^McDonald/.test(s.name))) f.push('R', 'H');
  else f.push(isHoloBase(c, code) ? 'H' : 'R');
  if (c.rh != null) f.push('RH');
  if (c.x) for (const k of EXTRA) if (k in c.x) f.push(k);
  return f;
}
// Backward-compatible finish list for owned display/totals: keeps any legacy saved finish with count > 0
function finsWithOwned(c, code, h){
  const f = finsOf(c, code);
  if (h) for (const k of Object.keys(h)) if (cnt(h, k) > 0 && !f.includes(k)) f.push(k);
  return f;
}
// v31.2: c.h = a holo's own TCGplayer price where the card also comes non-holo (McDonald's Pikachu); otherwise holo and plain share c.reg
// v179: the rule itself is in public/pxcalc.js, which Price history uses too
function priceOf(c,f){ return PXC.price(c, f); }
/* v31.2: The Worker's price job now keeps the newest TCGplayer market price of every card of
   each set it reads in D1 docs `pxlatest/<set>`; here they replace the snapshot. Cards without one keep the snapshot (c.snap holds
   the old numbers, c.pd the day of the TCGplayer price). */
let pxDocs = [];   // kept: a set added later (v91, Search) gets its prices from here
let PXL = {n: 0, day: '', sets: 0}, META0 = '';
const fmtDay = d => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d || ''); return m ? +m[3] + ' ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m[2] - 1] : String(d || ''); };
function applyLatest(docs){
  let n = 0, day = '', sets = 0;
  for (const d of docs || []){ const s = SETS[d.id], L = d.data && d.data.c; if (!s || !L) continue; sets++;
    for (const c of s.cards){ const p = L[c.num]; if (!p) continue;
      PXC.latest(c, p, d.data.day); n++; }
    if (String(d.data.day || '') > day) day = String(d.data.day); }
  PXL = {n, day, sets};
  META = n ? `Prices: TCGplayer market price (via TCGCSV) for ${n.toLocaleString('en-US')} cards in ${sets} set${sets === 1 ? '' : 's'}, newest ${fmtDay(day)} ${day.slice(0, 4)}; other cards: ${META0.replace(/^Prices: |, stored in US dollars\.$/g, '')}. All in US dollars.` : META0;
  return n;
}
async function loadLatest(){
  try { const r = await fetch('/api/c/pxlatest', {credentials:'same-origin', cache:'no-store'}); if (!r.ok) return 0;
    return applyLatest(pxDocs = (await r.json()).docs || []); } catch { return 0; }
}
function have(code,num){ return (owned[code] && owned[code].c && owned[code].c[num]) || {}; }
function cnt(h,f){ return +h[f] || 0; }
function stats(code, hv){
  const s = SETS[code], P = s.printed; let main=0,nmain=0,full=0,master=0,nmaster=0,costFull=0,costMaster=0,value=0,copies=0;
  for (const c of s.cards){
    const h = (hv || have)(code,c.num), print = cnt(h,'R') + cnt(h,'H'), any = Object.values(h).some(v => v > 0);
    if (c.num <= P){ nmain++; if (any) main++; }
    if (any) full++; else costFull += c.reg || 0;
    nmaster++; if (print > 0) master++; else costMaster += c.reg || 0;
    const validFins = finsOf(c, code);
    for (const f of finsWithOwned(c, code, h)){
      const n = cnt(h,f); copies += n; value += n * (priceOf(c,f) || 0);
      if (f === 'R' || f === 'H' || !validFins.includes(f)) continue;
      nmaster++; if (n > 0) master++; else costMaster += priceOf(c,f) || 0;
    }
  }
  const out = {main,nmain,full,nfull:s.cards.length,master,nmaster,costFull,costMaster,value,copies};
  const sub = JOINED[code]; if (sub && SETS[sub]){ const x = stats(sub, hv); for (const k in out) out[k] += x[k]; }
  return out;
}

/* ---------- saving ---------- */
// v78: each tap is saved as a change ("Regular of card 5: +1"), not as the whole set, so a phone and a computer adding cards at the
// same time both count. A change is first kept on this device (one localStorage entry per batch) and removed only when the server
// has said yes; a failed save is tried again, and one cut off by leaving the page is sent by the next page. Each batch has an id the
// server remembers, so sending it twice counts once.
const pend = {}, sending = {}; let timer = null, retryT = null, fails = 0;
const OB = LSK('ppb-ob.');
const obKeep = b => { try { localStorage.setItem(OB + b.id, JSON.stringify({id: b.id, code: b.code, d: b.d, sealed: !!b.sealed, at: Date.now()})); } catch {} };
const obDrop = b => { try { localStorage.removeItem(OB + b.id); } catch {} };
(() => { try { for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (!k.startsWith(OB)) continue;
  const b = JSON.parse(localStorage.getItem(k)); if (!b || !b.code || !b.d || !(b.sealed || Date.now() - b.at > 15000)) continue;   // a fresh open one belongs to another tab
  b.sealed = true; (pend[b.code] || (pend[b.code] = [])).push(b); } } catch {} })();
function addCounts(c, d){   // puts a batch of changes on top of a set's counts
  for (const num in d) for (const f in d[num]){ const h = c[num] || (c[num] = {}); h[f] = Math.max(0, cnt(h, f) + d[num][f]); if (!h[f]) delete h[f]; if (!Object.keys(h).length) delete c[num]; }
  return c;
}
const countsKey = c => JSON.stringify(Object.keys(c || {}).map(n => [n, Object.entries(c[n]).filter(x => x[1]).sort()]).filter(x => x[1].length));
function queueChange(code, num, f, d){
  const L = pend[code] || (pend[code] = []); let b = L[L.length - 1];
  if (!b || b.sealed) L.push(b = {id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), code, d: {}});
  const h = b.d[num] || (b.d[num] = {}); h[f] = (h[f] || 0) + d;
  if (!h[f]) delete h[f]; if (!Object.keys(h).length) delete b.d[num];
  obKeep(b); clearTimeout(timer); timer = setTimeout(flush, 700); status('Saving…');
}
function flush(){
  if (!db){ status('Not saved yet: your collection store isn’t reachable. The change is kept on this device.', true); return; }
  clearTimeout(timer); clearTimeout(retryT); retryT = null;
  for (const code in pend){ for (const b of pend[code]) if (!b.sealed){ b.sealed = true; obKeep(b); } sendNext(code); }
}
function sendNext(code){
  const L = pend[code], b = L && L[0]; if (!b){ delete pend[code]; return; }
  if (sending[code] || !b.sealed) return;
  const done = () => { obDrop(b); L.shift(); if (!L.length) delete pend[code]; };
  if (!Object.keys(b.d).length){ done(); if (!Object.keys(pend).length) status('Up to date'); return sendNext(code); }
  sending[code] = true;
  db.addCounts(code, {id: b.id, d: b.d}, done).then(() => { sending[code] = false; fails = 0;
    if (!Object.keys(pend).length) status('Saved ' + new Date().toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})); sendNext(code); }, e => {
    sending[code] = false; b.tried = true;
    if (e && /^(http_400|http_404|quota_exceeded)$/.test(e.code)){ L.shift(); if (!L.length) delete pend[code];   // refused for good: the rest goes on; this one stays on the device
      status('Couldn’t save one change. Reload the page and check that card.', true); return sendNext(code); }
    status('Not saved yet. Your changes are kept on this device and will be sent when the connection is back.', true);
    if (!retryT) retryT = setTimeout(flush, Math.min(60000, 3000 * 2 ** fails++));
  });
}
addEventListener('online', () => { fails = 0; if (Object.keys(pend).length) flush(); });
addEventListener('pagehide', () => { if (Object.keys(pend).length) flush(); });
document.addEventListener('visibilitychange', () => { if (Object.keys(pend).length) flush(); });
function bump(code,num,f,d){
  if (SETS[code] && SETS[code].temp) trackSet(code);
  const o = owned[code] || (owned[code] = {c:{}, p:{}});
  const h = o.c[num] || (o.c[num] = {}), was = cnt(h,f);
  h[f] = Math.max(0, was + d); d = h[f] - was;
  if (!h[f]) delete h[f];
  if (!Object.keys(h).length) delete o.c[num];
  if (o.p) delete o.p[num];
  if (d) queueChange(code, num, f, d);
  (prefs.lastEdit || (prefs.lastEdit = {}))[code] = num; savePrefs();
}

// v78: long explanations sit behind "? How this works", so a page starts with what's on it. Stays open while the page redraws.
const helpOpen = new Set();
const helpQ = (id, ...ps) => `<details class="helpq" data-help="${id}"${helpOpen.has(id) ? ' open' : ''}><summary>? How this works</summary><div>${ps.filter(Boolean).map(p => `<p>${p}</p>`).join('')}</div></details>`;
document.addEventListener('toggle', e => { const d = e.target; if (d.matches && d.matches('details.helpq')) d.open ? helpOpen.add(d.dataset.help) : helpOpen.delete(d.dataset.help); }, true);
let ownedReady = false;   // the saved collection has arrived (an empty binder is really empty)

/* ---------- buy list ---------- */
function buyKey(code,num){ return code + '-' + num; }
function inBuy(code,num){ return buy.find(b => b.set === code && b.num === num); }
function buyDoc(code, num, fin){ const c = cardOf(code, num);
  return {set:code,num,name:c.name,phase:'Wishlist',market:c.reg != null ? +(c.reg * FX).toFixed(2) : null,shopPrice:null,shop:'',stock:'',rarity:'',got:false,finish:fin || 'R',addUsd:(fin ? priceOf(c, fin) : c.reg) ?? null,added:new Date().toISOString()}; }
// v180: every way off the Want list goes through here, because an item's target price goes with it
const wantOff = async b => { if (b.target > 0 && !b.got && !confirm(`Take ${b.name} off your Want list? Its target price goes too.`)) return; await db.doc('buylist/' + b.id).delete(); };
async function toggleWant(code,num,fin){
  if (!db) return status('The Want list needs your collection store, which isn’t reachable here.', true);
  const ex = inBuy(code,num);
  try { if (ex) await wantOff(ex); else await db.doc('buylist/' + buyKey(code,num)).set(buyDoc(code, num, fin)); }
  catch { status('Couldn’t update the Want list. Try again.', true); }
}
/* v173: every missing card of a set on the Want list in one tap. Missing = no copy in any finish; `goal` main leaves the secret rares out.
   One request saves them all, and the server skips a card that is already on the list. What was added is remembered until this tab
   closes, so Undo takes off exactly those cards, but not one ticked as Got or added again since. */
let buyReady = false, wmBusy = '', wmLast = (() => { try { return JSON.parse(sessionStorage.getItem(LSK('ppb-wm')) || 'null'); } catch { return null; } })();
const wmKeep = v => { wmLast = v; try { v ? sessionStorage.setItem(LSK('ppb-wm'), JSON.stringify(v)) : sessionStorage.removeItem(LSK('ppb-wm')); } catch {} };
function wantMissing(code, goal){
  const out = []; for (const k of [code, JOINED[code]]){ const s = SETS[k]; if (!s) continue;
    for (const c of s.cards) if ((goal !== 'main' || c.num <= s.printed) && !Object.values(have(k, c.num)).some(v => v > 0)) out.push({code: k, c}); }
  return out;
}
function wantMissHtml(code, goal){
  if (PAGE !== 'binder' || !ownedReady || !buyReady || SETS[code].partial) return '';
  const on = new Set(buy.map(b => b.set + '|' + +b.num)), miss = wantMissing(code, goal), todo = miss.filter(x => !on.has(x.code + '|' + x.c.num)), id = code + '|' + goal, L = wmLast && wmLast.id === id ? wmLast : null;
  if (!miss.length && !L) return '';
  const cards = n => `${n} missing card${n === 1 ? '' : 's'}`;
  return `<div class="wm" data-wmbox="${esc(id)}">${wmBusy === id ? '<span class="wm-say">Saving…</span>' : (L ? `<span class="wm-say">Added ${L.ids.length} to your Want list.</span><button type="button" class="want" data-wmundo>Undo</button>` : '')
    + (todo.length ? `<button type="button" class="want" data-wantall="${esc(id)}">+ Add ${todo.length < miss.length ? 'the other ' : todo.length > 1 ? 'all ' : 'the '}${cards(todo.length)} to Want list</button>` : L ? '' : `<a class="wm-say" href="/#buy">★ ${miss.length === 1 ? 'The missing card is' : `All ${cards(miss.length)} are`} on your Want list</a>`)}</div>`;
}
const wmDraw = id => { for (const e of document.querySelectorAll('[data-wmbox]')) if (e.dataset.wmbox === id) e.outerHTML = wantMissHtml(...id.split('|')); };
async function wantAll(id){
  if (!db || wmBusy) return; const [code, goal] = id.split('|');
  const add = wantMissing(code, goal).filter(x => !inBuy(x.code, x.c.num)).map(({code: k, c}) => { const f = defaultFinishOf(c, k), p = priceOf(c, f); return {set: k, num: c.num, name: c.name, finish: f, addUsd: p ?? null, market: p != null ? +(p * FX).toFixed(2) : null}; });
  if (!add.length) return; wmBusy = id; wmDraw(id);
  try { const r = await db.buyBatch({add}); wmBusy = ''; wmKeep(r.ids.length ? {id, ids: r.ids, added: r.added} : null);
    status(`Added ${r.ids.length} card${r.ids.length === 1 ? '' : 's'} to your Want list.`); }
  catch { wmBusy = ''; status('Couldn’t add them to the Want list. Try again.', true); }
  if (['set', 'closest'].includes(view.name)){ wmDraw(id); [...document.querySelectorAll('[data-wmbox]')].find(e => e.dataset.wmbox === id)?.querySelector('button')?.focus({preventScroll: true}); }
}
async function wantUndo(){
  const L = wmLast; if (!db || !L || wmBusy) return; wmBusy = L.id; wmDraw(L.id);
  try { const r = await db.buyBatch({del: L.ids, added: L.added}); wmBusy = ''; wmKeep(null); status(`Took ${r.ids.length} card${r.ids.length === 1 ? '' : 's'} off your Want list.`); }
  catch { wmBusy = ''; status('Couldn’t undo that. Try again.', true); }
  if (['set', 'closest'].includes(view.name)){ wmDraw(L.id); [...document.querySelectorAll('[data-wmbox]')].find(e => e.dataset.wmbox === L.id)?.querySelector('button')?.focus({preventScroll: true}); }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-wantall]'); if (b) wantAll(b.dataset.wantall); else if (e.target.closest('[data-wmundo]')) wantUndo(); });
async function toggleGot(id){
  const b = buy.find(x => x.id === id); if (!b || !db) return;
  const got = !b.got;
  try { await db.doc('buylist/' + id).update({got}); if (b.kind !== 'sealed' && SETS[b.set]) { bump(b.set, b.num, b.finish || 'R', got ? 1 : -1); } }
  catch { status('Couldn’t update that card. Try again.', true); }
}
/* v30.
   Sealed products (booster boxes, ETBs, bundles, tins, blisters, packs, collections) are picked from TCGCSV's list for a set,
   through our own /api/px/groups and /api/px/sealed. The watch numbers come from /api/prices/watch (worker.js pxWatch), read at
   most every 15 minutes while the Buy list or Overview is open. The Price history page shows the same watch with charts. */
let pxw = null, pxwAt = 0, pxwIds = '';
const pxwOf = b => pxw && pxw.items && pxw.items[b.id] || null;
async function loadWatch(){
  const ids = buy.map(b => b.id).sort().join(','); if (ids === pxwIds && Date.now() - pxwAt < 15 * 60e3) return;
  pxwIds = ids; pxwAt = Date.now();
  try { const r = await fetch('/api/prices/watch', {credentials:'same-origin', cache:'no-store'}); if (!r.ok) return; pxw = await r.json();
    if (view.name === 'buy' || view.name === 'overview') render(); } catch {}
}
const SEALED_KIND = n => /booster box case|case\b/i.test(n) ? 'Case' : /elite trainer box/i.test(n) ? 'ETB' : /booster box|display/i.test(n) ? 'Booster box' : /bundle/i.test(n) ? 'Bundle' : /tin/i.test(n) ? 'Tin' : /blister/i.test(n) ? 'Blister' : /booster pack|\bpack\b/i.test(n) ? 'Pack' : /collection|box/i.test(n) ? 'Collection' : 'Sealed';
let sp = {open:false, groups:null, g:null, items:null, q:'', kind:'', busy:false, err:''};
async function spGet(u){ const r = await fetch(u, {credentials:'same-origin'}); if (!r.ok) throw new Error('http ' + r.status); return r.json(); }
async function spOpen(){
  sp.open = !sp.open; sp.err = ''; renderBuy(); if (!sp.open || sp.groups) return;
  try { sp.groups = (await spGet('/api/px/groups')).groups; sp.g = prefs.spG && sp.groups.some(g => g.id === prefs.spG) ? prefs.spG : (sp.groups[0] || {}).id; await spLoad(); }
  catch { sp.err = 'Couldn’t load the list of sets. Try again in a moment.'; renderBuy(); }
}
async function spLoad(){
  sp.items = null; sp.busy = true; renderBuy();
  try { const j = await spGet('/api/px/sealed?g=' + encodeURIComponent(sp.g)); if (j.g === +sp.g) sp.items = j.items; }
  catch { sp.err = 'Couldn’t load that set’s sealed products. Try again in a moment.'; }
  sp.busy = false; renderBuy();
}
async function spAdd(pid){
  if (!db) return status('The Want list needs your collection store, which isn’t reachable here.', true);
  const it = (sp.items || []).find(x => x.pid === pid), g = (sp.groups || []).find(x => x.id === +sp.g); if (!it || !g) return;
  const id = 't-' + pid, ex = buy.find(b => b.id === id);
  try { if (ex) await wantOff(ex);
    else await db.doc('buylist/' + id).set({kind:'sealed', pid, group:g.id, gname:g.name, name:it.name, img:it.img || '', phase:'Wishlist', addUsd:it.usd, target:null, got:false, added:new Date().toISOString()}); }
  catch { status('Couldn’t update the Want list. Try again.', true); }
}
// v100: TCGplayer's product pictures come through this site too (/api/tcgimg): the page only shows pictures from its own address
const tcgImg = u => { const m = String(u || '').match(/^https:\/\/tcgplayer-cdn\.tcgplayer\.com\/product\/(\d{1,9})_/); return m ? '/api/tcgimg?i=' + m[1] : ''; };
function spHtml(){
  if (!sp.open) return '';
  if (sp.err && !sp.groups) return `<div class="sp"><p class="sub">${esc(sp.err)}</p></div>`;
  if (!sp.groups) return '<div class="sp"><p class="sub">Loading the sets…</p></div>';
  const q = sp.q.toLowerCase(), kinds = ['', 'Booster box', 'ETB', 'Bundle', 'Tin', 'Collection', 'Blister', 'Pack', 'Case'];
  const list = (sp.items || []).filter(x => (!q || x.name.toLowerCase().includes(q)) && (!sp.kind || SEALED_KIND(x.name) === sp.kind));
  return `<div class="sp">
    <div class="sp-bar"><label class="sp-f"><span>Set</span><select id="spg">${sp.groups.map(g => `<option value="${g.id}"${g.id === +sp.g ? ' selected' : ''}>${esc(g.name)}${g.date ? ' · ' + esc(g.date.slice(0,4)) : ''}</option>`).join('')}</select></label>
      <label class="sp-f"><span>Kind</span><select id="spk">${kinds.map(k => `<option value="${esc(k)}"${k === sp.kind ? ' selected' : ''}>${k || 'Everything'}</option>`).join('')}</select></label>
      <label class="sp-f sp-q"><span>Find</span><input id="spq" type="search" placeholder="Elite Trainer Box, tin, bundle…" value="${esc(sp.q)}"></label></div>
    ${sp.err ? `<p class="sub">${esc(sp.err)}</p>` : ''}
    ${sp.busy ? '<p class="sub">Loading…</p>' : !sp.items ? '' : !list.length ? '<p class="sub">No sealed products match in this set.</p>' : `<div class="sp-grid">${list.map(x => { const on = buy.some(b => b.id === 't-' + x.pid);
      return `<div class="sp-it${on ? ' on' : ''}">${tcgImg(x.img) ? `<img src="${esc(tcgImg(x.img))}" alt="" loading="lazy" data-err="hide">` : '<span class="sp-noimg">📦</span>'}<div class="sp-tx"><b>${esc(x.name)}</b><span class="sub">${esc(SEALED_KIND(x.name))} · ${x.usd != null ? 'market ' + money(x.usd) : 'no market price'}</span></div><button class="btn sp-add" data-spadd="${x.pid}" aria-pressed="${on}">${on ? '★ On list' : '+ Add'}</button></div>`; }).join('')}</div>`}
    <p class="sub sp-note">Prices are TCGplayer market prices (US$, from TCGCSV), read once a day. Promo-only boxes may sit under the set they came with or under a “Promo” set.</p></div>`;
}

/* ---------- rendering ---------- */
function numLabel(s,c){ if (c && c.lbl) return c.lbl; if (s.nopad) return c.num + '/' + s.printed; /* v91: older cards print 63/102, not 063/102 */ /* v28: RGB Mew's R/RGB, G/RGB, B/RGB */ if (s.pre){ const P = n => s.pre + String(n).padStart(s.pad || 0, '0'); return s.promo ? P(c.num) : P(c.num) + '/' + P(s.printed); } /* v56.2: a promo shows SWSH223, no total */ const w = String(s.printed).length < 3 ? 3 : String(s.printed).length; return String(c.num).padStart(w,'0') + '/' + String(s.printed).padStart(w,'0'); }

const ERAS = [
  ['Mega Evolution', ['MEP','MEG','PFL','ASC','POR','CRI','DLR','PBL','30C','30CC']],
  ['Scarlet & Violet', ['SVI','PAL','OBF','MEW','PAR','PAF','TEF','TWM','SFA','SCR','SSP','PRE','JTG','DRI','WHT','BLK']],
  ['Sword & Shield', ['SWSHP','SSH','RCL','DAA','VIV','SHF','SHFSV','BST','CRE','EVS','CEL','FST','BRS','BRSTG','ASR','ASRTG','PGO','LOR','LORTG','SIT','SITTG','CRZ','CRZGG']],
  ['Sun & Moon', ['SUM','GRI','BUS','SLG','CIN','UPR','FLI','CES','DRM','LOT','TEU','DET','UNB','UNM','HIF','HIFSV','CEC']],
  ['XY', ['XY','FLF','FFI','PHF','PRC','DCR','ROS','AOR','BKT','BKP','GEN','GENRC','FCO','STS','EVO','LAL']],
  ['Black & White', ['BLW','EPO','NVI','NXD','DEX','DRX','DRV','BCR','PLS','PLF','PLB','LTR','LTRRC']],
  ['Classic', ['BS','JU','FO','B2','TR','G1','G2']],
  ["McDonald's", []],
  ['Japanese', []],
  ['Other', []],
];
function eraOf(k){
  const s = SETS[k];
  if (s.era) return s.era;
  if (/^McDonald/.test(s.name)) return "McDonald's";
  if (/^Japanese /.test(s.name)) return 'Japanese';
  const e = ERAS.find(([, ks]) => ks.includes(k));
  return e ? e[0] : 'Other';
}
// v77: the sets just before and after this one, by release (the numbered eras run on from each other; McDonald's, Japanese and Other keep to themselves)
function setNeighbours(code, virt){
  const era = eraOf(code), dated = ERAS.some(([, ks]) => ks.includes(code));
  const all = dated ? ERAS.slice().reverse().flatMap(([, ks]) => ks) : ORDER.filter(k => eraOf(k) === era && !ERAS.some(([, ks]) => ks.includes(k)));
  const list = all.filter(k => k === code || (SETS[k] && (virt ? gameSet(k) && !joinedAway(k) : realShown(k)))), i = list.indexOf(code);
  return [list[i - 1], list[i + 1]];
}
function setNav(code, virt){
  const [a, b] = setNeighbours(code, virt), btn = (k, dir) => k ? `<button type="button" class="setnav-b" data-set="${esc(k)}" aria-label="${dir < 0 ? 'Previous' : 'Next'} set: ${esc(SETS[k].name)}" title="${esc(SETS[k].name)}">${dir < 0 ? '<span aria-hidden="true">‹</span>' : ''}<span class="sn">${esc(SETS[k].name)}</span>${dir > 0 ? '<span aria-hidden="true">›</span>' : ''}</button>` : '';
  return a || b ? `<nav class="setnav" aria-label="Sets by release">${btn(a, -1)}${btn(b, 1)}</nav>` : '';
}
function relRank(k){ for (const [, ks] of ERAS){ const i = ks.indexOf(k); if (i >= 0) return i; } return -1; }
function setValue(k){ return SETS[k].cards.reduce((n,c) => n + (c.reg || 0), 0); }
document.addEventListener('toggle', e => { const d = e.target; if (!d.dataset || !d.dataset.era || !$('#setq') || $('#setq').value.trim()) return; (prefs.eras || (prefs.eras = {}))[d.dataset.era] = d.open; savePrefs(); }, true);
// v29: a PSA 10 in the binder counts as holding that card and finish; v34: a slab of any grade does
const vbHave = (code, num) => { const h = (vb[code] && vb[code].c && vb[code].c[num]) || {}, t = (vstate.slabs || []).filter(sl => sl.code === code && +sl.num === +num);
  if (!t.length) return h; const o = {...h}; t.forEach(sl => { o[sl.f] = (+o[sl.f] || 0) + 1; }); return o; };
// v52: every
// copy counts, so 3 raw copies and a slab is ×4 on the set page too, not ×3. The best slab of a card rides along when you open it.
const vbRawN = (code, num, f) => +(((vb[code] && vb[code].c && vb[code].c[num]) || {})[f]) || 0;
const vbBestSlab = (code, num, f) => (vstate.slabs || []).filter(sl => sl.code === code && +sl.num === +num && sl.f === f)
  .sort((a, b) => ((b.grade ?? 10) - (a.grade ?? 10)) || ((+b.v || 0) - (+a.v || 0)))[0] || null;
/* v91: The set
   list is the Cards page now, on every size of screen. renderSetList() refreshes it when it is on screen. */
let CAT = null, catP = null;
// public/catalog.json (tools/build-catalog.py): every English set with its symbol, and the cards of the sets that aren't in sets.json
function catLoad(){
  return catP || (catP = fetch('/catalog.json?v=' + DATA_V.catalog, {credentials:'same-origin'}).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(j => {
    const byK = {}, byId = {}; for (const e of j.sets){ e.code = e.k || 't.' + e.id; byId[e.id] = e; if (e.k) byK[e.k] = e; }
    return CAT = {...j, byK, byId}; }).catch(e => { catP = null; throw e; }));
}
// a set's symbol as printed on its cards, or its letters where the cards have none
function catSym(k, e){
  e = e || (CAT && (CAT.byK[k] || CAT.byId[String(k).replace(/^t\./, '')])) || null;
  if (e && e.s != null) return `<span class="ssym" aria-hidden="true" style="background-image:url(/symbols.webp?v=${DATA_V.symbols});background-size:${CAT.cols * 100}% ${CAT.rows * 100}%;background-position:${e.s % CAT.cols / (CAT.cols - 1) * 100}% ${Math.floor(e.s / CAT.cols) / (CAT.rows - 1) * 100}%"></span>`;
  return `<span class="ssym txt" aria-hidden="true">${esc(String((e && e.a) || k || '–').replace(/^tj?\./, '').slice(0, 5))}</span>`;
}
// what the Search page is showing (pages/find.js); here because a search can arrive in the address
const fsS = {kind: 'card', q: '', num: '', set: '', era: '', type: '', order: 'old', n: 0, go: 0};
function renderSets(){
  if (!$('#setlist')){ const so = prefs.sort || 'num';
    $('#main').innerHTML = `<h1>Sets</h1><div class="ss-bar"><input id="setq" type="search" placeholder="Find a set" aria-label="Find a set"><select id="setsort" aria-label="Sort sets">${[['num', 'Newest first'], ['pct', 'Most complete'], ['name', 'Name'], ['value', 'Set value, highest first'], ['cost', 'Cheapest to finish'], ['owned', 'Most cards owned']].map(([v, t]) => `<option value="${v}"${v === so ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
      <ul class="setlist" id="setlist"></ul><button type="button" class="side-rank" data-rank title="How the real stores compare on price, wins and stock"><span class="sr-trophy">${SIDE_TROPHY}</span><span class="sr-txt"><b>Store Rankings</b><small>Real store prices, ranked</small></span><span class="sr-go" aria-hidden="true">›</span></button>`; }
  renderSetList();
  catLoad().then(() => { if (view.name === 'sets') renderSetList(); }).catch(() => {});   // the set symbols
}
function renderSetList(){
  if (!$('#setlist') || !$('#setq')) return;
  const q = $('#setq').value.trim().toLowerCase(), sort = $('#setsort').value;
  const rows = ORDER.filter(k => realShown(k) && (!q || SETS[k].name.toLowerCase().includes(q) || k.toLowerCase() === q)).map(k => ({k, st: stats(k)}));
  // v15: "set number" = release order (each era's list below runs oldest to newest), "set value" = every card in the set at its regular price
  // v29.1: the list's percent counts the full set, secret rares above the set number included, not just the main set
  const by = {pct:(a,b) => b.st.full/(b.st.nfull || 1) - a.st.full/(a.st.nfull || 1), name:(a,b) => SETS[a.k].name.localeCompare(SETS[b.k].name), cost:(a,b) => a.st.costFull - b.st.costFull, owned:(a,b) => b.st.copies - a.st.copies,
    num:(a,b) => relRank(b.k) - relRank(a.k) || b.k.localeCompare(a.k), value:(a,b) => setValue(b.k) - setValue(a.k)};
  rows.sort(by[sort] || by.pct);
  const item = ({k,st}) => { const p = !st.nfull ? 0 : st.full >= st.nfull ? 100 : Math.min(99, pct(st.full, st.nfull)), pm = pct(st.main, st.nmain), right = sort === 'value' ? money(setValue(k)) : SETS[k].partial ? 'partial' : p + '%';
    return `<li><button data-set="${esc(k)}">${catSym(k)}<span class="nm">${esc(SETS[k].name)}</span><span class="pc" title="${SETS[k].partial ? 'Partial list' : `${st.full} of ${st.nfull} cards (${p}%) counting secret rares · main set ${pm}%`} · set value ${money(setValue(k))}">${right}</span><span class="mini"><i class="${p>=100?'done':p>=90?'hi':''}" style="width:${p}%;--p:${Math.max(p,1)}"></i></span></button></li>`; };
  if (!rows.length){ $('#setlist').innerHTML = '<li class="empty">No set matches.</li>'; return; }
  const openE = prefs.eras || (prefs.eras = {});
  $('#setlist').innerHTML = ERAS.map(([era]) => {
    const rs = rows.filter(r => eraOf(r.k) === era); if (!rs.length) return '';
    const copies = rs.reduce((n,r) => n + r.st.copies, 0);
    const open = q || openE[era] || (openE[era] === undefined && (copies > 0 || era === ERAS[0][0]));
    return `<li class="era"><details data-era="${esc(era)}"${open ? ' open' : ''}><summary><span class="en">${esc(era)}</span><span class="ec">${rs.length} set${rs.length===1?'':'s'} · ${copies.toLocaleString()} card${copies===1?'':'s'}</span></summary><ul>${rs.map(item).join('')}</ul></details></li>`; }).join('');
}

function bar(lbl, a, b, extra){ const p = pct(a,b); return `<div class="bar"><div class="lbl">${lbl}</div><div class="val"><b>${p}%</b><span class="mono">${a} / ${b}</span></div><div class="track"><i style="width:${p}%"></i></div>${extra||''}</div>`; }

// v15: thumbnails of cards you own glow in the card's own colour (read from the picture once, then remembered);
// secret rares and cards worth US$20 or more glow gold. Missing cards are drawn smaller and dimmer.
const PREMIUM_USD = 20, glowCache = {};
function thumbAttrs(code, c, own){
  if (!own) return 'class="thumb miss"';
  const gold = c.num > SETS[code].printed || (c.reg || 0) >= PREMIUM_USD, k = code + '-' + c.num;
  return `class="thumb own${gold ? ' gold' : ''}" data-gk="${esc(k)}"${!gold && glowCache[k] ? ` style="--glow:${glowCache[k]}"` : ''}`;
}
function glowOf(img){
  const k = img.dataset.gk; if (!k || glowCache[k] || !img.naturalWidth) { if (glowCache[k]) img.style.setProperty('--glow', glowCache[k]); return; }
  try {
    const cv = document.createElement('canvas'); cv.width = cv.height = 12; const x = cv.getContext('2d', {willReadFrequently:true});
    const w = img.naturalWidth, h = img.naturalHeight; x.drawImage(img, w * .1, h * .1, w * .8, h * .7, 0, 0, 12, 12);
    const d = x.getImageData(0, 0, 12, 12).data; let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4){ const R = d[i], G = d[i+1], B = d[i+2], mx = Math.max(R,G,B), mn = Math.min(R,G,B), s = mx ? (mx - mn) / mx : 0;
      if (s < .25 || mx < 50) continue; r += R * s; g += G * s; b += B * s; n += s; }
    let col = 'rgba(255,255,255,.75)';
    if (n){ r /= n * 255; g /= n * 255; b /= n * 255; const mx = Math.max(r,g,b), mn = Math.min(r,g,b), dl = mx - mn; let hu = 0;
      if (dl) hu = mx === r ? ((g - b) / dl) % 6 : mx === g ? (b - r) / dl + 2 : (r - g) / dl + 4;
      col = `hsl(${Math.round((hu * 60 + 360) % 360)} 85% 60%)`; }
    glowCache[k] = col; img.style.setProperty('--glow', col);
  } catch {}
}
document.addEventListener('load', e => { const t = e.target; if (t && t.tagName === 'IMG' && t.classList.contains('own') && !t.classList.contains('gold')) glowOf(t); }, true);
// v15: the set's top stats on a red flip-open handheld "dex" (drawn here in CSS, the site's own drawing)
/* v49:
   when `bar` is given, the set page's toolbar lives on the dex. My cards | Virtual sits in the top strip after the three lights; the left
   half's bottom is a docked control module (filters, search), the right half's bottom one holds the count, Watch sealed, sort and the views. */
const dexRow = (lbl, a, b) => { const p = pct(a, b); return `<div class="dx-row"><div class="dx-rl"><span>${lbl}</span><b>${p}%</b></div><div class="dx-trk" role="progressbar" aria-label="${lbl}" aria-valuenow="${p}" aria-valuemin="0" aria-valuemax="100"><i style="width:${p}%"></i></div><div class="dx-rn">${a} / ${b}</div></div>`; };
const dexRows = st => `${dexRow('Main set', st.main, st.nmain)}${dexRow('Full set + secret rares', st.full, st.nfull)}${dexRow('Master set, every finish', st.master, st.nmaster)}`;
const dexCost = (s, st) => `<div class="dx-lcd dx-cost">${DXLF}<div class="dx-cl">Cost to finish</div><b>${money(st.costFull)}</b><div class="dx-cs">full set (${st.nfull - st.full} card${st.nfull - st.full === 1 ? '' : 's'} to go)</div>
        <div class="dx-two"><div><span>Master set</span><b>${money(st.costMaster)}</b></div><div><span>You own</span><b>${money(st.value)}</b>${st.value && PAGE === 'binder' ? pxtChip(s.code || ORDER.find(k => SETS[k] === s)) : ''}</div></div>
        ${dxNext(s)}${wantMissHtml(s.code || ORDER.find(k => SETS[k] === s), 'full')}</div>`;
function dexDevice(s, st, bar){
  const ctl = bar ? `<div class="dx-ctl dx-mod" role="group" aria-label="Find cards"><span class="dx-btn" aria-hidden="true"></span>
        <div class="dx-deck"><span class="dx-tag" aria-hidden="true">Scan</span>${bar.filters}${bar.q}</div></div>`
    : `<div class="dx-ctl" aria-hidden="true"><span class="dx-btn"></span><span class="dx-pill r"></span><span class="dx-pill b"></span><span class="dx-pad"></span></div>`;
  const low = bar ? `<div class="dx-low dx-mod" role="group" aria-label="Show cards"><div class="dx-deck"><span class="dx-tag" aria-hidden="true">View</span>${bar.count}${bar.print}${bar.sort}${bar.views}</div><span class="dx-yk" aria-hidden="true"></span></div>`
    : `<div class="dx-low" aria-hidden="true"><span class="dx-w"></span><span class="dx-w"></span><span class="dx-yk"></span></div>`;
  return `<div class="dexwrap"><section class="dexdev${bar ? ' has-bar' : ''}" aria-label="${esc(s.name)} progress">
    <div class="dx-half dx-l">
      <div class="dx-top"><span class="dx-lens" aria-hidden="true"></span><span class="dx-led r" aria-hidden="true"></span><span class="dx-led y" aria-hidden="true"></span><span class="dx-led g" aria-hidden="true"></span>${bar ? bar.src : ''}</div>
      <div class="dx-bezel"><span class="dx-dots" aria-hidden="true"><i></i><i></i></span>
        <div class="dx-lcd dx-prog">${DXLF}${dexRows(st)}</div>
        <span class="dx-spk" aria-hidden="true"><i></i><i></i><i></i></span></div>
      ${dxInfo(s, st)}
      ${ctl}
    </div>
    <div class="dx-hinge" aria-hidden="true"></div>
    <div class="dx-half dx-r">
      <div class="dx-dash">
      ${dexCost(s, st)}
      ${dxChase(s)}
      <div class="dx-lcd dx-rar" id="dxrar">${DXLF}${dxRarity(s)}</div>
      </div>
      ${low}
    </div></section></div>`;
}
/* v50: A page's toolbar as a
   one-piece Pikadex console. Same shell, lens, lights and docked module as the set page's dex (v49 CSS), one row wide. */
function dexBar(label, body, cls){
  return `<div class="dexwrap dxcw"><div class="dexdev dxc has-bar"><div class="dx-half dxc-shell"><div class="dxc-top" aria-hidden="true"><span class="dx-lens"></span><span class="dx-led r"></span><span class="dx-led y"></span><span class="dx-led g"></span></div><div class="dx-deck${cls ? ' ' + cls : ''}" role="group" aria-label="${esc(label)}"><span class="dx-tag" aria-hidden="true">${esc(label)}</span>${body}</div></div></div></div>`;
}
/* v62.2: A gold trophy box under the set list. It opens the Store rankings window (stores.js
   listens for 'ppb:rankings'); from the Packs and Battle pages it goes to the Want list, which opens it on arrival (v157). */
const SIDE_TROPHY = `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
  <defs><linearGradient id="srtG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6c2"/><stop offset=".35" stop-color="#ffd34d"/><stop offset=".7" stop-color="#e39a12"/><stop offset="1" stop-color="#b86e05"/></linearGradient>
  <linearGradient id="srtS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset="1" stop-color="#c47d08"/></linearGradient></defs>
  <g fill="none" stroke="url(#srtS)" stroke-width="3.2" stroke-linecap="round"><path d="M17 14 C6 14 6 30 19 31"/><path d="M47 14 C58 14 58 30 45 31"/></g>
  <path d="M16 9 H48 V22 C48 33 41 40 32 40 C23 40 16 33 16 22 Z" fill="url(#srtG)" stroke="#9a5c04" stroke-width="1.4" stroke-linejoin="round"/>
  <path d="M21 12 H25 V22 C25 28 26.5 32 28 34 C24 31 21 27 21 22 Z" fill="#fff" opacity=".55"/>
  <path d="M32 16.5 l2.3 4.7 5.2.8-3.8 3.6.9 5.2-4.6-2.4-4.6 2.4.9-5.2-3.8-3.6 5.2-.8z" fill="#fff4c4" stroke="#9a5c04" stroke-width=".9" stroke-linejoin="round"/>
  <path d="M28 39.5 H36 V46 H28 Z" fill="url(#srtS)" stroke="#9a5c04" stroke-width="1.2"/>
  <path d="M22 46 H42 V51 H22 Z" fill="url(#srtG)" stroke="#9a5c04" stroke-width="1.2" stroke-linejoin="round"/>
  <path d="M18 51 H46 V57 H18 Z" fill="#5a3410" stroke="#3b2108" stroke-width="1.2" stroke-linejoin="round"/>
  <path d="M24 53 H40 V55 H24 Z" fill="#ffd34d" opacity=".85"/>
  <g fill="#fffbe6"><path d="M52 6 l1.2 2.8 2.8 1.2-2.8 1.2-1.2 2.8-1.2-2.8-2.8-1.2 2.8-1.2z"/><circle cx="10" cy="40" r="1.4"/></g></svg>`;
document.addEventListener('click', e => { if (!e.target.closest('[data-rank]')) return; menu(false);
  if (PAGE === 'binder'){ document.dispatchEvent(new CustomEvent('ppb:rankings')); return; }
  try { sessionStorage.setItem('ppb-open-rankings', '1'); } catch {}
  location.href = '/#buy'; });
/* v17: the set dashboard on the dex's right half. Release date, series and rarities come from /api/setinfo
   (the Worker reads the Pokémon TCG API, falling back to TCGdex); everything else is worked out from sets.json and your counts. */
const setInfoMemo = {};
let setInfoFile = null;
function loadSetInfo(code){
  if (setInfoMemo[code]) return;
  setInfoMemo[code] = {loading: true};
  // v17.1: rarities are stored with the site (public/setinfo.json, built by tools/build-setinfo.py); the Worker is only asked for sets not in it
  setInfoFile = setInfoFile || fetch('/setinfo.json?v=' + DATA_V.setinfo, {credentials:'same-origin'}).then(r => r.ok ? r.json() : {sets:{}}).catch(() => ({sets:{}}));
  setInfoFile.then(f => f.sets && f.sets[code] ? f.sets[code] : fetch('/api/setinfo?code=' + encodeURIComponent(code), {credentials:'same-origin'}).then(r => r.ok ? r.json() : Promise.reject(r.status)))
    .then(j => { setInfoMemo[code] = j; }, () => { setInfoMemo[code] = {failed: true}; setTimeout(() => { if (setInfoMemo[code] && setInfoMemo[code].failed) delete setInfoMemo[code]; }, 60000); })
    .then(() => { if (view.name !== 'set' || view.set !== code) return; const s = SETS[code], st = stats(code);
      const a = $('#dxinfo'); if (a) a.outerHTML = dxInfo(s, st); const b = $('#dxrar'); if (b) b.innerHTML = dxRarity(s);
      if ((prefs.cardSort === 'rar' || prefs.setView === 'grid' || !prefs.setView || prefs.setView === 'table') && document.activeElement?.id !== 'cardq') renderSet(code); });
}
const ownsAny = (code, num) => Object.values(have(code, num)).some(v => v > 0);
const topPrice = (c, code) => Math.max(0, ...finsOf(c, code).map(f => priceOf(c, f) || 0));
function dxWhen(iso){
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); if (!m) return '';
  const d = new Date(+m[1], m[2] - 1, +m[3]), now = new Date();
  const mo = (now.getFullYear() - d.getFullYear()) * 12 + now.getMonth() - d.getMonth() - (now.getDate() < d.getDate() ? 1 : 0);
  const ago = d > now ? 'coming soon' : mo < 1 ? 'this month' : mo < 24 ? mo + ' month' + (mo === 1 ? '' : 's') + ' ago' : Math.floor(mo / 12) + ' years ago';
  return `${d.toLocaleDateString('en-CA', {day:'numeric', month:'short', year:'numeric'})} <small>(${ago})</small>`;
}
function dxInfo(s, st){
  const code = s.code || ORDER.find(k => SETS[k] === s), inf = setInfoMemo[code] || {};
  const rel = inf.released ? dxWhen(inf.released) : inf.loading ? '<small>looking it up…</small>' : '<small>not found</small>';
  const wants = buy.filter(b => b.set === code && !b.got).length;
  const line = (k, v) => `<div class="dx-kv"><span>${k}</span><b>${v}</b></div>`;
  return `<div class="dx-lcd dx-info" id="dxinfo">${DXLF}<div class="dx-cl">Set info</div>
    ${line('Released', rel)}${line('Series', esc(inf.series || eraOf(code)))}
    ${line('Cards', `${st.nmain} + ${st.nfull - st.nmain} secret`)}
    ${line('Set value', `${money(setValue(code))} <small>one of each</small>`)}
    ${line('On Want list', wants ? `${wants} card${wants === 1 ? '' : 's'}` : 'none')}</div>`;
}
function dxChase(s){
  const code = ORDER.find(k => SETS[k] === s);
  const top = s.cards.slice().sort((a, b) => topPrice(b) - topPrice(a)).slice(0, 3);  // v49: top 3 (was 5), so the two halves even out
  return `<div class="dx-lcd dx-chase">${DXLF}<div class="dx-cl">Chase cards</div><ol>${top.map(c => { const own = ownsAny(code, c.num);
    return `<li class="${own ? 'got' : ''}"><button class="dx-cimg" data-view="${esc(code)}|${c.num}" tabindex="-1" aria-label="Open ${esc(c.name)}"><img src="/art/${encodeURIComponent(code)}/${c.num}?s=small&v=3" alt="" loading="lazy" decoding="async" data-err="hide"></button>
      <button class="dx-cn" data-view="${esc(code)}|${c.num}" title="Open ${V3D}">${esc(c.name)}</button><span class="dx-cno">${numLabel(s, c)}</span><b>${money(topPrice(c))}</b><span class="dx-own" title="${own ? 'You have it' : 'Missing'}">${own ? '✓' : '·'}</span></li>`; }).join('')}</ol></div>`;
}
function dxNext(s){
  const code = ORDER.find(k => SETS[k] === s);
  const miss = s.cards.filter(c => !ownsAny(code, c.num) && c.reg != null).sort((a, b) => a.reg - b.reg).slice(0, 3);
  if (!miss.length) return '';
  return `<div class="dx-next"><span>Cheapest missing</span>${miss.map(c => `<button data-view="${esc(code)}|${c.num}">${esc(c.name)} <i>${money(c.reg)}</i></button>`).join('')}</div>`;
}
// Rarities in the order they get rarer; any name not listed goes after them in the order it first appears.
const RAR_ORDER = ['Common','Uncommon','Rare','Rare Holo','Promo','Double Rare','Rare Holo EX','Rare Holo GX','Rare Holo V','Rare Holo VMAX','Rare Holo VSTAR','Rare BREAK','Rare Prism Star','Rare Prime','LEGEND','Rare Holo LV.X','Rare ACE','ACE SPEC Rare','Radiant Rare','Amazing Rare','Rare Ultra','Ultra Rare','Trainer Gallery Rare Holo','Illustration Rare','Rare Shiny','Shiny Rare','Rare Shiny GX','Shiny Ultra Rare','Rare Secret','Rare Rainbow','Special Illustration Rare','Hyper Rare','Rare Holo Star','Black White Rare','Mega Hyper Rare'];
// a set's cards by rarity, or by price where there is no rarity list; the printed checklist's Pikadex uses it too (v176)
function dxGroups(s, code, cad){   // code is undefined for a set outside ORDER, so the set itself is handed over
  const inf = setInfoMemo[code] || {}; let groups, title = 'Rarity', note = '';
  if (inf.rar){
    const m = new Map();
    for (const c of s.cards){ const r = inf.rar[c.num] || 'Unknown'; if (!m.has(r)) m.set(r, []); m.get(r).push(c); }
    const rank = r => { const i = RAR_ORDER.indexOf(r); return i < 0 ? 500 + [...m.keys()].indexOf(r) : i; };
    groups = [...m.entries()].sort((a, b) => rank(a[0]) - rank(b[0]));
  } else {
    title = 'By price'; note = inf.loading ? 'Rarities are loading…' : 'No rarity list for this set, so cards are grouped by price.';
    const k = cad && FXR ? FXR : 1, cur = cad ? 'CA$' : '$';  // round amounts in the currency on screen
    const bands = [[0, 1], [1, 5], [5, 20], [20, Infinity]].map(([lo, hi]) => [hi === Infinity ? `${cur}${lo}+` : lo ? `${cur}${lo}–${hi}` : `Under ${cur}${hi}`, s.cards.filter(c => (c.reg || 0) * k >= lo && (c.reg || 0) * k < hi)]);
    groups = bands.filter(g => g[1].length);
  }
  return {groups, title, note};
}
function dxRarity(s){
  const code = ORDER.find(k => SETS[k] === s), {groups, title, note} = dxGroups(s, code, inCad());
  // v32.2: each row is a button that filters the cards below to that rarity (again, or Clear filter, shows all)
  const on = k => !!rarPick && rarPick.code === code && rarPick.key === k;
  return `<div class="dx-cl">${title}</div>${groups.map(([r, cs]) => { const got = cs.filter(c => ownsAny(code, c.num)).length, p = pct(got, cs.length);
    return `<button type="button" class="dx-rr" data-rarf="${esc(r)}" aria-pressed="${on(r)}" title="${on(r) ? 'Show all cards' : 'Show only ' + esc(r)}"><span>${esc(r)}</span><span class="dx-rt"><i style="width:${p}%"></i></span><b>${got}/${cs.length}</b></button>`; }).join('')}${note ? `<div class="dx-cs">${note}</div>` : ''}`;
}
/* v26: A set's cards show as a Table (counts you can change), a Grid of big pictures, or a
   Binder of 3×3 pages in two-page spreads where a missing card is an empty pocket. "My cards | Virtual" picks whose copies count.
   prefs.setView = table|grid|binder, prefs.setSrc = real|virtual. Binder keeps every card in its place, so the Missing/Owned filter is off there. */
const SET_VIEWS = [['grid','Grid','<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'],
  ['table','Table','<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9.5h18M3 14.5h18M9 4v16"/>'],
  ['binder','Binder','<path d="M12 6c-2-1.5-5-2-8-1.5v14c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-14c-3-.5-6 0-8 1.5z"/><path d="M12 6v14"/>']];
const rarOf = (code, num) => { const inf = setInfoMemo[code]; return (inf && inf.rar && inf.rar[num]) || ''; };
const rarRank = r => { const i = RAR_ORDER.indexOf(r); return r ? (i < 0 ? 400 : i) : 900; };
function cardTileArt(code, c){ const u = realArtUrl(code, c.num, true);
  return u ? `<img src="${u}" alt="" loading="lazy" decoding="async" data-err="swap" data-swap="span.noart" data-txt="${esc(c.name)}">` : `<span class="noart">${esc(c.name)}</span>`; }
// what a tile or pocket shows for one card: the finish worth most among the copies you hold
function heldOf(code, c, H){ const h = H(code, c.num), fins = finsWithOwned(c, code, h).filter(f => cnt(h, f) > 0);
  if (!fins.length) return null;
  const best = fins.slice().sort((a, b) => (priceOf(c, b) || 0) - (priceOf(c, a) || 0))[0];
  return {best, k: fins.reduce((n, f) => n + cnt(h, f), 0), fins, v: priceOf(c, best) ?? c.reg ?? 0}; }
// virtual cards open in the full-screen viewer (fp.items), real ones in the 3D viewer
function setOpenAttr(code, c, held, virt, vitems){
  if (!virt) return `data-view="${esc(code)}|${c.num}"`;
  if (!held) return 'disabled';
  const bs = vbBestSlab(code, c.num, held.best);
  vitems.push({code, num:c.num, f:held.best, k:cnt(vbHave(code, c.num), held.best), v:bs ? bs.v : held.v, ...(bs ? {slab:bs} : {})}); return `data-vbi="${vitems.length - 1}"`; }
function finTags(held){ if (!held) return '';
  const extra = held.fins.filter(f => f !== 'R');
  return `${extra.length ? `<span class="bp-fin">${extra.map(f => esc(FIN_LABEL[f] || f)).join(' · ')}</span>` : ''}${held.k > 1 ? `<span class="bp-k">×${held.k}</span>` : ''}`; }
function setGridTiles(code, cards, H, virt, vitems){
  const s = SETS[code];
  return cards.map(c => { const held = heldOf(code, c, H), r = rarOf(code, c.num), p = topPrice(c);
    return `<button type="button" class="ctile ${held ? 'own' : 'miss'}" ${setOpenAttr(code, c, held, virt, vitems)} title="${esc(c.name)}${held ? '' : ' · missing'}">
      <span class="ct-art">${cardTileArt(code, c)}${finTags(held)}</span>
      <span class="ct-row"><b class="ct-name">${esc(c.name)}</b><span class="ct-price num">${p ? money(p) : '–'}</span></span>
      <span class="ct-row ct-sub"><span class="num">${numLabel(s, c)}</span><span>${esc(r)}</span></span></button>`; });
}
function setBinderHtml(code, cards, H, virt, vitems){
  const s = SETS[code], per = 9, pages = [];
  for (let i = 0; i < cards.length; i += per) pages.push(cards.slice(i, i + per));
  const pocket = c => { const held = heldOf(code, c, H);
    // v32.2: a missing pocket shows a small ghost of the card art, and opens the card like an owned pocket does
    if (!held){ const u = realArtUrl(code, c.num, true);
      let attr;
      if (!virt) attr = `data-view="${esc(code)}|${c.num}"`;
      else { vitems.push({code, num:c.num, f:'R', k:0, v:c.reg ?? 0}); attr = `data-vbi="${vitems.length - 1}"`; }
      return `<button type="button" class="bpocket gap" ${attr} title="${esc(c.name)} · missing · tap to see the card" aria-label="${esc(c.name)}, ${numLabel(s, c)}, missing. Open the card">${u ? `<img class="bp-ghost" src="${u}" alt="" loading="lazy" decoding="async" data-err="rm">` : ''}<span class="bp-num num">${numLabel(s, c)}</span><span class="bp-nm">${esc(c.name)}</span></button>`; }
    return `<button type="button" class="bpocket" ${setOpenAttr(code, c, held, virt, vitems)} title="${esc(c.name)} · ${money(held.v)}">${cardTileArt(code, c)}${finTags(held)}</button>`; };
  const page = (cs, i) => `<section class="bpage" aria-label="Page ${i + 1}"><p class="bp-lbl">Page ${i + 1}</p><div class="bp-grid">${cs.map(pocket).join('')}${'<div class="bpocket blank"></div>'.repeat(per - cs.length)}</div></section>`;
  const spreads = []; for (let i = 0; i < pages.length; i += 2) spreads.push(`<div class="bspread">${page(pages[i], i)}${pages[i + 1] ? page(pages[i + 1], i + 1) : ''}</div>`);
  return `<div class="binderbook${virt ? ' virt' : ''}">${spreads.join('')}</div>`;
}
// v32.2: does a card belong to the picked rarity row? Price bands use the same bounds as dxRarity's "By price" list.
function rarMatch(code, key){
  const inf = setInfoMemo[code] || {};
  if (inf.rar) return c => (inf.rar[c.num] || 'Unknown') === key;
  const k = inCad() && FXR ? FXR : 1, cur = inCad() ? 'CA$' : '$';
  const bands = [[0, 1], [1, 5], [5, 20], [20, Infinity]].map(([lo, hi]) => [hi === Infinity ? `${cur}${lo}+` : lo ? `${cur}${lo}–${hi}` : `Under ${cur}${hi}`, lo, hi]);
  const b = bands.find(x => x[0] === key); if (!b) return () => true;
  return c => (c.reg || 0) * k >= b[1] && (c.reg || 0) * k < b[2];
}
function rarBanner(code, n){
  if (!rarPick || rarPick.code !== code) return '';
  return `<div class="rarbar" role="status"><span>Showing <b>${esc(rarPick.key)}</b> only · ${n} card${n === 1 ? '' : 's'}</span><button type="button" class="btn ghost rarc" data-rarclear>Clear filter</button></div>`;
}
/* v56 (audit: a 295-card set with every card owned froze a slow phone for 2 s, and so did every + or −): the table and
   the grid write their first rows with the page and add the rest 40 at a time, each batch its own short task, so the page
   answers taps in between. A redraw (a count change, prices landing) writes at least as many rows as the screen was showing,
   so the page doesn't get shorter under you. A newer draw or another view stops the old batches. */
const SET_FIRST = 60, SET_BATCH = 40;
/* v90. An iPhone can leave visualViewport.offsetTop above 0 after its keyboard closes, and then everything fixed to the
   window sits that much too high. With no keyboard up and no pinch zoom: first nudge the page by a pixel, which can make Safari settle; if the
   shift stays, move the fixed parts down by it (--vvy, app.css) until Safari puts it right. */
(() => { const vv = window.visualViewport; if (!vv || !matchMedia('(pointer:coarse)').matches) return;
  const root = document.documentElement; let t = 0, nudged = false;
  const off = () => vv.scale > 1.02 || root.clientHeight - vv.height > 120 ? 0 : Math.max(0, Math.round(vv.offsetTop));
  const set = y => { if (y) root.style.setProperty('--vvy', y + 'px'); else root.style.removeProperty('--vvy'); root.classList.toggle('vvfix', y > 0); };
  const look = () => { const y = off(); if (y < 3){ nudged = false; return set(0); }
    if (!nudged){ nudged = true; const at = scrollY; scrollTo(0, at + (at > 0 ? -1 : 1)); scrollTo(0, at); clearTimeout(t); t = setTimeout(look, 120); return; }
    set(y); };
  const soon = () => { if (root.classList.contains('vvfix')) set(off() < 3 ? 0 : off()); clearTimeout(t); t = setTimeout(look, 250); };   // 250 ms: the keyboard's own slide is over
  vv.addEventListener('resize', soon); vv.addEventListener('scroll', soon); document.addEventListener('focusout', soon); addEventListener('pageshow', soon); })();
let setDrawId = 0, setScrollY = 0, setVH = innerHeight;
// where the page is scrolled and how tall the window is, kept by events: reading scrollY or innerHeight straight after a redraw makes the browser lay out
// the whole table at once, the very freeze this avoids. setGeo: each table's top and row height, taken after it has drawn.
addEventListener('scroll', () => { setScrollY = scrollY; }, {passive: true}); addEventListener('resize', () => { setVH = innerHeight; });
const setGeo = {};
// one finish's counter in a set's table row
function stepHtml(c, f, n, virt, hideP){ const p = priceOf(c, f);
      if (virt) return `<span class="st ro ${n?'has':''}" title="${esc(FIN_LABEL[f])} in your Virtual Collections${p!=null?' · '+money(p):''}"><span class="k">${esc(FIN_LABEL[f])}</span><span class="n">${n}</span>${hideP?'':`<span class="p">${money(p)}</span>`}</span>`;
      return `<span class="st ${n?'has':''}" title="${esc(FIN_LABEL[f])}${p!=null?' · '+money(p):''}"><span class="k">${esc(FIN_LABEL[f])}</span><button data-a="-" data-n="${c.num}" data-f="${f}" aria-label="One less ${esc(FIN_LABEL[f])} ${esc(c.name)}">−</button><span class="n">${n}</span><button data-a="+" data-n="${c.num}" data-f="${f}" aria-label="One more ${esc(FIN_LABEL[f])} ${esc(c.name)}">+</button>${hideP?'':`<span class="p">${money(p)}</span>`}</span>`; }
/* v56.1: the browser skips drawing the counters of rows that are off screen (content-visibility, app.css). A skipped row needs
   the size it will have when drawn, or the page and its columns would shift as you scroll. Its height follows from its number
   of finishes; its width is the widest of its counters, which depends only on the finish's name, how the price and the count
   are written (digits and commas), the text size and the screen layout. stPrime measures every such shape once, in a hidden
   copy, while the page is idle: measuring while a page is being drawn made the browser lay out the old page first (1 s on a
   slowed phone). A row with a shape not measured yet is drawn normally and asks for another measuring pass. */
const stW = {}; let stEnv = '', stPrimeT = 0;
const stEnvNow = virt => [document.documentElement.style.getPropertyValue('--ts').trim(), matchMedia('(max-width:700px)').matches, matchMedia('(pointer:coarse)').matches, !!virt].join(',');
// a width measured before a font arrived can be a few pixels off; measure again
if (document.fonts) document.fonts.addEventListener('loadingdone', () => { for (const k in stW) delete stW[k]; stSoon(); });
const stShape = (c, f, n, hideP) => FIN_LABEL[f] + '|' + (hideP ? '' : money(priceOf(c, f))).replace(/\d/g, '0') + '|' + String(n).length;
function stSoon(){ if (!stPrimeT) stPrimeT = setTimeout(() => (window.requestIdleCallback || setTimeout)(stPrime, {timeout: 2000}), 300); }
function stPrime(){
  stPrimeT = 0; const host = document.getElementById('main'); if (!host) return;
  const need = new Map(), fs = Object.keys(FIN_LABEL);
  for (const virt of [false, true]) { const env = stEnvNow(virt);
    for (const v of [null, 0.5, 12, 123, 1234, 12345, 123456]) { const c = {num: 0, name: 'x', reg: v, h: v, rh: v, x: Object.fromEntries(fs.map(f => [f, v]))};
      for (const f of fs) for (const hideP of (f === 'H' ? [false, true] : [false])) for (const n of [1, 10]) { const k = env + '|' + stShape(c, f, n, hideP); if (!(k in stW) && !need.has(k)) need.set(k, stepHtml(c, f, n, virt, hideP)); } } }
  if (!need.size) return;
  const box = document.createElement('div'); box.setAttribute('aria-hidden', 'true'); box.inert = true;
  box.style.cssText = 'position:absolute;left:-9999px;top:0;width:2000px;visibility:hidden;contain:layout style';
  box.innerHTML = `<table class="setcards"><tbody><tr><td><div class="fins">${[...need.values()].join('')}</div></td></tr></tbody></table>`;
  host.appendChild(box); const sts = box.querySelectorAll('.st'), ks = [...need.keys()];
  // a page that isn't drawn (hidden) measures 0; nothing is kept then
  sts.forEach((el, i) => { const w = el.getBoundingClientRect().width; if (w > 0) stW[ks[i]] = w; }); box.remove();
  // a set page drawn before the widths were known gets them now (once, and not while you're typing in its search)
  if (view.name === 'set' && document.querySelector('#main .setcards .fins:not(.cv)') && Object.keys(stW).length && document.activeElement?.id !== 'cardq') renderSet(view.set);
}
function finsBox(c, h, fins, steppers){
  const hasR = fins.includes('R') && c.h == null; let w = 0; for (const f of fins){ const v = stW[stEnv + '|' + stShape(c, f, cnt(h, f), f === 'H' && hasR)]; if (!(v > 0)){ stSoon(); return `<div class="fins">${steppers}</div>`; } w = Math.max(w, v); }
  return `<div class="fins cv" style="--nf:${fins.length};--fw:${w}px">${steppers}</div>`;
}
// one row of a set's table; renderSet draws them all, setTap redraws one (v56.1)
function setRow(code, s, c, H, virt, o){
  const yv = c => { const h = H(code, c.num); return finsWithOwned(c, code, h).reduce((n, f) => n + cnt(h, f) * (priceOf(c, f) || 0), 0); };
    const h = H(code,c.num), print = cnt(h,'R') + cnt(h,'H'), validFins = finsOf(c, code), fins = finsWithOwned(c, code, h);
    const others = validFins.filter(f => f !== 'R' && f !== 'H'), allDone = print > 0 && others.every(f => cnt(h,f) > 0), myv = yv(c);
    const cls = allDone ? 'owned' : (Object.values(h).some(v => +v > 0) ? 'part' : '');
    const secret = c.num > s.printed, w = inBuy(code,c.num);
    const hasR = fins.includes('R') && c.h == null;
    const steppers = fins.map(f => stepHtml(c, f, cnt(h, f), virt, f === 'H' && hasR)).join('');
    const last = !virt && prefs.lastEdit && prefs.lastEdit[code] === c.num, r = rarOf(code, c.num);
    return `<tr class="${cls}${last?' last':''}"${last?' id="lastrow"':''}><td class="num">${numLabel(s,c)}</td><td class="cardtd"><span class="cnum">${numLabel(s,c)}</span><button class="thumbbtn" data-view="${esc(code)}|${c.num}" tabindex="-1" aria-label="Open ${esc(c.name)}${LITE ? '' : ' in the 3D viewer'}"><img ${thumbAttrs(code, c, !!cls)} src="/art/${encodeURIComponent(code)}/${c.num}?s=small&v=3" alt="" loading="lazy" decoding="async" data-err="hide"></button><button class="cname-btn" data-view="${esc(code)}|${c.num}" title="Open ${V3D}">${esc(c.name)}</button>${secret?'<span class="star" title="Secret rare">★</span>':''}${!virt && o.p && o.p[c.num]?'<span class="photo" title="Counted from your 26 Nov binder photos. The finish is a guess (entered as Regular). Change it and this tag goes away.">photo guess</span>':''}${r ? `<span class="rar">${esc(r)}</span>` : ''}</td><td>${finsBox(c, h, fins, steppers)}${myv && !virt && PAGE === 'binder' ? `<span class="pxt-ph">${pxtChip(code + '|' + c.num)}</span>` : ''}</td><td class="r num yv${myv ? '' : ' zero'}" title="Every copy you have of this card, at its finish's price">${myv ? money(myv) : '–'}${myv && !virt && PAGE === 'binder' ? pxtChip(code + '|' + c.num) : ''}</td><td class="r"><button class="want" data-want="${c.num}" aria-pressed="${!!w}">${w ? '★ On Want list' : '+ Want list'}</button></td></tr>`;
}
function setFirstRows(pk, code){
  if (jumpSub) return Infinity;   // jumping to the Classic Collection needs the rows above it in place
  const box = document.querySelector(`#main [data-part="${pk}"]`); if (!box || setScrollY < setVH) return SET_FIRST;
  const g = setGeo[pk]; if (!g || g.code !== code || !(g.rowH > 0)) return Math.max(SET_FIRST, setCount(box));
  return Math.max(SET_FIRST, Math.ceil((setScrollY + setVH * 2 - g.top) / g.rowH) + SET_BATCH);
}
function setMeasure(pk, code){ requestAnimationFrame(() => { const box = document.querySelector(`#main [data-part="${pk}"]`); if (!box || !setCount(box)) return;
  const r = box.getBoundingClientRect(); setGeo[pk] = {code, top: r.top + scrollY, rowH: r.height / setCount(box)}; }); }
// v78: on a phone only the rows near the screen stay in the table; scrolling 250 rows was five times slower than 24 (23 Dec review).
// The table is drawn in groups of SET_GROUP rows (one <tbody> each). Once all are in, a group far from the screen is lifted out and an
// empty row of the same height holds its place. Column widths are fixed first, or they would jump as groups come and go.
const SET_GROUP = 10; let setIO = null, setIOw = 0;
const setGroups = rows => { let h = ''; for (let i = 0; i < rows.length; i += SET_GROUP) h += '<tbody>' + rows.slice(i, i + SET_GROUP).join('') + '</tbody>'; return h; };
const setCount = box => box.tBodies ? [...box.tBodies].reduce((n, t) => n + (t.kept ? t.kept.childNodes.length : t.rows.length), 0) : box.children.length;
function setBack(tb){ if (!tb.kept) return; const k = tb.kept; tb.kept = null; tb.replaceChildren(k); }
function setWindow(){
  if (setIO){ setIO.disconnect(); setIO = null; }
  const T = [...document.querySelectorAll('#main table.setcards[data-part]')];
  for (const t of T){ for (const tb of t.tBodies) setBack(tb); t.querySelector('colgroup')?.remove(); t.style.tableLayout = t.style.width = ''; }
  setIOw = innerWidth;
  if (!window.IntersectionObserver || !(matchMedia('(pointer: coarse)').matches || innerWidth <= 760)) return;
  const jobs = T.filter(t => t.tBodies.length > 3).map(t => ({t, w: t.getBoundingClientRect().width, cols: [...t.tBodies[0].rows[0].cells].map(c => c.getBoundingClientRect().width).filter(w => w > 0)}));
  if (!jobs.length || jobs.some(j => !j.w)) return;
  setIO = new IntersectionObserver(es => { const act = document.activeElement;
    for (const e of es){ const tb = e.target;
      if (e.isIntersecting) setBack(tb);
      else if (!tb.kept && e.boundingClientRect.height > 0 && !tb.contains(act)){ const k = document.createDocumentFragment(); k.append(...tb.childNodes); tb.kept = k;
        tb.innerHTML = `<tr class="rowgap" aria-hidden="true"><td colspan="5" style="height:${e.boundingClientRect.height}px"></td></tr>`; } }
  }, {rootMargin: '1400px 0px'});
  for (const {t, w, cols} of jobs){ t.insertAdjacentHTML('afterbegin', '<colgroup>' + cols.map(c => `<col style="width:${c}px">`).join('') + '</colgroup>');
    t.style.width = w + 'px'; t.style.tableLayout = 'fixed'; for (const tb of t.tBodies) setIO.observe(tb); }
}
addEventListener('resize', () => { if (setIO && innerWidth !== setIOw) setWindow(); });
function setBatches(rest, codes){
  if (setIO){ setIO.disconnect(); setIO = null; }
  const id = ++setDrawId, todo = Object.entries(rest).filter(([, r]) => r.length);
  for (const pk in codes) setMeasure(pk, codes[pk]);
  const step = () => {
    if (id !== setDrawId || !todo.length) return;
    const [pk, r] = todo[0], box = document.querySelector(`#main [data-part="${pk}"]`); if (!box) return;
    { const next = r.splice(0, SET_BATCH); box.insertAdjacentHTML('beforeend', box.tBodies ? setGroups(next) : next.join('')); } if (!r.length){ todo.shift(); setMeasure(pk, codes[pk]); }
    if (todo.length) setTimeout(step, 0); else requestAnimationFrame(() => { if (id === setDrawId) setWindow(); });
  };
  if (todo.length) setTimeout(step, 0); else requestAnimationFrame(() => { if (id === setDrawId) setWindow(); });
}
// v56: which full-screen layers are up, as classes on <body> for the stylesheet (it used body:has(), which restyled the whole
// page on every change). fsui: the card viewer, a pack opening, the Multiverse full screen or a grading result; fsui-x: a
// Pika Mart box crack. Kept by one watcher on the page, plus the Multiverse's own full-screen switch (a class, not a new element).
function fsUiSync(){ const b = document.body; if (!b) return;
  b.classList.toggle('fsui', !!document.querySelector('.vfs,.opening,.czstage.fs,.slabwow')); b.classList.toggle('fsui-x', !!document.querySelector('.sh-crack')); }
new MutationObserver(fsUiSync).observe(document.documentElement, {childList: true, subtree: true});
/* v56.1 (after v56: a + or − still redrew the whole 295-card page, 0.6 s on a slowed phone): when the tap can't move or hide
   the row, only that row and the numbers above it are redrawn. Anything else (a filter or sort that depends on counts, a temporary set being kept, a partial set, the virtual binder) still redraws the page. */
// v78: add many cards by typing their numbers: "4, 7, 12x2, 15r, 20-25". r = reverse holo, h = holo, x2 = two copies.
const an = {code: '', open: false, text: '', fin: '', last: null};
function anParse(code, text, fin){
  const s = SETS[code], got = new Map(), bad = [];
  for (const raw of text.replace(/\s*[-–]\s*/g, '-').replace(/\s*[x×*]\s*(?=\d)/gi, 'x').split(/[\s,;]+/).filter(Boolean)){
    const m = raw.toLowerCase().match(/^#?[a-z]*0*(\d{1,4})(?:\/[a-z]*\d+)?(?:-[a-z]*0*(\d{1,4}))?(rev|r|holo|h)?(?:x(\d{1,2}))?(rev|r|holo|h)?$/);
    const a = m && +m[1], b = m && (m[2] ? +m[2] : a), n = m && m[4] ? +m[4] : 1, suf = m && (m[3] || m[5]);
    if (!m || b < a || n < 1 || (m[3] && m[5])){ bad.push(raw); continue; }
    const cards = s.cards.filter(c => c.num >= a && c.num <= b);
    if (!cards.length){ bad.push(raw + ' (not in this set)'); continue; }
    for (const c of cards){ const F = finsOf(c, code), f = suf ? (suf[0] === 'r' ? 'RH' : 'H') : fin || F[0];
      if (!F.includes(f)){ bad.push(numLabel(s, c) + ' ' + c.name + ' (no ' + FIN_LABEL[f] + ')'); continue; }
      const k = c.num + '|' + f, o = got.get(k); if (o) o.n += n; else got.set(k, {c, f, n}); }
  }
  return {list: [...got.values()], bad, total: [...got.values()].reduce((x, y) => x + y.n, 0)};
}
function anPreview(code){
  const r = anParse(code, an.text, an.fin), s = SETS[code];
  return `${r.list.length ? `<ul class="an-list">${r.list.slice(0, 60).map(x => `<li><b>${esc(numLabel(s, x.c))}</b> ${esc(x.c.name)} <small>${esc(FIN_LABEL[x.f])}${x.n > 1 ? ' × ' + x.n : ''}</small></li>`).join('')}${r.list.length > 60 ? `<li>and ${r.list.length - 60} more</li>` : ''}</ul>` : ''}
    ${r.bad.length ? `<p class="an-bad" role="alert">Can’t add: ${esc(r.bad.slice(0, 12).join(', '))}${r.bad.length > 12 ? ` and ${r.bad.length - 12} more` : ''}</p>` : ''}
    <button type="button" class="btn" data-anadd${r.total ? '' : ' disabled'}>${r.total ? `Add ${r.total} card${r.total === 1 ? '' : 's'}` : 'Add cards'}</button>
    ${an.last && an.last.code === code ? `<span class="an-done">Added ${an.last.total} card${an.last.total === 1 ? '' : 's'}. <button type="button" class="want" data-anundo>Undo</button></span>` : ''}`;
}
function anBox(code){
  if (an.code !== code) Object.assign(an, {code, text: '', fin: '', last: null});
  const F = [...new Set(SETS[code].cards.flatMap(c => finsOf(c, code)))];
  return `<details class="addnum"${an.open ? ' open' : ''}><summary>＋ Add cards by number <span class="an-set">Adding to <b>${esc(SETS[code].name)}</b></span></summary><div class="an-in">
    <label for="addnum">Card numbers from this set</label><textarea id="addnum" rows="2" autocomplete="off" spellcheck="false" placeholder="4, 7, 12x2, 15r, 20-25">${esc(an.text)}</textarea>
    <p class="hint">12x2 means two copies, 15r a reverse holo, 15h a holo, 20-25 every card from 20 to 25.</p>
    <label class="an-fin">Finish when you don’t type one <select id="anfin"><option value="">The card’s usual finish</option>${F.map(f => `<option value="${f}"${an.fin === f ? ' selected' : ''}>${esc(FIN_LABEL[f])}</option>`).join('')}</select></label>
    <div id="anout" aria-live="polite">${anPreview(code)}</div></div></details>`;
}
document.addEventListener('toggle', e => { if (e.target.matches && e.target.matches('details.addnum:not(.setseal)')) an.open = e.target.open; }, true);
const anDraw = () => { const o = document.getElementById('anout'); if (o) o.innerHTML = anPreview(an.code); };
document.addEventListener('input', e => { if (e.target.id === 'addnum'){ an.text = e.target.value; an.last = null; anDraw(); } });
document.addEventListener('change', e => { if (e.target.id === 'anfin'){ an.fin = e.target.value; anDraw(); } });
document.addEventListener('click', e => {
  if (e.target.closest('[data-anadd]')){ const r = anParse(an.code, an.text, an.fin); if (!r.total) return;
    for (const x of r.list) bump(an.code, x.c.num, x.f, x.n);
    an.last = {code: an.code, total: r.total, list: r.list.map(x => [x.c.num, x.f, x.n]), text: an.text}; an.text = ''; }
  else if (e.target.closest('[data-anundo]') && an.last){ for (const [n, f, k] of an.last.list) bump(an.last.code, n, f, -k); an.text = an.last.text; an.last = null; }
  else return;
  renderSet(view.set); renderSetList(); document.getElementById('addnum')?.focus();
});
document.addEventListener('click', e => { if (!e.target.closest('[data-skipcards]')) return;
  const b = document.querySelector('#main .setcards .cname-btn') || document.querySelector('#main .cgrid :is(button, a, [tabindex="0"])') || document.querySelector('#main .dexwrap ~ * [data-view], #main .dexwrap ~ * :is(button, a)[data-vb], #main .bindset :is(button, a)'); if (b){ b.focus({preventScroll: true}); b.scrollIntoView({block: 'center'}); } });
function setTapFast(code, num){
  const sv = ['grid', 'binder'].includes(prefs.setView) ? prefs.setView : 'table';
  return sv === 'table' && PAGE !== 'packs' && filter === 'all' && !['value', 'own', 'miss'].includes(prefs.cardSort || 'num')
    && view.name === 'set' && SETS[view.set] && !SETS[view.set].partial && SETS[code] && !SETS[code].temp;
}
/* v93: The first + on a photo-guess card took its
   tag away, so the row got shorter and the button slid about 20px from under the thumb, and the whole page was redrawn. Now that tap
   redraws one row like any other, and the page is scrolled by however far the button moved, so it stays where it was pressed. */
function keepPlace(find, draw){
  const at = e => e.parentElement.getBoundingClientRect().top;   // its box: the button itself shrinks while it is pressed
  const a = find(), y = a && at(a);
  draw();
  const b = a && find(), d = b ? at(b) - y : 0;
  if (Math.abs(d) >= 1) window.scrollBy({top: d, behavior: 'instant'});
}
const photoNote = n => `<b>${n} card${n === 1 ? '' : 's'} here ${n === 1 ? 'is a photo guess' : 'are photo guesses'}.</b> They were counted from your binder photos, where holo and reverse holo couldn’t be told apart, so they were entered as Regular. Fix the finish as you go through the binder and the tag disappears.`;
function setTap(code, num){
  const main = view.set, pk = code === main ? 'main' : 'sub', box = document.querySelector(`#main [data-part="${pk}"]`);
  const c = SETS[code].cards.find(x => x.num === num), btn = box && box.querySelector(`button[data-a][data-n="${num}"]`), tr = btn && btn.closest('tr');
  if (!c || !tr) return false;
  for (const x of box.querySelectorAll('tr.last')) { x.classList.remove('last'); x.removeAttribute('id'); }
  stEnv = stEnvNow(false);
  tr.outerHTML = setRow(code, SETS[code], c, have, false, owned[main] || {c:{}, p:{}});
  const s = SETS[main], st = stats(main), q = sel => document.querySelector('#main .dexdev ' + sel);
  const pr = q('.dx-prog'); if (pr) pr.innerHTML = dexRows(st);
  const co = q('.dx-cost'); if (co) co.outerHTML = dexCost(s, st);
  const ch = q('.dx-chase'); if (ch) ch.outerHTML = dxChase(s);
  const ra = q('#dxrar'); if (ra) ra.innerHTML = dxRarity(s);
  const vc = document.querySelector('#main .vb-count'); if (vc) vc.textContent = `${st.full} of ${st.nfull} cards`;
  const pn = document.getElementById('photonote'), np = Object.keys((owned[main] && owned[main].p) || {}).length;
  if (pn){ if (np) pn.innerHTML = photoNote(np); else pn.remove(); }
  return true;
}
// the cards of a set the page is showing, in its order: Show filter, search, a picked rarity, sort. The page and the printed checklist (v170) both use it
function setPick(code, H, fl){
  const s = SETS[code], q = cardq.toLowerCase();
  const ownsH = num => Object.values(H(code, num)).some(v => +v > 0);
  const rf = rarPick && rarPick.code === code && prefs.setView !== 'binder' ? rarMatch(code, rarPick.key) : null;
  let cards = s.cards.filter(c => {
    const h = H(code,c.num), any = Object.values(h).some(v => +v > 0);
    if (fl === 'missing' && any) return false;
    if (fl === 'owned' && !any) return false;
    if (fl === 'master'){ const miss = finsOf(c, code).filter(f => f !== 'R' && f !== 'H').some(f => !cnt(h,f)) || !(cnt(h,'R') + cnt(h,'H')); if (!miss) return false; }
    if (rf && !rf(c)) return false; // v32.2: rarity picked in the Pika-dex panel
    return !q || c.name.toLowerCase().includes(q) || String(c.num) === q;
  });
  // v17: sort the list; "your value" = every copy you have times its finish's price
  const yv = c => { const h = H(code, c.num); return finsWithOwned(c, code, h).reduce((n, f) => n + cnt(h, f) * (priceOf(c, f) || 0), 0); };
  const srt = prefs.cardSort || 'num', CS = {
    num:(a,b) => a.num - b.num, phi:(a,b) => topPrice(b) - topPrice(a) || a.num - b.num, plo:(a,b) => topPrice(a) - topPrice(b) || a.num - b.num,
    name:(a,b) => a.name.localeCompare(b.name) || a.num - b.num, value:(a,b) => yv(b) - yv(a) || topPrice(b) - topPrice(a),
    rar:(a,b) => rarRank(rarOf(code, a.num)) - rarRank(rarOf(code, b.num)) || a.num - b.num,
    own:(a,b) => ownsH(b.num) - ownsH(a.num) || a.num - b.num, miss:(a,b) => ownsH(a.num) - ownsH(b.num) || topPrice(b) - topPrice(a)};
  return cards.sort(CS[srt] || CS.num);
}
function renderSet(code){
  const s = SETS[code]; if (!s) return renderOverview();
  const st = stats(code), o = owned[code] || {c:{},p:{}}, photoCount = Object.keys(o.p || {}).length;
  const sv = ['grid', 'binder'].includes(prefs.setView) ? prefs.setView : 'table', virt = PAGE === 'packs';
  const H = virt ? vbHave : have, fl = sv === 'binder' ? 'all' : filter, vitems = [], rest = {}, codes = {};
  const part = (code, s) => {
  let cards = setPick(code, H, fl);
  const total = cards.length; if (sv !== 'binder') cards = cards.slice(0, showN);
  let body;
  // v56: the table and the grid draw the first rows now and the rest in batches (setBatches); `first` is how many go now
  const pk = code === view.set ? 'main' : 'sub', first = setFirstRows(pk, code); codes[pk] = code;
  if (sv === 'grid'){ const tiles = setGridTiles(code, cards, H, virt, vitems); rest[pk] = tiles.slice(first);
    body = cards.length ? `<div class="cgrid" data-part="${pk}">${tiles.slice(0, first).join('')}</div>` : '<p class="empty">No cards match.</p>'; }
  else if (sv === 'binder') body = cards.length ? setBinderHtml(code, cards, H, virt, vitems) : '<p class="empty">No cards match.</p>';
  else {
  stEnv = stEnvNow(virt);
  const rows = cards.map(c => setRow(code, s, c, H, virt, o));
  rest[pk] = rows.slice(first);
  body = `<div class="tablebox"><table class="setcards" data-part="${pk}"><thead><tr><th>No.</th><th>Card</th><th>${virt ? 'Copies in your Virtual Collections, by finish' : 'How many you have, by finish'}</th><th class="r">${virt ? 'Virtual value' : 'Your value'}</th><th></th></tr></thead>${setGroups(rows.slice(0, first)) || '<tbody><tr><td colspan="5" class="empty">No cards match.</td></tr></tbody>'}</table></div>`;
  }
  return {body, total};
  };
  const {body, total} = part(code, s), SUB = JOINED[code] && SETS[JOINED[code]] ? JOINED[code] : null, sub = SUB ? part(SUB, SETS[SUB]) : null;
  if (virt){ fp.items = vitems; fp.from = 'set-' + code; }
  const vst = virt ? stats(code, vbHave) : st;
  const srcNote = virt && !gameSet(code) ? `<div class="note">${SETS[code].promo ? 'Promo cards' : 'McDonald’s sets'} aren’t in the pack game, so your Virtual Collections never get cards from this set.</div>`
    : virt && !vbLoaded ? `<div class="note">Loading your Virtual Collections…</div>` : '';
  // the toolbar's pieces; v49 puts them on the dex (dexDevice's `bar`), a partial set with no dex keeps the old rows
  const bar = {
    src: `<div class="seg srcseg" role="group" aria-label="Whose cards"><button data-setsrc="real" aria-pressed="${!virt}">My cards</button><button data-setsrc="virtual" aria-pressed="${virt}">✦ Virtual</button></div>`,
    print: `<button type="button" class="want wlsealed" data-checklist="${esc(code)}" title="A PDF of the cards shown here, in this order, with a box to tick for each finish">Print checklist</button>`,
    count: `<span class="vb-count">${s.partial ? '' : `${vst.full} of ${st.nfull} cards${virt ? ' in your Virtual Collections' : ''}`}</span>`,
    views: `<div class="seg viewseg" role="group" aria-label="Show cards as">${SET_VIEWS.map(([k, t, g]) => `<button data-setview="${k}" aria-pressed="${sv === k}"><svg viewBox="0 0 24 24" aria-hidden="true">${g}</svg>${t}</button>`).join('')}</div>`,
    filters: sv === 'binder' ? '<p class="hint bindhint">Every card sits in its own pocket. Empty pockets are the ones you’re missing.</p>' : `<div class="seg fseg" role="group" aria-label="Show">${[['all','All'],['missing','Missing'],['master','Missing any finish'],['owned','Owned']].map(([k,t]) => `<button data-filter="${k}" aria-pressed="${filter===k}">${t}</button>`).join('')}</div>`,
    q: `<input id="cardq" type="search" placeholder="Find a card or number" value="${esc(cardq)}" aria-label="Find a card">`,
    sort: `<select id="cardsort" aria-label="Sort cards">${[['num','Sort: card number'],['phi','Price: high to low'],['plo','Price: low to high'],['rar','Rarity: common to rarest'],['value',virt ? 'Virtual value: high to low' : 'Your value: high to low'],['own','Owned first'],['miss','Missing first (priciest first)'],['name','Name A–Z']].map(([k,t]) => `<option value="${k}"${(prefs.cardSort || 'num') === k ? ' selected' : ''}>${t}</option>`).join('')}</select>`};
  $('#main').innerHTML = `
    <button type="button" class="skiplink" data-skipcards>Skip to the cards</button>
    <a class="backsets" href="#sets">← All sets</a>
    <div class="sethead"><h1>${esc(s.name)}</h1>${setNav(code, virt)}</div>
    <p class="sub">${s.partial ? `${s.printed} cards in the main set · only ${s.cards.length} listed here so far` : `${st.nmain} cards in the main set${SUB ? ` (with the ${SETS[SUB].cards.length} gold-border Classic Collection cards)` : ''}, plus ${st.nfull - st.nmain} secret rares`} · set code ${esc(code)} · prices in ${inCad() ? `CA$ (Bank of Canada rate ${FXR}${FXD ? ', ' + esc(FXD) : ''})` : 'US$'}</p>
    ${s.partial ? `<div class="note"><b>Partial card list.</b> This set was added just for the cards you own, so it isn’t complete yet. Completion and cost to finish aren’t shown. You own ${st.copies} card${st.copies===1?'':'s'} here worth ${money(st.value)}.</div>` : ''}
    ${s.partial ? '' : (loadSetInfo(code), dexDevice(s, st, bar))}
    ${photoCount && !virt ? `<div class="note" id="photonote">${photoNote(photoCount)}</div>` : ''}
    ${s.partial ? `<div class="viewbar">${bar.src}${bar.print}${bar.count}${bar.views}</div>` : ''}
    ${srcNote}
    ${s.partial ? `<div class="tools">${bar.filters}${bar.q}${bar.sort}</div>` : ''}
    ${virt ? '' : anBox(code)}
    ${virt || PAGE !== 'binder' ? '' : setSealBox(code)}
    ${sv !== 'binder' ? rarBanner(code, total) : ''}
    ${body}
    ${sv !== 'binder' && total > showN ? `<div class="more"><button class="btn ghost" id="showmore">Show all ${total} cards</button></div>` : ''}
    ${sub ? `<section class="ccsec" id="cc-sec" data-subset="${esc(SUB)}"><h2>✨ Classic Collection <small>gold-border reprints</small></h2><p class="sub">${SETS[SUB].cards.length} cards with gold sparkly frames, part of ${esc(s.name)}. Numbered 1 to ${SETS[SUB].cards.length} here; each card's name keeps its original number.</p>${sub.body}</section>` : ''}
    ${sv === 'grid' && !virt ? '<p class="hint" style="text-align:center">Tap a card to open it. Use Table to change how many you have.</p>' : ''}`;
  setBatches(rest, codes);
  $('#cardsort').addEventListener('change', e => { prefs.cardSort = e.target.value; savePrefs(); renderSet(code); });
  // v63: the jump waits for the last draw (the address change can draw the page twice; the first draw's section is gone by then), and jumpSub
  // stays on until it happens, so every draw meanwhile lays out all the rows above the Classic Collection
  if (jumpSub){ clearTimeout(jumpT); jumpT = setTimeout(() => { jumpSub = false; const cc = document.getElementById('cc-sec'); if (cc) cc.scrollIntoView({block: 'start'}); }, 0); }
  const cq = $('#cardq'); cq.addEventListener('input', () => { cardq = cq.value; showN = 400; const pos = cq.selectionStart; renderSet(code); const n = $('#cardq'); n.focus(); n.setSelectionRange(pos,pos); });
}
// v181: importing is its own file too, pages/import.js, fetched the first time #import is opened
let impCode = null;
function openImport(){
  if (typeof renderImport === 'function') return renderImport();
  const say = html => { if (view.name === 'import') $('#main').innerHTML = '<h1>Import cards</h1>' + html; };
  say('<p class="empty">Opening…</p>');
  (impCode || (impCode = new Promise((ok, no) => { const s = document.createElement('script'), bad = () => { impCode = null; s.remove(); no(new Error('import.js did not load')); };
    s.src = '/p/import.js?v=' + DATA_V.import; s.onload = () => typeof renderImport === 'function' ? ok() : bad(); s.onerror = bad; document.head.appendChild(s); })))
    .then(() => { if (view.name === 'import') renderImport(); }, () => say('<p class="empty">This page couldn’t load. Check your connection, then reload.</p>'));
}
// v170: the printed checklist is its own file, pages/checklist.js, fetched when the button is first pressed
let ckCode = null;
const ckNeed = () => ckCode || (ckCode = new Promise((ok, no) => { const s = document.createElement('script'), bad = () => { ckCode = null; s.remove(); no(new Error('checklist.js did not load')); };
  s.src = '/p/checklist.js?v=' + DATA_V.checklist; s.onload = () => typeof ckOpen === 'function' ? ok() : bad(); s.onerror = bad; document.head.appendChild(s); }));
document.addEventListener('click', e => { const b = e.target.closest('[data-checklist]'); if (!b) return; const code = b.dataset.checklist;
  ckNeed().then(() => ckOpen(code), () => status('Couldn’t open the checklist. Check your connection and try again.', true)); });
// v26: view and whose-cards switches on a set page
document.addEventListener('click', e => { const b = e.target.closest('[data-setview],[data-setsrc]'); if (!b || view.name !== 'set') return;
  // v31: "My cards" lives on the Binder page and "✦ Virtual" on the Packs page, so this switch moves to the other page
  if (b.dataset.setsrc){ const want = b.dataset.setsrc === 'virtual' ? 'packs' : 'binder'; if (want !== PAGE) location.href = PAGE_URL[want] + '#set-' + view.set; return; }
  prefs.setView = b.dataset.setview;
  savePrefs(); renderSet(view.set); const nb = document.querySelector(`[data-setview="${b.dataset.setview}"],[data-setsrc="${b.dataset.setsrc}"]`); if (nb) nb.focus({preventScroll:true}); });

/* v23.7: The Overview is a modern Pokédex. One see-through device holds the collection value, the
   counts, the Buy list and the closest sets, then an Apps grid with every place in the menu. The Every set table follows. */
// v168: the drifting lights and grid behind a Pikadex screen (app.css .dx-lf); goes first inside every .dx-lcd
const DXLF = '<i class="dx-lf" aria-hidden="true"><i></i><i></i><i></i><i></i></i>';
const OV_APPS = [
  // hash, label, two gradient colours, glyph (24 grid, stroked; class f = frosted fill, d = solid white detail)
  ['sets', 'My Sets', '#6d7bff', '#7c3aed', '<rect class="f" x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect class="f" x="13" y="13" width="7" height="7" rx="2"/><circle class="d" cx="16.5" cy="7.5" r="1.3"/><circle class="d" cx="7.5" cy="16.5" r="1.3"/>'],
  ['collection', 'Whole collection', '#34d399', '#0e7490', '<rect class="f" x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M7 9.5h10M7 13h10M7 16.5h6"/><path d="M8 3h8"/>'],
  ['buy', 'Want list', '#fbbf24', '#ea580c', '<rect class="f" x="4.5" y="4" width="15" height="17" rx="2.5"/><path d="M9 4V3h6v1"/><path d="M7.8 9.6l1.3 1.3 2.4-2.4M7.8 15.1l1.3 1.3 2.4-2.4"/><path d="M13.6 10h3M13.6 15.5h3"/>'],
  ['snap', 'Snap', '#f472b6', '#e11d48', '<path class="f" d="M4 8h3.5l2-3h5l2 3H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.6"/><circle class="d" cx="12" cy="13" r="1.4"/><circle class="d" cx="17.7" cy="10.5" r=".9"/>'],
  ['cosmos', 'Pokéverse', '#a78bfa', '#3730a3', '<circle class="f" cx="12" cy="12" r="5"/><path d="M3.6 15.6c-1.6 2.1.1 3.1 3.1 2.4 3-.7 7.5-3 10.5-5.6s4.2-5 2.2-5.3c-.9-.1-2.2.2-3.6.9"/><circle class="d" cx="19" cy="18.5" r="1"/><circle class="d" cx="5" cy="5.5" r=".9"/><circle class="d" cx="9.6" cy="10.1" r=".9"/>'],
  ['game', 'Ripparoo', '#fb7185', '#ea580c', '<path class="f" d="M6.5 6.5l1.4-1.6 1.4 1.6 1.4-1.6 1.3 1.6 1.4-1.6 1.4 1.6 1.4-1.6 1.3 1.6V20a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1z"/><path d="M6.5 7v13a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V7"/><path class="d" d="M12 10.3l1.1 2.2 2.4.3-1.8 1.7.5 2.4-2.2-1.2-2.2 1.2.5-2.4-1.8-1.7 2.4-.3z"/>'],
  ['battle', 'Battle', '#fb7185', '#9f1239', '<path class="f" d="M13 2.5L5 13h6l-1 8.5L18 11h-6z"/><circle class="d" cx="5.5" cy="6" r="1"/><circle class="d" cx="18.5" cy="18" r="1"/><circle class="d" cx="19" cy="5.5" r=".7"/>'],
  ['vbinder', 'Virtual Collections', '#2dd4bf', '#0369a1', '<path class="f" d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3"/><path class="d" d="M12 6.6l1.1 2.2 2.4.3-1.8 1.7.5 2.4-2.2-1.2-2.2 1.2.5-2.4-1.8-1.7 2.4-.3z"/>'],
  ['sealed', 'Sealed Boxes', '#d97706', '#7c2d12', '<path class="f" d="M3.5 7.5L12 3.5l8.5 4L12 11.5z"/><path d="M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4z"/><path d="M12 11.5v9M7.8 5.5l8.4 4"/>'],
  // v179: Price history (/prices.html) has no tile: its trends are on Home, the collection, set pages and card pages, and the menu still links to it
  // v61 (restored from v30.7): souped-up "Don't press the button" game on its own page (/button.html)
  ['/button.html', "Don't Press", '#f87171', '#b91c1c', '<ellipse cx="12" cy="17" rx="8" ry="3"/><path class="f" d="M6 15.5V11a6 3 0 0 1 12 0v4.5"/><ellipse class="f" cx="12" cy="11" rx="6" ry="3"/><path class="d" d="M10.5 6.5l3 0"/>'],
];
// v53: the apps a phone leaves out
const V3D = 'the card page';
const LITE_OFF = new Set(['cosmos']);
// v32.2: the compact Multiverse lives on the Overview Pika-dex; it opens full screen
function ovCosmos(){
  return `<div class="dx-lcd ovcz">${DXLF}<div class="ovcz-h"><span class="dx-cl">Pokéverse</span><a class="ovcz-open" href="#cosmos">⛶ Full screen</a></div>
    <div class="czwrap"><div class="czstage" id="czstage"><canvas id="cosmos" aria-label="The Pokéverse, every era of the Pokémon TCG. Tap a universe to fly in, or open it full screen."></canvas>
      <div class="czctl"><button class="czbtn" data-czzoom="-1" aria-label="Zoom in" title="Zoom in">+</button><button class="czbtn" data-czzoom="1" aria-label="Zoom out" title="Zoom out">−</button><a class="czbtn" href="#cosmos" aria-label="Full screen" title="Full screen">⛶</a></div></div></div></div>`;
}
async function ovCosmosStart(){
  cz.fs = false; cz.mini = true;
  await bindCosmos();
}
/* v72.1: The big number is the cards' ungraded
   market value plus the sealed products' value (each product's PriceCharting sealed price in US$ times how many, as on Sealed Boxes;
   one with no price adds nothing). Under it: Cards, Sealed, Different cards. The sealed list arrives after the page draws, so
   ovValSync redraws the block. Today / This week count both since v74 (see ovChange). */
const sealedUsd = () => sealedLoaded ? slItems().reduce((n, x) => n + (+x.qty || 0) * (+x.usd || 0), 0) : 0;
function ovVal(cards, unique){ const sv = sealedUsd();
  return `<b id="ovvalb" data-c="${cards}" data-u="${unique}">${money(cards + sv)}</b><p class="ovchg" id="ovchg" aria-live="polite"></p><span class="ovlinks"><a class="ovall" href="#collection">See every card<i>, most valuable first</i> ›</a><a class="ovall" href="#duplicates"><i>My </i>duplicates ›</a><a class="ovall" href="#closest"><i>Sets </i>closest to complete ›</a></span>
            <div class="dx-two ovstats"><div><span>Cards</span><b>${money(cards)}</b></div><div><span>Sealed</span><b>${sealedLoaded ? money(sv) : '…'}</b></div><div><span>Different cards</span><b>${unique.toLocaleString()}</b></div></div>`; }
function ovValSync(){ const el = document.getElementById('ovvalb'); if (!el) return; const box = el.parentElement, chg = document.getElementById('ovchg'), keep = chg ? chg.innerHTML : '';
  const h = box.querySelector('h1'); box.innerHTML = ''; if (h) box.append(h); box.insertAdjacentHTML('beforeend', ovVal(+el.dataset.c || 0, +el.dataset.u || 0));
  const c2 = document.getElementById('ovchg'); if (c2) c2.innerHTML = keep; ovChange(); }
function renderOverview(){
  let copies=0,value=0,unique=0; const rows = ORDER.filter(realShown).map(k => { const st = stats(k); copies += st.copies; value += st.value; unique += st.full; return {k,st}; });
  const photo = ORDER.reduce((n,k) => n + Object.keys((owned[k] && owned[k].p) || {}).length, 0);
  const open = buy.filter(b => !b.got), openCost = open.reduce((n,b) => n + bCost(b), 0);
  const app = ([h, label, a, b, g]) => `<a class="pdx-app" href="${h.startsWith('/') ? h : pageOfView(h) === PAGE ? '#' + h : PAGE_URL[pageOfView(h)] + '#' + h}"><span class="pdx-ico" style="--a:${a};--b:${b}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${g}</svg>${h === 'buy' && open.length ? `<i class="pdx-badge">${open.length > 99 ? '99+' : open.length}</i>` : ''}</span><span class="pdx-an">${label}</span></a>`;
  /* v72: with the set progress list and the price note gone, the Apps screen moves to the left half under the Buy list and the
     Multiverse gets the whole right half. A phone has no Multiverse, so there the Apps stay in the lower half. */
  const apps = `<nav class="dx-lcd ovapps" aria-labelledby="ovapph">${DXLF}<h2 class="dx-cl" id="ovapph">Apps</h2><div class="pdx-apps">${OV_APPS.filter(a => !['cosmos', '/button.html'].includes(a[0]) && (!LITE || !LITE_OFF.has(a[0]))).map(app).join('')}</div></nav>`;
  $('#main').innerHTML = `
    ${ownedReady && !copies && !Object.keys(pend).length ? '<div class="note firstcard"><b>Your binder is empty.</b> Open a set and tap + beside a card you have, or take a photo and let Snap find it.<span><a class="btn" href="#sets">Add your first card</a><a class="btn ghost" href="#snap">Use a photo</a></span></div>' : ''}
    <div class="dexwrap ovdexwrap"><section class="dexdev ovdex" aria-labelledby="pdxh">
      <div class="dx-half dx-l">
        <div class="dx-top" aria-hidden="true"><span class="dx-lens"></span><span class="dx-led r"></span><span class="dx-led y"></span><span class="dx-led g"></span></div>
        <div class="dx-bezel"><span class="dx-dots" aria-hidden="true"><i></i><i></i></span>
          <div class="dx-lcd dx-cost ovval" title="${esc(META + (inCad() ? ` Shown in CA$ at ${FXR} per US$ (Bank of Canada, ${FXD}).` : ''))}">${DXLF}<h1 class="dx-cl" id="pdxh">Your collection · ${curName()} market, cards + sealed</h1>${ovVal(value, unique)}</div>
          <span class="dx-spk" aria-hidden="true"><i></i><i></i><i></i></span></div>
        <div id="ovclaim">${ovClaimHtml()}</div>
        <a class="dx-lcd dx-info ovdbuy" href="#buy">${DXLF}<span class="dx-cl">Want list</span><span class="ovdbuy-row"><b>${open.length} item${open.length === 1 ? '' : 's'} still to get</b><b class="ovdbuy-amt">${money(openCost)} ›</b></span>${pxNews() ? `<span class="ovdbuy-drop">${pxNews()}</span>` : ''}</a>
        ${LITE ? '' : apps}
        <div class="dx-ctl" aria-hidden="true"><span class="dx-btn"></span><span class="dx-pill r"></span><span class="dx-pill b"></span><span class="dx-pad"></span></div>
      </div>
      <div class="dx-hinge" aria-hidden="true"></div>
      <div class="dx-half dx-r">
        <div class="dx-dash ovdash">
          ${LITE ? '' : ovCosmos()}
          ${LITE ? apps : ''}
        </div>
        <div class="dx-low" aria-hidden="true"><span class="dx-w"></span><span class="dx-w"></span><span class="dx-yk"></span></div>
      </div>
    </section></div>
    <section class="tile ovtr" id="ovtr" aria-labelledby="ovtrh"${copies || !ownedReady || !sealedLoaded || slItems().length ? '' : ' hidden'}>${ovTrendHtml()}</section>
    ${photo ? `<div class="note"><b>${photo} cards are photo guesses.</b> Counts came from your 26 Nov binder photos, which couldn’t show holo or reverse holo, so every card was entered as Regular. Open a set and correct the finish to clear the tag.</div>` : ''}
    ${ovTable(rows)}`;
  pdxCover();
  if (!LITE) ovCosmosStart(); // v32.2; v53: not on phones
  if (buy.length){ loadWatch(); wantOffers(); }
  ovChange();
}
/* v31.4: The Pikadex starts closed. Its red cover shows for
   about a second, then swings open on its own; a tap or a key opens it at once. Once per visit (this tab), so going back to the
   Overview, or a redraw when prices arrive, never shows it again. */
let coverDone = (() => { try { return sessionStorage.getItem('ppb-cover') === '1'; } catch { return false; } })(), coverT = 0;
/* ---------- v72 The Pikadex's eye and the right half's rim ----------
   "That blue eye looking thing ... would look sweet if it blinked as if snapping a shutter when the mouse clicks and if it followed the
   cursor as if watching it closely": every .dx-lens gets an iris (.dx-eye) that leans toward the pointer, and any click or tap snaps a
   shutter across it. On a phone there is no cursor, so the iris looks toward each tap. Reduced motion: no following, no shutter.
   "The border on the right side of the Pikadex is wonky ... even the angled part needs the same beveled border": the right half's lid
   step was a CSS polygon, which can't round a corner and cuts the inset bevel off the slant and the top edge. Now the outline is measured:
   a rounded path clips the half and an SVG traces the same path with the bevel, so the rim runs all the way round. Where the layout
   stacks the halves (--lid is 0), the plain rounded box and its own bevel stay. */
const DX_STILL = () => window.PPB_still ? window.PPB_still() : matchMedia('(prefers-reduced-motion: reduce)').matches;
function dxRoundPath(pts){ // pts: [x, y, r]; a closed path with each corner rounded by r
  const n = pts.length; let d = '';
  for (let i = 0; i < n; i++){ const [x, y, r] = pts[i], [px, py] = pts[(i + n - 1) % n], [nx, ny] = pts[(i + 1) % n];
    const l1 = Math.hypot(px - x, py - y) || 1, l2 = Math.hypot(nx - x, ny - y) || 1, a = Math.min(r, l1 / 2), b = Math.min(r, l2 / 2);
    const ax = x + (px - x) / l1 * a, ay = y + (py - y) / l1 * a, bx = x + (nx - x) / l2 * b, by = y + (ny - y) / l2 * b;
    d += (i ? 'L' : 'M') + ax.toFixed(1) + ' ' + ay.toFixed(1) + 'Q' + x.toFixed(1) + ' ' + y.toFixed(1) + ' ' + bx.toFixed(1) + ' ' + by.toFixed(1); }
  return d + 'Z'; }
function dxRim(el){
  const on = getComputedStyle(el).getPropertyValue('--lid').trim() === '1', w = el.offsetWidth, h = el.offsetHeight;
  let svg = el.querySelector(':scope > .dx-rim');
  if (!on || !w || !h){ el.classList.remove('lid'); el.style.clipPath = ''; if (svg) svg.remove(); return; }
  const L = 22, x1 = w * .52, x2 = w * .64;
  const d = dxRoundPath([[0, 0, 10], [x1, 0, 10], [x2, L, 10], [w, L, 22], [w, h, 26], [0, h, 10]]);
  if (!svg){ svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'dx-rim'); svg.setAttribute('aria-hidden', 'true'); el.prepend(svg); }
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.innerHTML = `<path d="${d}" fill="none" stroke="rgba(90,6,22,.62)" stroke-width="9"/><path d="${d}" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="2.5"/>`
    + `<path d="M${(x1 + 10).toFixed(1)} 2.2L${(x2 - 4).toFixed(1)} ${L + 2.2}H${w - 22}" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="1.2" transform="translate(0 .4)"/>`;
  el.style.clipPath = `path('${d}')`; el.classList.add('lid'); }
const dxRO = typeof ResizeObserver === 'function' ? new ResizeObserver(es => { for (const e of es){ if (e.target.isConnected) dxRim(e.target); else dxRO.unobserve(e.target); } }) : null;
let dxEyes = [], dxQ = 0;
function dxScan(){ dxQ = 0;
  document.querySelectorAll('.dexdev .dx-r:not([data-rim])').forEach(el => { el.dataset.rim = '1'; dxRim(el); if (dxRO) dxRO.observe(el); });
  document.querySelectorAll('.dx-lens:not(:has(> .dx-eye))').forEach(l => l.insertAdjacentHTML('afterbegin', '<i class="dx-eye"></i>'));
  dxEyes = [...document.querySelectorAll('.dx-lens')]; }
function dxLook(x, y){ if (DX_STILL()) return;
  for (const l of dxEyes){ if (!l.isConnected) continue; const r = l.getBoundingClientRect(); if (!r.width) continue;
    const dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2), dist = Math.hypot(dx, dy) || 1, m = r.width * .17 * Math.min(1, dist / 260);
    l.style.setProperty('--ex', (dx / dist * m).toFixed(1) + 'px'); l.style.setProperty('--ey', (dy / dist * m).toFixed(1) + 'px'); } }
let dxLX = 0, dxLY = 0, dxLF = 0;
addEventListener('pointermove', e => { dxLX = e.clientX; dxLY = e.clientY; if (!dxLF) dxLF = requestAnimationFrame(() => { dxLF = 0; dxLook(dxLX, dxLY); }); }, {passive: true});
addEventListener('pointerdown', e => { dxLook(e.clientX, e.clientY); if (DX_STILL()) return;
  for (const l of dxEyes){ if (!l.isConnected) continue; l.classList.remove('snap'); void l.offsetWidth; l.classList.add('snap'); clearTimeout(l._snap); l._snap = setTimeout(() => l.classList.remove('snap'), 340); } }, {passive: true});
new MutationObserver(() => { if (!dxQ) dxQ = requestAnimationFrame(dxScan); }).observe(document.documentElement, {childList: true, subtree: true});
function pdxCover(){
  if (coverDone) return;
  const sec = $('#main .ovdex'); if (!sec) return;
  const c = document.createElement('button'); c.type = 'button'; c.className = 'pdx-cover'; c.setAttribute('aria-label', 'Open the Pikadex');
  c.innerHTML = '<span class="pdc-spine" aria-hidden="true"></span><span class="pdc-top" aria-hidden="true"><span class="pdc-lens"></span><span class="pdc-leds"><i></i><i></i><i></i></span></span>'
    + '<span class="pdc-mid"><svg viewBox="0 0 132 132" aria-hidden="true"><circle cx="66" cy="66" r="60" fill="rgba(255,255,255,.14)" stroke="#ffd84a" stroke-width="5"/><path d="M74 20 L40 72 H62 L54 112 L92 56 H70 Z" fill="#ffd84a" stroke="#fff4b8" stroke-width="3" stroke-linejoin="round"/></svg>'
    + '<b>Pikadex</b><small>Tap to open</small></span><span class="pdc-latch" aria-hidden="true"></span>';
  sec.append(c);
  c.addEventListener('click', openCover);
  if (!coverT) coverT = setTimeout(openCover, 1000);
  if (!pdxCover.k){ pdxCover.k = 1; addEventListener('keydown', () => { if (!coverDone) openCover(); }); }
}
function openCover(){
  if (coverDone) return;
  coverDone = true; clearTimeout(coverT); try { sessionStorage.setItem('ppb-cover', '1'); } catch {}
  const c = $('#main .pdx-cover'); if (!c) return;
  c.classList.add('open'); c.blur();
  setTimeout(() => c.remove(), RM ? 300 : 1100);
}
/* v18.2: "Cheapest sets to finish" is gone; the Every set table does its job. Every column sorts
   (tap a header, tap again to flip), newest release first by default, with Series and Released (26Q3) columns, small
   progress bars, a series filter and a totals row. Release dates come from public/setinfo.json (tools/build-setinfo.py). */
let relFile = null;
function relInfo(){
  if (!relFile){ relFile = {}; (setInfoFile = setInfoFile || fetch('/setinfo.json?v=' + DATA_V.setinfo, {credentials:'same-origin'}).then(r => r.ok ? r.json() : {sets:{}}).catch(() => ({sets:{}})))
    .then(f => { relFile = (f && f.sets) || {}; if ($('#ovtable')) renderOverview();
      else if (view.name === 'view' && !vfs){ const a = document.activeElement, q = a && a.id === 'vq' ? a.selectionStart : null; renderViewer(); if (q != null){ const n = $('#vq'); if (n){ n.focus(); n.setSelectionRange(q, q); } } } }); }
  return relFile;
}
function relOf(k){ const r = relInfo()[k]; return r && /^\d{4}-\d{2}/.test(r.released || '') ? r.released : null; }
const relLabel = d => d ? d.slice(2,4) + 'Q' + Math.ceil(+d.slice(5,7) / 3) : '–';
const OV_COLS = [
  // key, heading, first direction on tap, value used to sort (null sorts last either way)
  ['name', 'Set', 1, r => SETS[r.k].name.toLowerCase()],
  ['series', 'Series', 1, r => eraOf(r.k).toLowerCase()],
  ['rel', 'Released', -1, r => relOf(r.k)],
  ['owned', 'Owned', -1, r => r.st.copies],
  ['main', 'Main set', -1, r => SETS[r.k].partial ? null : r.st.main / (r.st.nmain || 1)],
  ['master', 'Master set', -1, r => SETS[r.k].partial ? null : r.st.master / (r.st.nmaster || 1)],
  ['value', 'Value', -1, r => r.st.value],
  ['full', 'To finish full set', 1, r => SETS[r.k].partial ? null : r.st.costFull],
  ['mast', 'To finish master set', 1, r => SETS[r.k].partial ? null : r.st.costMaster],
];
// v31.6: the same list as screens of the Pika-dex (Overview)
function ovBar(n, d){ const p = pct(n, d); return `<span class="ovpct"><span class="ovbar" aria-hidden="true"><i style="width:${Math.min(100, (n / (d || 1)) * 100).toFixed(1)}%"></i></span>${p}%</span>`; }
function ovTable(all){
  const so = prefs.ovSort || {k:'rel', d:-1}, col = OV_COLS.find(c => c[0] === so.k) || OV_COLS[2], ser = prefs.ovSeries || '';
  const series = [...new Set(all.map(r => eraOf(r.k)))];
  const rows = all.filter(r => !ser || eraOf(r.k) === ser).sort((a, b) => {
    const x = col[3](a), y = col[3](b);
    if (x == null || y == null) return (x == null) - (y == null) || SETS[a.k].name.localeCompare(SETS[b.k].name);
    return (x < y ? -1 : x > y ? 1 : 0) * so.d || SETS[a.k].name.localeCompare(SETS[b.k].name); });
  const full = rows.filter(r => !SETS[r.k].partial), sum = f => rows.reduce((n, r) => n + f(r), 0), fsum = f => full.reduce((n, r) => n + f(r), 0);
  const th = ([key, label], i) => { const on = col[0] === key, dir = on ? (so.d > 0 ? 'ascending' : 'descending') : 'none';
    return `<th${i > 2 ? ' class="r"' : ''} aria-sort="${dir}"><button class="ovsort${on ? ' on' : ''}" data-ovsort="${key}">${label}<span class="ovarr" aria-hidden="true">${on ? (so.d > 0 ? '▲' : '▼') : '↕'}</span></button></th>`; };
  const dash = '<td class="r num muted">–</td>';
  return `<div class="ovhead"><h2>Every set</h2>
    <select id="ovseries" aria-label="Show sets from one series"><option value="">All series (${all.length} sets)</option>${series.map(e => `<option value="${esc(e)}"${e === ser ? ' selected' : ''}>${esc(e)} (${all.filter(r => eraOf(r.k) === e).length})</option>`).join('')}</select></div>
    <div class="tablebox"><table id="ovtable" class="ovt"><thead><tr>${OV_COLS.map(th).join('')}</tr></thead><tbody>
    ${rows.map(({k, st}) => { const s = SETS[k], d = relOf(k);
      return `<tr><td><button class="linkbtn" data-set="${esc(k)}">${esc(s.name)}</button></td><td class="ovser">${esc(eraOf(k))}</td><td class="num" title="${d ? 'Released ' + esc(d) : 'Release date not on file'}">${relLabel(d)}</td><td class="r num">${st.copies}</td>${s.partial ? dash + dash : `<td class="r num">${ovBar(st.main, st.nmain)}</td><td class="r num">${ovBar(st.master, st.nmaster)}</td>`}<td class="r num">${money(st.value)}</td>${s.partial ? dash + dash : `<td class="r num">${money(st.costFull)}</td><td class="r num">${money(st.costMaster)}</td>`}</tr>`; }).join('') || '<tr><td colspan="9" class="empty">No sets match.</td></tr>'}
    </tbody><tfoot><tr><td>Total · ${rows.length} set${rows.length === 1 ? '' : 's'}</td><td></td><td></td><td class="r num">${sum(r => r.st.copies).toLocaleString()}</td><td class="r num">${ovBar(fsum(r => r.st.main), fsum(r => r.st.nmain))}</td><td class="r num">${ovBar(fsum(r => r.st.master), fsum(r => r.st.nmaster))}</td><td class="r num">${money(sum(r => r.st.value))}</td><td class="r num">${money(fsum(r => r.st.costFull))}</td><td class="r num">${money(fsum(r => r.st.costMaster))}</td></tr></tfoot></table></div>
    <p class="hint ovfoot">Tap a column heading to sort by it, and again to flip the order. Released is year and quarter (26Q3 = July to September 2026). Partial sets show – for completion and cost. Totals count the sets shown.</p>`;
}
document.addEventListener('click', e => { const b = e.target.closest('[data-ovsort]'); if (!b) return;
  const key = b.dataset.ovsort, c = OV_COLS.find(x => x[0] === key), so = prefs.ovSort || {k:'rel', d:-1};
  prefs.ovSort = so.k === key ? {k:key, d:-so.d} : {k:key, d:c[2]}; savePrefs(); renderOverview();
  const nb = document.querySelector(`[data-ovsort="${key}"]`); if (nb) nb.focus({preventScroll:true}); });
document.addEventListener('change', e => { if (e.target.id !== 'ovseries') return; prefs.ovSeries = e.target.value; savePrefs(); renderOverview(); });

/* ---------- the Want list page: its table is in pages/targets.js; the box-and-pack picker's taps are here ---------- */
document.addEventListener('click', e => { if (!e.target.closest('#main')) return;
  if (e.target.closest('#spopen')){ spOpen(); return; }
  const a = e.target.closest('[data-spadd]'); if (a){ spAdd(+a.dataset.spadd); } });
document.addEventListener('change', e => {
  if (e.target.id === 'spg'){ sp.g = +e.target.value; prefs.spG = sp.g; savePrefs(); sp.err = ''; spLoad(); }
  else if (e.target.id === 'spk'){ sp.kind = e.target.value; renderBuy(); } });
document.addEventListener('input', e => { if (e.target.id === 'spq'){ sp.q = e.target.value; renderBuy(); } });

/* ---------- snap: photo -> identify -> price or add ---------- */
// v87: Snap's code, about 100 KB, is pages/snap.js and loads the first time Snap is opened (or when a link to it is about to be
// pressed). Its buttons are still handled under "events" below: they only exist once that file has drawn them.
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');
let snap = {status:'idle', mode:'price', items:[], msg:'', src:null, rot:0, previewUrl:''};
function cardOf(code,num){ const s = SETS[code]; return s && s.cards.find(c => c.num === num); }
function have_(code,num){ return have(code,num); }
let snapCode = null;
const snapHere = () => typeof renderSnap === 'function';
const snapNeed = () => snapCode || (snapCode = new Promise((ok, no) => { const s = document.createElement('script');
  const bad = () => { snapCode = null; s.remove(); no(new Error('snap.js did not load')); };
  s.src = '/p/snap.js?v=' + DATA_V.snap; s.onload = () => snapHere() ? ok() : bad(); s.onerror = bad;   // signed out, the server answers with the sign-in page
  document.head.appendChild(s); }));
function openSnap(){
  if (snapHere()) return renderSnap();
  const say = html => { if (view.name === 'snap') $('#main').innerHTML = '<h1>Snap a card</h1>' + html; };
  say('<div class="drop"><span><span class="spin"></span> Opening Snap…</span></div>');
  return snapNeed().then(() => { if (view.name === 'snap') renderSnap(); },
    () => say('<div class="drop"><span class="status warn" role="alert" style="width:auto">Snap couldn’t load. Check your connection.</span><button type="button" class="btn" id="snapretry">Try again</button></div>'));
}
for (const ev of ['pointerover', 'pointerdown', 'focusin']) document.addEventListener(ev, e => {
  if (PAGE === 'binder' && !snapCode && e.target.closest && e.target.closest('a[href$="#snap"]')) snapNeed().catch(() => {}); }, {passive: true});

/* ---------- 3D viewer ---------- */
let vsel = null, vq = '', vfs = false;
// v18.3: vres = the ranked results a card was opened from (the arrows step through them); vlist = show the results page
let vres = null, vlist = false;
// v179: fin = the finish that was tapped, when the row was about one finish; the price and its chart open on it
function pickCard(code, num, fin){
  const h = have(code,num), c = cardOf(code,num), ph = photos[code + '-' + num];
  const owned1 = finsWithOwned(c, code, h).find(f => cnt(h,f) > 0);
  const saved = prefs.looks && prefs.looks[code + '-' + num], s = SETS[code];
  vsel = {code, num, tap: fin, wait: !ownedReady, finish: saved || fin || (ph && ph.finish) || owned1 || (s && c.num > s.printed ? 'FA' : defaultFinishOf(c, code)), pf: fin || owned1 || defaultFinishOf(c, code)};
}
/* v83 (review M6): a card has a page and an address of its own, #card-<SET>-<number>, so a reload or a shared link opens the same
   card. The arrows change the address in place, so Back still goes to the page the card was opened from. Virtual cards keep #view. */
const cardHash = () => '#card-' + encodeURIComponent(vsel.code) + '-' + vsel.num;
function openCard(){ if (location.hash !== cardHash()) location.hash = cardHash(); else renderViewer(); }
function flipCard(code, num){
  pickCard(code, num);
  if (!vfs && !layerOn && location.hash.startsWith('#card-')){ history.replaceState(history.state, '', cardHash()); if (navStack.length) navStack[navStack.length - 1] = cardHash(); }
  renderViewer();
}
function vgo(d){
  if (vsel && vsel.virt && fp.items && fp.items.length){ const n = fp.items.length, i = ((vsel.vi + d) % n + n) % n, it = fp.items[i];
    vsel = {code:it.code, num:it.num, finish:it.f, virt:true, vi:i}; return renderViewer(); }
  if (!vsel) return;
  if (vres && vres.length){ const i = vres.findIndex(r => r.code === vsel.code && r.num === vsel.num), n = vres.length, j = ((i < 0 ? 0 : i + d) % n + n) % n;
    return flipCard(vres[j].code, vres[j].num); }
  const list = SETS[vsel.code].cards;
  const i = list.findIndex(c => c.num === vsel.num); if (i < 0) return;
  let j = (i + d + list.length) % list.length; const p = pairOf(vsel.code, vsel.num);
  if (p && p.includes(list[j].num)) j = (j + d + list.length) % list.length;
  flipCard(vsel.code, list[j].num);
}
function setFs(on, fromPop){
  if (on && !vfs) pushLayer(); else if (!on && vfs && !fromPop) dropLayer();
  vfs = on; document.documentElement.style.overflow = on ? 'hidden' : '';
  try { if (on && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
        if (!on && document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); } catch(e){}
  renderViewer();
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && vfs && view.name === 'view') setFs(false); });
document.addEventListener('keydown', e => {
  if (view.name !== 'view' || !vsel) return;
  if (e.target.closest && e.target.closest('input,select,textarea')) return;
  if (e.key === 'ArrowRight'){ e.preventDefault(); vgo(1); }
  else if (e.key === 'ArrowLeft'){ e.preventDefault(); vgo(-1); }
  else if (e.key === 'f' || e.key === 'F') setFs(!vfs);
  else if (e.key === 'Escape' && vfs) setFs(false);
});
let SPR = null;
function realArtUrl(code, num, small){ const S = SETS[code]; if (S && S.img) return S.img[num] ? `/timg/${S.img[num].split('/').map(encodeURIComponent).join('/')}/${small ? 'low' : 'high'}.webp` : ''; return `/art/${encodeURIComponent(code)}/${num}${small ? '?s=small&v=3' : '?v=3'}`; }
function realArt(code, num, small){ const u = realArtUrl(code, num, small), hi = small ? realArtUrl(code, num) : ''; return u ? `<img class="face real" src="${u}"${hi && hi !== u ? ` data-hi="${hi}"` : ''} alt="" decoding="async" data-err="rm">` : ''; }
// v11: fetch and decode a pack's card pictures before they're flipped, so the plain placeholder face never flashes up
const preImgs = new Map();
function preloadImg(url){ if (!url) return Promise.resolve(false); let p = preImgs.get(url);
  if (!p){ p = new Promise(res => { const im = new Image(); im.decoding = 'async';
      im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => res(true)); im.onerror = () => { preImgs.delete(url); res(false); }; im.src = url; });
    preImgs.set(url, p); if (preImgs.size > 400) preImgs.delete(preImgs.keys().next().value); }
  return p; }
const withTimeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);
function cardUrls(code, num, small){ const ph = photos[code + '-' + num]; return [ph ? '/_blob/' + ph.asset : '', realArtUrl(code, num, small)].filter(Boolean); }
const preloadCard = (code, num, small) => Promise.all(cardUrls(code, num, small).map(preloadImg));
// waits until every picture inside el is decoded (or gives up after ms), so a flip never shows a half-loaded card
function imgsReady(el, ms){ const ims = [...el.querySelectorAll('img')];
  return withTimeout(Promise.all(ims.map(im => (im.complete ? Promise.resolve() : new Promise(r => { im.addEventListener('load', r, {once:true}); im.addEventListener('error', r, {once:true}); }))
    .then(() => im.isConnected && im.naturalWidth && im.decode ? im.decode().catch(() => {}) : null))), ms); }
function artHtml(c){ const u = SPR && c && c.d && SPR[c.d]; return u ? `<img class="spr" src="${u}" alt="" loading="lazy">` : '<span></span>'; }
function hueOf(code){ let h = 0; for (const ch of code) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; }
// v18.3: Best matches first. An exact name (or the name plus GX, ex, V…), then names that start with
// the search, then a word that starts with it, then anywhere in the name; within each, the priciest card first.
function searchCards(q){
  const n = norm(q); if (!n) return [];
  const m = q.match(/^\s*(\d+)\s*$/), lm = q.match(/^\s*#?([A-Za-z]{1,5})\s*-?\s*0*(\d+)\s*$/), w = norm2(q), out = []; // norm drops spaces; norm2 keeps words (only a-z, 0-9, spaces)
  const variant = w && new RegExp('^' + w + ' (ex|gx|v|vmax|vstar|break|lv ?x|prime|star|delta)$');
  for (const code of ORDER) for (const c of SETS[code].cards){
    const nm = norm(c.name), nw = norm2(c.name); let r = -1;
    if (m && c.num === +m[1]) r = 2;
    else if (lm && SETS[code].pre && SETS[code].pre.toLowerCase() === lm[1].toLowerCase() && c.num === +lm[2]) r = 0; // v56.2: SWSH223
    else if (nm === n || (variant && variant.test(nw))) r = 0; else if (nm.startsWith(n)) r = 1; else if (w && (' ' + nw).includes(' ' + w)) r = 2; else if (nm.includes(n)) r = 3;
    if (r >= 0) out.push({code, num:c.num, r, p:topPrice(c)});
  }
  return out.sort((a, b) => a.r - b.r || b.p - a.p).slice(0, 100);
}
// one result, laid out like a classic web search result: where it's from, the name as the link, then a line of detail
function vResult(r, i){
  const s = SETS[r.code], c = cardOf(r.code, r.num), h = have(r.code, r.num), d = relOf(r.code), inf = relInfo()[r.code];
  const rar = inf && inf.rar && inf.rar[r.num], own = finsWithOwned(c, r.code, h).filter(f => cnt(h, f) > 0), w = inBuy(r.code, r.num), art = realArtUrl(r.code, r.num, true);
  const p = c.reg != null ? c.reg : (r.p || null);
  return `<li><button class="vsr" data-view="${esc(r.code)}|${r.num}" data-vres="${i}">
    <span class="vsr-img">${art ? `<img src="${art}" alt="" loading="lazy" decoding="async" data-err="rm">` : ''}</span>
    <span class="vsr-txt"><span class="vsr-crumb">${esc(s.name)} › ${numLabel(s, c)}${d ? ' · ' + d.slice(0, 4) : ''} · ${esc(eraOf(r.code))}</span>
      <span class="vsr-name">${esc(c.name)}${c.num > s.printed ? ' <span class="star" title="Secret rare">★</span>' : ''}${photos[r.code + '-' + r.num] ? ' 📷' : ''}</span>
      <span class="vsr-snip">${rar ? esc(rar) + ' · ' : ''}${p != null ? 'Market ' + money(p) : 'No price yet'}${r.p && c.reg != null && r.p > c.reg + 0.005 ? ' (up to ' + money(r.p) + ' by finish)' : ''} · ${own.length ? `<b class="vsr-own">You have ${own.map(f => cnt(h, f) + ' ' + FIN_LABEL[f]).join(', ')}</b>` : 'Not in your binder'}${w ? ' · ★ On your Want list' : ''}</span></span></button></li>`;
}
const isLand = c => /\bBREAK\b/.test(c.name);
// two-card battlefields: neighbouring numbers with the same "Legendary ..." name (e.g. Delta Reign 94/95)
function pairOf(code, num){
  const s = SETS[code], c = cardOf(code, num); if (!c || !/^Legendary /.test(c.name)) return null;
  const a = s.cards.find(x => x.num === num - 1), b = s.cards.find(x => x.num === num + 1);
  if (a && a.name === c.name) return [a.num, num];
  if (b && b.name === c.name) return [num, b.num];
  return null;
}
function oneFace(code, num, finish, label){
  const s = SETS[code], c = cardOf(code, num), ph = photos[code + '-' + num];
  return `<div class="gen"><div class="gn">${esc(c.name)}</div><div class="art">${artHtml(c)}</div><div class="fin">${esc(label[finish] || finish)}</div><div class="meta"><span>${esc(s.name)}</span><span>${numLabel(s,c)}</span></div></div>` + (ph ? `<img class="face" src="/_blob/${esc(ph.asset)}" alt="Your photo of ${esc(c.name)}">` : '') + realArt(code, num);
}
// v18.3: The viewer had
// no sheen at all on collection cards (only virtual ones). Special rarities now get a full-card rainbow sheen that follows the
// tilt, plus a shimmering edge; a plain holo rare gets a lighter one. Rarity comes from setinfo.json; secret rares (number
// above the set's printed count) and a chosen full-art or gold look count too.
const SHINY_RAR = /ultra|secret|rainbow|illustration|hyper|shiny|amazing|radiant|prism|shining|ace spec|double rare|futuristic|holo (gx|ex|v|vmax|vstar)|break|mega_attack|pikachu rare|black white rare/i;
// v28: A glitter layer for 30th Celebration cards
const glint = (code, num) => code === '30CC' ? ' gl-gold' : code !== '30C' ? '' : num >= 23 && num <= 52 ? ' gl-pika' : num <= 128 ? ' gl-silver' : '';
// v58: the classes now give each card a metallic border (silver, or gold foil for 30CC) instead of a dotted layer over the whole card
function shineOf(code, num, finish){
  const s = SETS[code], inf = relInfo()[code], rar = (inf && inf.rar && inf.rar[num]) || '';
  // the boldest look, with glitter: secret rares (numbered past the set), special illustration, hyper, rainbow, gold and shiny ultra rares
  if ((s && num > s.printed) || /special illustration|hyper|rainbow|secret|gold|shiny ultra/i.test(rar) || finish === 'GD') return ' shiny bling';
  if (SHINY_RAR.test(rar) || finish === 'FA') return ' shiny';
  if (/^rare holo$/i.test(rar) || finish === 'H' || finish === 'RH') return ' shiny lite';
  return '';
}
/* v19: the start screen when no card is picked: your most valuable cards, a random one, searches to try, and what the viewer does */
function vStart(){
  const mine = [];
  for (const code of ORDER){ const o = owned[code] && owned[code].c; if (!o) continue;
    for (const num in o){ const c = cardOf(code, +num); if (!c) continue; const h = o[num]; if (!Object.keys(h).some(f => cnt(h, f) > 0)) continue;
      mine.push({code, num:+num, c, p: Math.max(0, ...Object.keys(h).filter(f => cnt(h, f) > 0).map(f => priceOf(c, f) ?? c.reg ?? 0))}); } }
  mine.sort((a, b) => b.p - a.p);
  const top = mine.slice(0, 10), rnd = mine.length ? mine[Math.floor(Math.random() * mine.length)] : null;
  const tile = m => { const art = realArtUrl(m.code, m.num, true);
    return `<li><button class="vst-card" data-view="${esc(m.code)}|${m.num}"><span class="vst-img">${art ? `<img src="${art}" alt="" loading="lazy" decoding="async" data-err="rm">` : ''}<span class="vst-fb">${esc(m.c.name)}</span></span><span class="vst-nm">${esc(m.c.name)}</span><span class="vst-p num">${m.p ? money(m.p) : '–'}</span></button></li>`; };
  const tries = ['Pikachu', 'Charizard', 'Mewtwo', 'Eevee', 'Gengar', 'Greninja'];
  return `<div class="vstart">
    <section class="tile vst-hi"><h2>Look at any card up close</h2><p>Pick one below, or search for a name or number. The card turns as you drag it (or tilt your phone), foils shine, and you can see its Pokémon's history.</p>
      <div class="vst-acts">${rnd ? `<button class="btn" data-view="${esc(rnd.code)}|${rnd.num}">Surprise me</button>` : ''}${top[0] ? `<button class="btn ghost" data-view="${esc(top[0].code)}|${top[0].num}">My best card</button>` : ''}<a class="btn ghost" href="#sets">Browse my sets</a></div></section>
    ${top.length ? `<section class="tile"><h2>Your most valuable cards</h2><ul class="vst-row">${top.map(tile).join('')}</ul></section>` : ''}
    <section class="tile"><h2>Try a search</h2><div class="vst-tries">${tries.map(t => `<button class="vst-try" data-vqs="${t}">${t}</button>`).join('')}</div></section>
  </div>`;
}
document.addEventListener('click', e => { const t = e.target.closest('[data-vqs]'); if (!t) return; vq = t.dataset.vqs; vlist = true; vres = null; renderViewer(); window.scrollTo(0, 0); });
function renderViewer(){
  if (vsel && vsel.wait && ownedReady) pickCard(vsel.code, vsel.num, vsel.tap);   // opened by its address, before the counts had arrived
  const showList = !!vq.trim() && (vlist || !vsel), res = showList ? searchCards(vq) : [];
  let stageHtml = vStart(), info = '';
  if (showList) stageHtml = `<div class="vserp"><p class="vserp-n">${res.length ? `${res.length === 100 ? 'The top 100' : res.length} result${res.length === 1 ? '' : 's'} for “${esc(vq.trim())}”, best matches first` : `No card matches “${esc(vq.trim())}”.`}</p><ol class="vsrlist">${res.map(vResult).join('')}</ol></div>`;
  else if (vsel && cardOf(vsel.code, vsel.num)){
    const s = SETS[vsel.code], c = cardOf(vsel.code, vsel.num), ph = photos[vsel.code + '-' + vsel.num], h = have(vsel.code, vsel.num);
    const fins = finsWithOwned(c, vsel.code, h).concat(['FA','GD']);
    const label = {...FIN_LABEL, FA:'Full art', GD:'Gold'};
    const pair = pairOf(vsel.code, vsel.num), shape = pair ? ' pair' : isLand(c) ? ' land' : '';
    const face = pair ? pair.map(n => `<div class="half${n === vsel.num ? ' cur' : ''}">${oneFace(vsel.code, n, vsel.finish, label)}</div>`).join('') : oneFace(vsel.code, vsel.num, vsel.finish, label);
    const V = vsel.virt && fp.items && fp.items[vsel.vi] ? fp.items[vsel.vi] : null;
    const RI = !V && vres ? vres.findIndex(r => r.code === vsel.code && r.num === vsel.num) : -1;
    const list = s.cards, pos = V ? vsel.vi + 1 : RI >= 0 ? RI + 1 : list.findIndex(x => x.num === c.num) + 1, of = V ? fp.items.length : RI >= 0 ? vres.length : list.length;
    const vprice = () => { const v = priceOf(c, vsel.finish) ?? c.reg; return v != null ? 'Price: ' + money(v) : 'Price: –'; };
    const vinfo = V ? `<span class="vpill">✦ Virtual</span> <span class="vk2">${esc(label[V.f] || FIN_LABEL[V.f] || V.f)} · ${V.slab ? `best copy PSA ${V.slab.grade ?? 10}${typeof GRADE_NAME !== 'undefined' && GRADE_NAME[V.slab.grade ?? 10] ? ' ' + esc(GRADE_NAME[V.slab.grade ?? 10]) : ''}, cert ${esc(V.slab.cert)}, est. ${money(V.v)}${V.k > 1 ? ` · ×${V.k} copies` : ''}` : `${V.k ? `×${V.k}` : 'missing'}`} in your Virtual Collections</span>` : '';
    const vcop = V && typeof vbCopiesHtml === 'function' ? vbCopiesHtml(V.code, V.num, V.f) : '';
    const vgr = V && (!V.slab || vbRawN(V.code, V.num, V.f)) ? vGradeBtn(V.code, V.num, V.f, priceOf(c, V.f) ?? c.reg ?? 0) : '';
    const stageCore = `<div class="stage" id="stage" style="--hue:${hueOf(vsel.code)}"><div class="bgcard idle${shape}" id="bgcard" aria-hidden="true">${face}</div><div class="card3d idle${shape}${V ? ' virt' : shineOf(vsel.code, vsel.num, vsel.finish)}${glint(vsel.code, vsel.num)} f-${esc(vsel.finish)}" id="card3d" style="--hue:${hueOf(vsel.code)}">${face}<div class="shine"></div><div class="glare"></div>${V ? finBadge(V.f) : ''}</div></div>`;
    if (vfs){
      $('#main').innerHTML = `<div class="vfs" role="dialog" aria-label="Full screen card viewer"><div class="fsmid">${stageCore}<button class="fsarrow l" data-vgo="-1" aria-label="Previous card">‹</button><button class="fsarrow r" data-vgo="1" aria-label="Next card">›</button></div>
        <button class="iconbtn fsclose" data-vfs="0" title="Exit full screen (Esc)">✕ Close</button>${vcop ? `<button class="iconbtn fscopies" data-vfs="0" data-tocopies="1">📒 ${V.k > 1 ? V.k + ' copies' : V.slab ? 'Graded copy' : 'My copy'}</button>` : ''}${V && (!V.slab || vbRawN(V.code, V.num, V.f)) ? vGradeBtn(V.code, V.num, V.f, priceOf(c, V.f) ?? c.reg ?? 0, 'fsgrade') : ''}${cz.ret ? '<button class="iconbtn fsret" id="czret">← Multiverse</button>' : ''}
        <div class="fspanel${V ? ' virt' : ''}"><div class="fsname"><b>${esc(c.name)}</b><small>${esc(s.name)} · ${numLabel(s,c)} · ${pos}/${of}${V ? ' in your Virtual Collections' : RI >= 0 ? ' results' : ''}</small></div>${V ? `<div class="fsp">${vprice()}</div><div class="fsvirt">${vinfo}</div>${vgr}${vcop}<div class="fsrow"><button class="gyrobtn" id="vback">← Virtual Collections</button>${gyroBtn()}</div>` : `<div class="fsp">${priceLine(c)}</div><div class="fsfins">${fsSteppers(c, h)}</div>${gyroBtn()}`}</div></div>`;
      setTimeout(czPrice, 0); return bindStage();
    }
    stageHtml = `${stageCore}
      <div class="vnav"><button data-vgo="-1" aria-label="Previous card">‹</button><span class="pos">${pos} / ${of}${RI >= 0 ? ' results' : ''}</span><button data-vgo="1" aria-label="Next card">›</button><button data-vfs="1" title="Full screen (F)">⛶ Full screen</button>${gyroBtn()}</div>
      <p class="hint" style="text-align:center">${LITE ? 'Swipe sideways' : `Tilt with your mouse or finger${gyroOK() ? ', or turn on “Tilt with phone”' : ''}. Swipe sideways`} or use the arrow keys to flip through ${V ? 'your Virtual Collections' : RI >= 0 ? 'your search results' : esc(s.name)}.</p>`;
    if (V) info = `<div class="bar virt"><div class="lbl">${esc(s.name)} · ${numLabel(s,c)}</div><div class="val"><b>${esc(c.name)}</b></div>
      <p>${vinfo}</p><p class="sub">${vprice()}</p>${vgr}${vcop}
      <p class="hint">Won in the pack game. Your real collection doesn’t change.</p><button class="linkbtn" id="vback">← Back to the pack game</button></div>`;
    else info = `<div class="bar"><div class="lbl">${esc(s.name)} · ${numLabel(s,c)}</div><div class="val"><b>${esc(c.name)}</b></div>
      <div class="vcount"><div class="lbl">You have</div><div class="fins">${finsWithOwned(c, vsel.code, h).map(f => { const n = cnt(h,f); return `<span class="st ${n?'has':''}"><span class="k">${esc(FIN_LABEL[f])}</span><button data-vc="-" data-f="${f}" aria-label="One less ${esc(FIN_LABEL[f])} ${esc(c.name)}">−</button><span class="n">${n}</span><button data-vc="+" data-f="${f}" aria-label="One more ${esc(FIN_LABEL[f])} ${esc(c.name)}">+</button></span>`; }).join('')}</div></div>
      <section class="cpx" id="cpx" aria-label="Price" data-card="${esc(vsel.code)}|${vsel.num}">${cpxHtml(vsel.code, vsel.num)}</section>
      ${PAGE === 'binder' ? `<div class="cwant" id="cwant">${cardWant(vsel.code, vsel.num, cwFin())}</div>` : ''}
      ${c.d ? `<div class="dexpeek" id="dexpeek"><span class="hint">Loading Pokémon history…</span></div>` : ''}
      <p class="hint">Card scans come from the free TCGdex and Pokémon TCG API databases. If a card has no scan yet, a stand-in face is shown.</p>
      <button class="linkbtn" data-set="${esc(vsel.code)}">Open ${esc(s.name)}</button></div>`;
  }
  const back = PAGE === 'binder' ? tgKeep() : null;
  $('#main').innerHTML = `
    <div class="czhead"><h1>${LITE || (!showList && vsel && cardOf(vsel.code, vsel.num)) ? 'Card' : '3D viewer'}</h1>${cz.ret ? '<button class="btn" id="czret">← Back to the Multiverse</button>' : ''}</div>
    <div class="viewer v3${showList ? ' listing' : ''}${!showList && !(vsel && cardOf(vsel.code, vsel.num)) ? ' blank' : ''}">
      <div class="vstage">${stageHtml}</div>
      ${!showList && vsel && cardOf(vsel.code, vsel.num) && cardOf(vsel.code, vsel.num).d ? `<section class="dexhist tile" id="dexhist" data-dex="${cardOf(vsel.code, vsel.num).d}" aria-labelledby="dxh" tabindex="-1"><h2 class="dxh" id="dxh">📖 Pokémon history</h2><div class="dxbody"><p class="hint">Loading…</p></div></section>` : ''}
      <div class="vctl">
        ${!showList && vres && vsel ? `<button class="btn vtores" id="vtores">← Back to Results</button>` : `<input id="vq" type="search" placeholder="Search any card, e.g. Lugia" value="${esc(vq)}" aria-label="Search cards">`}
        ${showList ? '' : info}
      </div>
    </div>
`;
  setTimeout(czPrice, 0); setTimeout(() => { const h = $('#dexhist'); if (h) loadDex(h); }, 0); cpxLoad(); if (back) back();
  const qi = $('#vq'); if (qi) qi.addEventListener('input', () => { vq = qi.value; vlist = true; const pos = qi.selectionStart; renderViewer(); const n = $('#vq'); n.focus(); n.setSelectionRange(pos,pos); });
  bindStage();
}
/* ---------- v83: Price over time on the card page. /api/prices/card/<SET>/<number> sends only this card's readings, so phones get a
   chart too without loading the Price history page. v146: one finish at a time with buttons
   for the others, the 90-day low to high shaded, the 90-day average dashed; the hollow dot is the 29 Nov PriceCharting value.
   v179: the price and its chart are one block for the finish that was tapped. The price is the app's own (priceOf), the same one the
   totals use, and is the line's last point; the price shows at once and the chart follows. ---------- */
const cpx = {got: new Map(), t: 0, r: '1M', more: false};
const CPX_BACK = {'1W': 7, '1M': 30, '3M': 90, '1Y': 365, All: 0}, CPX_SAY = {'1W': '7 days', '1M': '30 days', '3M': '90 days', '1Y': 'a year', All: 'the first reading'};
const cpxDay = (d, y) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', {day: 'numeric', month: 'short', ...(y ? {year: 'numeric'} : {}), timeZone: 'UTC'});
function cpxHtml(code, num){
  const S = SETS[code], c = cardOf(code, num), h = have(code, num), g = cpx.got.get(code + '|' + num), order = Object.keys(FIN_LABEL);
  const fins = [...new Set([...finsWithOwned(c, code, h), ...Object.keys((g && g.s) || {})])].sort((a, b) => (order.indexOf(a) + 99) % 99 - (order.indexOf(b) + 99) % 99);
  const f = fins.includes(vsel && vsel.pf) ? vsel.pf : fins[0], now = priceOf(c, f), n = cnt(h, f), name = x => FIN_NAME[x] || FIN_LABEL[x] || x;
  const seg = (attr, list, on, label) => `<div class="cpx-r" role="group" aria-label="${label}">${list.map(([k, l]) => `<button type="button" ${attr}="${k}" aria-pressed="${k === on}">${l}</button>`).join('')}</div>`;
  const live = PXC.live(c, f), pts = (g && g.s && g.s[f]) || [], day = live ? pts.filter(p => !p[2]).map(p => [p[0], p[1]]) : [], snap = pts.filter(p => p[2]);
  if (day.length) day[day.length - 1][1] = now;
  const last = day.length ? day[day.length - 1][0] : '', back = CPX_BACK[cpx.r];
  // from the last reading on or before the first day of the range, as the lists do
  let i0 = 0; if (back) for (let i = 0; i < day.length; i++) if (day[i][0] <= PXC.ago(last, back)) i0 = i;
  const d = day.slice(i0), s = d.length && !back ? snap : [], df = d.length > 1 ? now - d[0][1] : null, far = d.length > 1 && PXC.between(d[0][0], last) > 300;
  // where the price is from: TCGplayer (daily, with its day), or the 29 Nov PriceCharting snapshot
  const src = live ? 'TCGplayer market, ' + fmtDay(c.pd) : S.tcg ? 'TCGplayer market' : S.cur === 'USD' ? 'TCGplayer market, 11 Dec' : 'PriceCharting, 29 Nov';
  const head = now != null ? `<b>${money(now)}</b>` : c.eur != null ? `<b>${hideVals ? '€ ••' : '€' + (+c.eur).toFixed(2)}</b>` : `<b>${S.tcg && !c.priced ? 'Checking…' : 'No price yet'}</b>`;
  const chg = !g ? '' : g.err ? '' : day.length === 1 ? '<span>History starts today</span>' : df == null ? '<span>No history yet</span>'
    : `<span class="ch ${Math.abs(df) < .005 ? '' : df > 0 ? 'up' : 'dn'}">${Math.abs(df) < .005 ? 'No change' : (df > 0 ? '▲ ' : '▼ ') + money(Math.abs(df)) + (d[0][1] > 0 ? ` (${Math.abs(df / d[0][1] * 100).toFixed(1)}%)` : '')}</span> <span>since ${esc(cpxDay(d[0][0], far))}</span>`;
  const top = `<div class="lbl">Price</div>${fins.length > 1 ? seg('data-cpxf', fins.map(x => [esc(x), esc(name(x))]), esc(f), 'Finish') : ''}
    <p class="cpx-p" aria-live="polite">${head} ${chg}</p>
    <p class="hint cpx-src">${fins.length === 1 ? esc(name(f)) + ' · ' : ''}${now != null ? src + (inCad() ? ', from US$' : ', US$') : c.eur != null ? 'Cardmarket trend' : 'TCGplayer has no price for this one'}${n > 1 && now != null ? ` · your ${n} copies ${money(now * n)}` : ''}</p>`;
  if (!g) return top + '<div class="cpx-w"><p class="hint cpx-n">Loading the chart…</p></div>';
  if (g.err) return top + '<p class="hint cpx-n">Couldn’t load the price history. <button type="button" class="linkbtn" id="cpxagain">Try again</button></p>';
  if (!day.length) return top + `<p class="hint cpx-n">${n || inBuy(code, num) ? 'The chart starts with the next daily reading.' : 'Daily readings start the day after a card goes in your binder or on your Want list.'}</p>`;
  if (day.length === 1) return top + '<p class="hint cpx-n">The first daily reading is in. The chart needs a second one, tomorrow.</p>';
  const all = [...d, ...s], q = day.filter(p => p[0] >= PXC.ago(last, 90)).map(p => p[1]), st = q.length > 1 ? {lo: Math.min(...q), hi: Math.max(...q), avg: q.reduce((a, b) => a + b, 0) / q.length} : null, band = cpx.more && st;
  const W = 340, H = 190, L = 58, R = 10, T = 12, B = 24, t = x => Date.parse(x + 'T12:00:00Z');
  let x0 = Math.min(...all.map(p => t(p[0]))), x1 = Math.max(...all.map(p => t(p[0]))); const ys = [...all.map(p => p[1]), ...(band ? [st.lo, st.hi] : [])]; let y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (x1 - x0 < 864e5) x0 -= 2592e5;
  const pad = (y1 - y0) * .1 || Math.max(.05, y1 * .1); y0 = Math.max(0, y0 - pad); y1 += pad;
  const X = x => (L + (t(x) - x0) / (x1 - x0) * (W - L - R)).toFixed(1), Y = v => (T + (1 - (v - y0) / (y1 - y0)) * (H - T - B)).toFixed(1);
  const grid = [0, 1, 2, 3].map(i => { const v = y0 + (y1 - y0) * i / 3; return `<line class="g" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 6}" y="${+Y(v) + 4}" text-anchor="end">${axisMoney(v)}</text>`; }).join('');
  const iso = ms => new Date(ms).toISOString().slice(0, 10), mid = [0, .5, 1].map((k, i) => `<text x="${L + (W - L - R) * k}" y="${H - 6}" text-anchor="${['start', 'middle', 'end'][i]}">${esc(far ? new Date(x0 + (x1 - x0) * k).toLocaleDateString('en-CA', {month: 'short', year: 'numeric', timeZone: 'UTC'}) : cpxDay(iso(x0 + (x1 - x0) * k)))}</text>`).join('');
  const shade = band ? `<rect class="b" x="${L}" width="${W - L - R}" y="${Y(st.hi)}" height="${Math.max(1, Y(st.lo) - Y(st.hi)).toFixed(1)}"/><line class="a" x1="${L}" x2="${W - R}" y1="${Y(st.avg)}" y2="${Y(st.avg)}"/>` : '';
  const line = (d.length > 1 ? `<polyline points="${d.map(p => X(p[0]) + ',' + Y(p[1])).join(' ')}"/>` : '') + `<circle class="d" cx="${X(last)}" cy="${Y(now)}" r="4"/>` + s.map(p => `<circle class="s" cx="${X(p[0])}" cy="${Y(p[1])}" r="4.5"/>`).join('');
  return `${top}<div class="cpx-w"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`${name(f)} price, ${cpxDay(d[0][0], far)} to ${cpxDay(last, far)}: ${money(d[0][1])} to ${money(now)}`)}">${shade}${grid}${mid}${line}</svg></div>
    ${seg('data-cpxr', Object.keys(CPX_BACK).map(r => [r, r]), cpx.r, 'Time range')}
    ${back && PXC.between(d[0][0], last) < back - 7 ? `<p class="hint">Readings go back to ${esc(cpxDay(d[0][0]))}, not yet ${CPX_SAY[cpx.r]}.</p>` : ''}
    ${st ? `<details class="cpx-m"${cpx.more ? ' open' : ''}><summary>90-day low, high and average</summary><dl class="cpx-s"><div><dt>90-day low</dt><dd>${money(st.lo)}</dd></div><div><dt>90-day high</dt><dd>${money(st.hi)}</dd></div><div><dt>90-day average</dt><dd>${money(st.avg)}</dd></div><div><dt>Readings</dt><dd>${day.length}</dd></div></dl>
    <p class="hint">On the chart: shaded from the low to the high, dashed at the average.</p></details>` : ''}${s.length ? '<p class="hint">Hollow dot: PriceCharting’s value on 29 Nov, a different source.</p>' : ''}`;
}
// a price beside a chart's grid line, short
const axisMoney = v => { const n = inCad() ? v * FXR : v; return hideVals ? '••' : '$' + (n >= 1000 ? NF2.format(n).replace(/\.\d+$/, '') : NF2.format(n)); };
document.addEventListener('toggle', e => { if (e.target.matches && e.target.matches('.cpx-m') && cpx.more !== e.target.open){ cpx.more = e.target.open; cpxDraw(); } }, true);
function cpxDraw(){ const el = $('#cpx'); if (el){ const [code, num] = el.dataset.card.split('|'); el.innerHTML = cpxHtml(code, +num); } }
function cpxLoad(){
  clearTimeout(cpx.t); const el = $('#cpx'); if (!el) return;
  const k = el.dataset.card, g = cpx.got.get(k); if (g && Date.now() - g.at < (g.err || !Object.keys(g.s).length ? 30000 : 600000)) return;
  cpx.t = setTimeout(async () => {   // a moment's wait, so flipping quickly through a set doesn't ask for every card on the way
    let r = null; const [code, num] = k.split('|');
    try { const a = await fetch('/api/prices/card/' + encodeURIComponent(code) + '/' + num, {credentials: 'same-origin'}); if (a.ok) r = await a.json(); } catch {}
    cpx.got.set(k, r && r.s ? {s: r.s, at: Date.now()} : {s: {}, err: 1, at: Date.now()}); if (cpx.got.size > 200) cpx.got.delete(cpx.got.keys().next().value);
    const now = $('#cpx'); if (now && now.dataset.card === k) cpxDraw();
  }, 220);
}
document.addEventListener('click', e => {
  const r = e.target.closest('[data-cpxr]'); if (r){ cpx.r = r.dataset.cpxr; cpxDraw(); $(`[data-cpxr="${cpx.r}"]`)?.focus({preventScroll: true}); return; }
  const fb = e.target.closest('[data-cpxf]'); if (fb && vsel){ vsel.pf = fb.dataset.cpxf; cpxDraw(); $(`[data-cpxf="${vsel.pf}"]`)?.focus({preventScroll: true}); return; }
  if (e.target.closest('#cpxagain')){ const el = $('#cpx'); if (el){ cpx.got.delete(el.dataset.card); cpxDraw(); cpxLoad(); } } });
/* ---------- v10.8: Pokémon history (data built once by tools/build-dex.mjs into /dex/<n>.json) ---------- */
const dexCache = {}; let histOpen = false; // v10.8.1: Closed on every page load, remembered only while flipping cards
const longDate = iso => { const d = new Date(iso + 'T12:00:00Z'); return isNaN(d) ? iso : d.toLocaleDateString('en-US', {year:'numeric', month:'long', day:'numeric', timeZone:'UTC'}); };
async function loadDex(el){
  const d = +el.dataset.dex, body = el.querySelector('.dxbody'); if (!d || el.dataset.loaded == d) return;
  let j = dexCache[d];
  if (!j){ try { const r = await fetch('/dex/' + d + '.json', {credentials:'same-origin'}); j = r.ok ? await r.json() : null; } catch { j = null; } if (j) dexCache[d] = j; }
  if (!el.isConnected || +el.dataset.dex !== d) return;
  const pk = $('#dexpeek');
  if (!j){ body.innerHTML = '<p class="hint">No history saved for this Pokémon yet.</p>'; if (pk) pk.remove(); return; }
  el.dataset.loaded = d; el.querySelector('.dxh').textContent = '📖 ' + j.name + ' history';
  if (pk){ const t0 = (j.text || [])[0] || '', m = t0.match(/^(.{20,240}?[.!?])(\s|$)/), first = m ? m[1] : t0.length > 220 ? t0.slice(0, 200).replace(/\s+\S*$/, '') + '…' : t0;
    pk.innerHTML = `<span class="dxmeta">#${String(j.dex).padStart(4, '0')}${j.gen ? ' · Generation ' + esc(j.gen) : ''}</span>${esc(first)}<br><button type="button" class="learn" data-learn="1" aria-controls="dexhist">📖 Learn more about ${esc(j.name)}</button>`; }
  const a = (u, t) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}</a>`;
  const an = j.anime, tc = j.tcg;
  body.innerHTML = `<p class="dxmeta">#${String(j.dex).padStart(4, '0')}${j.gen ? ' · Generation ' + esc(j.gen) : ''}</p>
    ${(j.text || []).map(t => `<p>${esc(t)}</p>`).join('')}
    <ul class="dxfacts">
      <li><b>Anime debut</b><span>${an ? `${a(an.url, (an.ep ? esc(an.ep) + ' ' : '') + (an.title ? '“' + esc(an.title) + '”' : ''))}${an.jp ? `<br><small>Aired in Japan ${esc(an.jp)}${an.us ? ', in the US ' + esc(an.us) : ''}</small>` : ''}` : j.animePrior ? 'Not in the TV series yet' : 'Not in Bulbapedia’s anime debut list'}${j.animePrior ? `<br><small>First seen in ${a(j.animePrior.url, esc(j.animePrior.ep) + (j.animePrior.title ? ' “' + esc(j.animePrior.title) + '”' : ''))}</small>` : ''}</span></li>
      <li><b>First card</b><span>${tc ? `${a(tc.url, esc(tc.card) + ', ' + esc(tc.set) + ' #' + esc(tc.num))}<br><small>Set released ${esc(longDate(tc.date))} (first English card in a regular set, not counting promos)</small>` : 'Not found'}</span></li>
    </ul>
    <p class="hint">Text quoted from ${a(j.page, 'Bulbapedia')} (CC BY-NC-SA 2.5). Anime debut from ${a(j.sources.anime, 'Bulbapedia’s debut list')}; first card from the ${a(j.sources.tcg, 'Pokémon TCG API data')}.</p>`;
}
// v15: "Learn more" on the placard brings the history panel into view (it sits beside the card on wide screens, below it on phones)
document.addEventListener('click', e => { if (!e.target.closest('[data-learn]')) return; const h = $('#dexhist'); if (!h) return;
  if (matchMedia('(max-width:900px)').matches) scrollTo({top: h.getBoundingClientRect().top + scrollY - (parseInt(getComputedStyle(document.documentElement).getPropertyValue('--hh')) || 52) - 64, behavior: RM ? 'auto' : 'smooth'});
  else { const b = h.querySelector('.dxbody'); if (b) b.scrollTop = 0; } h.focus({preventScroll: true}); h.classList.remove('flash'); void h.offsetWidth; h.classList.add('flash'); });
function bindStage(){
  const st = $('#stage'), card = $('#card3d'), bg = $('#bgcard');
  if (!st || !card) return;
  let idleT, sx = 0, sy = 0, t0 = 0;
  const idle = on => { for (const el of [card,bg]) if (el) el.classList.toggle('idle', on); };
  const rest = () => { idle(true); st.style.setProperty('--rx','0deg'); st.style.setProperty('--ry','0deg'); };
  // v10.2: moves are applied once per frame (no transition while moving), so the card keeps up with the finger
  const apply = (x,y) => { idle(false); st.style.setProperty('--ry', ((x - .5) * 36).toFixed(1) + 'deg'); st.style.setProperty('--rx', ((.5 - y) * 36).toFixed(1) + 'deg'); st.style.setProperty('--mx', (x*100).toFixed(1) + '%'); st.style.setProperty('--my', (y*100).toFixed(1) + '%');
    st.style.setProperty('--bx', ((.5 - x) * 40).toFixed(1) + 'px'); st.style.setProperty('--by', ((.5 - y) * 30).toFixed(1) + 'px');
    clearTimeout(idleT); idleT = setTimeout(rest, gyro.on ? 600 : 2500); };
  let pend = null, rq = 0, down = false;
  // v53: the phone version shows the card flat
  const tilt = (x,y) => { if (LITE) return; pend = [x,y]; if (!rq) rq = requestAnimationFrame(() => { rq = 0; if (pend && st.isConnected) apply(pend[0], pend[1]); pend = null; }); };
  const fromPointer = e => { const r = card.getBoundingClientRect(); tilt(Math.min(1,Math.max(0,(e.clientX - r.left) / r.width)), Math.min(1,Math.max(0,(e.clientY - r.top) / r.height))); };
  st.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || down) fromPointer(e); });
  st.addEventListener('pointerleave', e => { if (!down) rest(); });
  st.addEventListener('pointercancel', () => { down = false; rest(); });
  st.addEventListener('pointerdown', e => { down = true; sx = e.clientX; sy = e.clientY; t0 = Date.now(); try { st.setPointerCapture(e.pointerId); } catch {} fromPointer(e); });
  st.addEventListener('pointerup', e => { down = false; const dx = e.clientX - sx, dy = e.clientY - sy;
    if (t0 && Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy) && Date.now() - t0 < 700) vgo(dx < 0 ? 1 : -1); t0 = 0; if (e.pointerType !== 'mouse') rest(); });
  stageTilt = (x,y) => { if (!down && st.isConnected) tilt(x,y); };
}
/* ---------- v10.3: light and dark mode (Auto follows the phone or computer setting) ---------- */
const darkMQ = matchMedia('(prefers-color-scheme: dark)');
// v91: smoked glass is dark by day and by night, so the switch picks the lake photo (html data-sky); see.js sets both before the page draws
function applyTheme(){
  if (window.PPB_theme) window.PPB_theme();
  const m = ['light','dark'].includes(prefs.theme) ? prefs.theme : 'auto';
  for (const b of document.querySelectorAll('[data-lake]')) b.setAttribute('aria-pressed', String(b.dataset.lake === m));
}
applyTheme();
try { darkMQ.addEventListener('change', applyTheme); } catch { darkMQ.addListener && darkMQ.addListener(applyTheme); }
document.addEventListener('click', e => { const b = e.target.closest('[data-lake]'); if (!b) return; prefs.theme = b.dataset.lake; savePrefs(); applyTheme(); });
/* ---------- v10.2: tilt the phone to tilt the card (and nudge the background) ---------- */
let stageTilt = null;
const gyro = {on:false, b0:null, g0:null, sx:0, sy:0};
const gyroOK = () => !LITE && typeof DeviceOrientationEvent !== 'undefined' && matchMedia('(pointer:coarse)').matches;
const gyroBtn = () => gyroOK() ? `<button data-gyro="1" class="gyrobtn" aria-pressed="${gyro.on}">📱 Tilt with phone: ${gyro.on ? 'on' : 'off'}</button>` : '';
function gyroRead(e){
  if (e.beta == null || e.gamma == null) return;
  let b = e.beta, g = e.gamma; const ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
  if (ang === 90) [b, g] = [-g, b]; else if (ang === -90 || ang === 270) [b, g] = [g, -b];
  if (gyro.b0 == null){ gyro.b0 = b; gyro.g0 = g; }
  const cl = v => Math.max(-1, Math.min(1, v / 25));
  gyro.sx += (cl(g - gyro.g0) - gyro.sx) * .35; gyro.sy += (cl(b - gyro.b0) - gyro.sy) * .35;
  if (stageTilt && view.name === 'view') stageTilt(.5 + gyro.sx / 2, .5 + gyro.sy / 2);
}
function gyroSet(on){
  const done = ok => { gyro.on = ok; gyro.b0 = gyro.g0 = null; gyro.sx = gyro.sy = 0; removeEventListener('deviceorientation', gyroRead);
    if (ok) addEventListener('deviceorientation', gyroRead); prefs.gyro = ok; savePrefs(); if (view.name === 'view' && vsel) renderViewer(); };
  // iPhone asks for permission, and only from a tap, so this call happens inside the click
  if (on && typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function')
    DeviceOrientationEvent.requestPermission().then(r => { if (r !== 'granted') status('Motion access was refused. You can allow it in Safari’s settings for this site.', true); done(r === 'granted'); }).catch(() => done(false));
  else done(!!on);
}
document.addEventListener('click', e => { if (e.target.closest('[data-gyro]')) gyroSet(!gyro.on); });
// Android needs no permission, so a saved "on" comes back by itself; an iPhone has to be tapped on again
if (prefs.gyro && gyroOK() && !(typeof DeviceOrientationEvent.requestPermission === 'function')) setTimeout(() => gyroSet(true), 0);
// v12: The pack screen shows the game money left, next to the pack's price
function opBal(){ if (!op) return; const b = op.el.querySelector('#opbal'); if (!b) return;
  const w = op.cfg.isNew ? (vstateLoaded ? vstate.wallet : null) : game.wallet; b.innerHTML = w == null ? '' : '<span class="bl">Balance </span>' + money(w); rvStats(); }
// v11.3: No finish words on the cards; the shine shows it
function finBadge(f){ return ''; const t = FIN_BADGE[f]; return t ? `<span class="finb fb-${fpKind(f)}" aria-hidden="true"><span class="fl">✦ ${t}</span><span class="fs">✦ ${FIN_SHORT[f] || 'BALL'}</span></span>` : ''; }

/* ---------- pack opening: original pack art, tear, deal into a 3x3 binder page ---------- */
// v53: RM follows Still screen live (it was read once at load, so turning Still screen on left the motion running until a reload)
const RM_now = () => (window.PPB_still ? window.PPB_still() : matchMedia('(prefers-reduced-motion: reduce)').matches);
let RM = RM_now();
new MutationObserver(() => { RM = RM_now(); }).observe(document.documentElement, {attributes: true, attributeFilter: ['class']});
let op = null;
/* v20.9. iOS Safari reloads a tab that uses too much
   memory, so on a phone: the boards use the small card scans (the big one loads only for the full-screen show and "see it big"), and
   the page under the rip screen stops drawing (CSS, ".opening" below). If the page does reload, nothing is lost: vstate.pend holds the
   pack's cards until Keep or Sell, and the next load puts them in the virtual binder (recoverPend). Each reload mid-open, error and
   sign-out is logged to D1 vgame/errlog so the next report can be read rather than guessed. */
const OP_LITE = () => matchMedia('(max-width: 820px), (pointer: coarse)').matches;
function opPend(){ if (!op || op.settled || !op.cfg.isNew) return null;
  const cards = op.packs.flat().filter(e => e && e.code && !e.graded && !(e.slab && e.done))
    .map(e => e.slab ? {code:e.code, num:e.num, f:e.f, v:e.v, raw:e.raw, mult:e.mult, grade:e.grade, slab:e.slab} : {code:e.code, num:e.num, f:e.f, v:e.v});
  return {id: op.pid, at:new Date().toISOString(), title:String(op.cfg.title || ''), cards}; }
function opMark(){ try { if (op && !op.settled) sessionStorage.setItem(LSK('ppb-op'), JSON.stringify({at:Date.now(), title:op.cfg.title, n:op.n || 1, view:view.name})); else sessionStorage.removeItem(LSK('ppb-op')); } catch {} }
function errLog(step, extra){
  try { const row = {at:new Date().toISOString(), step, page:PAGE, view:view.name, op:!!op, n: op ? op.n || 1 : 0, i: op ? op.i : null, lite: OP_LITE(), mem: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
      ua:navigator.userAgent.slice(0, 120), ...(extra || {})};
    // v32.1 (price audit item 5): send only the new row; the Worker adds it on top of the stored log (POST /api/log), so tabs
    // and devices no longer overwrite each other. Rows that can't be sent yet (signed out, offline) wait and go with the next one.
    errLog.pend = (errLog.pend || []).concat(row).slice(-20); errLogSend();
  } catch (e) {}
}
function errLogSend(){ const rows = errLog.pend; if (!rows || !rows.length || errLog.busy) return; errLog.busy = true;
  fetch('/api/log', {method:'POST', headers:{'Content-Type':'application/json', 'X-Req':'1'}, credentials:'same-origin', body: JSON.stringify({rows: rows.slice().reverse()})})
    .then(r => { errLog.busy = false; if (r.ok){ errLog.pend = (errLog.pend || []).slice(rows.length); errLogSend(); } }, () => { errLog.busy = false; }); } // rows logged meanwhile go next
addEventListener('error', e => { if (errLog.n > 20) return; errLog.n = (errLog.n || 0) + 1; errLog('error', {msg: String(e.message || e.type).slice(0, 200), src: String(e.filename || '').split('/').pop() + ':' + e.lineno + ':' + e.colno}); });
addEventListener('unhandledrejection', e => { if (errLog.n > 20) return; errLog.n = (errLog.n || 0) + 1; const r = e.reason; errLog('reject', {msg: String(r && (r.message || r.code) || r).slice(0, 200)}); });
// once the wallet and the virtual binder are both loaded: a pack left mid-open by a reload goes to the binder, as closing early would
let vbLoaded = false, bootChecked = false;
// Daily streak. v19.7: day n of an
// unbroken run pays $1,000 + n × $1,000 ($2,000, $3,000, $4,000…), with no top; a missed day starts again at day 1.
// A brand-new wallet starts at $1,000,000 ("Start me with a budget of $1 million for testing purposes").
// v24: a five-day
// ladder that repeats (day 6 pays $10K again); a missed day still starts again at day 1. A brand-new wallet is $0, so the
// first thing to do is claim day 1. GAME_ERA marks game records written from v24 on: older ones (from before the reset, or
// from a tab still running the old page) are ignored here and refused by the worker, so the old wallet can't come back.
const LADDER = [10000, 25000, 50000, 75000, 100000];
const dailyAmt = n => LADDER[(Math.max(1, n) - 1) % LADDER.length];
const DAILY = 0;
const GAME_ERA = 2;
// McDonald's promo cards only come in Happy Meals, not in packs you can buy, so the game leaves those sets out (v24)
// v25: sets added only so the shop's packs pull from their own set (shopOnly in sets.json) stay out of My Sets and the Overview
// until you own a card from one. They are still in search, the pack game and the virtual binder.
const realShown = code => !!SETS[code] && !joinedAway(code) && (!SETS[code].shopOnly || Object.values((owned[code] && owned[code].c) || {}).some(h => Object.values(h || {}).some(n => +n > 0)));
/* v40: The gold-border Classic Collection keeps its own set code 30CC, so saved counts, packs and prices are unchanged. On the pages it is part of 30th Celebration: its 30 cards show
   on that set's page, count in its totals, and it has no tile of its own. #set-30CC opens 30th Celebration at that section. */
const JOINED = {'30C': '30CC'}, JOIN = {'30CC': '30C'};
const joinedAway = code => !!(JOIN[code] && SETS[JOIN[code]]);
const gameSet = code => !!(SETS[code] && !SETS[code].promo && !/mcdonald/i.test(SETS[code].name || '')); // v56.2: Black Star Promos aren't in packs either
const vb = {};                         // virtual binder: code -> {c:{num:{f:n}}}
let vstate = {wallet:DAILY, day:'', opened:0, spent:0, won:0, sold:0, daily:LADDER[0], era:GAME_ERA};
let vstateLoaded = false, fpCache = null, fpKey = '';
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); };
// v47: The sounds now live in public/fx.js (window.PPBFX), made in the browser
// with bells, pads, a sub boom, foil crinkle and a real rip. This stand-in passes each call on, and stays quiet when Sound is off.
// The v12.2 sine-beep engine it replaces is in git history (before v47).
const sfx = new Proxy({}, {get: (_, k) => (...a) => { const F = window.PPBFX; if (!F) return null;
  if (k === 'unlock') return F.unlock(); if (prefs.mute) return null; const f = F.sfx[k] || (k === 'ultra' && F.sfx.big); return f ? f(...a) : null; }});
function sparks(x, y, n, big){
  if (RM) return; if (window.PPBFX) return window.PPBFX.sparks(x, y, n, big); // v47: one effects canvas (fx.js); the dots below are the fallback
  const cols = ['#1fc3d6','#e8235c','#2fbf5f','#e3e93a','#7fd0ff','#ffffff'];
  for (let i = 0; i < n; i++){ const s = document.createElement('div'); s.className = 'spark'; s.style.left = x + 'px'; s.style.top = y + 'px'; s.style.background = cols[i % cols.length];
    document.body.appendChild(s); const a = Math.random() * Math.PI * 2, d = (big ? 160 : 90) + Math.random() * (big ? 260 : 140);
    s.animate([{transform:'translate(-50%,-50%) scale(1) rotate(0)', opacity:1},{transform:`translate(${Math.cos(a)*d}px,${Math.sin(a)*d + 60}px) scale(.3) rotate(${Math.random()*720}deg)`, opacity:0}],
      {duration:700 + Math.random()*700, easing:'cubic-bezier(.1,.7,.3,1)'}).onfinish = () => s.remove(); }
}
const dayStr = off => { const d = new Date(); d.setDate(d.getDate() + off); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); };
function streakInfo(){
  const t = today(), last = vstate.lastClaim || '', sd = +vstate.streakDay || 0;
  if (last === t) return {claimed:true, day:sd};
  return {claimed:false, day: last === dayStr(-1) && sd >= 1 ? sd + 1 : 1};
}
function claimDaily(btn){
  if (!vstateLoaded || !db) return; const s = streakInfo(); if (s.claimed) return;
  const amt = dailyAmt(s.day);
  vstate.streakDay = s.day; vstate.lastClaim = today(); vstate.day = today(); vstate.wallet = +(vstate.wallet + amt).toFixed(2); saveVState();
  sfx.unlock(); sfx.big();
  if (btn && !RM){ const r = btn.getBoundingClientRect(); sparks(r.left + r.width/2, r.top + r.height/2, 40, true);
    const f = document.createElement('div'); f.className = 'claimfx'; f.textContent = '+' + money(amt); f.style.left = (r.left + r.width/2) + 'px'; f.style.top = r.top + 'px'; document.body.appendChild(f);
    f.animate([{transform:'translate(-50%,0) scale(.6)',opacity:0},{transform:'translate(-50%,-40px) scale(1.15)',opacity:1,offset:.3},{transform:'translate(-50%,-90px) scale(1)',opacity:0}],{duration:1500}).onfinish = () => f.remove(); }
  fp.msg = `Day ${s.day} claimed: ${money(amt)} added to your game money.`;
  if (view.name === 'game') renderGame(); else { ovClaimed = true; ovClaimSync(); }
}
/* v157: The daily prize can be claimed on Home as soon as the app opens. The row only shows while today's prize
   is waiting; claiming it here turns the row into a link to Ripparoo until the page is opened again. The last claimed day is kept in
   this browser, so the row's space is held while the game loads and nothing on the page jumps. */
let ovClaimed = false;
const claimSeen = d => { try { if (d) localStorage.setItem(LSK('ppb-claim'), d); return localStorage.getItem(LSK('ppb-claim')) || ''; } catch { return ''; } };
function ovClaimHtml(){
  if (!vstateLoaded) return claimSeen() === today() ? '' : '<div class="dx-lcd ovclaim wait">' + DXLF + '<span class="dx-cl">Daily prize</span><span class="ovdbuy-row"><b>Checking today’s prize…</b></span></div>';
  const s = streakInfo(); if (s.claimed) claimSeen(vstate.lastClaim);
  if (!s.claimed) return `<button type="button" class="dx-lcd ovclaim" id="claim">${DXLF}<span class="dx-cl">Daily prize · day ${s.day}</span><span class="ovdbuy-row"><b>${money(dailyAmt(s.day)).replace('.00', '')} of game money is waiting</b><b class="ovclaim-go">Claim</b></span></button>`;
  return ovClaimed ? `<a class="dx-lcd ovclaim done" href="/packs#game">${DXLF}<span class="dx-cl">Daily prize</span><span class="ovdbuy-row"><b>Claimed, back tomorrow</b><b>Ripparoo ›</b></span></a>` : '';
}
function ovClaimSync(){ const el = document.getElementById('ovclaim'); if (!el) return; const h = ovClaimHtml(), had = el.contains(document.activeElement);
  if (el.innerHTML !== h) el.innerHTML = h; if (had) el.querySelector('a,button')?.focus({preventScroll: true}); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) ovClaimSync(); });
/* ---------- game saving ---------- */
/* v99: money and virtual cards are saved together. They used to be separate saves, so a page holding an old copy could sell cards for
   nothing (the cards went, the money was refused), open a pack it never paid for, or wipe cards another device had just added.
   Everything one tap changes now goes to the server as one save (POST /api/vgame/save): the wallet, slabs and shop whole, and only the
   changes to card counts. It says which copy it was made from (`base`, the server's `rev`); all of it lands or none of it does. If the
   server's copy is newer, this page loads that one and says so (gameRefused). A save that can't be sent waits here and is tried again. */
let vsRev = 0, vsWait = 0, vsSoon = false, vsBusy = false, vsGone = false, vsLate = false, vsTry = 0, vsT = 0;
// the Battle page can build a deck from the virtual binder, so its deck screen is drawn again once those cards are in
let btCards = false; function battleCards(){ if (PAGE !== 'battle' || btCards || !vbLoaded || !vstateLoaded || !window.PPBBattle) return; btCards = true; if (view.name === 'battle' && view.sub !== 'school') window.PPBBattle.render(); }
const vsQ = [], vsDirty = new Set(), vbSeen = {}, vsPacks = new Set();   // vbSeen: the counts already sent or loaded; vsPacks: packs opened on this page
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 12).padEnd(10, '0');
const copyOf = o => JSON.parse(JSON.stringify(o || {}));
function saveVB(code){ vsDirty.add(code); saveVState(); }
// saved once the tap that called it is done, so all it changed is in one save
function saveVState(){ opBal(); if (op) opMark(); if (!db || vsSoon) return; vsSoon = true; queueMicrotask(vsPack); }
function vbPut(cards){ for (const e of cards){ vb[e.code] = vb[e.code] || {c:{}}; const h = vb[e.code].c[e.num] = vb[e.code].c[e.num] || {}; h[e.f] = (+h[e.f] || 0) + 1; vsDirty.add(e.code); } }
// the cards of a pack that was still open (saved in vstate.pend) go in the binder
function pendKeep(p){
  delete vstate.pend; const cards = (p && Array.isArray(p.cards) ? p.cards : []).filter(e => e && e.code && e.num != null && e.f), slabs = cards.filter(e => e.slab && e.slab.cert);
  slabs.forEach(e => { vstate.slabs = vstate.slabs || []; if (!vstate.slabs.some(x => x.cert === e.slab.cert)) vstate.slabs.unshift({code:e.code, num:e.num, f:e.f, raw:e.raw, v:e.v, mult:e.mult, grade:e.grade ?? 10, cert:e.slab.cert, date:e.slab.date}); });
  vbPut(cards.filter(e => !e.slab));
  vstate.won = +((vstate.won || 0) + cards.filter(e => !e.slab).reduce((t, e) => t + (+e.v || 0), 0)).toFixed(2);
  return cards; }
function vbChanges(){ const out = {};
  for (const code of vsDirty){ const now = (vb[code] || {}).c || {}, was = vbSeen[code] || {}, d = {};
    for (const num of new Set([...Object.keys(now), ...Object.keys(was)])) for (const f of new Set([...Object.keys(now[num] || {}), ...Object.keys(was[num] || {})])){
      const k = (+(now[num] || {})[f] || 0) - (+(was[num] || {})[f] || 0); if (k) (d[num] = d[num] || {})[f] = k; }
    if (Object.keys(d).length) out[code] = d; vbSeen[code] = copyOf(now); }
  vsDirty.clear(); return out; }
function vsPack(){
  vsSoon = false; if (vsGone) return;   // the newest copy is on its way and replaces what this page has
  // a pack open on another device or page is saved here too: its cards go in the binder now, so this save can't lose them
  const pd = opPend(), old = vstate.pend; if (old && !vsPacks.has(old.id)) pendKeep(old);
  if (pd) vstate.pend = pd; else delete vstate.pend;
  vstate.era = GAME_ERA; const state = copyOf(vstate); for (const k of ['rev', 'base', 'op', 'txlog']) delete state[k];
  vsWait++; vsQ.push({id: newId(), state, cards: vbChanges()}); vsSend(); }
async function vsSend(){
  if (vsBusy || !vsQ.length) return; vsBusy = true; clearTimeout(vsT);
  while (vsQ.length){ const q = vsQ[0]; let r;
    try { r = await db.saveGame({...q, base: vsRev}); }
    catch (e){ vsBusy = false; const code = String(e && e.code || '');
      if (code === 'auth') return;
      if (/^http_4(?!08|29)|quota/.test(code)){ if (code !== 'http_409') errLog('gameSave', {code}); return gameRefused(code === 'http_409'); }
      status('Couldn’t save your game yet. Check your connection: this page keeps trying, so leave it open.', true);
      vsT = setTimeout(vsSend, [2000, 5000, 15000, 30000][Math.min(vsTry++, 3)]); return; }
    vsRev = vstate.rev = r.rev; vsQ.shift(); vsWait--; if (op && q.state.pend && q.state.pend.id === op.pid) op.paid = true;
    if (vsTry){ vsTry = 0; status('Saved. Your game is up to date.'); } }
  vsBusy = false;
  if (vsLate){ vsLate = false; db.reload('vgame').catch(() => {}); db.reload('vbinder').catch(() => {}); } }
addEventListener('online', () => vsSend());
// nothing in the queue was saved: load the newest copy, and close an open pack without counting it twice
async function gameRefused(old){
  vsQ.length = 0; vsWait = 0; vsTry = 0; vsLate = false; vsDirty.clear(); vsGone = true;
  const o = op && op.cfg.isNew ? op : null;
  for (let i = 0; ; i++){ try { await db.reload('vgame'); await db.reload('vbinder'); break; } catch (e){ if (e && e.code === 'auth') return; await new Promise(r => setTimeout(r, Math.min(30000, 2000 * (i + 1)))); } }
  vsGone = false; let m = old ? 'Your game changed on another tab or device, so this page loaded the newest copy. Your last tap here didn’t count: nothing was sold or spent.' : 'That couldn’t be saved, so this page went back to your last saved game.';
  if (o){ const p = vstate.pend, mine = p && p.id === o.pid; let n = 0;
    if (op === o){ o.settled = true; closeOpening(); }
    if (mine){ n = pendKeep(p).length; saveVState(); }
    m += mine ? ` The ${n} card${n === 1 ? '' : 's'} from the pack you had open ${n === 1 ? 'is' : 'are'} in your Virtual Collections.` : o.paid ? ' The pack you had open was already put in your Virtual Collections there.' : ' The pack you had open is closed, and you weren’t charged for it.'; }
  document.querySelectorAll('.toast').forEach(t => t.remove());   // “Sold …” isn’t true any more
  status(m, true); toast(m); render(); }
/* ---------- end of game saving ---------- */
const fp = {msg:'', recent:[], bset:'', page:0, bl:''};
const isTen = sl => (sl.grade ?? 10) === 10;
/* v79: Five places. Each place shows its own pages in a
   row of links under the header; the Pokéverse, the 3D viewer, Price history and Don't Press are tiles in the menu. */
const PLACES = {
  cards: [['/#sets', 'Sets', ['sets', 'set']], ['/#collection', 'Whole collection', ['coll']], ['/#sealed', 'Sealed', ['sealed']], ['/#compare', 'Compare binders', ['compare']], ['/#duplicates', 'Duplicates', ['dupes']], ['/#closest', 'Closest to complete', ['closest']]],
  add: [['/#snap', '📷 Take a photo', ['snap']], ['/#addnum', '🔢 Type numbers', []], ['/#sealed', '📦 Sealed product', []], ['/#import', '📥 Import a list', ['import']]],
  want: [['/#buy', 'Want list', ['buy']]],
  play: [['/packs#game', 'Ripparoo', ['game']], ['/packs#shop', 'Pika Mart', ['shop']], ['/packs#vbinder', 'Virtual Collections', ['vbinder']], ['/battle', 'Battle', ['battle']], ['/trade', 'Trade Counter', []]],
};
const placeOf = v => v === 'overview' ? 'home' : v === 'view' && vsel && !vsel.virt ? 'cards' : Object.keys(PLACES).find(p => PLACES[p].some(x => x[2].includes(v))) || '';
/* v103: A dot on Play and on the Battle link while a match waits for me.
   Asked for on opening a page, on coming back to it, once a minute while it is in view, and when the Battle page says something changed. */
const turns = {n: 0, off: false, at: 0};
function drawTurns(){
  document.querySelectorAll('[data-place="play"]').forEach(a => { a.toggleAttribute('data-turn', turns.n > 0); if (turns.n) a.setAttribute('aria-label', 'Play: a Battle match is waiting for you'); else a.removeAttribute('aria-label'); });
}
async function askTurns(){
  if (turns.off || document.hidden) return; turns.at = Date.now();
  try { const r = await fetch('/api/duels/waiting', {cache: 'no-store'}); if (r.status !== 200){ turns.off = r.status === 401 || r.status === 403 || r.status === 404; return; }
    const n = (await r.json()).n | 0; if (n !== turns.n){ turns.n = n; drawTurns(); drawPlaces(); } } catch { /* offline: the next look will tell */ }
}
setTimeout(askTurns, 1500); setInterval(askTurns, 60000);
addEventListener('ppb-turn', askTurns);
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - turns.at > 10000) askTurns(); });
function drawPlaces(){
  const p = placeOf(view.name);
  document.querySelectorAll('[data-place]').forEach(a => { if (a.dataset.place === p) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const n = $('#secnav'); if (!n) return; n.hidden = !PLACES[p] || PLACES[p].length < 2 || view.name === 'view';
  const h = PLACES[p] ? PLACES[p].map(([href, t, vs]) => `<a href="${href}"${vs.includes(view.name) ? ' aria-current="page"' : ''}${href === '/battle' && turns.n ? ' data-turn aria-label="Battle: a match is waiting for you"' : ''}>${t}</a>`).join('') : '';
  if (n.dataset.h !== h){ n.dataset.h = h; n.innerHTML = h; const c = n.querySelector('[aria-current]'); if (c) n.scrollLeft = Math.max(0, c.offsetLeft - 60); }
}
function render(){
  drawPlaces();
  if (!czHere() && cz.raf){ cancelAnimationFrame(cz.raf); cz.raf = 0; } // v32.2: the compact Multiverse also runs on the Overview
  if (view.name !== 'cosmos' && cz.fs){ cz.fs = false; document.documentElement.style.overflow = ''; try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch(e){} }
  for (const t of ['view','cosmos','help']) $('#tab-' + t)?.setAttribute('aria-current', (view.name === t || (t === 'sets' && view.name === 'set')) ? 'page' : 'false');
  if (view.name === 'snap'){ if (PAGE !== 'binder') return; renderSetList(); return openSnap(); }
  if (view.name !== 'view' && vfs){ vfs = false; try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch(e){} }
  if (view.name === 'view'){ renderSetList(); return renderViewer(); }
  if (view.name === 'cosmos'){ renderSetList(); cz.mini = false; if (!cz.fs){ cz.fs = true; cz.auto = true; document.documentElement.style.overflow = 'hidden'; } return renderCosmos(); }
  if (view.name === 'compare'){ if (PAGE !== 'binder') return; renderSetList(); return renderCompare(); } // v42
  if (view.name === 'sealed'){ renderSetList(); return $('.sealed') ? slDraw() : renderSealed(); }
  // v20: the Pack game shop lives in public/shop.js
  if (view.name === 'shop'){ renderSetList(); return window.renderShop ? window.renderShop() : ($('#main').innerHTML = '<p class="empty">Loading the shop…</p>'); }
  if (view.name === 'battle'){ renderSetList(); return renderBattle(); }
  if (view.name === 'find'){ if (PAGE !== 'binder') return; renderSetList(); return renderFind(); }   // v91: pages/find.js
  if (view.name === 'coll'){ if (PAGE !== 'binder') return; renderSetList(); return renderColl(); }   // v57
  if (view.name === 'dupes' || view.name === 'closest'){ if (PAGE !== 'binder') return; renderSetList(); return view.name === 'dupes' ? renderDupes() : renderClosest(); }   // v173: pages/dupes.js
  if (view.name === 'import'){ if (PAGE !== 'binder') return; renderSetList(); return openImport(); }   // v181: pages/import.js
  if (view.name === 'help'){ if (PAGE !== 'binder') return; renderSetList(); return renderHelp(); }   // v177: pages/help.js
  renderSetList();
  if (view.name === 'game') return renderGame();
  if (view.name === 'vbinder') return renderVBinder();
  if (view.name === 'set'){ if (!SETS[view.set]) view.set = prefs.lastSet && SETS[prefs.lastSet] ? prefs.lastSet : ORDER[0]; renderSet(view.set);
    if (Date.now() - anJump < 8000) setTimeout(anLand, 60); }
  else if (view.name === 'buy'){ if (PAGE === 'binder') renderBuy(); }   // pages/targets.js
  else if (view.name === 'sets') renderSets();
  else renderOverview();
}

/* v157: a table's headings stay in view under the header while you scroll it. .tablebox scrolls sideways, and headings inside a box that
   scrolls can only stick to that box, so a table that fits its box gets .fits (the box stops scrolling). One that is too wide keeps
   its sideways scroll. Checked when the page draws a table and when the window changes. */
function tblFit(){ for (const b of document.querySelectorAll('#main .tablebox')){ const t = b.querySelector('table'); if (!t) continue; b.classList.toggle('fits', t.scrollWidth <= b.clientWidth + 1); } }
{ const go = () => { let q = 0; new MutationObserver(() => { q = q || requestAnimationFrame(() => { q = 0; tblFit(); }); }).observe($('#main'), {childList: true}); addEventListener('resize', tblFit); if (document.fonts) document.fonts.ready.then(tblFit); }; go(); }

let anJump = 0;
// v79: Add > Type numbers. The page draws again while it loads (cards, then prices), so for eight seconds the box is found and focused
// again; v157: with its set's name just under the header, and any tap or scroll of yours ends it
function anLand(){ const n = $('#addnum'), a = document.activeElement; if (Date.now() - anJump > 8000 || view.name !== 'set' || !n || (a && a !== document.body && !a.closest('.secnav,.dock'))) return;
  n.closest('.addnum').scrollIntoView({block:'start'}); n.focus({preventScroll:true}); }
for (const ev of ['pointerdown', 'wheel', 'touchmove']) addEventListener(ev, () => { anJump = 0; }, {passive: true});
let jumpSub = false, jumpT = 0;
function route(){
  let h = location.hash.slice(1);
  // v31: a search started on another page arrives as #find=<words>
  if (h.startsWith('find=')){ Object.assign(fsS, {kind: 'card', q: decodeURIComponent(h.slice(5)), num: '', set: '', era: '', n: 0, go: 1}); history.replaceState(history.state, '', '#find'); h = 'find'; }
  if (h === 'grades'){ history.replaceState(history.state, '', '#collection'); h = 'collection'; }   // v157: the Graded prices page is gone; an old link opens the whole collection
  if (!h) h = PAGE === 'packs' ? 'game' : PAGE === 'battle' ? 'battle' : '';
  if (h.startsWith('set-')) { let code = h.slice(4); if (joinedAway(code)) { history.replaceState(history.state, '', '#set-' + JOIN[code]); code = JOIN[code]; jumpSub = true; } if (SETS[code]) { if (view.set !== code) { filter = 'all'; cardq = ''; showN = 400; rarPick = null; } view = {name:'set', set:code}; prefs.lastSet = code; savePrefs(); } }
  else if (h === 'buy') view = {name:'buy', set:null};
  else if (h === 'snap') view = {name:'snap', set:null};
  else if (h.startsWith('card-')){ const i = h.lastIndexOf('-'), code = decodeURIComponent(h.slice(5, i)), num = +h.slice(i + 1);   // v83
    if (SETS[code] && cardOf(code, num)){ if (!vsel || vsel.virt || vsel.code !== code || vsel.num !== num) pickCard(code, num); vlist = false; view = {name:'view', set:null}; }
    else view = SETS[code] ? {name:'set', set:code} : {name:'sets', set:null}; }
  else if (h === 'view' && vsel && !vsel.virt && !LITE){ vsel = null; vlist = !!vq.trim(); view = {name:'view', set:null}; }   // the start screen, or the results you came from
  else if (h === 'view') view = LITE && !vsel ? {name:'sets', set:null} : {name:'view', set:null}; // v53: on a phone only a picked card opens
  else if (h === 'game') view = {name:'game', set:null};
  else if (h === 'shop') view = {name:'shop', set:null};
  else if (h === 'vbinder') view = {name:'vbinder', set:null};
  else if (h === 'cosmos') view = LITE ? {name:'overview', set:null} : {name:'cosmos', set:null};
  else if (h === 'sets') view = {name:'sets', set:null};
  else if (h === 'compare' || h.startsWith('cmp/')) { const [, who, code] = h.split('/'); cmp.want = who ? decodeURIComponent(who) : ''; if (view.name !== 'compare' || cmp.want !== cmp.failed) cmp.failed = ''; cmp.set = code && SETS[decodeURIComponent(code)] ? decodeURIComponent(code) : null; view = {name:'compare', set:null}; }
  else if (h === 'sealed') view = {name:'sealed', set:null};
  else if (h === 'watchlist'){ view = {name:'buy', set:null}; if (PAGE === 'binder') buyShowSet('target'); }   // an old link to the price alerts: the wanted items with a target (v180)
  else if (h === 'addnum'){ view = {name:'set', set: prefs.lastSet && SETS[prefs.lastSet] ? prefs.lastSet : ORDER[0] || null}; anJump = Date.now(); an.open = true; const iv = setInterval(() => { if (Date.now() - anJump > 8000) clearInterval(iv); else anLand(); }, 300); }
  else if (h === 'battle') view = {name:'battle', set:null};
  else if (h === 'decks') view = {name:'battle', sub:'school', set:null};   // v71 Deck School, on the Battle page
  else if (h === 'howto' || /^(deck|build)-[a-z]+$/.test(h)) view = {name:'battle', sub:'guide', at:h, set:null};   // v141 Deck guides and How to play (public/deckguide.js)
  else if (h === 'find') view = {name:'find', set:null};
  else if (h === 'collection') view = {name:'coll', set:null};   // v57 My whole collection
  else if (h === 'duplicates') view = {name:'dupes', set:null};   // v173
  else if (h === 'closest') view = {name:'closest', set:null};
  else if (h === 'import') view = {name:'import', set:null};   // v181
  else if (h === 'help') view = {name:'help', set:null};   // v177
  else view = {name:'overview', set:null};
  // v31: a view that lives on another page (an old #shop link, a tap in the header) goes there
  const home = pageOfView(view.name);
  if (home !== PAGE){ location.replace(PAGE_URL[home] + (location.hash || (view.name === 'overview' ? '' : '#' + view.name))); return; }
  document.body.dataset.view = view.name; menu(false); trackNav();
  if (ORDER.length) { render(); }
}

/* ---------- v42 Compare binders: what the set list and route() need. The screens are in pages/compare.js (Binder page only) ---------- */
const cmp = {want: '', who: '', data: null, share: null, set: null, f: 'all', busy: false, err: ''};
const cmpLive = () => view.name === 'compare' && cmp.data && cmp.who && cmp.who === cmp.want ? cmp.data : null;
const cmpN = h => Object.values(h || {}).reduce((t, n) => t + (+n || 0), 0);
// a set's counts from a {num: {finish: n}} map, the joined Classic Collection folded in like stats()
function cmpSetStats(sets, code){
  const out = {full: 0, nfull: 0, main: 0, nmain: 0, copies: 0, spares: 0};
  for (const k of [code, JOINED[code]]){ const S = SETS[k]; if (!S) continue; const m = (sets && sets[k]) || {};
    for (const c of S.cards){ const n = cmpN(m[c.num]); out.nfull++; if (c.num <= S.printed) out.nmain++; if (n){ out.full++; if (c.num <= S.printed) out.main++; out.copies += n; if (n > 1) out.spares += n - 1; } } }
  return out;
}

/* ---------- v21: the Battle page (Learner and Full rules) lives in /battle.js and reaches this page through window.PPB ---------- */
function renderBattle(){ if (window.PPBBattle) return window.PPBBattle.render(); $('#main').innerHTML = '<h1>Battle</h1><p class="bt-load"><span class="spin"></span> Setting up the battle table…</p>'; }

/* ---------- v10.7: Back button and phone back gesture ---------- */
function toast(text){ const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role','status'); t.textContent = text; document.body.appendChild(t);
  t.animate([{transform:'translate(-50%,20px)',opacity:0},{transform:'translate(-50%,0)',opacity:1,offset:.1},{transform:'translate(-50%,0)',opacity:1,offset:.85},{transform:'translate(-50%,10px)',opacity:0}],{duration:RM ? 3500 : 4200}).onfinish = () => t.remove(); }
// Full screen and the pack opening each add one history entry, so the phone's back gesture closes them first.
let layerOn = false;
function pushLayer(){ if (layerOn) return; layerOn = true; history.pushState({ppbLayer:1}, '', location.href); }
function dropLayer(){ if (!layerOn) return; layerOn = false; if (history.state && history.state.ppbLayer) history.back(); }
window.addEventListener('popstate', e => {
  if (!layerOn || (e.state && e.state.ppbLayer)) return;
  layerOn = false;
  if (op){ closeOpening(true); return; }
  if (vfs) setFs(false, true);
  if (cz.fs) setCzFs(false, true);
});
const navStack = [];
const VIEW_NAME = {overview:'Overview', sets:'Sets', buy:'Want list', addnum:'Add by number', snap:'Snap', view:LITE ? 'Card' : '3D viewer', game:'Ripparoo', battle:'Battle', decks:'Deck School', shop:'Pika Mart', vbinder:'Virtual Collections', cosmos:'Pokéverse', sealed:'Sealed', watchlist:'Want list', find:'Search', compare:'Compare binders', collection:'My whole collection', duplicates:'My duplicates', closest:'Closest to complete', import:'Import cards', help:'Help'};
const hashName = h => { h = (h || '').replace(/^#/, ''); if (h.startsWith('card-')){ const i = h.lastIndexOf('-'), code = decodeURIComponent(h.slice(5, i)), c = SETS && SETS[code] && cardOf(code, +h.slice(i + 1)); return c ? c.name : 'the card'; } if (h.startsWith('cmp/')) return h.split('/')[2] && SETS[decodeURIComponent(h.split('/')[2])] ? SETS[decodeURIComponent(h.split('/')[2])].name : 'Compare binders'; if (h.startsWith('set-')) return SETS && SETS[h.slice(4)] ? SETS[h.slice(4)].name : 'the set'; return VIEW_NAME[h] || 'Overview'; };
function backParent(){ return view.name === 'view' ? (vsel && vsel.virt ? (fp.from || 'vbinder') : vsel ? 'set-' + vsel.code : 'sets') : view.name === 'set' ? 'sets' : view.sub === 'school' || view.sub === 'guide' ? 'battle' : 'overview'; }
function trackNav(){
  const h = location.hash || (PAGE === 'battle' ? '#battle' : '#overview');
  if (layerOn && !(history.state && history.state.ppbLayer)) layerOn = false;
  if (navStack.length > 1 && navStack[navStack.length - 2] === h) navStack.pop();
  else if (navStack[navStack.length - 1] !== h) navStack.push(h);
  const bb = document.getElementById('backbar'); if (!bb) return;
  bb.hidden = view.name === 'overview';
  const to = navStack.length > 1 ? navStack[navStack.length - 2] : '#' + backParent();
  document.getElementById('backwhere').textContent = ' to ' + hashName(to);
  const hb = document.getElementById('hdrback'), hd0 = document.querySelector('header.top'); if (hb){ hb.setAttribute('aria-label', 'Back to ' + hashName(to)); hb.title = 'Back to ' + hashName(to); } if (hd0) hd0.classList.toggle('hasback', !bb.hidden);
  // v56: read the header's height after the page has drawn, not straight after a redraw (that forced a layout of the whole page)
  const hh = document.querySelector('header.top'); if (hh) requestAnimationFrame(() => { const h = hh.offsetHeight; document.documentElement.style.setProperty('--hh', h + 'px'); if (h) navUnder(h); });
}
/* v147: the section links fade out before they pass behind the header's logo and buttons. Keyboard focus on a faded link brings the row back. */
let navIO = null, navHh = -1;
function navUnder(hh){
  const n = document.getElementById('secnav'); if (!n || !window.IntersectionObserver || hh === navHh) return; navHh = hh;
  if (navIO) navIO.disconnect(); else n.addEventListener('focusin', () => { if (n.classList.contains('under')) n.scrollIntoView({block: 'start'}); });
  navIO = new IntersectionObserver(es => { const e = es[es.length - 1]; n.classList.toggle('under', e.intersectionRatio < .75 && e.boundingClientRect.top < hh); }, {rootMargin: `-${hh}px 0px 0px 0px`, threshold: [0, .75, 1]});
  navIO.observe(n);
}
function goBack(){
  if (view.name === 'cosmos'){ const cb = document.getElementById('czback'); if (cb){ cb.click(); return; } }
  if (navStack.length > 1) history.back(); else { if (window.PPB_scroll) PPB_scroll.backTo(); location.hash = backParent(); }   // v39: back to your place on the page above too
}
document.addEventListener('click', e => { if (e.target.closest('#goback,#hdrback')) goBack(); });
// v14: phones only. Scrolling down tucks the Back pill away, scrolling up (or reaching the top) brings it back.
(() => { let lastY = scrollY; const phone = matchMedia('(max-width:760px)');
  addEventListener('scroll', () => { const bb = document.getElementById('backbar'); if (!bb) return; const y = scrollY, dy = y - lastY;
    if (!phone.matches || y < 60) bb.classList.remove('tuck'); else if (dy > 6) bb.classList.add('tuck'); else if (dy < -6) bb.classList.remove('tuck');
    if (Math.abs(dy) > 6 || y < 60) lastY = y; }, {passive: true});
  addEventListener('hashchange', () => { const bb = document.getElementById('backbar'); if (bb) bb.classList.remove('tuck'); lastY = scrollY; }); })();
/* ---------- events ---------- */
// v10.3: a card in the virtual binder opens full screen; arrows and swipes walk through the binder in its current order
function openVirtual(i){
  const it = fp.items && fp.items[i]; if (!it) return;
  vsel = {code:it.code, num:it.num, finish:it.f, virt:true, vi:i};
  vfs = true; document.documentElement.style.overflow = 'hidden';
  try { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); } catch(e){}
  if (location.hash !== '#view') location.hash = 'view'; else renderViewer();
}
document.addEventListener('click', e => { const p = e.target.closest('[data-vbi]'); if (p) openVirtual(+p.dataset.vbi); });
document.addEventListener('click', e => { if (e.target.closest('[data-tocopies]')) setTimeout(() => document.querySelector('.vcopies')?.scrollIntoView({block:'center'}), 120); });
document.addEventListener('keydown', e => { const p = e.target.closest && e.target.closest('[data-vbi]'); if (p && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); openVirtual(+p.dataset.vbi); } });
document.addEventListener('click', e => {
  const t = e.target.closest('button,input[type=checkbox]'); if (!t) return;
  if (t.dataset.set){ location.hash = 'set-' + t.dataset.set; window.scrollTo(0,0); return; }
  if (t.dataset.vbsetpage){ prefs.setSrc = 'virtual'; prefs.setView = 'binder'; savePrefs(); location.hash = 'set-' + t.dataset.vbsetpage; window.scrollTo(0,0); return; }
  if (t.dataset.vbset){ fp.bset = t.dataset.vbset; fp.page = 0; if (view.name === 'vbinder') render(); else location.hash = 'vbinder'; window.scrollTo(0,0); return; }
  if (t.dataset.vgo){ vgo(+t.dataset.vgo); return; }
  if (t.dataset.gmode){ game.mode = t.dataset.gmode; game.sim = null; saveGame(); renderGame(); return; }
  if (t.id === 'gsim'){ runSim(); return; }
  if (t.dataset.gview){ game.view = t.dataset.gview; saveGame(); renderGame(); return; }
  if (t.dataset.fbuy){ buyFantasy(t.dataset.fbuy); return; }
  if (t.dataset.mybuy){ buyMine(t.dataset.mybuy); return; }
  if (t.dataset.myn){ game.myN = +t.dataset.myn; saveGame(); renderGame(); return; }
  if (t.id === 'fblister'){ buyBlister(); return; }
  if (t.dataset.fpage){ fp.page = Math.max(0, fp.page + +t.dataset.fpage); if (view.name === 'vbinder'){ renderVBinder(); document.querySelector('.vbinder')?.scrollIntoView({block:'nearest'}); } else renderGame(); return; }
  if (t.id === 'gopen'){ openPack(); return; }
  if (t.id === 'gkeep'){ settle(false); return; }
  if (t.id === 'gsell'){ settle(true); return; }
  if (t.id === 'greset'){ game.wallet = 100; game.msg = ''; saveGame(); renderGame(); return; }
  if (t.id === 'claim'){ claimDaily(t); return; }
  if (t.id === 'vback'){ if (vfs) setFs(false); location.hash = fp.from || 'vbinder'; return; }
  if ('fbonly' in t.dataset){ fp.only = t.dataset.fbonly; fp.page = 0; renderVBinder(); return; }
  if (t.dataset.vfs){ setFs(t.dataset.vfs === '1'); return; }
  if (t.id === 'vtores'){ vlist = true; vres = null; if (vfs) setFs(false); if (navStack[navStack.length - 2] === '#view'){ goBack(); return; } renderViewer(); window.scrollTo(0,0); const q = $('#vq'); if (q) q.focus({preventScroll:true}); return; }
  if (t.dataset.view){ const [code,num,fin] = t.dataset.view.split('|');
    // v18.3: a card opened from the search results keeps them, so the arrows step through the results and Back returns to them
    vres = 'vres' in t.dataset ? searchCards(vq) : null; vlist = false; pickCard(code, +num, fin);
    openCard(); window.scrollTo(0,0); return; }
  if (t.dataset.vc && vsel){ bump(vsel.code, vsel.num, t.dataset.f, t.dataset.vc === '+' ? 1 : -1); renderViewer(); renderSetList(); return; }
  if (t.dataset.vfin){ vsel.finish = t.dataset.vfin; (prefs.looks || (prefs.looks = {}))[vsel.code + '-' + vsel.num] = vsel.finish; savePrefs(); renderViewer(); return; }
  if (t.dataset.mode){ snap.mode = t.dataset.mode; if (snap.mode === 'add') snap.items.forEach(it => { if (!it.added) it.include = it.pick >= 0 && !it.guess; }); renderSnap(); return; }
  if (t.dataset.snaprot){ snapRotate(+t.dataset.snaprot); return; }
  if (t.id === 'snapretry'){ openSnap(); return; }
  if (t.id === 'snapread'){ runSnap(); return; }
  if (t.dataset.snappick){
    const [idx, code, numStr] = t.dataset.snappick.split('|'), it = snap.items[+idx], num = +numStr;
    if (it){
      let pos = it.cands.findIndex(x => x.code === code && x.num === num);
      if (pos < 0){ it.cands.unshift({code, num, sc:99, exact:1, numHit:1, lblHit:0, price:0}); pos = 0; }
      it.pick = pos; it.q = ''; it.guess = false; it.include = true;
      const c = cardOf(code, num);
      if (c) it.finish = snapPickFinish(c, code, it.read && it.read.finish, it.read && it.read.finishSure);
      renderSnap(); snapReshoot(+idx);
    }
    return;
  }
  if (t.id === 'snapadd'){ if (snapFinAsk().length) snapFinReview(); else { t.disabled = true; addSnap(); } return; }
  if (t.dataset.qtyd){ const [i, d] = t.dataset.qtyd.split('|'), it = snap.items[+i]; if (it){ it.qty = Math.min(99, Math.max(1, snapQty(it) + +d)); keepPlace(() => t, () => snapQtyShow(+i)); } return; }
  if (t.dataset.inc){ snap.items[+t.dataset.inc].include = t.checked; renderSnap(); return; }
  if (t.dataset.sp){ const it = snap.items[+t.dataset.sp]; it.savePhoto = it.spWant = t.checked; if (t.checked) snapReshoot(+t.dataset.sp); else { const no = t.closest('[data-snaprow]')?.querySelector('.snapnoph'); if (no) no.hidden = true; } return; }
  if (t.dataset.cur){ setCur(t.dataset.cur); return; }
  if (t.id === 'hidevals'){ hideVals = !hideVals; prefs.hide = hideVals; savePrefs(); t.setAttribute('aria-pressed', String(hideVals)); render(); return; }
  const setOf = () => { const z = t.closest('[data-subset]'); return z ? z.dataset.subset : view.set; };
  if (t.dataset.a && view.name === 'set'){ const z = t.closest('[data-subset]'), sel = `[data-a="${t.dataset.a}"][data-n="${t.dataset.n}"][data-f="${t.dataset.f}"]`, kb = document.activeElement === t;
    const sc = setOf(), sn = +t.dataset.n, fast = setTapFast(sc, sn);
    const again = () => { const r = z ? document.querySelector(`[data-subset="${z.dataset.subset}"]`) : $('#main'); return r && [...r.querySelectorAll(sel)].find(b => !!b.closest('[data-subset]') === !!z); };
    keepPlace(again, () => { bump(sc, sn, t.dataset.f, t.dataset.a === '+' ? 1 : -1); if (!(fast && setTap(sc, sn))) renderSet(view.set); renderSetList(); });
    // v56: the redraw replaced the button; a keyboard press keeps its place on the new one
    if (kb){ const nb = again(); if (nb) nb.focus({preventScroll: true}); }
    return; }
  if (t.dataset.filter){ filter = t.dataset.filter; showN = 400; renderSet(view.set); return; }
  // v32.2: rarity rows in the set page's Pika-dex panel, and the Clear filter button
  if ((t.dataset.rarf || 'rarclear' in t.dataset) && view.name === 'set'){
    const code = view.set, key = t.dataset.rarf, same = !!rarPick && rarPick.code === code && rarPick.key === key;
    rarPick = ('rarclear' in t.dataset) || same ? null : {code, key};
    if (rarPick && prefs.setView === 'binder'){ prefs.setView = 'grid'; savePrefs(); } // the binder keeps every pocket, so show the grid
    showN = 400; renderSet(code);
    const nb = key ? document.querySelector(`[data-rarf="${CSS.escape(key)}"]`) : null;
    if (nb) nb.focus({preventScroll:true});
    return; }
  if (t.id === 'showmore'){ showN = 100000; renderSet(view.set); return; }
  if (t.dataset.want){ toggleWant(setOf(), +t.dataset.want); return; }
  if (t.dataset.got){ toggleGot(t.dataset.got); return; }
  if (t.dataset.del){ const b = buy.find(x => x.id === t.dataset.del); db && b && wantOff(b).catch(() => status('Couldn’t remove that card. Try again.', true)); return; }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.pick){ const it = snap.items[+t.dataset.pick]; it.pick = +t.value; it.include = it.pick >= 0 && snap.mode === 'add'; if (it.pick >= 0) it.guess = false; const p = it.pick >= 0 && it.cands[it.pick], c = p && cardOf(p.code,p.num); if (c) it.finish = snapPickFinish(c, p.code, it.read && it.read.finish, it.read && it.read.finishSure); renderSnap(); snapReshoot(+t.dataset.pick); }
  else if (t.dataset.fin){ const it = snap.items[+t.dataset.fin], p = it.cands[it.pick]; it.finish = t.value; if (p) it.finOk = p.code + '|' + p.num; renderSnap(); }
  else if (t.dataset.qty){ const it = snap.items[+t.dataset.qty]; if (it){ it.qty = snapQty({qty: t.value}); t.value = it.qty; snapSumRefresh(); } }
});
document.addEventListener('input', e => {
  const t = e.target;
  // v65.2: a typed copies count counts right away, without a redraw (a redraw on blur would eat the tap on Add)
  if (t.dataset && t.dataset.qty != null){ const it = snap.items[+t.dataset.qty]; if (it && t.value !== ''){ it.qty = snapQty({qty: t.value}); snapSumRefresh(); } return; }
  if (t.dataset && t.dataset.snapq != null){
    const i = +t.dataset.snapq, it = snap.items[i];
    if (it){ it.q = t.value; const box = document.querySelector(`[data-snapqbox="${i}"]`); if (box) box.innerHTML = snapSearchHtml(i, it.q); }
  }
});
document.addEventListener('input', e => { if (e.target.id === 'setq') renderSetList(); });
document.addEventListener('change', e => { if (e.target.id === 'setsort'){ prefs.sort = e.target.value; savePrefs(); renderSetList(); } });
window.addEventListener('hashchange', route);
function menu(open){ const h = $('header.top'); if (!h) return; const was = h.classList.contains('open'); h.classList.toggle('open', !!open); $('#menubtn').setAttribute('aria-expanded', String(!!open)); const dm = $('#dockmore'); if (dm) dm.setAttribute('aria-expanded', String(!!open));
  // v54 (audit): opening the menu takes keyboard focus into it; closing it from inside gives focus back to the button that opened it
  const m = $('#menu'), a = document.activeElement;
  if (open && !was && m){ const f = m.querySelector('a[href],button:not([disabled]),input,select'); if (f){ let n = 0; const go = () => { f.focus({preventScroll: true}); if (document.activeElement !== f && ++n < 8) setTimeout(go, 50); }; setTimeout(go, 0); } }   // the menu fades in, and a hidden link can't take focus yet
  else if (!open && was && m && a && m.contains(a)){ const b = $('#menubtn'); const back = b && b.offsetParent ? b : dm; if (back) back.focus({preventScroll: true}); } }
$('#menubtn').addEventListener('click', e => { e.stopPropagation(); menu(!$('header.top').classList.contains('open')); });
$('#menuveil').addEventListener('click', () => menu(false));
// v54: the skip link moves focus to the page's content without touching the address (the hash is the app's route)
{ const sk = $('.skiplink'); if (sk) sk.addEventListener('click', e => { e.preventDefault(); const m = $('#main'); if (m) m.focus(); }); }
$('#menu').addEventListener('click', e => { if (e.target.closest('a')) menu(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') menu(false); });
document.addEventListener('change', e => {
  const t = e.target; if (view.name === 'vbinder' && t.dataset){
    if ('fbset' in t.dataset){ fp.bset = t.value; fp.page = 0; return renderVBinder(); }
    if ('fbsort' in t.dataset){ fp.sort = t.value; fp.page = 0; return renderVBinder(); }
    if ('agmin' in t.dataset){ vstate.autoGrade = +t.value; saveVState(); renderVBinder(); return queueTidy(); } }   // v34: 0 = off
  if (view.name !== 'game' || !t.dataset) return;
  if ('fbl' in t.dataset){ fp.bl = t.value; return renderGame(); }
  if ('fbset' in t.dataset){ fp.bset = t.value; fp.page = 0; return renderGame(); }
  if ('gen' in t.dataset){ game.energy = t.checked; }
  else if (t.dataset.g){ const v = +t.value; if (!isFinite(v)) return; game[t.dataset.g] = v; }
  else if (t.dataset.godds){ game.odds[+t.dataset.godds] = Math.max(0, +t.value || 0); }
  else return;
  game.sim = null; saveGame(); renderGame();
});

/* ---------- data store (this site's own server) ---------- */
function makeDb(){
  const subs = {}, cache = {}, gen = {}, seen = {};
  const H = {'Content-Type':'application/json', 'X-Req':'1'};
  async function api(method, path, body, keepalive){
    const r = await fetch(path, {method, keepalive: !!keepalive, headers:H, body: body === undefined ? undefined : JSON.stringify(body), credentials:'same-origin', cache:'no-store'});
    if (r.status === 401){ try { localStorage.setItem(LSK('ppb-kick'), JSON.stringify({at:new Date().toISOString(), path, method, view:view.name, op:!!op})); } catch {} location.href = '/'; throw {code:'auth'}; }
    if (!r.ok) throw {code: r.status === 413 ? 'quota_exceeded' : 'http_' + r.status};
    return r.json();
  }
  function emit(coll){
    const m = cache[coll]; if (!m) return;
    const docs = [...m].map(([id, data]) => ({id, data: () => data}));
    for (const f of subs[coll] || []) { try { f({docs, metadata:{fromCache:false}}); } catch (e) { console.error(e); } }
  }
  async function load(coll){
    const g = gen[coll] || 0;
    const j = await api('GET', '/api/c/' + coll);
    if ((gen[coll] || 0) !== g) return; // a write happened meanwhile; the next poll will catch up
    const m = new Map(); for (const d of j.docs) m.set(d.id, d.data);
    cache[coll] = m; seen[coll] = j.v; emit(coll);
  }
  // v78: one small question ("what changed?") instead of asking for all seven lists every 30 seconds; only a list whose mark differs
  // from the one it was last loaded with is fetched. A page nobody has touched for 3 minutes asks every 2 minutes, and at once when touched.
  let asking = false, lastUse = Date.now(), lastAsk = Date.now();
  const refresh = async () => { if (document.visibilityState !== 'visible' || asking) return; asking = true; lastAsk = Date.now();
    try { const {v} = await api('GET', '/api/changes'); for (const c in subs) if (!seen[c] || (v[c] || '0') !== seen[c]) load(c).catch(() => {}); } catch {} finally { asking = false; } };
  setInterval(() => { if (Date.now() - lastUse < 180000 || Date.now() - lastAsk > 115000) refresh(); }, 30000);
  for (const ev of ['pointerdown', 'keydown', 'scroll']) addEventListener(ev, () => { const was = lastUse; lastUse = Date.now(); if (lastUse - was > 180000 && lastUse - lastAsk > 30000) refresh(); }, {passive: true, capture: true});
  document.addEventListener('visibilitychange', refresh);
  // v63: HTML is no-cache now, so Back can bring this page back from the browser's back-forward cache, scroll place and all;
  // its data may be old by then (packs ripped on another page), so fetch it again at once. Signed out meanwhile → the 401 sends you to sign-in.
  addEventListener('pageshow', e => { if (e.persisted) refresh(); });
  window.PPB_live = 1;   // scrollkeep.js: this page refreshes itself after a back-forward restore
  return {
    // v78: one batch of count changes for a set; the server adds it to what is stored and answers with the set's new counts
    async addCounts(code, batch, done){
      gen.owned = (gen.owned || 0) + 1; let res;
      try { res = await api('POST', '/api/owned/' + encodeURIComponent(code), batch, true); } finally { gen.owned = (gen.owned || 0) + 1; }
      done(); (cache.owned || (cache.owned = new Map())).set(code, {c: res.c || {}, p: res.p || {}});
      const one = {docs: [{id: code, data: () => cache.owned.get(code)}], metadata: {fromCache: true}};
      for (const f of subs.owned || []) { try { f(one); } catch (e) { console.error(e); } }
    },
    // v173: many cards on or off the Want list in one save; the list is read again after it
    async buyBatch(body){ gen.buylist = (gen.buylist || 0) + 1; let r; try { r = await api('POST', '/api/buylist/batch', body); } finally { gen.buylist++; } await load('buylist').catch(() => {}); return r; },
    reload: coll => load(coll),   // v46.1: after a refused (stale) save
    // v181: an import, all in one save; the lists it can change are read again after it, before the page says it is done
    async importAll(body){ const L = ['owned', 'xsets', 'buylist', 'sealed'], bump = () => { for (const c of L) gen[c] = (gen[c] || 0) + 1; };
      bump(); let r; try { r = await api('POST', '/api/me/import', body); } finally { bump(); } await load('xsets').catch(() => {}); await Promise.all(['owned', 'buylist', 'sealed'].map(c => load(c).catch(() => {}))); return r; },
    // v99: one game save: the wallet and the card changes together. Lists asked for meanwhile are dropped (gen), they may be from before it
    async saveGame(body){ const bump = () => { for (const c of ['vgame', 'vbinder']) gen[c] = (gen[c] || 0) + 1; };
      bump(); try { return await api('POST', '/api/vgame/save', body); } finally { bump(); } },
    collection(coll){ return { onSnapshot(cb, err){ (subs[coll] || (subs[coll] = [])).push(cb); load(coll).catch(e => err && err(e)); return () => {}; } }; },
    doc(path){
      const [coll, id] = path.split('/'), u = '/api/d/' + coll + '/' + encodeURIComponent(id);
      const write = async (method, data, apply, keep) => {
        gen[coll] = (gen[coll] || 0) + 1; let res;
        try { res = await api(method, u, data, keep); } finally { gen[coll] = (gen[coll] || 0) + 1; }
        const m = cache[coll] || (cache[coll] = new Map()); apply(m); emit(coll);
        return res;
      };
      return {
        set: data => write('PUT', data, m => m.set(id, JSON.parse(JSON.stringify(data)))),
        update: (data, keep) => write('PATCH', data, m => m.set(id, Object.assign({}, m.get(id), JSON.parse(JSON.stringify(data)))), keep),
        delete: () => write('DELETE', undefined, m => m.delete(id)),
      };
    },
  };
}

/* ---------- Multiverse: every era as a universe, every set as a galaxy ---------- */

// v32.2: where the Multiverse canvas lives: its own page (full screen) or the compact view on the Overview Pika-dex
const czHere = () => view.name === 'cosmos' || view.name === 'overview';
const cz = {ox: 0, oy: 0, lang: 'en', level: 'multi', series: null, sel: null, setData: null, yaw: 0.6, pitch: -0.25, dist: 2000, tYaw: 0.6, tPitch: -0.25, tDist: 2000, look: [0,0,0], tLook: [0,0,0],
  drag: null, hover: -1, raf: 0, items: [], stars: null, list: {}, err: ''};
const tcgMemo = new Map();
function tcgGet(path){
  if (!tcgMemo.has(path)) tcgMemo.set(path, fetch('/tcg/' + path, {credentials:'same-origin'}).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(e => { tcgMemo.delete(path); throw e; }));
  return tcgMemo.get(path);
}
const norm2 = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' ').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
function extendSet(code, list){
  const S = SETS[code]; if (!S) return;
  S.img = S.img || {};
  for (const [num, name, im] of list){ if (!S.cards.some(c => c.num === num)) S.cards.push({num, name, reg: null, rh: null}); if (im && !S.img[num]) S.img[num] = im; }
  S.cards.sort((a, b) => a.num - b.num);
}
function installSet(code, def, temp){
  if (def.extend){ extendSet(code, def.cards || []); return; }
  const img = {}, cards = def.cards.map(([num, name, im, no, fm]) => { if (im) img[num] = im;
    const seg = String(im || '').split('/').pop(), lbl = no || (/^\d*$/.test(seg) ? '' : decodeURIComponent(seg));   // v91: H12, SH1, AR4, 50a as printed
    return {num, name, reg: null, rh: null, ...(lbl ? {lbl} : {}), ...(fm ? {fm} : {}), ...(fm & 8 ? {x: {'1st': null}} : {})}; });
  cards.sort((a, b) => a.num - b.num);
  SETS[code] = {code, name: def.name, printed: def.printed, cards, img, era: def.era, tcg: {lang: def.lang, id: def.id}, released: def.released, nopad: def.lang === 'en' && !!def.released && def.released < '2020', temp: !!temp};
  if (!ERAS.some(e => e[0] === def.era)) ERAS.splice(Math.max(0, ERAS.findIndex(e => e[0] === "McDonald's")), 0, [def.era, []]);
  if (pxDocs.some(d => d.id === code)) applyLatest(pxDocs);
  if (!temp && !ORDER.includes(code)){ ORDER.push(code); ORDER.sort((a, b) => SETS[a].name.localeCompare(SETS[b].name)); }
}
function trackSet(code){
  const s = SETS[code]; if (!s || !s.temp) return;
  const def = {name: s.name, printed: s.printed, era: s.era, lang: s.tcg.lang, id: s.tcg.id, released: s.released, cards: s.cards.map(c => [c.num, c.name, s.img[c.num] || '', ...(c.lbl || c.fm ? [c.lbl || '', c.fm || 0] : [])])};
  installSet(code, def, false); SETS[code].cards = s.cards;   // keeps the prices already read
  if (db) db.doc('xsets/' + code).set(def).catch(() => status('Couldn’t save that set to your binder. Try again.', true));
  renderSetList();
}
const xext = {};
// Card view extras when coming from the multiverse: return button, live price for browsed sets, wheel to flip cards
async function czPrice(){
  if (!vsel) return; const S = SETS[vsel.code], c = cardOf(vsel.code, vsel.num); if (!S || !S.tcg || !c || c.priced) return;
  const got = await tcgPrice(S, c);
  if (got && view.name === 'view' && vsel && cardOf(vsel.code, vsel.num) === c) renderViewer();
}
// v91: also used by the Search page. Old sets name their printings "unlimited-holofoil", "1st-edition-holofoil" and so on
async function tcgPrice(S, c){
  c.priced = true;
  const lid = ((S.img && S.img[c.num]) || '').split('/').pop() || c.lbl || String(c.num);
  try {
    const d = await tcgGet(S.tcg.lang + '/cards/' + encodeURIComponent(S.tcg.id + '-' + lid));
    const tp = d.pricing && d.pricing.tcgplayer, cm = d.pricing && d.pricing.cardmarket;
    const mk = (...ks) => { for (const k of ks){ const o = tp && tp[k]; const v = o && (o.marketPrice ?? o.midPrice); if (v != null) return v; } return null; };
    const usd = mk('normal', 'holofoil', 'unlimited', 'unlimited-holofoil', 'unlimitedHolofoil', '1st-edition', '1st-edition-holofoil', '1stEditionHolofoil', '1stEdition'), usd1 = mk('1st-edition', '1st-edition-holofoil', '1st-edition-normal'), usdR = mk('reverse-holofoil', 'reverseHolofoil');
    if (c.pl) return true;   // v179: the daily job's price stays, or the card page would differ from the totals
    if (usd != null) c.reg = +usd.toFixed(2);
    if ((c.fm & 3) === 3){ const h = mk('holofoil', 'unlimited-holofoil', 'unlimitedHolofoil'); if (h != null) c.h = +h.toFixed(2); }
    if (usdR != null) c.rh = +usdR.toFixed(2);
    if (usd1 != null && c.x && '1st' in c.x) c.x['1st'] = +usd1.toFixed(2);
    if (usd == null && cm && (cm.trend ?? cm.avg) != null) c.eur = cm.trend ?? cm.avg;
  } catch { c.priced = false; return false; }
  return true;
}
function priceLine(c){
  const S = SETS[vsel.code], v = priceOf(c, vsel.finish === 'FA' ? 'H' : vsel.finish) ?? c.reg;
  // v31.2: say where the price is from: TCGplayer (daily, with its day) or the 29 Nov PriceCharting snapshot
  const src = S.tcg ? 'TCGplayer market' : c.pd ? 'TCGplayer market, ' + fmtDay(c.pd) : S.cur === 'USD' ? 'TCGplayer market, 11 Dec' : 'PriceCharting, 29 Nov';
  if (v != null) return 'Price: ' + money(v) + ' <small class="hint">' + src + (inCad() ? ', from USD' : ', USD') + '</small>';
  if (c.eur != null) return 'Price: ' + (hideVals ? '€ ••' : '€' + (+c.eur).toFixed(2)) + ' <small class="hint">Cardmarket trend</small>';
  return S.tcg && !c.priced ? 'Price: checking…' : 'Price: –';
}
function fsSteppers(c, h){ return finsWithOwned(c, vsel && vsel.code, h).map(f => { const n = cnt(h, f); return `<span class="st ${n ? 'has' : ''}"><span class="k">${esc(FIN_LABEL[f])}</span><button data-vc="-" data-f="${f}" aria-label="One less ${esc(FIN_LABEL[f])}">−</button><span class="n">${n}</span><button data-vc="+" data-f="${f}" aria-label="One more ${esc(FIN_LABEL[f])}">+</button></span>`; }).join(''); }
document.addEventListener('click', e => { if (e.target.closest('[data-view],.tab')) cz.ret = false; }, true);
document.addEventListener('click', e => {
  const t = e.target.closest('#czret'); if (!t) return;
  if (vfs) setFs(false);
  location.hash = 'cosmos';
});
let wheelAt = 0;
document.addEventListener('wheel', e => {
  if (view.name !== 'view' || !vsel || !e.target.closest('#stage, .fspanel')) return;
  if (!vfs && Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
  e.preventDefault(); const now = Date.now(); if (now - wheelAt < 260 || Math.abs(e.deltaY) + Math.abs(e.deltaX) < 4) return;
  wheelAt = now; vgo((Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) > 0 ? 1 : -1);
}, {passive: false});


// v55: The Multiverse's drawing code,
// about 45 KB, is pages/cosmos.js and loads the first time a Multiverse is shown. Phones never show one (html.lite), so they
// never download it. What the card viewer and the binder need from it (cz, set installing, prices) stays here.
let czCode = null;
const czNeed = () => czCode || (czCode = new Promise((ok, no) => { const s = document.createElement('script');
  s.src = '/p/cosmos.js?v=' + DATA_V.cosmos; s.onload = ok; s.onerror = () => { czCode = null; s.remove(); no(new Error('cosmos.js did not load')); };
  document.head.appendChild(s); }));
async function renderCosmos(mini){
  try { await czNeed(); } catch (e){ status('Couldn’t load the Pokéverse. Check the connection and try again.', true); return; }
  return czRenderCosmos(mini); }
async function bindCosmos(){ try { await czNeed(); } catch (e){ return; } return czBindCosmos(); }
function setCzFs(on, fromPop){ if (typeof czSetFs === 'function') return czSetFs(on, fromPop); }

/* ---------- v13: Sealed products and the currency switch ---------- */
// Each product is a doc in the D1 'sealed' collection. Market value = PriceCharting "Ungraded" (sealed) price in US$,
// read through /api/pc (the Worker fetches and caches it). A product with several parts adds their prices together.
let sealed = [], sealedLoaded = false, slBusy = false, slMsg = '', slAuto = false;
// v45: Search PriceCharting from the Add form instead of copying a link from its site. slF keeps what is typed
// in the form across re-renders (a price refresh or a change from another device redraws the page); slS is the search.
let slF = {name: '', url: '', qty: '1', cost: '', cur: 'CAD'}, slS = {q: '', busy: false, err: '', data: null, pick: null, seq: 0}, slTimer = 0;
const PC = 'https://www.pricecharting.com/game/';
// v33: Every signed-in person
// downloads this file, and a new account would have been given a copy.
function seedSealed(){
  if (!db || !sealedLoaded || sealed.some(x => x.id === '_meta')) return;
  db.doc('sealed/_meta').set({seeded: new Date().toISOString()}).catch(() => {});
}
const slItems = () => sealed.filter(x => x.id !== '_meta').sort((a,b) => (a.order ?? 99) - (b.order ?? 99) || String(a.name).localeCompare(b.name));
// A cost is kept in the currency it was paid in; money() needs US$.
function costUsd(x){ if (x.cost == null || x.cost === '') return null; return x.costCur === 'USD' ? +x.cost : (FXR ? +x.cost / FXR : null); }
function fmtDate(d){ if (!d) return ''; const t = new Date(d + 'T12:00:00Z'); return isNaN(t) ? d : t.toLocaleDateString('en-CA', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'}); }
/* ---------- v46 real-store prices ----------
   9 stores' own product lists are read once a day by the Worker (src/stores.js). storeOffers asks which of them sell each
   product (matched by its name and kind) and keeps the answers for the page's life. storePrice shows US$ first, as the rest
   of the site does (or CA$ when the switch in the menu says so), with the store's own listed price small beside it. */
const STO = {got:new Map(), stores:null};
const STORES_N = 21;   // v62: 9 stores + 12 reputable Canadian shops
async function storeOffers(items, max){
  max = max || 3; const key = i => i.id + '|' + max, need = items.filter(i => i && i.name && !STO.got.has(key(i)));
  for (let k = 0; k < need.length; k += 400){ const part = need.slice(k, k + 400);
    try { const r = await fetch('/api/stores/match', {method:'POST', headers:{'Content-Type':'application/json', 'X-Req':'1'}, credentials:'same-origin', body: JSON.stringify({items: part.map(i => ({id:i.id, name:i.name, type:i.type || ''})), max})});
      if (!r.ok) continue; const j = await r.json(); STO.stores = j.stores || STO.stores; for (const i of part) STO.got.set(key(i), (j.offers || {})[i.id] || []); } catch(e){} }
  const out = {}; for (const i of items) if (i) out[i.id] = STO.got.get(key(i)) || []; return out;
}
function storePrice(o){
  const own = (o.cur === 'CAD' ? 'CA$' : 'US$') + Number(o.price).toFixed(2), sameCur = (o.cur === 'CAD') === inCad();
  return o.usd == null ? esc(own) : money(o.usd) + (sameCur || hideVals ? '' : ` <small class="st-own">${esc(own)}</small>`);
}
// one line for a product: the cheapest store that has it in stock (or how many have it sold out), linked to the store's page
function storeLine(list){
  if (!list || !list.length) return '';
  const o = list.find(x => x.inStock);
  if (!o) return `<span class="st-line st-out">🏪 Sold out at ${list[0].count || list.length} of the stores we check</span>`;
  // v62: Canadian stores rank first; a US store only leads when no Canadian store we check has it in stock
  return `<a class="st-line" href="${esc(o.url)}" target="_blank" rel="noopener noreferrer">🏪 Real store: <b>${storePrice(o)}</b> at ${esc(o.store)}${o.cur === 'USD' ? ' <span class="st-pre">US, + shipping/duty</span>' : ''}${o.pre ? ' <span class="st-pre">pre-order</span>' : ''}${(o.count || 1) > 1 ? ` <span class="st-more">+${o.count - 1} more</span>` : ''} ↗</a>`;
}
// the full list for a product's details: every store that lists it, in stock first, cheapest first
function storeList(list){
  if (!list || !list.length) return `<p class="hint">None of the ${STORES_N} stores we check lists this right now.</p>`;
  return `<div class="st-list">${list.map(o => `<a class="st-row${o.inStock ? '' : ' st-out'}" href="${esc(o.url)}" target="_blank" rel="noopener noreferrer"><span><b>${esc(o.store)}</b><small>${esc(o.city)}${o.cur === 'USD' ? ' · US store, + shipping/duty' : ''} · ${o.inStock ? (o.pre ? 'pre-order' : 'in stock') : 'sold out'} · read ${esc(fmtDate(o.day))}</small><small class="st-t">${esc(o.title)}</small></span><span class="st-p">${storePrice(o)}</span><span aria-hidden="true">↗</span></a>`).join('')}</div>
    <p class="hint">Read once a day from each store’s own website. US$ at the Bank of Canada rate; the small price is what the store lists. Check the store’s page before you buy: stock moves fast.</p>`;
}
const ST_CSS = `.st-line{display:block;margin:6px 0 0;font-size:14px;color:var(--ink);text-decoration:none;line-height:1.35}a.st-line:hover b{text-decoration:underline}
.st-line.st-out{color:var(--muted)}.st-own,.st-more{color:var(--muted);font-weight:600;font-size:.86em}.st-pre{font-size:11px;font-weight:800;padding:1px 6px;border-radius:8px;border:1px solid var(--line)}
.st-list{display:flex;flex-direction:column;gap:6px;margin:6px 0}.st-row{display:flex;align-items:center;gap:10px;padding:9px 12px;border:1px solid var(--line);border-radius:14px;color:var(--ink);text-decoration:none}
.st-row>span:first-child{flex:1;min-width:0;display:flex;flex-direction:column}.st-row small{color:var(--muted);font-size:12px}.st-row .st-t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.st-row b{color:var(--ink)!important;font-size:15px!important;font-family:inherit!important;font-weight:800}.st-row.st-out{opacity:.7}.st-p{font-weight:800;white-space:nowrap;text-align:right}`;
{ const s = document.createElement('style'); s.textContent = ST_CSS; document.head.appendChild(s); }
/* ---------- v95. SHELF holds only prices seen on a Canadian shelf, with where and when; A product not in it keeps its estimate and asks for the receipt. Opening one takes it out of the sealed count and keeps
   an entry in the product's own doc: opened: [{id, at, n (packs or boxes inside, null when not said), k (how many of them are open), note}] */
const SHELF = {'pokemon-perfect-order/elite-trainer-box+pokemon-perfect-order/booster-bundle': {cad: 89.99, at: '2026-11-16', where: 'Costco in BC, AB, SK and MB',
  url: 'https://cocowest.ca/2026/11/costco-flyer-costco-sale-items-for-november-16-22-2026-2026-for-bc-ab-sk-mb/'}};
const shelfOf = x => SHELF[(x.parts || []).join('+')] || null;
function slCostNote(x){
  if (!x.costEst || x.cost == null) return '';
  const s = shelfOf(x);
  return `<div class="what slnote">${s ? `The price paid is a guess. This was <b>CA$${s.cad.toFixed(2)}</b> at ${esc(s.where)} on ${esc(fmtDate(s.at))} (<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">seen here</a>). <button type="button" class="linkbtn" data-slshelf="${esc(x.id)}">Use CA$${s.cad.toFixed(2)}</button>` : 'The price paid is a guess. Type what your receipt says under Paid each.'}</div>`;
}
const slOpened = x => Array.isArray(x.opened) ? x.opened : [];
const slDay = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
// the changes, as plain steps on one product (tools/test/sealed-check.mjs): each returns what to save, or null when there is nothing to do
const slOpen = {
  open: (x, id, at) => (+x.qty || 0) > 0 ? {qty: +x.qty - 1, opened: [{id, at, n: null, k: 0, note: ''}, ...slOpened(x)]} : null,
  back: (x, id) => slOpened(x).some(o => o.id === id) ? {qty: (+x.qty || 0) + 1, opened: slOpened(x).filter(o => o.id !== id)} : null,
  set: (x, id, ch) => slOpened(x).some(o => o.id === id) ? {opened: slOpened(x).map(o => { if (o.id !== id) return o; const r = {...o, ...ch}; if (!(r.n > 0)){ r.n = null; r.k = 0; } else r.k = Math.min(r.n, Math.max(0, r.k || 0)); return r; })} : null
};
const slPacks = (o, key) => o.n ? `<span class="qty"><button type="button" data-slk="${key}" data-d="-1" aria-label="One fewer pack opened">−</button><b class="num">${o.k || 0} of ${o.n} opened</b><button type="button" data-slk="${key}" data-d="1" aria-label="One more pack opened">+</button></span>` : '';
function slOpenHtml(x){
  const L = slOpened(x); if (!L.length) return '';
  return `<div class="slop"><b class="slop-h">Opened: ${L.length}</b>${L.map(o => { const key = esc(x.id + '|' + o.id);
    return `<div class="slop-e"><div class="slop-t"><span>Opened ${esc(fmtDate(o.at))}</span><button type="button" class="linkbtn" data-slback="${key}">Put back as sealed</button></div>
      <div class="slop-c"><label>Packs inside <input inputmode="numeric" data-slin="${key}" value="${o.n || ''}" placeholder="—"></label><span data-slpk="${key}">${slPacks(o, key)}</span></div>
      <label class="slop-n">What came out<textarea rows="2" maxlength="1500" data-slnote="${key}" placeholder="e.g. Mega Zygarde ex, 2 illustration rares">${esc(o.note || '')}</textarea></label></div>`; }).join('')}</div>`;
}
// The change shows at once and is saved in order, one after another, so a quick + after typing a note can't undo the note. While a box is
// being typed in, only the pack counts are redrawn.
let slQ = Promise.resolve();
const slTyping = () => { const a = document.activeElement; return !!(a && a.closest && a.closest('.sealed :is(input,textarea)')); };
// v99: the list is never redrawn while a box is being typed in or a button is being pressed: a price refresh used to close the phone's
// keyboard and save half a number, and a tap right after typing a note hit a button that had just been replaced. It's drawn right after.
let slPress = 0, slLate = false;
function slDraw(){ if (view.name !== 'sealed') return; if (slPress || slTyping()){ slLate = true; return; } slLate = false; renderSealed(); }
document.addEventListener('mousedown', e => { if (e.target.closest && e.target.closest('.sealed')){ clearTimeout(slPress); slPress = setTimeout(slFree, 1500); } }, true);
function slFree(){ clearTimeout(slPress); slPress = 0; if (slLate) slDraw(); }
for (const [ev, ms] of [['click', 0], ['mouseup', 120]]) document.addEventListener(ev, () => { if (slPress) setTimeout(slFree, ms); }, true);
document.addEventListener('focusout', () => setTimeout(() => { if (slLate) slDraw(); }, 0));
function slShow(x){
  if (view.name !== 'sealed') return;
  if (!slTyping() && !slPress) return slDraw();
  slLate = true; const b = document.querySelector(`[data-sln="${CSS.escape(x.id)}"]`); if (b) b.textContent = +x.qty || 0;
  for (const o of slOpened(x)){ const key = x.id + '|' + o.id, el = document.querySelector(`[data-slpk="${CSS.escape(key)}"]`); if (el) el.innerHTML = slPacks(o, esc(key)); }
}
// v99: + and − count every tap at once and save the number a moment after the last one (each tap used to add to the last saved number)
const slN = new Map();   // id -> {q: the number shown, was: the last saved one, t: the timer}
function slCount(x, d){
  const q = Math.max(0, (+x.qty || 0) + d), p = slN.get(x.id) || {was: +x.qty || 0}; if (q === (+x.qty || 0)) return;
  x.qty = p.q = q; slN.set(x.id, p); slShow(x); clearTimeout(p.t); p.t = setTimeout(() => slCountSave(x.id), 450); }
function slCountSave(id, keep){
  const p = slN.get(id); if (!p) return slQ; clearTimeout(p.t); p.t = 0; const q = p.q, mine = () => slN.get(id) === p && p.q === q;
  return slQ = slQ.then(() => db.doc('sealed/' + id).update({qty: q}, keep)).then(() => { p.was = q; if (mine()) slN.delete(id); },
    () => { if (!mine()) return; slN.delete(id); const y = sealed.find(s => s.id === id); if (y){ y.qty = p.was; slShow(y); } status('Couldn’t save that change. Try again.', true); }); }
addEventListener('pagehide', () => { for (const [id, p] of slN) if (p.t) slCountSave(id, true); });
function slSaveOpened(x, up, msg){
  if (!x || !up) return slQ;
  const old = {}; for (const k in up) old[k] = x[k] === undefined ? null : x[k];
  const p = 'qty' in up && slN.get(x.id); if (p){ clearTimeout(p.t); slN.delete(x.id); old.qty = p.was; }   // the new number already has the taps in it
  Object.assign(x, up); slShow(x);
  return slQ = slQ.then(() => db.doc('sealed/' + x.id).update(up)).then(() => { if (msg) status(msg); })
    .catch(() => { const y = sealed.find(s => s.id === x.id); if (y) Object.assign(y, old); slShow(y || x); status('Couldn’t save that change. Try again.', true); });
}
function renderSealed(){
  const items = slItems();
  let boxes = 0, value = 0, paid = 0, paidOf = 0, gainV = 0, est = false;
  for (const x of items){ const q = +x.qty || 0; boxes += q; value += q * (+x.usd || 0); const c = costUsd(x); if (c != null){ paid += q * c; paidOf += q; gainV += q * (+x.usd || 0); if (x.costEst) est = true; } }
  const oldest = items.reduce((m,x) => !m || (x.priced && x.priced < m) ? x.priced : m, '');
  const rows = items.map(x => {
    const q = +x.qty || 0, c = costUsd(x), g = c != null && x.usd != null ? q * (x.usd - c) : null;
    const links = (x.parts || []).map((pp, i) => `<a href="${esc(PC + pp)}" target="_blank" rel="noopener noreferrer">${(x.parts.length > 1 ? ['ETB','bundle','part 3','part 4'][i] || 'part' : 'PriceCharting')}</a>`).join(' · ');
    return `<tr>
      <td class="pcell"><div class="pname">${esc(x.name)}${x.kind ? ` <small class="hint">${esc(x.kind)}</small>` : ''}</div><div class="what">${esc(x.set || '')}${x.what ? ' · ' + esc(x.what) : ''}</div>${x.note ? `<div class="what">${esc(x.note)}</div>` : ''}<div class="what">${links}${x.priced ? ' · priced ' + esc(fmtDate(x.priced)) : ''}${x.err ? ' · <span class="warn-txt">last refresh failed</span>' : ''}</div>${slCostNote(x)}<div data-slst="${esc(x.id)}"></div>${slOpenHtml(x)}</td>
      <td data-l="How many"><span class="qty"><button type="button" data-slq="${esc(x.id)}" data-d="-1" aria-label="One fewer">−</button><b class="num" data-sln="${esc(x.id)}">${q}</b><button type="button" data-slq="${esc(x.id)}" data-d="1" aria-label="One more">+</button></span>${q > 0 ? `<button type="button" class="linkbtn slopen" data-slopen="${esc(x.id)}" aria-label="Open one ${esc(x.name)}">Open one</button>` : ''}</td>
      <td class="r num" data-l="Market each">${money(x.usd)}</td>
      <td class="r num" data-l="Market total">${money(x.usd != null ? q * x.usd : null)}</td>
      <td class="r" data-l="Paid each"><span class="cost"><input inputmode="decimal" data-slc="${esc(x.id)}" value="${x.cost != null ? esc(x.cost) : ''}" placeholder="—" aria-label="Paid each for ${esc(x.name)}"><select data-slcc="${esc(x.id)}" aria-label="Currency paid in"><option value="CAD"${x.costCur !== 'USD' ? ' selected' : ''}>CA$</option><option value="USD"${x.costCur === 'USD' ? ' selected' : ''}>US$</option></select>${x.costEst && x.cost != null ? '<small class="hint" title="An estimate: Costco’s shelf price as remembered, not a receipt">est.</small>' : ''}</span></td>
      <td class="r num" data-l="Up / down">${g == null ? '<span class="hint">—</span>' : `<span class="gain${g < 0 ? ' neg' : ''}">${g < 0 ? '−' : '+'}${money(Math.abs(g))}</span>`}</td>
      <td data-l=""><button type="button" class="linkbtn" data-sldel="${esc(x.id)}" aria-label="Remove ${esc(x.name)}">Remove</button></td></tr>`; }).join('');
  const gain = paidOf ? gainV - paid : null;
  $('#main').innerHTML = `<div class="sealed">
    <h1>Sealed</h1>
    <p class="sub sl-short">PriceCharting’s sealed prices${oldest ? `, oldest read ${esc(fmtDate(oldest))}` : ''}${inCad() ? `, in CA$ at ${FXR} per US$` : ', in US$'}.</p>
    <p class="sub sl-long">Market value is PriceCharting’s sealed (“Ungraded”) price, from completed sales in US dollars${oldest ? `, oldest price read ${esc(fmtDate(oldest))}` : ''}. ${inCad() ? `Shown in CA$ at ${FXR} per US$ (Bank of Canada daily rate, ${esc(fmtDate(FXD))}).` : FXR ? `Pick CA$ in the menu to see Canadian dollars (Bank of Canada, ${FXR} on ${esc(fmtDate(FXD))}).` : ''}</p>
    <div class="cards">
      <div class="tile"><div class="lbl">Sealed items</div><b>${boxes}</b><span>${items.length} products</span></div>
      <div class="tile"><div class="lbl">Market value<span class="sl-pc"> (${curName()})</span></div><b>${money(value)}</b><span class="sl-pc">quantity × market price</span></div>
      <div class="tile"><div class="lbl">Paid</div><b>${paidOf ? money(paid) : '—'}</b><span>${paidOf ? (paidOf < boxes ? `for ${paidOf} of ${boxes} items` : 'for all items') + (est ? ' · includes estimates' : '') : 'add what you paid below'}</span></div>
      <div class="tile"><div class="lbl">Up / down</div><b>${gain == null ? '—' : (gain < 0 ? '−' : '+') + money(Math.abs(gain))}</b><span>${gain == null ? 'needs what you paid' : 'on the items with a price paid'}</span></div>
    </div>
    <p style="margin:12px 0 6px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><button type="button" class="btn ghost" id="slrefresh"${slBusy ? ' disabled' : ''}>${slBusy ? 'Refreshing…' : '↻ Refresh prices'}</button><span class="hint">${esc(slMsg)}</span></p>
    <div class="tablebox"><table class="sl"><thead><tr><th>Product</th><th>How many</th><th class="r">Market each</th><th class="r">Market total</th><th class="r">Paid each</th><th class="r">Up / down</th><th></th></tr></thead>
      <tbody>${rows || `<tr><td colspan="7" class="empty">${sealedLoaded ? 'No sealed products yet. Add one below.' : 'Loading…'}</td></tr>`}</tbody>
      ${items.length ? `<tfoot><tr><td class="pcell">Total</td><td data-l="Items" class="num">${boxes}</td><td></td><td class="r num" data-l="Market total">${money(value)}</td><td class="r num" data-l="Paid">${paidOf ? money(paid) : ''}</td><td class="r num" data-l="Up / down">${gain == null ? '' : `<span class="gain${gain < 0 ? ' neg' : ''}">${gain < 0 ? '−' : '+'}${money(Math.abs(gain))}</span>`}</td><td></td></tr></tfoot>` : ''}
    </table></div>
    <h2>Add a sealed product</h2>
    <form class="pcs-bar" id="slqf" role="search" data-nosubmit><label class="pcs-q"><span>Search PriceCharting</span><input id="slq" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="e.g. 30th Celebration UPC Day" value="${esc(slS.q)}"></label>
      <button type="submit" class="btn" id="slqgo">Search</button></form>
    <div id="slres" aria-live="polite">${slResHtml()}</div>
    <div class="addbox">
      <label>Name<input id="slname" placeholder="e.g. Delta Reign Elite Trainer Box" value="${esc(slF.name)}"></label>
      <label>PriceCharting link<input id="slurl" placeholder="https://www.pricecharting.com/game/…" inputmode="url" autocapitalize="off" value="${esc(slF.url)}"></label>
      <label>How many<input id="slqty" inputmode="numeric" value="${esc(slF.qty)}"></label>
      <label>Paid each <small>(optional, 0 if free)</small><span class="cost"><input id="slcost" inputmode="decimal" placeholder="—" value="${esc(slF.cost)}"><select id="slcur" aria-label="Currency paid in"><option value="CAD"${slF.cur !== 'USD' ? ' selected' : ''}>CA$</option><option value="USD"${slF.cur === 'USD' ? ' selected' : ''}>US$</option></select></span></label>
      <button type="button" class="btn" id="sladd">Add</button>
    </div>
    ${helpQ('sealed', 'Type the set and the product (UPC, ETB, booster bundle, tin…) and tap a match: the name, link and price fill in. You can still paste a pricecharting.com link yourself. Prices refresh by themselves once a day when you open this page. What you paid is saved in the currency you pick beside it. Tap Open one when you open a box or a case: it leaves the sealed count, and you can write what came out and count the packs as you go.')}
  </div>`;
  if (!slAuto && !slBusy && db && items.length && items.some(x => !x.priced || x.priced < today())){ slAuto = true; refreshSealed(false); }
  // v46: which of the 9 stores has each product in stock today, and the cheapest
  if (items.length) storeOffers(items.map(x => ({id:'sl-' + x.id, name:x.name, type:x.kind || ''}))).then(m => { if (view.name !== 'sealed') return;
    for (const x of items){ const el = document.querySelector(`[data-slst="${CSS.escape(x.id)}"]`); if (el) el.innerHTML = storeLine(m['sl-' + x.id]); } });
}
function slResHtml(){
  const S = slS, d = S.data;
  if (S.busy) return '<p class="sub pcs-note">Searching PriceCharting…</p>';
  if (S.err) return `<p class="sub pcs-note warn-txt">${esc(S.err)}</p>`;
  if (!d) return '';
  if (!d.items.length) return `<p class="sub pcs-note">No sealed products match in ${esc(d.sets.join(', '))}. Try the set’s name and a shorter product name, e.g. “151 ETB”.</p>`;
  return `<p class="sub pcs-note">${d.full ? 'Sealed products' : 'Closest matches'} in ${esc(d.sets.join(', '))}${d.named ? '' : ' (the most looked-at sets: add a set’s name to search another)'}. Tap one to fill in the form.</p>
    <div class="pcs-list">${d.items.map((x, i) => { const on = S.pick && S.pick.path === x.path;
      return `<button type="button" class="pcs-it${on ? ' on' : ''}" data-slpick="${i}" aria-pressed="${on}">${x.img ? `<img src="/api/pcimg?i=${esc(x.img)}" alt="" loading="lazy" data-err="swap" data-swap="span.pcs-noimg" data-txt="📦">` : '<span class="pcs-noimg">📦</span>'}<span class="pcs-tx"><b>${esc(x.name)}</b><small>${esc(x.set)} · ${x.usd != null ? 'market ' + money(x.usd) : 'no price yet'}</small></span>${on ? '<span class="pcs-ok" aria-hidden="true">✓</span>' : ''}</button>`; }).join('')}</div>`;
}
function slResDraw(){ const el = $('#slres'); if (el) el.innerHTML = slResHtml(); }
async function slSearch(){
  const q = slS.q.trim(); clearTimeout(slTimer);
  if (q.length < 2){ slS.data = null; slS.err = ''; slS.busy = false; slResDraw(); return; }
  const n = ++slS.seq; slS.busy = true; slS.err = ''; slResDraw();
  try { const r = await fetch('/api/pcsearch?q=' + encodeURIComponent(q), {credentials:'same-origin'});
    if (r.status === 401){ location.href = '/'; return; }
    const j = await r.json().catch(() => null); if (n !== slS.seq) return;
    if (!r.ok || !j || !j.items) throw new Error(j && j.error || 'http_' + r.status);
    slS.data = j; }
  catch(e){ if (n !== slS.seq) return; slS.data = null; slS.err = 'Couldn’t search PriceCharting just now. Try again in a moment, or paste a link below.'; }
  slS.busy = false; slResDraw();
}
async function pcFetch(path){
  const r = await fetch('/api/pc?p=' + encodeURIComponent(path), {credentials:'same-origin', cache:'no-store'});
  if (r.status === 401){ location.href = '/'; throw new Error('auth'); }
  const j = await r.json().catch(() => null); if (!r.ok || !j || !(j.usd > 0)) throw new Error((j && j.error) || 'http_' + r.status);
  return j.usd;
}
async function refreshSealed(manual){
  if (slBusy || !db) return; slBusy = true; slMsg = ''; if (manual) slDraw();
  let ok = 0, bad = 0;
  for (const x of slItems()){
    if (!manual && x.priced && x.priced >= today()) continue;
    if (!(x.parts && x.parts.length)) continue;
    try { let sum = 0; for (const pp of x.parts) sum += await pcFetch(pp);
      await db.doc('sealed/' + x.id).update({usd: +sum.toFixed(2), priced: today(), err: null}); ok++; }
    catch(e){ bad++; db.doc('sealed/' + x.id).update({err: String(e && e.message || e)}).catch(() => {}); }
  }
  slBusy = false; slMsg = bad ? `Couldn’t read ${bad} price${bad > 1 ? 's' : ''} from PriceCharting; showing the last one saved.` : ok ? `Updated ${ok} price${ok > 1 ? 's' : ''} from PriceCharting.` : '';
  slDraw();
}
function pcPath(u){ const m = String(u || '').trim().match(/^(?:https?:\/\/)?(?:www\.)?pricecharting\.com\/game\/(pokemon-[a-z0-9&%-]+\/[a-z0-9&;%-]+)\/?(?:[?#].*)?$/i); return m ? m[1].toLowerCase() : null; }
document.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t || !t.closest('.sealed')) return;
  if (t.dataset.slq && slTyping()) document.activeElement.blur();
  if (t.dataset.slq){ const x = sealed.find(y => y.id === t.dataset.slq); if (!x) return; slCount(x, +t.dataset.d); return; }
  if ((t.dataset.slopen || t.dataset.slback || t.dataset.slk || t.dataset.slshelf) && slTyping()) document.activeElement.blur();   // an iPhone tap leaves the box focused: this saves what was typed first
  // v95: opening, putting back, counting packs, and taking the shelf price
  if (t.dataset.slopen){ const x = sealed.find(y => y.id === t.dataset.slopen); if (x) slSaveOpened(x, slOpen.open(x, Date.now().toString(36), slDay()), `Opened one ${x.name}. Write what came out under it.`); return; }
  if (t.dataset.slback || t.dataset.slk){ const [id, o] = (t.dataset.slback || t.dataset.slk).split('|'), x = sealed.find(y => y.id === id); if (!x) return;
    if (t.dataset.slk){ const e = slOpened(x).find(y => y.id === o); if (e) slSaveOpened(x, slOpen.set(x, o, {k: (e.k || 0) + +t.dataset.d})); return; }
    const e = slOpened(x).find(y => y.id === o); if (e && (e.note || e.k) && !confirm('Put this back as sealed? What you wrote about it is deleted.')) return;
    slSaveOpened(x, slOpen.back(x, o)); return; }
  if (t.dataset.slshelf){ const x = sealed.find(y => y.id === t.dataset.slshelf), s = x && shelfOf(x); if (s) slSaveOpened(x, {cost: s.cad, costCur: 'CAD', costEst: false}, `Paid each is now CA$${s.cad.toFixed(2)}.`); return; }
  if (t.dataset.sldel){ const x = sealed.find(y => y.id === t.dataset.sldel); if (!x || !confirm(`Remove ${x.name} from your sealed list?`)) return;
    db.doc('sealed/' + x.id).delete().catch(() => status('Couldn’t remove that. Try again.', true)); return; }
  if (t.id === 'slrefresh'){ refreshSealed(true); return; }
  if (t.dataset.slpick != null){ const x = slS.data && slS.data.items[+t.dataset.slpick]; if (!x) return;
    slS.pick = x; slF.name = /^(pokemon )?(japanese |chinese )?promo$/i.test(x.set) ? x.name : x.set + ' ' + x.name; slF.url = PC + x.path;
    const nm = $('#slname'), u = $('#slurl'); if (nm) nm.value = slF.name; if (u) u.value = slF.url;
    slResDraw();
    const box = $('.sealed .addbox'); if (box){ box.classList.remove('pcs-flash'); void box.offsetWidth; box.classList.add('pcs-flash'); box.scrollIntoView({block:'nearest', behavior:'smooth'}); }
    status(`Filled in ${slF.name}${x.usd != null ? ' (market ' + money(x.usd) + ')' : ''}. Set how many, then tap Add.`); return; }
  if (t.id === 'sladd'){
    const name = $('#slname').value.trim(), path = pcPath($('#slurl').value), qty = Math.max(1, Math.round(+$('#slqty').value || 1));
    const pk = slS.pick && slS.pick.path === path ? slS.pick : null;
    // v45: What was paid can be given here, 0 included; blank means not known yet
    const cv = String($('#slcost').value || '').trim().replace(/[$,\s]|CA|US/gi, ''), cost = cv === '' ? null : +cv, costCur = $('#slcur').value === 'USD' ? 'USD' : 'CAD';
    if (cost != null && !(cost >= 0)){ slMsg = 'Paid each should be a number, like 0 or 149.99.'; renderSealed(); return; }   // v45: picked from the search, so its set and price are known
    if (!name){ slMsg = 'Give the product a name.'; renderSealed(); return; }
    if (!path){ slMsg = 'That doesn’t look like a pricecharting.com/game/pokemon-… link.'; renderSealed(); $('#slname').value = name; return; }
    const id = (path.replace(/[^a-z0-9]+/g, '-') + '-' + Date.now().toString(36)).slice(-120);
    t.disabled = true;
    db.doc('sealed/' + id).set({order: 50 + slItems().length, name, kind:'', set: pk ? pk.set : '', what:'', qty, parts:[path], usd: pk && pk.usd != null ? pk.usd : null, priced: pk && pk.usd != null ? today() : '', cost: cost == null ? null : +cost.toFixed(2), costCur, added:new Date().toISOString()})
      .then(() => { slF = {name: '', url: '', qty: '1', cost: '', cur: slF.cur}; slS = {q: '', busy: false, err: '', data: null, pick: null, seq: slS.seq + 1}; slMsg = pk ? `Added ${name}.` : 'Added. Reading its price…'; if (pk) renderSealed(); else refreshSealed(true); })
      .catch(() => { t.disabled = false; status('Couldn’t add that. Try again.', true); });
  }
});
// v45: keep what is typed, and search as you type (a short pause after the last key)
document.addEventListener('input', e => {
  const t = e.target; if (!t.closest || !t.closest('.sealed')) return;
  if (t.id === 'slname') slF.name = t.value; else if (t.id === 'slqty') slF.qty = t.value; else if (t.id === 'slcost') slF.cost = t.value; else if (t.id === 'slcur') slF.cur = t.value;
  else if (t.id === 'slurl'){ slF.url = t.value; if (slS.pick && pcPath(t.value) !== slS.pick.path){ slS.pick = null; slResDraw(); } }
  else if (t.id === 'slq'){ slS.q = t.value; clearTimeout(slTimer); slTimer = setTimeout(() => { if (slS.q.trim().length >= 3) slSearch(); }, 600); }
});
document.addEventListener('submit', e => { if (e.target && e.target.id === 'slqf'){ e.preventDefault(); slS.q = ($('#slq') || {}).value || ''; slSearch(); const i = $('#slq'); if (i) i.blur(); } });
document.addEventListener('change', e => {
  const t = e.target; if (!t.closest || !t.closest('.sealed')) return;
  if (t.dataset.slc){ const v = t.value.trim().replace(/[$,\s]|CA|US/gi, ''); const n = v === '' ? null : +v;
    if (n != null && !(n >= 0)){ t.value = ''; return; }
    db.doc('sealed/' + t.dataset.slc).update({cost: n == null ? null : +n.toFixed(2), costEst: false}).then(slDraw).catch(() => status('Couldn’t save what you paid. Try again.', true)); }
  else if (t.dataset.slnote || t.dataset.slin){ const [id, o] = (t.dataset.slnote || t.dataset.slin).split('|'), x = sealed.find(y => y.id === id);
    slSaveOpened(x, x && slOpen.set(x, o, t.dataset.slnote ? {note: t.value.trim()} : {n: Math.min(999, Math.round(+t.value) || 0)})); }
  else if (t.dataset.slcc){ db.doc('sealed/' + t.dataset.slcc).update({costCur: t.value === 'USD' ? 'USD' : 'CAD'}).catch(() => status('Couldn’t save that. Try again.', true)); }
});
// Currency: the rate is the Bank of Canada's daily USD/CAD, through /api/fx; the last one is kept on this device.
async function loadFx(){
  try { const r = await fetch('/api/fx', {credentials:'same-origin', cache:'no-store'}); const j = await r.json();
    if (r.ok && j.rate > 0){ const changed = j.rate !== FXR; FXR = j.rate; FXD = j.date || ''; prefs.fx = {rate:FXR, date:FXD}; savePrefs(); if (changed && ORDER.length && !op) render(); }
  } catch(e){}
  if (CUR === 'CAD' && !FXR) status('Couldn’t get today’s exchange rate, so prices stay in US$.', true);
}
function setCur(c){
  CUR = c === 'CAD' ? 'CAD' : 'USD'; prefs.cur = CUR; prefs.curUS1 = 1; savePrefs(); curButtons();
  if (CUR === 'CAD' && !FXR) loadFx();
  if (op && typeof opTotals === 'function'){ try { opTotals(); } catch(e){} }
  if (!op) render();
}

/* ---------- start ---------- */
async function start(){
  try {
    // v63: the parts arrive in parallel; part c0 carries the price note and the sets' order in the whole file
    const parts = await Promise.all(DATA_V.sets.map(p => { const [f, v] = p.split('.'); return fetch('/sets/' + f + '.json?v=' + v).then(r => { if (!r.ok) throw new Error('sets part ' + f); return r.json(); }); }));
    if (!parts.length || !parts[0].order) throw new Error('no sets parts');
    const data = {_prices: parts[0]._prices, sets: {}};
    for (const k of parts[0].order) for (const p of parts) if (p.sets[k]){ data.sets[k] = p.sets[k]; break; }
    SETS = data.sets; META = META0 = 'Prices: ' + String(data._prices).replace(/,?\s*CAD at [\d.]+/, '') + ', stored in US dollars.';
    // the snapshot is stored in CA$ at 1.43; v31.2: a set marked cur: 'USD' (Aura Seeker, priced from TCGCSV on 11 Dec) is already in US$
    for (const k in SETS) PXC.toUsd(SETS[k]);
    ORDER = Object.keys(SETS).sort((a,b) => SETS[a].name.localeCompare(SETS[b].name));
  } catch { status('Couldn’t load the card lists. Reload the page to try again.', true); return; }
  // v31.2: newest TCGplayer prices before the first draw when they come quickly, else redraw when they land
  const lp = loadLatest(); let lpDone = false; lp.then(() => { lpDone = true; });
  await Promise.race([lp, new Promise(r => setTimeout(r, 2500))]);
  if (!lpDone) lp.then(n => { if (n && !op) render(); });
  route(); if (!location.hash) render();
  loadFx();
  db = makeDb();
  if (!db){ status('Your saved collection isn’t reachable in this view, so counts start empty and won’t be saved. Reload the page to try again.', true); return; }
  let first = true; const t = setTimeout(() => status('Still reaching your saved collection… counts may be out of date.', true), 10000);
  db.collection('owned').onSnapshot(snap => {
    // v56.1: only redraw when something changed. Each save came back here and redrew the whole page 0.7 s after a tap, and the
    // check every 30 s did the same while you sat on a set.
    let changed = first; ownedReady = true;
    // v78: what the server has, plus this device's changes still on their way. A set with a failed save keeps its own picture until
    // that save is answered (the server may or may not have it already).
    const seen = new Set();
    for (const d of snap.docs){ seen.add(d.id); const L = pend[d.id] || []; if (L.some(b => b.tried)) continue;
      const v = d.data(), c = JSON.parse(JSON.stringify(v.c || {})), p = JSON.parse(JSON.stringify(v.p || {})), was = owned[d.id];
      for (const b of L){ addCounts(c, b.d); for (const n in b.d) delete p[n]; }
      if (was && countsKey(was.c) === countsKey(c) && JSON.stringify(was.p || {}) === JSON.stringify(p)) continue;
      changed = true; owned[d.id] = {c, p}; }
    if (first){ for (const code in pend) if (!seen.has(code) && !owned[code]) owned[code] = {c: pend[code].reduce((c, b) => addCounts(c, b.d), {}), p: {}};
      if (Object.keys(pend).length) setTimeout(flush, 0); }
    if (!snap.metadata.fromCache){ clearTimeout(t); if (first){ first = false; status('Up to date · changes save automatically'); } }
    const ae = document.activeElement && document.activeElement.id;
    if (!changed) return;
    if (ae === 'cardq' || ae === 'addnum' || ae === 'vq' || view.name === 'snap') renderSetList(); else render();
  }, () => { clearTimeout(t); status('Lost the connection to your saved collection. Reload to reconnect.', true); });
  db.collection('buylist').onSnapshot(snap => {
    buy = snap.docs.map(d => ({id:d.id, ...d.data()})); buyReady = true;
    if (['buy', 'overview', 'find', 'closest'].includes(view.name)) render(); else if (view.name === 'view' && PAGE === 'binder') cardWantDraw(); else if (view.name === 'set' && (!document.activeElement || !['cardq', 'addnum'].includes(document.activeElement.id))) renderSet(view.set);
  }, () => {});
  db.collection('vbinder').onSnapshot(snap => {
    if (vsWait || vsSoon){ vsLate = true; return; }   // v99: this page's own change is on its way; the list is read again after it
    for (const k in vb) delete vb[k]; for (const k in vbSeen) delete vbSeen[k];
    for (const d of snap.docs){ if ((+d.data().era || 0) < GAME_ERA) continue; vb[d.id] = {c: copyOf(d.data().c)}; vbSeen[d.id] = copyOf(d.data().c); }
    vbLoaded = true; if (PAGE === 'packs') bootCheck(); if (view.name === 'set' && PAGE === 'packs') renderSet(view.set); battleCards();
    if (view.name === 'game' && !op) renderGame(); else if (view.name === 'vbinder') renderVBinder();
  }, () => {});
  db.collection('vgame').onSnapshot(snap => {
    if (vsWait || vsSoon){ vsLate = true; return; } // v46.1: a save of this page is on its way; its copy is the newest
    const d = snap.docs.find(x => x.id === 'state' && (+x.data().era || 0) >= GAME_ERA); // v24: a pre-reset wallet is ignored
    if (d && vstateLoaded && (+d.data().rev || 0) < vsRev) return;
    if (d) vsRev = +d.data().rev || 0;
    if (d) vstate = Object.assign({wallet:DAILY, day:'', opened:0, spent:0, won:0, sold:0, daily:dailyAmt(1)}, JSON.parse(JSON.stringify(d.data())));
    else if (!vstateLoaded){ vstate.day = today(); saveVState(); }
    errLogSend(); // v32.1: rows logged before sign-in finished go now
    vstateLoaded = true; if (PAGE === 'packs') bootCheck(); battleCards(); ovClaimSync(); if (view.name === 'buy' && typeof wantOrders === 'function') wantOrders();
    if (view.name === 'game' && !op) renderGame(); else if (view.name === 'vbinder') renderVBinder(); else if (view.name === 'shop' && !op && window.renderShop && !document.querySelector('.sh-crack')) window.renderShop();
  }, () => {});
  db.collection('xsets').onSnapshot(snap => {
    let added = false;
    for (const d of snap.docs){ const v = d.data(); try {
      if (v.extend){ if (SETS[d.id]){ const before = SETS[d.id].cards.length; xext[d.id] = (v.cards || []).slice(); extendSet(d.id, v.cards || []); if (SETS[d.id].cards.length !== before) added = true; } }
      else if (!SETS[d.id] || SETS[d.id].temp){ installSet(d.id, v, false); added = true; }
    } catch(e){} }
    if (added){ if (location.hash.startsWith('#set-') && view.name !== 'set') route(); else renderSetList(); }
  }, () => {});
  db.collection('sealed').onSnapshot(snap => {
    sealed = snap.docs.map(d => ({id:d.id, ...JSON.parse(JSON.stringify(d.data()))}));
    for (const x of sealed) if (slN.has(x.id)) x.qty = slN.get(x.id).q;   // taps not saved yet
    sealedLoaded = true; seedSealed(); ovValSync();
    slDraw();
  }, () => {});
  db.collection('photos').onSnapshot(snap2 => {
    for (const k of Object.keys(photos)) delete photos[k];
    for (const d of snap2.docs) photos[d.id] = d.data();
    if (view.name === 'view' && document.activeElement?.id !== 'vq') renderViewer();
  }, () => {});
}
(async () => {
  sampler = {json: async (prompt, {images}) => {
    const r = await fetch('/api/read', {method:'POST', headers:{'Content-Type':'image/jpeg', 'X-Req':'1'}, body: images[0], credentials:'same-origin'});
    if (r.status === 401){ location.href = '/'; throw {code:'auth'}; }
    if (r.status === 429){ const j = await r.json().catch(() => null); throw j && j.error === 'daily_cap' ? {code:'daily_cap', detail:j.detail} : {code:'rate_limited'}; }   // v63: daily cap has its own message
    const j = await r.json().catch(() => null);
    if (!r.ok || !j) throw {code:'http', detail: j && j.error};
    return j;
  }};
  assets = {upload: async blob => { const r = await fetch('/api/blob', {method:'POST', headers:{'Content-Type': blob.type || 'image/jpeg', 'X-Req':'1'}, body: blob, credentials:'same-origin'});
    if (r.status === 401){ location.href = '/'; throw {code:'auth'}; } if (!r.ok) throw {code: r.status === 413 ? 'quota_exceeded' : r.status === 429 ? 'daily_cap' : 'http'}; return r.json(); }};
})();
/* wandering lens: crosses the screen on a gentle curve every 20–30 s, twirling the backdrop beneath it */
/* ---------- v23 "Meadow" background; v24: a photo ----------
   The picture is "Lake surrounded by pine trees" by Les Elby, in /bg/. Since v161 as AVIF
   files, less than half the download: 2048 wide for most desktops, 2560 wide (-big) for sharper or wider screens, and a 1072 x 1728 middle
   strip for phones (small, for iPhone memory). The older webp files stay for a browser that can't read AVIF. Night is a moonlit grade
   of the same photo made offline (tools/bg/make.py), with stars, a moon and the shore flowers glowing.
   Live parts on top, each a small layer: a shimmer on the lake, a breeze of light over the grass, butterflies, birds and a
   dragonfly by day, glow bugs and shooting stars at night. The picture itself stands still (v148). Positions are in the
   photo's own pixels (4032 x 3024). The whole scene leaves the page while packs open, to free memory for the cards. */
(() => {
  let seed = 52021; const R = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const f1 = n => n.toFixed(1);
  const PW = 4032, PH = 3024, LITE = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
  // the part of the photo each file holds (phones get a strip from the middle), and where to anchor it vertically
  const REG = LITE ? {x0: 1078, x1: 2954, fy: .5} : {x0: 0, x1: PW, fy: .12};
  // which copy: the same rule as public/glass.css, so every page shares one download
  const BIG = matchMedia('(min-width:2049px),(min-resolution:1.5dppx)'); let oldImg = false;
  const src = dark => { const n = '/bg/meadow-' + (dark ? 'night' : 'day'); return oldImg ? n + (LITE ? '-phone' : '') + '.webp?v=24' : n + (LITE ? '-phone' : BIG.matches ? '-big' : '') + '.avif?v=1'; };
  const isDark = () => document.documentElement.dataset.sky === 'night';

  // ---- the lake's shimmer: short glints that drift and fade in turn; the moon's path at night (lake: y 1190 to 2090)
  const LY0 = 1190, LY1 = 2090;
  function shimmer(sd, n){
    seed = sd; let a = '', b = '', m = '';
    for (let i = 0; i < n; i++){ const t = R() ** .8, y = LY0 + 40 + t * (LY1 - LY0 - 120), len = 14 + t * 70 + R() ** 2 * 90, x = REG.x0 + R() * (REG.x1 - REG.x0);
      const s = `M${f1(x)} ${f1(y)}q${f1(len / 2)} ${f1(-4 - t * 6)} ${f1(len)} 0`; if (R() < .5) a += s; else b += s; }
    for (let i = 0; i < 26; i++){ const t = i / 26, y = LY0 + 50 + t * 700 + R() * 24, w = 20 + R() * 70 + t * 60; m += `M${f1(2700 - w / 2 + (R() - .5) * (60 + t * 140))} ${f1(y)}h${f1(w)}`; }
    return `<path class="m-sh1" d="${a}" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><path class="m-sh2" d="${b}" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/>`
      + `<g class="m-moonref"><ellipse cx="2700" cy="1560" rx="170" ry="430" fill="url(#mMoonW${sd})"/><path d="${m}" fill="none" stroke="#f6eebc" stroke-width="4" stroke-linecap="round" stroke-opacity=".45"/></g>`
      + `<defs><radialGradient id="mMoonW${sd}"><stop offset="0" stop-color="#f6eebc" stop-opacity=".22"/><stop offset="1" stop-color="#f6eebc" stop-opacity="0"/></radialGradient></defs>`;
  }
  const wv = `<svg class="m-wv" data-y0="${LY0}" data-y1="${LY1}" preserveAspectRatio="none">${shimmer(331, LITE ? 60 : 110)}</svg><svg class="m-wv m-wv2" data-y0="${LY0}" data-y1="${LY1}" preserveAspectRatio="none">${shimmer(778, LITE ? 60 : 110)}</svg>`;

  seed = 2604;
  let motes = ''; for (let i = 0; i < (LITE ? 10 : 16); i++) motes += `<i class="m-mote" style="left:${f1(4 + R() * 92)}%;top:${f1(40 + R() * 54)}%;--mx:${(R() - .3) * 90 | 0};--my:${-20 - R() * 60 | 0};animation-duration:${f1(9 + R() * 8)}s;animation-delay:${f1(-R() * 16)}s"></i>`;
  const bf = [['#ffc56a', '#e0602a'], ['#fffbe6', '#e6c65a'], ['#bfe4ff', '#3a7bd5']].map(([a, b], i) => `<i class="m-bf m-bf${i + 1}" style="--wa:${a};--wb:${b}"><i class="m-bfw"><b></b><b></b></i></i>`).join('');
  const birds = [0, 1, 2].map(i => `<i class="m-bird" style="margin-top:${[0, 14, 22][i]}px;margin-left:${[0, -26, -12][i]}px;--bs:${[1, .8, .7][i]}"><svg viewBox="0 0 24 10"><path d="M1 8Q6 0 12 6Q18 0 23 8" fill="none" stroke="#3d4d60" stroke-width="1.9" stroke-linecap="round"/></svg></i>`).join('');
  const dfly = `<i class="m-dfly"><svg viewBox="0 0 34 16"><g fill="#e8f7ff" fill-opacity=".55" stroke="#9cc7de" stroke-width=".5"><ellipse cx="11" cy="4" rx="8" ry="2.4" transform="rotate(-12 11 4)"/><ellipse cx="21" cy="4" rx="8" ry="2.4" transform="rotate(12 21 4)"/><ellipse cx="11" cy="9" rx="7" ry="2" transform="rotate(10 11 9)"/><ellipse cx="21" cy="9" rx="7" ry="2" transform="rotate(-10 21 9)"/></g><path d="M16 4L16 15" stroke="#1f6f8f" stroke-width="2.2" stroke-linecap="round"/><circle cx="16" cy="3.4" r="2.1" fill="#2a8fb0"/></svg></i>`;

  const root = document.createElement('div'); root.className = 'scene meadow m-pic' + (LITE ? ' m-lite' : ''); root.setAttribute('aria-hidden', 'true');
  root.innerHTML = `<div class="m-g m-far"><div class="m-world"><img class="m-photo" alt="" decoding="async">${wv}</div>`
    + `<div class="m-zone" data-y0="0" data-y1="700">${birds}<i class="m-shoot"></i><i class="m-shoot m-shoot2"></i></div>`
    + `<div class="m-zone" data-y0="2000" data-y1="2900">${bf}</div><div class="m-zone" data-y0="1300" data-y1="1900" data-x0="1500" data-x1="2700">${dfly}</div>`
    + `<i class="m-gust"></i></div><div class="m-g m-air">${motes}</div>`;
  document.body.prepend(root);
  const img = root.querySelector('.m-photo'); let shown = '';
  // v48: with Menu → 👓 Easy to see → Plain background on (html.see-solid, public/see.js), the photo isn't downloaded at all
  const setSrc = () => { const u = document.documentElement.classList.contains('see-solid') ? '' : src(isDark()); if (u !== shown){ shown = u; if (u) img.src = u; else img.removeAttribute('src'); } };
  img.onerror = () => { if (!oldImg && shown){ oldImg = true; setSrc(); } };   // no AVIF in this browser: the webp files
  setSrc(); new MutationObserver(setSrc).observe(document.documentElement, {attributes: true, attributeFilter: ['data-sky', 'class']});

  // ---- fit to the screen: the photo (its region) covers the screen with a small bleed
  const M = 24; let lw = 0, lh = 0;
  function layout(){
    const vw = root.clientWidth, vh = root.clientHeight; if (!vw || !vh || (vw === lw && vh === lh)) return; lw = vw; lh = vh;
    const RW = REG.x1 - REG.x0, s = Math.max((vw + 2 * M) / RW, (vh + 2 * M) / PH), ox = (vw - RW * s) / 2 - REG.x0 * s, oy = (vh - PH * s) * REG.fy;
    const X = x => ox + x * s, Y = y => oy + y * s;
    Object.assign(img.style, {left: f1(X(REG.x0)) + 'px', top: f1(Y(0)) + 'px', width: f1(RW * s) + 'px', height: f1(PH * s) + 'px'});
    for (const el of root.querySelectorAll('.m-wv')){ const y0 = +el.dataset.y0, y1 = +el.dataset.y1;
      el.setAttribute('viewBox', `${REG.x0} ${y0} ${RW} ${y1 - y0}`); Object.assign(el.style, {left: f1(X(REG.x0)) + 'px', top: f1(Y(y0)) + 'px', width: f1(RW * s) + 'px', height: f1((y1 - y0) * s) + 'px'}); }
    for (const el of root.querySelectorAll('.m-zone')){ const d = el.dataset, zx0 = d.x0 ? Math.max(0, X(+d.x0)) : 0, zx1 = d.x1 ? Math.min(vw, X(+d.x1)) : vw, zy = Math.max(0, Y(+d.y0)), zh = Math.max(40, Math.min(vh, Y(+d.y1)) - zy);
      Object.assign(el.style, {left: f1(zx0) + 'px', top: f1(zy) + 'px', width: f1(zx1 - zx0) + 'px', height: f1(zh) + 'px'}); el.style.setProperty('--zw', f1(zx1 - zx0) + 'px'); el.style.setProperty('--zh', f1(zh) + 'px'); }
    const g = root.querySelector('.m-gust'); Object.assign(g.style, {top: f1(Math.max(0, Y(2150))) + 'px', height: f1(Math.max(80, vh - Y(2150))) + 'px'});
  }
  layout(); addEventListener('resize', () => requestAnimationFrame(layout), {passive: true});

  // while a pack is being opened, take the whole scene out of the page so its memory is free for the cards; put it back after
  new MutationObserver(() => { const busy = !!document.querySelector('body > .opening, body > .sh-crack');
    if (busy && root.isConnected) root.remove(); else if (!busy && !root.isConnected) document.body.prepend(root); }).observe(document.body, {childList: true});
  // v148: The picture
  // no longer drifts, and no longer follows the mouse, the scroll or a tilted phone. Only the layers over it move (app.css).
})();

/* ---------- v34.1 walkthrough. Opens on its own the first time a new person signs in (remembered per person in this browser), and
   any time from Menu → Help and tour (v177: 7 steps, it was 10). A dialog: Back, Next, Escape or "Skip" closes it; focus stays inside while it's open. */
const TOUR = [
  {i:'👋', t:'Welcome to Pikadex', b:`<p>This site has two halves:</p><ul><li><b>Your real cards</b>: the cards you own, card by card, with market prices.</li><li><b>The game</b>: open virtual packs, fill your Virtual Collections and battle. Nothing in the game costs real money.</li></ul><p>You start with <b>$50,000 of game money</b> to explore. This takes about a minute.</p>`},
  {i:'📒', t:'Log your real cards', b:`<p>Open <b>Cards</b>, pick a set, and press + beside each card you have. Or take a photo: <b>Snap</b> reads one card or a whole binder page and lets you add them in one go.</p><p><b>Home</b> shows how complete each set is and what your cards are worth.</p>`, go:['/#sets','Open Sets']},
  {i:'🛒', t:'Track what to buy', b:`<p>Add cards you’re hunting to your <b>Want list</b>, see where to buy them, and set a target price on any card, pack or box.</p><p>Prices are TCGplayer market prices. Switch between US$ and CA$ in the Menu.</p>`, go:['/#buy','Open the Want list']},
  {i:'🎁', t:'Rip some packs', b:`<p>Spend game money on packs in <b>Ripparoo</b> or at <b>Pika Mart</b>, then rip them open. Every card you pull is kept in your <b>Virtual Collections</b>, and you can send the good ones for grading.</p><p>Claim your daily prize there or on <b>Home</b>. The streak pays more the longer it runs.</p>`, go:['/packs#game','Open Ripparoo']},
  {i:'⚔️', t:'Battle', b:`<p>Play the Pokémon card game against the computer or someone you know in <b>Battle</b>. The 🎓 coach in the menu helps while you learn: turn it to Hint or Off when you’re ready.</p>`, go:['/battle','Open Battle']},
  {i:'🤝', t:'Compare and trade', b:`<p>In <b>Compare binders</b> you and a friend can see which cards each of you has that the other needs. They see card counts only, no prices.</p><p>The <b>Trade Counter</b> is for swaps, of real cards and of virtual ones.</p><p>Nobody sees your cards in either until you switch it on.</p>`, go:['/trade','Open the Trade Counter']},
  {i:'🔑', t:'That’s the tour', b:`<p>Everything is under <b>Home, Cards, Add, Want and Play</b>, with a few extras in the <b>Menu</b>.</p><p>Stuck, or want to see this again? <b>Help and tour</b> in the Menu has this tour, common questions and a way to write to the owner.</p><p>Have fun!</p>`, go:['/#help','Open Help']},
];
const TOUR_KEY = () => LSK('ppb-tour');
function tourOpen(at){
  if (document.querySelector('.tourveil')) return;
  let i = Math.max(0, Math.min(+at || 0, TOUR.length - 1)); const was = document.activeElement;
  const w = document.createElement('div'); w.className = 'tourveil';
  w.innerHTML = `<div class="tourbox" role="dialog" aria-modal="true" aria-labelledby="tour-h"></div>`;
  const box = w.firstChild;
  const close = () => { try { localStorage.setItem(TOUR_KEY(), 'done'); } catch(e){} w.remove(); document.removeEventListener('keydown', key, true); if (was && was.focus) was.focus(); };
  const draw = () => { const s = TOUR[i], last = i === TOUR.length - 1;
    box.innerHTML = `<div class="tico" aria-hidden="true">${s.i}</div><h2 id="tour-h" tabindex="-1">${s.t}</h2><p class="tstep">Step ${i + 1} of ${TOUR.length}</p>${s.b}${s.go ? `<a class="tgo" href="${s.go[0]}" data-tourgo>${s.go[1]} ›</a>` : ''}
      ${s.go ? '<p class="tstep">That link closes the tour. It’s in the menu any time.</p>' : ''}<div class="tctl">${last ? '' : '<button type="button" class="btn ghost" data-tour="skip">Skip</button>'}<span class="tdots" aria-hidden="true">${TOUR.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</span><span style="display:flex;gap:8px">${i ? '<button type="button" class="btn ghost" data-tour="back">Back</button>' : ''}<button type="button" class="btn" data-tour="next">${last ? 'Done' : i ? 'Next' : 'Show me around'}</button></span></div>`;
    box.querySelector('#tour-h').focus(); };
  const key = e => { if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key === 'Tab'){ const f = [...box.querySelectorAll('a[href],button')]; if (!f.length) return; const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === a || document.activeElement === box.querySelector('#tour-h'))){ e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z){ e.preventDefault(); a.focus(); } } };
  w.addEventListener('click', e => { const b = e.target.closest('[data-tour]');
    if (e.target.closest('[data-tourgo]')){ try { localStorage.setItem(TOUR_KEY(), 'done'); } catch(x){} w.remove(); document.removeEventListener('keydown', key, true); return; } // the link goes there; the tour is in the menu
    if (!b) return; const a = b.dataset.tour;
    if (a === 'skip' || (a === 'next' && i === TOUR.length - 1)) return close();
    i += a === 'next' ? 1 : -1; draw(); });
  document.body.appendChild(w); document.addEventListener('keydown', key, true); draw();
}
document.addEventListener('click', e => { if (!e.target.closest('#tourbtn')) return; e.preventDefault(); if (typeof menu === 'function') menu(false); tourOpen(0); });

function helpDot(n){
  for (const [q, l] of [['#menubtn', 'Menu'], ['#dockmore', 'Menu'], ['#tab-help', 'Help and tour']]){ const b = $(q); if (!b) continue;
    b.toggleAttribute('data-turn', n > 0); if (n || q === '#menubtn') b.setAttribute('aria-label', n ? `${l}: ${n} new ${n === 1 ? 'message' : 'messages'}` : l); else b.removeAttribute('aria-label'); }
}
if (window.PPB_ME && ME.role === 'admin') fetch('/api/admin/help?n=1', {credentials: 'same-origin', cache: 'no-store'}).then(r => r.ok ? r.json() : {}).then(j => { if (j.unread) helpDot(j.unread); }).catch(() => { /* offline: the Help page still has them */ });
// First visit for a new person
setTimeout(() => { let seen = 'done'; try { seen = localStorage.getItem(TOUR_KEY()); } catch(e){}
  if (!seen && ME.role !== 'admin') tourOpen(0); }, 900);
