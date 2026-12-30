// Checks Snap card-recognition parser, matcher, scoring, catalog search, rotation-selection,
// and per-set/per-card valid finish rules against public/sets.json and public/setinfo.json.
// Run: node tools/test/snap-check.mjs   (exits 1 on any failure)
import { readFileSync } from 'node:fs';

const coreSrc = ['core', 'snap'].map(f => readFileSync(new URL('../../pages/' + f + '.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n')).join('\n');   // Snap is its own file since v87
const workerSrc = readFileSync(new URL('../../src/worker.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const setsData = JSON.parse(readFileSync(new URL('../../public/sets.json', import.meta.url), 'utf8'));
const setInfoData = JSON.parse(readFileSync(new URL('../../public/setinfo.json', import.meta.url), 'utf8'));

const grab = (src, re) => { const m = src.match(re); if (!m) throw new Error('not found: ' + re); return m[0]; };

const code = [
  grab(coreSrc, /const EXTRA = [^\n]+/),
  grab(coreSrc, /const ALL_HOLO_SETS = [^\n]+/),
  grab(coreSrc, /const SV_HOLO_RARE_ERAS = [^\n]+/),
  grab(coreSrc, /const HOLO_RAR_RX = [^\n]+/),
  grab(coreSrc, /const HOLO_NAME_RX = [^\n]+/),
  grab(coreSrc, /function cardRarOf\([\s\S]*?\n\}/),
  grab(coreSrc, /function isHoloBase\([\s\S]*?\n\}/),
  grab(coreSrc, /function defaultFinishOf\([^\n]+/),
  grab(coreSrc, /function finsOf\([\s\S]*?\n\}/),
  grab(coreSrc, /function finsWithOwned\([\s\S]*?\n\}/),
  readFileSync(new URL('../../public/pxcalc.js', import.meta.url), 'utf8').replace("(typeof window === 'undefined' ? globalThis : window)", '(globalThis)'),   // v179: PXC
  grab(coreSrc, /function priceOf\([^\n]+/),
  grab(coreSrc, /function cnt\([^\n]+/),
  grab(coreSrc, /const ERAS = \[[\s\S]*?\n\];/),
  grab(coreSrc, /function eraOf\([\s\S]*?\n\}/),
  grab(coreSrc, /function relRank\([^\n]+/),
  grab(coreSrc, /const norm = [^\n]+/),
  grab(coreSrc, /const norm2 = [^\n]+/),
  grab(coreSrc, /const FIN_FROM_READ = [^\n]+/),
  grab(coreSrc, /const SNAP_BARE_SUFFIX = [^\n]+/),
  grab(coreSrc, /function snapParseNum\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapMatchSet\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapEraIdx\([\s\S]*?\n\}/),
  grab(coreSrc, /function matchCard\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapIsGuess\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapPickFinish\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapFinKnown\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapItemScore\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapPassScore\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapBox\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapTurnBox\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapTurnIdx\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapLooksSideways\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapArtSure\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapFindCardsIn\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapGrid\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapFineFit\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapPickBestPass\([\s\S]*?\n\}/),
  grab(coreSrc, /function cardOf\([^\n]+/),
  grab(coreSrc, /const SNAP_FEAT = [^\n]+/),
  'const FP_W = 18, FP_H = 25;',
  grab(coreSrc, /function fpSatOf\([\s\S]*?\n\}/),
  grab(coreSrc, /function fpGrid\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapFeat\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapFpRead\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapFpCode\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapFpNear\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapPicMerge\([\s\S]*?\n\}/),
  grab(coreSrc, /const SNAP_ENERGY = [^\n]+/),
  grab(coreSrc, /function snapPicPlaces\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapPicSettle\([\s\S]*?\n\}/),
  grab(coreSrc, /const SNAP_PH_MIN = [^\n]+/),
  grab(coreSrc, /function snapShotFeats\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapShotScore\([\s\S]*?\n\}/),
  grab(coreSrc, /function snapSearchCatalog\([\s\S]*?\n\}/),
].join('\n\n');

const SETS = setsData.sets;
const ORDER = Object.keys(SETS).sort((a, b) => SETS[a].name.localeCompare(SETS[b].name));
const setInfoMemo = setInfoData.sets;
const api = new Function('SETS', 'ORDER', 'setInfoMemo', code + '\nreturn { SNAP_PH_MIN, snapFeat, fpGrid, snapShotFeats, snapShotScore, snapFpRead, snapFpNear, fpSatOf, snapPicMerge, snapPicPlaces, snapPicSettle, snapParseNum, snapMatchSet, matchCard, snapIsGuess, snapPickFinish, snapFinKnown, snapItemScore, snapPassScore, snapBox, snapTurnBox, snapTurnIdx, snapLooksSideways, snapArtSure, snapFindCardsIn, snapGrid, snapFineFit, snapPickBestPass, snapSearchCatalog, finsOf, defaultFinishOf, finsWithOwned, priceOf };')(SETS, ORDER, setInfoMemo);

let bad = 0;
const ok = (c, msg) => { if (!c) { bad++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const cardOf = (code, num) => SETS[code] && SETS[code].cards.find(c => c.num === num);

// 1. Collector number parsing
let p = api.snapParseNum('SV098/SV122');
ok(p.pre === 'SV' && p.num === 98 && p.tot === 122, 'parse SV098/SV122');
p = api.snapParseNum('TG03/TG30');
ok(p.pre === 'TG' && p.num === 3 && p.tot === 30, 'parse TG03/TG30');
p = api.snapParseNum('GG30/GG70');
ok(p.pre === 'GG' && p.num === 30 && p.tot === 70, 'parse GG30/GG70');
p = api.snapParseNum('SWSH224');
ok(p.pre === 'SWSH' && p.num === 224 && p.tot === null, 'parse SWSH224');
p = api.snapParseNum('R/RGB');
ok(p.lbl === 'R/RGB' && p.num === null, 'parse R/RGB');
p = api.snapParseNum('MEW EN 005/165');
ok(p.setHint === 'MEW' && p.num === 5 && p.tot === 165 && p.pre === '', 'parse MEW EN 005/165');

// 2. Letter-prefixed matches against full catalog
let cands = api.matchCard({ name: 'Oranguru', number: 'SV098/SV122', setName: '', sure: true });
ok(cands[0] && cands[0].code === 'SHFSV' && cands[0].num === 98 && !api.snapIsGuess({ sure: true }, cands[0]), 'Oranguru SV098/SV122 -> SHFSV 98 (confident)');

cands = api.matchCard({ name: 'Melmetal V', number: 'SWSH224', setName: '', sure: true });
ok(cands[0] && cands[0].code === 'SWSHP' && cands[0].num === 224 && !api.snapIsGuess({ sure: true }, cands[0]), 'Melmetal V SWSH224 -> SWSHP 224 (confident)');


for (const [name, no, num] of [['Mew', 'MEP EN 105', 105], ['Mew', 'MEP105', 105], ['Mew', '105', 105], ['Mewtwo', 'MEP EN 104', 104], ['Pikachu', 'MEP 093', 93]]) {
  cands = api.matchCard({ name, number: no, setName: '', sure: true });
  ok(cands[0] && cands[0].code === 'MEP' && cands[0].num === num && !api.snapIsGuess({ sure: true }, cands[0]), `${name} "${no}" -> MEP ${num} (confident)`); }
{ const read = { name: 'Mew', number: 'MEP EN 105', sure: true }, art = (l, a) => l.map((c, i) => ({ ...c, art: i ? a[1] : a[0] })), l = api.matchCard(read), plain = api.matchCard({ ...read, number: '105' });
  ok(api.snapArtSure({ read, cands: art(l, [0.55, 0.69]) }) === true, 'name, number and set letters all read: sure, though glare makes another Mew look closer');
  ok(api.snapArtSure({ read, cands: art(plain, [0.55, 0.69]) }) === false, 'without the set letters it stays a guess');
  ok(api.snapArtSure({ read: { ...read, sure: false }, cands: art(l, [0.55, 0.69]) }) === false, 'an unsure reading stays a guess');
  ok(api.snapArtSure({ read, cands: art(l, [0.3, 0.69]) }) === false, 'a picture that does not fit at all stays a guess'); }

cands = api.matchCard({ name: 'Charizard', number: 'TG03/TG30', setName: '', sure: true });
ok(cands[0] && cands[0].code === 'LORTG' && cands[0].num === 3 && !api.snapIsGuess({ sure: true }, cands[0]), 'Charizard TG03/TG30 -> LORTG 3');

cands = api.matchCard({ name: 'Pikachu', number: 'GG30/GG70', setName: '', sure: true });
ok(cands[0] && cands[0].code === 'CRZGG' && cands[0].num === 30 && !api.snapIsGuess({ sure: true }, cands[0]), 'Pikachu GG30/GG70 -> CRZGG 30');

cands = api.matchCard({ name: 'Mew', number: 'R/RGB', setName: '', sure: true });
ok(cands[0] && cands[0].code === '30C' && cands[0].num === 159 && !api.snapIsGuess({ sure: true }, cands[0]), 'Mew R/RGB -> 30C 159');

// 3. Japanese name handling
cands = api.matchCard({ name: 'リザードン', number: '006/165', setName: '', sure: false });
ok(cands.length > 0 && cands[0].code === 'MEW' && cands[0].num === 6, 'リザードン 006/165 -> MEW 6 Charizard ex');

cands = api.matchCard({ name: 'ドラパルトex', number: '130/187', setName: '', sure: false });
ok(cands.length > 0 && api.snapIsGuess({ sure: false }, cands[0]), 'ドラパルトex 130/187 (untracked total 187) flagged as guess (include: false)');
ok(cands.every(x => x.num === 130) && /\bex$/i.test(cardOf(cands[0].code, cands[0].num).name), 'ドラパルトex 130/187 matches num 130 ex cards instead of random substring matches');

cands = api.matchCard({ name: 'ドラパルトex', number: '130/167', setName: '', sure: true });
ok(cands[0] && cands[0].code === 'TWM' && cands[0].num === 130, 'ドラパルトex 130/167 -> TWM 130 Dragapult ex');

// 4. Token-boundary matching: Mew must not match Mewtwo
cands = api.matchCard({ name: 'Mew', number: '', setName: '', sure: false });
ok(cands.length > 0 && cands.every(x => !/mewtwo/i.test(cardOf(x.code, x.num).name)), 'Mew does not match Mewtwo');
ok(api.snapIsGuess({ sure: true }, cands[0]), 'Mew with no number is flagged as guess (include: false)');

// 5. Shorthand set-name matching ("151", "Pokemon 151")
cands = api.matchCard({ name: 'Charmeleon', number: '', setName: '151', sure: false });
ok(cands[0] && cands[0].code === 'MEW', 'set shorthand "151" matches Scarlet & Violet 151 (MEW)');

cands = api.matchCard({ name: 'Charmeleon', number: '005/165', setName: 'Pokemon 151', sure: true });
ok(cands[0] && cands[0].code === 'MEW' && cands[0].num === 5 && !api.snapIsGuess({ sure: true }, cands[0]), '"Pokemon 151" + 005/165 -> MEW 5 (confident)');

// 6. Tie-breaking & low-confidence include: false
cands = api.matchCard({ name: 'Charizard', number: '', setName: '', sure: false });
ok(cands[0] && cands[0].code !== 'DRM', 'Charizard tie-break prefers newer era over alphabetical Dragon Majesty');
ok(api.snapIsGuess({ sure: false }, cands[0]), 'unnumbered Charizard flagged as guess (include: false)');

const lowConf = api.matchCard({ name: 'Raichu', number: '36', setName: '', sure: false });
ok(api.snapIsGuess({ sure: false }, lowConf[0]), 'sure: false with partial score (<13) stays flagged as guess (include: false)');

// 7. Valid finishes per set and per card (finsOf, defaultFinishOf, finsWithOwned, priceOf)
ok(SETS['30C'].cards.every(c => { const f = api.finsOf(c, '30C'); return f.length === 1 && f[0] === 'H' && api.defaultFinishOf(c, '30C') === 'H' && api.priceOf(c, 'H') === c.reg; }), '30th Celebration (30C): all 161 cards holo-only (no R) and resolve price via c.reg');
ok(SETS['30CC'].cards.every(c => { const f = api.finsOf(c, '30CC'); return f.length === 1 && f[0] === 'H' && api.defaultFinishOf(c, '30CC') === 'H' && api.priceOf(c, 'H') === c.reg; }), '30th Classic Collection (30CC): all 30 cards holo-only and resolve price');
ok(SETS.CEL.cards.every(c => api.finsOf(c, 'CEL').join(',') === 'H'), 'Celebrations (CEL): all holo-only');
ok(SETS.SHFSV.cards.every(c => api.finsOf(c, 'SHFSV').join(',') === 'H'), 'Shining Fates Shiny Vault (SHFSV): all holo-only');
ok(SETS.M21.cards.every(c => api.finsOf(c, 'M21').join(',') === 'R,H'), 'McDonald\'s 2021 (M21): keeps both R and H');

// Backward compatibility for legacy owned counts under R on holo-only 30C card
const c30_6 = cardOf('30C', 6);
ok(api.finsWithOwned(c30_6, '30C', { R: 2 }).join(',') === 'H,R', 'legacy owned R count on 30C card stays visible via finsWithOwned');
ok(api.finsWithOwned(c30_6, '30C', { R: 0 }).join(',') === 'H', 'once legacy R count is 0, 30C card shows only H');

// Standard commons/uncommons vs S&V Rare vs ex/SIR vs pre-S&V Holo Rare / non-holo Rare
const mew5 = cardOf('MEW', 5); // Uncommon with rh
ok(api.finsOf(mew5, 'MEW').join(',') === 'R,RH' && api.defaultFinishOf(mew5, 'MEW') === 'R', 'MEW 5 Charmeleon (Uncommon) -> R,RH (no bogus H), default R');
const mewRare = SETS.MEW.cards.find(c => setInfoMemo.MEW.rar[c.num] === 'Rare' && c.rh != null);
ok(mewRare && api.finsOf(mewRare, 'MEW').join(',') === 'H,RH' && api.defaultFinishOf(mewRare, 'MEW') === 'H', 'S&V Rare (MEW) -> H,RH (holo rare + rev), default H');
const mewEx = cardOf('MEW', 6); // Charizard ex (Double Rare, no rh)
ok(api.finsOf(mewEx, 'MEW').join(',') === 'H' && api.defaultFinishOf(mewEx, 'MEW') === 'H', 'MEW 6 Charizard ex -> H only, default H');
const mewSir = cardOf('MEW', 199); // Charizard ex SIR
ok(api.finsOf(mewSir, 'MEW').join(',') === 'H' && api.defaultFinishOf(mewSir, 'MEW') === 'H', 'MEW 199 Charizard ex SIR -> H only, default H');
const evoRaichu = cardOf('EVO', 36); // XY Evolutions Rare Holo with rh
ok(api.finsOf(evoRaichu, 'EVO').join(',') === 'H,RH' && api.defaultFinishOf(evoRaichu, 'EVO') === 'H', 'EVO 36 Raichu (Rare Holo) -> H,RH, default H');
const evoNonHoloRare = SETS.EVO.cards.find(c => setInfoMemo.EVO.rar[c.num] === 'Rare' && c.rh != null);
ok(evoNonHoloRare && api.finsOf(evoNonHoloRare, 'EVO').join(',') === 'R,RH' && api.defaultFinishOf(evoNonHoloRare, 'EVO') === 'R', 'EVO non-holo Rare -> R,RH, default R');

// 8. Snap finish selection & uncertain/unknown/invalid fallback
ok(api.snapPickFinish(c30_6, '30C', 'regular', true) === 'H', 'single-finish 30C card always locks to H even if model says regular');
ok(api.snapPickFinish(c30_6, '30C', 'unknown', false) === 'H', 'single-finish 30C card locks to H on unknown');
ok(api.snapPickFinish(mewEx, 'MEW', 'reverse', true) === 'H', 'single-finish ex card always locks to H');
ok(api.snapPickFinish(mew5, 'MEW', 'reverse', true) === 'RH', 'MEW 5 accepts reverse when finishSure: true');
ok(api.snapPickFinish(mew5, 'MEW', 'reverse', false) === 'R', 'MEW 5 falls back to default R when finishSure: false');
ok(api.snapPickFinish(mew5, 'MEW', 'unknown', false) === 'R', 'MEW 5 falls back to default R when finish is unknown');
ok(api.snapPickFinish(mew5, 'MEW', 'holo', true) === 'R', 'MEW 5 falls back to default R when model picks invalid holo');
ok(api.snapPickFinish(evoRaichu, 'EVO', 'unknown', false) === 'H', 'EVO 36 Holo Rare falls back to its standard H on unknown');
ok(api.snapPickFinish(evoRaichu, 'EVO', 'regular', true) === 'H', 'EVO 36 Holo Rare falls back to H when model picks invalid regular');
ok(api.snapPickFinish(evoRaichu, 'EVO', 'reverse', true) === 'RH', 'EVO 36 Holo Rare accepts reverse when finishSure: true');
const preCardWithPB = SETS.PRE.cards.find(c => c.x && 'PB' in c.x);
ok(preCardWithPB && api.snapPickFinish(preCardWithPB, 'PRE', 'pokeball', true) === 'PB', 'PRE card with PB accepts pokeball when finishSure: true');
ok(preCardWithPB && api.snapPickFinish(preCardWithPB, 'PRE', 'pokeball', false) === api.defaultFinishOf(preCardWithPB, 'PRE'), 'PRE card falls back to default when finishSure: false');

// 9. Rotation retry & best-pass selection
const strongItem = { read: { name: 'Raichu', number: '36/108', sure: true }, cands: api.matchCard({ name: 'Raichu', number: '36/108', setName: '', sure: true }), guess: false };
const weakItem = { read: { name: 'Raichu', number: '', sure: false }, cands: api.matchCard({ name: 'Raichu', number: '', setName: '', sure: false }), guess: true };
// v65: the photo is turned only when no card was found (runSnap); the picture check decides how sure a card is
const A = (art, extra = {}) => ({ code: 'X', num: 1, sc: 6, exact: 1, numHit: 0, art, ...extra });
ok(api.snapArtSure({ cands: [A(0.5, { numHit: 1 }), A(0.2)] }) === true, 'number and picture agree -> sure');
ok(api.snapArtSure({ cands: [A(0.8), A(0.79)] }) === null, 'reprint with the same art -> not sure (number or person decides)');
ok(api.snapArtSure({ cands: [A(0.8), A(0.6)] }) === true, 'clear picture winner -> sure');
ok(api.snapArtSure({ cands: [A(0.62), A(0.55)] }) === null, 'close picture scores -> not sure');
ok(api.snapArtSure({ cands: [A(0.4)] }) === true && api.snapArtSure({ cands: [A(0.2)] }) === null, 'only print with the name: sure only if the picture fits');
ok(api.snapArtSure({ cands: [A(null)] }) === null, 'no picture loaded -> leaves it to the text rules');
ok(api.snapArtSure({ cands: [A(0.43, { numHit: 1 }), A(0.6)] }) === false, 'number read but another print looks clearly more like it -> guess');
ok(api.snapArtSure({ cands: [A(0.70, { numHit: 1 }), A(0.73)] }) === null, 'number read but another print looks a bit more like it -> not sure');
ok(JSON.stringify(api.snapBox([0.1, 0.2, 0.3, 0.3], 1000, 1000)) === '[0.1,0.2,0.3,0.3]', 'snapBox keeps fraction boxes');
ok(JSON.stringify(api.snapBox([100, 200, 300, 300], 1000, 1000)) === '[0.1,0.2,0.3,0.3]', 'snapBox turns pixel boxes into fractions');
ok(api.snapBox([0.5, 0.6, 0.9, 0.95], 1, 1).map(x => +x.toFixed(2)).join() === '0.5,0.6,0.4,0.35', 'snapBox turns corner boxes into x, y, w, h');
// v65.1: cards lying on their side, and reprints the printed card count tells apart
ok(api.snapTurnIdx(0, 9, 90) === 2 && api.snapTurnIdx(0, 9, 270) === 6 && api.snapTurnIdx(0, 9, 180) === 8 && api.snapTurnIdx(4, 9, 90) === 4, 'snapTurnIdx: top-left card lands top-right / bottom-left / bottom-right; the middle stays');
ok(api.snapTurnBox([0, 0, 0.2, 0.3], 90).map(x => +x.toFixed(2)).join() === '0.7,0,0.3,0.2', 'snapTurnBox: a top-left box turned a quarter right lands top-right, width and height swapped');
ok(api.snapTurnBox(api.snapTurnBox([0.1, 0.2, 0.3, 0.4], 90), 270).map(x => +x.toFixed(2)).join() === '0.1,0.2,0.3,0.4', 'snapTurnBox: turning right then left gives the box back');
ok(api.snapArtSure({ cands: [A(0.87, { totHit: 1 }), A(0.876)] }) === true, 'same-art print from a set with another card count -> the count decides, sure');
ok(api.snapArtSure({ cands: [A(0.87), A(0.876)] }) === null, 'same-art print and no card count read -> not sure');
ok(api.snapArtSure({ cands: [A(0.47, { numHit: 1, exact: 0 }), A(0.34)] }) === null, 'number read but the name does not match and the picture is weak -> not sure');
ok(api.snapArtSure({ cands: [A(0.70), A(0.55)] }) === null, 'picture 0.70 with a clear gap is not enough on its own (wrong cards reach 0.74 on real photos)');
const P = (W, H, boxes) => ({ rotCv: { width: W, height: H }, items: boxes.map(box => ({ read: { box } })) });
ok(api.snapLooksSideways(P(4032, 3024, [[0, 0, 0.33, 0.33], [0.33, 0, 0.33, 0.33]])) === true, 'landscape photo, 3 x 3 boxes -> cards lying on their side');
ok(api.snapLooksSideways(P(3024, 4032, [[0, 0, 0.33, 0.33], [0.33, 0, 0.33, 0.33]])) === false && api.snapLooksSideways(P(4032, 3024, [[0, 0, 1, 1]])) === false, 'upright page, or one whole-photo box -> not sideways');
const win = api.snapPickBestPass([{ rot: 0, items: [weakItem] }, { rot: 90, items: [strongItem] }, { rot: 270, items: [] }]);
ok(win && win.rot === 90, 'snapPickBestPass selects the 90° confident pass');

// 10. Inline catalog search
let hits = api.snapSearchCatalog('SWSH224');
ok(hits[0] && hits[0].code === 'SWSHP' && hits[0].num === 224, 'inline search finds SWSH224');
hits = api.snapSearchCatalog('SV098/SV122');
ok(hits[0] && hits[0].code === 'SHFSV' && hits[0].num === 98, 'inline search finds SV098/SV122');
hits = api.snapSearchCatalog('R/RGB');
ok(hits[0] && hits[0].code === '30C' && hits[0].num === 159, 'inline search finds R/RGB');
hits = api.snapSearchCatalog('005/165');
ok(hits[0] && hits[0].code === 'MEW' && hits[0].num === 5, 'inline search finds 005/165');

// 11. Worker prompt & response checks
ok(/rotated|upside down/i.test(workerSrc), 'worker READ_PROMPT mentions rotated/upside down cards');
ok(/Japanese.*English/i.test(workerSrc), 'worker READ_PROMPT asks for English name on Japanese cards');
ok(/"pokeball"[\s\S]*"masterball"/i.test(workerSrc), 'worker READ_PROMPT includes pokeball and masterball finishes');
ok(/"unknown"/.test(workerSrc) && /finishSure/.test(workerSrc), 'worker READ_PROMPT & readCards support unknown finish and finishSure');

// 12. v66 loose cards: outlines found on a plain bed (made-up picture: grey bed, light cards)
{
  const W = 700, H = 450, d = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++){ d[i * 4] = 95 + (i % 7); d[i * 4 + 1] = 90; d[i * 4 + 2] = 85; d[i * 4 + 3] = 255; }
  // a card: centre, long side, clockwise turn (0 = upright); dark: the first quarter of its length is near the bed colour, edge and all
  const card = (cx, cy, L, deg, dark) => { const a = deg * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), hw = L * 63 / 88 / 2, hh = L / 2;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){ const dx = x - cx, dy = y - cy, p = dx * ux + dy * uy, q = -dx * uy + dy * ux;
      if (Math.abs(p) > hw || Math.abs(q) > hh) continue;
      const v = dark && q < -hh * 0.5 ? 100 : 210, j = (y * W + x) * 4;
      d[j] = v; d[j + 1] = v; d[j + 2] = v - 10; } };
  card(80, 100, 110, 0); card(220, 100, 110, 90); card(360, 110, 110, 12); card(500, 110, 110, 90, true);
  card(100, 320, 110, 3); card(225, 320, 110, 177);
  // two cards end to end (touching), lying on their side
  card(470, 330, 110, 90); card(580, 330, 110, 90);
  // a card cut off by the photo's edge
  card(330, 405, 110, 0);
  const r = api.snapFindCardsIn(d, W, H);
  const near = (x, y) => r.find(c => Math.hypot(c.cx - x, c.cy - y) < 8);
  const turn = (c, deg) => c && Math.abs(((c.deg - deg) % 180 + 270) % 180 - 90) < 3;
  ok(r.length === 8, 'loose cards: 8 whole cards found, the cut-off one left out (got ' + r.length + ')');
  ok(turn(near(80, 100), 0) && turn(near(220, 100), 90) && turn(near(360, 110), 12), 'loose cards: each turn found (0, 90, 12 degrees)');
  ok(near(500, 110) && Math.abs(near(500, 110).L - 110) < 8, 'loose cards: a card with a dark end lost to the bed is made full length');
  ok(near(470, 330) && near(580, 330), 'loose cards: two touching cards end to end are split in two');
  ok(r.every(c => Math.abs(c.L - 110) < 10), 'loose cards: every card the right size');
}

// v75. Naming a loose card from its picture (public/snapfp.bin, snapPicMerge)
// (this copy ships an empty snapfp.bin: the real list is worked out from card scans)
if (readFileSync(new URL('../../public/snapfp.bin', import.meta.url)).length) {
  const fb = readFileSync(new URL('../../public/snapfp.bin', import.meta.url)), ix = api.snapFpRead(fb.buffer.slice(fb.byteOffset, fb.byteOffset + fb.length));
  const inList = new Set(ix.keys.map(k => k.join('|'))), all = Object.entries(SETS).flatMap(([c, s]) => s.cards.map(k => c + '|' + k.num));
  const gone = all.filter(k => !inList.has(k));
  ok(gone.length <= all.length * 0.01, `the picture list has the app's cards (${all.length - gone.length} of ${all.length}; when sets are added, run tools/build-snapfp.mjs)`);
  ok(ix.refs.length === ix.keys.length * ix.D && fb.length < 4e6, 'the picture list is whole and under 4 MB');
  // a made-up picture runs through the whole search
  const W = 100, H = 140, d = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < d.length; i++) d[i] = (i * 7919) % 251;
  ok(api.snapFpNear(ix, api.fpSatOf(d, W, H)).near.length === 16, 'the search gives 16 near cards');
  const pic = (code, num, art) => ({ code, num, art, sc: 0, price: 0 }), rd = (code, num, o = {}) => ({ code, num, sc: 10, ...o });
  let it = { cands: [] };
  ok(api.snapPicMerge(it, [pic('ASC', 4, 0.83), pic('BRS', 46, 0.63)]) === true && it.cands[0].code === 'ASC', 'no AI, a clear picture: named and sure');
  it = { cands: [] };
  ok(api.snapPicMerge(it, [pic('m1S', 15, 0.874), pic('MEG', 32, 0.861), pic('ASR', 38, 0.62)]) === false && it.cands[0].code === 'MEG', 'no AI, same art in English and Japanese: English first, marked as a guess');
  it = { cands: [] };
  ok(api.snapPicMerge(it, [pic('DAA', 31, 0.598), pic('SVI', 41, 0.596)]) === false && it.cands.length === 2, 'no AI, unclear picture: a guess');
  it = { cands: [rd('MEG', 130, { numHit: 1 }), rd('SVI', 194)] };
  ok(api.snapPicMerge(it, [pic('SVI', 194, 0.773), pic('MEG', 130, 0.769), pic('CEC', 173, 0.69)]) === true && it.cands[0].code === 'MEG', 'same art twice, the AI read the number: that print, sure');
  it = { cands: [rd('BRS', 46, { numHit: 1 })] };
  ok(api.snapPicMerge(it, [pic('ASC', 4, 0.83), pic('BRS', 46, 0.63)]) === true && it.cands[0].code === 'ASC' && it.cands[1].code === 'BRS', 'the AI misread the card, the picture is clear: the picture wins, the reading stays in the list');
  it = { cands: [rd('BRS', 46)] };
  ok(api.snapPicMerge(it, [pic('DAA', 31, 0.55), pic('SVI', 41, 0.54)]) === null && it.cands[0].code === 'BRS', 'unclear picture: the AI reading keeps its place');
  it = { cands: [rd('BRS', 46)] };
  ok(api.snapPicMerge(it, []) === null && it.cands.length === 1, 'no pictures: nothing changes');
  // v77.1, from the bed photo with the real AI: it read names but no numbers
  it = { read: { name: 'Mantine' }, cands: [rd('m1S', 15), rd('MEG', 32)] };
  ok(api.snapPicMerge(it, [pic('m1S', 15, 0.874), pic('MEG', 32, 0.861), pic('ASR', 38, 0.62)]) === false && it.cands[0].code === 'MEG', 'only the name read, same art in English and Japanese: English first, a guess');
  it = { read: { name: 'Mantine' }, cands: [rd('MEG', 32), rd('m1S', 15, { numHit: 1 })] };
  ok(api.snapPicMerge(it, [pic('m1S', 15, 0.874), pic('MEG', 32, 0.861), pic('ASR', 38, 0.62)]) === true && it.cands[0].code === 'm1S', 'the Japanese print, its number read: stays first');
  it = { read: { name: 'Ninetales' }, cands: [rd('OBF', 199), rd('30C', 10)] };
  ok(api.snapPicMerge(it, [pic('CRI', 9, 0.65), pic('DLR', 96, 0.645), pic('PAL', 214, 0.614)]) === null && it.cands[0].code === 'CRI' && it.cands.filter(x => x.code === 'CRI').length === 1, 'unclear picture, but the nearest one has the name the AI read: that print first');
  it = { read: { name: 'Ninetales' }, cands: [rd('OBF', 199, { numHit: 1 })] };
  ok(api.snapPicMerge(it, [pic('CRI', 9, 0.65), pic('DLR', 96, 0.645), pic('PAL', 214, 0.614)]) === null && it.cands[0].code === 'OBF', 'the same, but the AI read a number that fits: its print stays first');
}

// v76. Binder pages with no AI: a few found outlines give all the pockets; the text tells two prints of the same art apart
{
  const at = (i, j, deg = 0) => ({ cx: 300 + i * 230, cy: 400 + j * 312, L: 295, Wd: 211, deg }), W = 1050, H = 1400;
  let g = api.snapGrid([at(0, 0), at(2, 1, 179), at(1, 2, -1)], W, H);
  ok(g.length === 9 && g.filter(c => c.found).length === 3, 'binder page: three outlines give nine pockets (got ' + g.length + ')');
  ok(g.every(c => Math.abs(c.deg) < 5), 'binder page: every pocket the same way up');
  ok([0, 1, 2].every(j => [0, 1, 2].every(i => g.some(c => Math.hypot(c.cx - at(i, j).cx, c.cy - at(i, j).cy) < 15))), 'binder page: the pockets are where the cards are');
  // the same page on its side
  g = api.snapGrid([at(0, 0), at(2, 1), at(1, 2)].map(c => ({ ...c, cx: H - c.cy, cy: c.cx, deg: c.deg + 90 })), H, W);
  ok(g.length === 9 && g.every(c => Math.abs(c.deg - 90) < 5), 'binder page on its side: nine pockets');
  // the picture and the text box of a card, seen as two small cards on their side
  g = api.snapGrid([at(0, 0), at(1, 0), { cx: 300, cy: 330, L: 200, Wd: 143, deg: 90 }, { cx: 300, cy: 475, L: 200, Wd: 143, deg: 90 }, { cx: 530, cy: 330, L: 200, Wd: 143, deg: 90 }, { cx: 530, cy: 475, L: 200, Wd: 143, deg: 90 }], W, H);
  ok(g.length && g.every(c => c.L > 280), 'binder page: half-card outlines are ignored');
  ok(api.snapGrid([], W, H).length === 0 && api.snapGrid([{ cx: 600, cy: 700, L: 1300, Wd: 930, deg: 0 }], W, H).length === 0, 'no outline, or one that fills the photo: no page');
  const print = seed => { const o = new Float32Array(150 * 210); let r = seed; for (let y = 0; y < 210; y += 4) for (let x = 0; x < 150; x += 4){ r = (r * 48271) % 2147483647; const v = (y < 100 ? ((x * x * 7 + y * y * 13 + x * y) % 41) : r % 41) - 20; for (let a = 0; a < 4 && y + a < 210; a++) for (let b = 0; b < 4 && x + b < 150; b++) o[(y + a) * 150 + x + b] = v; } return { o, w: 150, h: 210 }; };
  const A = print(7), B = print(99), O = { o: new Float32Array(168 * 235), w: 168, h: 235 };
  for (let y = 0; y < 210; y++) for (let x = 0; x < 150; x++) O.o[(y + 12) * 168 + x + 9] = A.o[y * 150 + x];
  const fa = api.snapFineFit(O, A), fb2 = api.snapFineFit(O, B);
  ok(fa > 0.6 && fb2 < fa - 0.3, 'same picture, other text: the text tells the prints apart (' + fa.toFixed(2) + ' and ' + fb2.toFixed(2) + ')');
}

// Which cards Snap asks about before adding them (snapFinKnown)
{
  const c = SETS.MEW.cards.find(k => k.num === 5), fins = api.finsOf(c, 'MEW');
  const one = Object.entries(SETS).flatMap(([k, s]) => s.cards.map(x => [k, x])).find(([k, x]) => api.finsOf(x, k).length === 1);
  const known = (o, x = c, k = 'MEW') => api.snapFinKnown({ read: {}, ...o }, x, k);
  ok(fins.length > 1 && !known({}), 'finish not read: ask');
  ok(!known({ read: { finish: 'reverse', finishSure: false } }), 'finish read, but not surely: ask');
  ok(known({ read: { finish: 'reverse', finishSure: true } }), 'finish clearly read: no need to ask');
  ok(!known({ read: { finish: 'masterball', finishSure: true } }), 'a clear reading of a finish this card never had: ask');
  ok(!known({ read: { finish: 'unknown', finishSure: true } }), 'an unknown finish: ask');
  ok(one && known({}, one[1], one[0]), 'only one finish exists: no need to ask');
  ok(known({ finOk: 'MEW|5' }) && !known({ finOk: 'MEW|6' }), 'picked by the person: no need to ask, unless the card was changed since');
}

// Which photo is saved for a card (snapShotScore), and that none is unless it was ticked
{
  // a made-up card (big blocks of colour) in a photo of W x H, moved by dx, turned over if asked
  const W = 158, H = 220, col = (s, x, y) => { let r = (s * 7919 + Math.floor(x * 7) * 131 + Math.floor(y * 9) * 977) % 2147483647; for (let i = 0; i < 4; i++) r = (r * 48271) % 2147483647; return [r % 256, (r >> 8) % 256, (r >> 16) % 256]; };
  const T = (s, dx = 0, flip = false) => { const d = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){ let u = x / W - dx, v = y / H; if (flip){ u = 1 - u; v = 1 - v; } d.set(u >= 0 && u < 1 ? [...col(s, u, v), 255] : [20, 30, 60, 255], (y * W + x) * 4); } return api.fpSatOf(d, W, H); };
  const A = T(3), ref = api.snapFeat(api.fpGrid(A, W * .05, H * .05, W * .9, H * .9)), sc = t => api.snapShotScore(api.snapShotFeats(t), ref), m = api.SNAP_PH_MIN;
  ok(sc(A) > 0.9 && sc(T(3, 0.02)) > m, 'photo: the card, straight or a little off, is saved');
  ok(sc(T(3, 0, true)) < m && sc(T(4)) < m && sc(T(3, 0.5)) < m, 'photo: upside down, another card or half a card is not');
  const made = coreSrc.match(/savePhoto: *(true|false)/g) || [];
  ok(made.length === 4 && made.every(s => s.endsWith('false')), 'photo: every new Snap row starts with Save photo off');
}

// v94: the pictures back up an unsure AI reading
{
  const R = [0, 1, 2, 3].map(i => ({ cx: 100 + (i % 2) * 200, cy: 100 + (i >> 1) * 280, L: 260 })), P = (items, r = R) => api.snapPicPlaces(items, r).join();
  const g = (x, y) => ({ guess: true, at: null, mid: [x, y] }), s = (x, y) => ({ guess: false, at: [x, y], mid: [x, y] });
  ok(P([g(0, 0), s(300, 100), g(0, 0), g(0, 0)]) === '0,-1,2,3', 'backup: as many outlines as cards: the order places them, whatever the boxes say');
  ok(P([g(300, 380), s(100, 100)]) === '3,-1', 'backup: fewer cards than outlines: the nearest outline to the box');
  ok(P([g(110, 110), s(100, 100)]) === '-1,-1', 'backup: an outline a settled card already has is not used twice');
  ok(P([g(110, 110), g(120, 120)]) === '0,-1', 'backup: two guesses never share one outline');
  ok(P([g(900, 900)]) === '-1', 'backup: a box far from every outline is left alone');
  const pic = (num, art, code = 'MEW') => ({ code, num, art, sc: 0, price: 0 }), it = () => ({ read: { name: 'Pidgey', number: '' }, cands: [{ code: 'MEW', num: 16, sc: 6 }] });
  const a = it(); ok(api.snapPicSettle(a, { ok: true, sure: true, pics: [pic(4, 0.85), pic(16, 0.3)], cands: [pic(4, 0.85)] }) && a.cands[0].num === 4, 'backup: a clear picture beats a wrong name');
  const b = it(); ok(!api.snapPicSettle(b, { ok: false, sure: false, pics: [pic(4, 0.5), pic(7, 0.48)], cands: [] }) && b.cands[0].num === 16, 'backup: an unclear picture changes nothing');
  const c = { read: { name: '', number: '' }, cands: [] }; ok(!api.snapPicSettle(c, { ok: false, sure: false, pics: [pic(4, 0.5), pic(7, 0.48)], cands: [] }) && c.cands[0].num === 4, 'backup: nothing read and an unclear picture: offered, still a guess');
  const e = Object.entries(SETS).flatMap(([k, x]) => x.cards.map(q => [k, q])).find(([, q]) => q.name === 'Grass Energy');
  const d = it(); ok(e && !api.snapPicSettle(d, { ok: true, sure: true, pics: [pic(e[1].num, 0.95, e[0])], cands: [pic(e[1].num, 0.95, e[0])] }), 'backup: a basic Energy is never marked sure');
}

if (bad) { console.log(bad + ' failed'); process.exit(1); }
console.log('snap-check: all passed');
