// v35 Play each other: public/battle.js (the Battle page's rules engine) also runs inside the Worker, which keeps online matches.
// This file is imported before it and gives it the few browser things it touches at start-up, all inert. With PPB_SERVER set it
// never draws, never waits and never stores anything; src/duel.js reaches it through window.PPBBattle.online.
const noop = () => {};
const doc = { addEventListener: noop, querySelector: () => null, querySelectorAll: () => [], readyState: 'complete', hidden: true, createElement: () => ({}) };
const store = { getItem: () => null, setItem: noop, removeItem: noop };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const PPB = {
  view: { name: 'server' }, SETS: {}, ORDER: [], prefs: {}, owned: {}, savePrefs: noop, errLog: noop, eraOf: () => '',
  esc, money: n => '$' + (+n || 0).toFixed(2), cardOf: () => null, realArtUrl: () => '', RM: true,
};
globalThis.window = { PPB, PPB_SERVER: true, addEventListener: noop };
if (!globalThis.document) globalThis.document = doc;
if (!globalThis.localStorage) globalThis.localStorage = store;
