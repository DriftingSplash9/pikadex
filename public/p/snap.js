/* built by tools/pages/build.mjs from pages/snap.js: edit that, not this file */
/* v87: Snap (photo -> identify -> price or add), moved out of core.js as it was. core.js loads this file the first time Snap is opened
   (snapNeed there), on the Binder page only. It shares core.js's names; `snap` (the state), cardOf and norm stayed in core.js. */
const FIN_FROM_READ = {regular:'R', holo:'H', reverse:'RH', reverseholo:'RH', fullart:'H', pokeball:'PB', masterball:'MB'};
const SNAP_BARE_SUFFIX = new Set(['ex','gx','v','vmax','vstar','break','lvx','prime','star','delta','mega','m','tag','team']);
const SNAP_MAX_RESCAN = 4;

function snapParseNum(raw){
  const s = String(raw || '').trim();
  if (!s) return {pre:'', num:null, tot:null, lbl:'', setHint:''};
  // Special alphanumeric labels like R/RGB, G/RGB, B/RGB
  if (/^[A-Za-z]+\/[A-Za-z]+$/.test(s)) return {pre:'', num:null, tot:null, lbl:s.toUpperCase(), setHint:''};
  // Optional leading set code + language tag (e.g. "MEW EN 005/165")
  let rest = s, setHint = '';
  const lead = rest.match(/^([A-Za-z0-9]{2,5})\s+(?:EN|ENG|JP|JPN)\s+(.+)$/i);
  if (lead){ setHint = lead[1].toUpperCase(); rest = lead[2].trim(); }
  else rest = rest.replace(/\b(?:EN|ENG|JP|JPN)\b/gi, ' ').trim();
  // Letter-prefixed with optional slash total: SV098/SV122, TG03/TG30, GG30/GG70, RC05/RC32, SWSH224
  let m = rest.match(/#?([A-Za-z]{1,5})\s*-?\s*0*(\d+)(?:\s*\/\s*(?:[A-Za-z]{1,5}\s*-?\s*)?0*(\d+))?/);
  if (m) return {pre: m[1].toUpperCase(), num: +m[2], tot: m[3] ? +m[3] : null, lbl:'', setHint};
  // Standard numeric with optional slash total: 095/196, 36/108, 224
  m = rest.match(/#?0*(\d+)(?:\s*\/\s*0*(\d+))?/);
  if (m) return {pre:'', num: +m[1], tot: m[2] ? +m[2] : null, lbl:'', setHint};
  return {pre:'', num:null, tot:null, lbl:'', setHint};
}
function snapMatchSet(readSet, code, s){
  const rs = norm2(readSet), rsFlat = norm(readSet);
  if (!rsFlat) return 0;
  if (rsFlat === norm(code) || rsFlat === norm(s.name)) return 4;
  const snw = norm2(s.name);
  const rsCore = rs.replace(/^(?:pokemon(?: tcg)?|scarlet violet|sword shield|sun moon|xy|mega evolution)\s+/, '').trim();
  if (rs.length >= 3 && (' ' + snw + ' ').includes(' ' + rs + ' ')) return 3;
  if (rsCore.length >= 3 && (' ' + snw + ' ').includes(' ' + rsCore + ' ')) return 3;
  if (snw.length >= 4 && (' ' + rs + ' ').includes(' ' + snw + ' ')) return 2;
  return 0;
}
function snapEraIdx(code){
  const i = ERAS.findIndex(([e]) => e === eraOf(code));
  return i >= 0 ? i : ERAS.length;
}
function matchCard(r, lim = 6){
  const rawName = String(r.name || '').trim();
  const nm = norm(rawName), nw = norm2(rawName);
  const usableName = nm === 'n' ? /^[nN]$/.test(rawName) : (nm.length >= 2 && !SNAP_BARE_SUFFIX.has(nm));
  const suffixHint = !usableName && SNAP_BARE_SUFFIX.has(nm) ? nm : '';
  const p = snapParseNum(r.number);
  if (!usableName && p.num == null && !p.lbl) return [];
  const nt = nw ? nw.split(' ') : [];
  const knownPre = new Set(ORDER.map(k => SETS[k].pre && SETS[k].pre.toUpperCase()).filter(Boolean));
  const out = [];
  for (const code of ORDER){
    const s = SETS[code];
    const setSc = Math.max(snapMatchSet(r.setName, code, s), p.setHint && norm(p.setHint) === norm(code) ? 4 : 0);
    const sPre = s.pre ? s.pre.toUpperCase() : '';
    const preHit = !!(p.pre && sPre && sPre === p.pre);
    const preCodeHit = !!(p.pre && !preHit && code.toUpperCase() === p.pre);
    const preMiss = !!(p.pre && knownPre.has(p.pre) && !preHit);
    const totHit = p.tot != null && s.printed === p.tot;
    for (const c of s.cards){
      const lblHit = !!(p.lbl && c.lbl && c.lbl.toUpperCase() === p.lbl);
      const numHit = p.num != null && c.num === p.num;
      const cn = norm(c.name), cw = norm2(c.name);
      let nameSc = 0, exact = 0;
      if (usableName){
        if (cn === nm || cw === nw){ nameSc = 6; exact = 1; }
        else {
          const ct = cw ? cw.split(' ') : [];
          const ntInCt = nt.length > 0 && nt.every(t => ct.includes(t));
          const ctInNt = ct.length > 0 && ct.every(t => nt.includes(t));
          if (ntInCt || ctInNt){
            const extra = (ntInCt ? ct.filter(t => !nt.includes(t)) : nt.filter(t => !ct.includes(t)));
            nameSc = extra.length === 1 && SNAP_BARE_SUFFIX.has(extra[0]) ? 4 : 3;
          } else if (nm.length >= 4 && (cn.includes(nm) || nm.includes(cn)) && (numHit || totHit || lblHit || setSc > 0)){
            nameSc = 1;
          }
        }
        if (!nameSc && !lblHit && !(numHit && (totHit || preHit))) continue;
      } else {
        if (!lblHit && !numHit) continue;
        if (suffixHint && cw.endsWith(' ' + suffixHint)) nameSc = 1;
      }
      let sc = nameSc;
      if (lblHit) sc += 8;
      if (numHit) sc += 5;
      if (preHit) sc += 5; else if (preCodeHit) sc += 4; else if (preMiss) sc -= 4;
      if (totHit) sc += 4; else if (p.tot != null) sc -= 1;
      sc += setSc;
      if (sc > 0) out.push({code, num:c.num, sc, exact, numHit: numHit ? 1 : 0, lblHit: lblHit ? 1 : 0, totHit: totHit ? 1 : 0, codeHit: preHit || preCodeHit || (p.setHint && norm(p.setHint) === norm(code)) ? 1 : 0, price: c.reg || 0});
    }
  }
  return out.sort((a,b) =>
    b.sc - a.sc || b.exact - a.exact || b.numHit - a.numHit
    || snapEraIdx(a.code) - snapEraIdx(b.code) || relRank(b.code) - relRank(a.code)
    || b.price - a.price || a.code.localeCompare(b.code) || a.num - b.num
  ).slice(0, lim);
}
/* v65 Snap picture check. The AI reads names well even through sleeves and blur, but the small collector number is often lost
   (tested 22 Dec 2026 on made-up binder pages: names 54/54, numbers 0/9 on blurry pages). So each card's picture is also compared
   with our own image of every print that has that name: both are shrunk to an 18 x 25 colour grid and compared by correlation.
   The AI's box is only rough (it often just splits the photo into a grid), so the grid is tried at 3 sizes and 49 positions around
   it and the best fit counts. Prints that share the same art (reprints) score alike: then the number or set decides, or the
   person picks. Runs in the browser; costs no AI use. */
const FP_W = 18, FP_H = 25, fpRefs = new Map(), snapSmallOf = new WeakMap();
const SNAP_ART_W = 40;   // one picture point = 1/40 of a correlation; a misread number + total (9 points) loses to a 0.23 better picture
// one summed-area table per picture (a single getImageData), so any window's 18 x 25 grid of colour averages is 1,350 lookups
// (drawing each of ~1,700 windows a card onto a canvas and reading it back took 3-5 s a card)
function fpSat(cv){ return fpSatOf(cv.getContext('2d', {willReadFrequently: true}).getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height); }
// pure, like fpGrid and snapFeat below: tools/build-snapfp.mjs runs this same code to make the picture list
function fpSatOf(d, W, H){
  const row = (W + 1) * 3, S = new Float64Array(row * (H + 1));
  for (let y = 0; y < H; y++){
    let r = 0, g = 0, b = 0;
    for (let x = 0; x < W; x++){
      const p = (y * W + x) * 4, o = (y + 1) * row + (x + 1) * 3, u = o - row;
      r += d[p]; g += d[p + 1]; b += d[p + 2];
      S[o] = S[u] + r; S[o + 1] = S[u + 1] + g; S[o + 2] = S[u + 2] + b;
    }
  }
  return {S, W, H, row};
}
function fpGrid(T, l, t, w, h){
  const {S, W, H, row} = T, v = new Float32Array(FP_W * FP_H * 3);
  let j = 0;
  for (let gy = 0; gy < FP_H; gy++){
    const y0 = Math.min(Math.max(Math.round(t + gy * h / FP_H), 0), H - 1), y1 = Math.min(Math.max(Math.round(t + (gy + 1) * h / FP_H), y0 + 1), H);
    for (let gx = 0; gx < FP_W; gx++){
      const x0 = Math.min(Math.max(Math.round(l + gx * w / FP_W), 0), W - 1), x1 = Math.min(Math.max(Math.round(l + (gx + 1) * w / FP_W), x0 + 1), W);
      const a = (y1 - y0) * (x1 - x0), p11 = y1 * row + x1 * 3, p01 = y0 * row + x1 * 3, p10 = y1 * row + x0 * 3, p00 = y0 * row + x0 * 3;
      for (let c = 0; c < 3; c++){ const val = (S[p11 + c] - S[p01 + c] - S[p10 + c] + S[p00 + c]) / a; v[j++] = val; }
    }
  }
  return v;
}
function fpWin(T, l, t, w, h){
  const v = fpGrid(T, l, t, w, h);
  let m = 0, n = 0;
  for (let i = 0; i < v.length; i++) m += v[i];
  m /= v.length;
  for (let i = 0; i < v.length; i++){ v[i] -= m; n += v[i] * v[i]; }
  n = Math.sqrt(n) || 1;
  for (let i = 0; i < v.length; i++) v[i] /= n;
  return v;
}
function fpRef(code, num){
  const k = code + '|' + num;
  if (!fpRefs.has(k)) fpRefs.set(k, new Promise(res => {
    const u = realArtUrl(code, num, true);
    if (!u) return res(null);
    const img = new Image(), t = setTimeout(() => res(null), 6000);
    img.onload = () => { clearTimeout(t); try { const w = img.naturalWidth, h = img.naturalHeight; if (!w || !h) return res(null); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0); res(fpWin(fpSat(c), w * .05, h * .05, w * .9, h * .9)); } catch { res(null); } };
    img.onerror = () => { clearTimeout(t); res(null); };
    img.src = u;
  }));
  return fpRefs.get(k);
}
/* v75: Name a cut-out loose card from its picture alone, with no AI. public/snapfp.bin (tools/build-snapfp.mjs) holds 128 numbers
   for the picture of every card in the app. A cut-out card is turned into the same 128 numbers at many small shifts and sizes, the
   16 nearest cards are picked, and their small pictures are then compared properly. It can't see which finish a card is, and two prints with the same art
   look alike to it: the AI's reading of the number settles those, or the person does.
   What is compared: the whole card, and its picture area again one colour at a time (the area counts more, because the frame of
   every Fire card looks the same; one colour at a time, because lamp light tints a photo). */
const SNAP_FEAT = 1350 + 528;
function snapFeat(g){
  const o = new Float32Array(SNAP_FEAT), put = (at, idx, wt) => { let m = 0, n = 0; for (const i of idx) m += g[i]; m /= idx.length; for (let q = 0; q < idx.length; q++){ const v = g[idx[q]] - m; o[at + q] = v; n += v * v; } n = wt / (Math.sqrt(n) || 1); for (let q = 0; q < idx.length; q++) o[at + q] *= n; };
  if (!snapFeat.ix){
    snapFeat.ix = [Array.from({length: 1350}, (_, i) => i)];
    for (let c = 0; c < 3; c++){ const a = []; for (let y = 2; y < 13; y++) for (let x = 1; x < 17; x++) a.push((y * 18 + x) * 3 + c); snapFeat.ix.push(a); }
  }
  put(0, snapFeat.ix[0], 0.6);
  for (let c = 0; c < 3; c++) put(1350 + c * 176, snapFeat.ix[c + 1], 0.46);
  return o;
}
let snapFpWait = null;
function snapFpLoad(){
  if (!snapFpWait) snapFpWait = fetch('/snapfp.bin?v=' + DATA_V.snapfp, {credentials: 'same-origin'}).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error('snapfp ' + r.status))).then(snapFpRead).catch(() => { snapFpWait = null; return null; });
  return snapFpWait;
}
// the file: header length, header {d, sets: [[code, [num, ...]], ...]}, the average (float32), a scale per direction (float32), the directions (int8), the cards (int8)
function snapFpRead(buf){
  const hl = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), D = h.d, keys = [];
  for (const [code, nums] of h.sets) for (const n of nums) keys.push([code, n]);
  let at = 4 + hl; at += (4 - at % 4) % 4;
  const mu = new Float32Array(buf, at, SNAP_FEAT); at += SNAP_FEAT * 4;
  const sc = new Float32Array(buf, at, D); at += D * 4;
  const b8 = new Int8Array(buf, at, D * SNAP_FEAT); at += D * SNAP_FEAT;
  const refs = new Int8Array(buf, at, D * keys.length), B = new Float32Array(b8.length);
  for (let k = 0; k < D; k++) for (let i = 0; i < SNAP_FEAT; i++) B[k * SNAP_FEAT + i] = b8[k * SNAP_FEAT + i] * sc[k];
  return {D, keys, mu, B, refs};
}
function snapFpCode(ix, f){
  const {D, mu, B} = ix, q = new Float32Array(D), v = new Float32Array(SNAP_FEAT); let n = 0;
  for (let i = 0; i < SNAP_FEAT; i++) v[i] = f[i] - mu[i];
  for (let k = 0; k < D; k++){ let s = 0; const o = k * SNAP_FEAT; for (let i = 0; i < SNAP_FEAT; i++) s += v[i] * B[o + i]; q[k] = s; n += s * s; }
  n = 1 / (Math.sqrt(n) || 1); for (let k = 0; k < D; k++) q[k] *= n;
  return q;
}
// pure: the nearest cards to a cut-out card (T: its fpSat): {feats: its windows, near: [index into keys, ...]}
function snapFpNear(ix, T, want = 16){
  const {D, keys, refs} = ix, N = keys.length, feats = [], coarse = [], scs = [0.8, 0.88, 0.96, 1.04];
  for (const sy of scs) for (const sx of scs){
    if (Math.abs(sx - sy) > 0.1) continue;   // a cut can be a little too long or too wide
    const ch = T.H * sy * 0.9, cw = T.W * sx * 0.9;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++){
      if (sx === sy && dx % 2 === 0 && dy % 2 === 0) coarse.push(feats.length);
      feats.push(snapFeat(fpGrid(T, (T.W - cw) / 2 + dx * 0.045 * T.W, (T.H - ch) / 2 + dy * 0.045 * T.H, cw, ch)));
    }
  }
  const dot = (q, i) => { let s = 0; for (let k = 0, o = i * D; k < D; k++) s += q[k] * refs[o + k]; return s; };
  // a few windows against every card, then every window against the best 200
  const best = new Float32Array(N).fill(-1e9);
  for (const c of coarse){ const q = snapFpCode(ix, feats[c]); for (let i = 0; i < N; i++){ const s = dot(q, i); if (s > best[i]) best[i] = s; } }
  const top = Array.from(best.keys()).sort((a, b) => best[b] - best[a]).slice(0, 200);
  for (const f of feats){ const q = snapFpCode(ix, f); for (const i of top){ const s = dot(q, i); if (s > best[i]) best[i] = s; } }
  return {feats, near: top.sort((a, b) => best[b] - best[a]).slice(0, want)};
}
const snapFeats = new Map();
function snapFeatRef(code, num){
  const k = code + '|' + num;
  if (!snapFeats.has(k)) snapFeats.set(k, new Promise(res => {
    const u = realArtUrl(code, num, true), img = new Image(), t = setTimeout(() => res(null), 8000);
    if (!u) return res(null);
    img.onload = () => { clearTimeout(t); try { const w = img.naturalWidth, h = img.naturalHeight, c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0); res(snapFeat(fpGrid(fpSat(c), w * .05, h * .05, w * .9, h * .9))); } catch { res(null); } };
    img.onerror = () => { clearTimeout(t); res(null); };
    img.src = u;
  }));
  return snapFeats.get(k);
}
// the best six cards for a cut-out card by picture, best first: [{code, num, art, sc: 0}], or [] when the list or the pictures can't load
async function snapPicMatch(cut){
  const ix = await snapFpLoad(); if (!ix) return [];
  const {feats, near} = snapFpNear(ix, fpSat(cut)), ks = near.map(i => ix.keys[i]).filter(([c, n]) => cardOf(c, n));
  const refs = await Promise.all(ks.map(([c, n]) => snapFeatRef(c, n))), out = [];
  refs.forEach((r, i) => { if (!r) return; let b = -2; for (const f of feats){ let s = 0; for (let q = 0; q < SNAP_FEAT; q++) s += f[q] * r[q]; if (s > b) b = s; } out.push({code: ks[i][0], num: ks[i][1], sc: 0, price: 0, art: Math.round(b * 1000) / 1000}); });
  return out.sort((a, b) => b.art - a.art).slice(0, 6);
}
/* pure: put a card's picture matches together with what the AI read (it.cands, best first). Returns true: surely this print, false: a
   guess the person should check, null: the pictures can't say, so the text rules decide.
   Clear picture: at least 0.58, and 0.08 better than any card with other art (bed photo: the 22 clear right names scored 0.60 to 0.94
   and led by 0.06 to 0.32; the best WRONG card was never more than 0.05 ahead of the next). */
function snapPicMerge(it, pics){
  if (!pics.length) return null;
  const key = c => c.code + '|' + c.num, had = new Set(it.cands.map(key)), nameOf = c => (cardOf(c.code, c.num) || {}).name;
  const jp = c => /^Japanese /.test((SETS[c.code] || {}).name || '') ? 1 : 0;
  // A Japanese print first, and its English twin just behind it: the English one first
  if (jp(pics[0])){ const en = pics.find(p => !jp(p) && p.art >= pics[0].art - 0.03 && nameOf(p) === nameOf(pics[0])); if (en) pics = [en, ...pics.filter(p => p !== en)]; }
  const best = {...pics[0], art: Math.max(...pics.map(p => p.art))};
  const twins = pics.filter(p => p.art >= best.art - 0.03), rival = Math.max(-1, ...pics.filter(p => p.art < best.art - 0.03).map(p => p.art));
  if (!(best.art >= 0.58 && best.art - rival >= 0.08)){
    const none = !it.cands.length, top = it.cands[0], rn = String((it.read && it.read.name) || '').trim().toLowerCase(), pn = String(nameOf(pics[0]) || '').toLowerCase();
    // v77.1: no number was read, but the nearest picture carries the name the AI read: that print first (still a guess)
    const lead = !none && rn && !(top.numHit || top.lblHit || top.totHit) && (pn === rn || pn.endsWith(' ' + rn)) ? [it.cands.find(c => key(c) === key(pics[0])) || pics[0]] : [];
    if (lead.length) { it.cands = [...lead, ...it.cands.filter(c => key(c) !== key(lead[0]))]; had.add(key(lead[0])); }
    it.cands = [...it.cands, ...pics.filter(p => !had.has(key(p)))].slice(0, 8);
    return none ? false : null;
  }
  const tk = new Set(twins.map(key)), read = it.cands.filter(c => tk.has(key(c))), byNum = read.filter(c => c.numHit || c.lblHit || c.totHit);
  // same art in several sets: the one whose number was read, then the ones the AI's text fits, then English before Japanese
  const rest = twins.filter(p => !read.some(c => key(c) === key(p))).sort((a, b) => jp(a) - jp(b) || b.art - a.art);
  // v77.1: also when the AI read only the name (bed photo, real AI: five Japanese prints came first before this)
  const first = [...byNum, ...read.filter(c => !byNum.includes(c)).sort((a, b) => jp(a) - jp(b)), ...rest];
  it.cands = [...first, ...it.cands.filter(c => !tk.has(key(c))), ...pics.filter(p => !tk.has(key(p)) && !had.has(key(p)))].slice(0, 8);
  return twins.length === 1 || byNum.length === 1;
}
function snapBox(b, W, H){
  let [x, y, w, h] = (Array.isArray(b) && b.length === 4) ? b.map(Number) : [0, 0, 1, 1];
  if (![x, y, w, h].every(isFinite)) [x, y, w, h] = [0, 0, 1, 1];
  if (Math.max(x, y, w, h) > 1.5){ x /= W; y /= H; w /= W; h /= H; }    // pixel boxes
  if (x + w > 1.02 || y + h > 1.02){ w -= x; h -= y; }                     // [x1, y1, x2, y2] boxes
  if (!(w > 0 && h > 0)) [x, y, w, h] = [0, 0, 1, 1];
  return [x, y, w, h];
}
// every print with the name the AI read, plus the best text matches (a misread number can point at a wrong card)
function snapArtCands(r){
  const seen = new Set(), cands = [];
  for (const c of [...matchCard(r, 12), ...matchCard({...r, number: ''}, 24)]){ const k = c.code + '|' + c.num; if (!seen.has(k)){ seen.add(k); cands.push({...c}); } }
  return cands;
}
/* v66 Loose cards.
   The AI's boxes are rough, and a loose card lies at any angle, while the picture check only tried the card upright (or tilted
   up to 6 degrees). Every edge on a card (its border, the art box, the text lines) runs along the card or across it, so the
   strongest edge direction near the box gives the card's tilt to within a few degrees (made-up bed photos: 91 of 108 within 2
   degrees, the rest within 5). The picture check then tries the card at that tilt and its three quarter-turns, and the window
   that matches best is the card: its place, size and turn give a tight, upright crop. Runs in the browser; costs no AI use. */
function snapGray(cv){
  const d = cv.getContext('2d', {willReadFrequently: true}).getImageData(0, 0, cv.width, cv.height).data, G = new Float32Array(cv.width * cv.height);
  for (let i = 0, j = 0; i < G.length; i++, j += 4) G[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
  return G;
}
// gradients (Sobel), then their squares averaged over a radius r ("structure tensor"): a long straight edge stays strong, a busy pattern's edges point every way
function snapEdges(G, W, H, r){
  const gx = new Float32Array(W * H), gy = new Float32Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++){
    const i = y * W + x;
    gx[i] = (G[i - W + 1] + 2 * G[i + 1] + G[i + W + 1]) - (G[i - W - 1] + 2 * G[i - 1] + G[i + W - 1]);
    gy[i] = (G[i + W - 1] + 2 * G[i + W] + G[i + W + 1]) - (G[i - W - 1] + 2 * G[i - W] + G[i - W + 1]);
  }
  const blur = a => {
    const S = new Float64Array((W + 1) * (H + 1)), o = new Float32Array(W * H);
    for (let y = 0; y < H; y++){ let t = 0; for (let x = 0; x < W; x++){ t += a[y * W + x]; S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + t; } }
    for (let y = 0; y < H; y++){
      const y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
      for (let x = 0; x < W; x++){
        const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1);
        o[y * W + x] = (S[y1 * (W + 1) + x1] - S[y0 * (W + 1) + x1] - S[y1 * (W + 1) + x0] + S[y0 * (W + 1) + x0]) / ((y1 - y0) * (x1 - x0));
      }
    }
    return o;
  };
  const xx = new Float32Array(W * H), xy = new Float32Array(W * H), yy = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++){ xx[i] = gx[i] * gx[i]; xy[i] = gx[i] * gy[i]; yy[i] = gy[i] * gy[i]; }
  return {W, H, xx: blur(xx), xy: blur(xy), yy: blur(yy)};
}
// the card's tilt in degrees, 0 to 90 (a quarter-turn looks the same here): the peak of a histogram of edge directions near (cx, cy)
function snapCardAngle(E, cx, cy, rad){
  const {W, H, xx, xy, yy} = E, hist = new Float64Array(90);
  for (let y = Math.max(1, Math.round(cy - rad)); y < Math.min(H - 1, cy + rad); y++) for (let x = Math.max(1, Math.round(cx - rad)); x < Math.min(W - 1, cx + rad); x++){
    if ((x - cx) ** 2 + (y - cy) ** 2 > rad * rad) continue;
    const i = y * W + x, a = xx[i], b = xy[i], d = yy[i], coh = Math.sqrt((a - d) ** 2 + 4 * b * b);   // strength of one clear direction
    if (!(coh > 0)) continue;
    const phi = ((0.5 * Math.atan2(2 * b, a - d) * 180 / Math.PI) % 90 + 90) % 90, fl = Math.floor(phi), t = phi - fl, w = Math.sqrt(coh);
    hist[fl % 90] += w * (1 - t); hist[(fl + 1) % 90] += w * t;
  }
  const sm = i => { let v = 0; for (let j = -2; j <= 2; j++) v += hist[((i + j) % 90 + 90) % 90] * (3 - Math.abs(j)); return v; };
  let best = 0, bv = -1;
  for (let i = 0; i < 90; i++){ const v = sm(i); if (v > bv){ bv = v; best = i; } }
  const a0 = sm(best - 1), a1 = sm(best), a2 = sm(best + 1), den = a0 - 2 * a1 + a2;
  return best + (den ? Math.max(-0.5, Math.min(0.5, (a0 - a2) / (2 * den))) : 0);
}
// the small copy turned by deg around (sx, sy), on a square canvas of side S centred there: a card turned deg clockwise comes out upright
function snapLocal(src, sx, sy, deg, S){
  S = Math.max(8, Math.ceil(S));
  const c = document.createElement('canvas'); c.width = S; c.height = S;
  const g = c.getContext('2d', {willReadFrequently: true});
  g.translate(S / 2, S / 2); g.rotate(-deg * Math.PI / 180); g.translate(-sx, -sy); g.drawImage(src, 0, 0);
  return {T: fpSat(c), S, sx, sy, deg};
}
function snapLocalToPhoto(Lc, qx, qy){
  const a = Lc.deg * Math.PI / 180, dx = qx - Lc.S / 2, dy = qy - Lc.S / 2;
  return [Lc.sx + Math.cos(a) * dx - Math.sin(a) * dy, Lc.sy + Math.sin(a) * dx + Math.cos(a) * dy];
}
async function snapArtRank(rotCv, it, idx = 0, n = 1, opt = {}){
  const r = it.read, cands = opt.cands || snapArtCands(r);
  if (!cands.length) return;
  const refs = await Promise.all(cands.map(c => fpRef(c.code, c.num)));
  if (!refs.some(Boolean)) return;
  // work on a small copy of the photo (a card about 200 px tall): shrinking a 3000 px photo for each of ~300 tries took 3-5 s a card
  const cols0 = n <= 1 ? 1 : n <= 4 ? Math.ceil(Math.sqrt(n)) : 3, k = Math.min(1, 200 / (rotCv.height / Math.ceil(n / cols0)));
  let small = snapSmallOf.get(rotCv);
  if (!small || small.k !== k){
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(rotCv.width * k)); c.height = Math.max(1, Math.round(rotCv.height * k));
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(rotCv, 0, 0, c.width, c.height);
    small = {cv: c, k, T: fpSat(c)}; snapSmallOf.set(rotCv, small);
  }
  const src = small.cv, W = src.width, H = src.height, [x, y, w, h] = snapBox(r.box, rotCv.width, rotCv.height), best = cands.map(() => -2);
  // where to look: the AI's box, and the cell this card would have if the cards sit in a grid in reading order
  // (the AI's boxes are often a made-up grid: on a 3 x 3 test page it gave four columns)
  const cols = n <= 1 ? 1 : n <= 4 ? Math.ceil(Math.sqrt(n)) : 3, rows = Math.ceil(n / cols);
  const gh = Math.min(H / rows, W / cols * 88 / 63) * 0.95;
  // the box's height and its width can disagree (one test box was 1.5 times too tall), so a card size is taken from each
  const bx = (x + w / 2) * W, by = (y + h / 2) * H;
  const spots = [[bx, by, h * H], [bx, by, w * W * 88 / 63], [((idx % cols) + 0.5) * W / cols, (Math.floor(idx / cols) + 0.5) * H / rows, gh]];
  // v66: a card on its side has its long side across the box, so the box's width can be its height
  if (!opt.upright) spots.push([bx, by, w * W]);
  // v66: which way the card lies. Its tilt (to a quarter-turn) from the edges near the box, then all four quarter-turns of it.
  let turns = [0];
  if (!opt.upright){
    if (!small.E) small.E = snapEdges(snapGray(src), W, H, 2);
    let th = snapCardAngle(small.E, bx, by, Math.max(8, Math.min(w * W, h * H) * 0.3));
    if (th > 45) th -= 90;
    if (Math.abs(th) < 1) th = 0;
    turns = [th, th + 90, th + 180, th + 270];
  }
  let top = null;
  const tryWin = (Lc, l, t, cw, ch) => {
    if (l < -cw * .2 || t < -ch * .2 || l + cw > Lc.S + cw * .2 || t + ch > Lc.S + ch * .2) return;
    const v = fpWin(Lc.T, l + cw * .05, t + ch * .05, cw * .9, ch * .9);
    let winBest = -2;
    refs.forEach((rv, i) => { if (!rv) return; let s = 0; for (let q = 0; q < v.length; q++) s += v[q] * rv[q]; if (s > best[i]) best[i] = s; if (s > winBest) winBest = s; });
    if (!top || winBest > top.s) top = {s: winBest, Lc, l, t, cw, ch};
  };
  // 1) coarse: each spot, each turn, 3 sizes x 9 x 9 positions; 2) fine: around the best window, steps of 1/32 card and
  //    sizes within 6 percent (a 7 percent misplacement dropped the right print from 0.60 to 0.35)
  for (const [cx, cy, size] of spots) for (const deg of turns){
    const Lc = snapLocal(src, cx, cy, deg, size * 2.3), c0 = Lc.S / 2;
    for (const sc of [0.8, 1, 1.25]){
      const ch = size * sc, cw = ch * 63 / 88, step = cw / 8;
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) tryWin(Lc, c0 - cw / 2 + dx * step, c0 - ch / 2 + dy * step, cw, ch);
    }
  }
  if (top){
    let {Lc, l, t, cw, ch} = top;
    for (const sc of [0.94, 0.97, 1, 1.03, 1.06]){
      const ch2 = ch * sc, cw2 = cw * sc, step = cw / 32, mx = l + cw / 2, my = t + ch / 2;
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) tryWin(Lc, mx - cw2 / 2 + dx * step, my - ch2 / 2 + dy * step, cw2, ch2);
    }
    // 3) settle the tilt: turn a little more each way around the best window
    // (the edge tilt is right to within 5 degrees; on a test photo a 7 degree tilt put the right print second)
    ({Lc, l, t, cw, ch} = top);
    const q = snapLocalToPhoto(Lc, l + cw / 2, t + ch / 2);
    for (const dd of (opt.upright ? [-6, -3, 3, 6] : [-4, -2, 2, 4])){
      const L2 = snapLocal(src, q[0], q[1], Lc.deg + dd, ch * 1.6), c0 = L2.S / 2;
      for (const sc of [0.97, 1, 1.03]){
        const ch2 = ch * sc, cw2 = cw * sc, step = cw / 24;
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) tryWin(L2, c0 - cw2 / 2 + dx * step, c0 - ch2 / 2 + dy * step, cw2, ch2);
      }
    }
    // where the card is, in the full photo: centre, height and turn (clockwise degrees)
    ({Lc, l, t, cw, ch} = top);
    const p = snapLocalToPhoto(Lc, l + cw / 2, t + ch / 2);
    it.rect = {cx: p[0] / small.k, cy: p[1] / small.k, L: ch / small.k, deg: ((Lc.deg % 360) + 360) % 360, s: top.s};
  }
  cands.forEach((c, i) => { c.art = refs[i] ? Math.round(best[i] * 1000) / 1000 : null; });
  // a clear picture match outweighs a name or set hint, but reprints with the same art stay ordered by the text
  it.cands = cands.sort((a, b) => (b.sc + SNAP_ART_W * (b.art ?? 0)) - (a.sc + SNAP_ART_W * (a.art ?? 0))).slice(0, 6);
  it.pick = 0;
}
function snapArtSure(it){
  const best = it.cands && it.cands[0];
  if (!best || best.art == null) return null;
  // v65.1: A print whose set has another card count than the one printed on the card ("/084") is out
  const others = it.cands.slice(1).filter(c => c.art != null && !(best.totHit && !c.totHit && c.art < best.art + 0.1));
  const twin = others.some(c => c.art >= best.art - 0.03);                  // same art: a reprint
  const rival = Math.max(-1, ...others.filter(c => c.art < best.art - 0.03).map(c => c.art));
  // v156: The name, the number and the set's own letters were all read ("Mew", "MEP EN 105"), and only this card has the three.
  if (best.exact && best.numHit && best.codeHit && it.read && it.read.sure && best.art >= 0.45) return true;
  if (others.some(c => c.art >= best.art + 0.1)) return false;                 // another print looks clearly more like it
  // Number and picture agree. v65.1: and so does the name, unless the picture is strong
  if (best.numHit && (best.exact ? best.art >= 0.45 : best.art >= 0.65) && !others.some(c => c.art > best.art + 0.02)) return true;
  if (twin) return null;                                                       // leave it to the number, or the person
  // Picture clearly says this print. v65.1: 0.75, not 0.65
  if (best.art >= 0.75 && best.art - rival >= 0.12) return true;
  if (!others.length && best.exact && best.art >= 0.35) return true;           // the only print with this name, and it fits
  return null;
}
function snapIsGuess(r, best){
  if (!best) return true;
  if (!best.numHit && !best.lblHit) return true;
  if (best.sc < 10) return true;
  if (!r.sure && best.sc < 13) return true;
  return false;
}
function snapPickFinish(c, code, readFinish, finishSure){
  const avail = finsOf(c, code);
  if (avail.length === 1) return avail[0];
  const def = defaultFinishOf(c, code);
  const rf = norm(readFinish);
  if (!rf || rf === 'unknown' || rf === 'unsure' || finishSure === false) return def;
  const f0 = FIN_FROM_READ[rf] || '';
  return f0 && avail.includes(f0) ? f0 : def;
}
// Is this card's finish known? Yes when only one exists, when the AI clearly saw it, or when the person already picked it for this very card.
function snapFinKnown(it, c, code){
  const avail = finsOf(c, code);
  if (avail.length === 1 || it.finOk === code + '|' + c.num) return true;
  const r = it.read || {};
  return r.finishSure === true && avail.includes(FIN_FROM_READ[norm(r.finish)] || '');
}
function snapItemScore(it){
  const best = it.cands && it.cands[0];
  if (!best) return 0;
  const p = snapParseNum(it.read && it.read.number);
  return best.sc + (it.guess ? 0 : 6) + (p.num != null || p.lbl ? 2 : 0);
}
function snapPassScore(items){
  return items.reduce((s, it) => s + snapItemScore(it), 0);
}
function snapPickBestPass(passes){
  return passes.slice().sort((a, b) => {
    const sa = snapPassScore(a.items), sb = snapPassScore(b.items);
    if (sb !== sa) return sb - sa;
    const ca = a.items.filter(it => !it.guess).length, cb = b.items.filter(it => !it.guess).length;
    return cb - ca || b.items.length - a.items.length;
  })[0] || null;
}
function snapSearchCatalog(q){
  const s = String(q || '').trim();
  const n = norm(s), w = norm2(s);
  if (!n) return [];
  const p = snapParseNum(s);
  const isNumOnly = /^\s*#?(?:[A-Za-z]{1,5}\s*-?\s*)?\d+(?:\s*\/\s*(?:[A-Za-z]{1,5}\s*-?\s*)?\d+)?\s*$/.test(s) || /^[A-Za-z]+\/[A-Za-z]+$/.test(s);
  const out = [];
  for (const code of ORDER){
    const set = SETS[code], sPre = set.pre ? set.pre.toUpperCase() : '';
    for (const c of set.cards){
      let r = -1;
      if (p.lbl && c.lbl && c.lbl.toUpperCase() === p.lbl) r = 0;
      else if (isNumOnly && p.num != null){
        if (c.num !== p.num) continue;
        if (p.pre && sPre !== p.pre && code.toUpperCase() !== p.pre) continue;
        if (p.tot != null && set.printed !== p.tot) continue;
        r = (p.pre && sPre === p.pre) || (p.tot != null && set.printed === p.tot) ? 0 : 1;
      } else {
        const cn = norm(c.name), cw = norm2(c.name);
        if (cn === n) r = 0;
        else if (cn.startsWith(n)) r = 1;
        else if (w && (' ' + cw).includes(' ' + w)) r = 2;
        else if (cn.includes(n)) r = 3;
      }
      if (r >= 0) out.push({code, num:c.num, r, price: c.reg || 0});
    }
  }
  return out.sort((a,b) => a.r - b.r || snapEraIdx(a.code) - snapEraIdx(b.code) || relRank(b.code) - relRank(a.code) || b.price - a.price).slice(0, 10);
}
function itemPrice(it){ if (it.pick < 0) return null; const p = it.cands[it.pick]; const c = cardOf(p.code,p.num); return c ? priceOf(c, it.finish) ?? c.reg : null; }

function snapRotateCanvas(src, deg){
  const d = ((deg % 360) + 360) % 360;
  if (!d) return src;
  const swap = d === 90 || d === 270;
  const cv = document.createElement('canvas');
  cv.width = swap ? src.height : src.width;
  cv.height = swap ? src.width : src.height;
  const ctx = cv.getContext('2d');
  ctx.translate(cv.width / 2, cv.height / 2);
  ctx.rotate(d * Math.PI / 180);
  ctx.drawImage(src, -src.width / 2, -src.height / 2);
  return cv;
}
async function snapEncode(cv, maxSide, quality){
  const k = Math.min(1, maxSide / Math.max(cv.width, cv.height));
  let out = cv;
  if (k < 1){
    out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(cv.width * k));
    out.height = Math.max(1, Math.round(cv.height * k));
    out.getContext('2d').drawImage(cv, 0, 0, out.width, out.height);
  }
  let blob = await new Promise(r => out.toBlob(r, 'image/jpeg', quality));
  if (blob && blob.size > 1_650_000) blob = await new Promise(r => out.toBlob(r, 'image/jpeg', 0.76));
  return {cv: out, blob};
}
async function prepImage(file){
  // Redraw the photo on a canvas: this drops all photo metadata (GPS location, camera, time).
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 3200 / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(bmp.width * k)); cv.height = Math.max(1, Math.round(bmp.height * k));
  cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
  if (bmp.close) bmp.close();
  const prev = await snapEncode(cv, 600, 0.82);
  return {cv, previewUrl: URL.createObjectURL(prev.blob)};
}
async function cropOf(cv, box, pad = 0.015, maxSide = 900){
  let [x,y,w,h] = (Array.isArray(box) && box.length === 4) ? box.map(Number) : [0,0,1,1];
  if (![x,y,w,h].every(isFinite) || w <= 0 || h <= 0){ x=0; y=0; w=1; h=1; }
  x = Math.max(0, x - pad); y = Math.max(0, y - pad); w = Math.min(1 - x, w + pad*2); h = Math.min(1 - y, h + pad*2);
  const sw = Math.max(1, Math.round(w * cv.width)), sh = Math.max(1, Math.round(h * cv.height));
  const k = Math.min(1, maxSide / Math.max(sw, sh));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k));
  c.getContext('2d').drawImage(cv, x*cv.width, y*cv.height, sw, sh, 0, 0, c.width, c.height);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.90));
  return {blob, url: URL.createObjectURL(blob)};
}
// v66: the card the picture check found, cut out straight and upright, with a little room round it
async function cropRect(cv, rc, pad = 0.03, maxSide = 900){
  const L = rc.L * (1 + pad * 2), Wd = L * 63 / 88, k = Math.min(1, maxSide / L);
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(Wd * k)); c.height = Math.max(1, Math.round(L * k));
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.translate(c.width / 2, c.height / 2); g.scale(k, k); g.rotate(-rc.deg * Math.PI / 180); g.translate(-rc.cx, -rc.cy); g.drawImage(cv, 0, 0);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.90));
  return {blob, url: URL.createObjectURL(blob)};
}
// v66: a tight crop only when the picture check is fairly sure it found the card; otherwise the AI's box as before
const SNAP_RECT_MIN = 0.45;
function snapCropFor(cv, it, pad, maxSide){
  return it.rect && it.rect.s >= SNAP_RECT_MIN ? cropRect(cv, it.rect, pad, maxSide) : cropOf(cv, it.read.box, pad, maxSide);
}
/* v82. The photo that gets saved (24 Dec 2026: 3 cards had the whole page saved as their photo, others a neighbour or an upside-down cut).
   The cut-out used to follow the first guess at the card. Now, once the card is chosen, every outline in the photo is held against
   that card's own picture, both ways up; the best one is cut out, and only a clear match is saved.
   v86: only for cards whose Save photo is ticked (it.spWant); no photo work otherwise. */
const SNAP_PH_MIN = 0.65;   // Every bad one scored 0.64 or less, nearly all good ones 0.79 to 0.95
// pure: a cut-out (T: its fpSat) as seen through a few windows, and how well those show a card (ref: its snapFeat). As framed: only small shifts are forgiven
function snapShotFeats(T){
  const out = [];
  for (const sc of [0.9, 0.96, 1.02]) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++){
    const w = T.W * sc * 0.9, h = T.H * sc * 0.9;
    out.push(snapFeat(fpGrid(T, (T.W - w) / 2 + dx * 0.03 * T.W, (T.H - h) / 2 + dy * 0.03 * T.H, w, h)));
  }
  return out;
}
function snapShotScore(F, ref){
  let best = -1;
  for (const v of F){ let s = 0; for (let i = 0; i < SNAP_FEAT; i++) s += v[i] * ref[i]; if (s > best) best = s; }
  return best;
}
const snapShots = new WeakMap();   // photo -> its outlines, each cut out small both ways up
function snapShotsOf(cv){
  if (!snapShots.has(cv)){
    const found = [1, 0.7].flatMap(tk => snapFindCards(cv, tk)), grid = snapGrid(found, cv.width, cv.height).filter(r => !r.found), out = [];
    for (const rc of [...found, ...grid]){
      if (out.some(o => Math.hypot(o.rc.cx - rc.cx, o.rc.cy - rc.cy) < rc.L * 0.03 && Math.abs(o.rc.L / rc.L - 1) < 0.03)) continue;
      out.push({rc, F: [false, true].map(flip => snapShotFeats(fpSat(snapCutCard(cv, rc, flip, 220))))});
    }
    snapShots.set(cv, out);
  }
  return snapShots.get(cv);
}
// find the picked card in the photo and make its photo. it.shot: {key, ok (true: shows the card, false: does not, null: can't tell), s}
async function snapShoot(it, cv, idx = 0, n = 1, until = performance.now() + 3000){
  const p = it.cands[it.pick], key = p ? p.code + '|' + p.num : ''; if (!p || !cv || it.shot && it.shot.key === key) return;
  const ref = await snapFeatRef(p.code, p.num), box = it.read && it.read.box, all = !it.own && !(it.rect && it.rect.s >= SNAP_RECT_MIN) && (!Array.isArray(box) || box[2] >= 0.85 && box[3] >= 0.85);
  let top = null, h = 0;
  if (ref){
    const look = (rc, flip, F, cut) => { const s = snapShotScore(F, ref); if (!top || s > top.s) top = {s, rc, flip, cut}; };
    if (it.own) for (const flip of [false, true]){ const c = flip ? snapRotateCanvas(it.own, 180) : it.own; look(null, flip, snapShotFeats(fpSat(c)), c); }
    for (const o of snapShotsOf(cv)) o.F.forEach((F, i) => look(o.rc, !!i, F));
    if (!(top && top.s >= 0.8)){   // no outline shows it well: search round where the AI said it is
      const near = async (box, i) => { const t = {read: {...it.read, box}}; try { await snapArtRank(cv, t, i, n, {cands: [{...p}]}); } catch {}
        if (t.rect) look(t.rect, false, snapShotFeats(fpSat(snapCutCard(cv, t.rect, false, 220)))); };
      await near(box, idx);
      // not there: the reader can point at the wrong card, so look where it saw the others, for as long as there is time (a phone is slow)
      for (let d = 1; d < n && top.s < SNAP_PH_MIN && performance.now() < until; d++){ const i = (idx + d) % n, o = snap.items[i]; await near(o && o.read ? o.read.box : box, i); await new Promise(r => setTimeout(r)); }
    }
  }
  if ((it.cands[it.pick] || {}).num !== p.num || it.cands[it.pick].code !== p.code) return;   // another card was picked meanwhile
  const ok = ref ? !!top && top.s >= SNAP_PH_MIN : all && n > 1 ? false : null;
  if (ref && ok){
    const c = top.cut || snapCutCard(cv, top.rc, top.flip, Math.max(220, Math.min(900, Math.round(top.rc.L * 1.04)))), crop = await cropOf(c, [0, 0, 1, 1], 0, 900); h = Math.min(900, c.height);
    if (it.url) URL.revokeObjectURL(it.url); it.blob = crop.blob; it.url = crop.url;
  }
  it.shot = {key, ok, s: top ? top.s : 0, h};
  it.savePhoto = !!it.spWant && ok !== false;   // ticked again after a no: same key, so this isn't reached and the tick stands
}
const SNAP_NOPH = 'This photo doesn’t show the card clearly, so it won’t be saved. Tick “Save photo” again to save it anyway.';
const snapNoPh = it => !!it.spWant && !it.savePhoto && !!it.shot && it.shot.ok === false;
// Save photo was ticked, or another card was picked while it was: cut the photo out, without redrawing the page they are using
async function snapReshoot(i){
  const its = snap.items, it = its[i]; if (!it || !it.spWant || it.pick < 0) return;
  const find = sel => { const row = document.querySelector(`[data-snaprow="${i}"]`); return row && row.querySelector(sel); };
  const no = find('.snapnoph'); if (no){ no.textContent = 'Cutting out the photo…'; no.hidden = false; }
  await new Promise(r => setTimeout(r, 30));   // let the words show before the work starts
  try { await snapShoot(it, snap.cv, i, its.length); } catch {}
  if (snap.items !== its) return;
  const im = find('img'), sp = find('[data-sp]'), n2 = find('.snapnoph');
  if (im) im.src = it.url; if (sp) sp.checked = it.savePhoto; if (n2){ n2.textContent = SNAP_NOPH; n2.hidden = !snapNoPh(it); }
}
async function snapSelectFile(file){
  for (const it of snap.items) if (it.url) URL.revokeObjectURL(it.url);
  if (snap.previewUrl) URL.revokeObjectURL(snap.previewUrl);
  const run = ++snapRun;
  snap = {...snap, status:'ready', items:[], msg:'', src:null, rot:0, previewUrl:''}; renderSnap();
  try {
    const {cv, previewUrl} = await prepImage(file); if (run !== snapRun){ URL.revokeObjectURL(previewUrl); return; }
    snap = {...snap, status:'ready', src: cv, rot:0, previewUrl, msg:'Rotate if needed, then tap Read cards.'};
  } catch {
    if (run !== snapRun) return;
    snap = {...snap, status:'error', msg:'Couldn’t open that photo. Try another image.'};
  }
  renderSnap();
}
async function snapRotate(delta){
  if (!snap.src || snap.status === 'reading') return;
  snap.rot = (snap.rot + delta + 360) % 360;
  const src = snap.src, rcv = snapRotateCanvas(src, snap.rot);
  const prev = await snapEncode(rcv, 600, 0.82); if (snap.src !== src) return;
  if (snap.previewUrl) URL.revokeObjectURL(snap.previewUrl);
  snap.previewUrl = URL.createObjectURL(prev.blob);
  renderSnap();
}
// v65.1: a card box or a reading-order cell, as it lands after snapRotateCanvas turns the photo by off degrees
function snapTurnBox(b, off){
  const [x, y, w, h] = b;
  return off === 90 ? [1 - (y + h), x, h, w] : off === 270 ? [y, 1 - (x + w), h, w] : off === 180 ? [1 - (x + w), 1 - (y + h), w, h] : [x, y, w, h];
}
function snapTurnIdx(idx, n, off){
  const pc = n <= 1 ? 1 : n <= 4 ? Math.ceil(Math.sqrt(n)) : 3, pr = Math.ceil(n / pc), r = Math.floor(idx / pc), c = idx % pc;
  if (off === 90) return c * pr + (pr - 1 - r);
  if (off === 270) return (pc - 1 - c) * pr + r;
  if (off === 180) return (pr - 1 - r) * pc + (pc - 1 - c);
  return idx;
}
// v65.1: Cards lying on their side in a binder photo. The AI still reads most names, but our
// card pictures are upright, so the picture check fails. Try the first cards turned each way: if they match clearly better, say how far to turn.
async function snapCardTurn(fullCv, pass){
  const n = pass.items.length, its = pass.items.filter(it => it.cands.length && it.cands[0].art != null).slice(0, 4);
  if (!its.length) return 0;
  let base = 0;
  for (const it of its){ const t = {read: it.read, cands: []}; try { await snapArtRank(pass.rotCv, t, pass.items.indexOf(it), n, {upright: true}); } catch {} base += t.cands[0] && t.cands[0].art != null ? t.cands[0].art : 0; }
  base /= its.length;
  // No cut-off on base
  let bestOff = 0, bestScore = base;
  for (const off of [90, 270, 180]){
    const cv = snapRotateCanvas(fullCv, (pass.rot + off) % 360);
    let sum = 0;
    for (const it of its){
      const t = {read: {...it.read, box: snapTurnBox(it.read.box, off)}, cands: []};
      try { await snapArtRank(cv, t, snapTurnIdx(pass.items.indexOf(it), n, off), n, {upright: true}); } catch {}
      sum += t.cands[0] && t.cands[0].art != null ? t.cands[0].art : 0;
    }
    const sc = sum / its.length;
    if (sc > bestScore + 0.1){ bestScore = sc; bestOff = off; }
  }
  return bestOff;
}
// v65.1: Do the card boxes look like cards lying on their side? A card is 63 x 88; the found cards' own turns vote. A card turned 90 degrees clockwise needs the photo turned 270 to read upright.
// null when too few cards were found to say.
function snapPhotoTurn(pass){
  const votes = [0, 0, 0, 0], its = pass.items.filter(it => it.rect && it.rect.s >= 0.5);
  if (its.length < 2) return null;
  for (const it of its) votes[Math.round(it.rect.deg / 90) % 4]++;
  const q = votes.indexOf(Math.max(...votes));
  return votes[q] * 2 > its.length ? (360 - q * 90) % 360 : null;
}
function snapLooksSideways(pass){
  const W = pass.rotCv.width, H = pass.rotCv.height;
  const bs = pass.items.map(it => it.read && it.read.box).filter(b => Array.isArray(b) && b[2] > 0 && b[3] > 0 && !(b[2] >= 0.85 && b[3] >= 0.85));
  if (!bs.length) return false;
  return bs.reduce((s, b) => s + (b[2] * W) / (b[3] * H), 0) / bs.length > 1.05;
}
async function snapReadOrientation(fullCv, rot){
  const rotCv = snapRotateCanvas(fullCv, rot);
  const {blob} = await snapEncode(rotCv, 2048, 0.88);
  const res = await sampler.json('', {images:[blob]});
  const cards = (res && Array.isArray(res.cards)) ? res.cards.slice(0, 12) : [];
  const items = [];
  // start loading every candidate picture at once (one card after another took 39 s for 132 pictures on a local test)
  for (const r of cards) for (const c of snapArtCands(r)) fpRef(c.code, c.num);
  for (const r of cards){
    r.box = snapBox(r.box, rotCv.width, rotCv.height);
    const it = {read:r, cands: matchCard(r), pick: -1, savePhoto: false, q:''};
    try { await snapArtRank(rotCv, it, items.length, cards.length); } catch {}
    const crop = await snapCropFor(rotCv, it, 0.015, 900); it.blob = crop.blob; it.url = crop.url;
    const best = it.cands[0], c = best && cardOf(best.code, best.num);
    it.pick = it.cands.length ? 0 : -1;
    const artSure = snapArtSure(it);   // true: sure, false: surely a guess, null: the text rules decide
    it.guess = artSure === null ? snapIsGuess(r, best) : !artSure;
    it.finish = snapPickFinish(c, best && best.code, r.finish, r.finishSure);
    it.include = !!best && !it.guess;
    items.push(it);
  }
  return {rot, rotCv, items};
}
/* The AI reads at most 12 cards a photo
   and its boxes for small loose cards are rough, so the crops were loose. Cards on a bed stand out from it: find each card's
   outline here, cut every card out straight and upright, lay them on a plain sheet in a grid, and send the sheet to be read.
   The AI then sees tidy upright cards in known places, up to 12 a sheet. Binder pages (cards touching in sleeves) find no
   separate outlines, so they are read as before. */
const SNAP_SHEET_N = 12, SNAP_LOOSE_MAX = 24;
const SNAP_PIC_FIRST = 9;   // v80: from this many loose cards on, the pictures go first and the AI only sees the unclear ones
function snapFindCards(cv, tk = 1){
  // a small copy, long side 900
  const k = Math.min(1, 900 / Math.max(cv.width, cv.height)), W = Math.max(1, Math.round(cv.width * k)), H = Math.max(1, Math.round(cv.height * k));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(cv, 0, 0, W, H);
  return snapFindCardsIn(g.getImageData(0, 0, W, H).data, W, H, tk).map(r => ({cx: r.cx / k, cy: r.cy / k, L: r.L / k, Wd: r.Wd / k, deg: r.deg}));
}
// pure (tested in snap-check): RGBA pixels -> card rectangles {cx, cy, L (long side), Wd, deg (clockwise turn of an upright card, 0-180)}
function snapFindCardsIn(d, W, H, tk = 1){
  const N = W * H;
  // the background is the most common colour (16 levels a channel); a pixel's distance from it, split by Otsu's threshold
  const hist = new Uint32Array(4096);
  for (let i = 0; i < N; i++) hist[((d[i * 4] >> 4) << 8) | ((d[i * 4 + 1] >> 4) << 4) | (d[i * 4 + 2] >> 4)]++;
  let mb = 0; for (let i = 1; i < 4096; i++) if (hist[i] > hist[mb]) mb = i;
  let br = 0, bg = 0, bb = 0, bn = 0;
  for (let i = 0; i < N; i++){ const j = i * 4; if ((((d[j] >> 4) << 8) | ((d[j + 1] >> 4) << 4) | (d[j + 2] >> 4)) === mb){ br += d[j]; bg += d[j + 1]; bb += d[j + 2]; bn++; } }
  br /= bn; bg /= bn; bb /= bn;
  const dist = new Uint8Array(N), dh = new Float64Array(256);
  for (let i = 0; i < N; i++){ const j = i * 4, v = Math.min(255, Math.round(Math.hypot(d[j] - br, d[j + 1] - bg, d[j + 2] - bb) / 1.73)); dist[i] = v; dh[v]++; }
  let sum = 0; for (let v = 0; v < 256; v++) sum += v * dh[v];
  let wB = 0, sB = 0, best = 0, thr = 40;
  for (let v = 0; v < 256; v++){ wB += dh[v]; if (!wB) continue; const wF = N - wB; if (!wF) break; sB += v * dh[v]; const mB = sB / wB, mF = (sum - sB) / wF, b = wB * wF * (mB - mF) ** 2; if (b > best){ best = b; thr = v; } }
  thr = Math.max(thr * tk, tk < 1 ? 18 : 25);   // tk: a stricter or looser cut-off (binder pages are searched at three)
  let m = new Uint8Array(N); for (let i = 0; i < N; i++) m[i] = dist[i] > thr ? 1 : 0;
  // fill each piece's holes: dark parts of a card's picture can look like bed, but bed inside a card's bright border is the card
  // (bed is whatever the photo's edge reaches without crossing a bright pixel)
  {
    const outside = new Uint8Array(N), st = new Int32Array(N); let sp = 0;
    const push = i => { if (!m[i] && !outside[i]){ outside[i] = 1; st[sp++] = i; } };
    for (let x = 0; x < W; x++){ push(x); push((H - 1) * W + x); }
    for (let y = 0; y < H; y++){ push(y * W); push(y * W + W - 1); }
    while (sp){ const i = st[--sp], x = i % W; if (x > 0) push(i - 1); if (x < W - 1) push(i + 1); if (i >= W) push(i - W); if (i < N - W) push(i + W); }
    for (let i = 0; i < N; i++) m[i] = outside[i] ? 0 : 1;
  }
  // shrink by 2 pixels: cuts thin bridges between cards that nearly touch, and specks of bed
  for (let it = 0; it < 2; it++){
    const o = new Uint8Array(N);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++){ const i = y * W + x; o[i] = m[i] & m[i - 1] & m[i + 1] & m[i - W] & m[i + W]; }
    m = o;
  }
  // connected pieces
  const lab = new Int32Array(N), out = [], stack = new Int32Array(N), minA = N * 0.002;
  let nl = 0;
  for (let i0 = 0; i0 < N; i0++){
    if (!m[i0] || lab[i0]) continue;
    nl++; let sp = 0; stack[sp++] = i0; lab[i0] = nl;
    let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
    const px = [];
    while (sp){
      const i = stack[--sp], x = i % W, y = (i / W) | 0;
      n++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; px.push(i);
      if (x > 0 && m[i - 1] && !lab[i - 1]){ lab[i - 1] = nl; stack[sp++] = i - 1; }
      if (x < W - 1 && m[i + 1] && !lab[i + 1]){ lab[i + 1] = nl; stack[sp++] = i + 1; }
      if (y > 0 && m[i - W] && !lab[i - W]){ lab[i - W] = nl; stack[sp++] = i - W; }
      if (y < H - 1 && m[i + W] && !lab[i + W]){ lab[i + W] = nl; stack[sp++] = i + W; }
    }
    if (n < minA) continue;
    const cx = sx / n, cy = sy / n;
    // the turn whose bounding rectangle is smallest (a card's outline is a rectangle; the spread of its pixels misleads when
    // part of a dark card was lost to the bed). Its edge pixels are enough: those with an empty neighbour.
    const ex0 = [], ey0 = [];
    for (const i of px){ if (!m[i - 1] || !m[i + 1] || !m[i - W] || !m[i + W]){ ex0.push(i % W - cx); ey0.push(((i / W) | 0) - cy); } }
    const boxArea = t => { const c = Math.cos(t), s2 = Math.sin(t); let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (let q = 0; q < ex0.length; q++){ const p = ex0[q] * c + ey0[q] * s2, r = -ex0[q] * s2 + ey0[q] * c; if (p < a0) a0 = p; if (p > a1) a1 = p; if (r < b0) b0 = r; if (r > b1) b1 = r; }
      return (a1 - a0) * (b1 - b0); };
    let bt = 0, ba = Infinity;
    for (let t = 0; t < 90; t++){ const ar = boxArea(t * Math.PI / 180); if (ar < ba){ ba = ar; bt = t; } }
    for (let t = bt - 1; t <= bt + 1; t += 0.25){ const ar = boxArea(t * Math.PI / 180); if (ar < ba){ ba = ar; bt = t; } }
    // of that turn and the quarter-turn, the long axis is the one along which the piece is longer
    let a = bt * Math.PI / 180;
    { const c = Math.cos(a), s2 = Math.sin(a); let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (let q = 0; q < ex0.length; q++){ const p = ex0[q] * c + ey0[q] * s2, r = -ex0[q] * s2 + ey0[q] * c; a0 = Math.min(a0, p); a1 = Math.max(a1, p); b0 = Math.min(b0, r); b1 = Math.max(b1, r); }
      if (b1 - b0 > a1 - a0) a += Math.PI / 2; }
    const ux = Math.cos(a), uy = Math.sin(a);   // the long axis
    // extent along each axis, from the 1st to the 99th percentile (a stray bump does not stretch it)
    const pa = new Float32Array(n), pb = new Float32Array(n);
    for (let q = 0; q < n; q++){ const x = px[q] % W - cx, y = ((px[q] / W) | 0) - cy; pa[q] = x * ux + y * uy; pb[q] = -x * uy + y * ux; }
    pa.sort(); pb.sort();
    const lo = Math.floor(n * 0.01), hi = Math.min(n - 1, Math.ceil(n * 0.99));
    const L = pa[hi] - pa[lo] + 4, Wd = pb[hi] - pb[lo] + 4, ca = (pa[hi] + pa[lo]) / 2, cb = (pb[hi] + pb[lo]) / 2;
    const fill = (n + 2 * (L + Wd)) / (L * Wd), asp = L / Wd;
    // A card is 88 x 63 (1.40), and filled. A shorter piece can be a card with a dark end lost to the bed: kept as part, made full length below.
    const part = asp >= 1.0 && asp < 1.2 && fill >= 0.85;
    const pair = asp >= 2.4 && asp < 3.2 && fill >= 0.85;   // two cards end to end (checked against the card size below)
    if (!part && !pair && (asp < 1.2 || asp > 1.65 || fill < 0.8)) continue;
    // touching the photo's edge: cut off, so not a whole card
    const ex = Math.abs(ux) * L / 2 + Math.abs(uy) * Wd / 2, ey = Math.abs(uy) * L / 2 + Math.abs(ux) * Wd / 2;
    const ccx = cx + ca * ux - cb * uy, ccy = cy + ca * uy + cb * ux;
    if (ccx - ex < 2 || ccy - ey < 2 || ccx + ex > W - 2 || ccy + ey > H - 2) continue;
    // an upright card has its long side straight down (90 degrees); its turn is how far past that
    const deg = (((a * 180 / Math.PI - 90) % 180) + 180) % 180;
    out.push({cx: ccx, cy: ccy, L, L0: L, Wd, deg, fill, part, pair, ux, uy});
  }
  if (!out.length) return out;
  // every card is the same size: drop pieces far from the middle size (the binder, a hand, two cards stuck together)
  const whole = out.filter(r => !r.part && !r.pair);
  if (!whole.length) return [];
  const Ls = whole.map(r => r.L).sort((p, q) => p - q), med = Ls[Ls.length >> 1], Ws = whole.map(r => r.Wd).sort((p, q) => p - q), medW = Ws[Ws.length >> 1];
  // a part as wide as a card: grow it to full length, toward the end where a straight edge across it is strongest
  let gx = null, gy = null;
  for (const r of out){
    if (!r.part) continue;
    if (Math.abs(r.Wd - medW) > medW * 0.15){ r.L = 0; continue; }
    if (!gx){
      const G = new Float32Array(N); for (let i = 0; i < N; i++) G[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
      gx = new Float32Array(N); gy = new Float32Array(N);
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++){ const i = y * W + x; gx[i] = G[i + 1] - G[i - 1]; gy[i] = G[i + W] - G[i - W]; }
    }
    const end = (px0, py0) => { let t = 0, c = 0; for (let q = -0.4; q <= 0.4; q += 0.05){ const x = Math.round(px0 - r.uy * q * medW), y = Math.round(py0 + r.ux * q * medW); if (x > 0 && y > 0 && x < W - 1 && y < H - 1){ const i = y * W + x; t += Math.abs(gx[i] * r.ux + gy[i] * r.uy); c++; } } return c ? t / c : 0; };
    const room = (med - r.L) / 2 + 2;
    let bt = 0, bs = -1;
    for (let t = -room; t <= room; t += 1){ const x0 = r.cx + r.ux * t, y0 = r.cy + r.uy * t, sc = end(x0 - r.ux * med / 2, y0 - r.uy * med / 2) + end(x0 + r.ux * med / 2, y0 + r.uy * med / 2); if (sc > bs){ bs = sc; bt = t; } }
    r.cx += r.ux * bt; r.cy += r.uy * bt; r.L = med;
  }
  // Two cards side by side that touch: as long as two cards are wide, and a card long
  for (const r of out.slice()){
    if (r.part) continue;
    if (r.pair){   // end to end: two cards along the long side
      r.L = 0;
      if (Math.abs(r.L0 - 2 * med) < med * 0.2 && Math.abs(r.Wd - medW) < medW * 0.15) for (const sg of [-1, 1]) out.push({cx: r.cx + r.ux * sg * r.L0 / 4, cy: r.cy + r.uy * sg * r.L0 / 4, L: med, Wd: medW, deg: r.deg, fill: r.fill, part: false});
      continue;
    }
    if (Math.abs(r.L - 2 * medW) > medW * 0.25 || Math.abs(r.Wd - med) > med * 0.12) continue;
    r.L = 0;
    for (const sg of [-1, 1]) out.push({cx: r.cx + r.ux * sg * r.L0 / 4, cy: r.cy + r.uy * sg * r.L0 / 4, L: med, Wd: medW, deg: (r.deg + 90) % 180, fill: r.fill, part: false});
  }
  const keep = out.filter(r => r.L > med * 0.7 && r.L < med * 1.4 && !(r.part && (r.cx < 2 || r.cy < 2 || r.cx > W - 2 || r.cy > H - 2)));
  for (const r of keep){ delete r.ux; delete r.uy; delete r.L0; }
  // reading order: rows across the photo, top to bottom
  keep.sort((p, q) => Math.abs(p.cy - q.cy) > med * 0.5 ? p.cy - q.cy : p.cx - q.cx);
  return keep;
}
// cut a found card out upright (deg as found, plus flip 180 if asked), as a canvas
function snapCutCard(cv, rc, flip, Lpx = 560){
  const L = rc.L * 1.04, k = Lpx / L, c = document.createElement('canvas');
  c.height = Lpx; c.width = Math.round(Lpx * 63 / 88);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.translate(c.width / 2, c.height / 2); g.scale(k, k); g.rotate(-(rc.deg + (flip ? 180 : 0)) * Math.PI / 180); g.translate(-rc.cx, -rc.cy); g.drawImage(cv, 0, 0);
  return c;
}
// Which way up: a card's picture is in its upper half, busy with edges; its attacks or rules text below are plain with thin
// lines.
function snapTopHeavy(c){
  const W = c.width, H = c.height, d = c.getContext('2d', {willReadFrequently: true}).getImageData(0, 0, W, H).data;
  const G = (x, y) => { const j = (y * W + x) * 4; return 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2]; };
  const band = (y0, y1) => { let e = 0, l = 0, l2 = 0, n = 0;
    for (let y = Math.max(1, Math.round(H * y0)); y < Math.min(H - 1, Math.round(H * y1)); y++) for (let x = Math.max(1, Math.round(W * 0.12)); x < Math.min(W - 1, W * 0.88); x++){
      const v = G(x, y); e += Math.hypot(G(x + 1, y) - G(x - 1, y), G(x, y + 1) - G(x, y - 1)); l += v; l2 += v * v; n++; }
    const mu = l / n; return e / n + Math.sqrt(Math.max(0, l2 / n - mu * mu)); };
  return band(0.12, 0.48) - band(0.55, 0.88);
}
/* v76: binder pages and single cards with no AI. The cards on a page sit in a grid of pockets, so a few found outlines give the card
   size, the turn and the grid, and the grid gives the cards whose outline was not found (cards that touch, dark sleeves, shine).
   pure: rects from snapFindCards, photo size -> every pocket whose card would be in the photo {cx, cy, L, Wd, deg, found}, or [] */
function snapGrid(rects, PW, PH){
  // a page is photographed about straight: pieces lying askew are parts of card backs, not cards
  const askew = d => { const m = ((d % 90) + 90) % 90; return Math.min(m, 90 - m) > 15; };
  const fair = rects.filter(r => r.L < Math.max(PW, PH) * 0.45 && r.L > Math.max(PW, PH) * 0.14 && !askew(r.deg));
  // half a card (its picture, or its text box) can look like a small card on its side: drop outlines lying inside a bigger one
  const rs = fair.filter(r => !fair.some(b => b.L > r.L * 1.25 && Math.hypot(b.cx - r.cx, b.cy - r.cy) < b.L * 0.3)), PX = 1.09, PY = 1.06;   // one pocket to the next, in card widths and heights
  let top = null;
  for (const a of rs){
    const t = a.deg * Math.PI / 180, ex = [Math.cos(t), Math.sin(t)], ey = [-Math.sin(t), Math.cos(t)], hits = new Map([['0,0', a]]);
    let err = 0;
    for (const b of rs){
      if (b === a || Math.abs(b.L / a.L - 1) > 0.12 || Math.abs(b.Wd / a.Wd - 1) > 0.12) continue;
      const dd = Math.abs(((b.deg - a.deg) % 180 + 270) % 180 - 90); if (dd > 6) continue;
      const dx = ((b.cx - a.cx) * ex[0] + (b.cy - a.cy) * ex[1]) / a.Wd, dy = ((b.cx - a.cx) * ey[0] + (b.cy - a.cy) * ey[1]) / a.L;
      const i = Math.round(dx / PX), j = Math.round(dy / PY), e = Math.max(Math.abs(dx - i * PX), Math.abs(dy - j * PY));
      if ((!i && !j) || e > 0.16 + 0.06 * Math.max(Math.abs(i), Math.abs(j)) || hits.has(i + ',' + j)) continue;
      // an outline does not know its top from its bottom: turn them all the same way as the first
      hits.set(i + ',' + j, {...b, dx, dy, deg: b.deg + 180 * Math.round((a.deg - b.deg) / 180)}); err += e;
    }
    if (!top || hits.size > top.hits.size || hits.size === top.hits.size && err < top.err) top = {a, ex, ey, hits, err};
  }
  if (!top) return [];
  const {a, ex, ey, hits} = top, med = v => v.sort((p, q) => p - q)[v.length >> 1], P = [...hits].map(([k, b]) => [...k.split(',').map(Number), b]);
  const xs = P.filter(p => p[0]).map(p => p[2].dx / p[0]), ys = P.filter(p => p[1]).map(p => p[2].dy / p[1]);
  const px = xs.length ? med(xs) : PX, py = ys.length ? med(ys) : PY, L = med(P.map(p => p[2].L)), Wd = med(P.map(p => p[2].Wd)), out = [];
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++){
    // measured from the nearest found card, so a slightly wrong spacing or a slant does not add up
    const n = P.slice().sort((p, q) => Math.hypot(p[0] - i, p[1] - j) - Math.hypot(q[0] - i, q[1] - j))[0], di = (i - n[0]) * px * a.Wd, dj = (j - n[1]) * py * a.L;
    const cx = n[2].cx + di * ex[0] + dj * ey[0], cy = n[2].cy + di * ex[1] + dj * ey[1];
    const hx = (Math.abs(ex[0]) * Wd + Math.abs(ey[0]) * L) / 2, hy = (Math.abs(ex[1]) * Wd + Math.abs(ey[1]) * L) / 2;
    if (cx - hx * 0.85 < 0 || cy - hy * 0.85 < 0 || cx + hx * 0.85 > PW || cy + hy * 0.85 > PH) continue;
    out.push({cx, cy, L, Wd, deg: n[2].deg, found: !di && !dj});
  }
  return out;
}
// How busy a cut-out is: an empty pocket is plain, a card has edges (9 and up; a plain energy card 6)
function snapBusy(c){
  const W = c.width, H = c.height, d = c.getContext('2d', {willReadFrequently: true}).getImageData(0, 0, W, H).data;
  let e = 0, n = 0;
  for (let y = Math.round(H * 0.1); y < H * 0.9; y += 3) for (let x = Math.round(W * 0.1); x < W * 0.9 - 3; x += 3){ const i = (y * W + x) * 4; e += Math.abs(0.3 * (d[i] - d[i + 12]) + 0.59 * (d[i + 1] - d[i + 13]) + 0.11 * (d[i + 2] - d[i + 14])); n++; }
  return e / n;
}
// A card's back looks much the same upside down; a card's front does not (0.31 at most)
function snapIsBack(c){
  const T = fpSat(c), U = fpSat(snapRotateCanvas(c, 180)), W = T.W, H = T.H, f = snapFeat(fpGrid(T, W * .05, H * .05, W * .9, H * .9)); let m = -1;
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++){ const g = snapFeat(fpGrid(U, W * (.05 + dx * .04), H * (.05 + dy * .04), W * .9, H * .9)); let v = 0; for (let i = 0; i < f.length; i++) v += f[i] * g[i]; if (v > m) m = v; }
  return m > 0.45;
}
/* The same art in English and Japanese, or in two sets: only the text differs. Lay each print over the cut-out card and compare the fine
   detail of its lower half. */
function snapFineLum(src, w, h){
  const k = document.createElement('canvas'); k.width = w; k.height = h; const g = k.getContext('2d', {willReadFrequently: true}); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, l = new Float32Array(w * h), o = new Float32Array(w * h), R = 4;
  for (let i = 0; i < w * h; i++) l[i] = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ let s = 0, n = 0; for (let v = Math.max(0, y - R); v <= Math.min(h - 1, y + R); v += 2) for (let u = Math.max(0, x - R); u <= Math.min(w - 1, x + R); u += 2){ s += l[v * w + u]; n++; } o[y * w + x] = l[y * w + x] - s / n; }
  return {o, w, h};
}
// pure: how well print A's lower half fits the cut-out O, after finding where A lies on it
function snapFineFit(O, A){
  const val = (cx, cy, sx, sy, st, y0) => { let a = 0, b = 0, ab = 0, aa = 0, bb = 0, n = 0;
    for (let y = Math.round(A.h * y0); y < A.h * 0.95; y += st) for (let x = 8; x < A.w - 8; x += st){
      const u = Math.round(cx + (x - A.w / 2) * sx), v = Math.round(cy + (y - A.h / 2) * sy); if (u < 0 || v < 0 || u >= O.w || v >= O.h) continue;
      const p = A.o[y * A.w + x], q = O.o[v * O.w + u]; a += p; b += q; ab += p * q; aa += p * p; bb += q * q; n++; }
    return (ab - a * b / n) / Math.sqrt((aa - a * a / n) * (bb - b * b / n) || 1); };
  let best = [-1, 0, 0, 1, 1];
  for (const s of [0.88, 0.92, 0.96, 1, 1.04, 1.08]) for (const r of [0.97, 1, 1.03]) for (let dy = -14; dy <= 14; dy += 2) for (let dx = -12; dx <= 12; dx += 2){
    const v = val(O.w / 2 + dx, O.h / 2 + dy, s * r, s, 3, 0.05); if (v > best[0]) best = [v, O.w / 2 + dx, O.h / 2 + dy, s * r, s]; }
  for (const f of [0.02, 0.01]) for (let k = 0; k < 2; k++){ const [, x, y, a, b] = best;
    for (const da of [-f, 0, f]) for (const db of [-f, 0, f]) for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]){ const v = val(x + dx, y + dy, a + da, b + db, 2, 0.05); if (v > best[0]) best = [v, x + dx, y + dy, a + da, b + db]; } }
  return val(best[1], best[2], best[3], best[4], 1, 0.5);
}
const snapFineRefs = new Map();
function snapFineRef(code, num){
  const k = code + '|' + num;
  if (!snapFineRefs.has(k)) snapFineRefs.set(k, new Promise(res => {
    const u = realArtUrl(code, num, true), img = new Image(), t = setTimeout(() => res(null), 8000); if (!u) return res(null);
    img.onload = () => { clearTimeout(t); try { res(snapFineLum(img, 150, 210)); } catch { res(null); } }; img.onerror = () => { clearTimeout(t); res(null); }; img.src = u;
  }));
  return snapFineRefs.get(k);
}
// the card whose text fits: its place in pics, or -1 when that is not clear. clear: the pictures already settled the art, so only prints
// of that art are compared; otherwise the best five cards are, and the winner must fit better
async function snapPicText(own, pics, clear){
  const top = pics[0], nm = c => (cardOf(c.code, c.num) || {}).name;
  const tw = clear ? pics.filter(p => p.art >= top.art - 0.03 || nm(p) === nm(top) && p.art >= top.art - 0.08) : pics.slice(0, 5);
  if (tw.length < 2) return -1;
  const O = snapFineLum(own, 168, 235), fit = [];
  for (const p of tw){ const A = await snapFineRef(p.code, p.num); if (!A) return -1; fit.push([snapFineFit(O, A), pics.indexOf(p)]); await new Promise(r => setTimeout(r)); }
  fit.sort((a, b) => b[0] - a[0]);
  return fit[0][0] >= (clear ? 0.2 : 0.3) && fit[0][0] - fit[1][0] >= (clear ? 0.08 : 0.15) ? fit[0][1] : -1;
}
// one pocket or card by its picture: {own, busy, pics, cands, sure, ok (a clear match), s (its score)}
async function snapPicTry(cv, rc, flip, min = 0.64, full = false){
  const own = snapCutCard(cv, rc, flip), busy = snapBusy(own);
  if (busy < 4.5) return {own, busy, pics: [], cands: [], sure: false, ok: false, s: 0};
  const pics = await snapPicMatch(own), it = {cands: []}, p = snapPicMerge(it, pics);
  const best = pics[0] ? pics[0].art : 0, rival = Math.max(0, ...pics.filter(c => c.art < best - 0.03).map(c => c.art)), ok = best >= min && best - rival >= 0.08;
  // same card, several prints: let the text pick
  if (full && !(p === true && ok) && best >= 0.55){
    const w = await snapPicText(own, pics, ok);
    if (w >= 0){ const c = pics[w], at = it.cands.findIndex(q => q.code === c.code && q.num === c.num); it.cands = [c, ...it.cands.filter((q, i) => i !== at)]; return {own, busy, pics, cands: it.cands, sure: true, ok: true, s: best}; }
  }
  return {own, busy, pics, cands: it.cands, sure: p === true && ok, ok, s: best};
}
// a quick look at the card list: how near the nearest card is, for a cut-out (T: its fpSat) seen through the windows sh [size, right, down]
function snapPicLook(ix, T, sh){
  const {D, refs, keys} = ix, N = keys.length; let s = -1;
  for (const [k, dx, dy] of sh){ const w = T.W * k, h = T.H * k, v = snapFpCode(ix, snapFeat(fpGrid(T, (T.W - w) / 2 + dx * T.W, (T.H - h) / 2 + dy * T.H, w, h)));
    for (let i = 0, o = 0; i < N; i++, o += D){ let a = 0; for (let j = 0; j < D; j++) a += v[j] * refs[o + j]; if (a > s) s = a; } }
  return s;
}
// one card and no outline found: try the middle of the photo at several sizes and tilts with a quick look at the card list, best first
async function snapPicSpots(cv){
  const ix = await snapFpLoad(), PW = cv.width, PH = cv.height, out = []; if (!ix) return out;
  const near = []; for (const dy of [-0.06, 0, 0.06]) for (const dx of [-0.06, 0, 0.06]) near.push([0.9, dx, dy]);
  for (const q of [0, 90, 180, 270]) for (const t of [0, -5, 5, -10, 10]) for (const f of [1, 0.88, 0.77, 0.67]){
    const side = q % 180 === 90, L = Math.min(side ? PW : PH, (side ? PH : PW) * 88 / 63) * f, rc = {cx: PW / 2, cy: PH / 2, L, Wd: L * 63 / 88, deg: q + t};
    out.push({rc, s: snapPicLook(ix, fpSat(snapCutCard(cv, rc, false, 200)), near)});
    if (out.length % 4 === 0) await new Promise(r => setTimeout(r));
  }
  out.sort((a, b) => b.s - a.s);
  // likeliest first: the card lying the way the photo does, its busy half up; then the rest
  const ax = PW > PH ? 90 : 0, L = Math.min(ax ? PW : PH, (ax ? PH : PW) * 88 / 63) * 0.8, up = snapTopHeavy(snapCutCard(cv, {cx: PW / 2, cy: PH / 2, L, Wd: L * 63 / 88, deg: ax}, false, 140)) < 0 ? ax + 180 : ax;
  const near5 = c => Math.abs(((c.rc.deg - up) % 360 + 540) % 360 - 180) <= 15, a = out.filter(near5), b = out.filter(c => !near5(c));
  return [...a.slice(0, 5), ...b.slice(0, 4), ...a.slice(5), ...b.slice(4)].map(c => c.rc);
}
/* name the cards in a photo with no AI: the pockets of a binder page, or one card. Returns a pass like snapReadOrientation's, or null.
   Which way up is settled by the matches themselves: the likeliest pockets are tried both ways until one way is clear. */
async function snapReadPics(rotCv, rot){
  if (!await snapFpLoad()) return null;
  const PW = rotCv.width, PH = rotCv.height, say = async m => { snap.msg = m; renderSnap(); await new Promise(r => setTimeout(r)); };
  await say('Looking for the cards…');
  const rects = [1, 1.35, 0.65].flatMap(k => snapFindCards(rotCv, k)), grid = snapGrid(rects, PW, PH);
  const way = async (page, one) => {
    const probe = [...page].sort((a, b) => (b.found ? 1 : 0) - (a.found ? 1 : 0)).slice(0, one ? 1 : 5); let up = 0, down = 0;
    const min = one ? 0.7 : 0.64;
    for (const rc of probe){
      const a = await snapPicTry(rotCv, rc, false, min), b = a.busy < 4.5 ? a : await snapPicTry(rotCv, rc, true, min);
      up += a.ok ? 1 + a.s : 0; down += b.ok ? 1 + b.s : 0; if (Math.abs(up - down) > 1) break;
    }
    return up || down ? down > up : null;
  };
  let page = null, flip = null;
  if (grid.length && (flip = await way(grid)) !== null) page = grid;
  if (!page){   // one card: its own outline, or a close-up that fills the photo
    const ones = rects.filter(r => r.L > Math.max(PW, PH) * 0.3).sort((a, b) => b.L - a.L).slice(0, 3);
    await say('Matching your card by its picture…');
    for (const rc of ones) if ((flip = await way([rc], true)) !== null){ page = [rc]; break; }
    if (!page) for (const rc of (await snapPicSpots(rotCv)).slice(0, 9)){ const m = await snapPicTry(rotCv, rc, false, 0.68); if (m.ok){ page = [rc]; flip = false; break; } }
  }
  if (!page){   // no outline at all: a page of 3 x 3 filling most of the photo. A quick look picks the likeliest size and turn, then its cards are checked
    await say('Looking for a 3 by 3 page…');
    const ix = await snapFpLoad(), tops = [];
    for (const deg of [0, 90]) for (const fill of [0.96, 0.86]){
      const w = deg ? PH : PW, h = deg ? PW : PH, L = Math.min(h / 3 / 1.06, w / 3 / 1.09 * 88 / 63) * fill, Wd = L * 63 / 88, g = [];
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++){ const x = i * Wd * 1.09, y = j * L * 1.06; g.push({cx: PW / 2 + (deg ? -y : x), cy: PH / 2 + (deg ? x : y), L, Wd, deg}); }
      for (const f of [false, true]){
        const q = g.map(rc => ({rc, s: snapPicLook(ix, fpSat(snapCutCard(rotCv, rc, f, 200)), [-0.06, 0, 0.06].flatMap(y => [-0.06, 0, 0.06].map(x => [0.9, x, y])))})).sort((x, y) => y.s - x.s), s = q[0].s + q[1].s + q[2].s;
        tops.push({s, g, f, best: q.slice(0, 4).map(c => c.rc)}); await new Promise(r => setTimeout(r));
      }
    }
    for (const top of tops.sort((x, y) => y.s - x.s).slice(0, 4)){
      let n = 0; for (const rc of top.best){ const m = await snapPicTry(rotCv, rc, top.f, 0.75); if (m.ok) n += m.s >= 0.8 ? 2 : 1; if (n > 1) break; }
      if (n > 1){ page = top.g; flip = top.f; break; }   // the pockets are only a guess, so one fair match is not enough
    }
  }
  if (!page) return null;
  // reading order, as the page is held: across, then down
  const deg = page[0].deg + (flip ? 180 : 0), t = deg * Math.PI / 180, X = r => r.cx * Math.cos(t) + r.cy * Math.sin(t), Y = r => r.cy * Math.cos(t) - r.cx * Math.sin(t);
  const cells = [...page].sort((a, b) => Y(a) - Y(b)), rows = []; for (const c of cells){ const r = rows[rows.length - 1]; if (r && Y(c) - Y(r[0]) < c.L * 0.5) r.push(c); else rows.push([c]); }
  const order = rows.flatMap(r => r.sort((a, b) => X(a) - X(b))), items = [];
  for (let i = 0; i < order.length; i++){
    if (order.length > 1) await say(`Matching pocket ${i + 1} of ${order.length} by its picture…`);
    const m = await snapPicTry(rotCv, order[i], flip, order.length > 1 ? 0.64 : 0.7, true);
    if (m.busy < 4.5 || !m.ok && !order[i].found && m.busy < 11 && m.s < 0.72 || m.s < 0.72 && snapIsBack(m.own)) continue;   // an empty pocket, or a card's back
    const crop = await cropOf(m.own, [0, 0, 1, 1], 0, 900), best = m.cands[0], cd = best && cardOf(best.code, best.num);
    // a basic energy looks the same in set after set: right card, but the person picks the print
    if (cd && SNAP_ENERGY.test(cd.name)) m.sure = false;
    items.push({read: {name: '', number: '', box: [0, 0, 1, 1]}, cands: m.cands, pics: m.pics, pick: best ? 0 : -1, savePhoto: false, q: '', own: m.own, blob: crop.blob, url: crop.url,
      byPic: !!best, guess: !m.sure, include: !!best && m.sure, finish: snapPickFinish(cd, best && best.code)});
  }
  if (!items.length) return null;
  const q = ((-Math.round(deg / 90) * 90) % 360 + 360) % 360;   // show the photo the way the cards read
  return {rot: (rot + q) % 360, rotCv: q ? snapRotateCanvas(rotCv, q) : rotCv, items, loose: true, pocketed: order.length > 1};
}
// read the loose cards as sheets of up to 12: returns a pass like snapReadOrientation's, or null to read the photo as before
async function snapReadLoose(rotCv, rot){
  const rects = snapFindCards(rotCv).slice(0, SNAP_LOOSE_MAX);
  if (rects.length < 2) return null;
  // all the cards on a bed usually lie the same way up: let them vote
  let vote = 0; for (const rc of rects) vote += snapTopHeavy(snapCutCard(rotCv, rc, false, 140));
  const flip = vote < 0;
  const cuts = rects.map(rc => snapCutCard(rotCv, rc, flip));
  const items = [];
  /* v80: the pictures first. On the bed photo the AI added little to a clear picture and took 37 of the 83 seconds. Fewer than 9 outlines
     may be a binder page with some pockets missed, so those are still read as before. */
  const first = cuts.map(() => null);
  if (cuts.length >= SNAP_PIC_FIRST && await snapFpLoad()) for (let i = 0; i < cuts.length; i++){
    snap.msg = `Matching card ${i + 1} of ${cuts.length} by its picture…`; renderSnap();
    await new Promise(r => setTimeout(r));   // let the page show it
    let pics = []; try { pics = await snapPicMatch(cuts[i]); } catch {}
    const it = {read: {name: '', number: '', box: [0, 0, 1, 1]}, cands: [], pick: 0, savePhoto: false, q: '', own: cuts[i], pics, byPic: true, guess: false, include: true};
    first[i] = {pics, it: snapPicMerge(it, pics) === true ? it : null};
  }
  const ask = cuts.map((_, i) => i).filter(i => !(first[i] && first[i].it));
  for (const f of first) if (f && f.it){
    const it = f.it, best = it.cands[0], crop = await cropOf(it.own, [0, 0, 1, 1], 0, 900); it.blob = crop.blob; it.url = crop.url;
    it.finish = snapPickFinish(cardOf(best.code, best.num), best.code);
  }
  let aiErr = null;   // v75: the AI could not read (its free daily use is spent, say): go on with the pictures alone
  for (let s0 = 0; s0 < ask.length; s0 += SNAP_SHEET_N){
    const part = ask.slice(s0, s0 + SNAP_SHEET_N).map(i => cuts[i]), cols = Math.min(4, part.length), rows = Math.ceil(part.length / cols);
    const cw = part[0].width, ch = part[0].height, gap = 16;
    const sh = document.createElement('canvas'); sh.width = cols * cw + (cols + 1) * gap; sh.height = rows * ch + (rows + 1) * gap;
    const g = sh.getContext('2d'); g.fillStyle = '#202020'; g.fillRect(0, 0, sh.width, sh.height);
    part.forEach((c, i) => g.drawImage(c, gap + (i % cols) * (cw + gap), gap + Math.floor(i / cols) * (ch + gap)));
    if (!aiErr && cuts.length > SNAP_SHEET_N){ snap.msg = ask.length < cuts.length ? `Reading the ${ask.length} unclear card${ask.length === 1 ? '' : 's'}…` : `Reading cards ${s0 + 1} to ${s0 + part.length} of ${cuts.length}…`; renderSnap(); }
    const {blob} = await snapEncode(sh, 2048, 0.88);
    let res = null;
    if (!aiErr) try { res = await sampler.json('', {images: [blob]}); }
    catch (e) { if (!e || e.code === 'auth' || e.code === 'not_granted' || !await snapFpLoad()) throw e; aiErr = e; }
    // v76: no AI and only a few outlines: it may be a binder page, whose other pockets the grid can name too
    if (aiErr && s0 === 0 && rects.length < 13){
      const pg = await snapReadPics(rotCv, rot);
      if (pg && pg.items.filter(it => !it.guess || it.cands[0] && it.cands[0].art >= 0.7).length >= Math.max(2, Math.ceil(rects.length * 0.6))) return {...pg, aiErr};
      if (pg) for (const it of pg.items) URL.revokeObjectURL(it.url);
      else aiErr.noPics = true;   // nothing to name by picture: don't look a second time
    }
    const got = (res && Array.isArray(res.cards)) ? res.cards : [];
    // match each answer to its cell by where its box sits (the sheet's layout is ours, so this is exact)
    const reads = part.map(() => null);
    for (const r of got){
      const [x, y, w, h] = snapBox(r.box, sh.width, sh.height), mx = (x + w / 2) * sh.width, my = (y + h / 2) * sh.height;
      const ci = Math.min(cols - 1, Math.max(0, Math.floor((mx - gap / 2) / (cw + gap)))), ri = Math.min(rows - 1, Math.max(0, Math.floor((my - gap / 2) / (ch + gap)))), i = ri * cols + ci;
      if (i < part.length && !reads[i]) reads[i] = r;
    }
    // answers whose boxes did not land: fill the empty cells in order
    const spare = got.filter(r => !reads.includes(r));
    for (let i = 0; i < part.length && spare.length; i++) if (!reads[i]) reads[i] = spare.shift();
    for (const r of reads) if (r) for (const c of snapArtCands(r)) fpRef(c.code, c.num);
    for (let i = 0; i < part.length; i++){
      const r = {...(reads[i] || {name: '', number: ''}), box: [0, 0, 1, 1]}, own = part[i];
      const it = {read: r, cands: matchCard(r), pick: -1, savePhoto: false, q: '', own};
      try { await snapArtRank(own, it, 0, 1); } catch {}
      // the picture check found this card the other way up: turn its crop too
      if (it.rect && it.rect.s >= SNAP_RECT_MIN && Math.abs(it.rect.deg - 180) < 45){ it.own = snapRotateCanvas(own, 180); }
      const crop = await cropOf(it.own, [0, 0, 1, 1], 0, 900); it.blob = crop.blob; it.url = crop.url;
      let artSure = snapArtSure(it);
      // v75: not settled by what the AI read: compare the card's picture with every card in the app
      if (artSure !== true){
        const f = first[ask[s0 + i]];
        if (f) it.pics = f.pics;
        else {
          snap.msg = `Matching card ${s0 + i + 1} of ${cuts.length} by its picture…`; renderSnap();
          await new Promise(r => setTimeout(r));   // let the page show it
          try { it.pics = await snapPicMatch(own); } catch { it.pics = []; }
        }
        const p = snapPicMerge(it, it.pics); if (p !== null) artSure = p;
        if (!r.name && it.cands.length){ it.byPic = true; }
      }
      const best = it.cands[0], cd = best && cardOf(best.code, best.num);
      it.pick = it.cands.length ? 0 : -1;
      it.guess = artSure === null ? snapIsGuess(r, best) : !artSure;
      it.finish = snapPickFinish(cd, best && best.code, r.finish, r.finishSure);
      it.include = !!best && !it.guess;
      items[ask[s0 + i]] = it;
    }
  }
  first.forEach((f, i) => { if (f && f.it) items[i] = f.it; });   // in photo order
  // nothing named and no AI: say what went wrong, as before
  if (aiErr && !items.some(it => it.cands.length)) throw aiErr;
  return {rot, rotCv, items, loose: true, aiErr};
}
/* v94: The pictures back up an unsure AI reading (single cards and binder pages; loose cards have had this since v75). Each card the AI
   left as a guess is found in the photo, cut out and held against every card's picture. A clear match settles it, by the same limits as a
   photo named from its pictures alone. Anything less stays "guess, please check". Costs no AI use. */
const SNAP_ENERGY = /^(Basic )?(Grass|Fire|Water|Lightning|Psychic|Fighting|Darkness|Metal|Fairy) Energy$/i;
// pure (tested in snap-check): which outline each guessed card lies in. items: {guess, at: [x, y] | null (where the pictures already found it),
// mid: [x, y] (the middle of the AI's box)}, in the AI's order; rects: in reading order. Returns [place in rects, or -1] for each item.
function snapPicPlaces(items, rects){
  const near = p => { let b = -1, bd = 1e9; rects.forEach((r, i) => { const d = Math.hypot(r.cx - p[0], r.cy - p[1]) / r.L; if (d < bd){ bd = d; b = i; } }); return bd < 0.4 ? b : -1; };
  const known = items.map(it => !it.guess && it.at ? near(it.at) : -1), used = new Set(known.filter(i => i >= 0)), out = items.map(() => -1);
  // as many outlines as cards, and every settled card sits where the order says: the order places the rest (the AI's boxes are often made up)
  if (rects.length === items.length && known.every((k, i) => k < 0 || k === i)) return items.map((it, i) => it.guess ? i : -1);
  const pairs = [];
  items.forEach((it, i) => { if (it.guess) rects.forEach((r, j) => { const d = Math.hypot(r.cx - it.mid[0], r.cy - it.mid[1]) / r.L; if (!used.has(j) && d < 0.5) pairs.push([d, i, j]); }); });
  for (const [, i, j] of pairs.sort((a, b) => a[0] - b[0])) if (out[i] < 0 && !used.has(j)){ out[i] = j; used.add(j); }
  return out;
}
// pure (tested in snap-check): what the picture says about a guessed card (m: snapPicTry's answer). Changes it.cands; true when it is settled
function snapPicSettle(it, m){
  const key = c => c.code + '|' + c.num, w = {read: it.read, cands: it.cands.map(c => ({...c}))}, p = snapPicMerge(w, m.pics);
  if (!m.ok){ if (!it.cands.length) it.cands = w.cands; return false; }
  let sure = p === true;
  if (!sure && m.sure && m.cands[0]){ const c = m.cands[0]; w.cands = [w.cands.find(q => key(q) === key(c)) || c, ...w.cands.filter(q => key(q) !== key(c))].slice(0, 8); sure = true; }
  it.cands = w.cands;
  const best = it.cands[0], c = best && cardOf(best.code, best.num);
  return !!c && sure && !SNAP_ENERGY.test(c.name);   // a basic Energy looks the same in set after set
}
async function snapPicBack(cv, items){
  const weak = items.filter(it => it.guess); if (!weak.length || !await snapFpLoad()) return;
  const PW = cv.width, PH = cv.height, say = async m => { snap.msg = m; renderSnap(); await new Promise(r => setTimeout(r)); };
  await say('Checking the unclear ones by picture…');
  const found = [1, 1.35, 0.65].flatMap(k => snapFindCards(cv, k)), one = items.length === 1;
  let spots;   // for each item: the places to try, best first
  if (one){
    const it = items[0], big = found.filter(r => r.L > Math.max(PW, PH) * 0.3).sort((a, b) => b.L - a.L).slice(0, 2);
    spots = [[...big, ...(big.length ? [] : (await snapPicSpots(cv)).slice(0, 4))]];
    if (!spots[0].length && it.rect) spots = [[it.rect]];
  } else {
    const grid = snapGrid(found, PW, PH).filter(r => snapBusy(snapCutCard(cv, r, false)) >= 4.5), rows = [];
    for (const r of grid.sort((a, b) => a.cy - b.cy)){ const l = rows[rows.length - 1]; if (l && r.cy - l[0].cy < r.L * 0.5) l.push(r); else rows.push([r]); }
    const rects = rows.flatMap(l => l.sort((a, b) => a.cx - b.cx));
    const at = snapPicPlaces(items.map(it => { const [x, y, w, h] = snapBox(it.read.box, PW, PH); return {guess: it.guess, at: it.rect && it.rect.s >= 0.6 ? [it.rect.cx, it.rect.cy] : null, mid: [(x + w / 2) * PW, (y + h / 2) * PH]}; }), rects);
    spots = at.map(i => i < 0 ? [] : [rects[i]]);
  }
  let k = 0; const t0 = performance.now();
  for (let i = 0; i < items.length; i++){
    const it = items[i]; if (!it.guess) continue;
    if (performance.now() - t0 > 30000) break;   // a slow phone: the rest stay guesses
    k++; if (weak.length > 1) await say(`Checking unclear card ${k} of ${weak.length} by its picture…`);
    let m = null, rc = null;
    for (const r of spots[i]){
      const down = Math.cos(r.deg * Math.PI / 180) < -0.01;   // the photo is upright by now, so try that way up first
      for (const f of [down, !down]){ const t = await snapPicTry(cv, r, f, one ? 0.7 : 0.64, true); if (!m || t.ok || t.s > m.s){ m = t; rc = {...r, deg: (r.deg + (f ? 180 : 0)) % 360, s: t.s}; } if (t.ok) break; }
      if (m.ok) break;
    }
    if (!m || !m.pics.length) continue;
    const settled = snapPicSettle(it, m), best = it.cands[0], c = best && cardOf(best.code, best.num);
    it.pics = m.pics; it.pick = best ? 0 : -1;
    const same = c && norm(c.name) === norm(it.read.name);   // the AI's finish counts only when it was looking at this card
    it.finish = snapPickFinish(c, best && best.code, it.read.finish, same && it.read.finishSure);
    if (!m.ok) continue;
    const crop = await cropRect(cv, rc, 0.015, 900); URL.revokeObjectURL(it.url); it.blob = crop.blob; it.url = crop.url; it.rect = rc;
    if (!same){ it.byPic = true; it.read = {...it.read, finishSure: false}; }
    if (settled){ it.guess = false; it.include = true; }
  }
}
async function snapRescanWeak(rotCv, items){
  if (items.length < 2) return;
  const weak = items.map((it, idx) => ({it, idx})).filter(({it}) => {
    const b = it.read && it.read.box;
    if (!it.own && (!Array.isArray(b) || b.length !== 4 || !(b[2] > 0 && b[3] > 0) || (b[2] >= 0.85 && b[3] >= 0.85))) return false;
    // v65: a card the picture check settled needs no second look; one with no usable name or number does
    return !it.cands.length || it.byPic && it.guess || (it.guess && !(it.cands[0] && it.cands[0].art >= 0.5));
  }).slice(0, SNAP_MAX_RESCAN);
  if (!weak.length) return;
  for (let i = 0; i < weak.length; i++){
    const {it} = weak[i];
    snap.msg = `Zooming in on card ${i + 1} of ${weak.length} for a closer read…`; renderSnap();
    try {
      const hi = it.own ? await cropOf(it.own, [0, 0, 1, 1], 0, 1024) : await snapCropFor(rotCv, it, 0.04, 1024);
      const res = await sampler.json('', {images:[hi.blob]});
      URL.revokeObjectURL(hi.url);
      const r2 = res && Array.isArray(res.cards) && res.cards[0];
      if (!r2) continue;
      const candItem = {read:{...r2, box: it.read.box}, cands: matchCard(r2), pick: -1};
      try { await (it.own ? snapArtRank(it.own, candItem, 0, 1) : snapArtRank(rotCv, candItem, weak[i].idx, items.length)); } catch {}
      const cands2 = candItem.cands, best2 = cands2[0], c2 = best2 && cardOf(best2.code, best2.num);
      let art2 = snapArtSure(candItem);
      if (art2 !== true && it.pics){ const p = snapPicMerge(candItem, it.pics); if (p !== null) art2 = p; }
      const guess2 = art2 === null ? snapIsGuess(r2, best2) : !art2;
      candItem.guess = guess2;
      if (snapItemScore(candItem) > snapItemScore(it)){
        it.read = {...r2, box: it.read.box};
        it.cands = cands2;
        it.pick = cands2.length ? 0 : -1;
        it.finish = snapPickFinish(c2, best2 && best2.code, r2.finish, r2.finishSure);
        it.guess = guess2;
        it.include = !!best2 && !guess2;
        it.byPic = false;
      }
    } catch (e) {
      if (e && (e.code === 'rate_limited' || e.code === 'daily_cap')) break;
    }
  }
}
// v99: each photo picked or read gets a number. A reading that finds the number has moved on stops there, so its cards can't land
// under a newer photo.
let snapRun = 0; const SNAP_OLD = {code: 'old'};
async function runSnap(){
  if (!sampler){ snap = {...snap, status:'error', msg:'Reading cards from photos isn’t switched on for this site yet. Search for the card in Sets instead.'}; return renderSnap(); }
  if (!snap.src) return;
  const run = ++snapRun, src = snap.src, live = v => { if (run !== snapRun) throw SNAP_OLD; return v; };
  for (const it of snap.items) if (it.url) URL.revokeObjectURL(it.url);
  snap = {...snap, status:'reading', items:[], msg:'Reading your cards…'}; renderSnap();
  try {
    relInfo();
    if (setInfoFile) await Promise.race([setInfoFile, new Promise(r => setTimeout(r, 1500))]); live();
    const baseRot = snap.rot;
    // v66: loose cards with their own outlines are cut out and read as tidy sheets; a binder page is read as before
    let whole0 = null, loose = null, picsNo = false;
    try { loose = live(await snapReadLoose(snapRotateCanvas(src, baseRot), baseRot)); } catch (e) { if (!e || !e.noPics) throw e; live(); picsNo = true; }
    // a busy bed or a table can hide some outlines: with fewer than 9 cards found, read the whole photo too and keep the better
    if (loose && loose.items.length < 9){
      try {
        const whole = live(await snapReadOrientation(src, baseRot));
        if (snapPassScore(whole.items) > snapPassScore(loose.items)){ for (const it of loose.items) if (it.url) URL.revokeObjectURL(it.url); loose = null; whole0 = whole; }
        else for (const it of whole.items) if (it.url) URL.revokeObjectURL(it.url);
      } catch (e) { live(); }   // v99: whatever goes wrong with an extra reading, the first one's cards are kept
    }
    // v76: no AI: a binder page or a single card is named from its picture
    const noAi = async e => {
      if (!e || e.code === 'auth' || e.code === 'not_granted' || picsNo) throw e;
      live(); const pg = live(await snapReadPics(snapRotateCanvas(src, baseRot), baseRot)); if (!pg) throw e;
      return {...pg, aiErr: e};
    };
    if (!loose && !whole0){ try { whole0 = live(await snapReadOrientation(src, baseRot)); } catch (e) { loose = await noAi(e); } }
    const passes = [loose || whole0];
    let turned = null;
    if (loose){ /* each card was already turned upright */ }
    else if (passes[0].items.length){
      let off = snapPhotoTurn(passes[0]);
      if (off === null) off = live(await snapCardTurn(src, passes[0]));
      if (!off && snapLooksSideways(passes[0])) off = 90;   // turn a quarter, then check below whether it should be the other way
      if (off){
        snap.msg = 'Your cards are turned. Reading them the right way up…'; renderSnap();
        try {
          turned = live(await snapReadOrientation(src, (baseRot + off) % 360)); passes.push(turned);
          const again = snapPhotoTurn(turned);
          if (turned.items.length && (again === null ? live(await snapCardTurn(src, turned)) : again) === 180){
            snap.msg = 'Turning the photo the other way…'; renderSnap();
            const flip = live(await snapReadOrientation(src, (baseRot + off + 180) % 360)); passes.push(flip);
            if (flip.items.length) turned = flip;
          }
        } catch (e) { live(); }   // v99: whatever goes wrong with an extra reading, the first one's cards are kept
      }
    } else {   // v65: turn the photo only when no card was found (each turn is another full wait)
      for (const off of [90, 270, 180]){
        const tryRot = (baseRot + off) % 360;
        snap.msg = `Trying ${off}° rotation…`; renderSnap();
        try {
          const p = live(await snapReadOrientation(src, tryRot));
          passes.push(p);
          const conf = p.items.filter(it => !it.guess).length;
          if (p.items.length && conf >= Math.ceil(p.items.length / 2)) break;
        } catch (e) {
          live(); if (e && (e.code === 'rate_limited' || e.code === 'daily_cap')) break;
        }
      }
    }
    const win = turned && turned.items.length ? turned : snapPickBestPass(passes);   // the picture check already said which way is up
    for (const p of passes) if (p !== win) for (const it of p.items) if (it.url) URL.revokeObjectURL(it.url);
    if (win.rot !== snap.rot){
      snap.rot = win.rot;
      const prev = live(await snapEncode(win.rotCv, 600, 0.82));
      if (snap.previewUrl) URL.revokeObjectURL(snap.previewUrl);
      snap.previewUrl = URL.createObjectURL(prev.blob);
    }
    if (!win.aiErr && !win.loose) try { await snapPicBack(win.rotCv, win.items); } catch {} live();   // v94: before any second AI reading, which costs daily use
    if (!win.aiErr) try { await snapRescanWeak(win.rotCv, win.items); } catch {} live();
    const items = win.items;
    snap = {...snap, status:'done', items, cv: win.rotCv, msg: win.aiErr ? (win.aiErr.code === 'daily_cap' && win.aiErr.detail ? win.aiErr.detail.split('. ')[0] + ', so' : 'The card reader didn’t answer, so') + ' I named these from their pictures. Check each finish, and any card marked as a guess.' : items.length ? (win.loose && items.some(it => it.byPic) ? 'A picture can’t show the finish, so I’ll ask you to check it when you add these cards.' : '') : 'No cards found in that photo. Try rotating or taking a closer, brighter shot.'};
  } catch (e) {
    if (run !== snapRun) return;   // v99: another photo was picked meanwhile; its own reading has the page now
    const code = e && e.code;
    snap = {...snap, status:'error', msg: code === 'not_granted' ? 'You said no to sending photos to Claude, so cards can’t be read here.' : code === 'rate_limited' ? 'Too many photos at once. Wait a minute and try again.' : code === 'daily_cap' ? (e.detail || 'That’s today’s card readings. More tomorrow.') : 'Couldn’t read that photo. Try again, or use a closer shot.'};
  }
  renderSnap();
}
// v65.2: How many copies of this card go in
function snapSumHtml(n, total){ return `<b>${n}</b> card${n===1?'':'s'} matched · worth <b>${money(total)}</b>`; }
function snapPrHtml(it){ const p = itemPrice(it), q = snapQty(it); return money(p == null ? null : p * q) + (q > 1 && p != null ? `<div class="hint">${q} × ${money(p)}</div>` : ''); }
// v93: − and + change only their own card's row and the total, so nothing on the page moves
function snapQtyShow(i){
  const it = snap.items[i], row = document.querySelector(`[data-snaprow="${i}"]`); if (!it || !row) return renderSnap();
  const n = snapQty(it), q = row.querySelector('[data-qty]'); if (q) q.value = n;
  for (const b of row.querySelectorAll('[data-qtyd]')) b.disabled = !!it.added || (b.dataset.qtyd.endsWith('|-1') ? n <= 1 : n >= 99);
  snapSumRefresh();
}
function snapSumRefresh(){
  const inc = snap.items.filter(it => it.include && it.pick >= 0), n = inc.reduce((a, it) => a + snapQty(it), 0), total = inc.reduce((a, it) => a + (itemPrice(it) || 0) * snapQty(it), 0);
  const sum = document.getElementById('snapsum'); if (sum) sum.innerHTML = snapSumHtml(n, total);
  const add = document.getElementById('snapadd'); if (add) add.textContent = `Add ${n} to collection`;
  snap.items.forEach((it, i) => { const pr = document.querySelector(`[data-snappr="${i}"]`); if (pr) pr.innerHTML = snapPrHtml(it); });
}
function snapQty(it){ return Math.min(99, Math.max(1, Math.floor(+it.qty || 1))); }
/* v80. The finish check. A photo often can't show regular, holo
   or reverse, so pressing Add first lists the cards whose finish isn't known, the usual one already picked. Nothing is added
   until its Add button is pressed; "Not yet" or Esc goes back with the choices kept. */
const FIN_FULL = {...FIN_LABEL, R:'Regular', RH:'Reverse holo', '1st':'1st Edition'};
const snapFinCard = it => { const p = it.pick >= 0 ? it.cands[it.pick] : null; return p && {p, c: cardOf(p.code, p.num)}; };
function snapFinAsk(){
  return snap.items.filter(it => { const x = it.include && !it.added && snapFinCard(it); return x && x.c && !snapFinKnown(it, x.c, x.p.code); });
}
function snapFinReview(){
  const ask = snapFinAsk();
  if (!ask.length) return addSnap();
  if (document.querySelector('.tourveil')) return;
  const n = snap.items.reduce((a, it) => a + (it.include && it.pick >= 0 ? snapQty(it) : 0), 0), pick = ask.map(it => it.finish);
  const w = document.createElement('div'); w.className = 'tourveil finveil';
  w.innerHTML = `<div class="tourbox finbox" role="dialog" aria-modal="true" aria-labelledby="fin-h">
    <h2 id="fin-h" tabindex="-1">Check the finish</h2>
    <p>I couldn’t tell the finish of ${ask.length === 1 ? 'this card' : 'these ' + ask.length + ' cards'} from the photo. The usual one is picked: change any that’s wrong.</p>
    <div class="finlist">${ask.map((it, i) => { const {p, c} = snapFinCard(it), s = SETS[p.code];
      return `<div class="finrow"><img src="${esc(it.url)}" alt=""><div><b id="fin-n${i}">${esc(c.name)}</b><span class="hint">${esc(s.name)} ${numLabel(s, c)}${snapQty(it) > 1 ? ' · ' + snapQty(it) + ' copies' : ''}</span>
        <div class="finopts" role="group" aria-labelledby="fin-n${i}">${finsOf(c, p.code).map(f => `<button type="button" data-finpick="${i}|${f}" aria-pressed="${f === pick[i]}">${esc(FIN_FULL[f] || f)}</button>`).join('')}</div></div></div>`; }).join('')}</div>
    <div class="tctl"><button type="button" class="btn ghost" data-finend="no">Not yet</button><button type="button" class="btn" data-finend="yes">Add ${n} to collection</button></div></div>`;
  const box = w.firstElementChild;
  const close = add => {
    w.remove(); document.removeEventListener('keydown', key, true); window.removeEventListener('hashchange', away);
    ask.forEach((it, i) => { it.finish = pick[i]; if (add || touched.has(i)){ const {p} = snapFinCard(it); it.finOk = p.code + '|' + p.num; } });
    if (add) return addSnap();
    if (view.name === 'snap'){ renderSnap(); const b = document.getElementById('snapadd'); if (b) b.focus({preventScroll:true}); }
  };
  const touched = new Set(), away = () => close(false);
  const key = e => {
    if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); close(false); return; }
    if (e.key !== 'Tab') return;
    const f = [...box.querySelectorAll('button')], a = f[0], z = f[f.length - 1], at = document.activeElement;
    if (e.shiftKey && (at === a || at.id === 'fin-h')){ e.preventDefault(); z.focus(); } else if (!e.shiftKey && at === z){ e.preventDefault(); a.focus(); }
  };
  w.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
    if (b.dataset.finend) return close(b.dataset.finend === 'yes');
    const [i, f] = b.dataset.finpick.split('|'); pick[+i] = f; touched.add(+i);
    for (const o of b.parentElement.children) o.setAttribute('aria-pressed', String(o === b));
  });
  document.body.appendChild(w); document.addEventListener('keydown', key, true); window.addEventListener('hashchange', away);
  box.querySelector('#fin-h').focus();
}
async function addSnap(){
  const todo = snap.items.filter(it => it.include && it.pick >= 0);
  let saved = 0, unclear = 0;
  for (const it of todo){
    const p = it.cands[it.pick]; bump(p.code, p.num, it.finish, snapQty(it));
    if (it.savePhoto && assets && db){
      try { await snapShoot(it, snap.cv, snap.items.indexOf(it), snap.items.length); } catch {}
      if (!it.savePhoto) unclear++;
      else try { const a = await assets.upload(it.blob); await db.doc('photos/' + p.code + '-' + p.num).set({asset:a.id, finish:it.finish, taken:new Date().toISOString()}); saved++; }
      catch (e) { status(e && e.code === 'daily_cap' ? 'A card was added, but that’s today’s photo saves. More tomorrow.' : 'A card was added, but its photo couldn’t be saved.', true); }
    }
    it.include = false; it.added = true;
  }
  const nAdd = todo.reduce((n, it) => n + snapQty(it), 0);
  snap.msg = `Added ${nAdd} card${nAdd===1?'':'s'} to your collection${saved ? `, with ${saved} photo${saved===1?'':'s'} for the 3D viewer` : ''}.${unclear ? ` ${unclear} photo${unclear===1?' didn’t show its card clearly, so it wasn’t':'s didn’t show their cards clearly, so they weren’t'} saved.` : ''}`;
  renderSnap(); renderSetList();
}
function snapSearchHtml(i, q){
  const trimmed = String(q || '').trim();
  if (trimmed.length < 2) return '';
  const hits = snapSearchCatalog(trimmed);
  if (!hits.length) return '<div class="hint" style="margin-top:4px">No cards found.</div>';
  return `<div class="snapqres">${hits.map(h => {
    const s = SETS[h.code], c = cardOf(h.code, h.num);
    return `<button type="button" data-snappick="${i}|${esc(h.code)}|${h.num}"><span>${esc(c.name)}</span><span class="sqmeta">${esc(s.name)} ${numLabel(s, c)}</span></button>`;
  }).join('')}</div>`;
}
function renderSnap(){
  const inc = snap.items.filter(it => it.include && it.pick >= 0), total = inc.reduce((n,it) => n + (itemPrice(it) || 0) * snapQty(it), 0), nInc = inc.reduce((n, it) => n + snapQty(it), 0);
  const rows = snap.items.map((it,i) => {
    const opts = it.cands.map((p,j) => { const s = SETS[p.code], c = cardOf(p.code,p.num); return `<option value="${j}" ${j===it.pick?'selected':''}>${esc(c.name)} · ${esc(s.name)} ${numLabel(s,c)}</option>`; }).join('') + `<option value="-1" ${it.pick<0?'selected':''}>Not in the app / skip</option>`;
    const p = it.pick >= 0 ? it.cands[it.pick] : null, c = p && cardOf(p.code,p.num);
    const fins = c ? finsOf(c, p.code).concat([]) : ['R','H','RH'];
    const have = p ? Object.values(have_(p.code,p.num)).reduce((a,b) => a + b, 0) : 0;
    return `<div class="snaprow ${it.include||it.added?'':'skip'}" data-snaprow="${i}">
      <img src="${esc(it.url)}" alt="">
      <div style="min-width:0">
        <div class="read">${it.byPic ? 'Matched by its picture' : 'Read as: ' + esc(it.read.name || '?') + ' ' + esc(it.read.number || '')}${it.read.setName ? ' · ' + esc(it.read.setName) : ''}${it.guess ? ' · <b style="color:var(--accent)">guess, please check</b>' : ''}${it.added ? ' · <b style="color:var(--good)">added</b>' : ''}</div>
        <p class="hint snapnoph"${snap.mode === 'add' && snapNoPh(it) ? '' : ' hidden'}>${SNAP_NOPH}</p>
        <select data-pick="${i}" aria-label="Which card is this?">${opts}</select>
        <div class="snapfind">
          <input type="search" data-snapq="${i}" value="${esc(it.q || '')}" placeholder="Wrong card? Search name or # (e.g. SWSH224, 095/196)…" aria-label="Search full catalog for this card">
          <div data-snapqbox="${i}">${snapSearchHtml(i, it.q)}</div>
        </div>
        <div class="ctrls">
          <select data-fin="${i}" aria-label="Finish"${fins.length === 1 ? ' disabled title="Only one finish exists for this card"' : ''}>${fins.map(f => `<option value="${f}" ${f===it.finish?'selected':''}>${esc(FIN_LABEL[f])}</option>`).join('')}</select>
          ${snap.mode === 'add' ? `<label class="hint"><input type="checkbox" data-inc="${i}" ${it.include?'checked':''} ${it.pick<0||it.added?'disabled':''}> Add</label><label class="hint"><input type="checkbox" data-sp="${i}" ${it.savePhoto?'checked':''}> Save photo</label><span class="snapqty" role="group" aria-label="Copies of this card"><span class="hint">Copies</span><button type="button" class="btn ghost" data-qtyd="${i}|-1" aria-label="One fewer copy" ${snapQty(it)<=1||it.added?'disabled':''}>−</button><input type="number" inputmode="numeric" min="1" max="99" data-qty="${i}" value="${snapQty(it)}" aria-label="Copies" ${it.added?'disabled':''}><button type="button" class="btn ghost" data-qtyd="${i}|1" aria-label="One more copy" ${snapQty(it)>=99||it.added?'disabled':''}>+</button></span>` : ''}
          ${p ? `<span class="hint">You have ${have}</span>` : ''}
        </div>
      </div>
      <div class="pr" data-snappr="${i}">${snapPrHtml(it)}</div>
    </div>`; }).join('');
  $('#main').innerHTML = `
    <h1>Snap a card</h1>
    <p class="sub">Take a photo of one card or a whole binder page. The site names each card, matches it to your sets and prices it. Location and camera details are stripped from the photo before anything leaves your phone.</p>
    ${dexBar('Mode', `<div class="seg" role="group" aria-label="Mode"><button data-mode="price" aria-pressed="${snap.mode==='price'}">Just price it</button><button data-mode="add" aria-pressed="${snap.mode==='add'}">Add to my collection</button></div>`)}
    <div class="drop">
      <label class="btn" for="snapfile">📷 Take or choose a photo</label>
      <input id="snapfile" type="file" accept="image/*" capture="environment">
      <span class="hint">On a phone this opens the camera. Good light, no glare, cards flat. One card in the middle of the photo, a whole binder page, or up to 24 loose cards with a little space between them.</span>
      ${snap.previewUrl ? `<div class="snapprev">
        <img src="${esc(snap.previewUrl)}" alt="Photo preview">
        <div class="snaprot">
          <button type="button" class="btn ghost" data-snaprot="-90" ${snap.status==='reading'?'disabled':''}>↺ Rotate left</button>
          <button type="button" class="btn ghost" data-snaprot="90" ${snap.status==='reading'?'disabled':''}>↻ Rotate right</button>
          <button type="button" class="btn" id="snapread" ${snap.status==='reading'?'disabled':''}>${snap.items.length ? 'Re-read cards' : 'Read cards'}</button>
        </div>
      </div>` : ''}
      ${snap.status === 'reading' ? `<span><span class="spin"></span> ${esc(snap.msg || 'Reading your cards… this can take up to a minute.')}</span>` : ''}
      ${snap.status !== 'reading' && snap.msg ? `<span class="${snap.status==='error'?'status warn':'hint'}" style="width:auto">${esc(snap.msg)}</span>` : ''}
    </div>
    ${snap.items.length ? `<h2>${snap.items.length} card${snap.items.length===1?'':'s'} found</h2><div class="tablebox">${rows}<div class="sumbar"><span id="snapsum">${snapSumHtml(nInc, total)}</span>${snap.mode==='add' ? `<button class="btn" id="snapadd" ${inc.length?'':'disabled'}>Add ${nInc} to collection</button>` : `<button class="btn ghost" data-mode="add">Add these to my collection</button>`}</div></div>` : ''}`;
  const f = $('#snapfile'); f.addEventListener('change', () => { if (f.files && f.files[0]) snapSelectFile(f.files[0]); });
}
