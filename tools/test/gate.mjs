// v63 (audit item 1): one test gate before every deploy. tools/deploy.mjs runs it; run it by hand with  node tools/test/gate.mjs
//   (optional) WRANGLER=<wrangler's bin/wrangler.js>; default: this checkout's node_modules, else the newest one in the npx cache.  GATE_SKIP_LOCAL=1 skips the local-Worker part (not for deploys).
// Part 1, offline: page build check, buy-list watch maths, error log, store reader, Battle card rules, Tools/Stadiums, Special Energy,
//   Snap prompt, the online Battle engine (duel-check, several seeds).
// Part 2, a throwaway local Worker: a temp D1 under the OS temp folder with schema.sql, made-up sign-in values (never the site's
//   secrets), `wrangler dev --local` on a free port with a copy of wrangler.jsonc that has no AI binding and no routes (local dev hangs
//   with the AI binding); then the end-to-end checks that need it: save counter, trade corner, virtual trades, online Battle, accounts, daily caps, nonce CSP.
//   Then it stops the Worker and deletes the folder. Nothing here can reach the live site or the real D1.
// Each check is run on its own; the gate fails if any check's exit code is not 0 (a crashed check fails too, unlike a grep for FAIL).
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'; import net from 'node:net';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WIN = process.platform === 'win32';
const results = [];
// WRANGLER may name wrangler's bin/wrangler.js; else this checkout's node_modules, else the newest copy in the npx cache
function findWrangler() {
  const e = process.env.WRANGLER;
  if (e) { const j = /\.js$/.test(e) ? e : path.join(path.dirname(e), '..', 'wrangler', 'bin', 'wrangler.js'); if (fs.existsSync(j)) return j; }
  const local = path.join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js'); if (fs.existsSync(local)) return local;
  const npx = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), '.npm'), WIN ? 'npm-cache/_npx' : '_npx');
  const found = (fs.existsSync(npx) ? fs.readdirSync(npx) : []).map(d => path.join(npx, d, 'node_modules', 'wrangler'))
    .filter(d => fs.existsSync(path.join(d, 'bin', 'wrangler.js')))
    .map(d => ({ d, v: JSON.parse(fs.readFileSync(path.join(d, 'package.json'), 'utf8')).version.split('.').map(Number) }))
    .sort((a, b) => b.v[0] - a.v[0] || b.v[1] - a.v[1] || b.v[2] - a.v[2]);
  if (!found.length) throw new Error('no wrangler found: run `npx wrangler --version` once, or set WRANGLER to its bin/wrangler.js');
  return path.join(found[0].d, 'bin', 'wrangler.js');
}
function run(label, args, env = process.env) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, args, { cwd: ROOT, env, encoding: 'utf8', maxBuffer: 64 << 20 });
  const out = (r.stdout || '') + (r.stderr || '');
  const okk = r.status === 0;
  results.push({ label, ok: okk, s: ((Date.now() - t0) / 1000).toFixed(1) });
  console.log(`${okk ? 'pass' : 'FAIL'}  ${label}  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  if (!okk) console.log(out.split('\n').filter(l => /FAIL|Error|error/.test(l)).slice(0, 15).join('\n') || out.slice(-2000));
  return okk;
}

// a long offline check started in the background; its output goes to a file, so a full pipe can never stall it. finish() waits for it.
function startDuel(seed) {
  const label = `online Battle engine (40 matches, seed ${seed})`, file = path.join(os.tmpdir(), `ppb-duel-${process.pid}-${seed}.log`), fd = fs.openSync(file, 'w'), t0 = Date.now();
  const p = spawn(process.execPath, ['tools/test/duel-check.mjs', '40', String(seed)], { cwd: ROOT, stdio: ['ignore', fd, fd] });
  process.on('exit', () => { if (p.exitCode === null) p.kill(); });
  const end = new Promise(res => { p.on('error', () => res(-1)); p.on('exit', c => res(c)); });
  return { finish: async () => { const c = await end, s = ((Date.now() - t0) / 1000).toFixed(1); fs.closeSync(fd); results.push({ label, ok: c === 0, s });
    console.log(`${c === 0 ? 'pass' : 'FAIL'}  ${label}  (done by ${s} s)`); if (c !== 0) console.log(fs.readFileSync(file, 'utf8').slice(-2000)); fs.rmSync(file, { force: true }); } };
}

// v156: the offline checks are separate processes that share nothing, so 4 run side by side (the gate took over 20 minutes one at a time). Every check still runs, with the same pass rule.
const waiting = [];
const later = (label, args, env = process.env) => waiting.push({ label, args, env });
const one = ({ label, args, env }) => new Promise(res => {
  const t0 = Date.now(), p = spawn(process.execPath, args, { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] }); let out = "";
  const end = c => { const okk = c === 0, s = ((Date.now() - t0) / 1000).toFixed(1); results.push({ label, ok: okk, s }); console.log(`${okk ? "pass" : "FAIL"}  ${label}  (${s} s)`);
    if (!okk) console.log(out.split("\n").filter(l => /FAIL|Error|error/.test(l)).slice(0, 15).join("\n") || out.slice(-2000)); res(); };
  p.stdout.setEncoding("utf8"); p.stderr.setEncoding("utf8"); p.stdout.on("data", d => out += d); p.stderr.on("data", d => out += d);
  p.on("error", e => { out += e.message; }); p.on("close", end);
});
const runWaiting = () => Promise.all(Array.from({ length: Math.max(1, Math.min(4, Math.floor(os.cpus().length / 3))) }, async () => { while (waiting.length) await one(waiting.shift()); }));

/* ---------- part 1: offline ---------- */
if (process.env.GATE_ONLY_LOCAL !== '1') {
console.log('-- offline checks');
later('pages build + page checks', ['tools/pages/check.mjs']);
later('Battle at Hard looks ahead, without peeking (v109)', ['tools/test/hard-check.mjs']);
later('Battle plays itself with real cards (v108)', ['tools/test/selfplay-check.mjs', '250', '3']);
later('Battle plays itself with the last cards (v139)', ['tools/test/selfplay-check.mjs', '60', '7'], { ...process.env, LAST: '1' });
later('buy-list watch maths', ['tools/test/watch-check.mjs']);
later('one target price per wanted item (v180)', ['tools/test/targets-check.mjs']);
later('Price history: the figures add up (v149)', ['tools/test/prices-check.mjs']);
later('sealed prices are the newest ones everywhere (v179)', ['--experimental-sqlite', '--no-warnings', 'tools/test/sealednow-check.mjs']);
later('error log', ['tools/test/errlog-check.mjs']);
later('card counts: the page keeps every change (v78)', ['tools/test/counts-check.mjs']);
later('Home’s daily prize, the Apps list, the Want list’s stores (v157)', ['tools/test/home-check.mjs']);
later('the printed set checklist: every set, every card (v170)', ['tools/test/checklist-check.mjs']);
later('the game saves in one piece: the page (v99)', ['tools/test/vrev-check.mjs']);
later('End turn, Snap and Sealed: repeated taps and failed readings (v99)', ['tools/test/taps-check.mjs']);
later('Battle uses virtual cards; sealed pictures come through the site (v100)', ['tools/test/virt-check.mjs']);
later('virtual trades: all or nothing (v81)', ['--experimental-sqlite', '--no-warnings', 'tools/test/vtswap-check.mjs']);
later('deleting an account: all of theirs, none of anyone else\'s', ['--experimental-sqlite', '--no-warnings', 'tools/test/wipe-check.mjs']);
later('sealed: shelf price and opened log (v95)', ['tools/test/sealed-check.mjs']);
later('Battle card rules', ['tools/test/battle-rules-check.mjs', 'public/battle.js']);
later('Battle Tools and Stadiums', ['tools/test/tools-check.mjs']);
later('Battle Special Energy', ['tools/test/senergy-check.mjs']);
later('Battle v96 Tools, Stadiums and Energy', ['tools/test/fx96-check.mjs']);
later('Battle v97 harder attacks', ['tools/test/fx97-check.mjs']);
later('Battle v105 older attack wordings and GX', ['tools/test/fx105-check.mjs']);
later('Battle v112 the cards of three tournament decks', ['tools/test/fx112-check.mjs']);
later('Battle v113 the wordings most cards share', ['tools/test/fx113-check.mjs']);
later('Battle v114 fossils, two types and blocking Abilities', ['tools/test/fx114-check.mjs']);
later('Battle v115 Abilities that are always on', ['tools/test/fx115-check.mjs']);
later('Battle v116 Supporters, a sentence at a time', ['tools/test/fx116-check.mjs']);
later('Battle v117 the Abilities a player presses', ['tools/test/fx117-check.mjs']);
later('Battle v118 the older attack wordings', ['tools/test/fx118-check.mjs']);
later('Battle v119 private decks, guesses, tournament mode, Learner’s dead ends', ['tools/test/fx119-check.mjs']);
later('Battle v120 GX attacks', ['tools/test/fx120-check.mjs']);
later('Battle v121 the last Supporters', ['tools/test/fx121-check.mjs']);
later('Battle v122 the last Abilities you press', ['tools/test/fx122-check.mjs']);
later('Battle v123 Abilities that are always on, part one', ['tools/test/fx123-check.mjs']);
later('Battle v124 Abilities that are always on, part two', ['tools/test/fx124-check.mjs']);
later('Battle v125 Abilities that are always on, the last ones', ['tools/test/fx125-check.mjs']);
later('Battle v126 Abilities that work when a Pokémon is played or evolves', ['tools/test/fx126-check.mjs']);
later('Battle v127 Abilities that answer a hit or a Knock Out', ['tools/test/fx127-check.mjs']);
later('Battle v128 Items, part one', ['tools/test/fx128-check.mjs']);
later('Battle v129 Items, parts two and three', ['tools/test/fx129-check.mjs']);
later('Battle v130 Tools, Stadiums and Special Energy, part one', ['tools/test/fx130-check.mjs']);
later('Battle v131 Tools, Stadiums and Special Energy, part two', ['tools/test/fx131-check.mjs']);
later('Battle v132 Tools, Stadiums and Special Energy, part three', ['tools/test/fx132-check.mjs']);
later('Battle v133 Cards that depend on labels', ['tools/test/fx133-check.mjs']);
later('Battle v135 All other attacks', ['tools/test/fx134-check.mjs']);
later('Battle v136 The last attacks', ['tools/test/fx135-check.mjs']);
later('Battle v138 The missing rules of the game', ['tools/test/fx136-check.mjs']);
later('Battle v139 The last cards: LV.X, LEGEND, V-UNION and old wordings', ['tools/test/fx137-check.mjs']);
later('Battle v106 Abilities that boost damage, and the review tip', ['tools/test/fx106-check.mjs']);
later('Battle: challenges and messages show by themselves', ['tools/test/lobby-check.mjs']);
later('Battle: the computer plays itself with decks from older sets (v105)', ['tools/test/oldsets-check.mjs']);
later('The rules of the game, one by one', ['tools/test/rules-list.mjs']);
later('Battle progress: nothing plays worse, and the saved numbers are current', ['tools/battle-progress.mjs', '--check']);
later('Battle v98 match reviews', ['tools/test/review-check.mjs']);
later('Battle coach and buttons (v102)', ['tools/test/coach-check.mjs']);
later('Battle details kept on the site (v104)', ['tools/test/bd-check.mjs']);
later('Battle attack effects (v67)', ['tools/test/attfx-check.mjs']);
later('Deck School numbers (v71)', ['tools/test/deckschool-check.mjs']);
later('deck guides and How to play (v141)', ['tools/test/deckguide-check.mjs']);
later('Battle at Master: its deck, its choices, its strength (v143)', ['tools/test/fx143-check.mjs']);
later('packs: own cards only, and every card can come (v145)', ['tools/test/packs-check.mjs']);
later('pack fireworks (v88)', ['tools/test/fx-check.mjs']);
later('Ripparoo sounds and music (v169)', ['tools/test/ripfx-check.mjs']);
later('Battle effects draw, and know what to draw (v150)', ['tools/test/battlefx-check.mjs']);
later('tournaments with friends: points, cuts, the final, private decks (v146)', ['--experimental-sqlite', '--no-warnings', 'tools/test/cup-check.mjs']);
later('tournament decks are current (v146)', ['tools/build-cupdecks.mjs', '--check']);
later('Import: other apps’ lists, a backup there and back, all or nothing (v181)', ['--experimental-sqlite', '--no-warnings', 'tools/test/import-check.mjs']);
later('Search: names, near spellings, set code and number (v171)', ['tools/test/find-check.mjs']);
later('Snap prompt', ['tools/test/snap-check.mjs']);
await runWaiting();
}
const slow = process.env.GATE_ONLY_LOCAL === '1' ? [] : [7, 23].map(startDuel);   // v83: the two long ones run beside the rest

/* ---------- part 2: throwaway local Worker ---------- */
if (process.env.GATE_SKIP_LOCAL === '1') { console.log('-- local Worker checks skipped (GATE_SKIP_LOCAL=1)'); results.push({ label: 'local Worker checks', ok: false, skipped: true }); }
else {
  console.log('-- local Worker checks');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ppb-gate-'));
  const state = path.join(tmp, 'state');
  // wrangler's own JS entry, run with this node: no shell, so paths with spaces need no quoting (npx through cmd broke on them)
  const WR = findWrangler();
  const wrRun = (a, o) => execFileSync(process.execPath, [WR, ...a], o);
  const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' };
  // made-up, local-only sign-in values
  const PASS = 'gate admin pass ' + crypto.randomBytes(4).toString('hex'), SKEY = 'gate-' + crypto.randomBytes(16).toString('hex');
  const salt = crypto.randomBytes(16), hash = crypto.pbkdf2Sync(PASS, salt, 1000, 32, 'sha256');
  const vars = path.join(tmp, 'local.vars');
  // the env file expands $NAME, so each $ in the hash is written as \$ (as watchlist-check does)
  fs.writeFileSync(vars, 'PASS_HASH=pbkdf2\\$1000\\$' + salt.toString('base64') + '\\$' + hash.toString('base64') + '\nSESSION_KEY=' + SKEY + '\nCAP_READ=3\nCAP_BLOB=3\nHELP_TO=gate@example.com\n', { mode: 0o600 });   // caps-check expects 3
  // config copy: absolute paths, no AI binding, no routes, no crons
  // v166: the local Worker runs from a packed copy of src/ and public/, as a deploy does
  for (const d of ['src', 'public']) fs.cpSync(path.join(ROOT, d), path.join(tmp, 'site', d), { recursive: true });
  run('the site packs (v166)', ['tools/pack.mjs', path.join(tmp, 'site')], { ...env, WRANGLER: WR });
  const cfg = path.join(tmp, 'wrangler.gate.jsonc');
  fs.writeFileSync(cfg, JSON.stringify({ name: 'pikadex-gate', main: path.join(tmp, 'site', 'src', 'worker.js').replace(/\\/g, '/'), compatibility_date: '2026-11-01',
    assets: { directory: path.join(tmp, 'site', 'public').replace(/\\/g, '/'), binding: 'ASSETS', run_worker_first: true, html_handling: 'none', not_found_handling: 'none' },
    d1_databases: [{ binding: 'DB', database_name: 'pikadex-data', database_id: 'local-gate' }],
    send_email: [{ name: 'EMAIL' }] }, null, 1));
  const port = await new Promise(res => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
  const B = 'http://127.0.0.1:' + port;
  const d1 = file => wrRun(['d1', 'execute', 'pikadex-data', '--local', '--config', cfg, '--persist-to', state, '--file', file], { cwd: ROOT, env, stdio: 'ignore' });
  let dev = null;
  const stop = () => { if (!dev) return; try { if (WIN) execFileSync('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore' }); else process.kill(-dev.pid, 'SIGTERM'); } catch {} dev = null; };
  process.on('exit', () => { stop(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} });
  try {
    d1(path.join(ROOT, 'schema.sql'));

    const seed = path.join(tmp, 'seed.sql'), now = Date.now();
    fs.writeFileSync(seed, `INSERT OR IGNORE INTO users (id,name,pass_hash,role,created,since) VALUES ('owner','Owner','','admin',${now},0);\n` +
      `INSERT OR IGNORE INTO docs (user,coll,id,data,updated) VALUES ('owner','owned','SVI','{"c":{"1":{"N":1}}}',${now});\n` +
      `INSERT OR IGNORE INTO docs (user,coll,id,data,updated) VALUES ('owner','vgame','state','{"wallet":1234,"era":2}',${now});\n` +
      `INSERT OR IGNORE INTO docs (user,coll,id,data,updated) VALUES ('_shared','pxlatest','SVI','{"day":"2026-12-19","p":{"1|N":0.25}}',${now});\n` +
      'CREATE TABLE IF NOT EXISTS prices (k TEXT NOT NULL, day TEXT NOT NULL, usd REAL, src TEXT NOT NULL, PRIMARY KEY (k, day));\n' +
      "INSERT OR IGNORE INTO prices VALUES ('c|SVI|1|R','2026-12-18',0.2,'tcg'),('c|SVI|1|R','2026-12-19',0.25,'tcg'),('c|SVI|1|RH','2026-12-19',0.4,'tcg'),('c|SVI|2|R','2026-12-19',0.3,'tcg');\n");
    d1(seed);
    const log = fs.openSync(path.join(tmp, 'dev.log'), 'w');
    dev = spawn(process.execPath, [WR, 'dev', '--local', '--config', cfg, '--persist-to', state, '--env-file', vars, '--port', String(port), '--ip', '127.0.0.1'],
      { cwd: ROOT, env, stdio: ['ignore', log, log], detached: !WIN });
    let up = false;
    for (let i = 0; i < 120 && !up; i++) { try { const r = await fetch(B + '/api/me'); up = r.status > 0; } catch { await new Promise(r => setTimeout(r, 1000)); } }
    if (!up) throw new Error('local wrangler dev did not start:\n' + fs.readFileSync(path.join(tmp, 'dev.log'), 'utf8').slice(-2000));
    const cenv = { ...process.env, PPB_SESSION_KEY: SKEY };
    // each check signs in a few times; the sign-in limits (5 per IP per 15 min, 60 site-wide) would refuse later checks, so clear them
    const clear = path.join(tmp, 'clear.sql'); fs.writeFileSync(clear, 'DELETE FROM logins;\n');
    const http = [['card counts: the server adds changes (v78)', 'counts-check.mjs'], ['the game saves in one piece (v99)', 'vrev-check.mjs'], ['trade corner', 'trade-check.mjs'], ['a whole set onto the Want list, and undo (v173)', 'want-check.mjs'], ['importing a backup into another account, and undo (v181)', 'import-http-check.mjs'], ['virtual trades', 'vtrade-check.mjs'],
      ['online Battle through the Worker', 'duel-http-check.mjs'], ['tournaments through the Worker (v146)', 'cup-http-check.mjs'], ['accounts', 'accounts-check.mjs'], ['download and delete my data', 'mydata-check.mjs'], ['a locked name opens on a known device only', 'device-check.mjs'], ['daily caps on readings and photos', 'caps-check.mjs'], ['nonce CSP on every page', 'csp-check.mjs'], ['messages from the Help page (v177)', 'help-check.mjs'], ['packed files arrive whole (v166)', 'packed-check.mjs']];
    for (const [label, f] of http) { d1(clear); run(label, ['tools/test/' + f, B, PASS], cenv); }
  } catch (e) { console.log('FAIL  local Worker: ' + e.message); results.push({ label: 'local Worker', ok: false }); }
  finally { stop(); }
}

for (const d of slow) await d.finish();
const bad = results.filter(r => !r.ok);
console.log(`\ngate: ${results.length - bad.length} of ${results.length} passed` + (bad.length ? ' — failed: ' + bad.map(r => r.label).join('; ') : ' — all passed'));
process.exit(bad.length ? 1 : 0);
