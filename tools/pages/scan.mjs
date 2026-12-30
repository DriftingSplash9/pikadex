// A small JavaScript reader for tools/pages/check.mjs: splits a script's top-level statements (one function level deep, the
// way the page bundles are wrapped) and lists, for each, the names it declares and the names it uses. Not a full parser:
// it understands strings, template literals, comments and regular expressions well enough for this site's own code.
export function scan(text, START, END){
const lines = text.split(/\r?\n/);
const body = lines.slice(START - 1, END).join('\n');
const lineAt = []; { let l = START; for (let i = 0; i < body.length; i++) { lineAt[i] = l; if (body[i] === '\n') l++; } }
// lexer: produce tokens {t:'w'|'p'|'s', v, i}
const toks = []; let i = 0; const n = body.length;
const KW_BEFORE_RE = new Set(['return','typeof','case','do','else','in','of','new','delete','void','throw','instanceof','yield','await']);
function prevSig(){ for (let k = toks.length - 1; k >= 0; k--) return toks[k]; return null; }
function regexOk(){ const p = prevSig(); if (!p) return true; if (p.t === 'w') return KW_BEFORE_RE.has(p.v); if (p.t === 's') return false; return !(p.v === ')' || p.v === ']' || p.v === '}'); }
const tplStack = []; // brace depth at which a ${ opened
let depth = 0;
function lexTemplate(){ // at i just after ` or after } closing ${
  while (i < n){ const c = body[i];
    if (c === '\\'){ i += 2; continue; }
    if (c === '`'){ i++; toks.push({t:'s', v:'`', i}); return 'end'; }
    if (c === '$' && body[i+1] === '{'){ i += 2; tplStack.push(depth); depth++; toks.push({t:'p', v:'{', i, tpl:true}); return 'expr'; }
    i++; }
}
while (i < n){
  const c = body[i];
  if (c === ' ' || c === '\t' || c === '\r' || c === '\n'){ i++; continue; }
  if (c === '/' && body[i+1] === '/'){ while (i < n && body[i] !== '\n') i++; continue; }
  if (c === '/' && body[i+1] === '*'){ i = body.indexOf('*/', i + 2) + 2; continue; }
  if (c === '"' || c === "'"){ const s = i; i++; while (i < n && body[i] !== c){ if (body[i] === '\\') i++; i++; } i++; toks.push({t:'s', v:'str', i:s}); continue; }
  if (c === '`'){ i++; toks.push({t:'s', v:'`', i}); lexTemplate(); continue; }
  if (c === '/' && regexOk()){ const s = i; i++; let cls = false; while (i < n){ const d = body[i]; if (d === '\\'){ i += 2; continue; } if (d === '[') cls = true; else if (d === ']') cls = false; else if (d === '/' && !cls) break; else if (d === '\n') throw new Error('regex newline at line ' + lineAt[s]); i++; } i++; while (/[a-z]/.test(body[i])) i++; toks.push({t:'s', v:'re', i:s}); continue; }
  if (/[A-Za-z_$]/.test(c)){ const s = i; while (i < n && /[\w$]/.test(body[i])) i++; toks.push({t:'w', v: body.slice(s, i), i:s}); continue; }
  if (/[0-9]/.test(c)){ const s = i; while (i < n && /[\w.]/.test(body[i])) i++; toks.push({t:'s', v:'num', i:s}); continue; }
  if (c === '{'){ depth++; toks.push({t:'p', v:'{', i}); i++; continue; }
  if (c === '}'){ if (tplStack.length && tplStack[tplStack.length-1] === depth - 1){ tplStack.pop(); depth--; i++; toks.push({t:'p', v:'}', i, tpl:true}); lexTemplate(); continue; } depth--; toks.push({t:'p', v:'}', i}); i++; continue; }
  if (c === '.' && body[i+1] === '.' && body[i+2] === '.'){ toks.push({t:'p', v:'...', i}); i += 3; continue; }
  toks.push({t:'p', v:c, i}); i++;
}
// split into top-level statements: boundaries at depth 0 ';' or a '}' closing a depth-0 block when the statement began with function/if/for/{ etc.
const items = []; let cur = [], d = 0, par = 0;
const flush = () => { if (cur.length) items.push(cur); cur = []; };
for (let k = 0; k < toks.length; k++){
  const t = toks[k]; cur.push(t);
  if (t.t === 'p'){ if (t.v === '{') d++; else if (t.v === '}') d--; else if (t.v === '(' || t.v === '[') par++; else if (t.v === ')' || t.v === ']') par--; }
  if (d === 0 && par === 0){
    if (t.v === ';' && t.t === 'p'){ flush(); continue; }
    if (t.v === '}' && t.t === 'p'){
      const f = cur[0].v, nx = toks[k+1];
      const isDecl = (f === 'function' || f === 'async' || f === 'class' || f === 'if' || f === 'for' || f === 'while' || f === 'try' || f === '{');
      const cont = nx && nx.t === 'w' && (nx.v === 'else' || nx.v === 'catch' || nx.v === 'finally');
      if (isDecl && !cont){ flush(); continue; }
    }
  }
}
flush();
// declared names per item
const out = items.map(ts => {
  const a = ts[0].i, b = ts[ts.length-1].i;
  const decl = []; const f = ts[0].v;
  if (f === 'function') decl.push(ts[1].v === '*' ? ts[2].v : ts[1].v);
  else if (f === 'async' && ts[1].v === 'function') decl.push(ts[2].v);
  else if (f === 'class') decl.push(ts[1].v);
  else if (f === 'const' || f === 'let' || f === 'var'){
    // names at depth 0 after the keyword or after a depth-0 comma
    let dd = 0, expect = true;
    for (let k = 1; k < ts.length; k++){ const t = ts[k];
      if (t.t === 'p'){ if ('{(['.includes(t.v)) { if (expect && dd === 0 && (t.v === '{' || t.v === '[')){ // destructuring
            let e = 1, m = k + 1; for (; m < ts.length && e; m++){ if ('{(['.includes(ts[m].v) && ts[m].t==='p') e++; else if ('})]'.includes(ts[m].v) && ts[m].t==='p') e--; else if (ts[m].t === 'w' && e === 1 && ts[m+1] && (ts[m+1].v === ',' || ts[m+1].v === '}' || ts[m+1].v === ']' || ts[m+1].v === '=')) decl.push(ts[m].v); }
            k = m - 1; expect = false; continue; }
          dd++; } else if ('})]'.includes(t.v)) dd--; else if (t.v === ',' && dd === 0) expect = true; else if (t.v === '=') expect = false; continue; }
      if (t.t === 'w' && expect && dd === 0){ decl.push(t.v); expect = false; }
    }
  }
  const used = new Set();
  for (let k = 0; k < ts.length; k++){ const t = ts[k]; if (t.t !== 'w') continue; const p = ts[k-1]; if (p && p.t === 'p' && p.v === '.' ) continue; const nx = ts[k+1]; if (nx && nx.t === 'p' && nx.v === ':' && p && (p.v === '{' || p.v === ',')) continue; used.add(t.v); }
  return {from: lineAt[a], to: lineAt[b], head: body.slice(a, Math.min(a + 90, body.indexOf('\n', a) > 0 ? body.indexOf('\n', a) : a + 90)), decl, used: [...used]};
});
return out;
}
