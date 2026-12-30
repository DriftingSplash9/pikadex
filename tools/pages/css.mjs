// v89: a small reader for pages/app.css, used by check.mjs (7) and by hand. It keeps every rule's place in the file, so a finding names a line.
//   node tools/pages/css.mjs           what the style file holds, any style that can never show, and any name nothing uses
// "Can never show" means: the same selector sets the same property again later (or with !important), in a place that always applies
// when the first one does. It only reports what is certain; two different selectors that hit the same element are not compared.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// comments blanked out (same length, line breaks kept), strings and url() left alone
export function blank(t) {
  let o = '', i = 0;
  while (i < t.length) {
    const c = t[i];
    if (c === '/' && t[i + 1] === '*') { let e = t.indexOf('*/', i + 2); e = e < 0 ? t.length : e + 2; o += t.slice(i, e).replace(/[^\n]/g, ' '); i = e; }
    else if (c === '"' || c === "'") { let e = i + 1; while (e < t.length && t[e] !== c) e += t[e] === '\\' ? 2 : 1; o += t.slice(i, e + 1); i = e + 1; }
    else { o += c; i++; }
  }
  return o;
}
// cut at sep, but not inside brackets or strings; each piece is [text, start]
export function cut(t, sep, from = 0) {
  const out = []; let d = 0, s = 0, q = '';
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue; }
    if (c === '"' || c === "'") q = c; else if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--;
    else if (c === sep && !d) { out.push([t.slice(s, i), from + s]); s = i + 1; } }
  out.push([t.slice(s), from + s]); return out;
}
const norm = s => s.replace(/\s+/g, ' ').replace(/\s*([>+~,])\s*/g, '$1').trim();
// rules in file order: {ctx: ['@media ...'], sel: [...], decls: [{prop, val, imp, start, end}], start, open, end}. A rule inside @keyframes has kf: true.
export function parse(text) {
  const t = blank(text), rules = [], blocks = [];
  (function walk(i, end, ctx, kf) {
    while (i < end) {
      while (i < end && /[\s;]/.test(t[i])) i++;
      if (i >= end) return;
      let j = i, q = '', d = 0;
      for (; j < end; j++) { const c = t[j]; if (q) { if (c === '\\') j++; else if (c === q) q = ''; continue; }
        if (c === '"' || c === "'") q = c; else if (c === '(') d++; else if (c === ')') d--; else if (!d && (c === '{' || c === ';')) break; }
      if (j >= end) throw new Error('unclosed rule near line ' + lineOf(t, i));
      if (t[j] === ';') { i = j + 1; continue; }
      let k = j + 1, n = 1; q = '';
      for (; k < end && n; k++) { const c = t[k]; if (q) { if (c === '\\') k++; else if (c === q) q = ''; continue; } if (c === '"' || c === "'") q = c; else if (c === '{') n++; else if (c === '}') n--; }
      if (n) throw new Error('unclosed { at line ' + lineOf(t, i));
      const head = t.slice(i, j), at = head.trim();
      if (/^@(media|supports|container|layer)/.test(at) || /^@(-webkit-)?keyframes/.test(at)) { blocks.push({ at: norm(at), start: i, open: j, end: k, depth: ctx.length }); walk(j + 1, k - 1, [...ctx, norm(at)], kf || /keyframes/.test(at)); }
      else { const decls = cut(t.slice(j + 1, k - 1), ';', j + 1).filter(([x]) => x.trim()).map(([x, s]) => { const c = x.indexOf(':'), v = x.slice(c + 1).trim(), prop = x.slice(0, c).trim();
          return { prop: prop.startsWith('--') ? prop : prop.toLowerCase(), val: v.replace(/\s*!important$/i, ''), imp: /!important$/i.test(v), start: s + x.search(/\S/), end: s + x.length }; });
        rules.push({ ctx, kf, sel: cut(head, ',').map(([x]) => norm(x)), decls, start: i, open: j, end: k }); }
      i = k;
    }
  })(0, t.length, [], false);
  return { rules, blocks, text };
}
export const lineOf = (t, i) => t.slice(0, i).split('\n').length;

// which longer names a short one also sets (only the ones where the short one always resets all of them)
const box = p => ['top', 'right', 'bottom', 'left'].map(s => `${p}-${s}`), logical = p => ['inline', 'block'].flatMap(a => [`${p}-${a}`, `${p}-${a}-start`, `${p}-${a}-end`]);
const side = ['top', 'right', 'bottom', 'left'], W = ['width', 'style', 'color'];
export const COVERS = { margin: [...box('margin'), ...logical('margin')], padding: [...box('padding'), ...logical('padding')], inset: side,
  background: ['background-color', 'background-image', 'background-position', 'background-size', 'background-repeat', 'background-attachment', 'background-origin', 'background-clip'],
  border: [...side.flatMap(s => [`border-${s}`, ...W.map(w => `border-${s}-${w}`)]), ...W.map(w => `border-${w}`), 'border-image'],
  ...Object.fromEntries(side.map(s => [`border-${s}`, W.map(w => `border-${s}-${w}`)])), ...Object.fromEntries(W.map(w => [`border-${w}`, side.map(s => `border-${s}-${w}`)])),
  'border-radius': ['top-left', 'top-right', 'bottom-left', 'bottom-right'].map(c => `border-${c}-radius`), overflow: ['overflow-x', 'overflow-y'], gap: ['row-gap', 'column-gap'],
  flex: ['flex-grow', 'flex-shrink', 'flex-basis'], font: ['font-size', 'font-family', 'font-weight', 'font-style', 'line-height', 'font-variant', 'font-stretch', 'font-variant-numeric'],
  animation: ['name', 'duration', 'delay', 'timing-function', 'iteration-count', 'direction', 'fill-mode', 'play-state'].map(x => `animation-${x}`),
  transition: ['property', 'duration', 'delay', 'timing-function'].map(x => `transition-${x}`), outline: W.map(w => `outline-${w}`),
  'grid-area': ['grid-row', 'grid-column', 'grid-row-start', 'grid-row-end', 'grid-column-start', 'grid-column-end'], 'grid-row': ['grid-row-start', 'grid-row-end'], 'grid-column': ['grid-column-start', 'grid-column-end'],
  'place-items': ['align-items', 'justify-items'], 'place-content': ['align-content', 'justify-content'], 'place-self': ['align-self', 'justify-self'], 'text-decoration': ['text-decoration-line', 'text-decoration-color', 'text-decoration-style'], 'list-style': ['list-style-type', 'list-style-position', 'list-style-image'] };
export const covers = (a, b) => a === b || (COVERS[a] || []).includes(b);
// values some browsers may not know: they can fail, and then the earlier style is the fallback that shows
const NEW = /\d(d|s|l)v[hwib]|color-mix|light-dark|oklch|oklab|lab\(|lch\(|-webkit-|-moz-|linear\(|\bclip\b|fit-content|stretch|cq[whib]|env\(|image-set|safe |anchor|paint\(|subgrid|round\(|text-wrap|balance|pretty/i;
const NEWSEL = /:has\(|::-webkit|::-moz|:popover|:state|::part|::view/;
const pre = (a, b) => a.length <= b.length && a.every((x, i) => x === b[i]);   // context a always applies when b does

// styles that can never show: [{rule, decl, by}]
export function dead(css) {
  const by = new Map();   // selector -> its declarations
  css.rules.forEach((r, ri) => { if (r.kf || r.sel[0].startsWith('@')) return; for (const s of r.sel) for (const d of r.decls) { if (!by.has(s)) by.set(s, []); by.get(s).push({ ...d, ri, ctx: r.ctx, d, list: r.sel }); } });
  const out = [];
  css.rules.forEach((r, ri) => { if (r.kf || r.sel[0].startsWith('@')) return;
    for (const d of r.decls) { let killer = null;
      if (r.sel.every(s => { const k = by.get(s).find(e => e.d !== d && covers(e.prop, d.prop) && pre(e.ctx, r.ctx) && (e.imp > d.imp || (e.imp === d.imp && e.start > d.start)) && !NEW.test(e.val) && !(e.list.length > 1 && e.list.some(x => NEWSEL.test(x)))); killer ||= k; return k; })) out.push({ rule: r, decl: d, by: killer }); } });
  return out;
}

// class and id names in the style file that no page, script or server file mentions: [{name, start}]
// MADE: names the scripts put together from pieces (f-RH, t-spark, lv3 ...), so a plain search can't find them
const MADE = /^(f|sr|r|hint|fb|t)-|^(m-bf|lv|d|n|f)\d$/;
export function codeWords() {
  let code = ''; const add = d => { for (const f of fs.readdirSync(path.join(ROOT, d))) if (/\.(m?js|html)$/.test(f)) code += '\n' + fs.readFileSync(path.join(ROOT, d, f), 'utf8'); };
  add('pages'); add('public'); add('src'); return new Set(code.match(/[A-Za-z_][\w-]*/g));
}
export function unused(css, words) {
  const seen = new Set(), out = [];
  for (const r of css.rules) if (!r.kf) for (const s of r.sel) for (const m of s.replace(/"[^"]*"/g, '').matchAll(/[.#]([A-Za-z_][\w-]*)/g)) {
    if (seen.has(m[1])) continue; seen.add(m[1]); if (!words.has(m[1]) && !MADE.test(m[1])) out.push({ name: m[0], start: r.start }); }
  return out;
}
// the copy the browser gets: the same rules without the notes
export function strip(text) {
  const t = blank(text); let o = '', i = 0;
  while (i < text.length) { if (text[i] === '/' && text[i + 1] === '*' && t[i] === ' ') { const e = text.indexOf('*/', i + 2); i = e < 0 ? text.length : e + 2; } else o += text[i++]; }
  return o.replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n').trimStart();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = fs.readFileSync(process.argv[2] || path.join(ROOT, 'pages/app.css'), 'utf8').replace(/\r\n/g, '\n'), css = parse(text), bad = dead(css);
  for (const b of bad) console.log(`line ${lineOf(text, b.decl.start)}: ${b.decl.prop} (${b.rule.sel.join(',').slice(0, 80)}) is always replaced by line ${lineOf(text, b.by.start)}`);
  for (const u of unused(css, codeWords())) console.log(`line ${lineOf(text, u.start)}: nothing uses ${u.name}`);
  const n = css.rules.filter(r => !r.kf);
  console.log(`${text.length} characters, ${n.length} rules, ${n.reduce((a, r) => a + r.decls.length, 0)} styles, ${(blank(text).match(/!important/g) || []).length} !important, ${bad.length} that can never show`);
}
