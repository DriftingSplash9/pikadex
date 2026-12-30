// v48 (17 Dec 2026): the "Text size" setting (Menu → 👓 Easy to see). Every reading-size font in the site's CSS is written
// as calc(Npx*var(--ts)), and public/see.js sets --ts to 1, 1.15 or 1.3 on <html>. Sizes from 11px up to 19.5px are scaled; smaller
// ones are drawn art (pack wrappers, slabs, Battle mat labels) and 20px and up are already large, so both stay as they are.
//
//   node tools/a11y/scale-fonts.mjs          rewrite the files (safe to run again: written sizes are skipped)
//   node tools/a11y/scale-fonts.mjs --check  exit 1 if a reading-size font is still a plain px value (tools/pages/check.mjs runs this)
//
// A rule can opt out with the comment /*ts-fixed*/ inside its declaration block (for text drawn inside fixed-size art).
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const FILES = ['pages/app.css', 'public/shop.js', 'public/battle.js', 'public/deckschool.js', 'public/deckguide.js', 'public/fx.js'];
const MIN = 11, MAX = 19.5;
const inRange = n => n >= MIN && n <= MAX;
// font-size:13px  |  font:700 13px/1.2 var(--f-body)  (the size is the px number right before an optional /line-height)
const RE_FS = /(font-size\s*:\s*)(\d+(?:\.\d+)?)px(?![\w)*])/g;
const RE_SH = /(font\s*:\s*(?:[a-z-]+\s+|\d{3}\s+)*)(\d+(?:\.\d+)?)px(?=[\s/])/g;
// the declaration block a match sits in (from the last { before it to the next }), to honour /*ts-fixed*/
const blockOf = (t, i) => { const a = t.lastIndexOf('{', i), b = t.indexOf('}', i); return t.slice(a < 0 ? 0 : a, b < 0 ? t.length : b); };
export function transform(t){
  let n = 0; const left = [];
  const rep = (m, pre, num, off, all) => { const v = +num; if (!inRange(v)) return m; if (blockOf(all, off).includes('/*ts-fixed*/')) return m; n++; return `${pre}calc(${num}px*var(--ts))`; };
  t = t.replace(RE_FS, rep).replace(RE_SH, rep);
  for (const re of [RE_FS, RE_SH]) for (const m of t.matchAll(re)) if (inRange(+m[2]) && !blockOf(t, m.index).includes('/*ts-fixed*/')) left.push(m[0]);
  return {t, n, left};
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)){
  const check = process.argv.includes('--check'); let bad = 0;
  for (const f of FILES){
    const p = path.join(ROOT, f), src = fs.readFileSync(p, 'utf8'), {t, n} = transform(src);
    if (check){ if (n){ bad += n; console.error(`FAIL ${f}: ${n} reading-size font(s) in plain px; run node tools/a11y/scale-fonts.mjs (or mark the rule /*ts-fixed*/)`); } }
    else { if (n) fs.writeFileSync(p, t); console.log(`${f}: ${n} font size(s) now follow the Text size setting`); }
  }
  if (check){ if (bad) process.exit(1); console.log('fonts: every reading-size font follows the Text size setting'); }
}
