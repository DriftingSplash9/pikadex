/* Packs page start-up (after core.js and packs.js): load everything, the pack sprites, then hand the shop its helpers. */
// v32.1: sprites.json (2.4 MB) is no longer fetched on every Packs visit. It holds the two glowing drawings beside the
// opening table (shown only on wide screens, see .chalk in app.css) and drawn art under cards that have no scan, so it is
// fetched the first time an opening starts on a wide screen or the 3D viewer opens. Phones never download it.
let sprAsked = false;
function wantSprites(){ if (sprAsked) return; sprAsked = true;
  fetch('sprites.json').then(r => r.ok ? r.json() : null).then(j => { if (!j) return; SPR = j; if (op) opChalk(op.el); if (!op && view.name === 'view') render(); }).catch(() => {}); }
function wantChalk(){ if (matchMedia('(min-width:1200px) and (min-height:560px)').matches && !OP_LITE()) wantSprites(); }
addEventListener('hashchange', () => { if (view.name === 'view') wantSprites(); });
start();
if (/^#(view$|card-)/.test(location.hash)) wantSprites();
// v20: the Pack game shop (public/shop.js) runs outside this function, so it gets what it needs here
window.PPB = {get vstate(){ return vstate; }, get vstateLoaded(){ return vstateLoaded; }, get view(){ return view; }, get op(){ return op; }, get SETS(){ return SETS; }, get db(){ return db; },
  money, esc, sfx, sparks, toast, today, saveVState, showOpening, closeOpening, addMorePacks, addToVB, vbIsNew, drawSlots, fpPool, fpItem, fpKind,
  finsOf, cardOf, realArtUrl, renderGame, fp, RM, dexBar, PK_BALL, FP_BANDS, slotSpec,
  get ORDER(){ return ORDER; }, prefs, savePrefs, owned, eraOf, errLog, gameSet, storeOffers, storeLine, storeList};
