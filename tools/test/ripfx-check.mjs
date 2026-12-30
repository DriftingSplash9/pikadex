// Ripparoo's own sounds and music (public/ripfx.js, v169): every sound the page asks for is there, every clip lies inside the sound file,
// every track and recording is in docs/music.md, and Battle keeps its own. How it behaves in a browser: tools/test/ripfx-light.py.
import fs from 'node:fs'; import path from 'node:path'; import {fileURLToPath} from 'node:url';
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), rd = f => fs.readFileSync(path.join(R, f), 'utf8'), size = f => fs.existsSync(path.join(R, f)) ? fs.statSync(path.join(R, f)).size : 0;
let bad = 0; const ok = (c, t) => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + t); };
const js = rd('public/ripfx.js'), doc = rd('docs/music.md'), src = ['pages/packs.js', 'pages/core.js', 'public/shop.js'].map(rd).join('\n');
const clips = Object.fromEntries([...js.match(/const CLIPS = \{(.+?)\};/)[1].matchAll(/(\w+): \[([\d.]+), ([\d.]+)\]/g)].map(m => [m[1], [+m[2], +m[3]]]));
const body = js.match(/const S = \{([\s\S]+?)\n\};/)[1], names = [...body.matchAll(/^ {2}(\w+)\(\)\{/gm)].map(m => m[1]), fxNames = [...rd('public/fx.js').match(/const S = \{([\s\S]+?)\n\};/)[1].matchAll(/^ {2}(\w+)\(/gm)].map(m => m[1]);
const asked = [...new Set([...src.matchAll(/\bsfx\.(\w+)\(/g)].map(m => m[1]))].filter(n => n !== 'unlock');
ok(asked.length > 8 && asked.every(n => names.includes(n) || fxNames.includes(n)), `every sound asked for exists (${asked.join(', ')})`);
ok(['rustle', 'tear', 'pop', 'deal', 'flip', 'hit', 'big', 'ultra', 'done', 'twinkle', 'click', 'chime'].every(n => names.includes(n)), 'all twelve old game-machine sounds are replaced');
const used = [...js.matchAll(/one\('(\w+)', (\d)\)/g)].flatMap(m => Array.from({length: +m[2]}, (_, i) => m[1] + (i + 1))).concat([...js.matchAll(/clip\('(\w+)'/g)].map(m => m[1]));
ok(used.length > 15 && used.every(n => clips[n]), 'every clip that is played is in the table');
const bytes = size('public/rip/sounds.mp3'), secs = bytes * 8 / 64000; let end = 0; ok(Object.values(clips).every(([a, l]) => { const good = a >= end && l > .1; end = a + l; return good; }) && end < secs, `the clips follow each other and end inside the file (${end.toFixed(2)} of ${secs.toFixed(2)} s)`);
ok(bytes > 20000 && bytes < 130000, `the sound file is small (${Math.round(bytes / 1024)} KB)`);
const tunes = [...js.match(/const TUNES = \{(.+?)\};/)[1].matchAll(/(\w+): \{len/g)].map(m => m[1]);
ok(tunes.length === 2 && tunes.every(n => ['ogg', 'mp3'].every(x => size(`public/rip/${n}.${x}`) > 1e5 && doc.includes(`rip/${n}.${x}`))), 'every track is there twice and named in docs/music.md');
ok(fs.readdirSync(path.join(R, 'public/rip')).every(f => doc.includes('rip/' + f)), 'nothing in public/rip is missing from docs/music.md');
for (const [, , f] of rd('tools/ripparoo/sounds.py').matchAll(/\('(\w+)', 'fs\/(\d+)\.mp3'/g)) if (!doc.includes(`/s/${f}/`)) ok(false, `recording ${f} is not in docs/music.md`);
const at = s => rd('public/packs.html').indexOf(s); ok(at('/fx.js?') > 0 && at('/fx.js?') < at('/ripfx.js?') && at('/ripfx.js?') < at('/shop.js?'), 'the Packs page loads it between fx.js and shop.js');
ok(!rd('public/battle.html').includes('ripfx') && !rd('public/app.html').includes('ripfx'), 'no other page loads it');
ok(!/if \(!hit && !big\) sfx\.hit/.test(src), 'a card that is only new rings no chime');
console.log(bad ? `${bad} FAILED` : 'ripfx: all good'); process.exit(bad ? 1 : 0);
