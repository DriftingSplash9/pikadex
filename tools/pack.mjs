// v166: packs a copy of the site for a deploy, so phones download less. The files in public/ stay as they are written.
//   node tools/pack.mjs <folder with a public/ inside>      (tools/deploy.mjs runs it on its temp copy; never on the repo itself)
// 1. .js and .css lose their comments and spaces (esbuild, which comes with wrangler). No name is changed: the page scripts
//    share names between files.
// 2. Each one, and the data files a page asks for, gets a ready-made Brotli copy at public/br/<path>.br at the strongest setting.
//    Cloudflare compresses on the fly at a quicker, weaker one. src/worker.js (packed) sends the copy to browsers that take it.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const brotli = promisify(zlib.brotliCompress), C = zlib.constants;
// what the oldest browsers we care for can read (iPhone XR on iOS 16.4 or later)
const TARGET = ['safari16.4', 'chrome109', 'firefox115'];
export const PROBE = 'packed files arrive whole\n';
const JSON_FILES = /^(sets\/[^/]+|sets|catalog|setinfo|cardtypes|cupdecks|deckguide|deckschool|store)\.json$/;

// esbuild sits beside wrangler: WRANGLER's own folder, this repo's node_modules, or the newest one npx keeps
export function findEsbuild() {
  const mods = [], e = process.env.WRANGLER, up = p => { const i = p.replace(/\\/g, '/').lastIndexOf('/node_modules/'); return i < 0 ? null : p.slice(0, i + 13); };
  if (e && up(e)) mods.push(up(e));
  mods.push(path.join(REPO, 'node_modules'));
  const npx = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), '.npm'), process.platform === 'win32' ? 'npm-cache/_npx' : '_npx');
  const ver = d => { try { return JSON.parse(fs.readFileSync(path.join(d, 'esbuild', 'package.json'), 'utf8')).version.split('.').map(Number); } catch { return null; } };
  mods.push(...(fs.existsSync(npx) ? fs.readdirSync(npx) : []).map(d => path.join(npx, d, 'node_modules')).map(d => ({ d, v: ver(d) })).filter(x => x.v)
    .sort((a, b) => b.v[0] - a.v[0] || b.v[1] - a.v[1] || b.v[2] - a.v[2]).map(x => x.d));
  for (const m of mods) { try { return createRequire(path.join(m, 'x.js'))('esbuild'); } catch {} }
  throw new Error('no esbuild found: run `npx wrangler --version` once, or set WRANGLER to its bin/wrangler.js');
}

export async function pack(dir) {
  const PUB = path.join(path.resolve(dir), 'public');
  if (path.resolve(dir) === REPO) throw new Error('pack works on a copy, not on the repo');
  const es = findEsbuild(), files = [];
  const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name), rel = path.relative(PUB, p).split(path.sep).join('/');
    if (e.isDirectory()) { if (!/^(bd|dex|br)$/.test(rel)) walk(p); } else if (/\.(js|css)$/.test(rel) || JSON_FILES.test(rel)) files.push(rel); } };
  walk(PUB);
  const rows = await Promise.all(files.map(async rel => {
    const p = path.join(PUB, rel), src = fs.readFileSync(p); let out = src;
    if (/\.js$/.test(rel)) out = Buffer.from((await es.transform(src.toString('utf8'), { loader: 'js', minifyWhitespace: true, minifySyntax: true, minifyIdentifiers: false, legalComments: 'none', charset: 'utf8', target: TARGET })).code);
    else if (/\.css$/.test(rel)) out = Buffer.from((await es.transform(src.toString('utf8'), { loader: 'css', minifyWhitespace: true, legalComments: 'none', charset: 'utf8' })).code);
    if (out !== src) fs.writeFileSync(p, out);
    const br = await brotli(out, { params: { [C.BROTLI_PARAM_QUALITY]: 11, [C.BROTLI_PARAM_LGWIN]: 22, [C.BROTLI_PARAM_SIZE_HINT]: out.length } });
    const to = path.join(PUB, 'br', rel + '.br'); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, br);
    return { rel, raw: src.length, min: out.length, br: br.length };
  }));
  // a small public file, so the outside check after a deploy can see that a ready-made copy arrives readable
  fs.writeFileSync(path.join(PUB, 'packed.txt'), PROBE); fs.writeFileSync(path.join(PUB, 'br', 'packed.txt.br'), await brotli(Buffer.from(PROBE)));
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  if (!process.argv[2]) { console.error('usage: node tools/pack.mjs <folder with a public/ inside>'); process.exit(1); }
  const t = Date.now(), rows = await pack(process.argv[2]), sum = k => rows.reduce((n, r) => n + r[k], 0), kb = n => Math.round(n / 1000) + ' KB';
  for (const r of rows.filter(r => r.br > 40000).sort((a, b) => b.br - a.br)) console.log(`  ${r.rel.padEnd(22)} ${kb(r.raw)} -> ${kb(r.br)}`);
  console.log(`packed ${rows.length} files, ${kb(sum('raw'))} -> ${kb(sum('br'))}, in ${((Date.now() - t) / 1000).toFixed(1)} s`);
}
