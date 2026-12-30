// v31 checks for the three-page build. Run before every commit and deploy: `node tools/pages/check.mjs` (exit 1 = stop).
//  1. public/ matches pages/ (build.mjs --check).
//  2. Each bundle is valid JavaScript.
//  3. The Binder and Battle bundles leave out the pack game. Code they share with it (core.js) still names some pack-game
//     functions, in branches that only run on the Packs page (a button only the pack game draws, view.name === 'game', `op`
//     set). Each such name was checked by hand and is listed in SHARED_OK with why. A new one fails until someone checks it.
//  4. shop.js and battle.js only read helpers their page hands them in window.PPB.
//  6. (v55) The scripts of a page share one global scope now: no two declare the same top-level name, and none hides a
//     browser built-in listed in browser-globals.txt (a `let history` would break every script's history.back()).
//  7. (v89) pages/app.css has no style that can never show (the same selector sets it again further down) and no name nothing uses.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {scan} from './scan.mjs';
import {parse, dead, unused, codeWords, lineOf} from './css.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const pub = f => fs.readFileSync(path.join(ROOT, 'public', f), 'utf8');
let bad = 0; const fail = m => { bad++; console.error('FAIL ' + m); };

// 1
try { execFileSync(process.execPath, [path.join(ROOT, 'tools/pages/build.mjs'), '--check'], {stdio: 'inherit'}); } catch { fail('built files are out of date'); }
// 2
for (const b of ['core', 'cosmos', 'binder', 'packs', 'battle']){
  try { execFileSync(process.execPath, ['--check', path.join(ROOT, 'public/p', b + '.js')], {stdio: 'pipe'}); } catch (e) { fail(`p/${b}.js does not parse: ${String(e.stderr).split('\n').slice(0, 4).join(' ')}`); }
}
// 3
const SHARED_OK = {
  vGradeBtn: 'viewer, only for a virtual-binder card (V), which only the Packs page opens',
  game: 'click/change handlers, only for pack-game buttons and view.name === "game"', rvStats: 'opBal, after `if (!op) return`',
  FIN_BADGE: 'finBadge returns before it', fpKind: 'finBadge returns before it', FIN_SHORT: 'finBadge returns before it',
  renderGame: 'only when view.name is game (route sends that view to /packs)', renderVBinder: 'only when view.name is vbinder',
  closeOpening: 'only when `op` (an open pack) is set', saveGame: 'pack-game buttons only', runSim: 'pack-game buttons only',
  buyFantasy: 'pack-game buttons only', buyMine: 'pack-game buttons only (data-mybuy)', vbCopiesHtml: 'viewer, typeof-guarded', GRADE_NAME: 'viewer label, typeof-guarded', buyBlister: 'pack-game buttons only', openPack: 'pack-game buttons only', settle: 'pack-game buttons only',
  queueTidy: 'virtual binder change handler only', opTotals: 'setCur, only when `op`',
  bootCheck: 'start(), only when PAGE === "packs"'};
// v55: core and the page part are two files now; they are read as one, the way the page runs them
const bundle = b => { const t = pub('p/core.js') + '\n' + pub('p/cosmos.js') + '\n' + pub('p/checklist.js') + '\n' + (b === 'binder' ? pub('p/snap.js') + '\n' + pub('p/import.js') + '\n' : '') + pub('p/' + b + '.js'), n = t.split(/\r?\n/).length; return scan(t, 1, n); };
const packs = bundle('packs'), packDecl = new Set(packs.flatMap(i => i.decl));
for (const b of ['binder', 'battle']){
  const it = bundle(b), decl = new Set(it.flatMap(i => i.decl));
  for (const i of it) for (const u of i.used) if (packDecl.has(u) && !decl.has(u) && !SHARED_OK[u]) fail(`p/${b}.js line ${i.from} uses ${u}, which only the Packs page has. Guard it or move it to core.js, then list it in SHARED_OK.`);
}
// 3b (v87): the other way round, for the screens only the Binder page has (compare.js, collection.js)
const SNAP_BTN = 'snap.js: openSnap() after it loads, or a button only it draws';
const BINDER_OK = {renderImport: 'openImport(), after typeof renderImport says it is there', setSealBox: 'renderSet(), only when PAGE is "binder"', renderFind: 'render(), after PAGE !== "binder" returns', renderCompare: 'render(), after PAGE !== "binder" returns', renderColl: 'render(), after PAGE !== "binder" returns', renderDupes: 'render(), after PAGE !== "binder" returns', renderClosest: 'render(), after PAGE !== "binder" returns', renderHelp: 'render(), after PAGE !== "binder" returns', pxtChip: 'setRow() and dexCost(), only when PAGE is "binder"', ovTrendHtml: 'renderOverview(), a Binder view', ovChange: 'renderOverview() and ovValSync(), which stops when Home is not drawn',
  renderBuy: 'render(), only when PAGE is "binder", and the picker only it draws', pxNews: 'renderOverview(), a Binder view', wantOffers: 'renderOverview(), a Binder view', cardWant: 'renderViewer(), only when PAGE is "binder"', cwFin: 'renderViewer(), only when PAGE is "binder"', tgKeep: 'renderViewer(), only when PAGE is "binder"', buyShowSet: 'route(), only when PAGE is "binder"', cardWantDraw: 'the buylist listener, only when PAGE is "binder"', wantOrders: 'the vgame listener, typeof-guarded',
  renderSnap: SNAP_BTN, runSnap: SNAP_BTN, addSnap: SNAP_BTN, snapRotate: SNAP_BTN, snapReshoot: SNAP_BTN, snapFinAsk: SNAP_BTN, snapFinReview: SNAP_BTN, snapSumRefresh: SNAP_BTN, snapQtyShow: SNAP_BTN, snapPickFinish: SNAP_BTN, snapQty: SNAP_BTN, snapSearchHtml: SNAP_BTN};
const bindDecl = new Set(bundle('binder').flatMap(i => i.decl));
for (const b of ['packs', 'battle']){
  const it = bundle(b), decl = new Set(it.flatMap(i => i.decl));
  for (const i of it) for (const u of i.used) if (bindDecl.has(u) && !decl.has(u) && !BINDER_OK[u]) fail(`p/${b}.js line ${i.from} uses ${u}, which only the Binder page has. Guard it or move it to core.js, then list it in BINDER_OK.`);
}
// 4
const ppbKeys = file => { const t = fs.readFileSync(path.join(ROOT, 'pages', file), 'utf8'); const m = t.match(/window\.PPB = \{([\s\S]*?)\};/); if (!m) throw new Error('no window.PPB in ' + file);
  return new Set([...m[1].matchAll(/(?:get\s+)?([A-Za-z_$][\w$]*)\s*(?:\(\)|,|$|\})/g)].map(x => x[1]).filter(k => k !== 'return')); };
const reads = file => { const t = pub(file), set = new Set();
  for (const m of t.matchAll(/const\s*\{([^}]*)\}\s*=\s*P\s*;/g)) for (const k of m[1].split(',')) if (k.trim()) set.add(k.trim().split(/\s*:\s*/)[0]);
  for (const m of t.matchAll(/\bP\.([A-Za-z_$][\w$]*)/g)) set.add(m[1]); return set; };
for (const [file, boot] of [['shop.js', 'packs-boot.js'], ['battle.js', 'battle-boot.js'], ['deckschool.js', 'battle-boot.js'], ['deckguide.js', 'battle-boot.js']]){
  const have = ppbKeys(boot); for (const k of reads(file)) if (!have.has(k)) fail(`${file} reads PPB.${k}, which pages/${boot} doesn't hand over`);
}
// 5 (v48): every reading-size font follows Menu → 👓 Easy to see → Text size (calc(Npx*var(--ts))), and see.js comes first on each page
try { execFileSync(process.execPath, [path.join(ROOT, 'tools/a11y/scale-fonts.mjs'), '--check'], {stdio: 'inherit'}); } catch { fail('a font size skips the Text size setting'); }
for (const h of ['app.html', 'packs.html', 'battle.html']) if (!/<script src="\/see\.js\?v=/.test(pub(h))) fail(h + ' does not load see.js');
for (const h of ['account.html', 'trade.html', 'prices.html', 'compare.html']) if (!pub(h).includes('/see.js?v=')) fail(h + ' does not load see.js');
// browser names a script may take, each checked by hand
const GLOBAL_OK = {status: 'core.js function status(): window.status is a legacy status-bar text nobody here reads'};
// 6 (v55): each page's scripts, in page order, compiled into one shared global scope. Declaring a name twice throws a
// SyntaxError before anything runs; a browser name is tried with `let <name>;`, which throws only if a script declared it.
// (The scripts also start running here and stop at the first browser-only call; that is expected and ignored.)
const GLOBALS = fs.readFileSync(path.join(ROOT, 'tools/pages/browser-globals.txt'), 'utf8').split(/\r?\n/).filter(Boolean);
for (const h of ['app.html', 'packs.html', 'battle.html']){
  // the Multiverse and Snap files join the Binder page's scope when they load, so they are checked there too
  const srcs = [...[...pub(h).matchAll(/<script src="\/([^"?]+)\?v=/g)].map(m => m[1]), ...(h === 'app.html' ? ['p/cosmos.js', 'p/snap.js', 'p/checklist.js', 'p/import.js'] : h === 'packs.html' ? ['p/checklist.js'] : h === 'battle.html' ? ['deckschool.js', 'deckguide.js', 'fx.js'] : [])], ctx = vm.createContext({});
  for (const s of srcs){ try { vm.runInContext(pub(s), ctx, {filename: s, timeout: 1000}); } catch (e) {
    if (e instanceof SyntaxError || e.name === 'SyntaxError') fail(`${h}: ${s} can't share the page with the scripts before it: ${e.message}`); } }
  const hid = GLOBALS.filter(g => { try { vm.runInContext(`let ${g};`, ctx); return false; } catch (e) { return /already been declared/.test(e.message); } });
  for (const g of hid) if (!GLOBAL_OK[g]) fail(`${h}: a script declares ${g}, which hides the browser's own ${g}`);
}
// 7 (v89): change a style where it is, instead of adding a second one that hides it
{ const text = fs.readFileSync(path.join(ROOT, 'pages/app.css'), 'utf8').replace(/\r\n/g, '\n'), css = parse(text);
  for (const b of dead(css).slice(0, 10)) fail(`app.css line ${lineOf(text, b.decl.start)}: ${b.decl.prop} on ${b.rule.sel.join(',').slice(0, 60)} never shows, line ${lineOf(text, b.by.start)} replaces it. Delete the earlier one.`);
  for (const u of unused(css, codeWords()).slice(0, 10)) fail(`app.css line ${lineOf(text, u.start)}: nothing uses ${u.name}. Delete the rule, or add the name to MADE in css.mjs if a script builds it.`); }
// 8 (v148, asked twice): the lake picture stands still; only the layers over it move
{ const css = fs.readFileSync(path.join(ROOT, 'pages/app.css'), 'utf8'), core = fs.readFileSync(path.join(ROOT, 'pages/core.js'), 'utf8');
  for (const m of css.matchAll(/([^{}]*\.m-(?:world|far|photo)\b[^{},]*(?:,[^{}]*)?)\{([^{}]*)\}/g)) if (/(?:^|;)\s*(?:animation|transform|translate|scale|rotate|transition)\s*:/.test(m[2])) fail('app.css moves the lake picture: ' + m[1].trim().slice(-60));
  if (/farG|m-(?:far|world|photo)'\)\.style\.transform/.test(core)) fail('core.js moves the lake picture'); }
// 9 (v161): the lake picture stays light. core.js and glass.css ask for the same AVIF copies by the same screen rule, and each copy is there and small
{ const core = fs.readFileSync(path.join(ROOT, 'pages/core.js'), 'utf8'), glass = fs.readFileSync(path.join(ROOT, 'public/glass.css'), 'utf8'), MAX = {'': 450, '-big': 650, '-phone': 280};
  const rule = '(min-width:2049px),(min-resolution:1.5dppx)', cv = (core.match(/'\.avif\?v=(\d+)'/) || [])[1];
  if (!core.includes(rule) || !glass.includes('@media ' + rule)) fail('core.js and glass.css pick the lake picture by different screen rules');
  for (const n of ['day', 'night']) for (const s of ['', '-big', '-phone']){ const f = `meadow-${n}${s}.avif`, p = path.join(ROOT, 'public/bg', f);
    if (!cv || !glass.includes(`/bg/${f}?v=${cv})`)) fail(`glass.css does not ask for ${f} with core.js's version number`);
    if (!fs.existsSync(p)) fail(f + ' is missing'); else if (fs.statSync(p).size > MAX[s] * 1000) fail(`${f} is over ${MAX[s]} KB`); } }
// 10 (v168): the Pikadex screens drift by sliding layers. Moving a background redraws every screen on every frame and halved Home's frame rate
{ const css = fs.readFileSync(path.join(ROOT, 'pages/app.css'), 'utf8'), drift = (css.match(/@keyframes dx3drift\{(?:[^{}]*\{[^{}]*\})+/) || [''])[0];
  if (!/transform/.test(drift) || /background|filter|box-shadow/.test(drift)) fail('app.css: dx3drift may only move transform');
  for (const m of css.matchAll(/([^{}]*\.dx-lcd)\{([^{}]*)\}/g)) if (/(?:^|;)\s*animation\s*:/.test(m[2])) fail('app.css animates a whole Pikadex screen: ' + m[1].trim().slice(-60));
  for (const f of ['core.js', 'packs.js']){ const s = fs.readFileSync(path.join(ROOT, 'pages', f), 'utf8');
    for (const m of s.matchAll(/class="dx-lcd[^<>]*>(.{0,14})/g)) if (!/^(?:\$\{DXLF\}|' \+ DXLF)/.test(m[1])) fail(`${f}: a Pikadex screen without \${DXLF} right after its opening tag (its lights and grid)`); } }
process.on('unhandledRejection', () => {});   // promises the scripts started in (6) fail without a browser
if (bad){ console.error(bad + ' problem(s)'); process.exit(1); }
console.log('pages: all checks passed');
