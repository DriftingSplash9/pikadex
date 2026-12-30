/* Binder page only (after core.js, compare.js and collection.js). The set screens themselves are in core.js, so the Packs page can open a card in
   the 3D viewer and show a set as a virtual binder. This page loads no pack game, shop or Battle code. */
// v31: the drawn card sprites (sprites.json, 2.4 MB) are only for the 3D viewer's cards that have no scan, so the Binder page
// fetches them the first time the viewer opens instead of on every load.
let sprAsked = false;
function wantSprites(){ if (sprAsked) return; sprAsked = true;
  fetch('sprites.json').then(r => r.ok ? r.json() : null).then(j => { if (!j) return; SPR = j; if (view.name === 'view') render(); }).catch(() => {}); }
addEventListener('hashchange', () => { if (view.name === 'view') wantSprites(); });
start();
try { if (sessionStorage.getItem('ppb-open-rankings')){ sessionStorage.removeItem('ppb-open-rankings'); setTimeout(openRankings, 0); } } catch {}   // Store rankings, pressed on the Packs or Battle page (v157)
if (/^#(view$|card-)/.test(location.hash)) wantSprites();
