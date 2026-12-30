// v107 "Play each other" on the Battle page: messages and new challenges show by themselves. The page's own code, with a pretend page and server.
//   node tools/test/lobby-check.mjs [folder of an older copy, to see it fail there]
// Exits 1 on any failure.
import path from 'node:path'; import {pathToFileURL} from 'node:url';
const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(import.meta.dirname, '../..'), at = f => import(pathToFileURL(path.join(ROOT, f)));
const on = {}, box = {innerHTML: ''}, btn = {disabled: false, dataset: {}}, inp = {id: 'bt-dto', value: '', blur(){}}, nop = () => {};
const doc = globalThis.document = {hidden: false, activeElement: inp, readyState: 'complete', addEventListener: (t, f) => (on[t] ||= []).push(f), querySelector: q => q.includes('duel-new') ? btn : null, querySelectorAll: () => [], createElement: () => ({}), getElementById: id => id === 'bt-dto' ? inp : id === 'bt-dlive' ? box : null};
const timers = []; const realST = setTimeout; globalThis.setTimeout = (f, ms, ...a) => ms >= 4000 ? timers.push({f, ms}) : realST(f, ms, ...a); globalThis.clearTimeout = nop;
let items = [], post = () => ({s: 200, j: {oppName: 'Misty'}}), calls = [];
globalThis.fetch = async (url, o = {}) => { calls.push(`${o.method} ${url}`); const r = o.method === 'POST' ? post(url, JSON.parse(o.body)) : {s: 200, j: {items}}; return {status: r.s, ok: r.s === 200, json: async () => r.j}; };
await at('src/battle-env.js'); globalThis.window.PPB.view.name = 'battle'; await at('public/battle.js');
const T = globalThis.window.PPBBattle._test, L = T.lobby; let bad = 0; const check = (c, m, x) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', m, c ? '' : JSON.stringify(x || '').slice(0, 300)); };
T.bt.mode = 'full'; T.bt.full = {type: 'Fire', list: [{key: 'T|1', s: {cat: 'Pokemon', name: 'A', stage: 'Basic', types: ['Fire'], attacks: []}}], energy: ['Fire']}; T.bt.g = null; L.list = [];
const tap = a => L.lobbyTap(a, btn), wake = async () => { for (const f of on.visibilitychange || []) f(); await new Promise(r => realST(r, 20)); }, tick = async () => { const l = timers.splice(0); for (const t of l) await t.f(); await new Promise(r => realST(r, 20)); };
// the name box stays selected, as on an iPhone
inp.value = 'Nobody'; post = () => ({s: 404, j: {detail: 'Nobody here signs in with that name.'}}); await tap('duel-new');
check(/Nobody here signs in/.test(box.innerHTML), 'a challenge that failed says why, with the name box still selected', box.innerHTML); check(!btn.disabled, 'the button can be pressed again'); check(inp.value === 'Nobody', 'the name stays to be corrected');
await tick(); check(/Nobody here signs in/.test(box.innerHTML) && /Nobody here signs in/.test(L.err), 'the reason stays when the list looks again by itself');
inp.value = 'Misty'; post = () => { items = [{id: 'a1', mine: true, mode: 'full', oppName: 'Misty', status: 'open'}]; return {s: 200, j: {oppName: 'Misty'}}; }; await tap('duel-new');
check(/Challenge sent to Misty/.test(box.innerHTML) && !/Nobody here/.test(box.innerHTML), 'a sent challenge says so', box.innerHTML); check(/Waiting for <b>Misty/.test(box.innerHTML), 'and is listed'); check(inp.value === '', 'the name box is emptied');
// a new challenge arrives while the page is open
items = [{id: 'b2', mine: false, mode: 'full', oppName: 'Brock', status: 'open'}]; await tick(); check(/Brock<\/b> challenges you/.test(box.innerHTML), 'a new challenge shows by itself', box.innerHTML);
// the page goes to the background, the timer fires there, then the person comes back
doc.hidden = true; items = [{id: 'c3', mine: false, mode: 'learn', oppName: 'Gary', status: 'open'}]; await tick(); check(timers.length > 0, 'in the background it keeps waiting'); calls = [];
doc.hidden = false; await wake(); check(calls.includes('GET /api/duels') && /Gary<\/b> challenges you/.test(box.innerHTML), 'coming back shows the new challenge at once', calls);
// both set up at once: the refused move is sent again, once
const view = (phase, id = 'm1') => ({id, seq: 9, status: 'play', view: {stats: {}, g: {phase, turn: 0, who: null, log: [], R: {full: true}, need: null, pick: null, over: null, rev: {ev: [], first: 0}, ...Object.fromEntries(['me', 'ai'].map(w => [w, {active: null, bench: [], hand: [], deck: [], prizes: [], discard: [], ready: false}]))}}});
const play = async (phase, answers) => { L.sending = false; L.show(view(phase)); calls = []; post = () => answers.shift() || {s: 500, j: {}}; await L.send({t: 'ready'}); await new Promise(r => realST(r, 20)); return calls.filter(c => c.startsWith('POST')).length; };
try { check(await play('setup', [{s: 409, j: view('setup')}, {s: 200, j: view('play')}]) === 2, 'setting up: sent again after the other side moved'); check(await play('setup', [{s: 409, j: view('setup')}, {s: 409, j: view('setup')}, {s: 200, j: view('setup')}]) === 2, 'only once more'); check(await play('play', [{s: 409, j: view('play')}, {s: 200, j: view('play')}]) === 1, 'in the match itself it is never sent again'); } catch (e) { check(false, 'set up at once: ' + e.message, e.stack); }
console.log(bad ? `${bad} failed` : 'lobby-check: all passed'); process.exit(bad ? 1 : 0);
