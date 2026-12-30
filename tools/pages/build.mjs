// v31: The site is three pages built from the sources in pages/. Edit pages/*, then run `node tools/pages/build.mjs`.
// `--check` rebuilds in memory and fails if anything in public/ is out of date (run it before every commit and deploy).
// page     address   bundle                                   extra scripts
// Binder   /         core.js + compare.js + collection.js + dupes.js + find.js + stores.js + targets.js + help.js + trends.js + binder.js   (v87: the screens only this page shows)
// Packs    /packs    core.js + packs.js + packs-boot.js       fx.js (v47 sound + effects), shop.js
// Battle   /battle   core.js + battle-boot.js                 battlefx.js, battle.js; deckschool.js, deckguide.js and fx.js when they are needed (v165: `late`, their hashes are on data-v)
// v179: public/pxcalc.js, the price sums, comes before core.js on all three (Price history loads it too).
// The extra scripts live in public/ as they are; since v35 their ?v= is a hash of the file too, so an edit can't be hidden
// behind a browser's copy of the old one (it used to be a number bumped by hand).
// v55 (audit: every page sent its own copy of core): core.js is its own file, /p/core.js, the same on all three pages, so
// the browser downloads it once and keeps it. The page's own part (/p/binder.js, packs.js, battle.js) comes right after it.
// Both are plain scripts, no longer wrapped in one function: they share the page's global scope, which is how the page
// part still sees core's names. check.mjs (6) fails if two scripts on a page declare the same top-level name or one hides
// a browser built-in (tools/pages/browser-globals.txt). Before v55 each bundle was one wrapped function (core + part).
// v63: the data files' hashes (DATA_V) are on each page's <html data-v>, and sets.json is served to the pages in 8 parts (see below).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {strip} from './css.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = path.join(ROOT, 'pages'), PUB = path.join(ROOT, 'public');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8').replace(/\r\n/g, '\n');
const hash = s => crypto.createHash('sha256').update(s).digest('hex').slice(0, 10);
const PAGES = [
  {page: 'binder', html: 'app.html', bundle: 'binder.js', parts: ['compare.js', 'collection.js', 'dupes.js', 'find.js', 'stores.js', 'targets.js', 'help.js', 'trends.js', 'binder.js'], extra: ['scrollkeep.js']},
  {page: 'packs', html: 'packs.html', bundle: 'packs.js', parts: ['packs.js', 'packs-boot.js'], extra: ['fx.js', 'ripfx.js', 'shop.js', 'scrollkeep.js']},
  {page: 'battle', html: 'battle.html', bundle: 'battle.js', parts: ['battle-boot.js'], extra: ['battlefx.js', 'battle.js', 'scrollkeep.js'], late: {school: 'deckschool.js', guide: 'deckguide.js', fx: 'fx.js'}},
];
const out = {}; // public-relative path -> text
// v89: the notes in app.css stay in pages/; the browser gets the same rules without them
const css = '/* built by tools/pages/build.mjs from pages/app.css: edit that, not this file */\n' + strip(read('app.css')); out['app.css'] = css;
const shell = read('shell.html');
// v48: public/see.js (Easy to see settings) runs before the page draws, so it goes first
const see = hash(fs.readFileSync(path.join(PUB, 'see.js'), 'utf8').replace(/\r\n/g, '\n'));
const pubHash = f => hash(fs.readFileSync(path.join(PUB, f)));
// v55: the Multiverse's drawing code is its own file, loaded by core only when a Multiverse is shown (never on phones)
const cosmos = '/* built by tools/pages/build.mjs from pages/cosmos.js: edit that, not this file */\n' + read('cosmos.js');
out['p/cosmos.js'] = cosmos;
// v87: Snap is its own file too, loaded by core when Snap is opened
const snapJs = '/* built by tools/pages/build.mjs from pages/snap.js: edit that, not this file */\n' + read('snap.js');
out['p/snap.js'] = snapJs;
// v170: the printed checklist too, loaded when its button is first pressed
const checkJs = '/* built by tools/pages/build.mjs from pages/checklist.js: edit that, not this file */\n' + read('checklist.js');
out['p/checklist.js'] = checkJs;
// v181: and importing a backup or another app's list
const importJs = '/* built by tools/pages/build.mjs from pages/import.js: edit that, not this file */\n' + read('import.js');
out['p/import.js'] = importJs;
// v63 (audit 7): sets.json goes to the pages as 8 parts, public/sets/c0.json ... c7.json. Each set's part is fixed by its code (a
// small hash of the letters), so a set's change re-downloads only its part. c0 also carries the price note and the sets' order.
// public/sets.json itself stays the one source (the Worker and the standalone pages read it whole).
const NPARTS = 8;
const partOf = code => { let h = 0; for (const ch of code) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % NPARTS; };
const setsAll = JSON.parse(fs.readFileSync(path.join(PUB, 'sets.json'), 'utf8'));
const partsOut = Array.from({length: NPARTS}, () => ({sets: {}}));
partsOut[0]._prices = setsAll._prices; partsOut[0].order = Object.keys(setsAll.sets);
for (const [k, v] of Object.entries(setsAll.sets)) partsOut[partOf(k)].sets[k] = v;
const setsV = partsOut.map((p, i) => { const t = JSON.stringify(p); out['sets/c' + i + '.json'] = t; return 'c' + i + '.' + hash(t); }).join(',');
// the data files' hashes go on each page's <html data-v> (core.js reads them there), so core.js itself only changes when its code does
const cosmosV = hash(cosmos);
const dataV = `sets=${setsV};setinfo=${pubHash('setinfo.json')};cosmos=${cosmosV};snap=${hash(snapJs)};types=${pubHash('cardtypes.json')};snapfp=${pubHash('snapfp.bin')};catalog=${pubHash('catalog.json')};symbols=${pubHash('symbols.webp')};checklist=${hash(checkJs)};import=${hash(importJs)};cktypes=${pubHash('cktypes.json')};ckfont=${pubHash('ckfont.json')}`;
const core = '/* built by tools/pages/build.mjs from pages/core.js: edit that, not this file */\n' + read('core.js');
if (!/dataset\.v\b/.test(core)) throw new Error('core.js lost its DATA_V reader');
out['p/core.js'] = core;
for (const p of PAGES){
  const js = `/* built by tools/pages/build.mjs from ${p.parts.map(f => 'pages/' + f).join(' + ')}: edit those, not this file. Runs after /p/core.js. */\n`
    + p.parts.map(f => `/* ===== pages/${f} ===== */\n` + read(f)).join('\n');
  out['p/' + p.bundle] = js;
  // v63 (audit 6): defer, so the page shell (header, side panel, background) is drawn before the scripts run; order is kept
  const scripts = [`<script src="/pxcalc.js?v=${hash(fs.readFileSync(path.join(PUB, 'pxcalc.js'), 'utf8').replace(/\r\n/g, '\n'))}" defer></script>`, `<script src="/p/core.js?v=${hash(core)}" defer></script>`, `<script src="/p/${p.bundle}?v=${hash(js)}" defer></script>`, ...p.extra.map(s => `<script src="/${s}?v=${hash(fs.readFileSync(path.join(PUB, s), 'utf8').replace(/\r\n/g, '\n'))}" defer></script>`)].join('\n');
  out[p.html] = shell.replace('<html lang="en" data-theme="light">', `<html lang="en" data-theme="light" data-page="${p.page}" data-v="${dataV}${Object.entries(p.late || {}).map(([k, f]) => `;${k}=${hash(fs.readFileSync(path.join(PUB, f), 'utf8').replace(/\r\n/g, '\n'))}`).join('')}">`)
    .replace('{{HEAD}}', `<script src="/see.js?v=${see}"></script>\n<link rel="stylesheet" href="/app.css?v=${hash(css)}">`).replace('{{SCRIPTS}}', scripts);
  if (!out[p.html].includes(`data-page="${p.page}"`)) throw new Error('shell lost its <html> tag');
}
// v63 (audit 9): the standalone pages (account, trade, compare, prices, button, ...) are hand-written, but their ?v= on our own
// scripts and styles (/see.js, /scrollkeep.js, /fonts/fonts.css, ...) is now the file's hash, written here, instead of a number
// bumped by hand. --check fails when one is out of date, like any built file.
const textHash = f => hash(fs.readFileSync(path.join(PUB, f), 'utf8').replace(/\r\n/g, '\n'));
const built = new Set(PAGES.map(p => p.html));
// files this build writes already carry their hash (and public/ may still hold the old copy), so they are left alone here
const verHash = text => text.replace(/(src|href)="\/([\w\/.-]+\.(?:js|css))\?v=[^"]*"/g, (m, a, file) => !(file in out) && fs.existsSync(path.join(PUB, file)) ? `${a}="/${file}?v=${textHash(file)}"` : m);
for (const f of built) out[f] = verHash(out[f]);   // the three main pages: /fonts/fonts.css
for (const f of fs.readdirSync(PUB).filter(f => f.endsWith('.html') && !built.has(f))) out[f] = verHash(fs.readFileSync(path.join(PUB, f), 'utf8').replace(/\r\n/g, '\n'));
const check = process.argv.includes('--check');
let stale = 0;
for (const [f, text] of Object.entries(out)){
  const dest = path.join(PUB, f), have = fs.existsSync(dest) ? fs.readFileSync(dest, 'utf8').replace(/\r\n/g, '\n') : null;
  if (have === text) continue;
  stale++;
  if (check) console.error('out of date: public/' + f);
  else { fs.mkdirSync(path.dirname(dest), {recursive: true}); fs.writeFileSync(dest, text); console.log('wrote public/' + f, text.length, 'bytes'); }
}
if (check && stale){ console.error(`${stale} built file(s) out of date: run node tools/pages/build.mjs`); process.exit(1); }
if (check) console.log('pages: built files up to date');
