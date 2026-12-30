// Private binder site: everything sits behind a passphrase, nothing is indexed,
// card art is fetched server-side and cached so the page only talks to its own origin.
import { cupApi } from './cup.js';
import { helpApi, helpAdmin } from './help.js';
import { duelApi } from './duel.js';   // v35 Play each other: online Battle matches between two accounts
import { stRun, stApi, wlStoreBest, STORE_CRON } from './stores.js';   // v46 real-store prices from 9 Shopify stores
import { vtSwap } from './vtswap.js';
import { vgSave } from './vgsave.js';
import { importSave } from './import.js';   // v181 bring in a backup or another app's list
import { exportData, wipe } from './mydata.js';   // download or delete your own data
import { NAME_OK, cleanName } from './names.js';   // v54 display names never carry markup

const COLLS = new Set(['owned', 'buylist', 'vbinder', 'vgame', 'photos', 'xsets', 'sealed', 'pxlatest', 'pxlog']);
// v31.2: pxlatest (one doc per set: the newest TCGplayer market price of every card) is written only by the price job (pxRun)
// v31.7: pxlog (one doc per day the price job worked, plus 'last') is written only by the price job too
const READ_ONLY = new Set(['pxlatest', 'pxlog']);
/* v33 accounts. Every docs row and photo belongs to one user (column user). The price job's own docs belong to
   '_shared'. The user always comes from the signed cookie, never from the URL or the body, so a page can only reach its own rows. everyone else is 'member' (or 'off': can't sign in, data kept). */
const SHARED = new Set(['pxlatest', 'pxlog']);
const ADMIN_ID = 'owner';
const UID = /^[a-z][a-z0-9_]{1,23}$/;
const ownerOf = (me, coll) => SHARED.has(coll) ? '_shared' : me.id;
/* v33.1 (price audit items 6 and 7, 12 Dec audit; done 15 Dec 2026):
   6. A sign-in lasts SESSION_DAYS since the last page opened, not since signing in: a page load more than a day after the cookie was
      made gets a fresh one. So a phone in daily use stays signed in, and a lost or forgotten device drops out after two idle weeks.
      (Before: 30 days from signing in, then out, however much it was used.)
   7. Wrong passphrases are counted three ways in the logins table: per IP (5 in 15 minutes, as before), per name ('u:<id>',
      10 in an hour, so many addresses can't take turns guessing one person's passphrase) and, until v54, for the whole site ('*', 60 in 15
      minutes). Any of the three refuses further tries until its window ends; a right passphrase clears that IP and that name. */
const SESSION_DAYS = 14;
const MAX_FAILS = 5, FAIL_WINDOW = 15 * 60 * 1000;
const LIMITS = [
  { key: ip => ip, max: MAX_FAILS, win: FAIL_WINDOW, msg: 'Too many tries. Wait 15 minutes and try again.' },
  { key: (ip, id) => 'u:' + id, max: 10, win: 60 * 60 * 1000, msg: 'Too many tries for that name. Use a phone or computer you have signed in on before, or wait an hour and try again.' },
];
// v54 (engineering audit, 18 Dec 2026): the site-wide bucket ('*', 60 wrong tries in 15 minutes) is gone. Per address and per name still hold; a passphrase can't be
// guessed through either. (Old '*' rows in the logins table are simply never read again and age out.)
/* Known devices: anyone who knew a name could lock its owner out with ten wrong tries. A device that has signed in
   as someone keeps a signed cookie for that name (dev.<id>, separate from the session, kept through signing out). Its tries are counted on
   its own (10 an hour, DEV_LIMIT) instead of on the name, so a locked name still opens for its owner and stays shut for everyone else.
   The limit per address holds for known devices too, the passphrase is always needed, and a new passphrase or turned-off access
   (`since`) makes every earlier device unknown again. */
const DEV_DAYS = 180, DEV_LIMIT = { max: 10, win: 60 * 60 * 1000, msg: 'Too many tries on this device. Wait an hour and try again.' };
const BASE_HEADERS = {
  'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet, noimageindex',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=(self)',
  'Strict-Transport-Security': 'max-age=31536000',
};
// v33.1 (audit item 8): fonts come from /fonts/ on this site, so the policy no longer allows Google Fonts
// v63 (audit 10): no 'unsafe-inline' for scripts. Each HTML response gets a fresh random nonce, put on every <script> of that page
// as it is sent (withHeaders). Markup that slips into a page later (say, through a card or person's name, like <img onerror=...>)
// can't run script: only our own nonce-carrying <script> tags run. So the pages' own onerror=... are gone too: pictures use data-err (public/see.js).
const CSP = nonce => `default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'self' 'nonce-${nonce}'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'`;

export default {
  async fetch(req, env, ctx) {
    try {
      // v63: a page carries a fresh script nonce each time, so it must never come back as "304, use your copy" (that copy holds
      // an older nonce, and its scripts would be refused). Pages drop their ETag below; a conditional page request is made plain here.
      if (req.method === 'GET' && (req.headers.has('If-None-Match') || req.headers.has('If-Modified-Since')) && /text\/html/.test(req.headers.get('Accept') || '')) {
        const h = new Headers(req.headers); h.delete('If-None-Match'); h.delete('If-Modified-Since'); req = new Request(req, { headers: h });
      }
      const res = await route(req, env, ctx);
      return withHeaders(res);
    } catch (e) {
      console.error(e && e.stack || e);
      return withHeaders(new Response('Something went wrong.', { status: 500 }));
    }
  },
  // v29.5/29.6: every 15 minutes, record the day's price for the next batch of owned cards (TCGCSV, a set at a time) and sealed products (see pxRun)
  // v30.4: only 20:00-23:45 UTC,
  // after TCGCSV's daily update; one run can read about 12 sets (Worker request limit), so the day's prices take several runs
  async scheduled(event, env, ctx) {
    // v46: the store read has its own cron (every 2 minutes 17:00-19:58 UTC), so it never shares a run's limits with the card prices
    if (event.cron === STORE_CRON) { ctx.waitUntil(stRun(env).catch(e => console.error('stRun', e && e.stack || e))); return; }
    ctx.waitUntil(pxRun(env).catch(async e => { console.error('pxRun', e && e.stack || e); try { await pxLog(env, { day: pxDay(), wrote: 0, fails: 1, left: null }, [String(e && e.message || e).slice(0, 200)]); } catch {} }));
  },
};

function withHeaders(res) {
  const r = new Response(res.body, res);
  for (const [k, v] of Object.entries(BASE_HEADERS)) r.headers.set(k, v);
  const ct = r.headers.get('Content-Type') || '';
  if (ct.includes('text/html')) {
    const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
    r.headers.set('Content-Security-Policy', CSP(nonce)); r.headers.set('Cache-Control', 'private, no-cache');
    r.headers.delete('Content-Length');   // the rewriter below changes the length
    r.headers.delete('ETag'); r.headers.delete('Last-Modified');   // so the browser never asks "has it changed?" and reuses an old nonce
    return new HTMLRewriter().on('script', { element(el) { el.setAttribute('nonce', nonce); } }).transform(r);
  }   // v63 (audit 5): no-cache, not no-store, so Back can use the browser's back-forward cache (page and scroll kept as they were)
  return r;
}

// v166: tools/pack.mjs puts a ready-made Brotli copy of each script, style sheet and data file at /br/<path>.br when the site is
// deployed. A browser that reads Brotli gets that copy as it is (encodeBody 'manual': don't compress it again); anything else, and a
// local server without packed files, gets the plain file (null here). Cloudflare rewrites Accept-Encoding, so only cf has what the browser itself asked for.
const PACKED = /^\/(?!br\/|bd\/|dex\/)[\w./-]+\.(js|css|json|txt)$/;
const PACKED_TYPE = { js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', txt: 'text/plain; charset=utf-8' };
async function packed(req, env, url) {
  const m = PACKED.exec(url.pathname); if (!m || (req.method !== 'GET' && req.method !== 'HEAD')) return null;
  if (!/\bbr\b/.test((req.cf ? req.cf.clientAcceptEncoding : req.headers.get('Accept-Encoding')) || '')) return null;
  const r = await env.ASSETS.fetch(new Request(new URL('/br' + url.pathname + '.br', url), req));
  if (r.status !== 200 && r.status !== 304) return null;
  const h = new Headers(r.headers); h.set('Content-Type', PACKED_TYPE[m[1]]); h.set('Vary', 'Accept-Encoding');
  if (r.status === 200) h.set('Content-Encoding', 'br');
  return new Response(r.body, { status: r.status, headers: h, encodeBody: 'manual' });
}

async function route(req, env, ctx) {
  const url = new URL(req.url);
  const p = url.pathname;

  if (p === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n', { headers: { 'Content-Type': 'text/plain' } });
  if (p === '/packed.txt') return await packed(req, env, url) || env.ASSETS.fetch(req);   // v166: tools/deploy.mjs reads this from outside
  if (p === '/login' && req.method === 'POST') return login(req, env);

  if (p === '/join') return req.method === 'POST' ? join(req, env) : req.method === 'GET' ? joinPage(url.searchParams.get('code') || '') : new Response('Not found', { status: 404 });
  if (p === '/logout') return new Response(null, { status: 303, headers: { Location: '/', 'Set-Cookie': cookie('', 0) } });

  let me = await signedIn(req, env);

  if (!me && briefAllowed(req, env, p)) me = { id: ADMIN_ID, name: 'Daily brief', role: 'admin', brief: true };
  if (!me) {
    if (p.startsWith('/api/') || p.startsWith('/art/') || p.startsWith('/_blob/') || p.startsWith('/tcg/') || p.startsWith('/timg/') || p.startsWith('/limg/')) return json({ error: 'signed_out' }, 401);
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Not found', { status: 404 });
    return loginPage();
  }

  const renew = me.renew && req.method === 'GET' ? [await sessionCookie(env, me.id)] : null;
  if (renew) { const d = await knownDevice(req, env, me.id, me.since); if (!d || Date.now() - d.at > 30 * 864e5) renew.push(await deviceCookie(env, me.id, Date.now(), d && d.did)); }
  if (p.startsWith('/api/')) return api(req, env, url, me, ctx);
  if (p.startsWith('/art/')) return art(req, env, ctx, url);
  if (p.startsWith('/_blob/')) return blob(env, p.slice(7), me);
  if (p.startsWith('/tcg/')) return tcg(req, ctx, url);
  if (p.startsWith('/timg/')) return timg(ctx, url);
  if (p.startsWith('/limg/')) return limg(ctx, url);

  if (p === '/' || p === '/index.html') return withMe(await env.ASSETS.fetch(new Request(new URL('/app.html', url), req)), me, renew);
  if (p === '/app.html') return Response.redirect(new URL('/', url), 302);
  // v31: the site is three pages (tools/pages/build.mjs): Binder at /, Packs at /packs, Battle at /battle
  // v42: Compare binders moved inside the binder
  if (p === '/compare' || p === '/compare.html') return Response.redirect(new URL('/#compare', url), 302);
  if (p === '/packs' || p === '/battle' || p === '/account' || p === '/compare' || p === '/trade') return withMe(await env.ASSETS.fetch(new Request(new URL(p + '.html', url), req)), me, renew);
  if (p === '/packs.html' || p === '/battle.html' || p === '/account.html' || p === '/compare.html' || p === '/trade.html') return Response.redirect(new URL(p.slice(0, -5) + url.search, url), 302);
  const res = await packed(req, env, url) || await env.ASSETS.fetch(req);
  if ((res.headers.get('Content-Type') || '').includes('text/html')) return withMe(res, me, renew);
  const r = new Response(res.body, res);   // keeps encodeBody
  // v48 (audit, lighter on phones): files asked for with ?v=<hash> (app.css, the page bundles, shop.js, battle.js, see.js, the
  // backgrounds) change name whenever they change, so the browser can keep them for a year instead of asking again every hour
  r.headers.set('Cache-Control', (res.ok || res.status === 304) && url.searchParams.has('v') ? 'private, max-age=31536000, immutable' : 'private, max-age=3600');
  return r;
}

// v33: every page learns who is signed in before its own script runs (window.PPB_ME = {id, name, role}), so per-user browser
// storage keys and the header name need no extra request. HTML is revalidated on every visit (withHeaders: no-cache since v63).
function withMe(res, me, renew) {
  const j = JSON.stringify({ id: me.id, name: me.name, role: me.role }).replace(/</g, '\\u003c');
  const out = new Response(new HTMLRewriter().on('head', { element(el) { el.prepend(`<script>window.PPB_ME=${j};</script>`, { html: true }); } }).transform(res).body, res);
  for (const c of renew || []) out.headers.append('Set-Cookie', c);   // v33.1: the sign-in runs SESSION_DAYS from this page load
  return out;
}

/* ---------------- auth ---------------- */
const enc = new TextEncoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function hmac(key, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64(await crypto.subtle.sign('HMAC', k, enc.encode(msg))).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}
function eq(a, b) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
function cookie(val, maxAge) {
  return `s=${val}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}
/* v33: The cookie is s=<user>.<expiry>.<HMAC of 'v2.<user>.<expiry>'>, so the user can't be changed without the key. Each request
   looks the user up (cached 30 s in the isolate): a user turned off, or a session older than the user's last passphrase change
   ('since'), is signed out. */
const ucache = new Map();
async function sessionCookie(env, id, now = Date.now()) {
  const exp = now + SESSION_DAYS * 864e5;
  return cookie(id + '.' + exp + '.' + await hmac(env.SESSION_KEY, 'v2.' + id + '.' + exp), SESSION_DAYS * 86400);
}
// dev.<id>=<device>.<made>.<HMAC of 'dev.<id>.<device>.<made>'>: proves this browser once signed in as <id>, nothing more
async function deviceCookie(env, id, now = Date.now(), did = null) {
  did = did || [...crypto.getRandomValues(new Uint8Array(8))].map(x => x.toString(16).padStart(2, '0')).join('');
  return `dev.${id}=${did}.${now}.${await hmac(env.SESSION_KEY, `dev.${id}.${did}.${now}`)}; Path=/; Max-Age=${DEV_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
}
async function knownDevice(req, env, id, since) {
  if (!UID.test(id) || !env.SESSION_KEY) return null;
  const m = (req.headers.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)dev\\.${id}=([a-f0-9]{16})\\.([0-9]{1,15})\\.([A-Za-z0-9_-]+)`));
  if (!m) return null; const at = +m[2];
  if (at > Date.now() + 60_000 || Date.now() - at > DEV_DAYS * 864e5 || at < (+since || 0)) return null;
  return eq(m[3], await hmac(env.SESSION_KEY, `dev.${id}.${m[1]}.${at}`)) ? { did: m[1], at } : null;
}
// a sign-in answer: the session first, then this device's cookie
async function signInHeaders(env, id, now, did, head) {
  const h = new Headers(head); h.append('Set-Cookie', await sessionCookie(env, id, now)); h.append('Set-Cookie', await deviceCookie(env, id, now, did)); return h;
}
async function userRow(env, id) {
  const c = ucache.get(id); if (c && Date.now() - c.at < 30_000) return c.row;
  let row = null;
  try { row = await env.DB.prepare('SELECT id, name, pass_hash, role, since FROM users WHERE id = ?').bind(id).first(); }
  catch (e) { if (!/no such table/i.test(String(e && e.message))) throw e; }

  if (!row && id === ADMIN_ID) row = { id: ADMIN_ID, name: 'Owner', pass_hash: '', role: 'admin', since: 0 };
  if (row) row = { ...row, name: cleanName(row.name) };   // v54: never markup in a name
  ucache.set(id, { row, at: Date.now() });
  return row;
}
async function signedIn(req, env) {
  if (!env.SESSION_KEY) return null;
  const ck = req.headers.get('Cookie') || '';
  let id, exp, ok = false;
  const m2 = ck.match(/(?:^|;\s*)s=([a-z][a-z0-9_]{1,23})\.([0-9]+)\.([A-Za-z0-9_-]+)/);
  if (m2) { id = m2[1]; exp = +m2[2]; ok = exp > Date.now() && eq(m2[3], await hmac(env.SESSION_KEY, 'v2.' + id + '.' + exp)); }
  else {
    const m1 = ck.match(/(?:^|;\s*)s=([0-9]+)\.([A-Za-z0-9_-]+)/);
    if (m1) { id = ADMIN_ID; exp = +m1[1]; ok = exp > Date.now() && eq(m1[2], await hmac(env.SESSION_KEY, 'v1.' + exp)); }
  }
  if (!ok) return null;
  const u = await userRow(env, id);
  if (!u || u.role === 'off') return null;
  if ((+u.since || 0) > exp - SESSION_DAYS * 864e5) return null;   // signed in before the passphrase last changed
  // v33.1: renew on the next page load once the cookie is a day old (or still the old kind, or one of the 30-day cookies)
  const renew = !m2 || exp - Date.now() < (SESSION_DAYS - 1) * 864e5 || exp - Date.now() > SESSION_DAYS * 864e5;
  return { id: u.id, name: u.name, role: u.role, since: +u.since || 0, renew };
}
// PASS_HASH format: pbkdf2$<iterations>$<salt b64>$<hash b64>
async function checkPass(pass, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iter = +parts[1], salt = unb64(parts[2]);
  const key = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256);
  return eq(b64(bits), parts[3]);
}
// v33: Sign in with a name and a passphrase.
const toId = n => String(n || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9_]/g, '');
async function login(req, env) {
  const ip = req.headers.get('CF-Connecting-IP') || 'unknown';
  const now = Date.now();
  let pass = '', who = '';
  try { const f = await req.formData(); pass = String(f.get('p') || ''); who = String(f.get('u') || ''); } catch {}
  const id = toId(who) || ADMIN_ID;
  const u = UID.test(id) ? await userRow(env, id) : null, dev = u ? await knownDevice(req, env, id, u.since) : null;
  const lim = [LIMITS[0], dev ? { ...DEV_LIMIT, key: () => 'd:' + id + ':' + dev.did } : LIMITS[1]];   // per address, then per name (or per known device)
  const keys = lim.map(L => L.key(ip, id.slice(0, 24)));
  const { results: rows } = await env.DB.prepare(`SELECT ip, fails, first FROM logins WHERE ip IN (${keys.map(() => '?').join(', ')})`).bind(...keys).all();
  const live = lim.map((L, i) => { const r = rows.find(x => x.ip === keys[i]); return r && now - r.first <= L.win ? r : null; });
  const hit = lim.findIndex((L, i) => live[i] && live[i].fails >= L.max);
  if (hit >= 0) return loginPage(lim[hit].msg, 429);
  await new Promise(r => setTimeout(r, 300));
  const stored = u && u.role !== 'off' ? (u.pass_hash || (u.id === ADMIN_ID ? env.PASS_HASH : '')) : '';
  if (pass && stored && await checkPass(pass, stored)) {
    await env.DB.prepare('DELETE FROM logins WHERE ip IN (?, ?)').bind(keys[0], keys[1]).run();
    return new Response(null, { status: 303, headers: await signInHeaders(env, u.id, now, dev && dev.did, { Location: '/' }) });
  }
  await env.DB.batch(lim.map((L, i) => live[i]
    ? env.DB.prepare('UPDATE logins SET fails = fails + 1 WHERE ip = ?').bind(keys[i])
    : env.DB.prepare('INSERT OR REPLACE INTO logins (ip, fails, first) VALUES (?, 1, ?)').bind(keys[i], now))
    .concat(env.DB.prepare('DELETE FROM logins WHERE first < ?').bind(now - 2 * 36e5)));   // old counts drop away
  return loginPage('That didn’t work. Check the name and the passphrase.', 401);
}
function loginPage(msg = '', status = 200) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Sign in</title>
<style>
:root{color-scheme:light dark;--bg:#f4f5f7;--card:#fff;--ink:#1c2030;--muted:#6a7185;--line:#d9dce4;--accent:#2f6bff}
@media (prefers-color-scheme:dark){:root{--bg:#0b0f19;--card:#151a27;--ink:#e6e9f2;--muted:#8e96ab;--line:#2a3142;--accent:#4ea1ff}html button{color:#0b0f19}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--ink);font:15px system-ui,-apple-system,"Segoe UI",sans-serif;padding:16px}
form{width:min(340px,100%);background:var(--card);border:1px solid var(--line);border-radius:12px;padding:24px;display:flex;flex-direction:column;gap:12px}
h1{font-size:18px;margin:0 0 4px}input{font:inherit;padding:10px 12px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:inherit}
button{font:inherit;font-weight:600;padding:10px;border:0;border-radius:8px;background:var(--accent);color:#fff;cursor:pointer}
p{margin:0;color:var(--muted);font-size:14px}
label{font-size:14px;font-weight:600;margin-bottom:-6px}
.who{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.who span{width:100%;font-size:14px;color:var(--muted)}
.who .pick{background:var(--bg);color:var(--ink);border:1px solid var(--line);font-weight:600;padding:8px 14px}
.who .pick[aria-pressed=true]{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent) inset}
</style></head><body>
<form method="post" action="/login"><h1>Sign in</h1>
<div id="who" class="who" hidden></div>
<label for="u">Name</label>
<input id="u" name="u" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="24">
<label for="p">Passphrase</label>
<input id="p" type="password" name="p" autocomplete="current-password" required>
<button>Continue</button>${msg ? `<p role="alert">${msg}</p>` : ''}
<p><a href="/join" style="color:var(--accent)">Have an invite code? Make your account</a></p></form>
<script>
// v33: names that have signed in on this device show as buttons (kept only in this browser, so the page itself lists nobody)
(() => { let L = []; try { L = JSON.parse(localStorage.getItem('ppb-who') || '[]'); } catch {}
  const u = document.getElementById('u'), p = document.getElementById('p'), w = document.getElementById('who');
  if (Array.isArray(L) && L.length) { w.hidden = false; w.innerHTML = '<span>Who is playing?</span>';
    for (const n of L.slice(0, 8)) { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.className = 'pick';
      b.addEventListener('click', () => { u.value = n; w.querySelectorAll('.pick').forEach(x => x.setAttribute('aria-pressed', String(x === b))); p.focus(); }); w.appendChild(b); }
    u.value = L[0]; w.querySelector('.pick').setAttribute('aria-pressed', 'true'); p.focus(); }
  else u.focus();
})();
</script></body></html>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

/* ---------------- v33.3: The person opens /join, types the code, picks their own name and
   passphrase, and is signed in. Only a SHA-256 of each code is stored, so the codes themselves are shown once, when made.
   Wrong codes are counted in the logins table like wrong passphrases: 10 an hour per address ('j:<ip>'), 60 an hour site-wide ('j*'). */
const INVITE_DAYS = 14;
const CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // no 0/O, 1/I/L
const JOIN_LIMITS = [{ key: ip => 'j:' + ip, max: 10 }, { key: () => 'j*', max: 60 }], JOIN_WIN = 60 * 60 * 1000;
const codeNorm = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
async function codeHash(c) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('invite.' + codeNorm(c))))].map(x => x.toString(16).padStart(2, '0')).join(''); }
function newCode() { const b = crypto.getRandomValues(new Uint8Array(12)); let s = ''; for (const x of b) s += CODE_ABC[x % CODE_ABC.length]; return s.slice(0, 4) + '-' + s.slice(4, 8) + '-' + s.slice(8); }
const escH = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function joinPage(code = '', msg = '', status = 200, name = '') {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Make your account · Pikadex</title>
<style>
:root{color-scheme:light dark;--bg:#f4f5f7;--card:#fff;--ink:#1c2030;--muted:#5d6477;--line:#d9dce4;--accent:#2f6bff}
@media (prefers-color-scheme:dark){:root{--bg:#0b0f19;--card:#151a27;--ink:#e6e9f2;--muted:#a3abbf;--line:#2a3142;--accent:#4ea1ff}html button{color:#0b0f19}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--ink);font:15px system-ui,-apple-system,"Segoe UI",sans-serif;padding:16px}
form{width:min(360px,100%);background:var(--card);border:1px solid var(--line);border-radius:12px;padding:24px;display:flex;flex-direction:column;gap:12px}
h1{font-size:18px;margin:0 0 4px}input{font:inherit;padding:10px 12px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:inherit}
button{font:inherit;font-weight:600;padding:10px;border:0;border-radius:8px;background:var(--accent);color:#fff;cursor:pointer}
p{margin:0;color:var(--muted);font-size:14px}a{color:var(--accent)}
label{font-size:14px;font-weight:600;margin-bottom:-6px}
</style></head><body>
<form method="post" action="/join"><h1>Make your account</h1>
<p>You need an invite code from the owner. You get your own binder, virtual cards and game money. Other members can’t see your real cards unless you share them. The person who runs the site can see them, for example when you ask for help.</p>
<label for="code">Invite code</label>
<input id="code" name="code" required autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="20" value="${escH(code)}">
<label for="u">Your name</label>
<input id="u" name="u" required autocomplete="username" autocapitalize="words" spellcheck="false" maxlength="24" aria-describedby="u-hint" value="${escH(name)}">
<p id="u-hint">You sign in with this name. Letters and numbers, starting with a letter.</p>
<label for="p">Pick a passphrase</label>
<input id="p" type="password" name="p" required minlength="12" autocomplete="new-password" aria-describedby="p-hint">
<p id="p-hint">At least 12 characters. A few words in a row are easy to remember and hard to guess. Only you should know it.</p>
<label for="p2">The passphrase again</label>
<input id="p2" type="password" name="p2" required minlength="12" autocomplete="new-password">
<button>Make my account</button>${msg ? `<p role="alert">${msg}</p>` : ''}
<p><a href="/">I already have an account</a></p></form>
<script>document.getElementById(${JSON.stringify(code ? 'u' : 'code')}).focus();</script></body></html>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
async function join(req, env) {
  const ip = req.headers.get('CF-Connecting-IP') || 'unknown', now = Date.now();
  let f; try { f = await req.formData(); } catch { return joinPage('', 'Something went wrong. Try again.', 400); }
  const code = String(f.get('code') || '').slice(0, 30), name = String(f.get('u') || '').trim().slice(0, 40), p = String(f.get('p') || ''), p2 = String(f.get('p2') || '');
  const keys = JOIN_LIMITS.map(L => L.key(ip));
  const { results: rows } = await env.DB.prepare('SELECT ip, fails, first FROM logins WHERE ip IN (?, ?)').bind(...keys).all();
  const live = JOIN_LIMITS.map((L, i) => { const r = rows.find(x => x.ip === keys[i]); return r && now - r.first <= JOIN_WIN ? r : null; });
  if (JOIN_LIMITS.some((L, i) => live[i] && live[i].fails >= L.max)) return joinPage(code, 'Too many wrong codes. Wait an hour and try again.', 429, name);
  const id = toId(name);
  if (!name || !UID.test(id) || id === '_shared' || !NAME_OK(name)) return joinPage(code, 'Use a name of 2 to 24 letters or numbers that starts with a letter.', 400, name);
  if (!passOk(p)) return joinPage(code, 'Use a passphrase of at least 12 characters.', 400, name);
  if (p !== p2) return joinPage(code, 'The two passphrases are not the same.', 400, name);
  await new Promise(r => setTimeout(r, 300));
  const h = await codeHash(code);
  const inv = codeNorm(code).length === 12 ? await env.DB.prepare('SELECT id FROM invites WHERE hash = ? AND used_by IS NULL AND expires > ?').bind(h, now).first() : null;
  if (!inv) {
    await env.DB.batch(JOIN_LIMITS.map((L, i) => live[i] ? env.DB.prepare('UPDATE logins SET fails = fails + 1 WHERE ip = ?').bind(keys[i])
      : env.DB.prepare('INSERT OR REPLACE INTO logins (ip, fails, first) VALUES (?, 1, ?)').bind(keys[i], now)));
    return joinPage(code, 'That code doesn’t work. It may be mistyped, already used, or more than ' + INVITE_DAYS + ' days old. Ask the owner for a new one.', 403, name);
  }
  if (await env.DB.prepare('SELECT 1 FROM users WHERE id = ?').bind(id).first()) return joinPage(code, 'Someone already has that name. Try another, such as adding a number.', 409, name);
  const claim = await env.DB.prepare('UPDATE invites SET used_by = ?, used_at = ? WHERE id = ? AND used_by IS NULL').bind(id, now, inv.id).run();
  if (!claim.meta || claim.meta.changes !== 1) return joinPage(code, 'That code was just used. Ask the owner for a new one.', 409, name);
  try { await newMember(env, id, name, await hashPass(p), now); }
  catch { await env.DB.prepare('UPDATE invites SET used_by = NULL, used_at = NULL WHERE id = ?').bind(inv.id).run();
    return joinPage(code, 'Someone already has that name. Try another, such as adding a number.', 409, name); }
  ucache.delete(id); await welcomeWallet(env, id);
  return new Response(null, { status: 303, headers: await signInHeaders(env, id, now, null, { Location: '/' }) });
}
async function invitesApi(req, env, parts, me) {
  const m = req.method;
  if (parts.length === 3 && m === 'GET') {
    const { results } = await env.DB.prepare('SELECT id, note, made_by, created, expires, used_by, used_at FROM invites ORDER BY created DESC LIMIT 50').all();
    return json({ invites: results, days: INVITE_DAYS });
  }
  if (parts.length === 3 && m === 'POST') {
    const b = await readBody(req) || {}, note = String(b.note || '').trim().slice(0, 80), code = newCode(), now = Date.now();
    const id = [...crypto.getRandomValues(new Uint8Array(6))].map(x => x.toString(16).padStart(2, '0')).join('');
    await env.DB.prepare('INSERT INTO invites (id, hash, note, made_by, created, expires) VALUES (?, ?, ?, ?, ?, ?)').bind(id, await codeHash(code), note, me.id, now, now + INVITE_DAYS * 864e5).run();
    return json({ ok: true, id, code, note, expires: now + INVITE_DAYS * 864e5, link: '/join?code=' + code });
  }
  if (parts.length === 4 && m === 'DELETE' && /^[0-9a-f]{12}$/.test(parts[3])) {
    const r = await env.DB.prepare('DELETE FROM invites WHERE id = ? AND used_by IS NULL').bind(parts[3]).run();
    return r.meta && r.meta.changes ? json({ ok: true }) : json({ error: 'not_found' }, 404);
  }
  return json({ error: 'not_found' }, 404);
}

/* ---------------- data api ---------------- */
function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
// v32.1 (price audit item 5): the browser error log (D1 docs vgame/errlog). Each tab used to write its own list over the
// stored one, so two tabs or devices lost each other's rows. Now a tab sends only its new rows and they are added on top of
// what is stored, newest first, keeping the last ERRLOG_MAX.
const ERRLOG_MAX = 60;
async function appendLog(req, env, me) {
  const text = await req.text();
  if (text.length > 40_000) return json({ error: 'too_big' }, 413);
  let body; try { body = JSON.parse(text); } catch { return json({ error: 'bad_json' }, 400); }
  const add = (body && Array.isArray(body.rows) ? body.rows : []).filter(r => r && typeof r === 'object' && !Array.isArray(r) && JSON.stringify(r).length <= 2000).slice(0, 20);
  if (!add.length) return json({ error: 'no_rows' }, 400);
  const row = await env.DB.prepare("SELECT data FROM docs WHERE user = ? AND coll = 'vgame' AND id = 'errlog'").bind(me.id).first();
  let old = []; try { old = (row && JSON.parse(row.data).rows) || []; } catch {}
  const rows = add.concat(Array.isArray(old) ? old : []).slice(0, ERRLOG_MAX);
  await env.DB.prepare("INSERT INTO docs (user, coll, id, data, updated) VALUES (?, 'vgame', 'errlog', ?, ?) ON CONFLICT(user, coll, id) DO UPDATE SET data = excluded.data, updated = excluded.updated")
    .bind(me.id, JSON.stringify({ rows }), Date.now()).run();
  return json({ ok: true, n: rows.length });
}


/* ---------------- v33: daily price snapshot, and the wanted items with a target for a daily brief ----------------
   v180: there is one list of wanted items with one target each (docs, coll 'buylist'). /api/watchlist is what an outside daily brief
   reads (docs/watchlist-and-snapshot.md); it now shows the items still to get that have a target, and only the brief's own fields can
   be changed, kept under `brief` in the item. The rows of the old separate list (coll 'watchlist') stay stored but nothing reads them
   except Download my data. Snapshots live in docs, coll 'snapshot', id = price day (YYYY-MM-DD) plus 'latest'; NOT in COLLS, so the
   generic /api/c and /api/d routes can't touch them. */
const docPut = (env, user, coll, id, data) => env.DB.prepare('INSERT INTO docs (user, coll, id, data, updated) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user, coll, id) DO UPDATE SET data = excluded.data, updated = excluded.updated')
  .bind(user, coll, id, JSON.stringify(data), Date.now());
// what a PATCH may set: a price, a time or yes/no; an error string, or null when all are fine
function briefClean(body, b) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'bad_json';
  for (const k in body) { const v = body[k]; if (!BRIEF_PATCH.has(k)) return 'brief_fields_only';
    if (k === 'dismissed') b[k] = !!v; else if (v == null || v === '') b[k] = null;
    else if (k.endsWith('_price')) { const n = +v; if (!Number.isFinite(n) || n < 0) return 'bad_' + k; b[k] = Math.round(n * 100) / 100; }
    else { const t = typeof v === 'number' ? v : Date.parse(String(v)); if (!Number.isFinite(t) || Math.abs(t) > 8.64e15) return 'bad_' + k; b[k] = new Date(t).toISOString(); } }
  return null;
}
const wlKind = n => /\bcase\b/i.test(n) ? 'case' : /elite trainer box/i.test(n) ? 'etb' : /booster box|display/i.test(n) ? 'booster_box' : /\bpack\b/i.test(n) && !/bundle/i.test(n) ? 'pack' : 'other';
function wlItem(id, d, rate) {
  const card = d.kind !== 'sealed', cad = d.targetCur === 'CAD' ? +d.target : rate > 0 ? Math.round(d.target * rate * 100) / 100 : null;
  return { id, kind: card ? 'card' : wlKind(d.name || ''), set: d.set || null, num: card ? +d.num : null, finish: card ? d.finish || 'R' : null, pid: d.pid || null, group: d.group || null,
    name: d.name || '', url: d.url || '', notes: d.notes || '', max_price_cad: cad, active: true, last_seen_price: null, last_seen_at: null, last_notified_at: null, last_notified_price: null,
    snoozed_until: null, dismissed: false, ...d.brief, created: d.added || null, key: pxBuyKey(d) };
}
async function wlApi(req, env, parts, m, me) {
  if (parts.length > 3) return json({ error: 'not_found' }, 404);
  if (m !== 'GET' && !(m === 'PATCH' && parts[2])) return json({ error: 'moved', detail: 'Reload the page: price alerts are now target prices on the Want list.' }, 410);
  const id = parts[2] ? decodeURIComponent(parts[2]) : null, fx = await fxNow(), rate = fx ? fx.rate : null;
  const { results } = await env.DB.prepare("SELECT id, data FROM docs WHERE user = ?1 AND coll = 'buylist' AND (?2 IS NULL OR id = ?2) AND json_extract(data, '$.target') > 0 AND NOT COALESCE(json_extract(data, '$.got'), 0)").bind(me.id, id).all();
  if (!id) { const items = results.map(r => wlItem(r.id, JSON.parse(r.data), rate)).sort((a, b) => String(a.created).localeCompare(String(b.created))); let sb = {};
    // v46: each product also gets the cheapest in-stock offer from the stores (CA$), matched by its name and kind
    try { sb = await wlStoreBest(env, PX_ORIGIN, items, rate); } catch (e) { console.error('wlStoreBest', e && e.message); }
    return json({ items: items.map(e => ({ ...e, store_best: sb[e.id] || null })), kinds: ['card', 'pack', 'booster_box', 'etb', 'case', 'other'] }); }
  if (!results.length) return json({ error: 'not_found' }, 404);
  const d = JSON.parse(results[0].data);
  if (m === 'PATCH') { let body; try { body = await req.json(); } catch { return json({ error: 'bad_json' }, 400); }
    const b = { ...d.brief }, err = briefClean(body, b); if (err) return json({ error: err }, err === 'brief_fields_only' ? 403 : 400);
    d.brief = b; await docPut(env, me.id, 'buylist', id, d).run(); return json({ ok: true, item: wlItem(id, d, rate) }); }
  return json({ item: wlItem(id, d, rate) });
}
async function fxNow() {
  try { const r = await fxRate(); if (r.status !== 200) return null; const j = await r.json(); return { rate: j.rate, date: j.date, source: j.source }; }
  catch { return null; }
}
/* Writes docs snapshot/<day> once, when every target of that price day has a row (the same "done" test pxRun uses).
   Idempotent: if snapshot/<day> exists it does nothing. snapshot/latest holds { day } of the newest snapshot. */
async function pxSnapshot(env, day) {
  if (!/^\d{4}-\d\d-\d\d$/.test(day || '')) return { snapshot: 'bad_day' };
  const have = await env.DB.prepare("SELECT 1 FROM docs WHERE user = '_shared' AND coll = 'snapshot' AND id = ?").bind(day).first();
  if (have) { await snapPrune(env, day); return { snapshot: 'exists', day }; }
  const T = await pxTargets(env);
  const done = new Set((await env.DB.prepare('SELECT k FROM prices WHERE day = ?').bind(day).all()).results.map(r => r.k));
  if (!T.length || !T.every(t => done.has(t.k))) return { snapshot: 'not_complete', day, left: T.filter(t => !done.has(t.k)).length };
  const cards = {}, sets = {};
  for (const r of (await env.DB.prepare("SELECT id, data FROM docs WHERE user = '_shared' AND coll = 'pxlatest'").all()).results) {
    try { const d = JSON.parse(r.data); cards[r.id] = d.c || {}; sets[r.id] = d.day || null; } catch {} }
  const products = {};
  for (const r of (await env.DB.prepare('SELECT k, usd, src FROM prices WHERE day = ? AND usd IS NOT NULL').bind(day).all()).results)
    if (/^[st]\|/.test(r.k)) products[r.k] = { usd: r.usd, src: r.src };
  const fx = await fxNow();
  const snap = { v: 1, day, written_at: new Date().toISOString(), currency: 'USD',
    fx: fx ? { usd_cad: fx.rate, date: fx.date, source: fx.source } : { usd_cad: null, date: null, source: 'Bank of Canada rate unavailable when the snapshot was written' },
    keys: { card: 'cards[SET][NUM][FINISH], FINISH = R | H | RH | 1st', sealed_owned: 'products["s|ID"]', product: 'products["t|PID"] (TCGCSV product id)' },
    cards, card_set_days: sets, products, targets: T.length };
  const latest = await env.DB.prepare("SELECT data FROM docs WHERE user = '_shared' AND coll = 'snapshot' AND id = 'latest'").first();
  let ld = null; try { ld = latest ? JSON.parse(latest.data).day : null; } catch {}
  const w = [docPut(env, '_shared', 'snapshot', day, snap)];
  if (!ld || ld < day) w.push(docPut(env, '_shared', 'snapshot', 'latest', { day, written_at: snap.written_at }));
  await env.DB.batch(w);
  await snapPrune(env, day);
  return { snapshot: 'written', day };
}
// v34.2: Dated snapshots older than SNAP_KEEP_DAYS before `day` are deleted.
// Only user '_shared', coll 'snapshot', and only ids shaped YYYY-MM-DD, so 'latest' and every other collection stay.
const SNAP_KEEP_DAYS = 365;
async function snapPrune(env, day) {
  try {
    const cut = new Date(Date.parse(day + 'T00:00:00Z') - SNAP_KEEP_DAYS * 864e5).toISOString().slice(0, 10);
    await env.DB.prepare("DELETE FROM docs WHERE user = '_shared' AND coll = 'snapshot' AND id GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND id < ?").bind(cut).run();
  } catch (e) { console.error('snapPrune', e && e.message); }
}
async function snapApi(env, parts, url, me) {
  if (parts.length > 3) return json({ error: 'not_found' }, 404);
  let id = parts[2] ? decodeURIComponent(parts[2]) : 'latest';
  if (id === 'latest' || id === '') { const l = await env.DB.prepare("SELECT data FROM docs WHERE user = '_shared' AND coll = 'snapshot' AND id = 'latest'").first();
    if (!l) return json({ error: 'no_snapshot' }, 404); id = JSON.parse(l.data).day; }
  if (!/^\d{4}-\d\d-\d\d$/.test(id)) return json({ error: 'not_found' }, 404);
  const row = await env.DB.prepare("SELECT data FROM docs WHERE user = '_shared' AND coll = 'snapshot' AND id = ?").bind(id).first();
  if (!row) return json({ error: 'no_snapshot', day: id }, 404);
  if (me.role === 'admin') return new Response(row.data, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  // v33.2: a member sees the snapshot as if only their own cards, sealed items, Buy list and watchlist were on the site
  const snap = JSON.parse(row.data), { keys } = await userKeys(env, me.id), cards = {}, sets = {}, products = {};
  for (const set in snap.cards || {}) for (const num in snap.cards[set] || {}) for (const f in snap.cards[set][num] || {})
    if (keys.has(`c|${set}|${num}|${f}`)) { ((cards[set] ||= {})[num] ||= {})[f] = snap.cards[set][num][f]; sets[set] = (snap.card_set_days || {})[set] || null; }
  for (const k in snap.products || {}) if (keys.has(k)) products[k] = snap.products[k];
  return json({ ...snap, cards, card_set_days: sets, products, targets: undefined });
}
// Optional read key for the daily brief: Authorization: Read-only,
// except PATCH of a watchlist entry's seen/notified fields.
const BRIEF_PATCH = new Set(['last_seen_price', 'last_seen_at', 'last_notified_at', 'last_notified_price', 'snoozed_until', 'dismissed']);
function briefAllowed(req, env, p) {
  if (!env.BRIEF_TOKEN) return false;
  const m = (req.headers.get('Authorization') || '').match(/^Bearer\s+(.+)$/); if (!m || !eq(m[1].trim(), String(env.BRIEF_TOKEN))) return false;
  if (req.method === 'GET' && (p === '/api/snapshot' || p.startsWith('/api/snapshot/') || p === '/api/watchlist' || p.startsWith('/api/watchlist/'))) return true;
  return req.method === 'PATCH' && /^\/api\/watchlist\/[^/]+$/.test(p);
}

/* v173: many cards on or off this person's Want list in one save. {add: [{set, num, name, finish, addUsd, market}]} skips cards that are on
   the list already, whatever their id, and answers with the ids it added and their shared `added` time. {del: [ids], added} takes those
   off again, but not one ticked as Got, given a target price since (v180), or removed and added again since (its `added` time differs). */
async function buyBatch(req, env, me) {
  const b = await readBody(req); if (!b) return json({ error: 'bad_json' }, 400);
  const ids = r => json({ ok: true, ids: r.results.map(x => x.id), added: b.added });
  if (Array.isArray(b.del)) return ids(await env.DB.prepare("DELETE FROM docs WHERE user = ? AND coll = 'buylist' AND id IN (SELECT value FROM json_each(?)) AND json_extract(data, '$.added') = ? AND NOT COALESCE(json_extract(data, '$.got'), 0) AND COALESCE(json_extract(data, '$.target'), 0) = 0 RETURNING id")
    .bind(me.id, JSON.stringify(b.del.slice(0, 1000).map(String)), String(b.added || '')).all());
  if (!Array.isArray(b.add) || b.add.length > 1000) return json({ error: 'bad_list' }, 400);
  const { results } = await env.DB.prepare("SELECT data FROM docs WHERE user = ? AND coll = 'buylist'").bind(me.id).all(), on = new Set(), rows = [], now = Date.now(), usd = v => Number.isFinite(v) && v >= 0 ? v : null;
  for (const r of results) { try { const d = JSON.parse(r.data); on.add(d.set + '|' + +d.num); } catch {} }
  b.added = new Date(now).toISOString();
  for (const x of b.add) { const set = String((x && x.set) || ''), num = +(x && x.num), k = set + '|' + num;
    if (!/^[A-Za-z0-9_.\-]{1,24}$/.test(set) || !Number.isInteger(num) || num < 1 || num > 9999) return json({ error: 'bad_card' }, 400);
    if (on.has(k)) continue; on.add(k);
    rows.push({ id: set + '-' + num, data: { set, num, name: String(x.name || '').slice(0, 120), phase: 'Wishlist', market: usd(x.market), shopPrice: null, shop: '', stock: '', rarity: '', got: false,
      finish: /^[A-Za-z0-9]{1,4}$/.test(x.finish || '') ? x.finish : 'R', addUsd: usd(x.addUsd), added: b.added } }); }
  if (!rows.length) return json({ ok: true, ids: [], added: b.added });
  return ids(await env.DB.prepare("INSERT INTO docs (user, coll, id, data, updated) SELECT ?, 'buylist', json_extract(value, '$.id'), json_extract(value, '$.data'), ? FROM json_each(?) WHERE true ON CONFLICT(user, coll, id) DO NOTHING RETURNING id")
    .bind(me.id, now, JSON.stringify(rows)).all());
}
const markOf = (n, max, sum) => n + '-' + max + '-' + sum;
async function api(req, env, url, me, ctx) {
  const parts = url.pathname.split('/').filter(Boolean); // api, c|d|blob, ...
  const m = req.method;
  if (m !== 'GET' && req.headers.get('X-Req') !== '1') return json({ error: 'bad_request' }, 400);

  if (parts[1] === 'c' && parts.length === 3 && m === 'GET') {
    const coll = parts[2]; if (!COLLS.has(coll)) return json({ error: 'not_found' }, 404);
    const { results } = await env.DB.prepare('SELECT id, data, updated FROM docs WHERE user = ? AND coll = ?').bind(ownerOf(me, coll), coll).all();
    const v = results.length ? markOf(results.length, results.reduce((n, r) => Math.max(n, r.updated), 0), results.reduce((n, r) => n + r.updated, 0)) : '0';
    let docs = results.map(r => ({ id: r.id, data: JSON.parse(r.data) }));
    if (coll === 'owned') for (const d of docs) delete d.data.ops;   // v78: only the server needs these
    if (SHARED.has(coll) && me.role !== 'admin') docs = await sharedView(env, me, coll, docs);
    if (coll === 'sealed') await sealedNow(env, docs);
    return json({ docs, v });
  }
  // v78: one mark per list of this person's; a page fetches a list again only when its mark changed (an edit, an addition or a removal)
  if (parts[1] === 'changes' && parts.length === 2 && m === 'GET') {
    const { results } = await env.DB.prepare('SELECT coll, COUNT(*) AS n, MAX(updated) AS m, SUM(updated) AS s FROM docs WHERE user = ? GROUP BY coll').bind(me.id).all(), v = {};
    for (const r of results) if (COLLS.has(r.coll)) v[r.coll] = markOf(r.n, r.m, r.s);
    return json({ v });
  }
  if (parts[1] === 'd' && parts.length === 4) {
    const coll = parts[2], id = decodeURIComponent(parts[3]);
    if (!COLLS.has(coll) || !/^[A-Za-z0-9_\-.~:@+]{1,200}$/.test(id)) return json({ error: 'not_found' }, 404);
    if (m !== 'GET' && READ_ONLY.has(coll)) return json({ error: 'read_only' }, 405);
    const owner = ownerOf(me, coll);
    if (m === 'GET') {
      const row = await env.DB.prepare('SELECT data FROM docs WHERE user = ? AND coll = ? AND id = ?').bind(owner, coll, id).first();
      let docs = row ? [{ id, data: JSON.parse(row.data) }] : [];
      if (SHARED.has(coll) && me.role !== 'admin') docs = await sharedView(env, me, coll, docs);
      return docs.length ? json(docs[0]) : json({ error: 'not_found' }, 404);
    }
    if (m === 'DELETE') { await env.DB.prepare('DELETE FROM docs WHERE user = ? AND coll = ? AND id = ?').bind(owner, coll, id).run(); return json({ ok: true }); }
    if (m === 'PUT' || m === 'PATCH') {
      const text = await req.text();
      if (text.length > 900_000) return json({ error: 'too_big' }, 413);
      let body; try { body = JSON.parse(text); } catch { return json({ error: 'bad_json' }, 400); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'bad_json' }, 400);
      // v32.1: the error log only grows through POST /api/log, so a tab can't write its own older list over the stored one
      if (coll === 'vgame' && id === 'errlog') return json({ error: 'use_api_log' }, 405);
      if (m === 'PATCH') {
        const row = await env.DB.prepare('SELECT data FROM docs WHERE user = ? AND coll = ? AND id = ?').bind(owner, coll, id).first();
        // v180: a target is an amount and its currency. A page from before that sends US$ alone; it must not land beside an older CA$ mark
        if (coll === 'buylist' && 'target' in body && !('targetCur' in body)) body.targetCur = null;
        body = Object.assign(row ? JSON.parse(row.data) : {}, body);
      }
      // v24 fresh start (10 Dec 2026): game records from before the reset carry no era. A tab still running the old page
      // would write its old wallet and binder back, so a game record must say era 2 or later (the logs are exempt).
      if ((coll === 'vbinder' || (coll === 'vgame' && id === 'state')) && !((+body.era || 0) >= 2)) return json({ error: 'old_game' }, 409);
      // v99: cards and money are saved together, through POST /api/vgame/save. A tab still on the old code gets the same 409 it already
      // knows ("your game changed", load the newest copy), so it can't save one half without the other.
      if (coll === 'vbinder' || (coll === 'vgame' && id === 'state')) return json({ error: 'reload', detail: 'Reload the page to get the new version of the game.' }, 409);
      await env.DB.prepare('INSERT INTO docs (user, coll, id, data, updated) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user, coll, id) DO UPDATE SET data = excluded.data, updated = excluded.updated')
        .bind(owner, coll, id, JSON.stringify(body), Date.now()).run();
      return json({ ok: true });
    }
  }
  if (parts[1] === 'vgame' && parts[2] === 'save' && parts.length === 3 && m === 'POST') {   // v99
    const text = await req.text(); if (text.length > 900_000) return json({ error: 'too_big' }, 413);
    let b; try { b = JSON.parse(text); } catch { return json({ error: 'bad_json' }, 400); }
    const r = await vgSave(env.DB, me.id, b); return json(r.body, r.s);
  }
  if (parts[1] === 'buylist' && parts[2] === 'batch' && parts.length === 3 && m === 'POST') return buyBatch(req, env, me);   // v173
  if (parts[1] === 'owned' && parts.length === 3 && m === 'POST') return ownedAdd(req, env, me, decodeURIComponent(parts[2]));   // v78
  if (parts[1] === 'blob' && parts.length === 2 && m === 'POST') {
    const capped = await capTake(env, me, 'blob'); if (capped) return capped;   // v63: daily cap on photo uploads
    const type = (req.headers.get('Content-Type') || '').split(';')[0];
    if (!/^image\/(jpeg|png|webp)$/.test(type)) return json({ error: 'bad_type' }, 415);
    const buf = await req.arrayBuffer();
    if (buf.byteLength > 1_800_000) return json({ error: 'too_big' }, 413);
    const id = crypto.randomUUID().replace(/-/g, '');
    await env.DB.prepare('INSERT INTO blobs (id, type, data, created, user) VALUES (?, ?, ?, ?, ?)').bind(id, type, buf, Date.now(), me.id).run();
    return json({ id });
  }
  if (parts[1] === 'log' && parts.length === 2 && m === 'POST') return appendLog(req, env, me);
  if (parts[1] === 'me' && parts.length === 2 && m === 'GET') return json({ id: me.id, name: me.name, role: me.role });
  if (parts[1] === 'share' && parts.length === 2) return m === 'GET' ? shareRead(env, me) : m === 'POST' ? shareSet(req, env, me) : json({ error: 'method_not_allowed' }, 405);
  if (parts[1] === 'compare' && parts.length === 3 && m === 'GET') return compare(env, me, parts[2]);
  if (parts[1] === 'trade' && !me.brief) {   // v36 trade corner
    if (parts.length === 2 && m === 'GET') return tradeBrowse(env, me);
    if (parts.length === 3 && parts[2] === 'mine') return m === 'GET' ? tradeMine(env, me) : m === 'POST' ? tradeSave(req, env, me) : json({ error: 'method_not_allowed' }, 405);
    return json({ error: 'not_found' }, 404);
  }
  if (parts[1] === 'vtrade' && !me.brief) return vtApi(req, env, me, parts);   // v37 virtual trades
  if (parts[1] === 'duels' && !me.brief) return duelApi(req, env, url, me, parts);
  if (parts[1] === 'cups' && !me.brief) return cupApi(req, env, url, me, parts);
  if (parts[1] === 'me' && parts[2] === 'pass' && parts.length === 3 && m === 'POST') return changeOwnPass(req, env, me);
  if (parts[1] === 'me' && parts[2] === 'export' && parts.length === 3 && m === 'GET' && !me.brief) return json(await exportData(env, me));
  if (parts[1] === 'me' && parts[2] === 'import' && parts.length === 3 && m === 'POST' && !me.brief) { const r = await importSave(env.DB, me.id, await req.text()); return json(r.body, r.s); }   // v181
  if (parts[1] === 'me' && parts[2] === 'delete' && parts.length === 3 && m === 'POST' && !me.brief) return deleteMe(req, env, me);
  if (parts[1] === 'help' && parts.length === 2 && !me.brief) return helpApi(req, env, me, () => capTake(env, me, 'help'), p => ctx.waitUntil(p));
  if (parts[1] === 'admin' && parts[2] === 'help' && parts.length === 3 && me.role === 'admin' && !me.brief) return helpAdmin(req, env, url);
  if (parts[1] === 'admin') return me.role === 'admin' ? adminApi(req, env, parts, me) : json({ error: 'forbidden' }, 403);
  if (parts[1] === 'read' && parts.length === 2 && m === 'POST') return (await capTake(env, me, 'read')) || readCards(req, env);   // v63: daily cap first
  if (parts[1] === 'fx' && parts.length === 2 && m === 'GET') return fxRate();
  if (parts[1] === 'pc' && parts.length === 2 && m === 'GET') return pcPrice(url);
  if (parts[1] === 'pcsearch' && parts.length === 2 && m === 'GET') return pcSearch(url);   // v45
  if (parts[1] === 'pcimg' && parts.length === 2 && m === 'GET') return pcImg(url);
  if (parts[1] === 'tcgimg' && parts.length === 2 && m === 'GET') return tcgImg(url);   // v100
  if (parts[1] === 'setinfo' && parts.length === 2 && m === 'GET') return setDetails(env, url);
  if (parts[1] === 'battle' && parts.length === 2 && m === 'GET') return battleStats(env, url);
  if (parts[1] === 'prices' && parts.length === 2 && m === 'GET') return pxRead(env, url, me);
  if (parts[1] === 'prices' && parts[2] === 'card' && parts.length === 5 && m === 'GET') return pxCard(env, me, decodeURIComponent(parts[3]), parts[4]);   // v83
  if (parts[1] === 'prices' && parts[2] === 'watch' && parts.length === 3 && m === 'GET') return pxWatchRead(env, me);
  if (parts[1] === 'px' && parts[2] === 'groups' && parts.length === 3 && m === 'GET') return pxGroups();
  if (parts[1] === 'px' && parts[2] === 'sealed' && parts.length === 3 && m === 'GET') return pxSealed(url);
  // v33: only the admin starts a price run by hand (each run costs D1 reads); members get the automatic evening runs
  if (parts[1] === 'prices' && parts[2] === 'run' && parts.length === 3 && m === 'POST') return me.role === 'admin' ? json(await pxRun(env, 8)) : json({ error: 'forbidden' }, 403);
  // v33 watchlist, v33.2: each person has their own; snapshots are the admin's, and the brief key may only read, or PATCH the seen/notified fields
  if (parts[1] === 'watchlist') {
    if (me.brief && m !== 'GET' && m !== 'PATCH') return json({ error: 'forbidden' }, 403);
    return wlApi(req, env, parts, m, me); }
  // v46 real-store prices: GET /api/stores (which stores, when read), POST /api/stores/match {items:[{id,name,type}]}; admin: POST /api/stores/run
  if (parts[1] === 'stores' && !me.brief) {
    if (parts[2] === 'run' && parts.length === 3 && m === 'POST') return me.role === 'admin' ? json(await stRun(env)) : json({ error: 'forbidden' }, 403);
    const fx = await fxNow(), r = await stApi(req, env, url, parts, fx ? fx.rate : null);
    return json(r, r.status || 200); }
  if (parts[1] === 'snapshot') {
    if (parts[2] === 'write' && parts.length === 3 && m === 'POST') { if (me.role !== 'admin' || me.brief) return json({ error: 'forbidden' }, 403); const d = url.searchParams.get('day') || pxDay(); return json(await pxSnapshot(env, d)); }
    if (m === 'GET') return snapApi(env, parts, url, me);
  }
  return json({ error: 'not_found' }, 404);
}

/* ---------------- v18: game data for the Battle page ----------------
   GET /api/battle?code=SVI&nums=1,2,3 gives each card's HP, type, stage, attacks, weakness, resistance and retreat cost,
   trimmed from TCGdex's English card data. At most 30 cards a call, so one call stays under the Worker's subrequest limit.
   Japanese sets return nothing (their text is in Japanese), and the page leaves those cards out of the decks. */
function trimBattle(c) {
  const ty = a => (a || []).map(x => ({ type: x.type, value: String(x.value || '') }));
  return {
    cat: c.category || '', name: c.name || '', hp: +c.hp || 0, types: c.types || [], stage: c.stage || '', from: (c.evolveFrom || '').replace(/-(EX|GX)$/, ' $1'), suffix: c.suffix || '',
    trainer: c.trainerType || (c.category === 'Trainer' ? 'Item' : ''), energy: c.energyType || '', text: String(c.effect || '').slice(0, 600), // v96: Grand Tree's words are 499 characters

    attacks: (c.attacks || []).slice(0, 4).map(a => ({ name: a.name || '', cost: a.cost || [], damage: a.damage ?? '', effect: String(a.effect || '').slice(0, 400) })),
    abilities: (c.abilities || []).slice(0, 2).map(a => ({ name: a.name || '', effect: String(a.effect || '').slice(0, 400) })),
    weak: ty(c.weaknesses), resist: ty(c.resistances), retreat: +c.retreat || 0,
  };
}
// v104: the details kept with the site (public/bd/CODE.json, tools/build-battle.mjs). A set that has a file is answered from it alone:
// what the file leaves out has another name on TCGdex, so asking there would bring back a different card.
async function battleFile(env, code, origin) {
  const k = 'bd:' + code;
  if (!memo.has(k)) memo.set(k, env.ASSETS.fetch(new Request(origin + '/bd/' + code + '.json')).then(r => r.ok ? r.json() : null).catch(() => { memo.delete(k); return null; }));
  return memo.get(k);
}
async function battleStats(env, url) {
  const code = url.searchParams.get('code') || '';
  if (!/^[A-Za-z0-9.]{1,16}$/.test(code)) return json({ error: 'bad_code' }, 400);
  const nums = [...new Set((url.searchParams.get('nums') || '').split(',').map(n => parseInt(n, 10)).filter(n => n > 0 && n < 2000))].slice(0, 30);
  const own = await battleFile(env, code, url.origin);
  if (own && own.cards) return json({ code, lang: 'en', cards: Object.fromEntries(nums.filter(n => own.cards[n]).map(n => [n, own.cards[n]])) });
  const info = await setInfo(env, code, url.origin).catch(() => null);
  if (!info) return json({ error: 'no_set' }, 404);
  const cards = {}, late = [];
  if (info.lang === 'en') {
    await Promise.all(nums.map(async n => {
      const img = info.cards[n]; if (!img) return;
      const lid = img.split('/').pop();
      try { cards[n] = trimBattle(await getJSON(`https://api.tcgdex.net/v2/en/cards/${encodeURIComponent(info.id + '-' + lid)}`, 604800)); } catch (e) { if (!/^fetch 404 /.test(e && e.message)) late.push(n); }
    }));
  }
  return json({ code, lang: info.lang, cards, late });
}

/* ---------------- reading cards from a photo (Cloudflare Workers AI; the photo stays inside Cloudflare) ---------------- */
// v65: Mistral Small 3.1 replaced Llama 4 Scout. Tested 22 Dec 2026 on 6 made-up binder pages: both read all 54 names, but Mistral
// took ~14 s a page every time while Scout took 20-75 s and twice answered with no cards; both cost ~120 neurons a page.
// Scout stays as the fallback when Mistral fails. Bigger free models were tried: Qwen 3.8 27B took 90 s or timed out,
// Gemma 4 spent its whole answer thinking. DeepSeek V4.1 and Inkling 2 need a paid plan.
const READ_MODEL = '@cf/mistralai/mistral-small-3.1-24b-instruct', READ_FALLBACK = '@cf/meta/llama-4-scout-17b-16e-instruct';
const READ_PROMPT = `You are identifying Pokemon trading cards in a photo (one card, or a binder page of up to 9).
Cards may be upright, rotated sideways, or upside down — read them in any orientation.
For EACH card you can see, left to right then top to bottom, return:
- name: the official English Pokemon TCG card name (e.g. "Galarian Slowpoke", "Garganacl ex"). If a card is printed in Japanese or another language, translate the name to its English Pokemon TCG name while still reading its exact collector number.
- number: the exact collector number printed near the bottom corner, including any letter prefix (e.g. "095/196", "SV098/SV122", "TG03/TG30", "GG30/GG70", "SWSH224", "R/RGB"), or "" if unreadable. It is the small number in the card's bottom corner, never the HP, attack damage or Pokedex number. If it is blurry, behind glare or too small to read, give "" rather than a guess
- setName: your best guess of the English set name or set code ("" if unsure)
- finish: choose using these visual cues, or "unknown" if glare/sleeves/lighting make it hard to tell (do NOT guess):
  * "regular": flat matte artwork box AND flat matte text box/body (no metallic or rainbow sheen)
  * "holo": shiny/reflective foil inside the artwork box (with a matte text box), OR full-card textured/etched foil (ex, V, Full Art, IR, SIR, Gold)
  * "reverse": flat matte artwork box, with shiny/reflective foil or pattern across the text box and card body around the art
  * "pokeball": reverse holo with a visible Poke Ball emblem pattern in the text box
  * "masterball": reverse holo with a visible Master Ball ("M") emblem pattern in the text box
  * "unknown": sleeve glare, flash, or lighting hides whether foil is present
- finishSure: true only if you can clearly see the foil/matte surface without glare, otherwise false
- box: [x, y, w, h] the card's position as fractions 0-1 of the image width/height
- sure: true only if you clearly read both the card name and collector number, otherwise false
Reply with only JSON, no other text: {"cards":[...]}`;
function b64Bytes(buf) {
  const u = new Uint8Array(buf); let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}
function firstJson(text) {
  if (text && typeof text === 'object') return text;
  const t = String(text || '').replace(/```(?:json)?/g, '');
  const i = t.indexOf('{'), j = t.lastIndexOf('}');
  if (i < 0 || j <= i) return null;
  try { return JSON.parse(t.slice(i, j + 1)); } catch { return null; }
}
/* v63 (audit 2): per-person daily caps on the calls that cost money or space: Snap's card reading (Workers AI, /api/read) and photo
   uploads (/api/blob, kept in D1). One row per person and kind in the `usage` table (made on first use), counted per UTC day.
   A capped call gets 429 'daily_cap' and nothing is read or stored. */
// one Snap photo can take several readings (turned 90/180/270 degrees, weak cards read again), so the reading cap is set high
const CAPS = { read: { member: 150, admin: 600 }, blob: { member: 100, admin: 400 }, help: { member: 10, admin: 50 } };   // v177: help = messages from the Help page
let usageMade = false;
async function capTake(env, me, kind) {
  if (!usageMade) { await env.DB.prepare('CREATE TABLE IF NOT EXISTS usage (k TEXT PRIMARY KEY, n INTEGER NOT NULL, day TEXT NOT NULL)').run(); usageMade = true; }
  // CAP_READ / CAP_BLOB (local test runs only, e.g. tools/test/gate.mjs) set one limit for everyone
  const day = new Date().toISOString().slice(0, 10), lim = +env['CAP_' + kind.toUpperCase()] || CAPS[kind][me.role === 'admin' ? 'admin' : 'member'];
  const row = await env.DB.prepare('INSERT INTO usage (k, n, day) VALUES (?, 1, ?) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN usage.day = excluded.day THEN usage.n + 1 ELSE 1 END, day = excluded.day RETURNING n')
    .bind(kind + ':' + me.id, day).first();
  if (row && row.n <= lim) return null;
  return json({ error: 'daily_cap', limit: lim, detail: kind === 'help' ? 'That’s enough messages for one day. Try again tomorrow.' : kind === 'read' ? `That's today's ${lim} card readings. More tomorrow.` : `That's today's ${lim} photo saves. More tomorrow.` }, 429);
}
async function readCards(req, env) {
  if (!env.AI) return json({ error: 'ai_not_bound' }, 503);
  const type = (req.headers.get('Content-Type') || '').split(';')[0];
  if (!/^image\/(jpeg|png|webp)$/.test(type)) return json({ error: 'bad_type' }, 415);
  const buf = await req.arrayBuffer();
  if (buf.byteLength > 1_800_000) return json({ error: 'too_big' }, 413);
  let out;
  const ask = model => env.AI.run(model, {
    messages: [{ role: 'user', content: [
      { type: 'text', text: READ_PROMPT },
      { type: 'image_url', image_url: { url: `data:${type};base64,${b64Bytes(buf)}` } },
    ] }],
    max_tokens: 1800, temperature: 0.1,
  });
  const text = o => o && (o.response ?? (o.choices && o.choices[0] && o.choices[0].message && o.choices[0].message.content) ?? o.result ?? o);
  try {
    try { out = await ask(READ_MODEL); if (!firstJson(text(out))) throw new Error('no json'); }
    catch (e) { if (/limit|quota|neuron|429/i.test(String(e && e.message || e))) throw e; out = await ask(READ_FALLBACK); }
  } catch (e) {
    const msg = String(e && e.message || e);
    // v66: Cloudflare's free allowance (10,000 neurons a day for the whole site) is used up: say so, not "too many at once"
    // (22 Dec 2026: a day of testing used it up, and Snap said to wait a minute). Cloudflare's pages say it starts again at 00:00 UTC, but at 05:20 UTC on 23 Dec 2026 it was still refused, so no hour is promised.
    if (/4006|daily free allocation/i.test(msg)) return json({ error: 'daily_cap', detail: 'Card reading is used up for now. The free readings come back once a day.' }, 429);
    return json({ error: /limit|quota|neuron|429/i.test(msg) ? 'rate_limited' : 'ai_failed', detail: msg.slice(0, 300) }, /limit|quota|neuron|429/i.test(msg) ? 429 : 502);
  }
  const parsed = firstJson(text(out));
  if (!parsed || !Array.isArray(parsed.cards)) return json({ error: 'unreadable', detail: String(text(out) || '').slice(0, 300) }, 502);
  const cards = parsed.cards.slice(0, 12).map(c => ({
    name: String(c.name || '').slice(0, 80), number: String(c.number || '').slice(0, 20), setName: String(c.setName || '').slice(0, 80),
    finish: String(c.finish || 'unknown').slice(0, 20), finishSure: c.finishSure === true, box: Array.isArray(c.box) ? c.box.slice(0, 4).map(Number) : [0, 0, 1, 1], sure: !!c.sure,
  }));
  return json({ cards });
}

async function blob(env, id, me) {
  if (!/^[a-f0-9]{32}$/.test(id)) return new Response('Not found', { status: 404 });
  // v33: a photo is shown only to the person who took it (and the admin); anyone else gets the same answer as a missing photo
  const row = await env.DB.prepare('SELECT type, data, user FROM blobs WHERE id = ?').bind(id).first();
  if (!row || (row.user !== me.id && me.role !== 'admin')) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(row.data), { headers: { 'Content-Type': row.type, 'Cache-Control': 'private, max-age=31536000, immutable' } });
}

/* ---------------- card art ---------------- */
// Our set code -> TCGdex set id (checked first). Anything not listed is matched by name.
const TCGDEX_EN = {
  SVI: 'sv01', PAL: 'sv02', OBF: 'sv03', MEW: 'sv03.5', PAR: 'sv04', PAF: 'sv04.5', TEF: 'sv05', TWM: 'sv06', SCR: 'sv07',
  SSP: 'sv08', PRE: 'sv08.5', JTG: 'sv09', DRI: 'sv10', WHT: 'sv10.5w', MEG: 'me01', PFL: 'me02',
  SSH: 'swsh1', RCL: 'swsh2', DAA: 'swsh3', VIV: 'swsh4', BST: 'swsh5', CRE: 'swsh6', EVS: 'swsh7', FST: 'swsh8',
  ASR: 'swsh10', PGO: 'swsh10.5', LOR: 'swsh11', SIT: 'swsh12', CEL: 'cel25',
  BUS: 'sm3', SLG: 'sm3.5', CIN: 'sm4', UPR: 'sm5', CES: 'sm7', DRM: 'sm7.5', LOT: 'sm8', TEU: 'sm9', UNB: 'sm10', UNM: 'sm11', HIF: 'sm115',
  XY: 'xy1', FLF: 'xy2', FFI: 'xy3', PHF: 'xy4', PRC: 'xy5', FCO: 'xy10', EVO: 'xy12', LTR: 'bw11', TR: 'base5',
  // v25: sets added for the shop
  AOR: 'xy7', BKT: 'xy8', BKP: 'xy9', ROS: 'xy6', STS: 'xy11', GEN: 'g1', SUM: 'sm1', GRI: 'sm2', FLI: 'sm6', CEC: 'sm12',
  CPA: 'swsh3.5', SHF: 'swsh4.5', BRS: 'swsh9', CRZ: 'swsh12.5', SFA: 'sv06.5', BLK: 'sv10.5b', PLS: 'bw8', PLB: 'bw10', DCR: 'dc1', MEP: 'mep',
};
// v15.1: set ids on images.pokemontcg.io, each checked to answer 200 for card 2 (small and _hires) on 3 Dec 2026
const PTCG_IMG = {
  SVI: 'sv1', PAL: 'sv2', OBF: 'sv3', MEW: 'sv3pt5', PAR: 'sv4', PAF: 'sv4pt5', TEF: 'sv5', TWM: 'sv6', SFA: 'sv6pt5', SCR: 'sv7', SSP: 'sv8', PRE: 'sv8pt5',
  JTG: 'sv9', DRI: 'sv10', WHT: 'rsv10pt5', BLK: 'zsv10pt5', MEG: 'me1', PFL: 'me2',
  SSH: 'swsh1', RCL: 'swsh2', DAA: 'swsh3', VIV: 'swsh4', SHF: 'swsh45', BST: 'swsh5', CRE: 'swsh6', EVS: 'swsh7', CEL: 'cel25', FST: 'swsh8', BRS: 'swsh9',
  ASR: 'swsh10', PGO: 'pgo', LOR: 'swsh11', SIT: 'swsh12', CRZ: 'swsh12pt5',
  SUM: 'sm1', GRI: 'sm2', BUS: 'sm3', SLG: 'sm35', CIN: 'sm4', UPR: 'sm5', FLI: 'sm6', CES: 'sm7', DRM: 'sm75', LOT: 'sm8', TEU: 'sm9', UNB: 'sm10', UNM: 'sm11', HIF: 'sm115', CEC: 'sm12',
  XY: 'xy1', FLF: 'xy2', FFI: 'xy3', PHF: 'xy4', PRC: 'xy5', ROS: 'xy6', AOR: 'xy7', BKT: 'xy8', BKP: 'xy9', GEN: 'g1', FCO: 'xy10', STS: 'xy11', EVO: 'xy12',
  LTR: 'bw11', TR: 'base5', BS: 'base1', JU: 'base2', FO: 'base3',
  CPA: 'swsh35', PLS: 'bw8', PLB: 'bw10', DCR: 'dc1', // v25
};
// v22.4: Japanese sets on Limitless TCG's image server, whose card numbers aren't zero-padded (M2a_81_R_JP_SM.png).
// TCGdex lists these sets with no pictures at all (checked 8 Dec 2026: M2a and M3 answer 0 cards with images), which left them blank.
const LIMITLESS_JP = { m1L: 'M1L', m1S: 'M1S', m2a: 'M2a', m3: 'M3', sv8: 'SV8', m7: 'M7', JNS: 'M4', JAE: 'M5',
  sv1V: 'SV1V', sv2D: 'SV2D', sv4K: 'SV4K', sv4M: 'SV4M', sv5M: 'SV5M', sv7: 'SV7', sv9: 'SV9', s11a: 'S11a', m2: 'M2', m6: 'M6' }; // v145
const JA_IDS = { m1L: ['M1L'], m1S: ['M1S'], m2a: ['M2a', 'M2A'], m3: ['M3'], sv8: ['SV8'], m7: ['M7'],
  sv1V: ['SV1V'], sv2D: ['SV2D'], sv4K: ['SV4K'], sv4M: ['SV4M'], sv5M: ['SV5M'], sv7: ['SV7'], sv9: ['SV9'], s11a: ['S11a'], m2: ['M2'], m6: ['M6'] };
const memo = new Map();
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' ').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();

// v23.6: every upstream call has a time limit. On 9 Dec 2026 picture requests sat 93 s and 162 s waiting on a source
// that answered at once from a home PC, and the 3D viewer showed the sprite placeholder the whole time.
const T_IMG = 6000, T_JSON = 5000, T_INFO = 4000;
async function getJSON(u, ttl = 86400, ms = T_JSON) {
  const r = await fetch(u, { cf: { cacheTtl: ttl, cacheEverything: true }, headers: { 'User-Agent': 'pikadex/1.0' }, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error('fetch ' + r.status + ' ' + u);
  return r.json();
}
async function setsList(lang) {
  const k = 'list:' + lang;
  if (!memo.has(k)) memo.set(k, getJSON(`https://api.tcgdex.net/v2/${lang}/sets`).catch(e => { memo.delete(k); throw e; }));
  return memo.get(k);
}
async function setsJson(env, origin) {
  if (!memo.has('ours')) memo.set('ours', env.ASSETS.fetch(new Request(origin + '/sets.json')).then(r => r.json()).catch(e => { memo.delete('ours'); throw e; }));
  return memo.get('ours');
}
/* v91: the sets the binder's own list (sets.json) leaves out, from public/catalog.json (tools/build-catalog.py). A card added from the
   Search page lives in set 't.<TCGdex id>'. Same card numbers as catDef in pages/find.js: the leading digits, else 1001, 1002, ... */
async function catSet(env, origin, code) {
  if (!/^t\./.test(code)) return null;
  if (!memo.has('cat')) memo.set('cat', env.ASSETS.fetch(new Request(origin + '/catalog.json')).then(r => r.json()).catch(e => { memo.delete('cat'); throw e; }));
  const e = (await memo.get('cat')).sets.find(x => x.id === code.slice(2)); if (!e || !e.c) return null;
  const seen = new Set(); let next = 1000;
  return { group: e.g || null, cards: e.c.map(x => { const [no, name] = x.split('|'); let n = parseInt(no, 10); if (!n || seen.has(n)) n = ++next; seen.add(n); return { num: n, name, no }; }) };
}
function pickByName(name, list) {
  const n = norm(name).replace(/^japanese /, '');
  const toks = n.split(' ');
  const exact = list.find(s => norm(s.name) === n);
  if (exact) return exact.id;
  // all our words appear in theirs (e.g. "McDonald's 2018" -> "McDonald's Collection 2018"); shortest wins
  const sup = list.filter(s => { const t = norm(s.name).split(' '); return toks.every(w => t.includes(w)); })
    .sort((a, b) => a.name.length - b.name.length);
  if (sup.length) return sup[0].id;
  return null;
}
// Returns {lang, cards: {num: imageBase}} or null
async function setInfo(env, code, origin) {
  const k = 'set:' + code;
  if (memo.has(k)) return memo.get(k);
  const p = (async () => {
    const ours = (await setsJson(env, origin)).sets[code];
    if (!ours) return null;
    const tries = [];
    if (JA_IDS[code]) for (const id of JA_IDS[code]) tries.push(['ja', id]);
    if (TCGDEX_EN[code]) tries.push(['en', TCGDEX_EN[code]]);
    try { const id = pickByName(ours.name, await setsList('en')); if (id) tries.push(['en', id]); } catch {}
    let failed = false;
    for (const [lang, id] of tries) {
      try {
        const s = await getJSON(`https://api.tcgdex.net/v2/${lang}/sets/${encodeURIComponent(id)}`);
        const cards = {};
        for (const c of s.cards || []) { const n = parseInt(c.localId, 10); if (c.image && n && !(n in cards)) cards[n] = c.image; }
        if (Object.keys(cards).length) return { lang, id, cards };
      } catch (e) { if (!/^fetch 404 /.test(e && e.message)) failed = true; }
    }
    // v23.6: an empty answer caused by a timeout or an error isn't remembered, so the next request asks TCGdex again
    if (failed) throw new Error('tcgdex set lookup failed for ' + code);
    return { lang: null, id: null, cards: {} };
  })();
  memo.set(k, p);
  p.catch(() => memo.delete(k));
  return p;
}
// v23.6: returns an image URL, null when the Pokémon TCG API cleanly has no such card, and throws on a timeout or error
async function pokemontcgImage(code, num, small) {
  const q = encodeURIComponent(`set.ptcgoCode:${code} number:${num}`);
  const j = await getJSON(`https://api.pokemontcg.io/v2/cards?q=${q}&select=images&pageSize=1`, 604800);
  const im = j.data && j.data[0] && j.data[0].images;
  return im ? (small ? im.small : im.large) : null;
}
// v23.6: fetch one picture source with its own time limit; the body is read inside the limit too.
// Resolves {name, body, type, ms} for a real image; rejects with {name, status, ms, hard} otherwise,
// where hard = a timeout or network error (worth retrying soon) rather than a clean "not here" answer.
function artSource(name, u, t0) {
  return (async () => {
    const t = Date.now();
    try {
      const r = await fetch(u, { cf: { cacheTtl: 2592000, cacheEverything: true }, signal: AbortSignal.timeout(T_IMG) });
      const type = r.headers.get('Content-Type') || '';
      if (!r.ok || !/^image\//.test(type)) { r.body && r.body.cancel().catch(() => {}); throw { name, status: r.status, ms: Date.now() - t, hard: r.status >= 500 }; }
      const body = await r.arrayBuffer();
      return { name, body, type, ms: Date.now() - t };
    } catch (e) {
      if (e && e.name === name && 'hard' in e) throw e;
      throw { name, status: e && e.name === 'TimeoutError' ? 'timeout' : 'error', ms: Date.now() - t, hard: true };
    }
  })();
}
async function art(req, env, ctx, url) {
  const m = url.pathname.match(/^\/art\/([A-Za-z0-9]{1,8})\/(\d{1,4})$/);
  if (!m) return new Response('Not found', { status: 404 });
  const [, code, numS] = m, num = +numS, small = url.searchParams.get('s') === 'small';
  const cache = caches.default;
  // v23.6: new key, so misses saved while a source was hanging (9 Dec 2026) are skipped
  const key = new Request(`${url.origin}/__art4/${code}/${num}/${small ? 's' : 'l'}`);
  const hit = await cache.match(key);
  if (hit) { const r = new Response(hit.body, hit); r.headers.set('Cache-Control', r.status === 200 ? 'private, max-age=2592000' : 'no-store'); return r; }

  const t0 = Date.now(), tag = `art ${code}/${num}${small ? ' s' : ''}`;
  // TCGdex set info gets T_INFO ms; past that the other sources go ahead without it (setInfo keeps loading for next time)
  let infoNote = 'ok', infoTimer;
  const info = await Promise.race([
    setInfo(env, code, url.origin).catch(() => { infoNote = 'error'; return null; }),
    new Promise(res => { infoTimer = setTimeout(() => { infoNote = 'slow'; res(null); }, T_INFO); }),
  ]);
  clearTimeout(infoTimer);
  const srcs = [];
  // v25.1: a picture URL stored with the card in sets.json (subsets with letter numbers, and cards found by tools/art-audit.mjs) goes first
  let own = null;
  try { const oc = ((await setsJson(env, url.origin)).sets[code] || {}).cards; const c = oc && oc.find(x => x.num === num); if (c && c.im) own = small ? c.im[0] : (c.im[1] || c.im[0]); } catch {}
  if (own) srcs.push(['card', own]);
  if (info && info.cards[num]) srcs.push(['tcgdex', `${info.cards[num]}/${small ? 'low' : 'high'}.webp`]);
  if (PTCG_IMG[code]) srcs.push(['ptcg-img', `https://images.pokemontcg.io/${PTCG_IMG[code]}/${num}${small ? '' : '_hires'}.png`]);
  if (LIMITLESS_JP[code]) { const L = LIMITLESS_JP[code]; srcs.push(['limitless-jp', `https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpc/${L}/${L}_${num}_R_JP${small ? '_SM' : '_LG'}.png`]); }
  else if (/^[A-Z0-9]{2,4}$/.test(code)) srcs.push(['limitless', `https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/${code}/${code}_${String(num).padStart(3, '0')}_R_EN${small ? '_SM' : '_LG'}.png`]);

  // all sources at once; the first real image wins. The rest finish (or time out) in the background only for the log line.
  const tries = srcs.map(([n, u]) => artSource(n, u, t0));
  let win = null;
  try { win = await Promise.any(tries); } catch {}
  // TCGdex's webp is a third the size of the PNGs, so when another source wins it gets a short grace period to catch up
  if (win && srcs[0][0] === 'tcgdex' && win.name !== 'tcgdex') {
    const td = await Promise.race([tries[0].catch(() => null), new Promise(res => setTimeout(() => res(null), 800))]);
    if (td) win = td;
  }
  let searchNote = '';
  let hard = infoNote !== 'ok';
  if (!win) {
    hard = hard || (await Promise.allSettled(tries)).some(s => s.status === 'rejected' && s.reason && s.reason.hard);
    // the last-resort search often answers 500 (it does for every 30CC card), so its failure alone doesn't make a miss "hard"
    try {
      const alt = await pokemontcgImage(code, num, small);
      if (alt) { try { win = await artSource('ptcg-search', alt, t0); } catch (e) { searchNote = `ptcg-search ${e.status} ${e.ms}ms`; } }
      else searchNote = 'ptcg-search none';
    } catch (e) { searchNote = 'ptcg-search ' + (e && e.name === 'TimeoutError' ? 'timeout' : 'error'); }
  }
  const total = Date.now() - t0;
  ctx.waitUntil(Promise.allSettled(tries).then(rs => {
    const parts = rs.map(s => s.status === 'fulfilled' ? `${s.value.name} 200 ${s.value.ms}ms` : `${s.reason.name} ${s.reason.status} ${s.reason.ms}ms`);
    if (searchNote) parts.push(searchNote);
    console.log(`${tag}: ${win ? 'from ' + win.name : (hard ? 'MISS (timeout/error)' : 'miss')} in ${total}ms; setinfo ${infoNote}; ${parts.join(', ') || 'no sources'}`);
  }));

  if (!win) {
    // a timeout or network error isn't remembered anywhere; a clean "no such picture" from every source is kept 10 minutes at the edge
    if (hard) return new Response('Picture source timed out', { status: 504, headers: { 'Cache-Control': 'no-store' } });
    ctx.waitUntil(cache.put(key, new Response('No art', { status: 404, headers: { 'Cache-Control': 'public, max-age=600' } })));
    return new Response('No art', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  ctx.waitUntil(cache.put(key, new Response(win.body.slice(0), { headers: { 'Content-Type': win.type, 'Cache-Control': 'public, max-age=2592000' } })));
  return new Response(win.body, { headers: { 'Content-Type': win.type, 'Cache-Control': 'private, max-age=2592000' } });
}

// Read-only pass-through to TCGdex for the multiverse tab (series, sets, cards, name search), cached a day.
const TCG_PATH = /^\/tcg\/(en|ja)\/(series|series\/[A-Za-z0-9.\-]{1,24}|sets\/[A-Za-z0-9.\-]{1,24}|cards\/[A-Za-z0-9.\-]{1,40}|cards)$/;
async function tcg(req, ctx, url) {
  const m = url.pathname.match(TCG_PATH);
  if (!m || req.method !== 'GET') return json({ error: 'not_found' }, 404);
  let q = '';
  if (m[2] === 'cards') {
    const name = (url.searchParams.get('name') || '').trim().slice(0, 40);
    if (name.length < 2) return json({ error: 'name_needed' }, 400);
    q = '?name=' + encodeURIComponent(name);
  }
  const cache = caches.default;
  const key = new Request(`${url.origin}/__tcg/${m[1]}/${m[2]}${q}`);
  const hit = await cache.match(key);
  if (hit) return new Response(hit.body, { status: hit.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, max-age=3600' } });
  const r = await fetch(`https://api.tcgdex.net/v2/${m[1]}/${m[2]}${q}`, { headers: { 'User-Agent': 'pikadex/1.0' }, cf: { cacheTtl: 86400, cacheEverything: true } }).catch(() => null);
  if (!r) return json({ error: 'upstream' }, 502);
  const body = await r.text();
  const status = r.ok ? 200 : (r.status === 404 ? 404 : 502);
  if (status !== 502) ctx.waitUntil(cache.put(key, new Response(body, { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=86400' } })));
  return new Response(body, { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, max-age=3600' } });
}
// Images from TCGdex's asset host only (card scans, set logos and symbols), cached a month.
async function timg(ctx, url) {
  const m = url.pathname.match(/^\/timg\/((?:en|ja|univ)\/[A-Za-z0-9._\/\-]{1,120}\.(?:webp|png|jpg))$/);
  if (!m || m[1].includes('..')) return new Response('Not found', { status: 404 });
  const cache = caches.default;
  const key = new Request(`${url.origin}/__timg/${m[1]}`);
  const hit = await cache.match(key);
  if (hit) { const h = new Response(hit.body, hit); h.headers.set('Cache-Control', 'private, max-age=2592000'); return h; }
  const r = await fetch(`https://assets.tcgdex.net/${m[1]}`, { cf: { cacheTtl: 2592000, cacheEverything: true } }).catch(() => null);
  if (!r || !r.ok) return new Response('No image', { status: 404, headers: { 'Cache-Control': 'private, max-age=86400' } });
  const body = await r.arrayBuffer();
  const type = r.headers.get('Content-Type') || 'image/webp';
  ctx.waitUntil(cache.put(key, new Response(body, { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=2592000' } })));
  return new Response(body, { headers: { 'Content-Type': type, 'Cache-Control': 'private, max-age=2592000' } });
}
// Basic energy scans TCGdex doesn't have (Scarlet & Violet Energy, Mega Evolution Energy), from Limitless TCG's image host only, cached a month.
async function limg(ctx, url) {
  const m = url.pathname.match(/^\/limg\/((SVE|MEE)\/\2_0\d\d_R_EN(?:_SM)?\.png)$/); // v20.9: _SM is the small scan, for phone rip boards
  if (!m) return new Response('Not found', { status: 404 });
  const cache = caches.default;
  const key = new Request(`${url.origin}/__limg/${m[1]}`);
  const hit = await cache.match(key);
  if (hit) { const h = new Response(hit.body, hit); h.headers.set('Cache-Control', 'private, max-age=2592000'); return h; }
  const r = await fetch(`https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/${m[1]}`, { cf: { cacheTtl: 2592000, cacheEverything: true } }).catch(() => null);
  if (!r || !r.ok) return new Response('No image', { status: 404, headers: { 'Cache-Control': 'private, max-age=86400' } });
  const body = await r.arrayBuffer();
  ctx.waitUntil(cache.put(key, new Response(body, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=2592000' } })));
  return new Response(body, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=2592000' } });
}

/* ---------------- v17: set details for the set dashboard ---------------- */
// Release date, series and each card's rarity, from the Pokémon TCG API (api.pokemontcg.io). That API often answers 500,
// so each call is tried up to 4 times, and a complete answer is kept at the edge for 7 days. If it fails, the release
// date and series come from TCGdex instead and the rarities are left out (the page then groups cards by price).
async function ptcgJSON(u) {
  let last;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(u, { headers: { 'User-Agent': 'pikadex/1.0' } });
      if (r.ok) return await r.json();
      last = r.status;
    } catch (e) { last = 'net'; }
    await new Promise(res => setTimeout(res, 300 * (i + 1)));
  }
  throw new Error('ptcg ' + last);
}
async function setDetails(env, url) {
  const code = url.searchParams.get('code') || '';
  if (!/^[A-Za-z0-9.]{1,16}$/.test(code)) return json({ error: 'bad_code' }, 400);
  const cache = caches.default, key = new Request(`${url.origin}/__setinfo/v1/${code}`);
  const hit = await cache.match(key);
  if (hit) return new Response(hit.body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, max-age=3600' } });
  let ours;
  try { ours = (await setsJson(env, url.origin)).sets[code]; } catch {}
  if (!ours) return json({ error: 'no_set' }, 404);
  const out = { code, released: '', series: '', rar: null, src: '' };
  try {
    if (!memo.has('ptcg:sets')) memo.set('ptcg:sets', ptcgJSON('https://api.pokemontcg.io/v2/sets?select=id,name,ptcgoCode,series,releaseDate&pageSize=250').catch(e => { memo.delete('ptcg:sets'); throw e; }));
    const sets = (await memo.get('ptcg:sets')).data || [];
    const n = norm(ours.name);
    const s = sets.find(x => x.id === PTCG_IMG[code]) || sets.find(x => x.ptcgoCode === code && norm(x.name) === n) || sets.find(x => norm(x.name) === n) || sets.find(x => x.ptcgoCode === code);
    if (s) {
      out.released = String(s.releaseDate || '').replace(/\//g, '-'); out.series = s.series || ''; out.src = 'pokemontcg.io';
      const rar = {};
      for (let page = 1; page <= 4; page++) {
        const j = await ptcgJSON(`https://api.pokemontcg.io/v2/cards?q=${encodeURIComponent('set.id:' + s.id)}&select=number,rarity&pageSize=250&page=${page}`);
        for (const c of j.data || []) { const num = /^\d+$/.test(c.number) ? +c.number : null; if (num && c.rarity && !(num in rar)) rar[num] = c.rarity; }
        if (page * 250 >= (j.totalCount || 0)) break;
      }
      if (Object.keys(rar).length) out.rar = rar;
    }
  } catch {}
  if (!out.released) {
    try {
      const info = await setInfo(env, code, url.origin);
      if (info && info.id) {
        const s = await getJSON(`https://api.tcgdex.net/v2/${info.lang}/sets/${encodeURIComponent(info.id)}`);
        out.released = s.releaseDate || ''; out.series = (s.serie && s.serie.name) || ''; out.src = 'TCGdex';
      }
    } catch {}
  }
  const body = JSON.stringify(out);
  if (out.rar) await cache.put(key, new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=604800' } }));
  return new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, max-age=600' } });
}

/* ---------------- v13: US$ -> CA$ rate and sealed-product prices ---------------- */
// Bank of Canada's daily USD/CAD rate (Valet API, series FXUSDCAD), cached at the edge for 6 hours.
async function fxRate() {
  try {
    const r = await fetch('https://www.bankofcanada.ca/valet/observations/FXUSDCAD/json?recent=1', { cf: { cacheTtl: 21600, cacheEverything: true }, headers: { 'User-Agent': 'pikadex/1.0' } });
    if (!r.ok) return json({ error: 'fx_' + r.status }, 502);
    const j = await r.json(), o = j.observations && j.observations[0], v = o && o.FXUSDCAD && +o.FXUSDCAD.v;
    if (!v || !(v > 0.5 && v < 3)) return json({ error: 'fx_bad' }, 502);
    return json({ rate: v, date: o.d, source: 'Bank of Canada daily rate (FXUSDCAD)' });
  } catch (e) { return json({ error: 'fx_fail' }, 502); }
}
// PriceCharting's "Ungraded" (sealed) price for one product page, e.g. ?p=pokemon-perfect-order/booster-bundle. Cached 12 hours.
// v45: the set part may hold & too (Scarlet & Violet 151 is pokemon-scarlet-&-violet-151)
const PC_PATH = /^pokemon-[a-z0-9&%-]{1,60}\/[a-z0-9&;%-]{1,80}$/;
// v29.5: shared by /api/pc and the price-history job; returns {usd, name} or {error}
async function pcRead(path) {
  try {
    const r = await fetch('https://www.pricecharting.com/game/' + path, { cf: { cacheTtl: 43200, cacheEverything: true }, headers: { 'User-Agent': 'Mozilla/5.0 (binder-viewer)' } });
    if (!r.ok) return { error: 'pc_' + r.status };
    const html = await r.text();
    const m = html.match(/id="used_price">\s*<span class="price js-price">\s*\$([0-9,]+\.[0-9]{2})/);
    if (!m) return { error: 'pc_noprice' };
    const n = html.match(/id="product_name"[^>]*>\s*([^<]+?)\s*</);
    return { usd: +m[1].replace(/,/g, ''), name: n ? n[1] : '' };
  } catch (e) { return { error: 'pc_fail' }; }
}
async function pcPrice(url) {
  const path = url.searchParams.get('p') || '';
  if (!PC_PATH.test(path)) return json({ error: 'bad_path' }, 400);
  const r = await pcRead(path);
  return r.error ? json({ error: r.error }, 502) : json({ ...r, path });
}
/* v45: /api/pcsearch?q=30th+upc+day.
   PriceCharting's own search page sits behind a "Just a moment" browser check that a server can't (and mustn't) pass, so this
   doesn't use it. It reads two kinds of page the Worker can already read like /api/pc does: the list of Pokémon sets
   (/category/pokemon-cards) and one set's sealed products (/console/<set>?exclude-hardware=only, PriceCharting's own "Only Sealed"
   filter). The words of the question pick the set(s), the rest pick the products. Each page is cached 12 hours. */
const PC_WORDS = { upc: 'ultra premium collection', etb: 'elite trainer box', spc: 'super premium collection', bb: 'booster box', pc: 'pokemon center', bundle: 'bundle', tin: 'tin' };
const PC_KIND = new Set('collection collections box boxes booster boosters bundle bundles pack packs tin tins blister blisters display case elite trainer premium center mini figure deck sealed set'.split(' '));
const pcNorm = s => String(s || '').toLowerCase().replace(/&amp;/g, '&').replace(/&#0?39;|&#x27;|’/g, "'").replace(/'/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const pcWords = s => pcNorm(s).split(' ').filter(Boolean).flatMap(w => (PC_WORDS[w] || w).split(' '));
const pcHit = (w, list) => list.some(x => x === w || (w.length >= 3 && x.startsWith(w)) || (x.length >= 3 && w.startsWith(x)));   // "daytime" finds Day
const PC_LANG = ['japanese', 'chinese', 'korean', 'thai', 'indonesian', 'german', 'french', 'italian', 'spanish', 'portuguese'];
const pcEnt = s => String(s || '').replace(/&amp;/g, '&').replace(/&#0?39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
async function pcPage(path) {
  const r = await fetch('https://www.pricecharting.com' + path, { cf: { cacheTtl: 43200, cacheEverything: true }, headers: { 'User-Agent': 'Mozilla/5.0 (binder-viewer)' } });
  if (!r.ok) throw new Error('pc_' + r.status);
  return r.text();
}
async function pcSets() {
  if (!memo.has('pcsets')) memo.set('pcsets', pcPage('/category/pokemon-cards').then(h => {
    const seen = new Set(), out = [];
    for (const m of h.matchAll(/href="\/console\/(pokemon-[a-z0-9&;%'-]{1,70})"[^>]*>([^<]{1,80})</g)) {
      const slug = pcEnt(m[1]).toLowerCase(); if (seen.has(slug)) continue; seen.add(slug);
      const name = pcEnt(m[2]).replace(/^Pokemon\s+/i, ''); out.push({ slug, name, w: pcWords(name) });
    }
    if (!out.length) throw new Error('pc_nosets');
    return out;
  }).catch(e => { memo.delete('pcsets'); throw e; }));
  return memo.get('pcsets');
}
// one set's sealed products: [{path, name, img, usd}] from the rows of the "Only Sealed" list
async function pcSealedOf(slug) {
  const h = await pcPage('/console/' + encodeURI(slug).replace(/'/g, '%27') + '?exclude-hardware=only'), out = [];
  for (const row of h.split('<tr id="product-').slice(1)) {
    const a = row.match(/<td class="title"[^>]*>\s*<a href="\/game\/([^"]{1,160})">([^<]{1,120})<\/a>/); if (!a) continue;
    const path = pcEnt(a[1]).toLowerCase(); if (!PC_PATH.test(path)) continue;
    const pr = row.match(/class="price numeric used_price">\s*<span class="js-price">\s*\$([0-9,]+\.[0-9]{2})/);
    const im = row.match(/src="https:\/\/storage\.googleapis\.com\/images\.pricecharting\.com\/([a-z0-9]{6,80})\/\d+\.jpg"/);
    out.push({ path, name: pcEnt(a[2]), img: im ? im[1] : '', usd: pr ? +pr[1].replace(/,/g, '') : null });
  }
  return out;
}
async function pcSearch(url) {
  const q = String(url.searchParams.get('q') || '').slice(0, 120), words = pcWords(q).filter(w => w !== 'pokemon');
  if (!words.length) return json({ error: 'empty' }, 400);
  // words that name a kind of product (and the ones an abbreviation like UPC stands for) never pick a set: "collection" would
  // otherwise pick Classic Collection
  const raw = pcNorm(q).split(' ').filter(w => w && !PC_WORDS[w] && !PC_KIND.has(w));
  let sets; try { sets = await pcSets(); } catch { return json({ error: 'upstream' }, 502); }
  // the set(s) the question names: most of its words in the set's name; ties go to the set PriceCharting lists first (its most looked at)
  // a Japanese, Chinese… set counts half a word less unless the question says so, so the English one comes first
  const sc = sets.map((s, i) => ({ s, i, n: raw.reduce((t, w) => t + (s.w.includes(w) ? 1 : pcHit(w, s.w) ? 0.8 : 0), 0) - (s.w.some(w => PC_LANG.includes(w) && !raw.includes(w)) ? 0.5 : 0),
    all: s.w.every(w => raw.includes(w)) })).filter(x => x.n >= 0.8)
    .sort((a, b) => b.n - a.n || b.all - a.all || a.i - b.i);   // a whole word counts 1, a start of one 0.8 ("prism" in "prismatic")
  const top = sc.filter(x => x.n === (sc[0] || {}).n), whole = top.filter(x => x.all);
  const popular = sets.filter(s => !s.w.some(w => PC_LANG.includes(w))).slice(0, 6);
  const look = async (pick, rest) => {
    const lists = await Promise.all(pick.map(s => pcSealedOf(s.slug).then(l => l.map(x => ({ ...x, set: s.name }))).catch(() => null)));
    if (lists.every(l => l == null)) return null;
    let items = lists.flat().filter(Boolean).map(x => { const nw = pcWords(x.set + ' ' + x.name); return { ...x, n: rest.filter(w => pcHit(w, nw)).length }; });
    if (rest.length) { const t = Math.max(0, ...items.map(x => x.n)); items = t ? items.filter(x => x.n === t) : []; }
    return { sets: pick.map(s => s.name), full: !rest.length || (items.length > 0 && items.every(x => x.n === rest.length)), items: items.slice(0, 30).map(({ n, ...x }) => x) };
  };
  let named = sc.length > 0, r;
  if (named) { const pick = (whole.length ? whole : top).slice(0, 3), used = new Set(raw.filter(w => pick.some(x => pcHit(w, x.s.w))));
    r = await look(pick.map(x => x.s), words.filter(w => !used.has(w))); }
  // nothing there (e.g. "charizard upc" picks the Charizard deck set): look for every word in the most looked-at sets instead
  if (!r || !r.items.length) { const r2 = await look(popular, words); if (r2 && (r2.items.length || !r)) { r = r2; named = false; } }
  if (!r) return json({ error: 'upstream' }, 502);
  return json({ q, named, ...r });
}
// the product pictures, through this site (the page's CSP only allows its own address): /api/pcimg?i=<id>
async function pcImg(url) {
  const i = url.searchParams.get('i') || ''; if (!/^[a-z0-9]{6,80}$/.test(i)) return new Response('bad', { status: 400 });
  const r = await fetch(`https://storage.googleapis.com/images.pricecharting.com/${i}/240.jpg`, { cf: { cacheTtl: 604800, cacheEverything: true } });
  if (!r.ok || !/^image\/(jpeg|png|webp)/.test(r.headers.get('content-type') || '')) return new Response('none', { status: 404 });
  return new Response(r.body, { headers: { 'Content-Type': r.headers.get('content-type'), 'Cache-Control': 'private, max-age=604800', 'X-Content-Type-Options': 'nosniff' } });
}

// v100: the same for TCGplayer's sealed products: /api/tcgimg?i=<product id>. Digits only, one fixed address, pictures only.
async function tcgImg(url) {
  const i = url.searchParams.get('i') || ''; if (!/^\d{1,9}$/.test(i)) return new Response('bad', { status: 400 });
  let r; try { r = await fetch(`https://tcgplayer-cdn.tcgplayer.com/product/${i}_200w.jpg`, { cf: { cacheTtl: 604800, cacheEverything: true } }); } catch { return new Response('none', { status: 502 }); }
  if (!r.ok || !/^image\/(jpeg|png|webp)/.test(r.headers.get('content-type') || '')) return new Response('none', { status: 404 });
  return new Response(r.body, { headers: { 'Content-Type': r.headers.get('content-type'), 'Cache-Control': 'private, max-age=604800', 'X-Content-Type-Options': 'nosniff' } });
}

/* ---------------- v29.5. The Worker keeps one price a day
   per owned card finish (key c|SET|NUM|FINISH, TCGplayer market price, US$; from TCGCSV since v29.6) and per sealed product (key s|ID,
   PriceCharting sealed price). A cron runs every 15 minutes and prices the next batch not yet priced today, so a big
   collection is covered over the day without passing the per-run request limit. Each key also gets one starting point:
   the 29 Nov 2026 PriceCharting snapshot that sets.json carries (cards) or the sealed page's last reading (sealed). */
const PX_ORIGIN = 'https://pikadex.example.com', PX_SNAP = '2026-11-29', PX_SNAP_FX = 1.43;
const pxDay = () => new Date().toISOString().slice(0, 10);
/* v30.3 (11 Dec 2026): the site hit D1's free limit of 5 million rows read a day and every save failed ("Couldn't save your
   game wallet"). The cron read the whole prices table (75k rows after the backfill) two or three times every 15 minutes:
   MAX(day) by source, the day's keys and SELECT DISTINCT k all scanned it. Indexes on (day) and (src, day) make the first two
   read only what they return, "known" now checks only the keys missing from the last two days, and /api/prices (also a full
   read) is cached for 10 minutes. A run now reads a few thousand rows, not a few hundred thousand. */
let pxReady = false;
async function pxTable(env) {
  if (pxReady) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS prices (k TEXT NOT NULL, day TEXT NOT NULL, usd REAL, src TEXT NOT NULL, PRIMARY KEY (k, day))'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS prices_day ON prices (day)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS prices_src_day ON prices (src, day)')]);
  pxReady = true;
}
// v83: one card's own price history for the card page: {s: {finish: [[day, usd, 1 if the 29 Nov PriceCharting snapshot]]}}, oldest first.
// Reads only that card's rows. A member sees the same as on Price history: cards in their binder, Want list or alerts.
async function pxCard(env, me, set, num) {
  if (!/^[A-Za-z0-9_\-.~]{1,40}$/.test(set) || !/^\d{1,5}$/.test(num)) return json({ error: 'not_found' }, 404);
  await pxTable(env);
  const pre = `c|${set}|${+num}|`, { results } = await env.DB.prepare('SELECT k, day, usd, src FROM prices WHERE k >= ? AND k < ? AND usd IS NOT NULL ORDER BY k, day').bind(pre, pre.slice(0, -1) + '}').all();
  const keys = me.role === 'admin' || !results.length ? null : (await userKeys(env, me.id)).keys, s = {};
  for (const r of results) { if (keys && !keys.has(r.k)) continue; const f = r.k.slice(pre.length); (s[f] || (s[f] = [])).push([r.day, r.usd, r.src === 'pc-snap' ? 1 : 0]); }
  return json({ s });
}
/* v179: a sealed product's stored price only moved when its owner opened Sealed Boxes, so Home and Price history showed two totals. The
   daily job reads those prices anyway, so the list is sent with the job's newest one whenever it is newer than the stored one. Every
   page reads this list, so they all agree. One indexed row per product. */
async function sealedNow(env, docs) {
  const L = docs.filter(d => d.id !== '_meta' && d.data && Array.isArray(d.data.parts) && d.data.parts.length); if (!L.length) return;
  try { await pxTable(env);
    const R = await env.DB.batch(L.map(d => env.DB.prepare('SELECT day, usd FROM prices WHERE k = ? AND day > ? AND usd > 0 ORDER BY day DESC LIMIT 1').bind('s|' + d.id, String(d.data.priced || ''))));
    R.forEach((r, i) => { const p = r.results && r.results[0]; if (p) Object.assign(L[i].data, { usd: p.usd, priced: p.day, err: null }); });
  } catch (e) { console.error('sealedNow', e && e.message); }
}
const PX_CACHE = 'https://pikadex.example.com/__px-cache/prices-v1';
async function pxCacheDrop() { try { await caches.default.delete(PX_CACHE); } catch {} }
async function pxTargets(env) {
  const out = [];
  // v33: every user's cards and sealed products (the keys are the same for everyone, so a card two people own is read once)
  const { results: own } = await env.DB.prepare("SELECT id, data FROM docs WHERE coll = 'owned'").all();
  for (const r of own) { let d; try { d = JSON.parse(r.data); } catch { continue; }
    const c = (d && d.c) || {};
    for (const num in c) { const fins = c[num] || {}; for (const f in fins) if ((+fins[f] || 0) > 0 && /^\d+$/.test(num)) out.push({ k: `c|${r.id}|${num}|${f}`, code: r.id, num: +num, f }); } }
  const { results: sl } = await env.DB.prepare("SELECT id, data FROM docs WHERE coll = 'sealed'").all();
  for (const r of sl) { if (r.id === '_meta') continue; let d; try { d = JSON.parse(r.data); } catch { continue; }
    if (d && Array.isArray(d.parts) && d.parts.length && d.parts.every(x => PC_PATH.test(x))) out.push({ k: 's|' + r.id, parts: d.parts, usd: d.usd, priced: d.priced }); }
  // v30: everything still to get on the Buy list is priced every day too (cards by their binder key, boxes/packs/tins as t|PRODUCT)
  const seen = new Set();
  const uniq = out.filter(t => !seen.has(t.k) && seen.add(t.k));
  for (const b of await pxBuys(env)) { if (seen.has(b.k)) continue; seen.add(b.k);
    uniq.push(b.kind === 'sealed' ? { k: b.k, pid: b.pid, group: b.group } : { k: b.k, code: b.set, num: b.num, f: b.f }); }
  return uniq;
}
/* ---------------- v30.
   A Buy list entry is a card ({set, num, finish}) or, since v30, a sealed product ({kind: 'sealed', pid, group}) picked from
   TCGCSV's own list of a set's sealed products (booster boxes, ETBs, bundles, tins, blisters, packs, collections). Both get a
   daily TCGplayer market price in the prices table; the watch compares today's price with the price on the day the entry was
   added, a week ago and the last 90 days, and flags a drop. Whether an item is at its target is worked out on the page (PXC.met, v180). PX_DROP is the share that counts as a drop. */
const PX_DROP = 0.05;
function pxBuyKey(b) {
  if (!b || b.got) return null;
  if (b.kind === 'sealed') return /^\d{1,9}$/.test(String(b.pid)) && /^\d{1,9}$/.test(String(b.group)) ? 't|' + b.pid : null;
  return b.set && /^\d+$/.test(String(b.num)) ? `c|${b.set}|${b.num}|${b.finish || 'R'}` : null;
}
async function pxBuys(env, user) {
  // v33: the price job prices every user's Buy list; the watch reads only the signed-in user's
  const q = user ? env.DB.prepare("SELECT id, data FROM docs WHERE user = ? AND coll = 'buylist'").bind(user) : env.DB.prepare("SELECT id, data FROM docs WHERE coll = 'buylist'");
  const { results } = await q.all(), out = [];
  for (const r of results) { let d; try { d = JSON.parse(r.data); } catch { continue; } const k = pxBuyKey(d); if (!k) continue;
    out.push({ id: r.id, k, kind: d.kind === 'sealed' ? 'sealed' : 'card', pid: +d.pid, group: +d.group, set: d.set, num: +d.num, f: d.finish || 'R',
      added: String(d.added || '').slice(0, 10), addUsd: +d.addUsd || null }); }
  return out;
}
// the watch numbers for each entry, from its daily readings s = [[day, usd], ...] in day order (the 29 Nov snapshot is left out)
function pxWatch(buys, byKey) {
  const out = {}, ago = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
  const pct = (a, b) => a != null && b > 0 ? +((a - b) / b).toFixed(4) : null;
  for (const b of buys) {
    const s = byKey.get(b.k) || [], last = s[s.length - 1], now = last ? last[1] : null, day = last ? last[0] : null;
    const at = d => { let v = null; for (const p of s) { if (p[0] <= d) v = p[1]; else break; } return v; };
    const after = d => { const p = s.find(q => q[0] >= d); return p ? p[1] : null; };
    const base = (b.added ? at(b.added) : null) ?? b.addUsd ?? (b.added ? after(b.added) : null);
    const w7 = day ? at(ago(day, 7)) : null, win = day ? s.filter(p => p[0] >= ago(day, 90)).map(p => p[1]) : [];
    const lo90 = win.length ? Math.min(...win) : null, hi90 = win.length ? Math.max(...win) : null;
    const pAdd = pct(now, base), p7 = pct(now, w7), flags = [];
    if ((pAdd != null && pAdd <= -PX_DROP) || (p7 != null && p7 <= -PX_DROP)) flags.push('drop');
    if (now != null && win.length >= 8 && hi90 > lo90 && now <= lo90) flags.push('low');
    out[b.id] = { k: b.k, now, day, base, pAdd, w7, p7, lo90, hi90, n90: win.length, flags };
  }
  return out;
}
async function pxWatchRead(env, me) {
  await pxTable(env);
  const buys = await pxBuys(env, me.id), keys = [...new Set(buys.map(b => b.k))], byKey = new Map();
  for (let i = 0; i < keys.length; i += 90) { const part = keys.slice(i, i + 90);
    const { results } = await env.DB.prepare(`SELECT k, day, usd FROM prices WHERE usd IS NOT NULL AND src != 'pc-snap' AND k IN (${part.map(() => '?').join(',')}) ORDER BY day`).bind(...part).all();
    for (const r of results) (byKey.get(r.k) || byKey.set(r.k, []).get(r.k)).push([r.day, r.usd]); }
  return json({ items: pxWatch(buys, byKey), drop: PX_DROP, today: pxDay() });
}
// the sets (TCGCSV groups) a sealed product can be picked from, newest first
async function pxGroups() {
  try { if (!memo.has('pxg')) memo.set('pxg', getJSON(PX_CSV + '/groups', 86400).catch(e => { memo.delete('pxg'); throw e; }));
    const g = ((await memo.get('pxg')).results || []).map(x => ({ id: x.groupId, name: x.name, abbr: x.abbreviation || '', date: String(x.publishedOn || '').slice(0, 10) }));
    return json({ groups: g.sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name)) });
  } catch { return json({ error: 'upstream' }, 502); }
}
// one set's sealed products with today's market price: everything without a card number, less the online code cards
async function pxSealed(url) {
  const g = url.searchParams.get('g') || ''; if (!/^\d{1,7}$/.test(g)) return json({ error: 'bad_group' }, 400);
  try { const [P, X] = await Promise.all([getJSON(`${PX_CSV}/${g}/products`, 86400), getJSON(`${PX_CSV}/${g}/prices`, 3600)]);
    const price = new Map(); for (const x of X.results || []) if (!price.has(x.productId) || x.subTypeName === 'Normal') price.set(x.productId, x);
    const items = (P.results || []).filter(p => !(p.extendedData || []).some(e => e.name === 'Number') && !/^code card/i.test(p.name || ''))
      .map(p => { const x = price.get(p.productId) || {}, v = x.marketPrice ?? x.midPrice;
        return { pid: p.productId, name: p.name, img: /^https:\/\/tcgplayer-cdn\.tcgplayer\.com\//.test(p.imageUrl || '') ? p.imageUrl : '', usd: v > 0 ? +(+v).toFixed(2) : null, low: x.lowPrice > 0 ? +x.lowPrice : null }; })
      .sort((a, b) => a.name.localeCompare(b.name));
    return json({ g: +g, items });
  } catch { return json({ error: 'upstream' }, 502); }
}
/* v29.6: Card prices come from TCGCSV (tcgcsv.com), a free daily mirror of TCGplayer
   prices, updated once a day about 20:00 UTC. One products file and one prices file per set price every card in it.
   PX_GROUP maps a binder set code to its TCGCSV group (Pokémon is category 3), matched 11 Dec 2026 by code and name;
   a set not listed falls back to a group whose abbreviation equals the code. Japanese sets are not on TCGCSV's category 3. */
const PX_GROUP = {"30C":24722,"30CC":24837,"ASC":24541,"ASR":3040,"BST":2765,"BUS":1957,"CEL":2867,"CES":2278,"CIN":2071,"CRE":2807,"CRI":24655,"DLR":24831,"DRI":24269,"DRM":2295,"EVO":1842,"EVS":2848,"FFI":1481,"FLF":1464,"FST":2906,"HIF":2480,"JTG":24073,"LOR":3118,"LOT":2328,"M18":2364,"M19":2555,"M21":2782,"M22":3150,"M23":23306,"M26":24938,"MEG":24380,"MEW":23237,"OBF":23228,"PAF":23353,"PAL":23120,"PAR":23286,"PBL":24688,"PFL":24448,"PGO":3064,"PHF":1494,"POR":24587,"PRC":1509,"PRE":23821,"RCL":2626,"SCR":23537,"SLG":2054,"SSH":2585,"SSP":23651,"SVI":22873,"TEF":23381,"TEU":2377,"TR":1373,"TWM":23473,"UNB":2420,"UNM":2464,"UPR":2178,"VIV":2701,"WHT":24326,"XY":1387,"FCO":1780,"SIT":3170,"LTR":1409,"DAA":2675,"DCR":1525,"LAL":1536,"AOR":1576,"BKT":1661,"BKP":1701,"ROS":1534,"STS":1815,"GEN":1728,"PLS":1413,"PLB":1370,"SUM":1863,"GRI":1919,"FLI":2209,"CEC":2534,"CPA":2685,"SHF":2754,"BRS":2948,"CRZ":17688,"SFA":23529,"BLK":24325,"SHFSV":2781,"CRZGG":17689,"BRSTG":3020,"ASRTG":3068,"LORTG":3172,"SITTG":17674,"HIFSV":2594,"GENRC":1729,"LTRRC":1465,"SWSHP":2545,"MEP":24451};
const PX_CSV = 'https://tcgcsv.com/tcgplayer/3';
// v31.1: Japanese sets live in TCGCSV's category 85 (Pokémon Japan),
// matched by hand like PX_GROUP. M7 Aura Seeker = group 24956 (checked 12 Dec 2026: 114 numbered cards, 001-114/078).
// v33.1 (price audit item 9, 15 Dec 2026): the other Japanese sets in the binder, matched the same way; a test run of pxSet gave a
// price for every card of each (m1L 92, m1S 92, m2a 250, m3 117, sv8 138, JNS 120, JAE 118). Before this they were written as 'none'.
const PX_GROUP_JP = { m7: 24956, m1L: 24399, m1S: 24400, m2a: 24499, m3: 24600, sv8: 23777, JNS: 24653, JAE: 24711, sv1V: 23606, sv2D: 23608, sv4K: 23610, sv4M: 23611, sv5M: 23613, sv7: 23615, sv9: 24173, s11a: 23642, m2: 24459, m6: 24791 }, PX_CSV_JP = 'https://tcgcsv.com/tcgplayer/85';
async function pxGroup(code) {
  if (PX_GROUP[code]) return PX_GROUP[code];
  if (!memo.has('pxg')) memo.set('pxg', getJSON(PX_CSV + '/groups', 86400).catch(e => { memo.delete('pxg'); throw e; }));
  const hit = ((await memo.get('pxg')).results || []).filter(g => g.abbreviation === code);
  return hit.length === 1 ? hit[0].groupId : null;
}
// one set's TCGCSV prices: card number → { printing: market price }; a binder card named "Charizard (4/102)" matches the printed number 4/102
async function pxSet(group, cards, base = PX_CSV) {
  const [P, X] = await Promise.all([getJSON(`${base}/${group}/products`, 86400), getJSON(`${base}/${group}/prices`, 3600)]);
  const price = new Map(); for (const x of X.results || []) { const v = x.marketPrice ?? x.midPrice; if (v != null && +v > 0) (price.get(x.productId) || price.set(x.productId, {}).get(x.productId))[x.subTypeName] = +(+v).toFixed(2); }
  const byNum = new Map(), byPrinted = new Map(), byNo = new Map(), noKey = s => String(s).split('/')[0].toUpperCase().replace(/^([A-Z]*)0+(?=\d)/, '$1'), nm = t => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const p of P.results || []) { const no = ((p.extendedData || []).find(e => e.name === 'Number') || {}).value; if (!no) continue;
    byPrinted.set(no, p); (byNo.get(noKey(no)) || byNo.set(noKey(no), []).get(noKey(no))).push(p); const m = /^[A-Za-z]*0*(\d+)/.exec(no); if (m) (byNum.get(+m[1]) || byNum.set(+m[1], []).get(+m[1])).push(p); }
  // v156: the plain print of a number first: a [Staff], Pokémon Center or (Winner) stamp is a dearer print with the same number and name
  const odd = p => /\[staff\]|\((pokemon center exclusive|winner)\)/i.test(p.name || '') ? 1 : 0; for (const m of [byNum, byNo]) for (const l of m.values()) l.sort((x, y) => odd(x) - odd(y));
  const out = new Map();
  for (const c of cards || []) { const pr = /\((\d+\/\d+)\)\s*$/.exec(c.name || ''); let p = pr && byPrinted.get(pr[1]);
    if (!p && c.no) { const l = byNo.get(noKey(c.no)) || [], b = nm(c.name); p = l.find(q => nm(q.name).startsWith(b)) || (l.length === 1 ? l[0] : null); if (!p) continue; }   // v91: H1, SH1, AR4 and 50a are not card 1, 1, 4 and 50
    if (!p) { const l = byNum.get(c.num) || []; const base = nm(String(c.name || '').replace(/\s*\(.*$/, '')); p = l.find(q => nm(q.name).startsWith(base)) || (l.length === 1 ? l[0] : null); }
    if (p && price.has(p.productId)) out.set(c.num, price.get(p.productId)); }
  return out;
}
const pxFin = (pp, f) => { if (!pp) return null; const g = (...k) => { for (const x of k) if (pp[x] != null) return pp[x]; return null; };
  return f === 'R' ? g('Normal', 'Unlimited', 'Holofoil', 'Unlimited Holofoil') : f === 'H' ? g('Holofoil', 'Unlimited Holofoil', 'Normal', 'Unlimited')
    : f === 'RH' ? g('Reverse Holofoil') : f === '1st' ? g('1st Edition Holofoil', '1st Edition') : null; };
async function pxRun(env, maxSets = 12) {
  await pxTable(env);
  // TCGCSV's usage guidelines (tcgcsv.com/docs, read 11 Dec 2026): it updates once a day; check last-updated.txt first, sync only when it
  // is newer than the last pull, and send a User-Agent naming the app. So: while the last pulled day is complete and the next update
  // (about 20:00 UTC the following day) can't be out yet, this does nothing; otherwise it reads the stamp, and works under that day.
  const T = await pxTargets(env);
  const last = (await env.DB.prepare("SELECT MAX(day) d FROM prices WHERE src = 'tcgcsv'").first() || {}).d;
  const doneOn = async d => new Set((await env.DB.prepare('SELECT k FROM prices WHERE day = ?').bind(d).all()).results.map(r => r.k));
  if (last) { const dn = await doneOn(last); if (T.every(t => dn.has(t.k)) && Date.now() < Date.parse(last + 'T20:00:00Z') + 864e5) { let sn = null; try { sn = await pxSnapshot(env, last); } catch (e) { console.error('pxSnapshot', e && e.message); } return { snapshot: sn && sn.snapshot, day: last, targets: T.length, pricedToday: dn.size, wrote: 0, seeded: 0, sets: 0, fails: 0, left: 0, waiting: true }; } }
  let day = last || pxDay();
  try { const r = await fetch('https://tcgcsv.com/last-updated.txt', { headers: { 'User-Agent': 'pikadex/1.0' }, cf: { cacheTtl: 600 } });
    const t = r.ok ? (await r.text()).trim() : ''; if (/^\d{4}-\d\d-\d\dT/.test(t)) day = t.slice(0, 10); } catch {}
  const done = await doneOn(day), recent = last && last !== day ? await doneOn(last) : done;
  // keys already in the table: anything priced on the last day or today is; ask about the rest only (by the primary key)
  const known = new Set([...done, ...recent]), ask = [...new Set(T.map(t => t.k))].filter(k => !known.has(k));
  for (let i = 0; i < ask.length; i += 90) { const part = ask.slice(i, i + 90);
    for (const r of (await env.DB.prepare(`SELECT DISTINCT k FROM prices WHERE k IN (${part.map(() => '?').join(',')})`).bind(...part).all()).results) known.add(r.k); }
  const ins = (k, d, usd, src) => env.DB.prepare('INSERT OR IGNORE INTO prices (k, day, usd, src) VALUES (?, ?, ?, ?)').bind(k, d, usd, src);
  let S = null; const sets = async () => S || (S = ((await setsJson(env, PX_ORIGIN)).sets || {}));
  // starting points for keys seen for the first time
  const seed = [], fresh = T.filter(t => !known.has(t.k));
  if (fresh.length) { let SJ = {}; try { SJ = await sets(); } catch {}
    for (const t of fresh) {
      if (t.parts) { if (t.usd > 0 && t.priced && t.priced < day) seed.push(ins(t.k, t.priced, +t.usd, 'pc')); continue; }
      const c = ((SJ[t.code] || {}).cards || []).find(x => x.num === t.num); if (!c) continue;
      // v31.2: sets.json's snapshot is in CA$ ("CAD at 1.43"; the page divides by 1.43); a set marked cur: 'USD' already holds US$
      const v0 = t.f === 'R' || t.f === 'H' ? c.reg : t.f === 'RH' ? c.rh : c.x ? c.x[t.f] : null;
      const v = v0 > 0 ? ((SJ[t.code] || {}).cur === 'USD' ? +v0 : +(v0 / PX_SNAP_FX).toFixed(2)) : null;
      if (v > 0) seed.push(ins(t.k, PX_SNAP, v, 'pc-snap')); } }
  for (let i = 0; i < seed.length; i += 50) await env.DB.batch(seed.slice(i, i + 50));
  // the day's prices: sealed (PriceCharting, at most 10 pages a run), then cards a set at a time (two TCGCSV files a set)
  const todo = T.filter(t => !done.has(t.k)), rows = [], latest = [], errs = []; let reqs = 0, fails = 0, setsRead = 0;
  for (const t of todo.filter(t => t.parts)) { if (reqs + t.parts.length > 10) break;
    let sum = 0, bad = false; for (const pp of t.parts) { reqs++; const r = await pcRead(pp); if (r.error) { bad = true; break; } sum += r.usd; }
    if (bad) fails++; else rows.push(ins(t.k, day, +sum.toFixed(2), 'pricecharting')); }
  // v30: Buy list sealed products (t|PRODUCT), one TCGCSV prices file per set, read before the cards so a new entry is priced first
  const byGroup = new Map(); for (const t of todo.filter(t => t.pid)) (byGroup.get(t.group) || byGroup.set(t.group, []).get(t.group)).push(t);
  for (const [g, list] of byGroup) { if (setsRead >= maxSets) break; setsRead++;
    try { const X = await getJSON(`${PX_CSV}/${g}/prices`, 3600), m = new Map();
      for (const x of X.results || []) { const v = x.marketPrice ?? x.midPrice; if (v > 0 && (!m.has(x.productId) || x.subTypeName === 'Normal')) m.set(x.productId, +(+v).toFixed(2)); }
      for (const t of list) { const v = m.get(t.pid) ?? null; rows.push(ins(t.k, day, v, v != null ? 'tcgcsv' : 'none')); } }
    catch (e) { fails++; errs.push(`sealed group ${g}: ${e && e.message}`); console.error('pxSealed', g, e && e.message); } }
  const bySet = new Map(); for (const t of todo.filter(t => t.code)) (bySet.get(t.code) || bySet.set(t.code, []).get(t.code)).push(t);
  for (const [code, list] of bySet) {
    let cs = null; if (/^t\./.test(code)) try { cs = await catSet(env, PX_ORIGIN, code); } catch (e) { fails++; errs.push(`catalog: ${e && e.message}`); continue; }   // v91
    let g = PX_GROUP_JP[code] || (cs && cs.group) || null; if (!g && !cs) try { g = await pxGroup(code); } catch (e) { fails++; errs.push(`groups list: ${e && e.message}`); continue; }
    if (!g) { for (const t of list) rows.push(ins(t.k, day, null, 'none')); continue; }   // not on TCGCSV (Japanese sets)
    if (setsRead >= maxSets) continue; setsRead++;
    try { const cards = cs ? cs.cards : ((await sets())[code] || {}).cards, m = await pxSet(g, cards, PX_GROUP_JP[code] ? PX_CSV_JP : PX_CSV);
      // v31.2: The pages show this set's newest prices for every card, not
      // only the owned ones the prices table tracks. One doc per set, so a page load reads about 70 rows.
      const L = {}; for (const c of cards || []) { const pp = m.get(c.num); if (!pp) continue; const o = {};
        for (const f of ['R', 'H', 'RH', '1st']) { const v = pxFin(pp, f); if (v != null) o[f] = v; } if (Object.keys(o).length) L[c.num] = o; }
      if (Object.keys(L).length) latest.push(env.DB.prepare("INSERT INTO docs (user, coll, id, data, updated) VALUES ('_shared', ?, ?, ?, ?) ON CONFLICT(user, coll, id) DO UPDATE SET data = excluded.data, updated = excluded.updated")
        .bind('pxlatest', code, JSON.stringify({ day, src: 'tcgcsv', c: L }), Date.now()));
      for (const t of list) { const v = pxFin(m.get(t.num), t.f); rows.push(ins(t.k, day, v, v != null ? 'tcgcsv' : 'none')); } }
    catch (e) { fails++; errs.push(`set ${code}: ${e && e.message}`); console.error('pxSet', code, e && e.message); } }
  for (let i = 0; i < rows.length; i += 50) await env.DB.batch(rows.slice(i, i + 50));
  for (let i = 0; i < latest.length; i += 50) await env.DB.batch(latest.slice(i, i + 50));
  if (rows.length || seed.length) await pxCacheDrop();
  const res = { day, targets: T.length, pricedToday: done.size + rows.length, wrote: rows.length, seeded: seed.length, sets: setsRead, fails, left: Math.max(0, todo.length - rows.length) };
  if (rows.length || seed.length || fails) await pxLog(env, res, errs);
  // v33: when this run finished the day's targets, write the dated snapshot (once; pxSnapshot checks and skips if it exists)
  if (T.length && res.left === 0) { try { res.snapshot = (await pxSnapshot(env, day)).snapshot; } catch (e) { console.error('pxSnapshot', e && e.message); res.snapshot = 'error'; } }
  return res;
}
/* v31.7 (12 Dec audit, item 2: ): every run that
   writes or fails leaves a note in D1 docs, coll pxlog: one doc per price day (runs, rows written, fails, cards still to read,
   the last few error messages) and 'last' (the newest note). The Price history page reads them and says when a day looks short.
   Two small writes a working run; runs with nothing to do (most of the 20:00-23:45 UTC window) write nothing. */
async function pxLog(env, res, errs = []) {
  const id = res.day || pxDay(), at = new Date().toISOString();
  const old = await env.DB.prepare("SELECT data FROM docs WHERE user = '_shared' AND coll = 'pxlog' AND id = ?").bind(id).first();
  let d = {}; try { d = old ? JSON.parse(old.data) : {}; } catch {}
  const n = { day: id, runs: (d.runs || 0) + 1, wrote: (d.wrote || 0) + (res.wrote || 0), fails: (d.fails || 0) + (res.fails || 0),
    left: res.left, priced: res.pricedToday ?? d.priced ?? null, targets: res.targets ?? d.targets ?? null,
    first: d.first || at, at, errs: [...(d.errs || []), ...errs.map(e => at.slice(11, 16) + ' ' + String(e).slice(0, 200))].slice(-6) };
  const up = "INSERT INTO docs (user, coll, id, data, updated) VALUES ('_shared', ?, ?, ?, ?) ON CONFLICT(user, coll, id) DO UPDATE SET data = excluded.data, updated = excluded.updated";
  await env.DB.batch([env.DB.prepare(up).bind('pxlog', id, JSON.stringify(n), Date.now()), env.DB.prepare(up).bind('pxlog', 'last', JSON.stringify(n), Date.now())]);
}
// every recorded price, compact: days[] and, per key, [dayIndex, usd, 1 if it is the 29 Nov PriceCharting snapshot (another source, drawn apart)]
/* v31.7 (12 Dec audit, item 3): this used to read the whole prices table (78k rows, +1.1k a day) on every load that missed a
   10-minute cache. Now ?r=1M|3M|1Y|All (the page's range buttons) asks only for the days that range draws: every day of the last
   PX_DAILY days, then one day a week (Thursdays, the days the 2024-2026 backfill has) back to the range's start, plus the 29 Nov
   snapshot day. Each day is read through the prices_day index, so a 3M load reads about 35k rows at most, and the answer is
   cached for a day, keyed by the price job's last note (pxlog 'last'), so a new reading shows at once and a repeat load reads 1 row. */
// v179: plus exactly 30 and 90 days back, so "30 days" is the same day here as on a card's own page
const PX_DAILY = 14, PX_ALSO = [30, 90], PX_RANGES = { '1M': 31, '3M': 92, '1Y': 366, 'All': 3650 };
async function pxRead(env, url, me) {
  const r = PX_RANGES[url && url.searchParams.get('r')] ? url.searchParams.get('r') : '3M';
  await pxTable(env);
  const note = await env.DB.prepare("SELECT updated FROM docs WHERE user = '_shared' AND coll = 'pxlog' AND id = 'last'").first();
  const key = `${PX_CACHE}?s=2&r=${r}&v=${note ? note.updated : 0}&d=${pxDay()}`;
  try { const hit = await caches.default.match(key); if (hit) return json(await pxMine(env, me, await hit.json())); } catch {}
  const last = (await env.DB.prepare('SELECT MAX(day) d FROM prices').first() || {}).d;
  const want = [];
  if (last) { const end = Date.parse(last + 'T12:00:00Z');
    // a week before the range's start too, so every line has a value to carry in from the left edge
    for (let i = 0; i <= PX_RANGES[r] + 7; i++) { const t = new Date(end - i * 864e5); if (t < Date.parse('2024-01-01T00:00:00Z')) break;
      if (i < PX_DAILY || PX_ALSO.includes(i) || t.getUTCDay() === 4) want.push(t.toISOString().slice(0, 10)); }
    if (!want.includes(PX_SNAP)) want.push(PX_SNAP); }
  const results = [];
  for (let i = 0; i < want.length; i += 90) { const part = want.slice(i, i + 90);
    results.push(...(await env.DB.prepare(`SELECT k, day, usd, src FROM prices WHERE day IN (${part.map(() => '?').join(',')}) AND usd IS NOT NULL`).bind(...part).all()).results); }
  const days = [...new Set(results.map(r => r.day))].sort(), di = new Map(days.map((d, i) => [d, i])), items = {};
  results.sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : 0);
  for (const x of results) (items[x.k] || (items[x.k] = [])).push([di.get(x.day), x.usd, x.src === 'pc-snap' ? 1 : 0]);
  const out = { days, items, today: pxDay(), range: r, daily: PX_DAILY, rows: results.length };
  try { await caches.default.put(key, new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=86400' } })); } catch {}
  return json(await pxMine(env, me, out));
}

/* v34.1: A new account's
   game wallet is written when the account is made, so it is there however and wherever they first sign in. INSERT OR IGNORE: an
   existing wallet is never touched. era 2 = GAME_ERA in pages/core.js (an older record would be ignored by the page). */
const WELCOME = 50000;
async function welcomeWallet(env, id) {
  const st = { wallet: WELCOME, welcome: WELCOME, day: '', opened: 0, spent: 0, won: 0, sold: 0, daily: 10000, era: 2 };
  try { await env.DB.prepare("INSERT OR IGNORE INTO docs (user, coll, id, data, updated) VALUES (?, 'vgame', 'state', ?, ?)").bind(id, JSON.stringify(st), Date.now()).run(); } catch {}
}

/* ---------------- v34:  Each person chooses who may compare with them (docs user=<them>, coll 'share', id 'allow',
   {ids:[...]}); nobody can compare with someone who hasn't allowed it. A comparison shows only card counts per set and number of
   the real binder (no values, Buy list, sealed, photos or virtual cards). 'share' isn't in COLLS, so only these routes touch it. */
async function shareIds(env, user) {
  const r = await env.DB.prepare("SELECT data FROM docs WHERE user = ? AND coll = 'share' AND id = 'allow'").bind(user).first();
  try { const d = r ? JSON.parse(r.data) : null; return Array.isArray(d && d.ids) ? d.ids.filter(x => UID.test(x)) : []; } catch { return []; }
}
async function shareRead(env, me) {
  const ids = await shareIds(env, me.id);
  const { results } = await env.DB.prepare("SELECT user, data FROM docs WHERE coll = 'share' AND id = 'allow' AND user != ?").bind(me.id).all();
  const them = results.filter(r => { try { return (JSON.parse(r.data).ids || []).includes(me.id); } catch { return false; } }).map(r => r.user);
  const want = [...new Set(ids.concat(them))];
  const names = {}; if (want.length) { const { results: u } = await env.DB.prepare(`SELECT id, name, role FROM users WHERE id IN (${want.map(() => '?').join(',')})`).bind(...want).all();
    for (const x of u) if (x.role !== 'off') names[x.id] = cleanName(x.name); }
  return json({ allow: ids.filter(id => names[id]).map(id => ({ id, name: names[id] })), allowsMe: them.filter(id => names[id]).map(id => ({ id, name: names[id] })) });
}
async function shareSet(req, env, me) {
  const b = await readBody(req); if (!b) return json({ error: 'bad_json' }, 400);
  const id = toId(b.name); if (!UID.test(id) || id === me.id) return json({ error: 'bad_name' }, 400);
  const u = await userRow(env, id), ids = await shareIds(env, me.id);
  if (b.on && (!u || u.role === 'off' || !(await env.DB.prepare('SELECT 1 FROM users WHERE id = ?').bind(id).first()))) return json({ error: 'not_found', detail: 'Nobody signs in with that name.' }, 404);
  const next = b.on ? [...new Set(ids.concat(id))].slice(0, 50) : ids.filter(x => x !== id);
  await env.DB.prepare("INSERT INTO docs (user, coll, id, data, updated) VALUES (?, 'share', 'allow', ?, ?) ON CONFLICT(user, coll, id) DO UPDATE SET data = excluded.data, updated = excluded.updated").bind(me.id, JSON.stringify({ ids: next }), Date.now()).run();
  return json({ ok: true });
}
async function ownedCounts(env, user) {
  const { results } = await env.DB.prepare("SELECT id, data FROM docs WHERE user = ? AND coll = 'owned'").bind(user).all(), out = {};
  for (const r of results) { let d; try { d = JSON.parse(r.data); } catch { continue; } const c = (d && d.c) || {}, o = {};
    for (const num in c) { if (!/^\d+$/.test(num)) continue; const fins = c[num] || {}, f = {}; let n = 0;
      for (const k in fins) { const v = Math.max(0, Math.floor(+fins[k] || 0)); if (v) { f[k] = v; n += v; } } if (n) o[num] = f; }
    if (Object.keys(o).length) out[r.id] = o; }
  return out;
}
async function compare(env, me, other) {
  other = String(other || '').toLowerCase();
  if (!UID.test(other) || other === me.id) return json({ error: 'not_found' }, 404);
  const u = await userRow(env, other);
  if (!u || u.role === 'off' || !(await env.DB.prepare('SELECT 1 FROM users WHERE id = ?').bind(other).first())) return json({ error: 'not_found' }, 404);
  if (me.role !== 'admin' && !(await shareIds(env, other)).includes(me.id)) return json({ error: 'not_shared', detail: u.name + ' hasn’t let you compare binders yet.' }, 403);
  return json({ me: { id: me.id, name: me.name, sets: await ownedCounts(env, me.id) }, them: { id: other, name: u.name, sets: await ownedCounts(env, other) } });
}

/* ---------------- v36. Each person keeps a trade list (docs user=<them>, coll 'trade', id 'list'):
     {on: false|true, who: 'share'|'all', spares: bool, items: {'SET|NUM|FIN': copies}}
   Nothing is shown until they switch it on. 'share' = only people they already let compare binders with them; 'all' = everyone
   who signs in to the binder. Others see only the cards on the list (plus, with spares on, every copy past the first of a card and
   finish), each capped at what the real binder holds today, with a rough US$ value for that one card. Never the rest of the
   binder, a total, the Buy list, sealed, photos or virtual cards. Real binder only: virtual-album trading stays off.
   'trade' isn't in COLLS, so only these routes touch it. No admin bypass: the admin sees the same as anyone. */
const TRADE_KEY = /^([A-Za-z0-9_.\-]{1,24})\|(\d{1,4})\|([A-Za-z0-9]{1,4})$/;
async function tradeDoc(env, user) {
  const r = await env.DB.prepare("SELECT data FROM docs WHERE user = ? AND coll = 'trade' AND id = 'list'").bind(user).first();
  let d = null; try { d = r ? JSON.parse(r.data) : null; } catch {}
  return tradeClean(d || {});
}
function tradeClean(d) {
  const items = {}; let n = 0;
  for (const k in (d.items && typeof d.items === 'object' ? d.items : {})) { if (!TRADE_KEY.test(k) || ++n > 3000) continue;
    const v = Math.floor(+d.items[k] || 0); if (v > 0) items[k] = Math.min(v, 99); }
  return { on: d.on === true, who: d.who === 'all' ? 'all' : 'share', spares: d.spares === true, items };
}
// what a person offers right now: listed copies and (if they chose) spares, never more than the real binder holds
function tradeOffer(doc, owned) {
  const out = new Map(), has = (s, n, f) => ((owned[s] || {})[n] || {})[f] || 0;
  for (const k in doc.items) { const [, s, n, f] = TRADE_KEY.exec(k); const v = Math.min(doc.items[k], has(s, n, f)); if (v > 0) out.set(k, { n: v, spare: false }); }
  if (doc.spares) for (const s in owned) for (const n in owned[s]) for (const f in owned[s][n]) { const v = owned[s][n][f] - 1, k = `${s}|${n}|${f}`;
    if (v > 0 && (!out.has(k) || out.get(k).n < v)) out.set(k, { n: v, spare: true }); }
  return out;
}
// one card's rough value in US$: the newest TCGplayer price the price job keeps for its set, else the 29 Nov snapshot (stored in CA$)
async function tradePrices(env, codes) {
  const L = {}, list = [...codes];
  for (let i = 0; i < list.length; i += 90) { const part = list.slice(i, i + 90);
    const { results } = await env.DB.prepare(`SELECT id, data FROM docs WHERE user = '_shared' AND coll = 'pxlatest' AND id IN (${part.map(() => '?').join(',')})`).bind(...part).all();
    for (const r of results) { try { L[r.id] = JSON.parse(r.data).c || {}; } catch {} } }
  let S = {}; try { S = (await setsJson(env, PX_ORIGIN)).sets || {}; } catch {}
  return (s, num, f) => {
    const p = (L[s] || {})[num];
    if (p) { const v = f === 'R' ? (p.R ?? p.H) : f === 'H' ? (p.H ?? p.R) : p[f]; if (v != null) return +v; }
    const set = S[s], c = set && (set.cards || []).find(x => +x.num === +num); if (!c) return null;
    const raw = f === 'R' ? c.reg : f === 'H' ? (c.h ?? c.reg) : f === 'RH' ? c.rh : c.x ? c.x[f] : null;
    return raw == null ? null : set.cur === 'USD' ? +raw : +(raw / PX_SNAP_FX).toFixed(2);
  };
}
async function tradeMine(env, me) {
  const doc = await tradeDoc(env, me.id), owned = await ownedCounts(env, me.id), price = await tradePrices(env, Object.keys(owned)), usd = {};
  for (const s in owned) for (const n in owned[s]) for (const f in owned[s][n]) { const v = price(s, n, f); if (v != null) usd[`${s}|${n}|${f}`] = v; }
  return json({ ...doc, owned, usd, offering: tradeOffer(doc, owned).size });
}
async function tradeSave(req, env, me) {
  const b = await readBody(req); if (!b) return json({ error: 'bad_json' }, 400);
  const cur = await tradeDoc(env, me.id), owned = await ownedCounts(env, me.id);
  const next = tradeClean({ on: 'on' in b ? b.on : cur.on, who: 'who' in b ? b.who : cur.who, spares: 'spares' in b ? b.spares : cur.spares, items: 'items' in b ? b.items : cur.items });
  // only cards that are in the real binder can go on the list, and no more copies than are there
  for (const k in next.items) { const [, s, n, f] = TRADE_KEY.exec(k), has = ((owned[s] || {})[n] || {})[f] || 0; if (!has) delete next.items[k]; else next.items[k] = Math.min(next.items[k], has); }
  await env.DB.prepare("INSERT INTO docs (user, coll, id, data, updated) VALUES (?, 'trade', 'list', ?, ?) ON CONFLICT(user, coll, id) DO UPDATE SET data = excluded.data, updated = excluded.updated").bind(me.id, JSON.stringify(next), Date.now()).run();
  return json({ ok: true, ...next, offering: tradeOffer(next, owned).size });
}
async function tradeBrowse(env, me) {
  const { results: users } = await env.DB.prepare("SELECT id, name, role FROM users WHERE id != ? AND role != 'off'").bind(me.id).all();
  const names = {}; for (const u of users) names[u.id] = cleanName(u.name);
  const ids = Object.keys(names), docs = [];
  for (let i = 0; i < ids.length; i += 90) { const part = ids.slice(i, i + 90);
    const { results } = await env.DB.prepare(`SELECT user, data FROM docs WHERE coll = 'trade' AND id = 'list' AND user IN (${part.map(() => '?').join(',')})`).bind(...part).all();
    docs.push(...results); }
  const people = [], codes = new Set();
  for (const r of docs) { let d; try { d = tradeClean(JSON.parse(r.data)); } catch { continue; } if (!d.on) continue;
    if (d.who !== 'all' && !(await shareIds(env, r.user)).includes(me.id)) continue;
    const offer = tradeOffer(d, await ownedCounts(env, r.user)); if (!offer.size) continue;
    const cards = []; for (const [k, o] of offer) { const [, s, n, f] = TRADE_KEY.exec(k); codes.add(s); cards.push({ set: s, num: +n, f, n: o.n, spare: o.spare }); }
    people.push({ id: r.user, name: names[r.user], cards }); }
  const price = await tradePrices(env, codes), mine = await ownedCounts(env, me.id), buys = new Set();
  for (const b of await pxBuys(env, me.id)) if (b.kind === 'card') buys.add(b.set + '|' + b.num);
  for (const p of people) for (const c of p.cards) { const m = (mine[c.set] || {})[c.num] || {};
    c.usd = price(c.set, c.num, c.f); c.buy = buys.has(c.set + '|' + c.num); c.mine = Object.values(m).reduce((t, v) => t + v, 0); c.collect = !!mine[c.set]; }
  const self = await tradeDoc(env, me.id);
  return json({ people: people.sort((a, b) => a.name.localeCompare(b.name)), myListOn: self.on });
}

/* ---------------- v37.
   Virtual cards really change hands: one person offers some of their virtual cards, PSA slabs and game money for some of the
   other's; the other accepts, declines, or the first cancels. Nothing moves until it's accepted, and then the server checks both
   still have everything and moves it all. Who can see your virtual binder for trades: docs user=<them>, coll 'trade', id 'vlist'
   {on, who: 'share'|'all'}, off until switched on (same choice as the real trade list). Offers: table `vtrades`, made on first use.

   A page that loaded before a trade would write the traded cards back. To stop that, every trade change is also logged in the doc it
   changed (`tx` = its time, `txlog` = the changes of the last 14 days), and a game save made from a copy older than the newest trade is
   refused (src/vgsave.js). Server writes to these docs only land if the row is unchanged since read (`updated`), else they read again. */
const VT_MAX = 50;
let vtMade = false;
async function vtTable(env) {
  if (vtMade) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS vtrades (id TEXT PRIMARY KEY, a TEXT NOT NULL, b TEXT NOT NULL, status TEXT NOT NULL,
      created INTEGER NOT NULL, updated INTEGER NOT NULL, give TEXT NOT NULL, get TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', why TEXT)`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS vtrades_a ON vtrades (a, updated)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS vtrades_b ON vtrades (b, updated)'),
  ]);
  vtMade = true;
}
const r2 = v => Math.round(v * 100) / 100;
async function vtRow(env, user, coll, id) {
  const row = await env.DB.prepare('SELECT data, updated FROM docs WHERE user = ? AND coll = ? AND id = ?').bind(user, coll, id).first();
  let d = null; try { d = row ? JSON.parse(row.data) : null; } catch {}
  return { row, d };
}
async function vtSave(env, user, coll, id, row, d) {
  const up = Math.max(Date.now(), row ? (+row.updated || 0) + 1 : 0), text = JSON.stringify(d);
  const r = row ? await env.DB.prepare('UPDATE docs SET data = ?, updated = ? WHERE user = ? AND coll = ? AND id = ? AND updated = ?').bind(text, up, user, coll, id, row.updated).run()
    : await env.DB.prepare('INSERT OR IGNORE INTO docs (user, coll, id, data, updated) VALUES (?, ?, ?, ?, ?)').bind(user, coll, id, text, up).run();
  return !!(r.meta && r.meta.changes);
}
// v78: POST /api/owned/<SET> {id, d: {num: {finish: change}}}: adds changes to the stored counts, so two devices can't overwrite each
// other. `ops` holds the ids of the last batches: one that comes again (its answer got lost) is not counted twice.
async function ownedAdd(req, env, me, code) {
  if (!/^[A-Za-z0-9_\-.~:@+]{1,200}$/.test(code)) return json({ error: 'not_found' }, 404);
  const text = await req.text(); if (text.length > 200_000) return json({ error: 'too_big' }, 413);
  let b; try { b = JSON.parse(text); } catch { return json({ error: 'bad_json' }, 400); }
  if (!b || typeof b.id !== 'string' || !/^[a-z0-9]{8,40}$/.test(b.id) || !b.d || typeof b.d !== 'object' || Array.isArray(b.d)) return json({ error: 'bad_json' }, 400);
  for (const num in b.d) { if (!/^[A-Za-z0-9.\-]{1,16}$/.test(num) || !b.d[num] || typeof b.d[num] !== 'object') return json({ error: 'bad_json' }, 400);
    for (const f in b.d[num]) if (!/^[A-Za-z0-9]{1,16}$/.test(f) || !Number.isInteger(b.d[num][f]) || Math.abs(b.d[num][f]) > 9999) return json({ error: 'bad_json' }, 400); }
  const owner = ownerOf(me, 'owned');
  for (let i = 0; i < 8; i++) {
    const { row, d: cur } = await vtRow(env, owner, 'owned', code), d = cur || {}, ops = Array.isArray(d.ops) ? d.ops : [];
    d.c = d.c || {}; d.p = d.p || {};
    if (ops.includes(b.id)) return json({ ok: true, again: true, c: d.c, p: d.p });
    for (const num in b.d) { const h = d.c[num] || {};
      for (const f in b.d[num]) { const n = Math.max(0, (+h[f] || 0) + b.d[num][f]); if (n) h[f] = n; else delete h[f]; }
      if (Object.keys(h).length) d.c[num] = h; else delete d.c[num];
      delete d.p[num]; }
    d.ops = ops.concat(b.id).slice(-40); d.updated = new Date().toISOString();
    if (await vtSave(env, owner, 'owned', code, row, d)) return json({ ok: true, c: d.c, p: d.p });
  }
  return json({ error: 'busy' }, 503);
}
async function vtDoc(env, user) {
  const r = await env.DB.prepare("SELECT data FROM docs WHERE user = ? AND coll = 'trade' AND id = 'vlist'").bind(user).first();
  let d = {}; try { d = r ? JSON.parse(r.data) || {} : {}; } catch {}
  return { on: d.on === true, who: d.who === 'all' ? 'all' : 'share' };
}
async function vtSees(env, viewer, owner) {   // may viewer see owner's virtual binder for trades?
  const d = await vtDoc(env, owner); if (!d.on) return false;
  return d.who === 'all' || (await shareIds(env, owner)).includes(viewer);
}
async function vtBinder(env, user) {   // the virtual binder as counts per set, and the slabs
  const out = ownedLike((await env.DB.prepare("SELECT id, data FROM docs WHERE user = ? AND coll = 'vbinder'").bind(user).all()).results);
  const { d: st } = await vtRow(env, user, 'vgame', 'state');
  const ok = st && (+st.era || 0) >= 2;
  const slabs = ok ? (st.slabs || []).filter(s => s && s.cert && s.code).map(s => ({ cert: String(s.cert), set: s.code, num: +s.num, f: s.f || 'R', grade: s.grade ?? 10, v: +s.v || null })) : [];
  return { cards: out, slabs, wallet: ok ? r2(+st.wallet || 0) : 0, raw: ok ? (st.slabs || []) : [] };
}
function ownedLike(rows) {
  const out = {};
  for (const r of rows) { let d; try { d = JSON.parse(r.data); } catch { continue; } if ((+d.era || 0) < 2) continue; const c = (d && d.c) || {}, o = {};
    for (const num in c) { if (!/^\d+$/.test(num)) continue; const fins = c[num] || {}, f = {}; let n = 0;
      for (const k in fins) { const v = Math.max(0, Math.floor(+fins[k] || 0)); if (v) { f[k] = v; n += v; } } if (n) o[num] = f; }
    if (Object.keys(o).length) out[r.id] = o; }
  return out;
}
// cleans one side of an offer {cards: [{set, num, f, n}], slabs: [cert], money}
function vtSide(x) {
  x = x && typeof x === 'object' ? x : {};
  const cards = new Map();
  for (const c of Array.isArray(x.cards) ? x.cards.slice(0, VT_MAX) : []) { const k = `${c && c.set}|${c && +c.num}|${c && c.f}`; if (!TRADE_KEY.test(k)) continue;
    const n = Math.min(99, Math.floor(+c.n || 0)); if (n > 0) cards.set(k, (cards.get(k) || 0) + n); }
  const slabs = [...new Set((Array.isArray(x.slabs) ? x.slabs : []).map(String).filter(s => /^[A-Za-z0-9_-]{1,40}$/.test(s)))].slice(0, VT_MAX);
  const money = Math.max(0, Math.min(10_000_000, r2(+x.money || 0)));
  return { cards: [...cards].map(([k, n]) => { const [, set, num, f] = TRADE_KEY.exec(k); return { set, num: +num, f, n }; }), slabs, money };
}
const vtEmpty = s => !s.cards.length && !s.slabs.length && !s.money;
// what is missing from a binder for one side (empty = has it all)
function vtLacks(b, side) {
  const out = [];
  for (const c of side.cards) if ((((b.cards[c.set] || {})[c.num] || {})[c.f] || 0) < c.n) out.push(`${c.set} #${c.num}`);
  for (const s of side.slabs) if (!b.slabs.some(x => x.cert === s)) out.push('a PSA slab');
  if (side.money > b.wallet + 1e-9) out.push('enough game money');
  return out;
}
async function vtApi(req, env, me, parts) {
  const m = req.method; await vtTable(env);
  if (parts.length === 2 && m === 'GET') return vtList(env, me);
  if (parts.length === 3 && parts[2] === 'me' && m === 'POST') {
    const b = await readBody(req); if (!b) return json({ error: 'bad_json' }, 400);
    const cur = await vtDoc(env, me.id), next = { on: 'on' in b ? b.on === true : cur.on, who: ('who' in b ? b.who : cur.who) === 'all' ? 'all' : 'share' };
    await env.DB.prepare("INSERT INTO docs (user, coll, id, data, updated) VALUES (?, 'trade', 'vlist', ?, ?) ON CONFLICT(user, coll, id) DO UPDATE SET data = excluded.data, updated = excluded.updated").bind(me.id, JSON.stringify(next), Date.now()).run();
    return json({ ok: true, ...next });
  }
  if (parts.length === 3 && parts[2] === 'offers' && m === 'POST') return vtOffer(req, env, me);
  // v101: when any of my offers last changed. An open Trade Counter asks this often, and reads the whole list only when it moves
  if (parts.length === 3 && parts[2] === 'offers' && m === 'GET') { const r = await env.DB.prepare('SELECT MAX(updated) u FROM vtrades WHERE a = ? OR b = ?').bind(me.id, me.id).first(); return json({ u: (r && r.u) || 0 }); }
  if (parts.length === 5 && parts[2] === 'offers' && /^[a-f0-9]{16}$/.test(parts[3]) && m === 'POST' && ['accept', 'decline', 'cancel'].includes(parts[4])) return vtAct(env, me, parts[3], parts[4]);
  return json({ error: 'not_found' }, 404);
}
async function vtOffer(req, env, me) {
  const b = await readBody(req); if (!b) return json({ error: 'bad_json' }, 400);
  const to = toId(b.to); if (!UID.test(to) || to === me.id) return json({ error: 'bad_name' }, 400);
  const u = await userRow(env, to); if (!u || u.role === 'off') return json({ error: 'not_found', detail: 'Nobody signs in with that name.' }, 404);
  if (!(await vtSees(env, me.id, to))) return json({ error: 'not_shared', detail: u.name + ' hasn’t opened their Virtual Collections for trades.' }, 403);
  const give = vtSide(b.give), get = vtSide(b.get), note = String(b.note || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 200);
  if (vtEmpty(give) && vtEmpty(get)) return json({ error: 'empty', detail: 'Pick something to trade.' }, 400);
  if (!give.cards.length && !give.slabs.length && !get.cards.length && !get.slabs.length) return json({ error: 'money_only', detail: 'A trade needs at least one card.' }, 400);
  const mine = await vtBinder(env, me.id), theirs = await vtBinder(env, to);
  const l1 = vtLacks(mine, give); if (l1.length) return json({ error: 'you_lack', detail: 'You don’t have ' + l1.slice(0, 3).join(', ') + '.' }, 400);
  const l2 = vtLacks({ ...theirs, wallet: Infinity }, get); if (l2.length) return json({ error: 'they_lack', detail: u.name + ' doesn’t have ' + l2.slice(0, 3).join(', ') + '.' }, 400);
  const open = await env.DB.prepare("SELECT COUNT(*) n FROM vtrades WHERE a = ? AND status = 'open'").bind(me.id).first();
  if ((open && open.n) >= 20) return json({ error: 'too_many', detail: 'You have 20 offers waiting. Cancel some first.' }, 429);
  const id = [...crypto.getRandomValues(new Uint8Array(8))].map(x => x.toString(16).padStart(2, '0')).join(''), now = Date.now();
  await env.DB.prepare("INSERT INTO vtrades (id, a, b, status, created, updated, give, get, note) VALUES (?, ?, ?, 'open', ?, ?, ?, ?, ?)").bind(id, me.id, to, now, now, JSON.stringify(give), JSON.stringify(get), note).run();
  return json({ ok: true, id });
}
async function vtAct(env, me, id, act) {
  const t = await env.DB.prepare('SELECT * FROM vtrades WHERE id = ?').bind(id).first();
  if (!t || (t.a !== me.id && t.b !== me.id)) return json({ error: 'not_found' }, 404);
  if ((act === 'cancel' && t.a !== me.id) || (act !== 'cancel' && t.b !== me.id)) return json({ error: 'not_found' }, 404);
  const notOpen = () => json({ error: 'not_open', detail: 'That offer isn’t open any more.' }, 409);
  if (act !== 'accept') {
    const done = await env.DB.prepare("UPDATE vtrades SET status = ?, updated = ? WHERE id = ? AND status = 'open'").bind(act === 'decline' ? 'declined' : 'cancelled', Date.now(), id).run();
    return done.meta && done.meta.changes ? json({ ok: true }) : notOpen();
  }
  if (t.status !== 'open') return notOpen();
  // v81: everything moves in one save (src/vtswap.js), so a trade happens completely or not at all
  let r;
  try { r = await vtSwap(env.DB, t, vtSide(JSON.parse(t.give)), vtSide(JSON.parse(t.get))); }
  catch (e) {
    console.error('vtrade', id, e && e.message);
    // the save may have landed with only its answer lost: the offer's own status tells
    const cur = await env.DB.prepare('SELECT status FROM vtrades WHERE id = ?').bind(id).first().catch(() => null);
    if (cur && cur.status === 'done') return json({ ok: true });
    return cur ? json({ error: 'busy', detail: 'The trade didn’t go through and nothing moved. Try again.' }, 503)
      : json({ error: 'busy', detail: 'Couldn’t check whether the trade went through. Reload to see.' }, 503);
  }
  if (r === 'done') return json({ ok: true });
  if (r === 'not_open') return notOpen();
  return json({ error: 'gone', detail: r.lacks === 'a' ? 'They no longer have everything in the offer (cards, slabs or game money).' : 'You no longer have everything they asked for (cards, slabs or game money).' }, 409);
}
async function vtList(env, me) {
  const { results: users } = await env.DB.prepare("SELECT id, name, role FROM users WHERE role != 'off'").all();
  const names = {}; for (const u of users) names[u.id] = cleanName(u.name);
  const mine = await vtBinder(env, me.id), self = await vtDoc(env, me.id), people = [], codes = new Set(Object.keys(mine.cards));
  for (const u of users) { if (u.id === me.id || !(await vtSees(env, me.id, u.id))) continue;
    const b = await vtBinder(env, u.id); for (const s in b.cards) codes.add(s); for (const s of b.slabs) codes.add(s.set);
    people.push({ id: u.id, name: u.name, cards: b.cards, slabs: b.slabs }); }
  const { results: rows } = await env.DB.prepare('SELECT id, a, b, status, created, updated, give, get, note, why FROM vtrades WHERE a = ? OR b = ? ORDER BY updated DESC LIMIT 60').bind(me.id, me.id).all();
  const offers = rows.map(r => { const g = JSON.parse(r.give), w = JSON.parse(r.get); for (const s of [g, w]) for (const c of s.cards) codes.add(c.set);
    return { id: r.id, mine: r.a === me.id, other: names[r.a === me.id ? r.b : r.a] || (r.a === me.id ? r.b : r.a), status: r.status, created: r.created, updated: r.updated, give: g, get: w, note: r.note, why: r.why }; });
  for (const o of offers) for (const side of [o.give, o.get]) side.slabs = side.slabs.map(c => { const all = [...mine.slabs, ...people.flatMap(p => p.slabs)]; return all.find(s => s.cert === c) || { cert: c }; });
  const price = await tradePrices(env, codes), usd = {};
  const addP = cards => { for (const s in cards) for (const n in cards[s]) for (const f in cards[s][n]) { const k = `${s}|${n}|${f}`; if (!(k in usd)) usd[k] = price(s, n, f); } };
  addP(mine.cards); for (const p of people) addP(p.cards);
  for (const o of offers) for (const side of [o.give, o.get]) for (const c of side.cards) { const k = `${c.set}|${c.num}|${c.f}`; if (!(k in usd)) usd[k] = price(c.set, c.num, c.f); }
  return json({ me: { ...self, cards: mine.cards, slabs: mine.slabs, wallet: mine.wallet }, people: people.sort((a, b) => a.name.localeCompare(b.name)), offers, usd });
}

/* ---------------- v33: accounts ---------------- */
// What a member may see of the shared price data: the price history and latest prices of their own cards, sealed products and
// Buy list only, as if they were the only person on the site. The prices table and pxlatest hold everyone's items together, so
// without this a member could tell which sets and cards another person tracks. The admin sees everything, as before.
async function userKeys(env, user) {
  const keys = new Set(), sets = new Set();
  const { results } = await env.DB.prepare("SELECT coll, id, data FROM docs WHERE user = ? AND coll IN ('owned', 'sealed')").bind(user).all();
  for (const r of results) { let d; try { d = JSON.parse(r.data); } catch { continue; }
    if (r.coll === 'sealed') { if (r.id !== '_meta') keys.add('s|' + r.id); continue; }
    sets.add(r.id); const c = (d && d.c) || {};
    for (const num in c) for (const f in (c[num] || {})) if ((+c[num][f] || 0) > 0) keys.add(`c|${r.id}|${num}|${f}`); }
  for (const b of await pxBuys(env, user)) { keys.add(b.k); if (b.set) sets.add(b.set); }
  return { keys, sets };
}
async function pxMine(env, me, out) {
  if (me.role === 'admin') return out;
  const { keys } = await userKeys(env, me.id), items = {};
  for (const k in out.items) if (keys.has(k)) items[k] = out.items[k];
  return { ...out, items, rows: undefined };
}
async function sharedView(env, me, coll, docs) {
  if (coll === 'pxlog') return docs.map(d => ({ id: d.id, data: { day: d.data.day, at: d.data.at, first: d.data.first, runs: d.data.runs, left: d.data.left, fails: d.data.fails ? 1 : 0 } }));
  const { sets } = await userKeys(env, me.id);
  return docs.filter(d => sets.has(d.id));
}

// passphrases are stored like PASS_HASH: pbkdf2$<iterations>$<salt b64>$<hash b64> (100,000 rounds: the Workers limit)
async function hashPass(pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iter = 100000;
  const key = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256);
  return `pbkdf2$${iter}$${b64(salt)}$${b64(bits)}`;
}
const passOk = p => typeof p === 'string' && p.length >= 12 && p.length <= 200;   // v63 (audit 3): new passphrases need 12 or more characters; older shorter ones still sign in
async function readBody(req) { try { const b = await req.json(); return b && typeof b === 'object' && !Array.isArray(b) ? b : null; } catch { return null; } }
async function usersReady(env) {
  try { await env.DB.prepare('SELECT 1 FROM users LIMIT 1').first(); return true; } catch { return false; }
}
// anyone: change your own passphrase (the current one is asked for). Every other session of yours ends; this one gets a new cookie.
async function changeOwnPass(req, env, me) {
  const b = await readBody(req); if (!b) return json({ error: 'bad_json' }, 400);
  if (!passOk(b.next)) return json({ error: 'weak', detail: 'Use at least 12 characters.' }, 400);
  const u = await userRow(env, me.id); const stored = u && (u.pass_hash || (u.id === ADMIN_ID ? env.PASS_HASH : ''));
  if (!stored || !(await checkPass(String(b.current || ''), stored))) return json({ error: 'wrong_current' }, 403);
  if (!(await usersReady(env))) return json({ error: 'not_ready' }, 503);
  const now = Date.now();
  await env.DB.prepare('UPDATE users SET pass_hash = ?, since = ? WHERE id = ?').bind(await hashPass(b.next), now, me.id).run();
  ucache.delete(me.id);
  return new Response(JSON.stringify({ ok: true }), { headers: await signInHeaders(env, me.id, now + 1, null, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }) });
}
// a member: delete your own account and everything in it, for good. Asks for the passphrase and the sign-in name typed out.
async function deleteMe(req, env, me) {
  if (me.id === ADMIN_ID || me.role !== 'member') return json({ error: 'admin', detail: 'The admin account runs the site, so it can’t be deleted here.' }, 403);
  const b = await readBody(req); if (!b) return json({ error: 'bad_json' }, 400);
  if (toId(b.name) !== me.id) return json({ error: 'wrong_name' }, 400);
  const u = await env.DB.prepare('SELECT pass_hash, role FROM users WHERE id = ?').bind(me.id).first();
  if (!u || u.role !== 'member' || !(await checkPass(String(b.current || ''), u.pass_hash))) return json({ error: 'wrong_current' }, 403);
  await wipe(env, me.id); ucache.delete(me.id);
  return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Set-Cookie': cookie('', 0) } });
}
// a new account starts empty: a page still open on a deleted account can write for up to 30 s more (ucache), so a name used again is
// cleared first; `since` = now, so a sign-in left on a device of the earlier person doesn't open the new account
async function newMember(env, id, name, hash, now) {
  if (id === ADMIN_ID) throw new Error('taken');
  await env.DB.prepare("INSERT INTO users (id, name, pass_hash, role, created, since) VALUES (?, ?, ?, 'member', ?, ?)").bind(id, name, hash, now, now).run();   // throws if the name is taken, so nobody else's rows are touched
  await wipe(env, id, false);
}
// The admin: list people, add a person, set a new passphrase, turn access off or on, and see a summary of anyone's data.
// Read-only towards the data itself: nothing here changes another person's cards or game.
async function adminApi(req, env, parts, me) {
  const m = req.method;
  if (!(await usersReady(env))) return json({ error: 'not_ready' }, 503);
  if (parts[2] === 'invites') return invitesApi(req, env, parts, me);
  if (parts[2] === 'users' && parts.length === 3 && m === 'GET') {
    const { results } = await env.DB.prepare('SELECT id, name, role, created, since FROM users ORDER BY created').all();
    const { results: n } = await env.DB.prepare('SELECT user, coll, COUNT(*) n FROM docs GROUP BY user, coll').all();
    const counts = {}; for (const r of n) (counts[r.user] || (counts[r.user] = {}))[r.coll] = r.n;
    return json({ users: results.map(u => ({ ...u, name: cleanName(u.name), counts: counts[u.id] || {} })) });
  }
  if (parts[2] === 'users' && parts.length === 3 && m === 'POST') {
    const b = await readBody(req); if (!b) return json({ error: 'bad_json' }, 400);
    const name = String(b.name || '').trim().slice(0, 40), id = toId(name);
    if (!name || !UID.test(id) || !NAME_OK(name)) return json({ error: 'bad_name', detail: 'Use a name of 2 to 24 letters or numbers that starts with a letter.' }, 400);
    if (id === '_shared') return json({ error: 'bad_name' }, 400);
    if (!passOk(b.pass)) return json({ error: 'weak', detail: 'Use at least 12 characters.' }, 400);
    if (id === ADMIN_ID || await env.DB.prepare('SELECT 1 FROM users WHERE id = ?').bind(id).first()) return json({ error: 'taken', detail: 'Someone already signs in with that name.' }, 409);
    await newMember(env, id, name, await hashPass(b.pass), Date.now());
    ucache.delete(id); await welcomeWallet(env, id);
    return json({ ok: true, id, name });
  }
  const id = parts[3];
  if (parts[2] === 'users' && parts.length === 5 && UID.test(id || '') && m === 'POST') {
    const u = await env.DB.prepare('SELECT id, role FROM users WHERE id = ?').bind(id).first(); if (!u) return json({ error: 'not_found' }, 404);
    const b = await readBody(req) || {};
    if (parts[4] === 'pass') {
      if (!passOk(b.pass)) return json({ error: 'weak', detail: 'Use at least 12 characters.' }, 400);
      await env.DB.prepare('UPDATE users SET pass_hash = ?, since = ? WHERE id = ?').bind(await hashPass(b.pass), Date.now(), id).run();
    } else if (parts[4] === 'access') {
      if (id === me.id) return json({ error: 'self', detail: 'You can’t turn off your own access.' }, 400);
      await env.DB.prepare('UPDATE users SET role = ?, since = ? WHERE id = ?').bind(b.on ? 'member' : 'off', Date.now(), id).run();
    } else return json({ error: 'not_found' }, 404);
    ucache.delete(id);
    return json({ ok: true });
  }
  if (parts[2] === 'users' && parts.length === 5 && UID.test(id || '') && parts[4] === 'summary' && m === 'GET') {
    const { results } = await env.DB.prepare("SELECT coll, id, data FROM docs WHERE user = ? AND coll IN ('owned', 'buylist', 'sealed', 'vbinder', 'vgame')").bind(id).all();
    const sum = { sets: 0, cards: 0, buylist: 0, sealed: 0, vcards: 0, wallet: null, opened: null, bySet: {} };
    for (const r of results) { let d; try { d = JSON.parse(r.data); } catch { continue; }
      if (r.coll === 'owned' || r.coll === 'vbinder') { let n = 0; for (const num in (d.c || {})) for (const f in d.c[num]) n += +d.c[num][f] || 0;
        if (r.coll === 'owned') { if (n) { sum.sets++; sum.cards += n; sum.bySet[r.id] = n; } } else sum.vcards += n; }
      else if (r.coll === 'buylist') { if (!d.got) sum.buylist++; }
      else if (r.coll === 'sealed') { if (r.id !== '_meta') sum.sealed += +d.qty || 1; }
      else if (r.coll === 'vgame' && r.id === 'state') { sum.wallet = d.wallet ?? null; sum.opened = d.opened ?? null; } }
    return json(sum);
  }
  return json({ error: 'not_found' }, 404);
}
