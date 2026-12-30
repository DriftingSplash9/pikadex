/* built by tools/pages/build.mjs from pages/import.js: edit that, not this file */
/* v181 Import: put a Pikadex backup back, or bring in a list from another card app, and see
   exactly what would change before anything is saved. core.js loads this file when #import is first opened (impNeed).
   Three parts: reading a file (impZip, impCsv, impLayout), finding each row's card (impIndex, impMatch), and the page.
   Nothing here saves until the button at the end is pressed; then src/import.js saves it all in one go, or none of it.
   Other apps' columns were read from real exported files, not from their help pages. A row that can't be placed is listed with the reason,
   never guessed at quietly. tools/test/import-check.mjs has invented rows under each app's real headings. */

/* ---------- reading the file ---------- */
const IMP_MAX = 25e6, IMP_ROWS = 60000;
class ImpBad extends Error {}   // its message is shown to the person as it is
// a zip's list of files: {name, method, size, packed, at}. Read from the end, so a big backup's photos are never all in memory.
async function impZip(file){
  const tail = new DataView(await file.slice(Math.max(0, file.size - 65557)).arrayBuffer()); let e = tail.byteLength - 22;
  while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new ImpBad('That zip file is damaged or didn’t finish downloading.');
  const n = tail.getUint16(e + 10, true), len = tail.getUint32(e + 12, true), at = tail.getUint32(e + 16, true), v = new DataView(await file.slice(at, at + len).arrayBuffer()), out = [];
  for (let i = 0, p = 0; i < n && p + 46 <= v.byteLength; i++){ if (v.getUint32(p, true) !== 0x02014b50) throw new ImpBad('That zip file is damaged or didn’t finish downloading.');
    const nl = v.getUint16(p + 28, true); out.push({name: new TextDecoder().decode(new Uint8Array(v.buffer, p + 46, nl)), method: v.getUint16(p + 10, true), packed: v.getUint32(p + 20, true), size: v.getUint32(p + 24, true), at: v.getUint32(p + 42, true)});
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); }
  return out;
}
async function impUnzip(file, z, max = IMP_MAX){
  if (z.size > max) throw new ImpBad('That file is too big to read here.');
  const h = new DataView(await file.slice(z.at, z.at + 30).arrayBuffer()), from = z.at + 30 + h.getUint16(26, true) + h.getUint16(28, true), part = file.slice(from, from + z.packed);
  if (z.method === 0) return new Uint8Array(await part.arrayBuffer());
  if (z.method !== 8 || typeof DecompressionStream !== 'function') throw new ImpBad('This browser can’t open that zip. Unzip it first, then choose the file inside.');
  const r = part.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), bits = []; let n = 0;
  for (let x; !(x = await r.read()).done;){ n += x.value.length; if (n > max) throw new ImpBad('That file is too big to read here.'); bits.push(x.value); }
  const out = new Uint8Array(n); n = 0; for (const b of bits){ out.set(b, n); n += b.length; } return out;
}
function impText(b){
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', {fatal: true}).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
}
// rows of cells. The separator is whichever of , ; and tab the first lines have most of (outside quotes), or what a "sep=" line says
function impCsv(text){
  text = text.replace(/^\uFEFF/, ''); let sep = ''; const m = /^"?sep=(.)"?\r?\n/i.exec(text); if (m){ sep = m[1]; text = text.slice(m[0].length); }
  if (!sep){ const line = text.slice(0, 4000).split(/\r?\n/).slice(0, 5).join(' ').replace(/"[^"]*"/g, ''); sep = [',', ';', '\t'].map(s => [line.split(s).length, s]).sort((a, b) => b[0] - a[0])[0][1]; }
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++){ const c = text[i];
    if (q){ if (c !== '"') f += c; else if (text[i + 1] === '"'){ f += c; i++; } else q = false; }
    else if (c === '"' && !f.trim()){ q = true; f = ''; }
    else if (c === sep){ row.push(f); f = ''; }
    else if (c === '\n' || c === '\r'){ if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); if (row.some(x => x.trim())) rows.push(row); row = []; f = ''; if (rows.length > IMP_ROWS) throw new ImpBad(`That list has more than ${IMP_ROWS.toLocaleString()} rows. Split it into smaller files.`); }
    else f += c; }
  row.push(f); if (row.some(x => x.trim())) rows.push(row);
  return rows;
}
// what each column is called in the lists seen so far; the first name that a file has wins
const IMP_COLS = {
  set: ['set name', 'set', 'expansion', 'expansion name', 'console name', 'series'], code: ['set code', 'set id', 'code'],
  num: ['card number', 'number', 'collector number', 'card no', 'no', 'num', 'card'], name: ['product name', 'card name', 'name', 'item', 'title', 'pokemon', 'card'],
  fin: ['finish', 'variance', 'printing', 'card variant', 'variant', 'foil', 'version', 'type'], qty: ['copies', 'quantity', 'qty', 'count', 'amount', 'owned', 'quantity owned'],
  lang: ['card language', 'language', 'lang'], grade: ['grade', 'include string'], watch: ['watchlist'], cat: ['category'], list: ['list type'], game: ['collection'], company: ['grading company'], region: ['tcg region']};
const IMP_ASK = [['name', 'Card name'], ['num', 'Card number'], ['set', 'Set'], ['fin', 'Finish'], ['qty', 'Copies']];
const impHead = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const IMP_APPS = [['Pikadex', ['set code', 'finish', 'copies']], ['Collectr', ['portfolio name', 'variance']], ['TCGplayer', ['simple name', 'printing']], ['TCG Collector', ['tcg region', 'expansion']], ['PriceCharting', ['console name', 'product name']], ['Dragon Shield', ['folder name', 'trade quantity']], ['Sorted', ['list type', 'list name']]];
function impLayout(rows){
  // some files start with a title line: the headings are the first of the top five rows that names a card and a set or a number
  let at = 0, cols = {}, best = -1;
  for (let r = 0; r < Math.min(5, rows.length); r++){ const h = rows[r].map(impHead), c = {}, used = new Set();
    for (const k in IMP_COLS){ const i = IMP_COLS[k].map(n => h.findIndex((x, j) => x === n && !used.has(j))).find(j => j >= 0); if (i != null){ c[k] = i; used.add(i); } }
    const score = (c.name != null) + (c.num != null) + (c.set != null || c.code != null); if (score > best){ best = score; at = r; cols = c; } }
  const h = (rows[at] || []).map(impHead), app = (IMP_APPS.find(([, need]) => need.every(n => h.includes(n))) || [''])[0];
  if (h.includes('target price') && h.includes('got it')) throw new ImpBad('That is the Want list from a Pikadex download, not a list of cards you have. Choose the whole zip file instead: it brings back both.');
  if (app !== 'Sorted') delete cols.game;
  return {app, cols, at, head: (rows[at] || []).map(x => String(x).trim()), ok: cols.name != null && (cols.num != null || cols.set != null) || (cols.num != null && (cols.set != null || cols.code != null))};
}

/* ---------- finding the card ---------- */
const impSet = s => { let t = String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/\((unlimited|english|international)\)/g, ' ').replace(/^(pokemon tcg|pokemon)\b(?=.*[a-z0-9])(?! (go|rumble)\b)/, '')
    .replace(/^\s*(sv|swsh|sm|xy|me|bw|dp|hgss)[\d.]*\s*[:–—-]\s*/, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^ex (?!trainer|battle)/, '').replace(/^the /, '');
  return t; };
const IMP_PROMO = [[/scarlet and violet|^sv|^svp/, 'svp'], [/sword and shield|^sw/, 'swshp'], [/sun and moon|^sm/, 'smp'], [/^xy/, 'xyp'], [/black and white|^bw/, 'bwp'], [/^hgss|heartgold/, 'hgssp'], [/diamond and pearl|^dp/, 'dpp'], [/^nintendo/, 'np'], [/^wotc|^wizards/, 'basep'], [/mega evolution|^me/, 'mep'], [/^best of/, 'bog']];
const IMP_ALIAS = {'sm': 'sm1', 'sun and moon': 'sm1', 'xy': 'xy1', 'evolutions': 'xy12', 'xy evolutions': 'xy12', '151': 'sv03.5', 'scarlet and violet 151': 'sv03.5', 'expedition': 'ecard1', 'rumble': 'ru1', 'go': 'swsh10.5', 'pokemon go': 'swsh10.5', 'base set': 'base1', 'base': 'base1', 'best of': 'bog', 'alternate art promos': 'xya',
  'scarlet and violet energies': 'sve', 'scarlet and violet energy': 'sve', 'mega evolution energies': 'mee', 'mega evolution energy': 'mee', 'team magma vs team aqua': 'ex4', 'celebrations classic collection': 'cel25cc', '30th classic collection': '30th-c', '30th celebration classic collection': '30th-c', 'generations radiant collection': 'GENRC', 'legendary treasures radiant collection': 'LTRRC', 'legendary treasures radiant collections': 'LTRRC'};
// a card's name without what lists add to it: "(Secret)", "[Reverse Holo]", "#25", " - 158/182", "(JP)"
const impName = s => String(s || '').replace(/♀/g, ' f').replace(/♂/g, ' m').replace(/[δ★◇]/g, ' ').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/#\s*\S+/g, ' ').replace(/\s-\s*[A-Za-z]*\d+[a-z]?\s*(\/\s*\S+)?\s*$/, ' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’‘`.]/g, '').replace(/&/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const IMP_PLAIN = new Set('ex gx v vmax vstar break mega m basic energy dark light shining radiant team rocket rockets alolan galarian hisuian paldean lv x star gl prime legend delta species the of s and top bottom'.split(' '));
function impSame(a, b){
  if (!a || !b) return false; if (a.replace(/ /g, '') === b.replace(/ /g, '')) return true;
  const A = new Set(a.split(' ')), B = new Set(b.split(' ')), [s, l] = A.size <= B.size ? [A, B] : [B, A];
  if ([...s].every(w => l.has(w)) && [...s].some(w => !IMP_PLAIN.has(w) || s.size === l.size)) return true;
  const a1 = [...A].filter(w => !IMP_PLAIN.has(w)), b1 = [...B].filter(w => !IMP_PLAIN.has(w)), both = a1.filter(w => b1.includes(w)).length; return both > 0 && both >= Math.min(a1.length, b1.length);
}
// one or two letters off, in a name of six or more: "Fossil Quary". Only used where the set and the number already agree
function impNear(a, b){
  a = a.replace(/ /g, ''); b = b.replace(/ /g, ''); if (Math.min(a.length, b.length) < 6 || Math.abs(a.length - b.length) > 2) return false;
  let row = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++){ const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); row = next; } return row[b.length] <= 2; }
const IMP_PRE = {SWSH: 'swshp', SVP: 'svp', SM: 'smp', XY: 'xyp', BW: 'bwp', HGSS: 'hgssp', DP: 'dpp', MEP: 'mep'};   // the letters in front of a promo's number
let impIx = null;
function impIndex(){   // every set the app knows, with its cards by number, and the names it goes by
  fsBuild(); const cards = new Map(); for (const x of fsAll) (cards.get(x.e) || cards.set(x.e, []).get(x.e)).push({num: x.num, no: x.no, name: impName(x.name), full: x.name});
  const L = fsSetsL.map(e => ({e, code: e.code, jp: /^Japanese /.test(e.n), promo: /promo/i.test(e.n), sub: (SETS[e.code] || {}).subOf || '', cards: cards.get(e) || []})).filter(s => s.cards.length);
  const by = new Map(), id = new Map(), add = (k, s) => { if (k) (by.get(k) || by.set(k, []).get(k)).push(s); };
  for (const s of L){ id.set(s.e.id, s); id.set(s.code, s); const names = new Set([s.e.n, (SETS[s.code] || {}).name || ''].map(n => impSet(n.replace(/^Japanese /, '')))); for (const n of names) add((s.jp ? 'jp ' : '') + n, s); }
  for (const k in IMP_ALIAS) if (id.has(IMP_ALIAS[k])) by.set(k, [id.get(IMP_ALIAS[k])]);
  return impIx = {L, by, id, subs: code => L.filter(s => s.sub === code)};
}
// the sets a name can mean, best first; [] when the app has no such set
function impSetsOf(raw, jp, no){
  const ix = impIx, get = i => ix.id.get(i); let t = impSet(raw);
  if (/^japanese\b|\bjapanese$|\bjp$/.test(t)){ jp = true; t = t.replace(/^japanese\s+|\s+(japanese|jp)$/g, ''); }
  if (/^(chinese|korean|german|french|italian|spanish|portuguese|thai|indonesian)\b/.test(t)) return [];
  if (jp) return ix.by.get('jp ' + t) || [];
  if (/mcdonald/.test(t)){ const y = /25th/.test(t) ? '2021' : (/20\d\d/.exec(t) || [''])[0]; return y ? ix.L.filter(s => /McDonald/.test(s.e.n) && s.e.n.includes(y)) : []; }
  if (/trainer kit/.test(t)){ const w = t.split(' ').filter(x => !/^(ex|dp|bw|xy|sm|hs|hgss|trainer|kit|and|\d)$/.test(x)); return ix.L.filter(s => /trainer kit/i.test(s.e.n) && w.some(x => impSet(s.e.n).split(' ').includes(x))); }
  const hit = ix.by.get(t) || ix.by.get(t.replace(/ base set$/, '')); if (hit) return hit;
  if (/^(promos?|black star promos?)$/.test(t)){ const p = (/^[A-Z]+/i.exec(no) || [''])[0].toUpperCase(), i = IMP_PRE[p]; return i && get(i) ? [get(i)] : []; }
  if (/promo/.test(t) && !/calendar|burger|professor|collection|kids|championship/.test(t)){ const s = t.replace(/ (black star )?promo(s| cards?)?$/, ''), p = IMP_PROMO.find(([rx]) => rx.test(s)); if (p && get(p[1])) return [get(p[1])]; }
  return [];
}
const IMP_FIN = [[/master ?ball/, 'MB'], [/pok[eé] ?ball/, 'PB'], [/friend ball/, 'FB'], [/love ball/, 'LB'], [/quick ball/, 'QB'], [/dusk ball/, 'DB'], [/energy (symbol|pattern|reverse)|^energy$/, 'ES'], [/^rocket$|team rocket (pattern|reverse)|r pattern/, 'TR'], [/1st ed|first edition/, '1st'], [/reverse|^rev$|^rh$|parallel/, 'RH'], [/non[- ]?(holo|foil)|^no$|^false$/, 'R'], [/^(foil|yes|true)$/, 'foil'], [/holo|^h$/, 'H'], [/^(normal|regular|reg|unlimited|standard|r|promo)$/, 'R']];
const IMP_ODD = /cosmos|cracked ice|confetti|stamp|prerelease|staff|jumbo|error|shadowless|tinsel|galaxy|league|winner|promo pack|mirror/i;
// the finish a row asks for: a code, 'foil', or '' when the list doesn't say; and `odd` for a special version this app has no box for
function impFin(cell, name){
  const raw = String(cell || '').trim(), c = raw.toLowerCase(); if (raw && (FIN_LABEL[raw] || FIN_LABEL[raw.toUpperCase()])) return {f: FIN_LABEL[raw] ? raw : raw.toUpperCase(), odd: ''};
  const tags = (String(name || '').match(/\([^)]*\)|\[[^\]]*\]/g) || []).map(x => x.slice(1, -1).toLowerCase()), of = t => (IMP_FIN.find(([rx]) => rx.test(t)) || [0, ''])[1];
  const odd = [raw, ...tags].find(t => IMP_ODD.test(t)) || ''; let f = of(c);
  for (const t of tags) if (/ball|energy|rocket|reverse|1st|holo/.test(t)){ const g = of(t); if (g && (!f || ['R', 'H', 'RH', 'foil'].includes(f))) f = g; }
  return {f, odd};
}
// the box to count it in, and true when this card isn't known to come that way: it is kept as the list says, but there is no price for it
function impBox(want, c, code){
  const L = finsOf(c, code), base = defaultFinishOf(c, code), plain = L.includes(base) ? base : L.find(f => f === 'R' || f === 'H') || L[0];
  if (!want) return [plain, false]; if (L.includes(want)) return [want, false];
  if (want === 'foil') return [L.includes('H') ? 'H' : L.includes('RH') ? 'RH' : plain, false];
  if (want === 'R' || want === 'H') return [plain, false];
  return [want, true];
}
const IMP_LANG = /^(|en|eng|english|international)$/i;
/* one row -> {ok: {code, num, f, n}, note} or {why}. `pick` holds sets the person chose for names the app didn't know: {name: code or 'skip'}. */
function impRow(v, pick = {}){
  const name = String(v.name || '').trim(), n0 = String(v.qty ?? '').trim(), setN = String(v.set || '').trim(), odd = [];
  if (v.watch && /^(true|yes|1)$/i.test(v.watch)) return {why: 'watch'};
  if (v.cat && !/pok[eé]mon/i.test(v.cat)) return {why: 'game'};
  if (v.console && !/^pok[eé]mon/i.test(setN)) return {why: 'game'};
  if (v.game && !/^pok/i.test(v.game)) return {why: 'game'};
  if (v.list && /deck|wish|want/i.test(v.list)) return {why: 'deck'};
  const n = n0 === '' ? 1 : Math.floor(+n0.replace(/[,\s]/g, '')); if (!(n >= 0) || n > 9999) return {why: 'qty'}; if (!n) return {why: 'none'};
  if (v.own){ const code = v.code, e = CAT.byId[code.replace(/^t\./, '')]; if (!SETS[code] && e && e.code === code) fsInstall(e);   // our own sheet says exactly which card it is
    if (!SETS[code]) return {why: 'set', set: setN || code}; return cardOf(code, +v.num) && FIN_LABEL[impFin(v.fin).f] ? {ok: {code, num: +v.num, f: impFin(v.fin).f, n}, notes: []} : {why: 'num'}; }
  const jp = /^(jp|jpn|ja|japanese|japan)$/i.test(v.lang || '') || /\((jp|japanese)\)/i.test(name) || /^japan/i.test(v.region || ''); if (!jp && !IMP_LANG.test(String(v.lang || '').trim())) return {why: 'lang'};
  let no = String(v.num || '').trim().replace(/^'/, '').replace(/\s/g, ''); if (!no) no = (/#\s*([A-Za-z]*\d+[a-z]?(?:\/\S+)?)/.exec(name) || [])[1] || '';
  if (!no && (!name || /booster|elite trainer|\bbox\b|\bpack\b|\btin\b|bundle|blister|\bcase\b|binder|sleeve|playmat|collection\b/i.test(name))) return {why: name ? 'sealed' : 'blank'};
  const key = fsKey(no), nm = impName(name), picked = pick[setN]; if (picked === 'skip') return {why: 'set'};
  if (/^(pok[eé]mon )?(chinese|korean|german|french|italian|spanish|portuguese|thai|indonesian)\b/i.test(setN)) return {why: 'lang'};
  let L = picked && impIx.id.get(picked) ? [impIx.id.get(picked)] : setN ? impSetsOf(setN, jp, no) : [], sure = L.length > 0, how = '';
  if (!L.length && v.code && no){ const c = norm(v.code), t = +(no.split('/')[1] || 0); how = 'code'; L = impIx.L.filter(s => s.jp === jp && (!t || +s.e.p === t) && [s.e.a, s.e.k, String(s.e.a || '').split(':')[0]].some(x => x && norm(x) === c)); }
  if (!L.length && !setN && !v.code && no && nm){ const t = +(no.split('/')[1] || 0); L = impIx.L.filter(s => !s.jp && (!t || +s.e.p === t)); how = 'anyset'; }
  if (!L.length) return {why: jp || /japan/i.test(setN) ? 'jpset' : 'set', set: setN || v.code || ''};
  // a set together with its gallery or vault: apps differ on whether GG27 belongs to Crown Zenith or to a set of its own
  const all = new Set(L); if (how !== 'anyset') for (const s of L){ for (const x of impIx.subs(s.code)) all.add(x); if (s.sub) all.add(impIx.id.get(s.sub)); if (s.code === 'CEL' && impIx.id.get('cel25cc')) all.add(impIx.id.get('cel25cc')); if (s.e.id === 'cel25cc') all.add(impIx.id.get('CEL')); if (JOINED[s.code]) all.add(impIx.id.get(JOINED[s.code])); if (JOIN[s.code]) all.add(impIx.id.get(JOIN[s.code])); }
  const pre = IMP_PRE[(/^[A-Z]+/.exec(key) || [''])[0]]; if (pre) all.add(impIx.id.get(pre));   // a promo listed under the set it came out with
  if (/^basic \w+ energy$/.test(nm)) all.add(impIx.id.get('sve'));   // Scarlet & Violet energies have a set of their own here
  const S = [...all].filter(Boolean), digits = k => k.replace(/^\D+/, ''), at = [];
  if (key) for (const s of S) for (const c of s.cards) if (c.no === key || (s.promo && digits(c.no) === digits(key) && !(/^[A-Z]/.test(key) && /^[A-Z]/.test(c.no)))) at.push([s, c]);
  let hit = nm ? at.filter(([, c]) => impSame(nm, c.name)) : sure && at.length === 1 ? at : [];
  if (!hit.length && nm && sure) hit = at.filter(([s, c]) => L.includes(s) && impNear(nm, c.name));
  if (hit.length > 1){ const x = hit.filter(([, c]) => c.name.replace(/ /g, '') === nm.replace(/ /g, '')); if (x.length) hit = x; }
  if (hit.length > 1){ const x = hit.filter(([s]) => L.includes(s)); if (x.length) hit = x; }
  if (hit.length > 1 && how === 'anyset') return {why: 'many'};
  if (!hit.length && nm && how !== 'anyset'){   // no number, or a list that numbers this set another way: the name alone, if only one card has it
    const x = S.flatMap(s => s.cards.filter(c => c.name.replace(/ /g, '') === nm.replace(/ /g, '')).map(c => [s, c])).filter(([s]) => !key || s.e.id === 'cel25cc' || s.code === 'CEL' || s.promo || JOIN[s.code]);
    const one = x.filter(([s]) => s.code === 'CEL').length === 1 ? x.filter(([s]) => s.code === 'CEL') : x; if (one.length === 1){ hit = one; if (!key) odd.push('byname'); } else if (one.length > 1 && !key) return {why: 'many'}; }
  if (!hit.length && how === 'code') return {why: 'set', set: setN || v.code};
  if (!hit.length) return at.length && nm ? {why: 'name', is: at[0][1].full} : {why: 'num'};
  const [s, c] = hit[0]; if (how === 'anyset') odd.push('noset');
  if (!SETS[s.code]) fsInstall(s.e);
  const fin = impFin(v.fin, name), [f, off] = impBox(fin.f, cardOf(s.code, c.num), s.code); if (off) odd.push('finish'); if (fin.odd) odd.push('special');
  if (v.company || (v.grade && !/^(ungraded|raw|none|normal.*)?$/i.test(String(v.grade).trim()))) odd.push('graded');
  return {ok: {code: s.code, num: c.num, f, n}, notes: odd};
}
function impRead(rows, lay, pick){
  const c = lay.cols, out = [], cell = (r, k) => c[k] == null ? '' : String(r[c[k]] ?? '').trim();
  for (let i = lay.at + 1; i < rows.length; i++){ const r = rows[i], v = {}; for (const k in IMP_COLS) v[k] = cell(r, k); v.console = lay.app === 'PriceCharting'; v.own = lay.app === 'Pikadex';
    out.push({line: i + 1, v, ...impRow(v, pick)}); }
  return out;
}
/* ---------- what would change ---------- */
// file: {code: {num: {finish: copies}}}. how: fill = never fewer than the file says; add = the file's copies on top; match = exactly the file.
// Returns [[code, num, finish, copies now, copies after]], only what changes. Regular and holo are one print on a card that comes one way.
function impPlan(file, now, how){
  const out = [], sets = how === 'match' ? new Set([...Object.keys(now), ...Object.keys(file)]) : Object.keys(file);
  for (const code of sets){ const F = file[code] || {}, N = (now[code] || {}).c || {};
    for (const num of new Set([...Object.keys(F), ...(how === 'match' ? Object.keys(N) : [])])){ const a = F[num] || {}, b = N[num] || {};
      for (const f of new Set([...Object.keys(a), ...(how === 'match' ? Object.keys(b) : [])])){ const w = Math.min(9999, a[f] || 0), h = cnt(b, f); let to = w;
        if (how === 'add') to = Math.min(9999, h + w);
        if (how === 'fill'){ const o = f === 'R' ? 'H' : f === 'H' ? 'R' : '', c = o && cnt(b, o) && !(o in a) && SETS[code] && cardOf(code, +num), L = c ? finsOf(c, code) : [];
          to = Math.max(h, w - (c && !(L.includes('R') && L.includes('H')) ? cnt(b, o) : 0)); }
        if (to !== h) out.push([code, num, f, h, to]); } } }
  return out;
}
function impSum(rows){ const o = {}; for (const r of rows) if (r.ok){ const {code, num, f, n} = r.ok, h = (o[code] = o[code] || {})[num] = o[code][num] || {}; h[f] = Math.min(9999, (h[f] || 0) + n); } return o; }

/* ---------- a Pikadex backup ---------- */
const IMP_IM = /^(?:https:\/\/(?:images\.pokemontcg\.io|assets\.tcgdex\.net)\/)?[\w.\/%~+-]{0,160}$/, impStr = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
// a set saved in the backup that the app doesn't carry itself (one opened from the Pokéverse), cleaned
function impDef(d){
  if (!d || !Array.isArray(d.cards) || d.cards.length > 2000) return null;
  const cards = d.cards.filter(c => Array.isArray(c) && Number.isInteger(c[0]) && c[0] > 0 && c[0] < 10000 && typeof c[1] === 'string').map(c => [c[0], c[1].slice(0, 120), IMP_IM.test(c[2] || '') ? c[2] || '' : '', ...(c.length > 3 ? [impStr(c[3], 12), Number.isInteger(c[4]) ? c[4] & 15 : 0] : [])]);
  if (d.extend) return {extend: true, cards};
  return {name: impStr(d.name, 120), printed: Number.isInteger(d.printed) ? d.printed : cards.length, era: impStr(d.era, 60), lang: impStr(d.lang, 8) || 'en', id: impStr(d.id, 40), released: /^\d{4}(-\d\d){0,2}$/.test(d.released || '') ? d.released : '', cards};
}
const impPick = (d, spec) => { const o = {}; for (const k in spec) if (k in d){ const v = d[k], t = spec[k]; if (v === null) o[k] = null; else if (t === 'n' ? Number.isFinite(v) && Math.abs(v) < 1e7 : t === 'b' ? typeof v === 'boolean' : typeof v === 'string') o[k] = typeof v === 'string' ? v.slice(0, 300) : v; } return o; };
const IMP_WANT = {set: 's', num: 'n', name: 's', phase: 's', market: 'n', shopPrice: 'n', shop: 's', stock: 's', rarity: 's', got: 'b', finish: 's', addUsd: 'n', added: 's', target: 'n', targetCur: 's', notes: 's', note: 's', kind: 's', pid: 'n', group: 'n', gname: 's', img: 's', link: 's', url: 's'};
const IMP_SEAL = {order: 'n', name: 's', kind: 's', set: 's', what: 's', qty: 'n', usd: 'n', priced: 's', cost: 'n', costCur: 's', costEst: 'b', added: 's', note: 's', notes: 's', img: 's'};
const impHttps = o => { for (const k of ['img', 'link', 'url']) if (o[k] && !/^(https:\/\/|\/(?!\/))/.test(o[k])) delete o[k]; return o; }, IMP_ID = /^[A-Za-z0-9_\-.~:@+]{1,200}$/;
function impBackup(j){
  if (!j || j.app !== 'Pikadex' || !j.data || typeof j.data !== 'object') throw new ImpBad('That file isn’t a Pikadex backup. Choose the zip that Download my data made, or a list saved as CSV.');
  const D = j.data, out = {file: {}, defs: {}, lost: [], want: [], sealed: [], photos: [], made: String(j.made || ''), who: (j.account && impStr(j.account.name, 60)) || ''};
  for (const code in D.xsets || {}){ const d = IMP_ID.test(code) && impDef(D.xsets[code]); if (d) out.defs[code] = d; }
  for (const code in D.owned || {}){ const c = (D.owned[code] || {}).c || {}, o = {};
    if (!SETS[code]){ const e = CAT.byId[code.replace(/^t\./, '')]; if (e && e.code === code) fsInstall(e); else if (/^tj?\./.test(code) && out.defs[code] && !out.defs[code].extend) installSet(code, out.defs[code], true); }
    for (const num in c){ if (!/^\d{1,4}$/.test(num)) continue; for (const f in c[num] || {}){ const n = Math.floor(+c[num][f]); if (!FIN_LABEL[f] || !(n > 0) || n > 9999) continue;
      if (!SETS[code]) out.lost.push({line: 0, v: {set: code, num, name: '', fin: f, qty: n}, why: 'set', set: code}); else (o[num] = o[num] || {})[f] = n; } }
    if (Object.keys(o).length) out.file[code] = o; }
  for (const id in D.buylist || {}){ const d = D.buylist[id]; if (!d || !IMP_ID.test(id)) continue; const o = impHttps(impPick(d, IMP_WANT)); if (o.name && (o.kind === 'sealed' ? o.pid : o.kind === 'other' || (o.set && Number.isInteger(o.num)))) out.want.push({id, data: {...o, got: o.got === true, targetCur: o.targetCur === 'CAD' ? 'CAD' : null}}); }
  for (const id in D.sealed || {}){ const d = D.sealed[id]; if (id === '_meta' || !d || !IMP_ID.test(id)) continue; const o = impHttps(impPick(d, IMP_SEAL)); if (Array.isArray(d.parts)) o.parts = d.parts.filter(p => typeof p === 'string' && /^[\w\-.\/%+&'()!,]{1,200}$/.test(p)).slice(0, 20); if (o.name && o.qty >= 0) out.sealed.push({id, data: o}); }
  const at = {}; for (const p of Array.isArray(j.photos) ? j.photos : []) if (p && p.id && p.file) at[p.id] = p;
  for (const k in D.photos || {}){ const d = D.photos[k], p = d && at[d.asset]; if (p && /^[A-Za-z0-9_.]{1,40}-\d{1,4}$/.test(k)) out.photos.push({k, finish: FIN_LABEL[d.finish] ? d.finish : 'R', taken: impStr(d.taken, 30), file: String(p.file), type: /^image\/(jpeg|png|webp)$/.test(p.type) ? p.type : 'image/jpeg'}); }
  return out;
}
const impNewWant = b => b.want.filter(w => !buy.some(x => x.id === w.id || (Number.isInteger(w.data.num) && x.set === w.data.set && x.num === w.data.num)));
const impNewSeal = b => b.sealed.filter(w => !sealed.some(x => x.id === w.id || (x.name === w.data.name && JSON.stringify(x.parts || []) === JSON.stringify(w.data.parts || []))));
const impNewPics = b => b.photos.filter(p => !photos[p.k] && b.zip && b.zip.some(z => z.name === p.file));

/* ---------- the page ---------- */
const IMP0 = () => ({step: 'pick', busy: '', err: '', name: '', b: null, rows: null, lay: null, pick: {}, out: null, file: {}, how: 'fill', want: true, seal: true, pics: true, plan: [], res: null, more: {}});
let imp = IMP0(), impUndo = (() => { try { return JSON.parse(localStorage.getItem(LSK('ppb-imp')) || 'null'); } catch { return null; } })();
const impOpen = new Set(), impN = (n, w, ws) => n.toLocaleString() + ' ' + (n === 1 ? w : ws || (w === 'copy' ? 'copies' : w + 's'));
const impKeep = v => { impUndo = v; try { v ? localStorage.setItem(LSK('ppb-imp'), JSON.stringify(v)) : localStorage.removeItem(LSK('ppb-imp')); } catch { /* too big or private browsing: Undo still works until this page is left */ } };
const impDet = (id, head, body, cls = '') => `<details class="imp-d ${cls}" data-imp="${esc(id)}"${impOpen.has(id) ? ' open' : ''}><summary>${head}</summary>${impOpen.has(id) ? body() : ''}</details>`;
// why a row was left out, in the order they are shown
const IMP_WHY = {set: ['Set not recognized', 'Choose the set below if it is one Pikadex has.'], name: ['The number and the name don’t match', 'In that set, this number is another card. Add these by hand.'], num: ['Card not found in that set', 'Check the number, or add these by hand.'], many: ['More than one card fits', 'Add these by hand.'],
  jpset: ['Japanese sets Pikadex doesn’t have', ''], lang: ['Cards in other languages', 'Pikadex keeps English cards and some Japanese sets.'], sealed: ['Sealed products', 'Add boxes and packs on the Sealed page.'], qty: ['The number of copies couldn’t be read', ''], blank: ['Rows with no card', ''], none: ['Zero copies', ''], watch: ['On a watchlist, not owned', ''], deck: ['Decks and wish lists', ''], game: ['Not Pokémon cards', '']};
const IMP_NOTE = {finish: ['A finish Pikadex has no price for', 'Counted the way your list says. They add nothing to your binder’s value.'], byname: ['Matched by name', 'These had no number, and only one card in the set has the name.'], noset: ['Set worked out from the number', 'Your list didn’t name a set.'], special: ['Special versions', 'Stamped, cosmos holo and similar cards are counted as the ordinary card.'], graded: ['Graded cards', 'Counted as ordinary copies. Pikadex doesn’t keep grades for real cards.']};
const impSetName = code => SETS[code] ? SETS[code].name : code.replace(/^tj?\./, '');
const impFinName = f => FIN_NAME[f] || (f === 'ES' ? 'Energy symbol' : f === 'TR' ? 'Rocket' : FIN_LABEL[f]);
function impCard(code, num, f){ const c = cardOf(code, +num); return `${c ? `<button type="button" class="cname-btn" data-view="${esc(code)}|${+num}">${esc(c.name)}</button>` : 'Card'} <span>${c ? esc(numLabel(SETS[code], c)) : '#' + esc(num)} · ${esc(impFinName(f))}</span>`; }
const impList = (id, L, row) => { const n = imp.more[id] || 100; return `<ul class="imp-l">${L.slice(0, n).map(x => `<li>${row(x)}</li>`).join('')}</ul>${L.length > n ? `<button type="button" class="want" data-impmore="${esc(id)}">Show ${Math.min(500, L.length - n)} more of ${L.length.toLocaleString()}</button>` : ''}`; };
const impRaw = r => `<b>${esc(r.v.name || 'No name')}</b> <span>${esc([r.v.set || r.v.code, r.v.num, r.v.fin].filter(Boolean).join(' · '))}${r.line ? ` · row ${r.line}` : ''}${r.is ? ` · here that is ${esc(r.is)}` : ''}</span>`;
function impWork(){   // everything worked out again from the file and the choices
  if (imp.rows){ imp.out = impRead(imp.rows, imp.lay, imp.pick); imp.file = impSum(imp.out); }
  impCount();
}
function impCount(){ imp.plan = impPlan(imp.file, owned, imp.how); }
function impTotals(){ let up = 0, down = 0; const cards = new Set(), sets = new Set(); for (const [k, n, , a, b] of imp.plan){ if (b > a) up += b - a; else down += a - b; cards.add(k + '|' + n); sets.add(k); } return {up, down, cards: cards.size, sets: sets.size}; }
function impBig(){ let copies = 0, cards = 0; for (const k in owned) for (const n in (owned[k] || {}).c || {}){ const t = Object.values(owned[k].c[n]).reduce((x, y) => x + (+y || 0), 0); copies += t; if (t) cards++; }
  const was = {}; for (const [k, n, , a, b] of imp.plan){ const h = was[k + '|' + n] = was[k + '|' + n] || {t: Object.values(have(k, n)).reduce((x, y) => x + (+y || 0), 0), d: 0}; h.d += b - a; }
  let c2 = cards, d2 = 0; for (const x of Object.values(was)){ d2 += x.d; if (!x.t && x.t + x.d > 0) c2++; if (x.t && x.t + x.d <= 0) c2--; } return {copies, cards, copies2: copies + d2, cards2: c2}; }
function renderImport(){
  const m = $('#main'); if (!m) return;
  m.innerHTML = `<div class="imp"><h1>Import cards</h1><div id="impbox"></div></div>`; impDraw();
}
function impDraw(focus){
  const box = $('#impbox'); if (!box) return;
  box.innerHTML = imp.busy ? `<div class="tile imp-t" role="status"><p><span class="spin"></span> ${esc(imp.busy)}</p></div>` : imp.step === 'look' ? impLook() : imp.step === 'done' ? impDone() : impStart();
  if (focus){ const f = box.querySelector(focus); if (f) f.focus({preventScroll: focus !== '.imp-err' && focus !== '#imph'}); }
}
const impUndoTile = () => !impUndo ? '' : `<div class="tile imp-t"><p>Your last import was on ${esc(hlpWhen(impUndo.at))}${impUndo.name ? `, from <b>${esc(impUndo.name)}</b>` : ''}.</p><button type="button" class="want" data-impdo="undo">Undo that import</button></div>`;
function impStart(){
  return `${imp.err ? `<p class="tile imp-t imp-err" role="alert" tabindex="-1">${esc(imp.err)}</p>` : ''}
  <div class="tile imp-t imp-drop" id="impdrop"><p class="imp-say">Put a Pikadex backup back, or bring in a list from another card app. You’ll see what would change before anything is saved.</p><label class="btn" for="impfile">Choose a file</label><input type="file" id="impfile" accept=".zip,.json,.csv,.tsv,.txt,application/zip,application/json,text/csv,text/plain" aria-describedby="impkinds"><p class="imp-desk">or drop it here</p></div>
  <div class="imp-2" id="impkinds"><section class="tile imp-t"><h2>A Pikadex backup</h2><p>The zip file from <a href="/account">My account</a>, under Download my data. It brings back your cards, Want list with target prices, sealed products and card photos.</p><p>Game money, virtual cards, trades and battles aren’t brought back.</p></section>
  <section class="tile imp-t"><h2>A list from another app</h2><p>Export your collection as a CSV file and choose it here. This was tested with real lists from Collectr, TCGplayer, TCG Collector, PriceCharting and Sorted. Your own spreadsheet works too if each row has a card name, number and set.</p></section></div>${impUndoTile()}`;
}
const IMP_HOW = [['fill', 'Fill in what’s missing', 'You end up with at least as many of each card as the file says. Nothing is taken away, and doing it twice adds nothing.'], ['add', 'Add on top', 'Every copy in the file is added to what you already have. Use this for cards you just got.'], ['match', 'Match the backup exactly', 'Your card counts become what they were in the backup. Cards you added since are taken off.']];
function impLook(){
  const b = imp.b, t = impTotals(), g = impBig(), chg = (a, c) => a === c ? a.toLocaleString() : `${a.toLocaleString()} → ${c.toLocaleString()}`, how = IMP_HOW.find(h => h[0] === imp.how);
  const by = new Map(); for (const r of imp.plan) (by.get(r[0]) || by.set(r[0], []).get(r[0])).push(r);
  const sets = [...by].sort((x, y) => impSetName(x[0]).localeCompare(impSetName(y[0]))), rows = imp.out || [], ok = rows.filter(r => r.ok), out = [...rows.filter(r => r.why), ...(b ? b.lost : [])], nm = b ? '' : imp.lay.app;
  const why = Object.keys(IMP_WHY).map(k => [k, out.filter(r => r.why === k)]).filter(x => x[1].length), notes = Object.keys(IMP_NOTE).map(k => [k, ok.filter(r => r.notes.includes(k))]).filter(x => x[1].length);
  const w = b ? impNewWant(b) : [], s = b ? impNewSeal(b) : [], p = b ? impNewPics(b) : [], extra = (imp.want ? w.length : 0) + (imp.seal ? s.length : 0) + (imp.pics ? p.length : 0);
  const tick = (id, on, n, text, none) => n ? `<label class="imp-ck"><input type="checkbox" data-impck="${id}"${on ? ' checked' : ''}><span>${text}</span></label>` : none ? `<p class="imp-none">${none}</p>` : '';
  const say = t.up || t.down ? [t.up && `${impN(t.up, 'copy')} to add`, t.down && `${impN(t.down, 'copy')} to take off`].filter(Boolean).join(', ') : extra ? 'No card counts change' : 'Nothing to save';
  return `${imp.err ? `<p class="tile imp-t imp-err" role="alert" tabindex="-1">${esc(imp.err)}</p>` : ''}
  <section class="tile imp-t"><h2 id="imph" tabindex="-1">What would change</h2><p>${b ? `Pikadex backup${b.made ? ' from ' + esc(hlpWhen(b.made)) : ''}${b.who ? `, ${esc(b.who)}’s account` : ''}.` : `${nm ? esc(nm) + ' list' : 'Your list'}: ${impN(ok.length, 'row')} matched${out.length ? `, <b>${impN(out.length, 'row')} left out</b>` : ''}.`} Nothing is saved yet.</p>
    <div class="coll-sum imp-sum"><div><span>Copies</span><b>${chg(g.copies, g.copies2)}</b></div><div><span>Different cards</span><b>${chg(g.cards, g.cards2)}</b></div></div>
    <div class="seg imp-how" role="group" aria-label="How to bring them in">${IMP_HOW.filter(h => h[0] !== 'match' || b).map(h => `<button type="button" data-imphow="${h[0]}" aria-pressed="${h[0] === imp.how}">${h[1]}</button>`).join('')}</div><p class="imp-why">${how[2]}</p>
    ${b ? tick('want', imp.want, w.length, `Want list: put back ${impN(w.length, 'item')}, with target prices`, b.want.length ? 'Everything on the backup’s Want list is already on yours.' : '') + tick('seal', imp.seal, s.length, `Sealed: put back ${impN(s.length, 'product')}`, b.sealed.length ? 'All the backup’s sealed products are already here.' : '') + tick('pics', imp.pics, p.length, `Put back ${impN(p.length, 'card photo')}`, '') : ''}</section>
  ${!b ? impDet('cols', 'How your columns were read', impCols, 'tile') : ''}
  ${why.length ? `<section class="tile imp-t"><h2>Left out</h2>${why.map(([k, L]) => impDet('why-' + k, `${IMP_WHY[k][0]} <span class="imp-c">${L.length.toLocaleString()}</span>`, () => (IMP_WHY[k][1] ? `<p>${IMP_WHY[k][1]}</p>` : '') + (k === 'set' && !b ? impAsk(L) : '') + impList('why-' + k, L, impRaw))).join('')}<button type="button" class="want" data-impdo="left">Save these rows as a file</button></section>` : ''}
  ${notes.length ? `<section class="tile imp-t"><h2>Worth a look</h2>${notes.map(([k, L]) => impDet('note-' + k, `${IMP_NOTE[k][0]} <span class="imp-c">${L.length.toLocaleString()}</span>`, () => `<p>${IMP_NOTE[k][1]}</p>` + impList('note-' + k, L, r => `${impCard(r.ok.code, r.ok.num, r.ok.f)}<span> · ${esc(impSetName(r.ok.code))} · row ${r.line}</span>`))).join('')}</section>` : ''}
  <section class="tile imp-t"><h2>Card by card</h2>${sets.length ? sets.map(([k, L]) => { const u = L.reduce((n, r) => n + Math.max(0, r[4] - r[3]), 0), d = L.reduce((n, r) => n + Math.max(0, r[3] - r[4]), 0);
    return impDet('set-' + k, `${esc(impSetName(k))} <span class="imp-c">${[u && '+' + u.toLocaleString(), d && '−' + d.toLocaleString()].filter(Boolean).join(' ')}</span>`, () => impList('set-' + k, L.slice().sort((x, y) => x[1] - y[1]), r => `${impCard(r[0], r[1], r[2])}<b class="imp-n${r[4] < r[3] ? ' less' : ''}">${r[3]} → ${r[4]}</b>`)); }).join('') : `<p>${Object.keys(imp.file).length ? 'You already have every card in this file.' : 'No cards in this file could be matched.'}</p>`}</section>
  <div class="dupbar tile imp-bar" role="group" aria-label="Save or cancel"><span class="dup-say">${say}</span><span class="imp-go"><button type="button" class="btn ghost" data-impdo="cancel">Cancel</button><button type="button" class="btn" data-impdo="save"${t.up || t.down || extra ? '' : ' disabled'}>Save</button></span></div>`;
}
const impCols = () => { const h = imp.lay.head, c = imp.lay.cols; return `<p>If something looks wrong, choose the right column from your file.</p><div class="imp-cols">${IMP_ASK.map(([k, l]) => `<label>${l}<select data-impcol="${k}"><option value="">Not in the file</option>${h.map((x, i) => `<option value="${i}"${c[k] === i ? ' selected' : ''}>${esc(x || 'Column ' + (i + 1))}</option>`).join('')}</select></label>`).join('')}</div>`; };
let impOpts = null;
function impAsk(L){   // one choice for each set name that wasn't known
  const m = new Map(); for (const r of L) if (r.v.set) m.set(r.v.set, (m.get(r.v.set) || 0) + 1);
  impOpts = impOpts || impIx.L.slice().sort((a, b) => a.e.n.localeCompare(b.e.n)).map(s => [s.code, s.e.n]);
  return `<div class="imp-cols">${[...m].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([n, c]) => `<label>${esc(n)} (${c})<select data-impset="${esc(n)}"><option value="">Leave out</option>${impOpts.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select></label>`).join('')}</div>`; }
function impDone(){
  const r = imp.res; return `<section class="tile imp-t"><h2 id="imph" tabindex="-1">${r.undone ? 'Undone' : 'Saved'}</h2>${r.lines.map(l => `<p>${esc(l)}</p>`).join('')}
    <div class="imp-go"><a class="btn" href="/#collection">See my cards</a><button type="button" class="btn ghost" data-impdo="again">Import another file</button>${impUndo && !r.undone ? '<button type="button" class="btn ghost" data-impdo="undo">Undo</button>' : ''}</div></section>`;
}

/* ---------- open, save, undo ---------- */
async function impReady(){   // what the page needs before a file can be read
  if (!ownedReady || !buyReady || !sealedLoaded) for (let i = 0; i < 80 && !(ownedReady && buyReady && sealedLoaded); i++) await new Promise(r => setTimeout(r, 250));
  if (!ownedReady || !buyReady || !sealedLoaded) throw new ImpBad('Your saved cards haven’t loaded yet, so there is nothing to compare with. Check your connection and try again.');
  await catLoad(); relInfo(); await setInfoFile; impIndex();
}
async function impTake(file){
  if (imp.busy) return; imp = IMP0(); imp.name = file.name; imp.busy = 'Reading your file…'; impOpen.clear(); impOpts = null; impDraw();
  try { await impReady(); const top = new Uint8Array(await file.slice(0, 4).arrayBuffer()); let text = null;
    if (top[0] === 0x50 && top[1] === 0x4b){ const z = await impZip(file), own = z.find(x => x.name === 'everything.json'), list = z.filter(x => /\.csv$/i.test(x.name) && !/^__MACOSX/.test(x.name));
      if (z.some(x => x.name === 'xl/workbook.xml')) throw new ImpBad('That is an Excel file. In Excel, choose Save As and pick CSV, then choose that file here.');
      if (own){ imp.b = impBackup(impJson(impText(await impUnzip(file, own)))); imp.b.zip = z; imp.b.src = file; }
      else if (list.length === 1) text = impText(await impUnzip(file, list[0]));
      else throw new ImpBad(list.length ? 'That zip has more than one list in it. Unzip it and choose one CSV file.' : 'There is no card list in that zip file.'); }
    else { if (file.size > IMP_MAX) throw new ImpBad('That file is too big to read here.'); text = impText(new Uint8Array(await file.arrayBuffer())); if (/^\uFEFF?\s*[{[]/.test(text)){ imp.b = impBackup(impJson(text)); text = null; } }
    if (text != null){ if (!text.trim()) throw new ImpBad('That file is empty.'); if (/\0/.test(text) || /^\s*(<|%PDF)/.test(text)) throw new ImpBad('That isn’t a list this page can read. Save it as a CSV file first.');
      imp.rows = impCsv(text); imp.lay = impLayout(imp.rows); if (imp.rows.length < 2) throw new ImpBad('That file has no rows of cards in it.'); if (!imp.lay.ok) impOpen.add('cols'); }
    else imp.file = imp.b.file;
    impWork(); imp.step = 'look';
    if (imp.rows && !imp.lay.ok) imp.err = 'I couldn’t tell which columns hold the card, its number and its set. Choose them below.';
  } catch (e){ if (!(e instanceof ImpBad)) console.error(e); const err = e instanceof ImpBad ? e.message : 'That file couldn’t be read. Try downloading it again.', n = imp.name; imp = IMP0(); imp.name = n; imp.err = err; }
  imp.busy = ''; if (view.name === 'import'){ impDraw(imp.err ? '.imp-err' : '#imph'); if (!imp.err) scrollTo(0, 0); }
}
function impJson(t){ try { return JSON.parse(t.replace(/^\uFEFF/, '')); } catch { throw new ImpBad('That backup file is damaged or didn’t finish downloading.'); } }
const impPairs = plan => { const c = {}; for (const [k, n, f, a, b] of plan) ((c[k] = c[k] || {})[n] = c[k][n] || {})[f] = [a, b]; return c; };
async function impSettle(){ flush(); for (let i = 0; i < 40 && Object.keys(pend).length; i++) await new Promise(r => setTimeout(r, 200)); if (Object.keys(pend).length) throw new ImpBad('Some of your last changes are still being saved. Wait a moment, then press Save again.'); }
const impFail = e => e instanceof ImpBad ? e.message : e && e.code === 'http_409' ? 'Your cards changed since this preview, maybe on another device. Nothing was saved. The preview is up to date now, so look again and press Save.' : e && e.code === 'quota_exceeded' ? 'That is too much to save in one go. Nothing was saved. Split the file and import it in parts.' : 'Couldn’t save. Nothing was changed. Check your connection and try again.';
async function impSave(){
  if (imp.busy || !db) return; const t0 = impTotals(), shown = JSON.stringify(imp.plan); imp.err = ''; imp.busy = 'Saving…'; impDraw();
  try { await impSettle(); impCount(); if (JSON.stringify(imp.plan) !== shown) throw {code: 'http_409'};
    const b = imp.b, x = {}, w = b && imp.want ? impNewWant(b) : [], s = b && imp.seal ? impNewSeal(b) : [], pics = b && imp.pics ? impNewPics(b) : [];
    for (const k of new Set(imp.plan.map(r => r[0]))){ const S = SETS[k]; if (S && S.temp) x[k] = {name: S.name, printed: S.printed, era: S.era, lang: S.tcg.lang, id: S.tcg.id, released: S.released || '', cards: S.cards.map(c => [c.num, c.name, S.img[c.num] || '', ...(c.lbl || c.fm ? [c.lbl || '', c.fm || 0] : [])])};
      else if (b && b.defs[k] && b.defs[k].extend && !xext[k]) x[k] = b.defs[k]; }
    const at = new Date().toISOString();
    if (imp.plan.length || w.length || s.length){ const r = await db.importAll({c: impPairs(imp.plan), x, buy: w, sealed: s});
      impKeep({at, srv: r.at, name: imp.name.slice(0, 80), c: impPairs(imp.plan), x: Object.keys(x).filter(k => !x[k].extend), buy: w.map(i => i.id), sealed: s.map(i => i.id)}); }
    const lines = [[t0.up && `Added ${impN(t0.up, 'copy')}`, t0.down && `${t0.up ? 'took' : 'Took'} off ${impN(t0.down, 'copy')}`].filter(Boolean).join(' and ') + (t0.cards ? `, across ${impN(t0.cards, 'card')} in ${impN(t0.sets, 'set')}.` : '')].filter(l => l);
    if (w.length) lines.push(`Put ${impN(w.length, 'item')} back on your Want list.`); if (s.length) lines.push(`Put back ${impN(s.length, 'sealed product')}.`);
    if (pics.length) lines.push(await impPics(b, pics));
    imp.step = 'done'; imp.res = {lines};
  } catch (e){ if (!(e instanceof ImpBad) && !(e && e.code)) console.error(e); if (e && e.code === 'http_409') await Promise.all(['owned', 'buylist', 'sealed'].map(k => db.reload(k).catch(() => {}))); impCount(); imp.err = impFail(e); }
  imp.busy = ''; if (view.name === 'import'){ impDraw(imp.err ? '.imp-err' : '#imph'); if (!imp.err) scrollTo(0, 0); }
}
// photos go one at a time through the same door as Snap's, after the cards are safely in; a day's limit stops it with the count so far
async function impPics(b, L){
  let n = 0, stop = ''; for (const p of L){ imp.busy = `Your cards are saved. Putting back photo ${n + 1} of ${L.length}…`; if (view.name === 'import') impDraw();
    try { const bytes = await impUnzip(b.src, b.zip.find(z => z.name === p.file), 1.8e6), a = await assets.upload(new Blob([bytes], {type: p.type})); await db.doc('photos/' + p.k).set({asset: a.id, finish: p.finish, taken: p.taken || new Date().toISOString()}); n++; }
    catch (e){ if (e && e.code === 'daily_cap'){ stop = ' That is today’s limit for photos. Import the same backup again tomorrow for the rest.'; break; } if (e && e.code === 'auth') throw e; } }
  return n === L.length ? `Put back ${impN(n, 'photo')}.` : `Put back ${n} of ${impN(L.length, 'photo')}.${stop || ' The others couldn’t be saved. Import the same backup again to try them.'}`;
}
// puts back the counts from before. A card changed since then is left as it is now, and said so
async function impTakeBack(){
  if (imp.busy || !impUndo || !db) return; const u = impUndo; imp = IMP0(); imp.busy = 'Undoing the import…'; impDraw();
  try { await impReady(); await impSettle(); const plan = []; let kept = 0, n = 0;
    for (const k in u.c) for (const num in u.c[k]) for (const f in u.c[k][num]){ const [a, b] = u.c[k][num][f], h = cnt(have(k, num), f); if (h !== b){ if (h !== a) kept++; continue; } plan.push([k, num, f, b, a]); n += Math.abs(b - a); }
    const more = (u.buy || []).length + (u.sealed || []).length, r = await db.importAll({c: impPairs(plan), x: {}, buy: [], sealed: [], undo: {x: u.x || [], buy: u.buy || [], sealed: u.sealed || [], at: u.srv}});
    for (const k of u.x || []) if (SETS[k] && !Object.keys((owned[k] || {}).c || {}).length){ SETS[k].temp = true; const i = ORDER.indexOf(k); if (i >= 0) ORDER.splice(i, 1); }
    impKeep(null); imp.step = 'done'; imp.res = {undone: true, lines: [`Your cards are back to how they were before that import (${impN(n, 'copy')} changed back).`, ...(kept ? [`${impN(kept, 'count')} you changed since then ${kept === 1 ? 'was' : 'were'} left as ${kept === 1 ? 'it is' : 'they are'}.`] : []), ...(more ? [r.took === more ? 'The Want list items and sealed products it put back are off again.' : `${r.took} of ${more} Want list items and sealed products it put back are off again. The others were changed or removed since then.`] : [])]};
  } catch (e){ if (!(e instanceof ImpBad) && !(e && e.code)) console.error(e); imp.err = e instanceof ImpBad ? e.message : 'Couldn’t undo it. Nothing was changed. Try again.'; }
  imp.busy = ''; if (view.name === 'import') impDraw(imp.err ? '.imp-err' : '#imph');
}
function impLeft(){   // the rows left out, as a file, with why
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }, L = [...(imp.out || []).filter(r => r.why), ...(imp.b ? imp.b.lost : [])];
  const text = '\ufeff' + [['Row', 'Set', 'Number', 'Card', 'Finish', 'Copies', 'Why it was left out'], ...L.map(r => [r.line || '', r.v.set || r.v.code, r.v.num, r.v.name, r.v.fin, r.v.qty, IMP_WHY[r.why][0]])].map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
  const a = document.createElement('a'), u = URL.createObjectURL(new Blob([text], {type: 'text/csv'})); a.href = u; a.download = 'pikadex-left-out.csv'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
}
function impWire(){
  const on = () => view.name === 'import';
  document.addEventListener('toggle', e => { const d = e.target; if (!on() || !d.matches || !d.matches('details.imp-d')) return; const id = d.dataset.imp;
    if (d.open === impOpen.has(id)) return; d.open ? impOpen.add(id) : impOpen.delete(id);
    if (d.open && d.children.length === 1){ const box = $('#impbox'), t = document.createElement('div'); t.innerHTML = impLook(); const n = t.querySelector(`details[data-imp="${CSS.escape(id)}"]`); if (n && box) while (n.children.length > 1) d.append(n.children[1]); } }, true);
  document.addEventListener('change', e => { if (!on()) return; const t = e.target, d = t.dataset;
    if (t.id === 'impfile'){ const f = t.files[0]; t.value = ''; if (f) impTake(f); }
    else if (d.impck){ imp[d.impck] = t.checked; impDraw(`[data-impck="${d.impck}"]`); }
    else if (d.impcol){ if (t.value === '') delete imp.lay.cols[d.impcol]; else imp.lay.cols[d.impcol] = +t.value; const c = imp.lay.cols; imp.err = c.num != null && (c.set != null || c.name != null) || c.name != null && c.set != null ? '' : 'Choose at least the card’s number and its set, or its name and its set.'; impWork(); impDraw(`[data-impcol="${d.impcol}"]`); }
    else if (d.impset){ if (t.value) imp.pick[d.impset] = t.value; impWork(); impDraw('[data-imp="why-set"] summary'); } });
  document.addEventListener('click', e => { if (!on()) return; const t = e.target.closest('[data-imphow],[data-impdo],[data-impmore]'); if (!t) return; const d = t.dataset;
    if (d.imphow){ imp.how = d.imphow; impCount(); impDraw(`[data-imphow="${d.imphow}"]`); }
    else if (d.impmore){ imp.more[d.impmore] = (imp.more[d.impmore] || 100) + 500; impDraw(); }
    else if (d.impdo === 'save') impSave(); else if (d.impdo === 'undo') impTakeBack(); else if (d.impdo === 'left') impLeft();
    else if (d.impdo === 'cancel' || d.impdo === 'again'){ imp = IMP0(); impOpen.clear(); impDraw(); scrollTo(0, 0); } });
  for (const ev of ['dragover', 'drop']) document.addEventListener(ev, e => { if (!on() || imp.step !== 'pick' || !e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return; e.preventDefault(); if (ev === 'drop' && e.dataTransfer.files[0]) impTake(e.dataTransfer.files[0]); });
}
if (typeof document !== 'undefined') impWire();
