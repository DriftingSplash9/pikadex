// v98: matches against a person are saved once each, with their mistakes, and what keeps coming back shows on the Battle page.
//   node tools/test/review-check.mjs
await import(new URL('../../src/battle-env.js', import.meta.url));
await import(new URL('../../public/battle.js', import.meta.url));
const T = globalThis.window.PPBBattle._test, P = globalThis.window.PPB; let ok = 0, bad = 0;
const is = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } };
const match = (id, ks, w = 'ai') => ({id, R: {full: true, win: 6}, online: true, turn: 9, myType: 'Fire', aiType: 'Water', over: {winner: w, why: 'prizes'}, rev: {first: 2, ev: ks.map((k, t) => ({k, t: t + 1, name: 'X'}))}, me: {prizes: [1], pts: 0}, ai: {prizes: [], pts: 0}});
const set = l => { P.prefs.btResults = l; P.prefs.btOnDone = []; };
set([]); T.saveResult(match('m1', ['noen', 'noatk']), {id: 'm1', l: 'online', n: 'Ann', d: 50}); T.saveResult(match('m1', ['noen']), {id: 'm1', l: 'online', n: 'Ann', d: 60});
is(P.prefs.btResults.length === 1, 'the same match opened twice is saved once');
is(P.prefs.btResults[0].rv.x.noen.length === 1 && P.prefs.btResults[0].n === 'Ann' && P.prefs.btResults[0].w === 'ai', 'its mistakes, name and result are kept');
T.saveResult(match('m2', []), {id: 'm2', l: 'online', n: 'Ann', d: 10}); is(P.prefs.btResults.map(r => r.id).join() === 'm1,m2', 'an older match opened later goes in by its date');
is(T.habitHtml() === '', 'two matches are too few for a habit');
for (let i = 3; i < 6; i++) T.saveResult(match('m' + i, ['noen']), {id: 'm' + i, l: 'online', n: 'Ann', d: 50 + i});
is(/Keeps coming back/.test(T.habitHtml()) && /4 of your last 5/.test(T.habitHtml()), 'four of five matches with a skipped Energy show as a habit: ' + T.habitHtml());
is(!/without attacking/.test(T.habitHtml()), 'a mistake made once does not');
for (let i = 6; i < 11; i++) T.saveResult(match('m' + i, [], 'me'), {id: 'm' + i, l: 'online', n: 'Ann', d: 50 + i});
is(/Fixed/.test(T.habitHtml()), 'five clean matches in a row show it as fixed'); is(T.resultsHtml().includes('vs Ann'), 'the list names the person');
for (let i = 11; i < 90; i++) T.saveResult(match('m' + i, []), {id: 'm' + i, l: 'online', n: 'Ann', d: 50 + i});
is(P.prefs.btResults.length === 60 && P.prefs.btResults[20].rv.ev === undefined && P.prefs.btResults[3].rv.ev, 'the list stays small');
console.log(`review-check: ${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
