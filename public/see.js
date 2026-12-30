/* v48: Menu → 👓 Easy to see. Loaded first on every page, before anything is drawn, so a setting never flashes.
   - Text size A / A+ / A++: sets --ts on <html> to 1, 1.15 or 1.3. Every reading-size font in the CSS is calc(Npx*var(--ts))
     (tools/a11y/scale-fonts.mjs writes them and its --check keeps new ones in line). Pages without app.css (account, trade,
     prices, compare) are zoomed instead.
   - Plain background: no lake photo (not even downloaded), panels nearly solid, no frosted blur. Lighter for phones too.
   - Still screen: no looping or sliding animations, like the device's own "reduce motion" setting.
   - Moving scenery (v79, review E4): the lake's glints, birds and drift, and the gold cards' pulse. Off on phones until switched on.
   Plain background and Still screen start on by themselves when the device asks for less transparency, more contrast or less
   motion; a tap here then wins. Saved per person on this device (localStorage ppb-see, with the u.<id>. prefix for others). */
(() => {
  const D = document.documentElement;
  const u = (window.PPB_ME || {}).id, KEY = (u && u !== 'owner' ? 'u.' + u + '.' : '') + 'ppb-see';
  const mq = q => { try { return matchMedia(q).matches; } catch { return false; } };
  let s; try { s = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { s = {}; }
  const SIZES = [1, 1.15, 1.3];
  const ts = () => SIZES.includes(+s.ts) ? +s.ts : 1;
  const solid = () => typeof s.solid === 'boolean' ? s.solid : (mq('(prefers-reduced-transparency: reduce)') || mq('(prefers-contrast: more)'));
  const still = () => typeof s.still === 'boolean' ? s.still : mq('(prefers-reduced-motion: reduce)');
  const phone = mq('(pointer: coarse)') && Math.min(screen.width, screen.height) < 820;
  const calm = () => still() || !(typeof s.move === 'boolean' ? s.move : !phone);
  // v53: html.lite on phones. The 3D viewer screen, the
  // Multiverse and Price history are left out there (pages/core.js LITE), and the card viewer shows the card flat.
  D.classList.toggle('lite', phone);
  const ownCss = () => D.hasAttribute('data-page');   // the three built pages (Binder, Packs, Battle) carry app.css
  // v91: Smoked glass carries light text by day and by night.
  // data-sky picks the lake photo; the light colours are left for Plain background, which has no photo behind it.
  function theme(){
    let p; try { p = JSON.parse(localStorage.getItem((KEY.slice(0, -7)) + 'ppb-prefs') || '{}') || {}; } catch { p = {}; }
    const night = p.theme === 'dark' || (p.theme !== 'light' && mq('(prefers-color-scheme: dark)'));
    D.dataset.sky = night ? 'night' : 'day'; D.dataset.theme = night || !solid() ? 'dark' : 'light';
  }
  window.PPB_theme = theme;
  function apply(){
    theme();
    D.style.setProperty('--ts', String(ts()));
    D.classList.toggle('see-big', ts() > 1); D.classList.toggle('see-solid', solid()); D.classList.toggle('see-still', still()); D.classList.toggle('see-calm', calm());
    if (!ownCss()) D.style.zoom = ts() > 1 ? String(ts()) : '';
    for (const b of document.querySelectorAll('[data-ts]')) b.setAttribute('aria-pressed', String(+b.dataset.ts === ts()));
    for (const b of document.querySelectorAll('[data-see]')){ const on = b.dataset.see === 'solid' ? solid() : b.dataset.see === 'move' ? !calm() : still();
      b.setAttribute('aria-pressed', String(on)); const v = b.querySelector('.v'); if (v) v.textContent = on ? 'on' : 'off'; }
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} };
  window.PPB_still = still;   // scripts ask this instead of the device setting alone
  window.PPB_calm = calm;     // the scenery asks this one
  apply();
  document.addEventListener('DOMContentLoaded', apply);
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-ts],[data-see]'); if (!t) return;
    if (t.dataset.ts) s.ts = +t.dataset.ts; else if (t.dataset.see === 'solid') s.solid = !solid(); else if (t.dataset.see === 'move'){ s.move = calm(); if (s.move) s.still = false; } else s.still = !still();
    save(); apply();
    // the layout of fixed-size pieces (the 3D viewer, the Battle mat, the coin) is measured on resize: let them measure again
    try { dispatchEvent(new Event('resize')); } catch {}
  });
  // the "still" CSS for pages without app.css
  if (!ownCss()){ const st = document.createElement('style'); st.textContent = 'html.see-still *,html.see-still *::before,html.see-still *::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}'; (document.head || D).appendChild(st); }
  // v63 (audit 10): the site's CSP no longer allows inline script (only scripts carrying the page's nonce), so a picture can't say
  // onerror="..." any more. It says what to do in data-err instead, and these listeners (capture, so they see every <img>) do it:
  // hide = keep its space but hide it; none = take it out of the layout; rm = remove it; alt = try data-alt (or data-hi) once, then
  // remove; swap = put a <tag class> from data-swap in its place, with data-txt (or the picture's alt) as text. data-ok: add class
  // ok once it loads. A form with data-nosubmit never submits (it was onsubmit="return false").
  document.addEventListener('error', e => {
    const t = e.target; if (!t || t.tagName !== 'IMG' || !t.dataset || !t.dataset.err) return;
    const k = t.dataset.err;
    if (k === 'hide') t.style.visibility = 'hidden';
    else if (k === 'none') t.style.display = 'none';
    else if (k === 'rm') t.remove();
    else if (k === 'alt'){ const a = t.dataset.alt || t.dataset.hi; if (a && t.getAttribute('src') !== a) t.src = a; else t.remove(); }
    else if (k === 'swap'){ const [tag, cls] = (t.dataset.swap || 'span.').split('.'); const el = document.createElement(tag || 'span'); el.className = cls || '';
      el.textContent = 'txt' in t.dataset ? t.dataset.txt : (t.alt || ''); t.replaceWith(el); }
  }, true);
  document.addEventListener('load', e => { const t = e.target; if (t && t.tagName === 'IMG' && t.dataset && 'ok' in t.dataset) t.classList.add('ok'); }, true);
  document.addEventListener('submit', e => { const f = e.target; if (f && f.hasAttribute && f.hasAttribute('data-nosubmit')) e.preventDefault(); }, true);
})();
