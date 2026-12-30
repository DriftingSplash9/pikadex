# Cuts Ripparoo's sounds and music (docs/music.md): python -I tools/ripparoo/sounds.py <folder with the originals> <repo root>
# Sounds: every clip goes into one small file, public/rip/sounds.mp3, with a click at 0.1 s so the page can find how much silence its mp3 decoder adds.
# The clip table printed at the end belongs in public/ripfx.js (CLIPS). Music: as tools/battlefx/music.py, the loop is followed by its own first second.
import json, os, subprocess, sys
import numpy as np
src, root = sys.argv[1:3]
SR = 44100
def load(f, ch=1):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{src}/{f}', '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], check=True, capture_output=True).stdout
    return np.frombuffer(r, '<f4').reshape(-1, ch).copy()
def high(x, hz):  # takes the rumble off, gently
    F = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(F / np.sqrt(1 + (hz / np.maximum(f, 1)) ** 4), len(x))
CLIPS = [  # name, file, from, seconds, rumble cut (Hz), loudest 50 ms (dB)
    ('rustle1', 'fs/269338.mp3', .02, .75, 250, -21), ('rustle2', 'fs/269338.mp3', 2.0, .8, 250, -21),
    ('tear1', 'fs/860264.mp3', 1.45, .75, 180, -15), ('tear2', 'fs/144173.mp3', 1.15, .62, 180, -16),
    ('out1', 'kenney/cards-pack-take-out-1.ogg', 0, .42, 200, -19), ('out2', 'kenney/cards-pack-take-out-2.ogg', 0, .5, 200, -19),
    ('slide1', 'kenney/card-slide-1.ogg', .06, .26, 110, -20), ('slide2', 'kenney/card-slide-3.ogg', .02, .26, 110, -20), ('slide3', 'kenney/card-slide-4.ogg', 0, .28, 110, -20),
    ('slide4', 'kenney/card-slide-5.ogg', .04, .26, 110, -20), ('slide5', 'kenney/card-slide-8.ogg', .16, .3, 110, -20),
    ('flip1', 'kenney/card-place-1.ogg', .08, .24, 110, -18), ('flip2', 'kenney/card-place-2.ogg', .03, .26, 110, -18), ('flip3', 'kenney/card-place-4.ogg', .18, .26, 110, -18),
    ('fan', 'kenney/card-fan-1.ogg', .1, .56, 150, -20), ('square', 'kenney/card-shove-4.ogg', .16, .5, 110, -20),
    ('foil', 'fs/337524.mp3', 1.4, .9, 1500, -26),
    ('kalimba', 'fs/691805.mp3', 0, 1.7, 90, -16), ('glock', 'fs/693357.mp3', 0, 1.6, 200, -20),
]
parts = [np.zeros(int(SR * .1)), np.r_[np.full(3, .9), np.zeros(int(SR * .15) - 3)]]; at = .25; table = {}
for name, f, t, d, hz, db in CLIPS:
    x = high(load(f)[:, 0], hz)[int(t * SR):int((t + d) * SR)]
    w = int(.05 * SR); rms = max(np.sqrt((x[i:i + w] ** 2).mean()) for i in range(0, max(1, len(x) - w), w // 2)); x = x * 10 ** (db / 20) / rms
    top = abs(x).max()
    if top > .8: x = np.tanh(x / .8) * .8  # the sharpest clicks are rounded off
    a, z = int(.004 * SR), int(min(.12, d * .3) * SR)
    if name in ('kalimba', 'glock'): a = int(.001 * SR); z = int(.5 * SR)
    x[:a] *= np.linspace(0, 1, a); x[-z:] *= np.linspace(1, 0, z) ** 1.5
    table[name] = [round(at, 4), round(len(x) / SR, 4)]; parts += [x, np.zeros(int(.08 * SR))]; at += (len(x) + int(.08 * SR)) / SR
    print(f'{name:9} {f:34} peak {abs(x).max():.2f}')
y = np.concatenate(parts).astype('<f4'); out = f'{root}/public/rip'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '64k', f'{out}/sounds.mp3'], input=y.tobytes(), check=True)
print('sounds.mp3', round(len(y) / SR, 2), 's', os.path.getsize(f'{out}/sounds.mp3'), 'bytes'); print(json.dumps(table).replace('"', ''))
for name, f, db in (('stroll', 'mus/cozy_puzzle_in-game_1_bpm118.ogg', -7), ('sunny', 'mus/cozy_puzzle_title_bpm95.ogg', -7)):  # both files are whole loops
    x = load(f, 2); n = len(x); y = np.concatenate([x, x[:SR]]) * 10 ** (db / 20)
    for ext, how in (('ogg', ['-ar', '48000', '-c:a', 'libopus', '-b:a', '40k', '-cutoff', '12000', '-frame_duration', '60']), ('mp3', ['-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '64k'])):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-map_metadata', '-1', *how, f'{out}/{name}.{ext}'], input=y.astype('<f4').tobytes(), check=True)
        print(name, ext, 'loop', round(n / SR, 6), 'jump at the seam', round(float(abs(x[-1] - x[0]).max()), 3), 'level', round(float(20 * np.log10(np.sqrt((y ** 2).mean()))), 1), os.path.getsize(f'{out}/{name}.{ext}'), 'bytes')
