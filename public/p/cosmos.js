/* built by tools/pages/build.mjs from pages/cosmos.js: edit that, not this file */
/* Pikadex: the Multiverse's drawing code (v55, split out of pages/core.js). core.js loads it with czNeed() the first
   time a Multiverse is shown (the full-screen page or the compact one on the Overview); phones never do. It runs in the
   page's global scope, after core.js, so it uses core's names directly. Its entry points are czRenderCosmos, czBindCosmos
   and czSetFs; core's renderCosmos, bindCosmos and setCzFs call them once this file is in. */
/* ---------- Multiverse: every era as a universe, every set as a galaxy ---------- */
const TCG_EN = {SVI:'sv01',PAL:'sv02',OBF:'sv03',MEW:'sv03.5',PAR:'sv04',PAF:'sv04.5',TEF:'sv05',TWM:'sv06',SCR:'sv07',SSP:'sv08',PRE:'sv08.5',JTG:'sv09',DRI:'sv10',WHT:'sv10.5w',MEG:'me01',PFL:'me02',
  SSH:'swsh1',RCL:'swsh2',DAA:'swsh3',VIV:'swsh4',BST:'swsh5',CRE:'swsh6',EVS:'swsh7',FST:'swsh8',ASR:'swsh10',PGO:'swsh10.5',LOR:'swsh11',SIT:'swsh12',CEL:'cel25',
  BUS:'sm3',SLG:'sm3.5',CIN:'sm4',UPR:'sm5',CES:'sm7',DRM:'sm7.5',LOT:'sm8',TEU:'sm9',UNB:'sm10',UNM:'sm11',HIF:'sm115',
  XY:'xy1',FLF:'xy2',FFI:'xy3',PHF:'xy4',PRC:'xy5',FCO:'xy10',EVO:'xy12',LTR:'bw11',TR:'base5'};
const TCG_JA = {m1L:'M1L',m1S:'M1S',m2a:'M2a',m3:'M3',sv8:'SV8',m7:'M7',sv1V:'SV1V',sv2D:'SV2D',sv4K:'SV4K',sv4M:'SV4M',sv5M:'SV5M',sv7:'SV7',sv9:'SV9',s11a:'S11a',m2:'M2',m6:'M6'};
const BULBA = 'https://bulbapedia.bulbagarden.net/wiki/';
// Era stories, written from Bulbapedia's set and series pages (linked in each panel).
const LORE = [
  {k:/^(base|PMCG)$/, t:'Where it all began', g:'Red, Green and Blue · Kanto', w:'Base_Set_(TCG)', p:[
    'The card game launched in Japan in October 1996, the same year the first games came out. Wizards of the Coast brought it to English players in January 1999, and the craze that followed made the Base Set holo Charizard the most famous trading card ever printed.',
    'Jungle, Fossil, Base Set 2 and Team Rocket finished the original 151 Pokémon and introduced the first “Dark” Pokémon. Early English runs carry a 1st Edition stamp, and the very first print run is known as “shadowless” because the art box has no drop shadow.']},
  {k:/^gym$/, t:'The Gym Leaders', g:'Kanto Gym Leaders', w:'Gym_Heroes_(TCG)', p:[
    'Gym Heroes and Gym Challenge (2000) gave cards owners: Brock’s Onix, Misty’s Psyduck, Sabrina’s Gengar and Blaine’s Charizard. Each Gym Leader got their own team, Trainer cards and Stadiums.']},
  {k:/^neo$/, t:'Into Johto', g:'Gold and Silver · Johto', w:'Neo_Genesis_(TCG)', p:[
    'Neo Genesis (December 2000) brought the second generation. Dark and Metal types arrived, along with baby Pokémon and Pokémon Tools.',
    'Neo Destiny added Shining Pokémon, the first shiny cards. Shining Charizard and the Lugia from Neo Genesis are still among the most wanted vintage cards.']},
  {k:/^(lc|VS|web)$/, t:'Reprints and oddities', g:'Specialty releases', w:'Legendary_Collection_(TCG)', p:[
    'Legendary Collection (2002) reprinted Base-era favourites and introduced the reverse holo, with its famous “fireworks” foil. Japan had its own side releases in this period, such as the VS and web sets.']},
  {k:/^(ecard|e)$/, t:'The e-Card era', g:'e-Reader dot codes', w:'Expedition_Base_Set_(TCG)', p:[
    'Expedition, Aquapolis and Skyridge (2002 to 2003) printed scannable dot codes along the card edge for Nintendo’s e-Reader. They were the last sets Wizards of the Coast published, and Skyridge’s crystal-type holos are some of the rarest English cards.']},
  {k:/^(ex|ADV|PCG)$/, t:'The ex era', g:'Ruby and Sapphire · Hoenn', w:'EX_Ruby_%26_Sapphire_(TCG)', p:[
    'The Pokémon Company took over English printing in 2003. EX Ruby & Sapphire introduced powerful Pokémon-ex with lowercase “ex”.',
    'Across 16 sets the era added Gold Star Pokémon (some of the rarest modern cards) and Holon’s “delta species” Pokémon with unusual types. It ended with Power Keepers in 2007.']},
  {k:/^pop$/, t:'POP Series', g:'Organized Play packs', w:'POP_Series_1_(TCG)', p:[
    'Small two-card promo packs given out through Organized Play from 2004 to 2009. Several held Gold Star Pokémon.']},
  {k:/^(dp|DP)$/, t:'Diamond & Pearl', g:'Diamond and Pearl · Sinnoh', w:'Diamond_%26_Pearl_(TCG)', p:[
    'The fourth generation arrived in 2007, and Pokémon LV.X cards stacked on top of their regular forms to level them up.']},
  {k:/^(pl|DPt)$/, t:'Platinum', g:'Platinum · Sinnoh', w:'Platinum_(TCG)', p:[
    'Platinum (2009) brought the Distortion World and Giratina’s Origin Forme, plus SP Pokémon belonging to Team Galactic and the Elite Four. Arceus got a whole set.']},
  {k:/^(hgss|L)$/, t:'Return to Johto', g:'HeartGold and SoulSilver', w:'HeartGold_%26_SoulSilver_(TCG)', p:[
    'HeartGold & SoulSilver (2010) revisited Johto. Pokémon Prime cards had a distinctive foil, and Pokémon LEGEND cards were split across two cards that join into one big image.']},
  {k:/^col$/, t:'Call of Legends', g:'Shiny legends', w:'Call_of_Legends_(TCG)', p:[
    'A 2011 set with shiny legendary Pokémon as its chase cards, closing out the HGSS years.']},
  {k:/^(bw|BW)$/, t:'Black & White', g:'Black and White · Unova', w:'Black_%26_White_(TCG)', p:[
    'Generation five (2011) brought Pokémon-EX with a capital EX, Full Art cards and gold Secret Rares. Later sets added ACE SPEC cards (one per deck) and the Radiant Collection in Legendary Treasures.']},
  {k:/^(xy|XY)$/, t:'Mega Evolution, first time round', g:'X and Y · Kalos', w:'XY_(TCG)', p:[
    'XY (2014) introduced the Fairy type and Mega Evolution EX cards. BREAK Evolution cards (2016) are printed sideways in gold foil, like your Ninetales BREAK.',
    'XY Evolutions (2016) reimagined the original Base Set for its 20th anniversary.']},
  {k:/^(sm|SM)$/, t:'Alola and the GX', g:'Sun and Moon · Alola', w:'Sun_%26_Moon_(TCG)', p:[
    'Sun & Moon (2017) introduced Pokémon-GX, each with a once-per-game GX attack. Later sets added Prism Star cards, Ultra Beasts and TAG TEAM GX partners.',
    'Hidden Fates (2019) had a Shiny Vault of baby shinies and is still a fan favourite.']},
  {k:/^(swsh|S)$/, t:'Galar and the VMAX', g:'Sword and Shield · Galar', w:'Sword_%26_Shield_(TCG)', p:[
    'Sword & Shield (2020) brought Pokémon V and giant VMAX Dynamax cards, and later VSTAR and Radiant Pokémon.',
    'Celebrations (2021) marked the 25th anniversary by reprinting classics. Trainer Gallery and alternate-art cards made this one of the biggest booms in the hobby’s history.']},
  {k:/^(sv|SV)$/, t:'Paldea and the Tera', g:'Scarlet and Violet · Paldea', w:'Scarlet_%26_Violet_(TCG)', p:[
    'Scarlet & Violet (2023) switched English cards from yellow to silver borders and brought back lowercase Pokémon ex, including Terastallized ex.',
    'Illustration Rares and Special Illustration Rares turned whole cards into art pieces. Scarlet & Violet 151 revisited the original Kanto Pokédex.']},
  {k:/^(me|M)$/, t:'Mega Evolution returns', g:'Legends: Z-A · Lumiose City', w:'Mega_Evolution_(TCG)', p:[
    'Tied to Pokémon Legends: Z-A, the Mega Evolution series (2025) brought back Mega Pokémon as Mega ex cards.',
    '2026 is the game’s 30th anniversary, celebrated with the 30th Celebration set. Mega Lucario Z ex leads Aura Seeker, the set your Japanese packs come from.']},
  {k:/^mc$/, t:'McDonald’s', g:'Happy Meal promos', w:'McDonald%27s_Collection_(TCG)', p:[
    'Small yearly promo sets given out with Happy Meals since 2011. They’re cheap and fun to complete, which is why they sit at the top of your cheapest-to-finish list.']},
  {k:/^tcgp$/, t:'TCG Pocket', g:'Digital only', w:'Pok%C3%A9mon_Trading_Card_Game_Pocket', p:[
    'A 2024 mobile app with its own digital sets and immersive cards. These have no physical print.']},
];
const LORE_ANY = {t:'', g:'', w:'Pok%C3%A9mon_Trading_Card_Game', p:['Promos, trainer kits and special releases from this period.']};
const loreOf = id => LORE.find(l => l.k.test(id)) || LORE_ANY;
const assetPath = u => String(u || '').replace(/^https:\/\/assets\.tcgdex\.net\//, '');
const timgUrl = (u, ext) => u ? '/timg/' + assetPath(u).split('/').map(encodeURIComponent).join('/') + ext : '';
function ourCode(lang, set){
  const tbl = lang === 'ja' ? TCG_JA : TCG_EN;
  for (const k in tbl) if (tbl[k].toLowerCase() === String(set.id).toLowerCase() && SETS[k]) return k;
  const tc = (lang === 'ja' ? 'tj.' : 't.') + set.id;
  if (SETS[tc] && !SETS[tc].temp) return tc;
  if (lang === 'en'){ const n = norm2(set.name); const k = ORDER.find(k => !SETS[k].tcg && norm2(SETS[k].name) === n); if (k) return k; }
  return null;
}
async function loadUniverses(lang){
  if (cz.list[lang]) return cz.list[lang];
  const list = await tcgGet(lang + '/series');
  const det = await Promise.all(list.map(s => tcgGet(lang + '/series/' + encodeURIComponent(s.id)).catch(() => ({...s, sets: []}))));
  const out = det.filter(s => s.sets && s.sets.length).map((s, i) => ({id: s.id, name: s.name, logo: s.logo, date: s.releaseDate || '', sets: s.sets, i}));
  out.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || a.i - b.i);
  return cz.list[lang] = out;
}
function rng(seed){ let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
function hashStr(s){ let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }
const GLOW = {};
function glow(h, l){
  h = (Math.round(h / 8) * 8 + 360) % 360; l = Math.round(l / 10) * 10;
  const k = h + '|' + l; if (GLOW[k]) return GLOW[k];
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, `hsla(${h},100%,${Math.min(97, l + 28)}%,1)`); gr.addColorStop(.12, `hsla(${h},100%,${l + 10}%,.9)`);
  gr.addColorStop(.35, `hsla(${h},95%,${l}%,.32)`); gr.addColorStop(.7, `hsla(${h},90%,${l - 10}%,.07)`); gr.addColorStop(1, 'hsla(0,0%,0%,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return GLOW[k] = c;
}
const GTYPES = ['spiral2', 'spiral3', 'spiral4', 'barred', 'elliptical', 'ring', 'irregular', 'lenticular', 'spiral2', 'barred'];
function gauss(r){ return (r() + r() + r() + r() - 2) / 2; }
// points: [x, y, z, hue, light, size, alpha]
function makeGalaxy(seed, size, baseHue, type, cap){
  const r = rng(seed); type = type || GTYPES[seed % GTYPES.length]; // v32.3: era galaxies pass their own type and a point cap
  const h2 = (baseHue + 60 + r() * 140) % 360, core = 30 + r() * 30;
  const n = Math.min(cap || Infinity, Math.round(160 + size * 3.2)), pts = [];
  const col = d => { const m = r(); return d < .22 ? [core + r() * 20, 75] : m < .55 ? [baseHue + (r() - .5) * 30, 62] : m < .85 ? [h2 + (r() - .5) * 30, 60] : [210, 85]; };
  const push = (x, y, z, d, big) => { const [h, l] = col(d); pts.push([x * size, y * size, z * size, h, l, (big || 1) * (.6 + r() * 1.3), .25 + r() * .6]); };
  const arms = type === 'spiral3' ? 3 : type === 'spiral4' ? 4 : 2, wind = 3.5 + r() * 3;
  for (let i = 0; i < n; i++){
    const d = Math.pow(r(), .75);
    if (type.startsWith('spiral')){
      if (r() < .18){ const s = Math.abs(gauss(r)) * .25; const a = r() * 6.283; push(Math.cos(a) * s, gauss(r) * .05, Math.sin(a) * s, s); continue; }
      const t = Math.floor(r() * arms) * 6.283 / arms + d * wind + gauss(r) * .35 * (1 - d * .4);
      push(Math.cos(t) * d, gauss(r) * .04 * (1 - d), Math.sin(t) * d, d);
    } else if (type === 'barred'){
      if (r() < .3){ const x = (r() - .5) * .8; push(x, gauss(r) * .03, gauss(r) * .06, Math.abs(x)); continue; }
      const side = r() < .5 ? 0 : Math.PI, t = side + d * wind * .8 + gauss(r) * .3;
      const dd = .4 + d * .6; push(Math.cos(t) * dd, gauss(r) * .04, Math.sin(t) * dd * .9, dd);
    } else if (type === 'elliptical'){
      const x = gauss(r) * .55, y = gauss(r) * .35, z = gauss(r) * .45; push(x, y, z, Math.hypot(x, y, z), 1.1);
    } else if (type === 'ring'){
      if (r() < .25){ const s = Math.abs(gauss(r)) * .18, a = r() * 6.283; push(Math.cos(a) * s, gauss(r) * .04, Math.sin(a) * s, s); continue; }
      const a = r() * 6.283, rr = .72 + gauss(r) * .07; push(Math.cos(a) * rr, gauss(r) * .03, Math.sin(a) * rr, rr);
    } else if (type === 'irregular'){
      const k = Math.floor(r() * 4), cx = Math.cos(k * 2.1 + seed) * .45, cz2 = Math.sin(k * 1.7 + seed) * .4;
      push(cx + gauss(r) * .22, gauss(r) * .12, cz2 + gauss(r) * .22, Math.hypot(cx, cz2));
    } else { const a = r() * 6.283, rr = Math.pow(r(), 1.3); push(Math.cos(a) * rr, gauss(r) * .05 * (1 - rr), Math.sin(a) * rr * .95, rr); }
  }
  // soft gas clouds
  for (let i = 0; i < 10; i++){ const a = r() * 6.283, rr = r() * .7; pts.push([Math.cos(a) * rr * size, gauss(r) * .05 * size, Math.sin(a) * rr * size, r() < .5 ? baseHue : h2, 50, 9 + r() * 10, .05 + r() * .05]); }
  return {type, pts, h2, core};
}
function makeNebula(seed, size, hue){
  const r = rng(seed), pts = [], h2 = (hue + 40 + r() * 100) % 360;
  for (let i = 0; i < 26; i++){ const x = gauss(r) * .55, y = gauss(r) * .35, z = gauss(r) * .55; pts.push([x * size, y * size, z * size, r() < .5 ? hue : h2, 50, 8 + r() * 12, .06 + r() * .06]); }
  for (let i = 0; i < 160; i++){ const x = gauss(r) * .6, y = gauss(r) * .4, z = gauss(r) * .6; pts.push([x * size, y * size, z * size, r() < .7 ? hue + (r() - .5) * 40 : 210, 70, .6 + r() * 1.4, .3 + r() * .6]); }
  return pts;
}
// v32.3:
// each era cluster on the multiverse view is a galaxy of its own type, a flat disc seen at its own tilt. The type comes from a fixed
// cycle by era index, so it is the same on every reload and neighbours differ. Same point budget as the old nebula (186 points).
const ERA_TYPES = ['spiral2', 'elliptical', 'barred', 'ring', 'spiral3', 'lenticular', 'irregular', 'spiral4'];
function eraGalaxy(u, i, size, hue){
  const seed = hashStr(u.id), r = rng(seed + 11), type = ERA_TYPES[i % ERA_TYPES.length], gx = makeGalaxy(seed, size, hue, type, 176);
  const pts = gx.pts;
  if (type === 'elliptical') for (const q of pts){ q[0] *= 1.15; q[1] *= .3; q[2] *= .62; } // smooth and elongated, flattened
  return {tilt: (r() < .5 ? -1 : 1) * (.3 + r() * .35), tilt2: (r() - .5) * .5, gtype: type, pts};
}
function buildScene(){
  const U = cz.list[cz.lang] || [];
  if (!cz.stars){ const r = rng(7); cz.stars = Array.from({length: 900}, () => { const th = r() * 6.283, ph = Math.acos(2 * r() - 1), d = 2600 + r() * 1800; return [d * Math.sin(ph) * Math.cos(th), d * Math.cos(ph), d * Math.sin(ph) * Math.sin(th), r(), r() < .15 ? 200 + r() * 160 : 220]; }); }
  if (cz.level === 'multi'){
    const n = U.length;
    cz.items = U.map((u, i) => { const a = i / Math.max(1, n) * Math.PI * 4.2, rad = 650 + i * 34, hue = (i * 47 + 200) % 360;
      const size = 70 + Math.sqrt(u.sets.length) * 26;
      return {kind: 'u', ref: u, x: Math.cos(a) * rad, y: (i - n / 2) * 70, z: Math.sin(a) * rad, size, hue, tilt: 0, spin: 0, dir: i % 2 ? 1 : -1, ...eraGalaxy(u, i, size, hue)}; }); // v32.3: neighbouring era galaxies turn opposite ways
  } else {
    const u = cz.series;
    cz.items = u.sets.map((s, i) => { const a = i * 2.39996, rad = 210 + Math.sqrt(i + 1) * 200, seed = hashStr(s.id), hue = seed % 360, r = rng(seed + 3);
      const tot = (s.cardCount && s.cardCount.total) || 60, size = 40 + Math.sqrt(tot) * 7, code = ourCode(cz.lang, s), gx = makeGalaxy(seed, size, hue);
      return {kind: 'g', ref: s, x: Math.cos(a) * rad, y: ((i % 5) - 2) * 60 + Math.sin(i) * 30, z: Math.sin(a) * rad, size, hue, code, gtype: gx.type, tilt: r() * 1.4 - .7, tilt2: r() * 1.2 - .6, spin: r() * 6.283, dir: r() < .5 ? 1 : -1, pts: gx.pts}; });
  }
}
function project(x, y, z, W, H){
  x -= cz.look[0]; y -= cz.look[1]; z -= cz.look[2];
  const cy = Math.cos(cz.yaw), sy = Math.sin(cz.yaw), cp = Math.cos(cz.pitch), sp = Math.sin(cz.pitch);
  const x1 = x * cy - z * sy, z1 = x * sy + z * cy;
  const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp + cz.dist;
  if (z2 < 30) return null;
  const f = Math.min(W, H) * 0.9 / z2;
  return [W / 2 + x1 * f + cz.ox, H / 2 + y2 * f + cz.oy, f, z2];
}
function localRot(it, t){
  // v32.2: Sets turn about 3.5x faster, so the spin shows next to the orbit
  // v32.3: the era galaxies on the multiverse view (kind 'u', the clusters
  // labelled with an era and its set count) still turned at the old 0.00003, about 3.5 minutes a turn. Now about 20 s a turn, like the sets
  const rot = it.kind === 'g' ? t * 0.00028 * it.dir + it.spin : t * 0.00031 * (it.dir || 1); // reduced motion already sets t = 0 in drawFrame
  return [Math.cos(rot), Math.sin(rot), Math.cos(it.tilt || 0), Math.sin(it.tilt || 0), Math.cos(it.tilt2 || 0), Math.sin(it.tilt2 || 0)];
}
function toWorld(it, R, x, y, z){
  const [cr, sr, ct, st, c2, s2] = R;
  let x1 = x * cr - z * sr, z1 = x * sr + z * cr;
  let y1 = y * ct - z1 * st; z1 = y * st + z1 * ct;
  const x2 = x1 * c2 - y1 * s2; y1 = x1 * s2 + y1 * c2;
  return [it.x + x2, it.y + y1, it.z + z1];
}
const cardImgs = new Map();
function cardImg(u){ if (!u) return null; let im = cardImgs.get(u); if (!im){ im = new Image(); im.decoding = 'async'; im.src = u; cardImgs.set(u, im); } return im.complete && im.naturalWidth ? im : null; }
function rrect(ctx, x, y, w, h, r){ ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function drawBall(ctx, x, y, r, t){
  const halo = ctx.createRadialGradient(x, y, r * .8, x, y, r * 3);
  halo.addColorStop(0, 'rgba(0,0,0,.95)'); halo.addColorStop(.4, 'rgba(0,0,0,.6)'); halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y, r * 3, 0, 6.283); ctx.fill();
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 0.0006) * .25);
  ctx.beginPath(); ctx.arc(0, 0, r, Math.PI, 0); ctx.closePath();
  let g = ctx.createLinearGradient(0, -r, 0, 0); g.addColorStop(0, '#ff5a52'); g.addColorStop(1, '#b0121b'); ctx.fillStyle = g; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI); ctx.closePath();
  g = ctx.createLinearGradient(0, 0, 0, r); g.addColorStop(0, '#f2f4f8'); g.addColorStop(1, '#9aa3b5'); ctx.fillStyle = g; ctx.fill();
  ctx.fillStyle = '#0b0d12'; ctx.fillRect(-r, -r * .09, r * 2, r * .18);
  ctx.beginPath(); ctx.arc(0, 0, r * .3, 0, 6.283); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, r * .19, 0, 6.283); ctx.fillStyle = '#f5f7fb'; ctx.fill();
  ctx.beginPath(); ctx.arc(-r * .35, -r * .45, r * .22, 0, 6.283); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fill();
  ctx.lineWidth = Math.max(1, r * .05); ctx.strokeStyle = '#0b0d12'; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283); ctx.stroke();
  ctx.restore();
}
function drawCosmos(t){
  const cv = $('#cosmos'); if (!cv || !czHere()){ cz.raf = 0; return; }
  cz.raf = requestAnimationFrame(drawCosmos);
  try { drawFrame(cv, t); } catch (e) { console.error('multiverse', e); cz.look = [0,0,0]; cz.tLook = [0,0,0]; cz.dist = cz.tDist = 2000; cz.yaw = cz.tYaw = .6; cz.pitch = cz.tPitch = -.25; }
}
function drawFrame(cv, t){
  t = +t || 0;
  if (![cz.yaw, cz.pitch, cz.dist, cz.tYaw, cz.tPitch, cz.tDist, ...cz.look, ...cz.tLook].every(Number.isFinite)) throw new Error('camera');
  const ctx = cv.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
  if (!W || !H) return;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)){ cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.imageSmoothingQuality = 'high';
  const ease = .07; cz.yaw += (cz.tYaw - cz.yaw) * ease; cz.pitch += (cz.tPitch - cz.pitch) * ease; cz.dist += (cz.tDist - cz.dist) * ease;
  for (let i = 0; i < 3; i++) cz.look[i] += (cz.tLook[i] - cz.look[i]) * ease;
  const still = (window.PPB_still ? window.PPB_still() : matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (!cz.drag && !still && cz.sel == null) cz.tYaw += 0.0006;
  if (still) t = 0;
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  ctx.fillStyle = '#02030a'; ctx.fillRect(0, 0, W, H);
  const g0 = ctx.createRadialGradient(W * .5, H * .55, 0, W * .5, H * .55, Math.max(W, H) * .75);
  g0.addColorStop(0, 'rgba(36,52,120,.28)'); g0.addColorStop(.5, 'rgba(40,20,80,.10)'); g0.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g0; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'lighter';
  for (const s of cz.stars || []){ const p = project(s[0] + cz.look[0], s[1] + cz.look[1], s[2] + cz.look[2], W, H); if (!p) continue;
    const tw = .55 + .45 * Math.sin(t * .002 + s[3] * 40), sz = (1.2 + s[3] * 2.6);
    ctx.globalAlpha = (.25 + s[3] * .6) * tw; ctx.drawImage(glow(s[4], 70), p[0] - sz, p[1] - sz, sz * 2, sz * 2); }
  const drawn = [];
  for (let i = 0; i < cz.items.length; i++){ const it = cz.items[i], p = project(it.x, it.y, it.z, W, H); if (p) drawn.push([p, it, i]); }
  /* v72: On the Pikadex's small
     window the eras, seen at an angle, sat off to one side. Each frame the whole picture slides (eased) so the box around every era
     cloud is centred in the window. Full screen and a flown-into era keep the plain centre. */
  let tox = 0, toy = 0;
  if (cz.mini && cz.level === 'multi' && drawn.length){ let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [p, it] of drawn){ const rr = Math.max(14, it.size * p[2]) * .8; x0 = Math.min(x0, p[0] - rr); x1 = Math.max(x1, p[0] + rr); y0 = Math.min(y0, p[1] - rr); y1 = Math.max(y1, p[1] + rr); }
    tox = cz.ox + W / 2 - (x0 + x1) / 2; toy = cz.oy + H / 2 - (y0 + y1) / 2; }
  const k = still ? 1 : .08; cz.ox += (tox - cz.ox) * k; cz.oy += (toy - cz.oy) * k;
  if (!Number.isFinite(cz.ox) || !Number.isFinite(cz.oy)) cz.ox = cz.oy = 0;
  drawn.sort((a, b) => b[0][3] - a[0][3]);
  const sd = cz.setData && cz.setData.s && cz.setData.s.cards ? cz.setData.s : null;
  cz.cardHits = [];
  for (const [p, it, i] of drawn){
    const Rs = Math.max(.5, it.size * p[2]), hov = i === cz.hover, sel = cz.sel === i;
    it.sx = p[0]; it.sy = p[1]; it.sr = Math.max(14, Rs);
    if (p[0] < -Rs * 2 || p[0] > W + Rs * 2 || p[1] < -Rs * 2 || p[1] > H + Rs * 2) continue;
    const R = localRot(it, t), lod = Rs < 18 ? 4 : Rs < 40 ? 2 : 1, fade = sel && sd ? .55 : 1;
    // core glow
    ctx.globalAlpha = (hov ? .9 : .6) * (it.kind === 'u' ? .8 : 1);
    const cs = Rs * (it.kind === 'u' ? 1.6 : .9); ctx.drawImage(glow(it.kind === 'g' ? 40 : it.hue, 70), p[0] - cs, p[1] - cs, cs * 2, cs * 2);
    for (let k = 0; k < it.pts.length; k += lod){
      const q = it.pts[k], w = toWorld(it, R, q[0], q[1], q[2]), pp = project(w[0], w[1], w[2], W, H); if (!pp) continue;
      const sz = Math.max(.7, q[5] * pp[2] * (it.kind === 'u' ? 5 : 3.2)) * (lod > 1 ? 1.3 : 1);
      ctx.globalAlpha = Math.min(1, q[6] * fade * (hov ? 1.25 : 1)); ctx.drawImage(glow(q[3], q[4]), pp[0] - sz, pp[1] - sz, sz * 2, sz * 2);
    }
    if (sel && sd) drawOrbit(ctx, it, R, sd, p, t, W, H);
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  // v10.3: labels never overlap. The hovered one goes first, then the biggest (nearest); any label that would
  // land on one already placed tries the spot above its cloud, and is skipped if that's taken too. All stay inside the canvas.
  const labels = []; cz.labelHits = [];
  for (const [p, it, i] of drawn){
    const Rr = it.sr, hov = i === cz.hover; if ((Rr < 10 && !hov) || (cz.sel === i && sd)) continue;
    const big = it.kind === 'u';
    ctx.font = `${hov ? 700 : 600} ${big ? 15 : 12.5}px Fredoka,system-ui,sans-serif`; const w1 = ctx.measureText(it.ref.name).width;
    // v72: An era shows its name only
    const sub = !big && it.code ? '★ in your binder' : '';
    ctx.font = big ? '600 11px Nunito,system-ui,sans-serif' : '700 10.5px Nunito,system-ui,sans-serif'; const w2 = sub ? ctx.measureText(sub).width : 0;
    labels.push({p, it, i, hov, Rr, big, sub, w: Math.max(w1, w2) + 16, h: sub ? 38 : 22});
  }
  labels.sort((a, b) => (b.hov - a.hov) || (b.Rr - a.Rr));
  const placed = [], hit = (x, y, w, h) => placed.some(q => x < q[0] + q[2] && x + w > q[0] && y < q[1] + q[3] && y + h > q[1]);
  for (const L of labels){
    const off = L.Rr * (L.big ? 1.05 : .95);
    const cx = Math.min(W - L.w / 2 - 6, Math.max(L.w / 2 + 6, L.p[0]));
    let y = null;
    for (const ty of [L.p[1] + off + 2, L.p[1] - off - L.h - 2]){
      const yy = Math.min(H - L.h - 6, Math.max(6, ty));
      if (!hit(cx - L.w / 2, yy, L.w, L.h)){ y = yy; break; }
    }
    if (y == null) continue;
    placed.push([cx - L.w / 2, y, L.w, L.h]); cz.labelHits.push([cx - L.w / 2, y, L.w, L.h, L.i]);
    const a = L.hov ? 1 : Math.min(1, .7 + L.Rr / 100);
    // v40: No dark pill; white Fredoka, a soft shadow so it reads on bright clouds
    ctx.globalAlpha = a; ctx.shadowColor = 'rgba(0,0,0,.85)'; ctx.shadowBlur = 7; ctx.shadowOffsetY = 1;
    ctx.font = `${L.hov ? 700 : 600} ${L.big ? 15 : 12.5}px Fredoka,system-ui,sans-serif`; ctx.fillStyle = '#fff';
    ctx.fillText(L.it.ref.name, cx, y + 16);
    if (L.sub){ ctx.font = L.big ? '600 11px Nunito,system-ui,sans-serif' : '700 10.5px Nunito,system-ui,sans-serif'; ctx.fillStyle = L.big ? 'rgba(255,255,255,.78)' : 'rgba(255,214,74,.95)'; ctx.fillText(L.sub, cx, y + 31); }
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  }
  ctx.globalAlpha = 1;
}
// Cards orbiting a Poké Ball at the heart of the open galaxy
function drawOrbit(ctx, it, R, sd, p, t, W, H){
  const cards = sd.cards, n = cards.length; if (!n) return;
  const code = ourCode(cz.lang, sd), S = code && SETS[code];
  const ring = [], ballR = Math.max(8, it.size * .13 * p[2]);
  for (let j = 0; j < n; j++){
    const f = j / n, rad = it.size * (.34 + 1.1 * Math.sqrt((j + .5) / n)), sp = 0.00035 / Math.pow(rad / it.size, 1.5);
    const a = j * 2.39996 + t * sp * it.dir, y = Math.sin(j * 1.7) * it.size * .03;
    const w = toWorld(it, R, Math.cos(a) * rad, y, Math.sin(a) * rad), pp = project(w[0], w[1], w[2], W, H);
    if (pp) ring.push([pp, cards[j], j]);
  }
  // accretion disk
  ctx.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 90; k++){ const a = k / 90 * 6.283 + t * .0006, rr = it.size * (.16 + (k % 3) * .02); const w = toWorld(it, R, Math.cos(a) * rr, 0, Math.sin(a) * rr), pp = project(w[0], w[1], w[2], W, H); if (!pp) continue;
    const sz = Math.max(1, it.size * .045 * pp[2]); ctx.globalAlpha = .45; ctx.drawImage(glow(k % 2 ? 30 : 200, 70), pp[0] - sz, pp[1] - sz, sz * 2, sz * 2); }
  ctx.globalCompositeOperation = 'source-over';
  ring.sort((a, b) => b[0][3] - a[0][3]);
  const drawCard = ([pp, c, j]) => {
    const ch = Math.max(6, it.size * .25 * pp[2]), cw = ch * 63 / 88, x = pp[0] - cw / 2, y = pp[1] - ch / 2;
    if (x > W || y > H || x + cw < 0 || y + ch < 0) return;
    const num = parseInt(c.localId, 10), h = S && num ? have(code, num) : null, own = h && Object.values(h).some(v => +v > 0);
    const im = ch > 14 ? cardImg(c.image ? timgUrl(c.image, '/low.webp') : '') : null, hov = cz.hoverCard === j;
    ctx.globalAlpha = 1;
    if (own || hov){ ctx.shadowColor = own ? 'rgba(255,203,5,.9)' : 'rgba(120,190,255,.9)'; ctx.shadowBlur = hov ? 18 : 10; }
    rrect(ctx, x, y, cw, ch, Math.max(1, cw * .06));
    if (im){ ctx.save(); ctx.clip(); ctx.drawImage(im, x, y, cw, ch); ctx.restore(); }
    else { const g = ctx.createLinearGradient(x, y, x + cw, y + ch); g.addColorStop(0, `hsl(${(it.hue + j * 7) % 360},70%,55%)`); g.addColorStop(1, `hsl(${(it.hue + 40 + j * 7) % 360},70%,30%)`); ctx.fillStyle = g; ctx.fill(); }
    ctx.shadowBlur = 0;
    ctx.lineWidth = hov ? 2 : 1; ctx.strokeStyle = own ? 'rgba(255,214,74,.95)' : hov ? 'rgba(160,210,255,1)' : 'rgba(255,255,255,.35)';
    rrect(ctx, x, y, cw, ch, Math.max(1, cw * .06)); ctx.stroke();
    cz.cardHits.push([x, y, cw, ch, j]);
  };
  const behind = ring.filter(r => r[0][3] > p[3]), front = ring.filter(r => r[0][3] <= p[3]);
  behind.forEach(drawCard);
  drawBall(ctx, p[0], p[1], ballR, t);
  front.forEach(drawCard);
  if (cz.hoverCard != null){ const c = cards[cz.hoverCard], hit = cz.cardHits.find(h => h[4] === cz.hoverCard);
    if (c && hit){ ctx.font = '600 12px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.9)'; ctx.shadowBlur = 6; ctx.fillText(c.localId + ' · ' + c.name, hit[0] + hit[2] / 2, hit[1] - 8); ctx.shadowBlur = 0; } }
}
function cardAt(x, y){ const hs = cz.cardHits || []; for (let k = hs.length - 1; k >= 0; k--){ const [hx, hy, w, h, j] = hs[k]; if (x >= hx && x <= hx + w && y >= hy && y <= hy + h) return j; } return null; }
function czOpenCard(idx){
  const s = cz.setData && cz.setData.s, c = s && s.cards && s.cards[idx]; const code = browseCode(); if (!c || !code) return;
  const card = cardFor(code, c); if (!card) return;
  cz.ret = true; pickCard(code, card.num); openCard(); window.scrollTo(0, 0);
}
// v14: a name label counts as part of its cloud, and a finger gets a bigger target (slop) than a mouse
function pickAt(x, y, slop){ const L = (cz.labelHits || []).find(([lx, ly, w, h]) => x >= lx && x <= lx + w && y >= ly && y <= ly + h); if (L && cz.items[L[4]]) return L[4];
  let best = -1, bd = 1e9; cz.items.forEach((it, i) => { if (it.sx == null) return; const d = Math.hypot(it.sx - x, it.sy - y); if (d < Math.max(slop || 18, it.sr * .9) && d < bd){ bd = d; best = i; } }); return best; }
function enterUniverse(u){
  cz.level = 'universe'; cz.series = u; cz.sel = null; cz.setData = null; buildScene();
  cz.look = [0, 0, 0]; cz.tLook = [0, 0, 0]; cz.dist = 3200; cz.tDist = 1050; cz.tPitch = -0.35; renderCosmosPanel();
}
function leaveUniverse(){
  const u = cz.series; cz.level = 'multi'; cz.series = null; cz.sel = null; cz.setData = null; buildScene();
  const it = cz.items.find(x => x.ref.id === (u && u.id)); cz.look = it ? [it.x, it.y, it.z] : [0, 0, 0]; cz.dist = 300; cz.tLook = [0, 0, 0]; cz.tDist = 2000; cz.tPitch = -0.25; renderCosmosPanel();
}
async function openGalaxy(i){
  const it = cz.items[i]; if (!it) return; if (cz.fs && innerWidth > 760 && !cz.fsp) czFsPanel(true); cz.sel = i; cz.tLook = [it.x, it.y, it.z]; cz.tDist = Math.max(200, it.size * 2.5); cz.tPitch = -0.6;
  cz.setData = {loading: true, s: it.ref}; renderCosmosPanel();
  try { const d = await tcgGet(cz.lang + '/sets/' + encodeURIComponent(it.ref.id)); if (cz.sel === i) { cz.setData = {s: d}; renderCosmosPanel(); } }
  catch { if (cz.sel === i) { cz.setData = {s: it.ref, err: true}; renderCosmosPanel(); } }
}
function toSetDef(lang, d){
  const cards = [], seen = new Set(); let next = 1000;
  const official = (d.cardCount && d.cardCount.official) || (d.cards || []).length;
  for (const c of d.cards || []){ let n = parseInt(c.localId, 10); if (!n || seen.has(n)) n = ++next; seen.add(n); cards.push([n, c.name, assetPath(c.image)]); }
  return {name: (lang === 'ja' ? 'Japanese ' : '') + d.name, printed: official, era: lang === 'ja' ? 'Japanese' : ((d.serie && d.serie.name) || 'Other'), lang, id: d.id, released: d.releaseDate || '', cards};
}
function cardFor(code, c){
  const n = parseInt(c.localId, 10), S = SETS[code];
  let card = S.cards.find(x => x.num === n) || S.cards.find(x => x.name === c.name);
  if (!card && n && !S.temp){
    const entry = [n, c.name, assetPath(c.image)]; extendSet(code, [entry]);
    const prev = (xext[code] || (xext[code] = [])); prev.push(entry);
    if (db) db.doc('xsets/' + code).set({extend: true, cards: prev}).catch(() => {});
    card = S.cards.find(x => x.num === n);
  }
  return card;
}
function browseCode(){ const d = cz.setData && cz.setData.s; if (!d || !d.cards) return null;
  const have = ourCode(cz.lang, d); if (have) return have;
  const code = (cz.lang === 'ja' ? 'tj.' : 't.') + d.id;
  if (!SETS[code]) installSet(code, toSetDef(cz.lang, d), true);
  return code; }
function czFsBar(){
  const out = $('#czfsout'), t = $('#czfst'); if (!out || !t) return;
  out.hidden = cz.level === 'multi';
  const s = cz.sel != null && cz.setData && cz.setData.s;
  t.textContent = s ? s.name : cz.level === 'multi' ? 'The Pokémon TCG multiverse' : (cz.series && cz.series.name) || '';
}
// v17.2: in full screen the side panel slides in from the right (the Details button, or picking a galaxy on a wide screen)
function czFsPanel(on){
  if (on !== undefined) cz.fsp = !!on;
  const w = document.querySelector('.czwrap'); if (w) w.classList.toggle('fsp', !!(cz.fs && cz.fsp));
  const b = $('#czfsinfo'); if (b){ b.setAttribute('aria-pressed', String(!!cz.fsp)); b.innerHTML = cz.fsp ? '✕ <small>Hide details</small>' : 'ⓘ <small>Details</small>'; }
}
function czOut(){
  if (cz.sel != null){ cz.sel = null; cz.setData = null; cz.hoverCard = null; cz.tLook = [0, 0, 0]; cz.tDist = 1050; cz.tPitch = -0.35; renderCosmosPanel(); }
  else if (cz.level !== 'multi') leaveUniverse();
}
// v14: full screen. A fixed overlay that covers the page (works on iPhone), plus the browser's real full screen where it exists.
// v32.2: closing the full-screen Multiverse goes back to the page before it (the compact view is on the Overview Pika-dex)
function czLeave(){ if (navStack.length > 1) history.back(); else location.hash = 'overview'; }
function czSetFs(on, fromPop){
  if (!on && cz.auto && view.name === 'cosmos'){ cz.auto = false; cz.fs = false; document.documentElement.style.overflow = '';
    try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch(e){}
    if (!fromPop && layerOn){ layerOn = false; }
    czLeave(); return; }
  const st = $('#czstage'); on = !!on;
  if (on && !cz.fs) pushLayer(); else if (!on && cz.fs && !fromPop) dropLayer();
  cz.fs = on; document.documentElement.style.overflow = on ? 'hidden' : '';
  if (on) cz.fsp = cz.sel != null && innerWidth > 760; czFsPanel(on && cz.fsp);
  if (st){ st.classList.toggle('fs', on); fsUiSync(); const b = $('#czfsbtn'); if (b){ b.textContent = on ? '✕' : '⛶'; b.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen'); b.title = on ? 'Exit full screen (Esc)' : 'Full screen (F)'; } }
  try {
    // v17.2: ask for full screen on the whole page, not the stage. The stage is rebuilt when the page redraws (a sync, picking a galaxy),
    // and removing the element that is full screen made the browser leave full screen. The fixed overlay does the covering.
    const de = document.documentElement, req = de.requestFullscreen || de.webkitRequestFullscreen, fe = document.fullscreenElement || document.webkitFullscreenElement;
    if (on && req && !fe){ const p = req.call(de); if (p && p.catch) p.catch(() => {}); }
    if (!on && fe){ const p = (document.exitFullscreen || document.webkitExitFullscreen).call(document); if (p && p.catch) p.catch(() => {}); }
  } catch(e){}
}
for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => { if (!(document.fullscreenElement || document.webkitFullscreenElement) && cz.fs && view.name === 'cosmos') setCzFs(false); });
document.addEventListener('keydown', e => {
  if (view.name !== 'cosmos' || (e.target.closest && e.target.closest('input,select,textarea'))) return;
  if (e.key === 'Escape' && cz.fs) setCzFs(false);
  else if ((e.key === 'f' || e.key === 'F') && !e.metaKey && !e.ctrlKey && !e.altKey) setCzFs(!cz.fs);
});
function renderCosmosPanel(){
  czFsBar();
  const el = $('#czpanel'); if (!el) return;
  const U = cz.list[cz.lang];
  if (cz.err){ el.innerHTML = `<p class="hint">${esc(cz.err)}</p>`; return; }
  if (!U){ el.innerHTML = '<p class="hint">Opening the multiverse…</p>'; return; }
  if (cz.level === 'multi'){
    el.innerHTML = `<h2>The Pokémon TCG multiverse</h2><p class="sub">Each glowing cloud is one era of the card game, oldest to newest along the spiral. Drag to look around, pinch or scroll to zoom (or use + and −), and tap a universe or its name to fly in. ⛶ makes it full screen. Its galaxies are the sets.</p>
      <div class="czlist">${U.map(u => `<button class="czu" data-czu="${esc(u.id)}"><b>${esc(u.name)}</b><span>${esc((u.date || '').slice(0, 4))} · ${u.sets.length} sets</span></button>`).join('')}</div>`;
    return;
  }
  const u = cz.series, L = loreOf(u.id);
  let html = `<button class="btn ghost" id="czback">${cz.sel != null ? '← All sets in this era' : '← Back to the multiverse'}</button>
    <h2>${esc(u.name)}</h2><p class="sub">${esc([L.g, (u.date || '').slice(0, 4) && 'from ' + u.date.slice(0, 4)].filter(Boolean).join(' · '))}</p>
    ${L.t ? `<h3 class="czt">${esc(L.t)}</h3>` : ''}${L.p.map(x => `<p class="czp">${esc(x)}</p>`).join('')}
    <p class="hint">Source: <a href="${BULBA + L.w}" target="_blank" rel="noopener noreferrer">Bulbapedia</a>. Gold rings mark sets already in your binder.</p>`;
  const sd = cz.setData;
  if (sd){
    const s = sd.s, logo = s.logo ? `<img class="czlogo" src="${timgUrl(s.logo, '.png')}" alt="" data-err="rm">` : '';
    html += `<div class="czset">${logo}<h2>${esc(s.name)}</h2><p class="sub">${esc([s.releaseDate, s.cardCount && (s.cardCount.official + ' cards' + (s.cardCount.total > s.cardCount.official ? ' + ' + (s.cardCount.total - s.cardCount.official) + ' secret' : ''))].filter(Boolean).join(' · '))}</p>`;
    if (sd.loading) html += '<p class="hint">Loading cards…</p>';
    else if (sd.err) html += '<p class="hint">Couldn’t load this set’s cards. Try again in a moment.</p>';
    else {
      const have = ourCode(cz.lang, s);
      html += have ? `<button class="btn" data-set="${esc(have)}">Open in my sets</button>` : `<button class="btn" id="cztrack">✦ Add set to my binder</button>`;
      const code = have || (cz.lang === 'ja' ? 'tj.' : 't.') + s.id;
      html += `<div class="czgrid">${(s.cards || []).map((c, i) => { const n = parseInt(c.localId, 10); const h = have && n ? have_(have, n) : {}; const k = Object.values(h).reduce((a, b) => a + (+b || 0), 0);
        return `<div class="czc">${c.image ? `<img loading="lazy" src="${timgUrl(c.image, '/low.webp')}" alt="${esc(c.name)}" data-err="swap" data-swap="div.czna">` : `<div class="czna">${esc(c.name)}</div>`}
          <div class="czcb"><button class="czv" data-czv="${i}" title="Open ${V3D}">${esc(c.localId)} · ${esc(c.name)}</button><button class="czcatch" data-czcatch="${i}" title="Add one to your binder">${k ? '×' + k : '+'}</button></div></div>`; }).join('')}</div>`;
    }
    html += '</div>';
  } else html += `<div class="czlist">${u.sets.map((s, i) => `<button class="czu" data-czg="${i}"><b>${esc(s.name)}</b><span>${s.cardCount ? s.cardCount.total + ' cards' : ''}${ourCode(cz.lang, s) ? ' · in your binder' : ''}</span></button>`).join('')}</div>`;
  el.innerHTML = html;
}
async function czRenderCosmos(mini){
  $('#main').innerHTML = `<div class="czhead"><h1>Pokéverse</h1><div class="seg" role="group" aria-label="Language"><button data-czlang="en" aria-pressed="${cz.lang === 'en'}">English</button><button data-czlang="ja" aria-pressed="${cz.lang === 'ja'}">Japanese</button></div></div>
    <div class="czwrap${cz.fs && cz.fsp ? ' fsp' : ''}"><div class="czstage${cz.fs ? ' fs' : ''}" id="czstage"><canvas id="cosmos" aria-label="Eras of the card game shown as universes. Use the list beside it to choose one."></canvas>
      <div class="czfsbar"><button class="czbtn" id="czfsout" hidden>← <small>Out</small></button><span class="czfst" id="czfst"></span><button class="czbtn" id="czfsinfo" aria-pressed="false">ⓘ <small>Details</small></button></div>
      <div class="czctl"><button class="czbtn" data-czzoom="-1" aria-label="Zoom in" title="Zoom in">+</button><button class="czbtn" data-czzoom="1" aria-label="Zoom out" title="Zoom out">−</button><button class="czbtn" id="czfsbtn" aria-label="${cz.fs ? 'Exit full screen' : 'Full screen'}" title="${cz.fs ? 'Exit full screen (Esc)' : 'Full screen (F)'}">${cz.fs ? '✕' : '⛶'}</button></div></div>
      <div id="czpanel" class="czpanel"></div></div>`;
  await bindCosmos();
}
async function czBindCosmos(){
  const cv = $('#cosmos');
  // v14: touch. One finger turns the view, two fingers pinch to zoom, a tap flies in. Pointer events with every finger tracked;
  // the touch and gesture listeners below only stop iPhone Safari from scrolling or zooming the page underneath.
  const pts = new Map(); cz.drag = null; cz.pinch = null;
  const startDrag = (x, y, moved, touch) => { cz.drag = {x, y, yaw: cz.tYaw, pitch: cz.tPitch, moved, touch}; };
  cv.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pts.set(e.pointerId, {x: e.clientX, y: e.clientY}); try { cv.setPointerCapture(e.pointerId); } catch {}
    if (pts.size === 1) startDrag(e.clientX, e.clientY, 0, e.pointerType !== 'mouse');
    else if (pts.size === 2){ const [a, b] = [...pts.values()]; cz.pinch = {d: Math.hypot(a.x - b.x, a.y - b.y) || 1, dist: cz.tDist}; if (cz.drag) cz.drag.moved = 99; }
  });
  cv.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect();
    if (pts.has(e.pointerId)) pts.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if (cz.pinch && pts.size >= 2){ const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1; cz.tDist = Math.max(250, Math.min(4000, cz.pinch.dist * cz.pinch.d / d)); return; }
    if (cz.drag && pts.has(e.pointerId)){ const dx = e.clientX - cz.drag.x, dy = e.clientY - cz.drag.y; cz.drag.moved = Math.max(cz.drag.moved, Math.abs(dx) + Math.abs(dy)); cz.tYaw = cz.drag.yaw + dx * .006; cz.tPitch = Math.max(-1.3, Math.min(1.3, cz.drag.pitch + dy * .005)); }
    else if (e.pointerType === 'mouse'){ const x = e.clientX - r.left, y = e.clientY - r.top, c = cardAt(x, y); cz.hoverCard = c; const h = c != null ? -1 : pickAt(x, y); cz.hover = h; cv.style.cursor = c != null || h >= 0 ? 'pointer' : 'grab'; } });
  const lift = (e, cancel) => {
    if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId);
    const d = cz.drag;
    if (pts.size === 1){ const [p] = [...pts.values()]; cz.pinch = null; startDrag(p.x, p.y, 99, true); return; } // one finger left after a pinch: keep turning, no tap
    if (pts.size) return;
    cz.drag = null; cz.pinch = null;
    if (cancel || !d || d.moved >= (d.touch ? 12 : 6)) return;
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, c = cardAt(x, y);
    if (c != null) return czOpenCard(c);
    const i = pickAt(x, y, d.touch ? 34 : 18); if (i >= 0 && i !== cz.sel) czClick(i);
  };
  cv.addEventListener('pointerup', e => lift(e, false));
  cv.addEventListener('pointercancel', e => lift(e, true));
  cv.addEventListener('lostpointercapture', e => { if (pts.has(e.pointerId)) lift(e, true); });
  cv.addEventListener('touchstart', e => e.preventDefault(), {passive: false});
  cv.addEventListener('touchmove', e => e.preventDefault(), {passive: false});
  for (const g of ['gesturestart', 'gesturechange']) cv.addEventListener(g, e => e.preventDefault());
  cv.addEventListener('wheel', e => { e.preventDefault(); cz.tDist = Math.max(250, Math.min(4000, cz.tDist * (1 + Math.sign(e.deltaY) * .12))); }, {passive: false});
  renderCosmosPanel();
  if (cz.raf) cancelAnimationFrame(cz.raf);
  cz.raf = requestAnimationFrame(drawCosmos);
  if (!cz.list[cz.lang]){
    try { cz.err = ''; await loadUniverses(cz.lang); } catch { cz.err = 'Couldn’t reach the card database. Check your connection and try again.'; }
    if (!czHere()) return;
    buildScene(); renderCosmosPanel();
  } else if (!cz.items.length) buildScene();
}
function czClick(i){
  const it = cz.items[i]; if (!it) return;
  if (it.kind === 'u'){ cz.tLook = [it.x, it.y, it.z]; cz.tDist = 260; setTimeout(() => { if (cz.level === 'multi') enterUniverse(it.ref); }, 650); }
  else openGalaxy(i);
}
document.addEventListener('click', e => {
  if (!czHere()) return;
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.czlang){ if (cz.lang !== t.dataset.czlang){ cz.lang = t.dataset.czlang; cz.level = 'multi'; cz.series = null; cz.sel = null; cz.setData = null; cz.items = []; cz.look = [0,0,0]; cz.tLook = [0,0,0]; cz.tDist = 2000; renderCosmos(); } return; }
  if (t.dataset.czu){ const u = (cz.list[cz.lang] || []).find(x => x.id === t.dataset.czu); if (u) { const i = cz.items.findIndex(x => x.ref === u); if (i >= 0) czClick(i); else enterUniverse(u); } return; }
  if (t.dataset.czg){ openGalaxy(+t.dataset.czg); $('#czpanel').scrollIntoView({block: 'start', behavior: 'smooth'}); return; }
  if (t.id === 'czback' || t.id === 'czfsout'){ czOut(); return; }
  if (t.id === 'czfsbtn'){ setCzFs(!cz.fs); return; }
  if (t.id === 'czfsinfo'){ czFsPanel(!cz.fsp); return; }
  if (t.dataset.czzoom){ cz.tDist = Math.max(250, Math.min(4000, cz.tDist * (+t.dataset.czzoom > 0 ? 1.3 : 1 / 1.3))); return; }
  if (t.id === 'cztrack'){ const code = browseCode(); if (code){ trackSet(code); status('Added ' + SETS[code].name + ' to your binder'); renderCosmosPanel(); } return; }
  if (t.dataset.czv){ czOpenCard(+t.dataset.czv); return; }
  if (t.dataset.czcatch){ const s = cz.setData && cz.setData.s, c = s && s.cards[+t.dataset.czcatch]; const code = browseCode(); if (!c || !code) return;
    const card = cardFor(code, c);
    if (!card) return; bump(code, card.num, 'R', 1); status('Caught! ' + c.name + ' added to your binder'); renderSetList(); renderCosmosPanel(); return; }
});
