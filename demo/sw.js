// The demo's service worker: the real Worker (src/worker.js) running in the visitor's own browser, on a made-up collection.
// Nothing is sent anywhere. The database is SQLite in memory, saved to this browser's cache storage after a change.
import './shims.js';
import initSqlJs from 'sql.js/dist/sql-wasm-browser.js';
import worker from '../src/worker.js';
import schema from '../schema.sql';
import { D1, DemoResponse } from './shims.js';
import { cardSvg, boxSvg } from './art.js';
import { seed } from './seed.js';

const SEED = 'seed-1', STORE = 'pikadex-demo', DBKEY = '/__demo/db', JARKEY = '/__demo/jar';   // change SEED to start everyone afresh
const PASS = 'demo';
let state = null, jar = {}, dirty = false;
const asset = async p => { const r = await self.fetch(p); if (!r.ok) throw new Error(p + ' ' + r.status); return r; };
const store = () => self.caches.open(STORE);
const b64 = u => btoa(String.fromCharCode(...u));

async function passHash() {
  const salt = crypto.getRandomValues(new Uint8Array(16)), key = await crypto.subtle.importKey('raw', new TextEncoder().encode(PASS), 'PBKDF2', false, ['deriveBits']);
  return `pbkdf2$1000$${b64(salt)}$${b64(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 1000 }, key, 256)))}`;
}
async function start(fresh) {
  const SQL = await initSqlJs({ wasmBinary: await (await asset('/sql-wasm.wasm')).arrayBuffer() });
  const c = await store(), old = fresh ? null : await c.match(DBKEY), saved = old && old.headers.get('X-Seed') === SEED ? await old.arrayBuffer() : null;
  const db = new SQL.Database(saved ? new Uint8Array(saved) : undefined), DB = new D1(db, () => { dirty = true; });
  // SESSION_KEY only signs this browser's own demo cookie
  const env = { DB, SESSION_KEY: 'demo-only', PASS_HASH: '', ASSETS: { fetch: r => { const u = new URL(r.url || r); return self.fetch(u.pathname + u.search); } },
    AI: { run: async () => { throw new Error('Reading cards from a photo is not part of the demo.'); } } };
  state = { db, env };
  if (saved) { const j = await c.match(JARKEY); jar = j ? await j.json() : {}; return state; }
  db.exec(schema); await seed(DB, (await (await asset('/sets.json')).json()).sets, await passHash());
  jar = {}; await signIn('owner'); await save(); return state;
}
let ready = null;
const up = () => ready || (ready = start().catch(e => { ready = null; throw e; }));
async function save() {
  dirty = false; const c = await store();
  await c.put(DBKEY, new self.Response(state.db.export(), { headers: { 'X-Seed': SEED } })); await c.put(JARKEY, new self.Response(JSON.stringify(jar)));
}
let saving = null;
const saveSoon = () => saving || (saving = new Promise(r => setTimeout(r, 400)).then(save).finally(() => { saving = null; }));

// one request through the Worker, with the cookies this file keeps for it (a page can't hand a service worker its cookies)
async function run(url, { method = 'GET', headers = [], body } = {}, wait = () => {}) {
  const h = new self.Headers(headers), ck = Object.entries(jar).map(([k, v]) => k + '=' + v).join('; '); if (ck) h.set('Cookie', ck); h.set('CF-Connecting-IP', '127.0.0.1');
  const ct = h.get('Content-Type'), req = new self.Request(url, { method, body, headers: ct ? { 'Content-Type': ct } : {} });   // formData() reads the type from the request itself
  Object.defineProperty(req, 'headers', { value: h });
  const res = await worker.fetch(req, state.env, { waitUntil: wait });
  for (const c of res.cookies || []) { const [, k, v, rest] = c.match(/^([^=]+)=([^;]*)(.*)$/); if (!v || /Max-Age=0\b/.test(rest)) delete jar[k]; else jar[k] = v; dirty = true; }
  return res;
}
async function signIn(u) {
  jar = {};
  return run(self.location.origin + '/login', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ u, p: PASS }) });
}

/* ---------- pictures ---------- */
let facts = null;
const getFacts = () => facts || (facts = Promise.all(['/sets.json', '/cardtypes.json', '/catalog.json'].map(p => asset(p).then(r => r.json()))).then(([s, t, c]) => ({ sets: s.sets, types: t.sets, cat: new Map(c.sets.map(x => [x.id, x])) })).catch(e => { facts = null; throw e; }));
async function picture(p) {
  let m = p.match(/^\/art\/([^/]+)\/(\d+)$/), out = null;
  if (m) { const { sets, types } = await getFacts(), s = sets[m[1]], c = s && s.cards.find(x => x.num === +m[2]); out = cardSvg({ name: c ? c.name : 'Card ' + m[2], num: m[2], total: s && s.printed, set: s ? s.name : m[1], type: ((types[m[1]] || {}).t || {})[m[2]] }); }
  else if ((m = p.match(/^\/timg\/(.+)\/([^/]+)\/(?:low|high)\.\w+$/))) { const x = (await getFacts()).cat.get(decodeURIComponent(m[1]).split('/').pop()), c = x && x.c.find(y => y.split('|')[0] === m[2]); out = cardSvg({ name: c ? c.split('|')[1] : 'Card ' + m[2], num: m[2], total: x && x.p, set: x ? x.n : '', type: '' }); }
  else if ((m = p.match(/^\/limg\/\w+\/\w+?_0*(\d+)_/))) out = cardSvg({ name: 'Energy', num: m[1], set: 'Basic Energy', type: 'GRWLPFDMYNC'[(+m[1] - 1) % 8] });
  else if (/^\/api\/(pcimg|tcgimg)$/.test(p)) out = boxSvg(p);
  return out && new self.Response(out, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'private, max-age=86400' } });
}

/* ---------- the galaxy map and older sets: TCGdex's lists, answered from the app's own catalogue (public/catalog.json) ---------- */
const ERA = { Base: 'base', Gym: 'gym', Neo: 'neo', 'Legendary Collection': 'lc', 'E-Card': 'ecard', EX: 'ex', POP: 'pop', 'Trainer kits': 'tk', 'Diamond & Pearl': 'dp', Platinum: 'pl', 'HeartGold & SoulSilver': 'hgss', 'Call of Legends': 'col',
  'Black & White': 'bw', "McDonald's Collection": 'mc', XY: 'xy', 'Sun & Moon': 'sm', 'Sword & Shield': 'swsh', 'Scarlet & Violet': 'sv', 'Mega Evolution': 'me', Miscellaneous: 'misc' };
async function tcgdex(p, q) {
  const m = p.match(/^\/tcg\/(en|ja)\/(series|sets|cards)(?:\/([^/]+))?$/); if (!m) return null;
  const sets = m[1] === 'en' ? [...(await getFacts()).cat.values()] : [], id = m[3] && decodeURIComponent(m[3]);
  const brief = s => ({ id: s.id, name: s.n, cardCount: { total: s.t, official: s.p } }), series = e => { const L = sets.filter(s => s.e === e); return { id: ERA[e], name: e, releaseDate: L.map(s => s.d).sort()[0], sets: L.map(brief) }; };
  const cards = s => s.c.map(c => { const [n, name] = c.split('|'); return { id: s.id + '-' + n, localId: n, name, image: `https://assets.tcgdex.net/en/demo/${s.id}/${n}` }; });
  let j = null;
  if (m[2] === 'series') j = id ? (e => e && series(e))(Object.keys(ERA).find(e => ERA[e] === id)) : [...new Set(sets.map(s => s.e))].filter(e => ERA[e]).map(e => ({ id: ERA[e], name: e }));
  else if (m[2] === 'sets') { const s = sets.find(x => x.id === id); if (s) j = { ...brief(s), releaseDate: s.d, cards: cards(s) }; }
  else if (!id) { const n = (q.get('name') || '').toLowerCase(); j = n.length < 2 ? [] : sets.flatMap(cards).filter(c => c.name.toLowerCase().includes(n)).slice(0, 200); }
  return new self.Response(JSON.stringify(j || { error: 'not_found' }), { status: j ? 200 : 404, headers: { 'Content-Type': 'application/json' } });
}

/* ---------- requests ---------- */
async function answer(ev) {
  const r = ev.request, url = new URL(r.url), p = url.pathname;
  if (/^\/(demo-ui\.js|favicon\.ico)$/.test(p)) return self.fetch(r);
  if (r.method === 'GET') { const own = await picture(p) || await tcgdex(p, url.searchParams); if (own) return own; }
  await up();
  if (p === '/__demo/as' && r.method === 'POST') { await signIn(url.searchParams.get('u')); await save(); return new self.Response('ok'); }
  if (p === '/__demo/reset' && r.method === 'POST') { state = null; ready = start(true); await ready; return new self.Response('ok'); }
  if (p === '/api/read') return new self.Response('{"error":"demo","detail":"Reading cards from a photo needs the AI model, so it is not part of the demo."}', { status: 503, headers: { 'Content-Type': 'application/json' } });
  const body = r.method === 'GET' || r.method === 'HEAD' ? undefined : await r.arrayBuffer();
  let res = await run(r.url, { method: r.method, headers: r.headers, body }, x => ev.waitUntil(x));
  if (dirty) ev.waitUntil(saveSoon());
  if (/text\/html/.test(res.headers.get('Content-Type') || '')) { const t = await res.text(); res = new DemoResponse(t.replace(/<\/body>(?![\s\S]*<\/body>)/, '<script src="/demo-ui.js"></script></body>'), res); }
  return res;
}
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', ev => ev.waitUntil(self.clients.claim()));
self.addEventListener('fetch', ev => {
  if (new URL(ev.request.url).origin !== self.location.origin) return;
  ev.respondWith(answer(ev).catch(e => { console.error('demo', e && e.stack || e); return new self.Response('The demo hit a problem: ' + (e && e.message || e), { status: 500 }); }));
});
