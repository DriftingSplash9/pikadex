// v33: watchlist API + daily price snapshot checks against a LOCAL wrangler dev (local D1 only; never touches remote).
// Run: node tools/test/watchlist-check.mjs   (exits 1 on any failure)
// Repeatable: every run makes its own throwaway local D1 under a temp folder, applies schema.sql, starts wrangler dev on a free
// port with made-up local-only sign-in values, runs the checks, then stops the server and deletes the folder.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'; import net from 'node:net';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WIN = process.platform === 'win32';
const WR = process.env.WRANGLER || path.join(ROOT, 'node_modules', '.bin', WIN ? 'wrangler.cmd' : 'wrangler');
const q_ = a => WIN ? a.map(x => /[\s"]/.test(x) ? '"' + x.replace(/"/g, '\\"') + '"' : x) : a;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('ok  ', m); } else { fail++; console.log('FAIL', m); } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pika-wl-'));
const state = path.join(tmp, 'state');
// made-up local-only values (not the site's secrets)
const PASS = 'local-test-pass', BRIEF = 'local-brief-' + crypto.randomBytes(6).toString('hex');
const salt = crypto.randomBytes(16), hash = crypto.pbkdf2Sync(PASS, salt, 1000, 32, 'sha256');
const vars = path.join(tmp, 'local.vars');
fs.writeFileSync(vars, 'PASS_HASH=pbkdf2\\$1000\\$' + salt.toString('base64') + '\\$' + hash.toString('base64') + '\nSESSION_KEY=local-test-' + crypto.randomBytes(8).toString('hex') + '\nBRIEF_TOKEN=' + BRIEF + '\n', { mode: 0o600 });
const port = await new Promise(res => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const B = 'http://127.0.0.1:' + port;
const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' };
execFileSync(WIN ? '"' + WR + '"' : WR, q_(['d1', 'execute', 'pikadex-data', '--local', '--persist-to', state, '--file', 'schema.sql']), { cwd: ROOT, env, stdio: 'ignore', shell: WIN });
let sqlN = 0;   // v33.2: each statement goes through a file, so JSON quotes survive the Windows shell
const sql = q => { const f = path.join(tmp, 'q' + (++sqlN) + '.sql'); fs.writeFileSync(f, q + ';\n');
  return JSON.parse(execFileSync(WIN ? '"' + WR + '"' : WR, q_(['d1', 'execute', 'pikadex-data', '--local', '--persist-to', state, '--json', '--file', f]), { cwd: ROOT, env, encoding: 'utf8', shell: WIN })); };
const log = fs.openSync(path.join(tmp, 'dev.log'), 'w');
const dev = spawn(WIN ? '"' + WR + '"' : WR, q_(['dev', '--local', '--persist-to', state, '--env-file', vars, '--port', String(port), '--ip', '127.0.0.1']), { cwd: ROOT, env, stdio: ['ignore', log, log], detached: !WIN, shell: WIN });
const stop = () => { try { if (WIN) execFileSync('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore' }); else process.kill(-dev.pid, 'SIGTERM'); } catch {} };
process.on('exit', () => { stop(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} });
try {
  let up = false;
  for (let i = 0; i < 90 && !up; i++) { try { await fetch(B + '/api/watchlist'); up = true; } catch { await new Promise(r => setTimeout(r, 1000)); } }
  if (!up) throw new Error('local wrangler dev did not start; see ' + path.join(tmp, 'dev.log'));
  const lr = await fetch(B + '/login', { method: 'POST', body: new URLSearchParams({ p: PASS }), redirect: 'manual' });
  const cookie = (lr.headers.get('set-cookie') || '').split(';')[0];
  ok(lr.status === 303 && cookie.startsWith('s='), 'local sign-in');
  const req = async (method, path, body, o = {}) => {
    const h = { 'Content-Type': 'application/json' };
    if (method !== 'GET' && !o.noX) h['X-Req'] = '1';
    if (!o.anon) h.Cookie = cookie;
    if (o.bearer) h.Authorization = 'Bearer ' + o.bearer;
    if (o.cookie) h.Cookie = o.cookie;
    const go = () => fetch(B + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const r = await go().catch(go);   // a kept-open connection can close while a wrangler command holds this script up
    let j = null; try { j = await r.json(); } catch {}
    return { s: r.status, j };
  };
  console.log('-- watchlist API');
  ok((await req('GET', '/api/watchlist', undefined, { anon: true })).s === 401, 'signed-out GET watchlist -> 401');
  ok((await req('GET', '/api/snapshot', undefined, { anon: true })).s === 401, 'signed-out GET snapshot -> 401');
  ok((await req('POST', '/api/watchlist', { kind: 'other', name: 'x' }, { noX: true })).s === 400, 'write without X-Req -> 400');
  let r = await req('GET', '/api/watchlist'); ok(r.s === 200 && r.j.items.length === 0, 'fresh local D1: nothing with a target');
  const put = (id, d) => req('PUT', '/api/d/buylist/' + id, { phase: 'Wishlist', got: false, added: '2026-12-14T00:00:00.000Z', ...d });
  const card = 'SSP-238', box = 't-123456', sale = 'x-sale1';
  await put(card, { set: 'SSP', num: 238, finish: 'R', name: 'Pikachu ex', target: 120, targetCur: 'CAD' });
  await put(box, { kind: 'sealed', name: 'Surging Sparks Booster Box', pid: 123456, group: 999, target: 100 });
  await put(sale, { kind: 'sealed', name: 'Some sale', url: 'https://example.ca/sale', notes: 'free text', target: 50, targetCur: 'CAD' });
  await put('SSP-1', { set: 'SSP', num: 1, finish: 'R', name: 'no target' }); await put('SSP-2', { set: 'SSP', num: 2, finish: 'R', name: 'got it', target: 5, got: true });
  r = await req('GET', '/api/watchlist'); const by = Object.fromEntries((r.j.items || []).map(e => [e.id, e]));
  ok(Object.keys(by).sort().join() === [card, box, sale].sort().join(), 'only what is still to get and has a target');
  ok(by[card].key === 'c|SSP|238|R' && by[card].max_price_cad === 120 && by[card].kind === 'card' && by[card].active === true, 'a card: key, and a CA$ target as typed');
  const fx = await req('GET', '/api/fx'); if (fx.s === 200) ok(by[box].key === 't|123456' && by[box].kind === 'booster_box' && Math.abs(by[box].max_price_cad - 100 * fx.j.rate) < .02, 'a box: a US$ target in CA$ at the day’s rate');
  ok(by[sale].key === null && by[sale].url === 'https://example.ca/sale' && by[sale].notes === 'free text', 'a free-form item: no price key, link and notes');
  r = await req('GET', '/api/watchlist/' + card); ok(r.s === 200 && r.j.item.name === 'Pikachu ex', 'get one'); ok((await req('GET', '/api/watchlist/SSP-1')).s === 404, 'one without a target -> 404');
  ok((await req('POST', '/api/watchlist', { kind: 'etb', name: 'x' })).s === 410 && (await req('DELETE', '/api/watchlist/' + card)).s === 410, 'an old page adding or removing an alert is told to reload');
  ok((await req('PATCH', '/api/watchlist/' + card, { last_seen_at: 'not a time' })).s === 400, 'bad last_seen_at -> 400'); ok((await req('PATCH', '/api/watchlist/nope', { dismissed: true })).s === 404, 'patch missing -> 404');
  ok((await req('GET', '/api/c/watchlist')).s === 404, 'generic /api/c/watchlist -> 404'); ok((await req('PUT', '/api/d/snapshot/x', { a: 1 })).s === 404, 'generic /api/d/snapshot -> 404');
  const doc = async id => (await req('GET', '/api/d/buylist/' + id)).j.data;
  await req('PATCH', '/api/d/buylist/' + card, { target: 80 }); let d = await doc(card); ok(d.target === 80 && !d.targetCur, 'a page from before v180 saves US$: the old CA$ mark goes');
  await req('PATCH', '/api/d/buylist/' + card, { got: false }); await req('PATCH', '/api/d/buylist/' + card, { target: 120, targetCur: 'CAD' }); d = await doc(card); ok(d.target === 120 && d.targetCur === 'CAD' && d.name === 'Pikachu ex', 'the new page saves the amount and its currency');
  await req('PUT', '/api/d/buylist/PAL-1', { set: 'PAL', num: 1, name: 'a', added: 'S', got: false }); await req('PUT', '/api/d/buylist/PAL-2', { set: 'PAL', num: 2, name: 'b', added: 'S', got: false, target: 3 });
  r = await req('POST', '/api/buylist/batch', { del: ['PAL-1', 'PAL-2'], added: 'S' }); ok(r.j.ids.join() === 'PAL-1', 'Undo of "add all missing" keeps a card given a target since');
  await req('DELETE', '/api/d/buylist/PAL-2'); await req('DELETE', '/api/d/buylist/SSP-1');

  console.log('-- brief key');
  const bk = { anon: true, bearer: BRIEF };
  ok((await req('GET', '/api/watchlist', undefined, bk)).s === 200, 'brief key GET watchlist');
  ok((await req('GET', '/api/watchlist', undefined, { anon: true, bearer: 'wrong' })).s === 401, 'wrong brief key -> 401');
  ok((await req('GET', '/api/c/owned', undefined, bk)).s === 401, 'brief key cannot read other collections');
  ok((await req('DELETE', '/api/watchlist/' + sale, undefined, bk)).s === 401, 'brief key cannot DELETE');
  ok((await req('POST', '/api/watchlist', { kind: 'etb', name: 'x' }, bk)).s === 401, 'brief key cannot POST');
  ok((await req('POST', '/api/snapshot/write?day=2026-12-14', undefined, bk)).s === 401, 'brief key cannot write snapshots');
  r = await req('PATCH', '/api/watchlist/' + card, { last_seen_price: 110.5, last_seen_at: '2026-12-14T22:00:00Z', last_notified_at: '2026-12-14T22:00:00Z', last_notified_price: 110.5 }, bk);
  ok(r.s === 200 && r.j.item.last_seen_price === 110.5 && r.j.item.last_notified_price === 110.5 && r.j.item.last_notified_at === '2026-12-14T22:00:00.000Z', 'brief key PATCH seen/notified');
  ok((await req('PATCH', '/api/watchlist/' + card, { max_price_cad: 1 }, bk)).s === 403, 'brief key PATCH other field -> 403');
  ok((await req('PATCH', '/api/watchlist/' + card, { last_seen_price: 1, active: false }, bk)).s === 403, 'brief key PATCH mixed fields -> 403');
  ok((await req('PATCH', '/api/watchlist/' + card, { max_price_cad: 1 }, { ...bk, cookie: 'theme=dark' })).s === 403, 'brief key with an unrelated Cookie still limited -> 403');
  r = await req('GET', '/api/watchlist/' + card); ok(r.j.item.max_price_cad === 120 && r.j.item.last_seen_price === 110.5, 'refused brief PATCHes changed nothing');
  d = await doc(card); ok(d.target === 120 && d.targetCur === 'CAD' && d.brief.last_seen_price === 110.5, 'the item keeps its target; the brief’s marks sit beside it');

  console.log('-- snapshot');
  ok((await req('GET', '/api/snapshot/latest')).s === 404, 'no snapshot yet -> 404');
  r = await req('POST', '/api/snapshot/write?day=2026-12-14');
  ok(r.s === 200 && r.j.snapshot === 'not_complete' && r.j.left === 2, 'manual write before the day is complete -> not_complete (2 left) ' + JSON.stringify(r.j));
  ok((await req('GET', '/api/snapshot/2026-12-14')).s === 404, 'nothing written for an incomplete day');
  // the day's prices for both priceable targets, as the price job would leave them
  sql("INSERT OR REPLACE INTO prices (k, day, usd, src) VALUES ('c|SSP|238|R', '2026-12-14', 100.0, 'tcgcsv'), ('t|123456', '2026-12-14', 150.0, 'tcgcsv')");
  sql(`INSERT OR REPLACE INTO docs (user, coll, id, data, updated) VALUES ('_shared', 'pxlatest', 'SSP', '${JSON.stringify({ day: '2026-12-14', src: 'tcgcsv', c: { 238: { R: 100, H: 101.5 } } })}', ${Date.now()})`);
  r = await req('POST', '/api/snapshot/write?day=2026-12-14');
  ok(r.s === 200 && r.j.snapshot === 'written' && r.j.day === '2026-12-14', 'manual write when complete -> written ' + JSON.stringify(r.j));
  r = await req('POST', '/api/snapshot/write?day=2026-12-14');
  ok(r.s === 200 && r.j.snapshot === 'exists', 'second write -> exists (idempotent)');
  r = await req('GET', '/api/snapshot/latest');
  const s = r.j || {};
  ok(r.s === 200 && s.v === 1 && s.day === '2026-12-14' && s.currency === 'USD' && s.cards && s.cards.SSP && s.cards.SSP['238'].R === 100, 'latest snapshot: shape, card price');
  ok(s.products && s.products['t|123456'] && s.products['t|123456'].usd === 150 && s.card_set_days && s.card_set_days.SSP === '2026-12-14' && s.targets === 2, 'latest snapshot: product price, set day, targets');
  ok(s.fx && 'usd_cad' in s.fx && 'source' in s.fx, 'latest snapshot: fx block ' + JSON.stringify(s.fx));
  const before = sql("SELECT data FROM docs WHERE user = '_shared' AND coll = 'snapshot' AND id = '2026-12-14'")[0].results[0].data;
  ok((await req('GET', '/api/snapshot')).j.written_at === s.written_at, 'GET /api/snapshot = latest');
  ok((await req('GET', '/api/snapshot/latest', undefined, bk)).s === 200, 'brief key GET latest snapshot');
  ok((await req('GET', '/api/snapshot/2026-12-14', undefined, bk)).s === 200, 'brief key GET dated snapshot');
  ok((await req('GET', '/api/snapshot/2026-12-13')).s === 404, 'missing dated snapshot -> 404');
  ok((await req('GET', '/api/snapshot/write')).s === 404, 'GET snapshot/write -> 404');
  ok((await req('POST', '/api/snapshot/write?day=bad')).j.snapshot === 'bad_day', 'bad day -> bad_day');
  // a later day that is complete becomes latest; an older completed day does not move latest back
  sql("INSERT OR REPLACE INTO prices (k, day, usd, src) VALUES ('c|SSP|238|R', '2026-12-15', 99.0, 'tcgcsv'), ('t|123456', '2026-12-15', 149.0, 'tcgcsv'), ('c|SSP|238|R', '2026-12-13', 101.0, 'tcgcsv'), ('t|123456', '2026-12-13', 151.0, 'tcgcsv')");
  ok((await req('POST', '/api/snapshot/write?day=2026-12-15')).j.snapshot === 'written', 'write later day');
  ok((await req('GET', '/api/snapshot/latest')).j.day === '2026-12-15', 'latest moves to the newer day');
  ok((await req('POST', '/api/snapshot/write?day=2026-12-13')).j.snapshot === 'written', 'write older day');
  ok((await req('GET', '/api/snapshot/latest')).j.day === '2026-12-15', 'latest does not move back to an older day');
  ok(sql("SELECT data FROM docs WHERE user = '_shared' AND coll = 'snapshot' AND id = '2026-12-14'")[0].results[0].data === before, 'existing snapshot left unchanged');

  console.log('-- v34.2: snooze and dismiss');
  r = await req('GET', '/api/watchlist/' + card);
  ok(r.j.item.snoozed_until === null && r.j.item.dismissed === false, 'new entries: snoozed_until null, dismissed false');
  r = await req('PATCH', '/api/watchlist/' + card, { snoozed_until: '2026-12-22T18:00:00Z' });
  ok(r.s === 200 && r.j.item.snoozed_until === '2026-12-22T18:00:00.000Z' && r.j.item.active === true, 'snooze 1 week keeps active');
  ok((await req('PATCH', '/api/watchlist/' + card, { snoozed_until: 'soon' })).s === 400, 'bad snoozed_until -> 400');
  r = await req('PATCH', '/api/watchlist/' + card, { snoozed_until: null }); ok(r.j.item.snoozed_until === null, 'end snooze');
  r = await req('PATCH', '/api/watchlist/' + card, { dismissed: true }); ok(r.j.item.dismissed === true && r.j.item.active === true, 'dismiss keeps active');
  r = await req('PATCH', '/api/watchlist/' + card, { dismissed: false }); ok(r.j.item.dismissed === false, 'undo dismiss');
  r = await req('PATCH', '/api/watchlist/' + card, { snoozed_until: '2026-12-23', dismissed: true }, bk);
  ok(r.s === 200 && r.j.item.dismissed === true && r.j.item.snoozed_until === '2026-12-23T00:00:00.000Z', 'brief key may snooze/dismiss');
  ok((await req('PATCH', '/api/watchlist/' + card, { dismissed: false, active: false }, bk)).s === 403, 'brief key still cannot change active');
  await req('PATCH', '/api/watchlist/' + card, { snoozed_until: null, dismissed: false });

  console.log('-- v34.2: snapshot retention (365 days)');
  const row = (id, coll = 'snapshot', user = '_shared') => `('${user}', '${coll}', '${id}', '{}', 1)`;
  sql('INSERT OR REPLACE INTO docs (user, coll, id, data, updated) VALUES ' + [row('2025-12-14'), row('2025-12-15'), row('2025-12-16'), row('2024-01-01'), row('2025-12-14', 'watchlist', 'owner'), row('2025-12-14', 'pxlog')].join(', '));
  r = await req('POST', '/api/snapshot/write?day=2026-12-15');
  ok(r.j.snapshot === 'exists', 'write existing day -> exists (prune still runs)');
  const left = new Set(sql('SELECT user, coll, id FROM docs')[0].results.map(x => [x.user, x.coll, x.id].join())), has = (id, coll = 'snapshot', user = '_shared') => left.has([user, coll, id].join());
  ok(!has('2025-12-14') && !has('2024-01-01'), 'snapshots older than 365 days before the day are pruned');
  ok(has('2025-12-15') && has('2025-12-16'), 'a snapshot exactly 365 days old, and newer ones, are kept');
  ok(has('latest'), 'snapshot/latest is kept');
  ok(has('2025-12-14', 'watchlist', 'owner') && has('2025-12-14', 'pxlog'), 'other collections with date-like ids are untouched');

} catch (e) { fail++; console.log('FAIL', e && e.stack || e); }
stop();
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
