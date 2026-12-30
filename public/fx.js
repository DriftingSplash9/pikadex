/* fx.js, v47.
   The Packs page's sound and effects engine, kept in its own file so other work on packs.js doesn't collide with it.
   Nothing here downloads: every sound is made in the browser with Web Audio, every effect is drawn on one canvas.
   packs.js reaches it as window.PPBFX: sfx.<name>() for sounds (packs.js checks Sound off first), sparks() for bursts,
   tear() when a pack rips. With fx.js missing, packs.js falls back to its old dots and stays silent. */
(() => {
'use strict';
const RM = () => (window.PPB_still ? window.PPB_still() : matchMedia('(prefers-reduced-motion: reduce)').matches); // v48: Menu → 👓 Easy to see → Still screen counts too
const LITE = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;

/* ================= Sound =================
   The old sounds were bare sine beeps through a 3.2 kHz low-pass, so they came out dull and toy-like.
   Now: FM bells (glassy, like a celesta), plucked notes, soft pads, a sub boom, foil crinkle grains and a fibre-tearing rip,
   all into one gentle compressor with a small made-up room echo. Still soft at the start of every sound. One 2-second noise buffer is made once and reused. */
let ac = null, bus = null, noiseBuf = null;
function ctx(){
  if (!ac){ const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    try { ac = new AC({latencyHint: 'interactive'}); } catch { try { ac = new AC(); } catch { ac = null; } }
    if (ac) build(); }
  if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
  return ac;
}
function build(){
  const a = ac, sr = a.sampleRate;
  const comp = a.createDynamicsCompressor(); comp.threshold.value = -20; comp.knee.value = 14; comp.ratio.value = 3.5; comp.attack.value = 0.003; comp.release.value = 0.22;
  const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 10500; lp.Q.value = 0.4;
  const master = a.createGain(); master.gain.value = 0.85;
  bus = a.createGain(); bus.gain.value = 1;
  // a small room: 1.8 s of decaying stereo noise, darker as it fades, a little later on the right than the left
  const len = Math.floor(sr * 1.8), ir = a.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++){ const d = ir.getChannelData(ch); let lpS = 0;
    for (let i = 0; i < len; i++){ const t = i / sr, k = 0.35 + 0.6 * Math.exp(-t * 2.2); lpS += k * ((Math.random() * 2 - 1) - lpS);
      d[i] = t < 0.008 + ch * 0.004 ? 0 : lpS * Math.exp(-t * 3.1) * 0.9; } }
  const verb = a.createConvolver(); verb.buffer = ir;
  const send = a.createGain(); send.gain.value = 0.2;
  bus.connect(master); bus.connect(send); send.connect(verb); verb.connect(master);
  master.connect(lp); lp.connect(comp); comp.connect(a.destination);
  noiseBuf = a.createBuffer(1, sr * 2, sr); const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
}
const T = t => ac.currentTime + (t || 0);
function out(pan){ if (!pan || !ac.createStereoPanner) return bus; const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(bus); return p; }
// attack then exponential fade; never starts at full volume
function env(g, t0, atk, peak, dec){ g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t0 + atk); g.gain.exponentialRampToValueAtTime(0.0001, t0 + atk + dec); }
function bell(f, t, dur, vol, pan){
  const t0 = T(t), c = ac.createOscillator(), m = ac.createOscillator(), mg = ac.createGain(), g = ac.createGain();
  c.type = 'sine'; c.frequency.value = f; m.type = 'sine'; m.frequency.value = f * 3.5;
  mg.gain.setValueAtTime(f * 1.4, t0); mg.gain.exponentialRampToValueAtTime(f * 0.05, t0 + dur * 0.6);
  m.connect(mg); mg.connect(c.frequency); c.connect(g); env(g, t0, 0.004, vol, dur); g.connect(out(pan));
  const h = ac.createOscillator(), hg = ac.createGain(); h.type = 'sine'; h.frequency.value = f * 2.005; env(hg, t0, 0.003, vol * 0.22, dur * 0.45); h.connect(hg); hg.connect(out(pan));
  for (const o of [c, m, h]){ o.start(t0); o.stop(t0 + dur + 0.1); }
}
function pluck(f, t, dur, vol, pan, type){
  const t0 = T(t), o = ac.createOscillator(), fl = ac.createBiquadFilter(), g = ac.createGain(); o.type = type || 'triangle'; o.frequency.value = f;
  fl.type = 'lowpass'; fl.Q.value = 2; fl.frequency.setValueAtTime(f * 7, t0); fl.frequency.exponentialRampToValueAtTime(f * 1.3, t0 + dur);
  o.connect(fl); fl.connect(g); env(g, t0, 0.003, vol, dur); g.connect(out(pan)); o.start(t0); o.stop(t0 + dur + 0.05);
}
function pad(freqs, t, dur, vol){
  const t0 = T(t), fl = ac.createBiquadFilter(), g = ac.createGain(); fl.type = 'lowpass'; fl.Q.value = 0.7;
  fl.frequency.setValueAtTime(500, t0); fl.frequency.exponentialRampToValueAtTime(3200, t0 + dur * 0.35); fl.frequency.exponentialRampToValueAtTime(900, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.18, dur * 0.3)); g.gain.setValueAtTime(vol, t0 + dur * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  fl.connect(g); g.connect(bus);
  freqs.forEach((f, i) => [-8, 8].forEach(cents => { const o = ac.createOscillator(), og = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null;
    o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = cents + (i - 1) * 2; og.gain.value = 1 / (freqs.length * 2);
    o.connect(og); if (p){ p.pan.value = cents < 0 ? -0.45 : 0.45; og.connect(p); p.connect(fl); } else og.connect(fl); o.start(t0); o.stop(t0 + dur + 0.05); }));
}
function boom(t, vol){
  const t0 = T(t), o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine';
  o.frequency.setValueAtTime(150, t0); o.frequency.exponentialRampToValueAtTime(38, t0 + 0.45);
  o.connect(g); env(g, t0, 0.006, vol, 0.85); g.connect(bus); o.start(t0); o.stop(t0 + 1);
  noise(t, 0.09, 'lowpass', 1800, 300, 0.7, vol * 0.35);
}
function noise(t, dur, type, f0, f1, q, vol, pan, atk){
  const t0 = T(t), s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; fl.type = type; fl.Q.value = q || 0.7;
  fl.frequency.setValueAtTime(f0, t0); fl.frequency.exponentialRampToValueAtTime(Math.max(f1, 20), t0 + dur);
  s.connect(fl); fl.connect(g); env(g, t0, atk || Math.min(0.012, dur / 4), vol, dur); g.connect(out(pan));
  s.start(t0, Math.random() * 1.5, dur + 0.1); return s;
}
// foil crinkle: many tiny bright noise grains at random pitches and sides, like a wrapper being handled
function crinkle(t, dur, perSec, vol, lo, hi){
  const n = Math.max(3, Math.round(dur * perSec * (LITE ? 0.7 : 1)));
  for (let i = 0; i < n; i++){ const at = t + Math.random() * dur, len = 0.006 + Math.random() * 0.022, f = (lo || 1800) + Math.random() * ((hi || 7000) - (lo || 1800));
    noise(at, len, 'bandpass', f, f * (0.8 + Math.random() * 0.4), 3 + Math.random() * 4, vol * (0.35 + Math.random() * 0.65), Math.random() * 1.6 - 0.8, 0.002); }
}
// the rip: band-passed noise that climbs in pitch, chopped by a fast flutter so it sounds like fibres giving way
function rip(t, dur, vol){
  const t0 = T(t), s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(), am = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
  s.buffer = noiseBuf; fl.type = 'bandpass'; fl.Q.value = 1.2; fl.frequency.setValueAtTime(700, t0); fl.frequency.exponentialRampToValueAtTime(3800, t0 + dur);
  lfo.type = 'square'; lfo.frequency.setValueAtTime(38, t0); lfo.frequency.linearRampToValueAtTime(95, t0 + dur); lg.gain.value = 0.45; am.gain.value = 0.55;
  lfo.connect(lg); lg.connect(am.gain);
  s.connect(fl); fl.connect(am); am.connect(g); env(g, t0, 0.02, vol, dur); g.connect(out(0.15));
  s.start(t0, Math.random(), dur + 0.1); lfo.start(t0); lfo.stop(t0 + dur + 0.1);
}
// C major pentatonic, two and a half octaves: everything stays sweet together
const P = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093];
const rp = () => Math.random() * 1.2 - 0.6;
const S = {
  rustle(){ crinkle(0, 0.42, 75, 0.22); noise(0, 0.4, 'bandpass', 1400, 900, 0.6, 0.07, 0, 0.08); },
  tear(){ rip(0, 0.36, 0.26); crinkle(0.04, 0.34, 90, 0.1, 2500, 8000); noise(0.3, 0.18, 'lowpass', 900, 200, 0.7, 0.12); boom(0.32, 0.18); },
  pop(){ noise(0, 0.3, 'bandpass', 900, 220, 0.8, 0.12); [2, 4, 5, 7, 9].forEach((k, i) => bell(P[k], 0.04 + i * 0.05, 0.9, 0.05, -0.5 + i * 0.25)); bell(P[11], 0.32, 0.9, 0.025, 0.4); },
  deal(){ noise(0, 0.11, 'bandpass', 1600, 5200, 0.8, 0.36, rp() * 0.6, 0.012); noise(0.08, 0.035, 'lowpass', 900, 400, 0.7, 0.18); },
  flip(){ noise(0, 0.03, 'highpass', 3000, 2200, 0.7, 0.3, rp() * 0.4, 0.002); pluck(P[5 + Math.floor(Math.random() * 3)], 0.01, 0.24, 0.13, rp() * 0.4); },
  hit(){ [7, 9, 10].forEach((k, i) => bell(P[k], i * 0.07, 0.9, 0.055, -0.3 + i * 0.3)); crinkle(0.18, 0.4, 40, 0.035, 5000, 9000); },
  big(){ boom(0, 0.42); pad([261.63, 329.63, 392, 523.25], 0, 1.6, 0.05); [2, 4, 5, 7, 9, 10].forEach((k, i) => bell(P[k], 0.06 + i * 0.065, 1.2, 0.06, -0.6 + i * 0.24));
    noise(0.1, 1.1, 'highpass', 5000, 9000, 0.5, 0.03, 0, 0.5); },
  // ultra rares: a two-chord fanfare (IV to I), a two-octave bell run, a deeper boom and a long sparkle tail
  ultra(){ boom(0, 0.55); boom(0.42, 0.35); pad([349.23, 440, 523.25, 698.46], 0, 0.5, 0.055); pad([261.63, 329.63, 392, 523.25, 659.25], 0.42, 2.2, 0.06);
    P.forEach((f, i) => bell(f, 0.05 + i * 0.045, 1.3, 0.05, -0.7 + i * 0.12)); [10, 11, 12].forEach((k, i) => bell(P[k], 0.75 + i * 0.12, 1.6, 0.04, rp()));
    crinkle(0.5, 1.4, 30, 0.03, 6000, 10000); noise(0.4, 1.8, 'highpass', 4000, 9000, 0.5, 0.035, 0, 0.6); },
  done(){ pad([392, 493.88, 587.33], 0, 1.1, 0.03); [5, 7, 9].forEach((k, i) => bell(P[k], i * 0.11, 1, 0.05, -0.3 + i * 0.3)); },
  twinkle(){ for (let i = 0; i < 4; i++) bell(P[9 + Math.floor(Math.random() * 4)], i * 0.07, 0.5, 0.036, rp()); },
  // v150: Battle's own sounds. big = a Knock Out, slow = the winning blow, d = the damage
  battle(name = 'Colorless', big = 0, slow = 1, d = 100){ const v = (big ? 1 : d < 100 ? .55 : d < 200 ? .75 : 1) * 1.15, L = (big ? 1.1 : .5) * Math.min(slow, 2), up = [7, 9, 10, 11, 12];
    const B = {
      Fire(){ noise(0, L, 'lowpass', 500, 1900, .7, .5 * v, 0, L * .25); crinkle(L * .15, L, 45, .2 * v, 500, 2600); if (big) boom(L * .35, .4 * v); },
      Water(){ noise(0, L, 'bandpass', 350, 1700, .8, .5 * v, -.3, L * .35); noise(L * .4, L * .8, 'lowpass', 2400, 320, .6, .28 * v, .3); for (let i = 0; i < (big ? 7 : 4); i++) pluck(280 + Math.random() * 520, L * .3 + i * .06, .1, .1 * v, rp()); },
      Grass(){ for (let i = 0; i < (big ? 6 : 3); i++) noise(i * L * .16, .12, 'highpass', 2600, 6200, .7, .24 * v, rp(), .02); crinkle(.05, L, 38, .08 * v, 1500, 5000); if (big) pad([196, 246.94, 293.66], L * .4, .9, .03); },
      Lightning(){ S.zap(); if (big){ boom(.05, .5 * v); noise(.1, 1.1, 'lowpass', 700, 70, .6, .4 * v); } },
      Psychic(){ pad([311.13, 369.99, 466.16], 0, L + .3, .045 * v); [0, 1, 2, 3].forEach(i => bell(1244.5 / Math.pow(1.19, i), i * .07, .9, .045 * v, i % 2 ? .6 : -.6)); if (big) noise(L * .3, L, 'bandpass', 2600, 240, 2, .2 * v, 0, L * .3); },
      Fighting(){ boom(0, .7 * v); noise(0, .09, 'lowpass', 1500, 260, .7, .55 * v); if (big){ crinkle(.18, .7, 32, .3 * v, 250, 1300); boom(.24, .35 * v); } },
      Darkness(){ pad([110, 116.54, 164.81], 0, L + .5, .075 * v); noise(0, L, 'bandpass', 1500, 180, 1.6, .3 * v, 0, .04); if (big) boom(L * .5, .5 * v); },
      Metal(){ [2093, 2780, 3515, 4470].forEach((f, i) => bell(f, i * .006, big ? 1.5 : .8, .07 * v / (1 + i * .4), rp())); noise(0, .06, 'highpass', 4200, 2600, .7, .28 * v); if (big){ bell(1480, .13, 1.4, .07 * v); boom(.02, .3 * v); } },
      Fairy(){ (big ? [...up, 12, 11, 12] : up).forEach((k, i) => bell(P[k], i * .055, .9, .05 * v, rp())); if (big) noise(.1, 1, 'highpass', 5000, 9000, .5, .03 * v, 0, .4); },
      Dragon(){ noise(0, L * 1.1, 'lowpass', 260, 900, 2.2, .75 * v, 0, L * .2); rip(0, L * .6, .13 * v); boom(big ? L * .3 : 0, .5 * v); if (big) crinkle(L * .4, .8, 45, .18 * v, 400, 2400); },
      Colorless(){ noise(0, .16, 'bandpass', 1300, 420, .8, .45 * v); boom(0, .28 * v); if (big) noise(.1, .9, 'bandpass', 420, 2100, 1.2, .24 * v, .2, .4); },
      evolve(){ [2, 4, 5, 7, 9, 10].forEach((k, i) => bell(P[k], i * .06, .9, .042, -.5 + i * .2)); pad([261.63, 329.63, 392], .1, .9, .025); },
      enter(){ boom(0, .32); [5, 7, 9].forEach((k, i) => bell(P[k], .05 + i * .05, .9, .045, rp())); },
      // v151: an Energy snaps on: a short charge up, a click, two bright notes, and a touch of its own type
      energy(t){ noise(0, .24, 'bandpass', 500, 4200, 2.2, .2, 0, .19); boom(.23, .1); pluck(P[7], .23, .14, .15); bell(P[9], .24, .6, .075, -.25); bell(P[11], .32, .8, .07, .25);
        ({Fire(){ noise(.24, .5, 'lowpass', 500, 1700, .7, .34, 0, .08); crinkle(.28, .45, 45, .13, 600, 2600); }, Water(){ for (let i = 0; i < 5; i++) pluck([520, 700, 610, 860, 1040][i], .27 + i * .07, .11, .13, rp()); noise(.24, .45, 'bandpass', 420, 1500, .9, .16, 0, .1); },
          Grass(){ noise(.25, .16, 'highpass', 2600, 6200, .7, .16, -.4, .03); noise(.38, .18, 'highpass', 2200, 5600, .7, .14, .4, .03); pad([392, 493.88, 587.33], .3, .5, .03); }, Lightning(){ crinkle(.22, .32, 150, .17, 1200, 6000); pluck(1568, .24, .07, .1, 0, 'square'); },
          Psychic(){ [0, 1, 2].forEach(i => bell(1244.5 * Math.pow(1.19, i), .3 + i * .08, .9, .05, i % 2 ? .6 : -.6)); pad([311.13, 466.16], .26, .7, .04); }, Fighting(){ boom(.24, .6); noise(.23, .08, 'lowpass', 1500, 260, .7, .4); },
          Darkness(){ pad([110, 130.81, 164.81], .22, .8, .08); noise(.24, .5, 'bandpass', 1300, 200, 1.6, .2); }, Metal(){ [2093, 2780, 3515].forEach((f, i) => bell(f, .24 + i * .006, .9, .06 / (1 + i * .4), rp())); }, Fairy(){ [10, 11, 12, 11, 12].forEach((k, i) => bell(P[k], .3 + i * .06, .7, .045, rp())); },
          Dragon(){ noise(.22, .6, 'lowpass', 260, 900, 2.2, .5, 0, .12); boom(.24, .4); }}[t] || (() => {}))(); },
      // the end of a match
      win(){ boom(.42, .55); [[261.63, 329.63, 392], [349.23, 440, 523.25], [392, 493.88, 587.33], [523.25, 659.25, 783.99, 1046.5]].forEach((c, i) => pad(c, [0, .22, .44, .74][i], i === 3 ? 2.2 : .3, .075)); [2, 4, 5, 7, 9, 10, 12].forEach((k, i) => bell(P[k], .74 + i * .06, 1.4, .06, -.6 + i * .2)); noise(.7, 1.5, 'highpass', 4000, 9000, .5, .035, 0, .5); },
      lose(){ boom(.5, .75); boom(1.35, .45); noise(0, .5, 'bandpass', 2200, 180, 1.2, .26, 0, .3); [[293.66, 349.23, 440], [261.63, 311.13, 392], [220, 261.63, 311.13], [146.83, 220, 293.66]].forEach((c, i) => pad(c, .5 + i * .42, i === 3 ? 2 : .5, .08)); bell(587.33, .5, 1.2, .05); bell(440, 1.34, 1.6, .05); },
      prize(){ noise(0, .16, 'bandpass', 1400, 4200, .8, .2, .2, .03); [7, 9, 11].forEach((k, i) => bell(P[k], .35 + i * .07, .8, .045, rp())); },
      versus(){ boom(.55, .7); noise(0, .55, 'bandpass', 260, 2600, 1.2, .3, 0, .45); pad([196, 233.08, 293.66, 392], .55, 2, .06); [5, 7, 9].forEach((k, i) => bell(P[k], .6 + i * .09, 1.2, .045, rp())); },
    }; if (name.startsWith('en') && /^en[A-Z]/.test(name)) B.energy(name.slice(2)); else (B[name] || B.Colorless)(); },
  click(){ pluck(900, 0, 0.06, 0.12, 0, 'square'); noise(0, 0.02, 'bandpass', 2400, 1800, 3, 0.16); pluck(240, 0, 0.12, 0.16); },
  zap(){ crinkle(0, 0.55, 140, 0.12, 700, 5000); boom(0.02, 0.4); const t0 = T(0), o = ac.createOscillator(), fl = ac.createBiquadFilter(), g = ac.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(320, t0); o.frequency.exponentialRampToValueAtTime(60, t0 + 0.5); fl.type = 'lowpass'; fl.frequency.value = 1100;
    o.connect(fl); fl.connect(g); env(g, t0, 0.005, 0.05, 0.5); g.connect(bus); o.start(t0); o.stop(t0 + 0.6); },
  whoosh(){ if (!ac.createStereoPanner){ noise(0, 1, 'bandpass', 280, 2600, 1.4, 0.3, 0, 0.55); return; }
    const t0 = T(0), p = ac.createStereoPanner(), s2 = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
    s2.buffer = noiseBuf; fl.type = 'bandpass'; fl.Q.value = 1.4; fl.frequency.setValueAtTime(280, t0); fl.frequency.exponentialRampToValueAtTime(3200, t0 + 1);
    p.pan.setValueAtTime(-0.8, t0); p.pan.linearRampToValueAtTime(0.8, t0 + 1); s2.connect(fl); fl.connect(g); env(g, t0, 0.6, 0.3, 0.45); g.connect(p); p.connect(bus); s2.start(t0, Math.random(), 1.2); },
  chime(){ for (let i = 0; i < 7; i++) bell(P[6 + Math.floor(Math.random() * 7)], i * 0.13 + Math.random() * 0.05, 1.8, 0.04, rp() * 1.3); pad([523.25, 659.25, 783.99], 0, 1.8, 0.02); },
};
const sfx = {};
for (const k of Object.keys(S)) sfx[k] = (...a) => { if (!ctx() || !bus) return; try { S[k](...a); } catch (e) { console.warn('fx sound', k, e); /* a sound must never break a pack */ } };

/* ================= effects canvas =================
   One full-screen canvas above the opening layers (z-index as the old .spark dots), drawn only while something is moving.
   Sparkle stars and glow dots add light; confetti and paper shreds tumble with gravity; rings and light rays mark big pulls,
   gold for rare, rainbow for ultra. Phones get fewer pieces and a lower resolution. */
let cv = null, cx = null, W = 0, H = 0, raf = 0, last = 0, parts = [], rings = [], rays = [];
const DPR = Math.min(window.devicePixelRatio || 1, LITE ? 1.5 : 2), K = LITE ? 0.6 : 1;
function ensure(){
  if (cv && cv.isConnected) return true;
  cv = document.createElement('canvas'); cv.className = 'fx-cv'; cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cv); cx = cv.getContext('2d'); fit(); return !!cx;
}
function fit(){ if (!cv) return; W = innerWidth; H = innerHeight; cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); }
addEventListener('resize', fit);
const sprites = new Map();
function sprite(kind, col){
  const key = kind + col; if (sprites.has(key)) return sprites.get(key);
  const s = 64, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'), m = s / 2;
  const rg = g.createRadialGradient(m, m, 0, m, m, m); rg.addColorStop(0, '#fff'); rg.addColorStop(0.2, col); rg.addColorStop(0.55, hexA(col, 0.35)); rg.addColorStop(1, hexA(col, 0)); // fade to the same colour, not to black, or the halo turns grey
  if (kind === 'dot'){ g.fillStyle = rg; g.fillRect(0, 0, s, s); }
  else { // four-point sparkle with a soft halo
    g.globalAlpha = 0.55; g.fillStyle = rg; g.beginPath(); g.arc(m, m, m * 0.55, 0, 7); g.fill(); g.globalAlpha = 1;
    g.fillStyle = '#fff'; g.beginPath(); const r1 = m * 0.95, r2 = m * 0.1;
    for (let i = 0; i < 8; i++){ const a = i * Math.PI / 4 - Math.PI / 2, r = i % 2 ? r2 : r1 * (i % 4 ? 0.6 : 1); g.lineTo(m + Math.cos(a) * r, m + Math.sin(a) * r); }
    g.closePath(); g.shadowColor = col; g.shadowBlur = 8; g.fill(); }
  sprites.set(key, c); return c;
}
const PAL = {
  pack: ['#7fd0ff', '#ffffff', '#ff9ccf', '#ffe36e', '#8ff0b0', '#c9a6ff'],
  hit: ['#ffffff', '#bfefff', '#ffe9a8'],
  rare: ['#ffd76a', '#fff2c2', '#ffb43b', '#ffffff'],
  ultra: ['#ff5c8a', '#ffb13b', '#ffe94d', '#5ef08a', '#4dd8ff', '#8a7dff', '#ff7df0', '#ffffff'],
  paper: ['#ffffff', '#e8eef5', '#c9d6de', '#aebdca'],
};
const pick = a => a[Math.floor(Math.random() * a.length)];
function add(p){ parts.push(p); }
function stars(x, y, n, pal, speed){
  for (let i = 0; i < n; i++){ const a = Math.random() * Math.PI * 2, v = speed * (0.25 + Math.random() * 0.85), life = 0.7 + Math.random() * 0.9;
    add({k: Math.random() < 0.55 ? 'star' : 'dot', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.15, g: 260, drag: 1.6, life, max: life,
      size: (Math.random() < 0.15 ? 34 : 14 + Math.random() * 16), col: pick(pal), ph: Math.random() * 6, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 4}); }
}
function confetti(x, y, n, pal, speed, paper){
  for (let i = 0; i < n; i++){ const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.4, v = speed * (0.45 + Math.random() * 0.75), life = 1.4 + Math.random() * 1.2;
    add({k: paper ? 'shred' : 'conf', x: x + (Math.random() - 0.5) * 20, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: paper ? 520 : 380, drag: paper ? 1.2 : 2.1, life, max: life,
      w: paper ? 5 + Math.random() * 9 : 6 + Math.random() * 6, h: paper ? 4 + Math.random() * 7 : 3 + Math.random() * 4, col: pick(pal),
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14, ph: Math.random() * 6, vf: 6 + Math.random() * 10,
      pts: paper ? [0, 1, 2, 3].map(j => [Math.cos(j * 1.57 + Math.random() * 0.7) * (0.6 + Math.random() * 0.5), Math.sin(j * 1.57 + Math.random() * 0.7) * (0.6 + Math.random() * 0.5)]) : null}); }
}
function ring(x, y, r0, r1, col, life, w){ rings.push({x, y, r0, r1, col, life, max: life, w: w || 6}); }
// v88: The wheel of rays is drawn once per burst, small, then only turned and faded.
// It used to be 10 to 14 new full-screen gradients in every frame.
function burstRays(x, y, inner, len, rainbow, col, life){
  const n = LITE ? 10 : 14, S = 768, m = S / 2, R = inner + len, r0 = inner / R * m, img = document.createElement('canvas'); img.width = img.height = S;
  const g = img.getContext('2d'), wd = Math.PI / n * 0.55, h0 = Math.random() * 360;
  for (let j = 0; j < n; j++){ const a = j * Math.PI * 2 / n, c = rainbow ? `hsla(${(j * 360 / n + h0) % 360},100%,70%,` : `rgba(${col},`, gr = g.createRadialGradient(m, m, r0, m, m, m);
    gr.addColorStop(0, c + '0.42)'); gr.addColorStop(1, c + '0)'); g.fillStyle = gr; g.beginPath();
    g.moveTo(m + Math.cos(a - wd) * r0, m + Math.sin(a - wd) * r0); g.lineTo(m + Math.cos(a - wd) * m, m + Math.sin(a - wd) * m);
    g.lineTo(m + Math.cos(a + wd) * m, m + Math.sin(a + wd) * m); g.lineTo(m + Math.cos(a + wd) * r0, m + Math.sin(a + wd) * r0); g.closePath(); g.fill(); }
  rays.push({x, y, R, img, life, max: life, rot: Math.random() * 6, vr: rainbow ? 0.9 : 0.6}); }
// make the canvas and every star picture while the pack is still sealed, and draw each once, so the first burst has nothing left to prepare
let warmed = false;
function warm(){
  if (warmed || RM() || !ensure()) return; warmed = true;
  const all = [...new Set([...PAL.pack, ...PAL.hit, ...PAL.rare, ...PAL.ultra])].flatMap(c => [['star', c], ['dot', c]]);
  const step = () => { const t = performance.now(); if (!raf){ cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 0.004; }
    while (all.length && performance.now() - t < 4){ const s = sprite(...all.pop()); if (!raf) cx.drawImage(s, 0, 0, 8, 8); }
    if (!raf){ cx.globalAlpha = 1; cx.clearRect(0, 0, cv.width, cv.height); }
    if (all.length) return void setTimeout(step, 30);
    if (raf) return;   // a real burst is already playing
    // then one very faint burst with every kind of piece in it, so the phone has done each kind of drawing once
    cv.style.opacity = 0.01; const x = W / 2, y = H / 2;
    burstRays(x, y, 60, Math.max(W, H) * 0.7, true, null, 0.12); ring(x, y, 40, 120, '#ffffff', 0.12, 6); ring(x, y, 40, 120, 'rainbow', 0.12, 6); stars(x, y, 6, PAL.ultra, 60); confetti(x, y, 4, PAL.ultra, 60);
    for (const q of parts) q.life = q.max = 0.12;
    go(); };
  step();
}
// the card (or pack) under a burst sets how far out rings and rays start, so the light frames the card instead of washing it out
function cardRect(x, y){
  const el = document.elementFromPoint(x, y), c = el && el.closest('.sr-mc,.spot-card,.slot,.mc,.pk,.shc-box,button');
  const r = c && c.getBoundingClientRect(); return r && r.width ? r : null;
}
function sparks(x, y, n, big){
  if (RM() || !ensure()) return;
  cv.style.opacity = '';
  const r = cardRect(x, y), half = r ? Math.hypot(r.width, r.height) / 2 : 40;
  const tier = n >= 100 ? 'ultra' : n >= 60 && big ? 'rare' : big ? 'pack' : 'hit', sp = big ? 620 : 380;
  if (tier === 'ultra'){
    burstRays(x, y, half * 0.75, Math.max(W, H) * 0.7, true, null, 2.2); ring(x, y, half * 0.6, half * 3.2, '#ffffff', 0.8, 8); setTimeout(() => { ring(x, y, half * 0.7, half * 4.2, 'rainbow', 1.1, 10); go(); }, 160);
    stars(x, y, Math.round(48 * K), PAL.ultra, sp * 1.2); confetti(x, y - half * 0.3, Math.round(80 * K), PAL.ultra, 820);
    setTimeout(() => { stars(x, y, Math.round(30 * K), PAL.ultra, sp * 0.9); go(); }, 380);
  } else if (tier === 'rare'){
    burstRays(x, y, half * 0.75, Math.max(W, H) * 0.55, false, '255,205,90', 1.7); ring(x, y, half * 0.6, half * 3, '#ffe08a', 0.85, 7);
    stars(x, y, Math.round(36 * K), PAL.rare, sp); confetti(x, y - half * 0.3, Math.round(44 * K), PAL.rare, 700);
  } else if (tier === 'pack'){
    ring(x, y, 10, half * 2.4, '#ffffff', 0.6, 5); stars(x, y, Math.round(Math.min(n, 50) * 0.7 * K), PAL.pack, sp); confetti(x, y, Math.round(26 * K), PAL.pack, 640);
  } else {
    stars(x, y, Math.round(Math.max(8, n) * 0.8 * K), PAL.hit, sp); ring(x, y, half * 0.5, half * 1.6, '#ffffff', 0.5, 3);
  }
  go();
}
// paper bits from the tear line of each pack, and a jagged edge on both sides of the rip
function tear(pks){
  if (!pks || !pks.length) return;
  for (const p of pks){ const edge = jag(); const top = p.querySelector('.pk-top'), body = p.querySelector('.pk-body');
    if (top) top.style.clipPath = `polygon(0 0,100% 0,${edge.map(([x, y]) => `${x}% ${100 - y * 8}%`).reverse().join(',')})`;
    if (body) body.style.clipPath = `polygon(${edge.map(([x, y]) => `${x}% ${y * 0.9}%`).join(',')},100% 100%,0 100%)`;
    p.classList.add('fx-torn');
    if (RM() || !ensure()) continue;
    cv.style.opacity = '';
    const r = p.getBoundingClientRect(), y = r.top + r.height * 0.12;
    for (let i = 0; i < 5; i++) confetti(r.left + r.width * (0.1 + i * 0.2), y, Math.round(7 * K), PAL.paper, 520, true); }
  go();
}
function jag(){ const pts = []; for (let x = 0; x <= 100; x += 3 + Math.random() * 3) pts.push([Math.min(100, +x.toFixed(1)), +(Math.random() * 3).toFixed(2)]); if (pts[pts.length - 1][0] < 100) pts.push([100, 1]); return pts; }
function go(){ if (!raf){ last = performance.now(); raf = requestAnimationFrame(frame); } }
function frame(now){
  raf = 0;   // first, so an error in here can never leave the fireworks frozen on screen with no way to start again
  // the first frame's time can be a little before the burst's own: never negative, or a ring gets a size below zero and drawing stops.
  // Up to 0.1 s a frame, so a slow phone skips ahead instead of playing in slow motion
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = Math.max(last, now);
  cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, W, H);
  // light rays: soft wedges turning slowly, fading out; they start outside the card
  cx.globalCompositeOperation = 'lighter';
  for (let i = rays.length - 1; i >= 0; i--){ const R = rays[i]; R.life -= dt; if (R.life <= 0){ rays.splice(i, 1); continue; }
    const k = R.life / R.max, a = Math.min(1, (1 - k) * 6) * k; R.rot += R.vr * dt;
    cx.save(); cx.globalAlpha = a; cx.translate(R.x, R.y); cx.rotate(R.rot); cx.drawImage(R.img, -R.R, -R.R, R.R * 2, R.R * 2); cx.restore(); }
  for (let i = rings.length - 1; i >= 0; i--){ const g = rings[i]; g.life -= dt; if (g.life <= 0){ rings.splice(i, 1); continue; }
    const k = 1 - g.life / g.max, e = 1 - Math.pow(1 - k, 3), r = g.r0 + (g.r1 - g.r0) * e;
    cx.lineWidth = g.w * (1 - k) + 0.5; cx.strokeStyle = g.col === 'rainbow' ? `hsla(${(now / 4) % 360},100%,70%,${0.9 * (1 - k)})` : hexA(g.col, 0.9 * (1 - k));
    cx.beginPath(); cx.arc(g.x, g.y, Math.max(0, r), 0, Math.PI * 2); cx.stroke(); }
  for (let i = parts.length - 1; i >= 0; i--){ const p = parts[i]; p.life -= dt; if (p.life <= 0){ parts.splice(i, 1); continue; }
    const f = Math.exp(-p.drag * dt); p.vx *= f; p.vy = p.vy * f + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    const k = p.life / p.max;
    if (p.k === 'star' || p.k === 'dot'){ cx.globalCompositeOperation = 'lighter';
      cx.globalAlpha = Math.pow(k, 0.6) * (p.k === 'star' ? 0.65 + 0.35 * Math.sin(now / 60 + p.ph) : 0.9);
      const s = p.size * (p.k === 'star' ? 0.6 + 0.4 * k : 1); cx.save(); cx.translate(p.x, p.y); cx.rotate(p.k === 'star' ? p.rot * 0.2 : 0);
      cx.drawImage(sprite(p.k, p.col), -s / 2, -s / 2, s, s); cx.restore(); }
    else { cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = Math.min(1, k * 2.5);
      const flip = Math.cos(p.ph + (p.max - p.life) * p.vf); cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot); cx.scale(1, flip);
      cx.fillStyle = Math.abs(flip) < 0.35 ? '#ffffff' : p.col;
      if (p.pts){ cx.beginPath(); p.pts.forEach(([u, v], j) => j ? cx.lineTo(u * p.w, v * p.h) : cx.moveTo(u * p.w, v * p.h)); cx.closePath(); cx.fill(); }
      else cx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      cx.restore(); }
    cx.globalAlpha = 1; }
  cx.globalCompositeOperation = 'source-over';
  if (parts.length || rings.length || rays.length) raf = requestAnimationFrame(frame);
  else cx.clearRect(0, 0, W, H);
}
function hexA(h, a){ const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a.toFixed(3)})`; }

/* ================= the pack and big cards follow the pointer =================
   Moving a mouse or finger over a pack tilts it a little and slides its rainbow foil with you; the same on a card shown big.
   Uses the CSS `rotate` property, so it adds to the pack's own float and shake animations instead of fighting them. */
let tiltEl = null;
function tilt(ev){
  if (RM()) return; const el = ev.target.closest && ev.target.closest('.pk:not(.fx-torn),.spot.showcase .spot-card,.sr.shown .sr-mc');
  if (tiltEl && tiltEl !== el) untilt();
  if (!el) return; tiltEl = el;
  const r = el.getBoundingClientRect(), u = (ev.clientX - r.left) / r.width - 0.5, v = (ev.clientY - r.top) / r.height - 0.5, mag = Math.min(1, Math.hypot(u, v) * 1.6);
  el.style.setProperty('--fxx', (50 + u * 90).toFixed(1) + '%'); el.style.setProperty('--fxy', (50 + v * 90).toFixed(1) + '%');
  el.style.rotate = `${(-v).toFixed(3)} ${u.toFixed(3)} 0 ${(mag * 14).toFixed(1)}deg`; el.classList.add('fx-tilt');
}
function untilt(){ if (!tiltEl) return; tiltEl.style.rotate = ''; tiltEl.classList.remove('fx-tilt'); tiltEl = null; }
addEventListener('pointermove', tilt, {passive: true});
addEventListener('pointerleave', untilt, {passive: true});
document.addEventListener('pointerout', ev => { if (tiltEl && !ev.relatedTarget) untilt(); }, {passive: true});

/* styles that belong to these effects; kept here with them (app.css is shared with other work) */
const css = `
.fx-cv{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:160}
.pk-row{perspective:1100px}
.pk{transition:transform .2s,rotate .35s cubic-bezier(.2,.8,.3,1)}
.pk.fx-tilt{transition:transform .2s,rotate .08s linear}
/* crimped, zig-zag ends like a real foil wrapper */
.pk-top{-webkit-mask:conic-gradient(from 135deg at 50% 0,#000 90deg,#0000 0) 0 0/10px 5px repeat-x,linear-gradient(#000 0 0) 0 5px/100% 100% no-repeat;
  mask:conic-gradient(from 135deg at 50% 0,#000 90deg,#0000 0) 0 0/10px 5px repeat-x,linear-gradient(#000 0 0) 0 5px/100% 100% no-repeat}
.pk-body{-webkit-mask:conic-gradient(from -45deg at 50% 100%,#000 90deg,#0000 0) 0 100%/10px 5px repeat-x,linear-gradient(#000 0 0) 0 0/100% calc(100% - 5px) no-repeat;
  mask:conic-gradient(from -45deg at 50% 100%,#000 90deg,#0000 0) 0 100%/10px 5px repeat-x,linear-gradient(#000 0 0) 0 0/100% calc(100% - 5px) no-repeat}
/* a rainbow holo film over the wrapper that drifts by itself and follows the pointer */
.pk-shade::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;mix-blend-mode:color-dodge;opacity:.32;
  background:repeating-linear-gradient(115deg,hsl(0 90% 62%) 0,hsl(45 95% 62%) 5%,hsl(120 80% 60%) 10%,hsl(190 95% 62%) 15%,hsl(270 85% 68%) 20%,hsl(330 90% 64%) 25%,hsl(360 90% 62%) 30%),
    radial-gradient(circle at var(--fxx,50%) var(--fxy,40%),rgba(255,255,255,.55),transparent 45%);
  background-size:260% 260%,100% 100%;background-position:var(--fxx,50%) var(--fxy,50%),0 0}
@media (prefers-reduced-motion:no-preference){.pk:not(.fx-tilt) .pk-shade::after{animation:fxholo 7s ease-in-out infinite alternate}}
@keyframes fxholo{0%{background-position:15% 30%,0 0}100%{background-position:85% 70%,0 0}}
.pk.fx-tilt .pk-foil{animation:none;background-position:var(--fxx,50%) 0}
/* big cards: tilt with the pointer, the foil and a gloss follow it */
.spot.showcase .spot-card,.sr.shown .sr-mc{transition:rotate .35s cubic-bezier(.2,.8,.3,1)}
.spot.showcase .spot-card.fx-tilt,.sr.shown .sr-mc.fx-tilt{transition:rotate .08s linear}
.spot.showcase .spot-card.fx-tilt .shine{background-position:var(--fxx) var(--fxy),0 0!important}
.spot.showcase .spot-card.fx-tilt .gloss{background:radial-gradient(circle at var(--fxx) var(--fxy),rgba(255,255,255,.35),transparent 50%)!important;opacity:1!important}
`;
const st = document.createElement('style'); st.id = 'fx-css'; st.textContent = css; document.head.appendChild(st);

// for checks (tools/test/fx-check): render one sound offline and report its loudest sample, its loudness and its length
async function render(name, secs){
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OAC || !S[name]) return null;
  const keep = [ac, bus, noiseBuf], off = new OAC(2, Math.round(48000 * (secs || 3)), 48000);
  ac = off; build(); try { S[name](); } finally { [ac, bus, noiseBuf] = keep; }
  const buf = await off.startRendering(); let peak = 0, sum = 0, n = 0, lastLoud = 0;
  for (let ch = 0; ch < buf.numberOfChannels; ch++){ const d = buf.getChannelData(ch); for (let i = 0; i < d.length; i++){ const v = Math.abs(d[i]); if (v > peak) peak = v; sum += v * v; n++; if (v > 0.003) lastLoud = Math.max(lastLoud, i); } }
  return {name, peak: +peak.toFixed(3), rms: +Math.sqrt(sum / n).toFixed(4), secs: +(lastLoud / 48000).toFixed(2), nan: Number.isNaN(peak)};
}
window.PPBFX = {sfx, unlock: ctx, sparks, tear, warm, lite: LITE, names: Object.keys(S), render};
})();
