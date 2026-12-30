/* ripfx.js, v169. The Packs page only: Battle keeps fx.js's sounds.
   - Sounds: recordings of real foil and real cards, and a real kalimba for the good pulls, in one file (public/rip/sounds.mp3, cut by
     tools/ripparoo/sounds.py). No coins, reels, bells that run upwards or anything else from a casino, and none may be added.
   - Music: two calm, cheerful loops (docs/music.md), with their own button. Fetched only when they are about to play.
   - RIP.hue(code): the colour of a set, for the background.
   They replace fx.js's sounds by name, so packs.js and shop.js call sfx.<name>() as before. */
(() => {
'use strict';
const F = window.PPBFX, P = window.PPB; if (!F || !P) return;
const prefs = P.prefs, V = 1, EDGE = .5, rnd = Math.random;

/* ---------- the sound file ---------- */
const CLIPS = {rustle1: [0.25, 0.75], rustle2: [1.08, 0.8], tear1: [1.96, 0.75], tear2: [2.79, 0.62], out1: [3.49, 0.42], out2: [3.99, 0.5], slide1: [4.57, 0.26], slide2: [4.91, 0.26], slide3: [5.25, 0.28], slide4: [5.61, 0.26], slide5: [5.95, 0.3], flip1: [6.33, 0.24], flip2: [6.65, 0.26], flip3: [6.99, 0.26], fan: [7.33, 0.56], square: [7.97, 0.5], foil: [8.55, 0.9], kalimba: [9.53, 1.7], glock: [11.31, 1.6]};
let buf = null, off = 0, getting = null, a = null, bus = null, room = null;
const decode = (b, ch, sr) => { let d = null; try { const O = window.OfflineAudioContext || window.webkitOfflineAudioContext; d = new O(ch, 1, sr); } catch { d = F.unlock(); }
  return new Promise((y, x) => { const q = d.decodeAudioData(b, y, x); if (q && q.catch) q.catch(x); }); };
const get = f => fetch(`/rip/${f}?v=${V}`).then(r => { if (!r.ok) throw new Error('sound ' + r.status); return r.arrayBuffer(); });
function load(){ return buf ? Promise.resolve() : getting || (getting = get('sounds.mp3').then(b => decode(b, 1, 44100)).then(b => {
  // the click at 0.1 s: an mp3 decoder may put a little silence in front
  const d = b.getChannelData(0); let i = 0; const n = Math.floor(b.sampleRate * .24); let top = 0; for (let k = 0; k < n; k++) if (Math.abs(d[k]) > top){ top = Math.abs(d[k]); i = k; }
  off = top > .2 ? i / b.sampleRate - .1 : 0; buf = b; }).catch(() => { getting = null; })); }
function wire(ac){ a = ac; bus = ac.createGain(); bus.gain.value = 1.1; const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = .004; comp.release.value = .2;
  bus.connect(comp); comp.connect(ac.destination);
  // a small, soft room for the notes only: foil and cards stay close and dry
  const n = Math.floor(ac.sampleRate * 1.3), ir = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++){ const d = ir.getChannelData(c); let s = 0; for (let i = 0; i < n; i++){ const t = i / ac.sampleRate; s += .3 * (rnd() * 2 - 1 - s); d[i] = t < .012 ? 0 : s * Math.exp(-t * 4.2); } }
  room = ac.createConvolver(); room.buffer = ir; const g = ac.createGain(); g.gain.value = .5; room.connect(g); g.connect(bus); }
// one clip: t seconds from now, rate = speed and pitch, lp = low-pass in Hz
function clip(name, {t = 0, rate = 1, vol = 1, pan = 0, lp = 0, wet = false} = {}){ if (!buf) return; const [at, len] = CLIPS[name], s = a.createBufferSource(), g = a.createGain(); let end = g; s.buffer = buf; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g);
  if (lp){ const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; end.connect(f); end = f; }
  if (pan && a.createStereoPanner){ const p = a.createStereoPanner(); p.pan.value = pan; end.connect(p); end = p; }
  end.connect(bus); if (wet) end.connect(room); s.start(a.currentTime + t, Math.max(0, at + off), len); }
const last = {}, one = (base, n) => { let k; do { k = 1 + Math.floor(rnd() * n); } while (n > 1 && k === last[base]); last[base] = k; return base + k; }; // never the same take twice in a row
const near = (x, by) => x * (1 + (rnd() * 2 - 1) * by), side = w => (rnd() * 2 - 1) * w;
// notes on the kalimba (recorded at G5). A chord is touched all at once, as one soft strum, never a run up the scale
const N = {C4: .3337, G4: .5, B4: .63, C5: .6674, D5: .7492, E5: .8409, G5: 1, B5: 1.26, D6: 1.498}, note = (n, t, vol, pan) => clip('kalimba', {t, rate: N[n], vol, pan, wet: true});
const chord = (ns, t, vol) => ns.forEach((n, i) => note(n, t + i * .016, vol * near(1, .08), (i / Math.max(1, ns.length - 1) - .5) * .5));
// a warm, quiet hum under the big ones
function warmth(fs, t, dur, vol){ const n = a.currentTime + t, f = a.createBiquadFilter(), g = a.createGain(); f.type = 'lowpass'; f.frequency.value = 900; g.gain.setValueAtTime(0, n); g.gain.linearRampToValueAtTime(vol, n + dur * .3); g.gain.linearRampToValueAtTime(0, n + dur); f.connect(g); g.connect(bus); g.connect(room);
  for (const hz of fs) for (const c of [-5, 5]){ const o = a.createOscillator(), v = a.createGain(); o.type = 'triangle'; o.frequency.value = hz; o.detune.value = c; v.gain.value = .5 / fs.length; o.connect(v); v.connect(f); o.start(n); o.stop(n + dur + .05); } }
const S = {
  rustle(){ clip(one('rustle', 2), {rate: near(1, .05), vol: .9, pan: side(.2)}); },
  tear(){ const k = one('tear', 2); clip(k, {rate: near(1, .04), vol: .8}); clip('foil', {t: .3, vol: .5, pan: side(.4)}); },
  pop(){ clip(one('out', 2), {rate: near(1, .05), vol: .95}); },                       // the cards come out of the wrapper
  deal(){ clip(one('slide', 5), {rate: near(1, .07), vol: .8, pan: side(.25)}); },
  flip(){ clip(one('flip', 3), {rate: near(1, .07), vol: .85, pan: side(.2)}); },
  hit(){ chord(['D5', 'G5'], .03, .8); },                                              // a good pull: one soft chime
  big(){ clip('fan', {vol: .4}); chord(['G4', 'B4', 'D5', 'G5'], .06, .6); warmth([196, 246.94, 293.66], .05, 1.9, .07); },
  ultra(){ clip('fan', {vol: .5}); chord(['C4', 'G4', 'C5', 'E5'], .05, .6); chord(['G4', 'B4', 'D5', 'G5', 'B5'], .62, .62); warmth([130.81, 196, 261.63, 329.63], 0, .95, .07); warmth([98, 196, 246.94, 293.66], .6, 2.8, .09);
    clip('glock', {t: .66, vol: .16, pan: .2, wet: true}); clip('foil', {t: .7, vol: .3, pan: -.3}); },
  done(){ clip('square', {vol: .75}); note('G4', .32, .35, 0); },                       // the pile is squared up
  twinkle(){ clip('foil', {vol: .55, rate: near(1.1, .08), pan: side(.4)}); },          // light moving over the foil
  click(){ clip(one('flip', 3), {rate: near(.62, .05), vol: .6, lp: 1400}); },
  chime(){ [['G5', 0], ['D5', .55], ['B4', 1.15]].forEach(([n, t]) => note(n, t, .5, side(.3))); },
};
const say = {}; for (const k of Object.keys(S)) say[k] = () => { const ac = F.unlock(); if (!ac) return; if (a !== ac) wire(ac); if (!buf){ load(); return; } duck(); S[k](); };
Object.assign(F.sfx, say); const warm0 = F.warm; F.warm = () => { load(); if (warm0) warm0(); };

/* ---------- the music ---------- */
const TUNES = {stroll: {len: 130.169501, vol: .3}, sunny: {len: 60.631587, vol: .29}};
let ogg = (() => { try { return localStorage.getItem('btNoOgg') !== '1' && !!new Audio().canPlayType('audio/ogg; codecs=opus'); } catch { return false; } })(), tune = '', bed = '', mg = null, touched = false;
const saver = () => typeof prefs.btSaver === 'boolean' ? prefs.btSaver : !!(navigator.connection && navigator.connection.saveData);
const isOn = () => !prefs.mute && (typeof prefs.ripMusic === 'boolean' ? prefs.ripMusic : !saver()); // with Data saver on it waits until it is asked for
const here = () => !!P.op || ['game', 'shop'].includes(P.view.name), wanted = () => touched && isOn() && here() && !document.hidden;
const dec = b => decode(b, 2, 24000), tuneBuf = n => { const t = TUNES[n]; return t.p || (t.p = (ogg ? get(n + '.ogg').then(b => dec(b).then(x => { if (x.duration < EDGE + t.len) throw new Error('short'); return x; }).catch(() => { ogg = false; try { localStorage.setItem('btNoOgg', '1'); } catch { /* private window */ } return get(n + '.mp3').then(dec); })) : get(n + '.mp3').then(dec)).catch(e => { t.p = null; t.bad = (t.bad || 0) + 1; throw e; })); };
function pick(){ if (bed) return bed; const l = Object.keys(TUNES); let was = ''; try { was = sessionStorage.getItem('ripBed') || ''; } catch { /* private window */ } const r = l.filter(n => n !== was); bed = r[Math.floor(rnd() * r.length)]; try { sessionStorage.setItem('ripBed', bed); } catch { /* private window */ } return bed; }
function duck(){ if (!mg || !tune) return; const n = a.currentTime, p = mg.gain; p.cancelScheduledValues(n); p.setTargetAtTime(.6, n, .04); p.setTargetAtTime(1, n + .6, .5); }
function hush(s){ const t = TUNES[tune]; tune = ''; if (!t || !t.src) return; const n = a.currentTime; t.at = (t.at + n - t.t0 - EDGE) % t.len + EDGE; t.g.gain.cancelScheduledValues(n); t.g.gain.setTargetAtTime(0, n, s / 4); try { t.src.stop(n + s * 1.5); } catch { /* it never began */ } t.src = t.g = null; }
function music(){ if (!wanted()){ if (tune) hush(.8); return; } if (tune) return; const n = pick(), t = TUNES[n]; if ((t.bad || 0) > 2) return;
  tuneBuf(n).then(b => { if (!wanted() || tune) return; const ac = F.unlock(); if (!ac) return; if (a !== ac) wire(ac); if (!mg){ mg = a.createGain(); mg.connect(a.destination); } tune = n;
    const s = a.createBufferSource(), g = a.createGain(), now = a.currentTime; s.buffer = b; s.loop = true; s.loopStart = EDGE; s.loopEnd = EDGE + t.len; t.at = t.at || EDGE; g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(t.vol, now + 2); s.connect(g); g.connect(mg); s.start(now, t.at); t.src = s; t.g = g; t.t0 = now; }).catch(() => { /* no music, then */ }); }
const label = () => isOn() ? '<span aria-hidden="true">♫</span><span class="lb"> Music on</span>' : '<span class="rm-off" aria-hidden="true">♫</span><span class="lb"> Music off</span>';
const btn = (cls = '') => `<button type="button" class="ripmus ${cls}" data-ripmus aria-label="Ripparoo music" aria-pressed="${isOn()}">${label()}</button>`;
const paint = () => document.querySelectorAll('[data-ripmus]').forEach(b => { b.setAttribute('aria-pressed', String(isOn())); b.innerHTML = label(); });
document.addEventListener('click', e => { touched = true; load(); const b = e.target.closest && e.target.closest('[data-ripmus]');
  if (b){ const on = !isOn(); prefs.ripMusic = on; if (on && prefs.mute){ const m = document.getElementById('opmute'); if (m) m.click(); else prefs.mute = false; P.toast('Sound is back on, so you can hear the music.'); } P.savePrefs(); }
  if (wanted()) F.unlock(); setTimeout(() => { paint(); music(); }, 0); }, true); // an iPhone only lets a sound start after a tap
addEventListener('hashchange', () => setTimeout(music, 0)); document.addEventListener('visibilitychange', music); addEventListener('pagehide', () => { if (tune) hush(.1); }); addEventListener('popstate', () => setTimeout(music, 0));

/* ---------- the colour of a set, read from its logo (tools/ripparoo/hues.py) ---------- */
const RIPHUE = {ASR: 335, BST: 195, BUS: 335, CEL: 45, CES: 215, CIN: 355, CRE: 195, DRI: 15, DRM: 45, EVO: 355, EVS: 325, FFI: 195, FLF: 205, FST: 195, HIF: 45, JTG: 185, LOR: 345, LOT: 45, MEG: 45, MEW: 355, OBF: 15, PAF: 45, PAL: 15, PAR: 215, PFL: 205, PGO: 215, PHF: 355, PRC: 195, PRE: 345, RCL: 335, SCR: 245, SLG: 35, SSH: 335, SSP: 45, SVI: 345, TEF: 185, TEU: 345, TR: 345, TWM: 45, UNB: 55, UNM: 325, UPR: 55, VIV: 335, WHT: 335, XY: 355, FCO: 45, SIT: 195, LTR: 45, DAA: 45, DCR: 205, AOR: 195, BKT: 195, BKP: 35, ROS: 15, STS: 205, GEN: 55, PLS: 195, PLB: 195, SUM: 205, GRI: 345, FLI: 315, CEC: 185, CPA: 45, SHF: 185, BRS: 205, CRZ: 215, SFA: 315, BLK: 195, SHFSV: 185, CRZGG: 215, BRSTG: 205, ASRTG: 335, LORTG: 345, SITTG: 195, HIFSV: 45, GENRC: 55, LTRRC: 45};
window.RIP = {btn, paint, hue: code => RIPHUE[code], music, ready: load, state: () => ({tune, on: isOn(), sounds: !!buf, off, bed, bufs: Object.keys(TUNES).filter(n => TUNES[n].p)}), names: Object.keys(S),
  // for checks: one sound made offline: its loudest sample, its length, and its notes' start times are in tools/test/ripfx-check
  async render(name, secs = 4){ await load(); const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, keep = [a, bus, room], o = new O(2, 44100 * secs, 44100); wire(o); try { S[name](); } finally { [a, bus, room] = keep; } return o.startRendering(); }};
if (P.view.name === 'game' && !P.op) P.renderGame(); // the page may have been drawn before this file arrived: now with its music button
})();
