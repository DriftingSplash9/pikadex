/* v46 real-store prices.

   Each store runs on Shopify, which publishes a public product list (/collections/<x>/products.json) with the price and whether
   it is in stock. Once a day (cron every 2 minutes 17:00-19:58 UTC, before the card price job) the Worker reads those lists, a page or two a run so
   one run stays small on the free plan (10 ms of CPU), and keeps the sealed Pokémon items in D1 docs, user '_shared', coll
   'stores', one doc per store. The pages ask POST /api/stores/match with product names and get the matching offers back.
   Nothing here ever buys or signs in: it reads the same list a shopper's browser can read, once a day, with a User-Agent that
   says what it is. Small shops with no online listings can't be read this way. */

export const STORE_CRON = '*/2 17-19 * * *';   // must match wrangler.jsonc
// v62: 7 more small Canadian shops the
// brief tracks. Six are Shopify; L'Atelier TCG isn't, but publishes the same /products.json list (its product pages are /en/product/<handle>/).
export const STORES = [
  // Example shops. Put real ones here: any store on Shopify publishes the same /products.json list.
  { id: 'north', name: 'Example Cards North', city: 'Anytown', base: 'https://north.example.com', cur: 'CAD', feeds: ['/collections/pokemon'] },
  { id: 'south', name: 'Example Cards South', city: 'Anytown', base: 'https://south.example.com', cur: 'USD', feeds: ['/collections/pokemon-sealed'] },
];
const BY_ID = Object.fromEntries(STORES.map(s => [s.id, s]));
const UA = 'Mozilla/5.0 (compatible; pika-pika-binder/1.0; personal price check, once a day)';
const LIM = 100, RUN_BYTES = 300_000, RUN_REQS = 4;   // a page of 100 products is 60-450 KB: a run stops once it has read 300 KB
const up = "INSERT INTO docs (user, coll, id, data, updated) VALUES ('_shared', 'stores', ?, ?, ?) ON CONFLICT(user, coll, id) DO UPDATE SET data = excluded.data, updated = excluded.updated";
const getDoc = async (env, id) => { const r = await env.DB.prepare("SELECT data FROM docs WHERE user = '_shared' AND coll = 'stores' AND id = ?").bind(id).first(); try { return r ? JSON.parse(r.data) : null; } catch { return null; } };
const putDoc = (env, id, d) => env.DB.prepare(up).bind(id, JSON.stringify(d), Date.now());

/* ---------- reading a title: kind of product, language, set, words ---------- */
const ACC = /\b(sleeves?|portfolio|deck ?box|playmat|plush|figurine|puzzle|toploaders?|card savers?|stand|acrylic|magnetic|empty|breaks?|live break|spots?|mystery|repack|lot|keychain|model kit|pins?|blind box|storage|album|dice|coin only|art cards?|proxy|custom|graded|psa|bgs|cgc|slab)\b/;
export function norm(s) {
  return ' ' + String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/pok[eé]mon go/g, ' pkmngo ').replace(/pok[eé]mon center|\bpc\b/g, ' pcx ').replace(/elite trainer box(es)?/g, ' etb ')
    .replace(/build\s*(&|and|n)\s*battle/g, ' bnb ').replace(/ultra[\s-]*premium collection/g, ' upc ').replace(/&/g, ' and ')
    .replace(/booster display( box)?/g, ' booster box ').replace(/\bthree\b|\btri\b/g, '3').replace(/(\d)\s*-\s*pack/g, '$1 pack')
    .replace(/single pack/g, '1 pack').replace(/ (\d) ?pk /g, ' $1 pack ').replace(/ figure collections /g, ' figure collection ').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ') + ' ';
}
// v62: words on a generic blister listing that don't name a promo
const GENERIC = new Set(['random', 'randomly', 'promo', 'limit', 'person', 'chosen', 'design', 'assorted']);
const has = (n, w) => n.includes(' ' + w + ' ');
export function kindOf(n) {
  const coll = has(n, 'collection');
  if (!coll && ACC.test(n)) return null;
  // v62: an accessory sold on its own and named after a collection ("... Super-Premium Collection - Sleeves (65 Sleeves)", "... - Playmat")
  if (/ (sleeves|playmat|deck box|portfolio) /.test(n)) return null;
  // v62: "(Random Promo)", "(Random Art)", "(Random Design)", "(Randomly Chosen)" are ordinary sealed products; any other "random" (a random pack) is junk
  if (!coll && / random /.test(n) && !/ random(ly)? (promo|art|arts|artwork|design|chosen) /.test(n)) return null;
  if (/ (binder|figure) /.test(n) && !coll) return null;
  const isCase = has(n, 'case') && !/ (display|deck|carrying|storage) case /.test(n);
  const base = (() => {
    if (has(n, 'etb') && has(n, 'pcx')) return 'pcetb';
    if (/ etb plus /.test(n)) return 'etbplus';
    if (has(n, 'etb')) return 'etb';
    if (has(n, 'bnb')) return / display /.test(n) ? 'bnbdisp' : / stadium /.test(n) ? 'bnbst' : 'bnb';
    if (/ half booster box /.test(n)) return 'halfbox';
    if (/ booster box | display box /.test(n)) return 'box';
    if (/ art bundle /.test(n)) return has(n, 'sleeved') ? 'artbundles' : 'artbundle';
    if (/ booster bundle /.test(n)) return 'bundle';
    if (/ 3 (pack|booster) blister | 3 pack /.test(n)) return 'blister3';
    if (has(n, 'checklane')) return has(n, 'premium') ? 'pchecklane' : 'checklane';
    if (has(n, 'blister')) return 'blister1';
    if (/ mini tins? /.test(n)) return 'minitin';
    if (/ tins? /.test(n)) return 'tin';
    if (has(n, 'upc')) return 'upc';
    if (/ super premium collection /.test(n)) return 'spc';
    if (/ figure collection /.test(n)) return 'figcoll';
    if (/ poster collection /.test(n)) return 'poster';
    if (/ binder collection /.test(n)) return 'bindercoll';
    if (/ premium collection /.test(n)) return 'premium';
    if (/ surprise box /.test(n)) return 'surprise';
    if (coll) return 'coll';
    if (/ sleeved (booster|pack)/.test(n)) return 'sleeved';
    if (/ booster( pack)? | booster packs /.test(n)) return isCase ? 'sleeved' : 'pack';
    if (/ deck /.test(n)) return 'deck';
    return null;
  })();
  if (!base) return null;
  // a promo card sold on its own ("Wobbuffet (203) - Destined Rivals Elite Trainer Box Promo") is a single, not the box
  if (has(n, 'promo') && /^(etb|pcetb|etbplus|box|halfbox|bundle|pack|sleeved|upc)$/.test(base)) return null;
  return isCase && base !== 'case' ? 'case:' + base : base;
}
export function langOf(n) {
  if (/ (japanese|japan|jp|jpn) /.test(n)) return 'jp';
  if (/ (chinese|simplified|traditional|cn|s chinese|t chinese) /.test(n)) return 'cn';
  if (/ korean| kr /.test(n)) return 'kr';
  if (/ (french|francais|fr|version francaise) /.test(n)) return 'fr';
  if (/ (german|deutsch|spanish|espanol|italian|italiano|portuguese|thai|indonesian) /.test(n)) return 'xx';
  return 'en';
}
const ERA = ['mega evolution', 'scarlet and violet', 'sword and shield', 'sun and moon', 'xy', 'black and white'];
const ALIAS = { 'scarlet and violet 151': '151', 'collect 151': '151', 'pokemon go': 'pkmngo', 'pkmngo': 'pkmngo' };
const STOP = new Set(('pokemon tcg trading card cards game the of a an and with new sealed english en exclusive target walmart costco gamestop set '
  + 'booster boosters box boxes bundle etb pcx pack packs blister display case tin tins mini collection premium upc super bnb sleeved art checklane half plus '
  + 'surprise figure poster binder deck stadium japanese japan jp jpn chinese simplified cn korean french fr version in stock preorder pre order '
  + 'mega evolution scarlet violet sword shield sun moon xy sv swsh me sm bw').split(' '));
// the set a normalised title names: the longest known set name in it, an era name ("Mega Evolution") only if there's nothing else
export function setOf(n, names) {
  let best = null, era = null;
  for (const s of names) if (n.includes(' ' + s + ' ')) { if (ERA.includes(s)) { if (!era || s.length > era.length) era = s; } else if (!best || s.length > best.length) best = s; }
  const r = best || era; return r ? (ALIAS[r] || r) : null;
}
// the words that must match: what's left after the set, the kind of product, set codes, numbers and filler are taken out
export function wordsOf(n, set, names) {
  let s = n; for (const x of names) if ((ALIAS[x] || x) === set) s = s.split(' ' + x + ' ').join(' ');
  return [...new Set(s.trim().split(' ').filter(w => w && !STOP.has(w) && !/^\d+$/.test(w) && !/^[a-z]{1,4}\d+[a-z]?$/.test(w) && !/^\d+(st|nd|rd|th)$/.test(w)))];
}
// a product name the pages send: parentheses that only say "Target Exclusive", a language or a pack count are not words to match
export function queryOf(name, names, type) {
  const raw = String(name || ''), lg = langOf(norm(raw + ' ' + (type || '')));
  const clean = raw.replace(/\(([^)]*)\)/g, (m, x) => /exclusive|japanese|chinese|korean|packs?|simplified|\d/i.test(x) ? ' ' : ' ' + x + ' ');
  const n = norm(clean), n2 = norm(clean + ' ' + (type || ''));
  const set = setOf(n, names), kind = kindOf(n2) || kindOf(n);
  return { kind, lg, set, words: wordsOf(n, set, names) };
}

/* ---------- the daily read (cron) ---------- */
const day = () => new Date().toISOString().slice(0, 10);
const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function stRun(env) {
  const today = day();
  let run = await getDoc(env, '_run');
  if (!run || run.day !== today) run = { day: today, q: STORES.flatMap(s => s.feeds.map(f => [s.id, f, 1])), got: {}, errs: [], started: new Date().toISOString() };
  if (!run.q.length) return { day: today, done: true };
  let bytes = 0, reqs = 0; const w = [], log = [];
  while (run.q.length && reqs < RUN_REQS && bytes < RUN_BYTES) {
    const [sid, feed, page, tries = 0] = run.q.shift(), st = BY_ID[sid]; if (!st) continue;
    if (reqs) await sleep(1200);
    reqs++;
    const url = `${st.base}${feed}/products.json?limit=${LIM}&page=${page}`;
    let list = null;
    try { const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, cf: { cacheTtl: 3600 } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const text = await r.text(); bytes += text.length; list = JSON.parse(text).products;
      if (!Array.isArray(list)) throw new Error('no products list'); }
    catch (e) { const msg = `${sid} ${feed || '/'} p${page}: ${e && e.message || e}`; log.push(msg);
      // tried again on the next run (2 minutes on), once; a store that says "slow down" (429) stops this run's reading
      if (tries < 1) run.q.push([sid, feed, page, tries + 1]); else (run.bad || (run.bad = {}))[sid] = msg;
      if (!run.q.some(x => x[0] === sid)) delete run.got[sid];
      break; }
    const got = run.got[sid] || (run.got[sid] = []);
    for (const p of list) for (const v of p.variants || []) {
      const t = (p.title + (v.title && v.title !== 'Default Title' ? ' – ' + v.title : '')).slice(0, 160);
      if (/single/i.test(p.product_type || '')) continue;
      const n = norm(t + ' ' + (p.product_type || '')); if (/ \d{1,3} \d{2,3} /.test(norm(p.title).replace(/ \d{1,3} (pack|packs|booster|boosters|box|boxes) /g, ' '))) continue;  // a card number (12/159): a single
      if (!/ (pokemon|pkmngo|pcx) /.test(n) && !/pok/i.test((p.vendor || '') + ' ' + (p.tags || []).join(' ') + ' ' + feed)) continue;
      if (!kindOf(norm(t))) continue;
      const price = +v.price; if (!(price > 1.5)) continue;   // some stores park sold-out items at $1.00
      const pre = /pre-?\s?orders?|precommande|pr[eé]-commande/i.test(t + ' ' + (p.tags || []).join(' ')) ? 1 : 0;
      if (got.some(x => x.t === t && x.p === price)) continue;
      got.push({ t, p: price, a: v.available ? 1 : 0, h: p.handle + (p.variants.length > 1 ? '?variant=' + v.id : ''), ...(pre ? { pre } : {}) });
    }
    if (list.length >= LIM) run.q.unshift([sid, feed, page + 1]);
    // a store is finished when none of its pages are left: its doc is replaced, unless a page failed twice (then yesterday's stays)
    if (!run.q.some(x => x[0] === sid)) {
      if (!(run.bad && run.bad[sid])) w.push(putDoc(env, sid, { day: today, at: new Date().toISOString(), n: got.length, items: got }));
      delete run.got[sid];
    }
  }
  run.errs = [...(run.errs || []), ...log].slice(-12); run.at = new Date().toISOString();
  if (!run.q.length) run.finished = run.at;
  w.push(putDoc(env, '_run', run));
  await env.DB.batch(w);
  if (w.length > 1) memoDrop();
  return { day: today, reqs, bytes, left: run.q.length, errs: log };
}

/* ---------- matching (for the pages and the watchlist) ---------- */
let IDX = null, IDX_AT = 0;
const memoDrop = () => { IDX = null; };
async function setNames(env, origin) {
  const S = new Set(ERA);
  try { const j = await (await env.ASSETS.fetch(new Request(origin + '/store.json'))).json();
    for (const p of j.products || []) { const s = norm(String(p.set).replace(/ \((JP|CN)\)$/, '')).trim(); if (s) S.add(s); } } catch {}
  for (const a of Object.keys(ALIAS)) S.add(a);
  return [...S];
}
async function index(env, origin) {
  if (IDX && Date.now() - IDX_AT < 15 * 60e3) return IDX;
  const names = await setNames(env, origin);
  const { results } = await env.DB.prepare("SELECT id, data FROM docs WHERE user = '_shared' AND coll = 'stores'").all();
  const by = new Map(), info = [];
  let run = null;
  for (const r of results) {
    let d; try { d = JSON.parse(r.data); } catch { continue; }
    if (r.id === '_run') { run = d; continue; }
    const st = BY_ID[r.id]; if (!st) continue;
    info.push({ id: st.id, name: st.name, city: st.city, cur: st.cur, base: st.base, day: d.day, n: d.n });
    for (const x of d.items || []) {
      const n = norm(x.t), kind = kindOf(n); if (!kind) continue;
      const lg = langOf(n), set = setOf(n, names), toks = new Set(n.trim().split(' '));
      const k = kind + '|' + lg + '|' + (set || '');
      (by.get(k) || by.set(k, []).get(k)).push({ s: st.id, t: x.t, p: x.p, a: x.a, pre: x.pre || 0, h: x.h, toks, day: d.day });
    }
  }
  IDX = { names, by, info: STORES.map(s => info.find(i => i.id === s.id) || { id: s.id, name: s.name, city: s.city, cur: s.cur, base: s.base, day: null, n: 0 }), run };
  IDX_AT = Date.now();
  return IDX;
}
// every offer for one product name, cheapest in stock first; prices in the store's currency plus US$ and CA$ at the day's rate
export function offersFor(I, name, type, fx) {
  const q = queryOf(name, I.names, type);
  if (!q.kind || !q.set && q.words.length < 2) return { q, offers: [] };
  const list = I.by.get(q.kind + '|' + q.lg + '|' + (q.set || '')) || [];
  // v62: a blister sold as "3-Pack Blister" or "(Random Promo)" names no promo, so it fits any promo version of that blister;
  // a listing that names a different promo still doesn't match
  const blister = /^(blister1|blister3|checklane|pchecklane)$/.test(q.kind || '');
  const generic = o => blister && wordsOf(norm(o.t), setOf(norm(o.t), I.names), I.names).every(w => q.words.includes(w) || GENERIC.has(w));
  const offers = list.filter(o => q.words.every(w => o.toks.has(w)) || generic(o)).map(o => {
    const st = BY_ID[o.s], usd = st.cur === 'USD' ? o.p : fx ? +(o.p / fx).toFixed(2) : null, cad = st.cur === 'CAD' ? o.p : fx ? +(o.p * fx).toFixed(2) : null;
    return { store: st.name, sid: st.id, city: st.city, cur: st.cur, price: o.p, usd, cad, inStock: !!o.a, pre: !!o.pre, title: o.t, url: st.base + (st.path || '/products/') + o.h, day: o.day };
    // v62: in stock first, then Canadian stores before US ones (US prices leave out shipping and duty), then cheapest
  }).sort((a, b) => (b.inStock - a.inStock) || ((a.cur === 'USD') - (b.cur === 'USD')) || ((a.usd ?? 1e9) - (b.usd ?? 1e9)));
  return { q, offers };
}
export async function stApi(req, env, url, parts, fx) {
  const I = await index(env, url.origin);
  if (parts.length === 2 && req.method === 'GET') return { stores: I.info, run: I.run && { day: I.run.day, finished: I.run.finished || null, left: (I.run.q || []).length, errs: I.run.errs || [] }, fx };
  if (parts[2] === 'match' && parts.length === 3 && req.method === 'POST') {
    let b; try { b = await req.json(); } catch { return { error: 'bad_json', status: 400 }; }
    const items = Array.isArray(b && b.items) ? b.items.slice(0, 400) : null; if (!items) return { error: 'bad_items', status: 400 };
    const out = {};
    for (const it of items) { if (!it || typeof it.id !== 'string' || it.id.length > 80) continue;
      const { offers } = offersFor(I, String(it.name || '').slice(0, 200), String(it.type || '').slice(0, 60), fx);
      if (offers.length) out[it.id] = offers.slice(0, +b.max > 0 ? Math.min(+b.max, 25) : 3).concat([]).map((o, i, a) => i ? o : { ...o, count: offers.length }); }
    return { offers: out, fx, stores: I.info.map(s => ({ id: s.id, name: s.name, day: s.day })) };
  }
  return { error: 'not_found', status: 404 };
}
// v46: the watchlist's cheapest in-stock store offer for an entry (by its name and kind), in CA$, for the page and the daily brief
const WL_TYPE = { booster_box: 'booster box', etb: 'elite trainer box', pack: 'booster pack', case: 'case' };
export async function wlStoreBest(env, origin, entries, fx) {
  if (!entries.some(e => e.kind !== 'card' && e.name)) return {};
  const I = await index(env, origin), out = {};
  for (const e of entries) { if (e.kind === 'card' || !e.name) continue;
    const t = WL_TYPE[e.kind] && !kindOf(norm(e.name)) ? WL_TYPE[e.kind] : '';
    const o = offersFor(I, e.name, t, fx).offers.find(x => x.inStock);
    if (o) out[e.id] = { store: o.store, cad: o.cad, usd: o.usd, cur: o.cur, price: o.price, url: o.url, pre: o.pre, day: o.day, title: o.title }; }
  return out;
}
