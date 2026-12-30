/* built by tools/pages/build.mjs from pages/battle-boot.js: edit those, not this file. Runs after /p/core.js. */
/* ===== pages/battle-boot.js ===== */
/* Battle page start-up (after core.js). public/battle.js reaches the page through window.PPB, so it gets only what it reads. */
start();
window.PPB = {get view(){ return view; }, get SETS(){ return SETS; }, get ORDER(){ return ORDER; }, prefs, savePrefs, owned,
  vb, get slabs(){ return vstate.slabs || []; }, get cardsReady(){ return ownedReady && vbLoaded && vstateLoaded; },   // v100: the virtual binder can make decks too
  eraOf, errLog, esc, money, cardOf, realArtUrl, RM};
