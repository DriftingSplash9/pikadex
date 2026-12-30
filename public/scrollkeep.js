/* v39 Keep your place.
   Every page of the binder loads its cards after it opens, so the browser's own "put me back" runs too early and lands at the top.
   This file remembers how far down you were, in the history entry itself (history.state.ppbY) and, as a spare, per address in
   sessionStorage. When you go back or forward to an entry, or reload it, it scrolls there again once the page has grown tall
   enough, holds it there while the page finishes drawing, and gives up if you scroll or tap yourself, or after 8 seconds. A new page you open still starts at the top.
   Loaded by every page: app, /packs, /battle (tools/pages/build.mjs adds it) and the standalone pages (trade, compare, account). */
(() => {
  'use strict';
  if (window.PPB_scroll) return;
  try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch {}
  const KEY = () => location.pathname + (location.hash || '');
  const SK = 'ppb-scroll-1';
  const mem = () => { try { return JSON.parse(sessionStorage.getItem(SK) || '{}') || {}; } catch { return {}; } };
  let timer = 0, busy = 0, wantMem = false;
  function save(key){
    if (busy || key !== KEY()) return;   // the page moved on since this scroll; don't write its place onto the new one
    const y = Math.max(0, Math.round(scrollY));
    try { if (!history.state || history.state.ppbY !== y) history.replaceState({...(history.state || {}), ppbY: y}, ''); } catch {}
    try { const m = mem(); m[key] = y; const ks = Object.keys(m); if (ks.length > 80) delete m[ks[0]]; sessionStorage.setItem(SK, JSON.stringify(m)); } catch {}
  }
  addEventListener('scroll', () => { if (busy) return; const k = KEY(); clearTimeout(timer); timer = setTimeout(() => save(k), 250); }, {passive: true});
  // a tap that opens something saves first, so the place is kept even if you tap straight after scrolling
  addEventListener('pointerdown', () => { clearTimeout(timer); save(KEY()); }, {capture: true, passive: true});
  addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { clearTimeout(timer); save(KEY()); } }, {capture: true});
  addEventListener('pagehide', () => { clearTimeout(timer); save(KEY()); });

  // scroll to y once the page is tall enough; stop if the person scrolls, taps or types
  let run = 0;
  function restore(y){
    const me = ++run; if (!(y > 0)) return;
    const t0 = performance.now(), stop = () => { if (run === me) { run++; busy = 0; } off(); };
    const off = () => { removeEventListener('wheel', stop); removeEventListener('touchstart', stop); removeEventListener('keydown', stop); removeEventListener('pointerdown', stop); };
    addEventListener('wheel', stop, {passive: true}); addEventListener('touchstart', stop, {passive: true}); addEventListener('keydown', stop); addEventListener('pointerdown', stop, {passive: true});
    busy = 1; let calm = 0, lastH = 0;
    // keep putting it back while the page is still being drawn (a redraw can shorten it for a moment, which drops you to the top);
    // done once the page height has stayed the same for 1.5 s with you in place, or after 8 s
    const tick = () => {
      if (run !== me) return;
      const now = performance.now(), h = (document.scrollingElement || document.documentElement).scrollHeight, max = h - innerHeight;
      if (h !== lastH) { lastH = h; calm = now; }
      if (max >= y - 2 && Math.abs(scrollY - y) > 2) { scrollTo(0, y); calm = now; }
      const there = Math.abs(scrollY - y) <= 2;
      if ((there && now - calm > 1500) || now - t0 > 8000) { if (!there && max > 0) scrollTo(0, Math.min(y, max)); busy = 0; run++; off(); return; }
      setTimeout(tick, 50);   // a timer, not requestAnimationFrame: a page that just loaded may not draw frames yet
    };
    setTimeout(tick, 0);
  }
  const target = () => { const s = history.state; if (s && typeof s.ppbY === 'number') return s.ppbY; if (wantMem) return mem()[KEY()] || 0; return 0; };
  // back or forward between hash pages (popstate), and the binder's own Back button when it has no history to go back to (backTo)
  addEventListener('popstate', () => { clearTimeout(timer); const y = target(); wantMem = false; if (y) restore(y); });
  addEventListener('hashchange', () => { clearTimeout(timer); if (wantMem) { wantMem = false; const y = mem()[KEY()] || 0; if (y) setTimeout(() => restore(y), 0); } });
  // a page that loaded (back from another page, or a reload) at an entry that had a place
  const nav = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {};
  if (nav.type === 'back_forward' || nav.type === 'reload') { const y = target(); if (y) restore(y); }
  // v63: HTML is no-cache (not no-store), so Back may bring a page back from the back-forward cache exactly as it was, scroll included.
  // The three main pages fetch their data again themselves (core.js sets PPB_live); a standalone page (trade, compare, account) reloads
  // instead, so it never shows old offers or a signed-out session, and the code above puts it back in place.
  addEventListener('pageshow', e => { if (e.persisted && !window.PPB_live) { save(KEY()); location.reload(); } });
  // which page of ours this tab showed before this one (the site sends no referrer, so it's kept here; a new tab starts empty)
  let cameFrom = ''; try { cameFrom = sessionStorage.getItem('ppb-from') || ''; } catch {}
  addEventListener('pagehide', () => { try { sessionStorage.setItem('ppb-from', location.pathname); } catch {} });
  // the ← on a standalone page (Trade Counter, Compare, Account) goes back the way you came, so you land in your place again,
  // instead of opening the binder fresh at the top; with no page of ours behind it, it opens its link as before
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a.back'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    if (cameFrom && cameFrom !== location.pathname && history.length > 1) { e.preventDefault(); history.back(); }
  });
  window.PPB_scroll = {backTo(){ wantMem = true; }, restore};
})();
