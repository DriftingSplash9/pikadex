// Stand-ins for the Cloudflare parts the Worker uses, so src/worker.js runs unchanged inside a browser's service worker:
// D1 (over SQLite compiled to WebAssembly), HTMLRewriter, caches.default, Response with Set-Cookie, and outside fetches.
// demo/build.mjs points the Worker's own `fetch`, `caches` and `Response` at the __demo* names below; this file uses the browser's through `self`.

/* ---------- D1 over sql.js ---------- */
const arg = v => v === true ? 1 : v === false ? 0 : v instanceof ArrayBuffer ? new Uint8Array(v) : v;
class Statement {
  constructor(d1, sql, args = []) { this.d1 = d1; this.sql = sql; this.args = args; }
  bind(...a) { if (a.includes(undefined)) throw new Error('D1_TYPE_ERROR: Type \'undefined\' not supported'); return new Statement(this.d1, this.sql, a.map(arg)); }
  now() {
    let st;
    try {
      st = this.d1.db.prepare(this.sql); st.bind(this.args);
      const results = []; while (st.step()) results.push(st.getAsObject());
      const changes = /^\s*(select|with)\b/i.test(this.sql) ? 0 : this.d1.db.getRowsModified();
      if (changes || /^\s*(create|drop|alter)\b/i.test(this.sql)) this.d1.changed();
      return { results, success: true, meta: { changes } };
    } catch (e) { throw new Error('D1_ERROR: ' + (e && e.message || e)); } finally { if (st) st.free(); }
  }
  async all() { return this.now(); }
  async run() { return this.now(); }
  async raw() { return this.now().results.map(Object.values); }
  async first(col) { const r = this.now().results[0]; return r == null ? null : col ? r[col] ?? null : r; }
}
export class D1 {
  constructor(db, changed) { this.db = db; this.changed = changed; }
  prepare(sql) { return new Statement(this, sql); }
  // one transaction, as on D1: all of it lands, or none of it does
  async batch(list) {
    this.db.run('BEGIN');
    try { const out = list.map(s => s.now()); this.db.run('COMMIT'); return out; } catch (e) { this.db.run('ROLLBACK'); throw e; }
  }
  async exec(sql) { this.db.exec(sql); this.changed(); return { count: 1 }; }
}

/* ---------- Response: browsers drop Set-Cookie from a Response, so it is kept beside it for the cookie jar in sw.js ---------- */
export class DemoResponse extends self.Response {
  constructor(body, init) {
    super(body, init);
    const h = init && init.headers;
    this.cookies = init instanceof DemoResponse ? [...init.cookies] : h instanceof self.Headers ? h.getSetCookie() : h && h['Set-Cookie'] ? [h['Set-Cookie']] : [];
    const append = this.headers.append.bind(this.headers);
    this.headers.append = (k, v) => /^set-cookie$/i.test(k) ? void this.cookies.push(v) : append(k, v);
  }
}

/* ---------- HTMLRewriter: only what the Worker asks of it (an attribute on every <script>, a tag at the top of <head>) ---------- */
class HTMLRewriterShim {
  constructor() { this.on_ = []; }
  on(tag, h) { this.on_.push([tag, h]); return this; }
  rewrite(html) {
    for (const [tag, h] of this.on_) {
      let done = false;
      html = html.replace(tag === 'script' ? /<script\b([^>]*)>([\s\S]*?)<\/script>/gi : new RegExp(`<${tag}\\b([^>]*)>`, 'gi'), (m, attrs, inner) => {
        if (tag !== 'script' && done) return m; done = true;
        let after = ''; const set = [];
        h.element({ setAttribute: (k, v) => set.push(` ${k}="${String(v).replace(/"/g, '&quot;')}"`), prepend: s => { after = s + after; } });
        return `<${tag}${attrs}${set.join('')}>${after}` + (tag === 'script' ? `${inner}</script>` : '');
      });
    }
    return html;
  }
  transform(res) {
    const me = this;
    const body = new ReadableStream({ async start(c) { try { c.enqueue(new TextEncoder().encode(me.rewrite(await res.text()))); c.close(); } catch (e) { c.error(e); } } });
    return new DemoResponse(body, res);
  }
}

/* ---------- caches.default: in memory, forgets when told to by max-age ---------- */
const kept = new Map(), urlOf = k => typeof k === 'string' ? k : k.url;
const cacheShim = { default: {
  async match(k) { const e = kept.get(urlOf(k)); if (!e) return undefined; if (e.until < Date.now()) { kept.delete(urlOf(k)); return undefined; } return new DemoResponse(e.body.slice(0), { status: e.status, headers: e.headers }); },
  async put(k, r) {
    const age = +((r.headers.get('Cache-Control') || '').match(/max-age=(\d+)/) || [])[1] || 0;
    kept.set(urlOf(k), { body: await r.arrayBuffer(), status: r.status, headers: [...r.headers], until: Date.now() + age * 1000 });
    if (kept.size > 300) kept.delete(kept.keys().next().value);
  },
  async delete(k) { return kept.delete(urlOf(k)); },
} };

/* ---------- the outside world: the demo never calls another site ---------- */
const noFetch = async () => new DemoResponse('{"error":"not_in_the_demo"}', { status: 503, headers: { 'Content-Type': 'application/json' } });

self.HTMLRewriter = HTMLRewriterShim;
self.__demoResponse = DemoResponse; self.__demoCaches = cacheShim; self.__demoFetch = noFetch;
