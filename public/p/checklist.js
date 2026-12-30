/* built by tools/pages/build.mjs from pages/checklist.js: edit that, not this file */
/* v170. core.js loads this file
   the first time the button on a set page is pressed. ckSheet() takes the cards from setPick(), the same list the page draws, so filter, search,
   rarity and sort always match the screen; ckPdf() lays them out and writes the PDF itself, on the device.
   v174:
   the letters are Fredoka, the app's own headline font, carried inside the file (public/ckfont.json, made by tools/build-ckfont.py); a sign it
   lacks (♂ ♀ ★ ◇ δ, Japanese) is drawn as a small picture.
   v175: a row has its card's type colour (public/cktypes.json, made by tools/build-cktypes.mjs), and each finish its own shape.
   v176: the first page opens with the set page's own Pikadex, drawn as shapes and text (ckDexTop), with the same numbers (ckDex). */
const CK_FL = {all: 'All cards', missing: 'Missing cards', master: 'Cards missing any finish', owned: 'Owned cards'};
const CK_BY = {num: 'by card number', phi: 'by price, high to low', plo: 'by price, low to high', rar: 'by rarity, common to rarest', value: 'by your value, high to low', own: 'owned first', miss: 'missing first, priciest first', name: 'by name, A to Z'};
const CK_FIN = f => FIN_NAME[f] || FIN_LABEL[f] || f;
const CK_RED = '#d7263d', CK_NAVY = '#1f3a7a', CK_GREY = '#55606e';
// a finish's shape and colour: no two alike in either, so they can be told apart in black and white too
const CK_MARK = {R: ['square', '#3f3f46'], H: ['star', '#c98a00'], RH: ['diamond', '#8b2fd6'], PB: ['circle', '#dc2626'], MB: ['octagon', '#a21caf'], ES: ['hexagon', '#0d9488'], FB: ['up', '#3f8f1f'], LB: ['heart', '#ec4899'], QB: ['down', '#2563eb'], DB: ['drop', '#7c4a1e'], TR: ['plus', '#ea580c'], '1st': ['pentagon', '#b91c1c']};
const ckMark = f => CK_MARK[f] || ['square', CK_NAVY];
// a row's tint by its card's type; Trainers and what isn't known stay white
const CK_TINT = {G: '#d5ecc2', R: '#fbd0bc', W: '#c9e4f8', L: '#fdf0a6', P: '#e6d3f1', F: '#ecd0b0', D: '#c3c8d2', M: '#dde4e8', N: '#e3d694', Y: '#fbd3e6', C: '#f0ece2'};
// shapes in a box of 1 by 1, y up: corners, or [three points] for a curve
const ckPoly = (n, turn, r = .54, cy = .5) => [...Array(n)].map((_, i) => { const a = (turn + i * 360 / n) * Math.PI / 180; return [.5 + r * Math.cos(a), cy + r * Math.sin(a)]; });
const CK_SHAPE = {square: [[.05, .05], [.95, .05], [.95, .95], [.05, .95]], diamond: ckPoly(4, 90, .6), hexagon: ckPoly(6, 90, .56), octagon: ckPoly(8, 22.5, .54), pentagon: ckPoly(5, 90, .58, .46),
  up: [[-.06, .04], [1.06, .04], [.5, 1.04]], down: [[-.06, .96], [1.06, .96], [.5, -.04]], star: ckPoly(5, 90, .66, .45).flatMap((p, i) => [p, ckPoly(5, 126, .36, .45)[i]]),
  plus: [[.28, 0], [.72, 0], [.72, .28], [1, .28], [1, .72], [.72, .72], [.72, 1], [.28, 1], [.28, .72], [0, .72], [0, .28], [.28, .28]],
  circle: [[1, .5], [[1, .776], [.776, 1], [.5, 1]], [[.224, 1], [0, .776], [0, .5]], [[0, .224], [.224, 0], [.5, 0]], [[.776, 0], [1, .224], [1, .5]]],
  heart: [[.5, -.02], [[.1, .3], [-.06, .5], [-.06, .7]], [[-.06, 1.08], [.4, 1.12], [.5, .78]], [[.6, 1.12], [1.06, 1.08], [1.06, .7]], [[1.06, .5], [.9, .3], [.5, -.02]]],
  drop: [[.5, 1.1], [[.62, .82], [.94, .62], [.94, .38]], [[.94, .12], [.74, -.04], [.5, -.04]], [[.26, -.04], [.06, .12], [.06, .38]], [[.06, .62], [.38, .82], [.5, 1.1]]]};
let ckTyP = null, ckUrl = '', ckF = null, ckFP = null;
const ckFont = () => ckFP || (ckFP = fetch('/ckfont.json?v=' + DATA_V.ckfont, {credentials: 'same-origin'}).then(r => { if (!r.ok) throw new Error('ckfont ' + r.status); return r.json(); }).then(j => { ckF = j; }, e => { ckFP = null; throw e; }));
const ckTypes = () => ckTyP || (ckTyP = fetch('/cktypes.json?v=' + DATA_V.cktypes, {credentials: 'same-origin'}).then(r => { if (!r.ok) throw new Error('cktypes ' + r.status); return r.json(); }).then(j => j.sets, e => { ckTyP = null; throw e; }));
// "GGR|1001:P" -> {1: 'G', 2: 'G', 3: 'R', 1001: 'P'}
function ckTypeOf(t){ const o = {}; for (const run of String(t || '').split('|')){ const m = /^(?:(\d+):)?(.*)$/.exec(run); [...m[2]].forEach((x, i) => { if (x !== '.') o[(+m[1] || 1) + i] = x; }); } return o; }

/* ---------- what goes on the paper ---------- */
// a card's price for each of its boxes, in their order: "$0.15", "$0.15 / 0.20", and from three on "$0.15–4.20", lowest to highest
function ckPrice(c, fins, cad){ const n = v => NF2.format(cad ? v * FXR : v), v = fins.map(f => priceOf(c, f)), has = v.filter(x => x != null); if (!has.length) return '–';
  if (v.length < 3) return '$' + v.map(x => x == null ? '–' : n(x)).join(' / '); const lo = n(Math.min(...has)), hi = n(Math.max(...has)); return '$' + (lo === hi ? lo : lo + '–' + hi); }
// where the prices come from and their day, as the card page says it (viewer's src in core.js): the newest day, and how many cards have an older one
function ckPriced(cards, cad){ const at = {}; for (const [k, c] of cards){ if (!finsOf(c, k).some(f => priceOf(c, f) != null)) continue;
    const t = c.pd ? 'TCGplayer, ' + fmtDay(c.pd) + ' ' + c.pd.slice(0, 4) : SETS[k].cur === 'USD' ? 'TCGplayer, 11 Dec 2026' : 'PriceCharting, 29 Nov 2026', d = c.pd || (SETS[k].cur === 'USD' ? '2026-12-11' : '2026-11-29'); (at[d] = at[d] || {t, n: 0}).n++; }
  const days = Object.keys(at).sort().reverse(); if (!days.length) return 'No prices yet'; const old = days.slice(1).reduce((n, d) => n + at[d].n, 0);
  return `Prices in ${cad ? 'CA$' : 'US$'}: ${at[days[0]].t}${old ? ` (${old} older)` : ''}`; }
// what the set page's Pikadex says (dexRows, dexCost, dxInfo, dxChase and dxGroups in core.js), for the paper's currency
function ckDex(code, H, cad){
  const s = SETS[code], st = stats(code, H), inf = setInfoMemo[code] || {}, none = !s.cards.some(c => topPrice(c, code) > 0), $$ = v => hideVals ? '$ ••' : none || v == null ? '–' : '$' + NF2.format(cad ? v * FXR : v), own = c => Object.values(H(code, c.num)).some(v => v > 0);
  const day = /^(\d{4})-/.exec(inf.released || ''), g = dxGroups(s, code, cad), series = (inf.series || eraOf(code) || '').replace(/[^\u0020-\u024f’–—]/g, '').trim();
  return {bars: s.partial ? [] : [['Main set', st.main, st.nmain], ['Full set + secret rares', st.full, st.nfull], ['Master set, every finish', st.master, st.nmaster]],
    info: [day && ['Released', fmtDay(inf.released.slice(0, 10)) + ' ' + day[1]], series && ['Series', series], !s.partial && ['Cards', `${st.nmain} + ${st.nfull - st.nmain} secret`], ['Set value', $$(setValue(code))]].filter(Boolean),
    cost: s.partial ? null : {left: $$(st.costFull), go: st.nfull - st.full, master: $$(st.costMaster)}, own: $$(st.value),
    none, chase: none ? [] : s.cards.slice().sort((a, b) => topPrice(b, code) - topPrice(a, code)).slice(0, 3).map(c => ({num: c.num, name: c.name, no: numLabel(s, c), price: topPrice(c, code) ? $$(topPrice(c, code)) : '–', got: own(c)})),
    rarT: g.title, rar: none && g.title !== 'Rarity' ? [] : g.groups.map(([n, cs]) => [/^[A-Z]+(_[A-Z]+)+$/.test(n) ? n.split('_').map(w => w[0] + w.slice(1).toLowerCase()).join(' ') : n, cs.filter(own).length, cs.length])}; }
function ckSheet(code, types, cur = 'CAD'){ const cad = cur === 'CAD' && FXR > 0;
  const s = SETS[code], virt = PAGE === 'packs', H = virt ? vbHave : have, fl = prefs.setView === 'binder' ? 'all' : filter, by = prefs.cardSort || 'num';
  const shown = [], part = k => { const ty = ckTypeOf(types && types[k]);
    return setPick(k, H, fl).map(c => { const h = H(k, c.num), fins = finsWithOwned(c, k, h); shown.push([k, c]); return {no: numLabel(SETS[k], c), name: c.name, type: ty[c.num] || '', price: hideVals ? '' : ckPrice(c, fins, cad), fins: fins.map(f => [f, cnt(h, f) > 0])}; }); };
  const sub = JOINED[code] && SETS[JOINED[code]] ? JOINED[code] : '', parts = [{rows: part(code)}, ...(sub ? [{head: 'Classic Collection', rows: part(sub)}] : [])].filter(p => p.rows.length);
  const rar = rarPick && rarPick.code === code && prefs.setView !== 'binder' ? rarPick.key : '';
  const view = [(virt ? 'Virtual: ' : '') + CK_FL[fl], rar && rar + ' only', cardq.trim() && 'matching “' + cardq.trim() + '”', (virt && by === 'value' ? 'by virtual value, high to low' : CK_BY[by] || CK_BY.num)].filter(Boolean).join(', ');
  const used = new Set(parts.flatMap(p => p.rows.flatMap(r => r.fins.map(x => x[0]))));
  const d = new Date(), file = s.name.normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || code.replace(/[^A-Za-z0-9]+/g, '-');
  return {name: s.name, dex: ckDex(code, H, cad), priced: hideVals ? '' : ckPriced(shown, cad), code: code.replace(/^t\./, ''), view, parts, n: parts.reduce((n, p) => n + p.rows.length, 0), keys: Object.keys(FIN_LABEL).filter(f => used.has(f)).map(f => [f, CK_FIN(f)]),
    date: d.getDate() + ' ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()] + ' ' + d.getFullYear(), file: file + '-checklist.pdf'};
}

/* ---------- the PDF ---------- */
function ckChar(ch, b){   // [byte, width in thousandths of the size], or null for a sign the font lacks
  const i = ckF.chars.indexOf(ch), w = i < 0 || ch === '\0' ? 0 : ckF[b ? 'b' : 'r'].w[i]; return w ? [i + 32, w] : null; }
// pieces of a text: {t: bytes as a string, w} for letters, {g: signs, w} for a picture
function ckRuns(text, b, glyph){
  const out = []; for (const ch of String(text).normalize('NFC')){ let c = ckChar(ch, b); const last = out[out.length - 1];
    if (!c && !glyph) c = ckChar('?', b);
    if (c){ if (last && last.t != null){ last.t += String.fromCharCode(c[0]); last.w += c[1]; } else out.push({t: String.fromCharCode(c[0]), w: c[1]}); }
    else if (last && last.g) last.g += ch; else out.push({g: ch}); }
  for (const r of out) if (r.g){ const im = glyph(r.g); r.im = im; r.w = im.em * 1000; } return out; }
const ckWide = runs => runs.reduce((n, r) => n + r.w, 0) / 1000;
/* sheet: what ckSheet() gives. art.glyph(signs) -> {id, w, h, gray, em} draws signs the letters lack; art.symbol = {w, h, rgb} the set's symbol, art.chase = the chase cards' pictures ({w, h, jpg} or null), or
   nothing: then its letters in a black box. Sizes are in points (72 to an inch) on US Letter, the paper sold in Canada. */
async function ckPdf(sheet, art = {}){
  const W = 612, HT = 792, M = 34, GAP = 20, RH = 13, FS = 8.8, BOX = 8.2, CW = (W - M * 2 - GAP) / 2, BOTTOM = HT - 38, F = n => +n.toFixed(2);
  const pages = [], imgs = new Map(); let pg = null, y = 0;
  const ink = (c, how = 'rg') => op([1, 3, 5].map(i => F(parseInt(c.slice(i, i + 2), 16) / 255)).join(' ') + ' ' + how), rect = (x, yy, w, h, c) => { ink(c); op(`${F(x)} ${F(HT - yy - h)} ${F(w)} ${F(h)} re f 0 g`); };
  const imgOf = im => { if (!imgs.has(im)) imgs.set(im, 'I' + (imgs.size + 1)); return imgs.get(im); };
  const op = t => pg.push(t), pic = (im, x, yy, w, h, gs = 'G1') => op(`q /${gs} gs ${F(w)} 0 0 ${F(h)} ${F(x)} ${F(HT - yy - h)} cm /${imgOf(im)} Do Q`);
  const flips = new Map(), flip = im => { if (!flips.has(im)) flips.set(im, {...im, gray: im.gray.map(v => 255 - v)}); return flips.get(im); }, pale = c => c && parseInt(c.slice(3, 5), 16) > 160;   // a sign in white, for the dark screens
  // text at x, baseline yy; squeezed down to 78% to fit max, then cut with …; right: x is where it ends. Gives back its width
  const text = (t, x, yy, size, {b = 0, max = 0, right = false, c = ''} = {}) => {
    let runs = ckRuns(t, b, art.glyph), w = ckWide(runs) * size, z = 1;
    if (max && w > max){ z = Math.max(.78, max / w); if (w * z > max + .01){ let s = [...t]; while (s.length > 1 && ckWide(runs = ckRuns(s.join('').trim() + '…', b, art.glyph)) * size * z > max) s.pop(); w = ckWide(runs) * size; } }
    w *= z; let at = right ? x - w : x; if (c) ink(c);
    for (const r of runs){ const rw = r.w / 1000 * size * z; if (r.t != null) op(`BT /F${b + 1} ${F(size)} Tf ${F(z * 100)} Tz ${F(at)} ${F(HT - yy)} Td (${r.t.replace(/[\\()]/g, '\\$&')}) Tj ET`); else pic(pale(c) ? flip(r.im) : r.im, at, yy - size * .95, rw, size * 1.25, pale(c) ? 'G2' : 'G1'); at += rw; }
    if (c) op('0 g'); return w; };
  // a finish's shape, with a heavy black tick over it when owned: the rows without black are the ones to find
  const box = (x, yy, on, f) => { const [shape, c] = ckMark(f), X = v => F(x + v * BOX), Y = v => F(HT - yy - 1.2 + v * BOX); ink('#ffffff'); ink(c, 'RG');
    op('1 w 1 j ' + CK_SHAPE[shape].map((p, i) => Array.isArray(p[0]) ? p.map(q => X(q[0]) + ' ' + Y(q[1])).join(' ') + ' c' : X(p[0]) + ' ' + Y(p[1]) + (i ? ' l' : ' m')).join(' ') + ' h B 0 j 0 g');
    if (on) op(`0 G 2 w 1 J 1 j ${X(.08)} ${Y(.52)} m ${X(.4)} ${Y(.16)} l ${X(1.02)} ${Y(1.02)} l S 0 J 0 j`); op('0 G'); };
  // what each shape means, on every page; the first also says what a tick is and how the prices are listed
  const key = full => { let x = M; const put = (w, draw) => { if (x > M && x + w > W - M){ x = M; y += 12.5; } draw(x); x += w + 11; }, wide = t => ckWide(ckRuns(t, 0)) * 7.8;
    if (full) put(BOX + 4 + wide('have it'), a => { box(a, y, true, 'R'); text('have it', a + BOX + 4, y, 7.8); });
    for (const [f, name] of sheet.keys) put(BOX + 4 + wide(name), a => { box(a, y, false, f); text(name, a + BOX + 4, y, 7.8); });
    const most = full && sheet.priced && sheet.parts.some(p => p.rows.some(r => r.price !== '–')) ? Math.max(...sheet.parts.flatMap(p => p.rows.map(r => r.fins.length))) : 0;
    const say = most > 2 ? 'two prices: in the order of the shapes; three or more: lowest to highest' : most > 1 ? 'two prices: in the order of the shapes' : ''; if (say) put(wide(say), a => text(say, a, y, 7.8, {c: CK_GREY}));
    y += 6; ink(CK_NAVY, 'RG'); op(`.8 w ${M} ${F(HT - y)} m ${W - M} ${F(HT - y)} l S 0 G`); y += 3; };
  // ---- the Pikadex: a rounded box's path, a lens, a light, a lit screen with its title
  const WHITE = '#ffffff', DIM = '#a9cfe6', CYAN = '#5ee7ff', MINT = '#39f3b0';
  const round = (x, yy, w, h, rad) => { const k = rad * .4477, t = HT - yy, b = t - h, R = x + w, n = (...a) => a.map(F).join(' ');
    return `${n(x + rad, t)} m ${n(R - rad, t)} l ${n(R - k, t, R, t - k, R, t - rad)} c ${n(R, b + rad)} l ${n(R, b + k, R - k, b, R - rad, b)} c ${n(x + rad, b)} l ${n(x + k, b, x, b + k, x, b + rad)} c ${n(x, t - rad)} l ${n(x, t - k, x + k, t, x + rad, t)} c h`; };
  const fill = (path, c) => { ink(c); op(path + ' f 0 g'); }, glow = (path, name) => op(`q ${path} W n /${name} sh Q`), line = (path, c, w) => { ink(c, 'RG'); op(`${w} w ${path} S 0 G`); };
  const disc = (cx, cy, rad, c) => fill(round(cx - rad, cy - rad, rad * 2, rad * 2, rad), c);
  const lens = (cx, cy, rad) => { disc(cx, cy, rad, '#f4f7fb'); disc(cx, cy, rad * .86, '#0a1430'); disc(cx, cy, rad * .7, '#1277d8'); disc(cx, cy, rad * .42, '#0b2f7a'); disc(cx, cy, rad * .17, '#bff1ff'); disc(cx - rad * .32, cy - rad * .36, rad * .16, WHITE); };
  const lights = (x, cy, rad, gap) => ['#ff3b4f', '#ffcf3a', '#39e070'].forEach((c, i) => { disc(x + i * gap, cy, rad + .9, '#5c0a18'); disc(x + i * gap, cy, rad, c); disc(x + i * gap - rad * .3, cy - rad * .3, rad * .32, WHITE); });
  const screen = (x, yy, w, h, title) => { const p = round(x, yy, w, h, 5); fill(round(x - 1.6, yy - 1.6, w + 3.2, h + 3.2, 6.4), '#6d0c1d'); glow(p, 'S2'); line(p, '#2a74ff', 1.2);
    ink('#8fd8ff', 'RG'); for (const [cx, cy, sx, sy] of [[x + 3, yy + 3, 1, 1], [x + w - 3, yy + 3, -1, 1], [x + 3, yy + h - 3, 1, -1], [x + w - 3, yy + h - 3, -1, -1]]) op(`.7 w ${F(cx + sx * 5)} ${F(HT - cy)} m ${F(cx)} ${F(HT - cy)} l ${F(cx)} ${F(HT - cy - sy * 5)} l S`); op('0 G');
    if (title){ disc(x + 9, yy + 8.6, 1.5, CYAN); text(title.toUpperCase(), x + 13.5, yy + 11, 6.8, {b: 1, c: CYAN}); } };
  const meter = (x, yy, w, h, got, n) => { fill(round(x, yy, w, h, h / 2), '#24405c'); const p = n ? got / n : 0; if (p > 0) fill(round(x, yy, Math.max(h, w * p), h, h / 2), MINT); };
  const wrap = (t, size, max) => { const out = ['']; for (const w of t.split(' ')){ const s = (out[out.length - 1] + ' ' + w).trim(); if (out.length < 2 && ckWide(ckRuns(s, 0, art.glyph)) * size > max && out[0]) out.push(w); else out[out.length - 1] = s; } return out; };
  // the set page's Pikadex, 176 points tall: the lid with the set and its progress, the hinge, and the half with cost, chase cards, set info and rarities
  const DEX = 176, ckDexTop = Y0 => { const d = sheet.dex, L = M, LW = 214, HX = L + LW, RX = HX + 9, RW = W - M - RX, r0 = Y0 + 8, n = (...a) => a.map(F).join(' ');
    fill(round(L, Y0 + 2.5, LW, DEX, 9), '#8f1024'); glow(round(L, Y0, LW, DEX, 9), 'S1'); line(round(L + 2.5, Y0 + 2.5, LW - 5, DEX - 5, 7), '#f4808e', .5);
    const cut = L => { const t = HT - r0, b = HT - Y0 - DEX - L, e = RX + RW; return `${n(RX, t - L)} m ${n(RX + RW * .52, t - L)} l ${n(RX + RW * .62, t - 7 - L)} l ${n(e - 8, t - 7 - L)} l ${n(e - 3.6, t - 7 - L, e, t - 10.6 - L, e, t - 15 - L)} c ${n(e, b + 9)} l ${n(e, b + 4, e - 4, b, e - 9, b)} c ${n(RX, b)} l h`; };
    fill(cut(2.5), '#8f1024'); glow(cut(0), 'S1');
    fill(round(HX, Y0 + 7, 9, DEX - 10, 3), '#6b7280'); fill(round(HX + 2.4, Y0 + 7, 2.6, DEX - 10, 1.2), '#d5dae2'); for (const v of [.25, .78]) disc(HX + 4.5, Y0 + DEX * v, 1.7, '#374151');
    lens(L + 20, Y0 + 18, 12.5); lights(L + 41, Y0 + 18, 3, 11); text('PIKADEX PRO', L + LW - 9, Y0 + 20.5, 7.2, {b: 1, right: true, c: '#ffd9de'});
    text('Set checklist', RX + 8, r0 + 13, 9.4, {b: 1, c: WHITE}); text('printed ' + sheet.date, RX + 8 + ckWide(ckRuns('Set checklist', 1)) * 9.4 + 7, r0 + 13, 9.4, {c: WHITE});
    // the set
    let x = L + 7, w = LW - 14, t = Y0 + 35; screen(x, t, w, 66); fill(round(x + 7, t + 9, 32, 32, 4), WHITE);
    if (art.symbol){ const k = Math.min(26 / art.symbol.w, 26 / art.symbol.h); pic(art.symbol, x + 23 - art.symbol.w * k / 2, t + 25 - art.symbol.h * k / 2, art.symbol.w * k, art.symbol.h * k); }
    else { const c = sheet.code.slice(0, 5).toUpperCase(), cw = Math.min(28, ckWide(ckRuns(c, 1)) * 11); text(c, x + 23 - cw / 2, t + 29, 11, {b: 1, max: 28, c: CK_NAVY}); }
    const tx = x + 46, tw = w - 53, lines = wrap(sheet.view, 7.9, tw); text(sheet.name, tx, t + 18, ckWide(ckRuns(sheet.name, 1)) * 14 * .78 > tw ? 11.2 : 14, {b: 1, max: tw, c: WHITE}); lines.forEach((l, i) => text(l, tx, t + 29 + i * 9, 7.9, {max: tw, c: '#d8f3ff'}));
    text(`${sheet.n} card${sheet.n === 1 ? '' : 's'}`, tx, t + 29 + lines.length * 9, 7.9, {b: 1, max: tw, c: MINT}); if (sheet.priced) text(sheet.priced, x + 8, t + 59.5, 7.5, {max: w - 16, c: DIM});
    // how complete it is
    t += 71; screen(x, t, w, 63, d.bars.length ? '' : 'Progress'); if (!d.bars.length) text('Only part of this set is listed so far.', x + 9, t + 26, 7.9, {max: w - 18, c: '#d8f3ff'});
    d.bars.forEach(([name, got, of], i) => { const yy = t + 5 + i * 18.6; text(name, x + 8, yy + 7.6, 7.4, {c: DIM}); text(Math.round(of ? got / of * 100 : 0) + '%', x + w - 8, yy + 8, 9.6, {b: 1, right: true, c: WHITE}); meter(x + 8, yy + 11, w - 58, 3.4, got, of); text(`${got} / ${of}`, x + w - 8, yy + 15.6, 6.7, {right: true, c: '#d8f3ff'}); });
    // cost, chase cards, set info
    x = RX + 7; t = r0 + 20; const all = RW - 14, cw = 84, iw = 94, hw = all - cw - iw - 12, h = 82;
    screen(x, t, cw, h, d.cost ? 'Cost to finish' : 'Your cards'); const kv = (k, v, yy) => { text(k, x + 7, yy, 6.4, {max: cw - 14, c: DIM}); text(v, x + 7, yy + 8.6, 8.2, {b: 1, max: cw - 14, c: WHITE}); };
    if (d.cost){ text(d.cost.left, x + 7, t + 25, 12.4, {b: 1, max: cw - 14, c: '#9ffbe0'}); text(`full set (${d.cost.go} to go)`, x + 7, t + 34, 6.7, {max: cw - 14, c: '#d8f3ff'}); kv('Master set', d.cost.master, t + 46); kv('You own', d.own, t + 65); } else kv('You own', d.own, t + 26);
    x += cw + 6; screen(x, t, hw, h, 'Chase cards');
    if (d.none) text('No prices yet', x + 7, t + 25, 7.5, {c: DIM});
    d.chase.forEach((c, i) => { const yy = t + 15.5 + i * 20.6, im = (art.chase || [])[i], px = x + 7 + (im ? 14 : 0); if (im){ fill(round(x + 7, yy, 11.6, 16.2, 1), WHITE); pic(im, x + 7, yy, 11.6, 16.2); } else fill(round(x + 3.6, yy + 5, 1.6, 6, .8), CYAN);
      text(c.name, px, yy + 7, 7.3, {b: 1, max: x + hw - 6 - px, c: WHITE}); text(c.no, px, yy + 15, 6.7, {c: DIM}); const pw = text(c.price, x + hw - 7, yy + 15, 7.5, {b: 1, right: true, c: '#9ffbe0'});
      if (c.got){ const a = x + hw - 7 - pw - 9, b = HT - yy - 15; ink(MINT, 'RG'); op(`1.3 w 1 J 1 j ${F(a)} ${F(b + 2.6)} m ${F(a + 2)} ${F(b + .4)} l ${F(a + 5.4)} ${F(b + 5)} l S 0 J 0 j 0 G`); } });
    x += hw + 6; screen(x, t, iw, h, 'Set info'); d.info.forEach(([k, v], i) => { text(k, x + 7, t + 21 + i * 15.2, 6.4, {c: DIM}); text(v, x + 7, t + 28.4 + i * 15.2, 7.5, {b: 1, max: iw - 14, c: WHITE}); });
    // rarities, down each column
    x = RX + 7; t += h + 5; screen(x, t, all, Y0 + DEX - 7 - t, d.rarT); if (!d.rar.length) text('No rarity list or prices for this set yet', x + 7, t + 25, 7.5, {c: DIM}); const cols = Math.max(3, Math.ceil(d.rar.length / 4)), per = Math.max(1, Math.ceil(d.rar.length / cols)), cc = (all - 14) / cols;
    d.rar.forEach(([name, got, of], i) => { const a = x + 7 + Math.floor(i / per) * cc, yy = t + 21.5 + (i % per) * 9.4, mw = cols > 3 ? 0 : 14, num = `${got}/${of}`; text(cols > 3 || name.length > 18 ? name.replace('Illustration', 'Illus.') : name, a, yy, 7, {max: cc - mw - 34, c: '#d8f3ff'}); if (mw) meter(a + cc - mw - 31, yy - 4.2, mw, 3, got, of); text(num, a + cc - 8, yy, 7, {b: 1, right: true, c: got === of ? MINT : WHITE}); });
  };
  const newPage = () => { pages.push(pg = []); op('0 g 0 G'); const top = 26; if (pages.length === 1){ ckDexTop(top); y = top + DEX + 14; key(true); return; }
    fill(round(M, top + 1.6, W - M * 2, 21, 6), '#8f1024'); fill(round(M, top, W - M * 2, 21, 6), '#d92d46'); lens(M + 13, top + 10.5, 7.6); lights(M + 27, top + 10.5, 1.9, 7);
    const w = text(sheet.name, M + 50, top + 14, 10.4, {b: 1, max: 230, c: WHITE}), dw = text(sheet.date, W - M - 9, top + 14, 8.6, {b: 1, right: true, c: WHITE}); text(sheet.view, M + 60 + w, top + 14, 8.6, {max: W - M * 2 - w - dw - 80, c: '#ffe3e7'}); y = top + 35; key(false); };
  newPage();
  for (const p of sheet.parts){
    const boxes = r => r.fins.length * (BOX + 4), noW = Math.max(...p.rows.map(r => ckWide(ckRuns(r.no, 0, art.glyph)))) * 8 + 6, prW = sheet.priced && p.rows.some(r => r.price !== '–') ? Math.max(...p.rows.map(r => ckWide(ckRuns(r.price, 0)))) * 7.6 + 7 : 0;
    if (p.head){ if (y + 24 + RH * Math.min(6, Math.ceil(p.rows.length / 2)) > BOTTOM) newPage(); else y += 6; text(p.head, M, y + 11, 11, {b: 1, c: CK_NAVY}); y += 17; }
    for (let i = 0; i < p.rows.length;){
      let cap = Math.floor((BOTTOM - y) / RH); if (cap < 1){ newPage(); continue; }
      const left = p.rows.length - i, per = left <= cap * 2 ? Math.ceil(left / 2) : cap, boxW = Math.max(...p.rows.slice(i, i + per * 2).map(boxes));   // down the first column, then the second; the last page's are even
      for (let col = 0; col < 2; col++) for (let k = 0; k < per && i < p.rows.length; k++, i++){
        const r = p.rows[i], x0 = M + col * (CW + GAP), end = x0 + CW, yy = y + k * RH + 9.4; let x = x0 + 4; if (CK_TINT[r.type]) rect(x0, yy - 9, CW, RH - .8, CK_TINT[r.type]);
        for (const [f, on] of r.fins){ box(x, yy, on, f); x += BOX + 4; }
        text(r.no, x0 + boxW + 6, yy, 8); if (prW) text(r.price, end - 3, yy, 7.6, {right: true});
        const kw = prW + 3, nx = x0 + boxW + 6 + noW;
        text(r.name, nx, yy, ckWide(ckRuns(r.name, 0, art.glyph)) * FS * .78 > end - kw - nx ? 6.9 : FS, {max: end - kw - nx}); }
      y += per * RH; if (i < p.rows.length) newPage(); }
  }
  pages.forEach((q, i) => { pg = q; text(`page ${i + 1} of ${pages.length}`, W - M, HT - 22, 7.5, {right: true}); });
  // the file: numbered objects, then where each one starts
  const bytes = t => { const a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a; }, zip = typeof CompressionStream === 'function';
  const small = async a => zip ? new Uint8Array(await new Response(new Blob([a]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()) : a;   // an older phone just makes a larger file
  const objs = [], add = o => objs.push(o), stream = async (dict, a) => { const z = await small(a); return [bytes(`<<${dict}${zip ? '/Filter/FlateDecode' : ''}/Length ${z.length}>>stream\n`), z, bytes('\nendstream')]; };
  const title = '<FEFF' + [...`${sheet.name} checklist`].flatMap(c => c.split('')).map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join('') + '>', first = 10 + imgs.size;
  add(['<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</DisplayDocTitle true/PrintScaling/None>>>>']); add([`<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => first + i * 2 + ' 0 R').join(' ')}]>>`]);
  for (const [i, f] of ['Regular', 'Bold'].entries()) add([`<</Type/Font/Subtype/TrueType/BaseFont/Fredoka-${f}/Encoding/WinAnsiEncoding/FirstChar 32/LastChar 255/Widths[${ckF[i ? 'b' : 'r'].w.join(' ')}]/FontDescriptor ${6 + i * 2} 0 R>>`]); add([`<</Title${title}/Producer(Pikadex)>>`]);
  for (const [i, f] of ['Regular', 'Bold'].entries()){ const o = ckF[i ? 'b' : 'r'], t = bytes(atob(o.ttf));   // the letters themselves
    add([`<</Type/FontDescriptor/FontName/Fredoka-${f}/Flags 32/FontBBox[${o.box.join(' ')}]/ItalicAngle 0/Ascent ${o.up}/Descent ${o.down}/CapHeight 700/StemV ${i ? 140 : 80}/FontFile2 ${7 + i * 2} 0 R>>`]); add(await stream(`/Length1 ${t.length}`, t)); }
  for (const im of imgs.keys()) if (im.jpg) add([bytes(`<</Type/XObject/Subtype/Image/Width ${im.w}/Height ${im.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${im.jpg.length}>>stream\n`), im.jpg, bytes('\nendstream')]); else add(await stream(`/Type/XObject/Subtype/Image/Width ${im.w}/Height ${im.h}/ColorSpace/Device${im.rgb ? 'RGB' : 'Gray'}/BitsPerComponent 8`, im.rgb || im.gray));
  const shade = (a, b, c0, c1) => { const c = h => [1, 3, 5].map(i => F(parseInt(h.slice(i, i + 2), 16) / 255)).join(' '); return `<</ShadingType 2/ColorSpace/DeviceRGB/Coords[${a.map((v, i) => i % 2 ? HT - v : v).join(' ')} ${b.map((v, i) => i % 2 ? HT - v : v).join(' ')}]/Function<</FunctionType 2/Domain[0 1]/C0[${c(c0)}]/C1[${c(c1)}]/N 1>>/Extend[true true]>>`; };
  const res = `<</Shading<</S1 ${shade([0, 26], [0, 202], '#ee4058', '#bd1631')}/S2 ${shade([0, 50], [0, 205], '#0e3a5e', '#130f36')}>>/ExtGState<</G1<</BM/Multiply>>/G2<</BM/Screen>>>>/Font<</F1 3 0 R/F2 4 0 R>>/XObject<<${[...imgs.values()].map((n, i) => `/${n} ${10 + i} 0 R`).join('')}>>>>`;
  for (let i = 0; i < pages.length; i++){ add([`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${HT}]/Resources${res}/Contents ${first + i * 2 + 1} 0 R>>`]); add(await stream('', bytes(pages[i].join('\n')))); }
  const out = [], at = []; let len = 0; const push = a => { a = typeof a === 'string' ? bytes(a) : a; out.push(a); len += a.length; };
  push('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'); objs.forEach((o, i) => { at.push(len); push(`${i + 1} 0 obj\n`); o.forEach(push); push('\nendobj\n'); });
  const x = len; push(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${objs.length + 1}/Root 1 0 R/Info 5 0 R>>\nstartxref\n${x}\n%%EOF`);
  const all = new Uint8Array(len); let o = 0; for (const a of out){ all.set(a, o); o += a.length; } return {bytes: all, pages: pages.length};
}

/* ---------- pictures for the PDF: signs in greys, the set's symbol in its colours ---------- */
function ckRgb(cv){ const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, a = new Uint8Array(cv.width * cv.height * 3); for (let i = 0, j = 0; i < d.length; i += 4){ a[j++] = d[i]; a[j++] = d[i + 1]; a[j++] = d[i + 2]; } return {w: cv.width, h: cv.height, rgb: a}; }
function ckGray(cv){ const x = cv.getContext('2d'), d = x.getImageData(0, 0, cv.width, cv.height).data, g = new Uint8Array(cv.width * cv.height); for (let i = 0; i < g.length; i++) g[i] = Math.round(d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11); return {w: cv.width, h: cv.height, gray: g}; }
const ckCanvas = (w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d', {willReadFrequently: true}); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#000'; return [cv, x]; };
const ckSigns = new Map();
function ckGlyph(t){ if (ckSigns.has(t)) return ckSigns.get(t); const E = 64, font = E + 'px Arial, Helvetica, "Segoe UI Symbol", "Apple Symbols", sans-serif', s = [...t].map(c => /[\u2600-\u27bf]/.test(c) ? c + '\ufe0e' : c).join('');   // FE0E: the plain sign, not the emoji
  const m = ckCanvas(1, 1)[1]; m.font = font; const w = Math.max(1, Math.ceil(m.measureText(s).width)), [cv, x] = ckCanvas(w, E * 1.25); x.font = font; x.textBaseline = 'alphabetic'; x.fillText(s, 0, E * .95);
  const o = {...ckGray(cv), em: w / E}; ckSigns.set(t, o); return o; }
async function ckSymbol(code){
  try { await catLoad(); const e = CAT.byK[code] || CAT.byId[code.replace(/^t\./, '')]; if (!e || e.s == null) return {text: (e && e.a) || code.replace(/^t\./, '')};
    const im = new Image(); im.src = '/symbols.webp?v=' + DATA_V.symbols; await im.decode(); const cw = im.naturalWidth / CAT.cols, ch = im.naturalHeight / CAT.rows, [cv, x] = ckCanvas(Math.round(cw), Math.round(ch));
    x.drawImage(im, e.s % CAT.cols * cw, Math.floor(e.s / CAT.cols) * ch, cw, ch, 0, 0, cv.width, cv.height); return {pic: ckRgb(cv)}; } catch { return {text: code.replace(/^t\./, '')}; }
}

// the chase cards' own pictures, small; one that doesn't come within 4 s is left out
const ckArt = (code, num) => Promise.race([new Promise(r => setTimeout(r, 4000, null)), (async () => { const im = new Image(); im.src = `/art/${encodeURIComponent(code)}/${num}?s=small&v=3`; await im.decode();
  const [cv, x] = ckCanvas(132, 184); x.drawImage(im, 0, 0, 132, 184); const b = await new Promise(r => cv.toBlob(r, 'image/jpeg', .82)); return {w: 132, h: 184, jpg: new Uint8Array(await b.arrayBuffer())}; })().catch(() => null)]);

/* ---------- the window ---------- */
// the ticks need the saved counts: a press before they arrive waits for them, and after 15 s prints without ticks and says so
const ckOwned = async () => { const ok = () => PAGE === 'packs' ? vbLoaded : ownedReady; for (let i = 0; i < 150 && !ok(); i++) await new Promise(r => setTimeout(r, 100)); return ok(); };
async function ckMake(code, cur){
  const noTicks = !await ckOwned();
  const [types, sym] = await Promise.all([ckTypes().catch(() => null), ckSymbol(code), ckFont()]), sheet = ckSheet(code, types, cur); if (sym.text) sheet.code = sym.text;
  return {sheet, noTicks, noTypes: !types, noCad: !hideVals && cur === 'CAD' && !(FXR > 0), ...(sheet.n ? await ckPdf(sheet, {glyph: ckGlyph, symbol: sym.pic, chase: await Promise.all(sheet.dex.chase.map(c => ckArt(code, c.num)))}) : {pages: 0})};
}
function ckOpen(code){
  if (document.querySelector('.ws-veil')) return; const was = document.activeElement, w = document.createElement('div'); w.className = 'ws-veil';
  const shell = h => { w.innerHTML = `<div class="ws-box tile" role="dialog" aria-modal="true" aria-labelledby="ck-h"><button type="button" class="ws-x" data-ck="close" aria-label="Close">✕</button><h2 id="ck-h">Print checklist</h2><div aria-live="polite">${h}</div></div>`; };
  const close = () => { w.remove(); document.documentElement.style.overflow = ''; document.removeEventListener('keydown', key, true); removeEventListener('hashchange', close); const b = was && was.isConnected ? was : document.querySelector('#main [data-checklist]'); if (b) b.focus({preventScroll: true}); };
  const key = e => { if (e.key === 'Escape'){ e.stopPropagation(); close(); }
    if (e.key === 'Tab'){ const f = [...w.querySelectorAll('a[href],button')], a = document.activeElement; if (e.shiftKey ? a === f[0] : a === f[f.length - 1]){ e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } } };
  let file = null, cur = prefs.ckCur === 'USD' ? 'USD' : 'CAD', turn = 0;   // Canadian unless US was picked here before
  w.addEventListener('click', e => { const a = e.target === w ? 'close' : (e.target.closest('[data-ck]') || {dataset: {}}).dataset.ck; if (a === 'close') close();
    if ((a === 'CAD' || a === 'USD') && a !== cur){ cur = prefs.ckCur = a; savePrefs(); for (const b of w.querySelectorAll('.ck-cur button')) b.setAttribute('aria-pressed', String(b.dataset.ck === cur)); const go = w.querySelector('.ck-go'); if (go) go.inert = true; draw(true); }
    // the phone's own share window has Print and Save to Files; closing it is not an error
    if (a === 'share') navigator.share({files: [file]}).catch(x => { if (x && x.name !== 'AbortError'){ const p = w.querySelector('#ck-err'); if (p) p.textContent = 'That didn’t open. Use Save PDF, then print it from there.'; } }); });
  document.body.appendChild(w); document.documentElement.style.overflow = 'hidden'; document.addEventListener('keydown', key, true); addEventListener('hashchange', close);
  shell('<p class="hint"><span class="spin"></span> Making the PDF…</p>'); w.querySelector('.ws-x').focus();
  const draw = again => { const me = ++turn; return ckMake(code, cur).then(r => { if (!w.isConnected || me !== turn) return; const s = r.sheet;
    if (!s.n) return shell(`<p>No cards match what the page is showing (${esc(s.view)}). Change <b>Show</b> or the search, then try again.</p>`);
    file = new File([r.bytes], s.file, {type: 'application/pdf'}); if (ckUrl) URL.revokeObjectURL(ckUrl); ckUrl = URL.createObjectURL(file);
    let share = false; try { share = matchMedia('(pointer:coarse)').matches && !!navigator.canShare && navigator.canShare({files: [file]}); } catch {}
    shell(`<p><strong>${esc(s.name)}</strong><br>${esc(s.view)}<br>${s.n} card${s.n === 1 ? '' : 's'} on ${r.pages} page${r.pages === 1 ? '' : 's'}</p>
      <p class="hint">It prints what the page is showing. For another list or order, close this and change the filter, search or sort first.${r.noTypes ? ' Card types couldn’t be read just now, so the rows are left white.' : ''}${r.noCad ? ' Today’s exchange rate couldn’t be read, so prices are in US$.' : ''}${r.noTicks ? ' <strong>Your saved cards haven’t loaded, so what you own isn’t ticked.</strong>' : ''}</p>
      ${hideVals ? '' : `<div class="ck-cur" role="group" aria-label="Prices in"><span>Prices in</span><span class="seg">${[['CAD', 'Canadian $'], ['USD', 'US $']].map(([k, t]) => `<button type="button" data-ck="${k}" aria-pressed="${k === cur}">${t}</button>`).join('')}</span></div>`}
      <div class="ck-go">${share ? '<button type="button" class="btn" data-ck="share">Print or share</button>' : `<a class="btn" href="${ckUrl}" target="_blank" rel="noopener">Open to print</a>`}<a class="btn ghost" href="${ckUrl}" download="${esc(s.file)}">Save PDF</a></div><p class="hint" id="ck-err" role="alert"></p>`);
    w.querySelector(again && !hideVals ? `[data-ck=${cur}]` : '.ck-go .btn').focus(); }, e => { console.error(e); if (w.isConnected) shell('<p>The checklist couldn’t be made. Close this and try again.</p>'); }); };
  return draw();
}
