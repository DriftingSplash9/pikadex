// Drawn stand-ins for card pictures, so the demo shows no scans or official artwork: a plain card with the name, the number and a
// pattern worked out from both, in the colour of the card's type.
const TYPES = { G: ['#5fae57', '#d8f0c8'], R: ['#e2603a', '#ffdcc2'], W: ['#3b8fd6', '#cfe8fb'], L: ['#e0aa1c', '#fff2bd'], P: ['#9a5fc0', '#ecd9f7'], F: ['#b5682f', '#f3dcc3'],
  D: ['#3d4757', '#c5ccd8'], M: ['#7d8c99', '#e3e9ee'], N: ['#a08a34', '#efe6bd'], Y: ['#d9669c', '#fbdcea'], C: ['#9a958a', '#eeebe3'], T: ['#4b7fa8', '#dfeaf3'], E: ['#4f8f86', '#d9efeb'] };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * 2}" height="${h * 2}" font-family="Trebuchet MS,Segoe UI,Helvetica,sans-serif">${body}</svg>`;

export function cardSvg({ name, num, total, set, type }) {
  const [a, b] = TYPES[type] || TYPES.C; let h = hash(name + '|' + set); const r = n => { h = Math.imul(h ^ (h >>> 15), 2246822519) + 0x9e3779b9 >>> 0; return h % n; };
  const hills = [0, 1, 2].map(i => { const y = 118 + i * 22 + r(10), q = 40 + r(80), p = 150 + r(70); return `<path d="M14 ${y}Q${q} ${y - 34 - r(18)} 122 ${y}T231 ${y - r(16)}V178H14Z" fill="${a}" opacity="${.22 + i * .2}"/>` + (i === 1 ? `<circle cx="${p}" cy="${52 + r(26)}" r="${13 + r(10)}" fill="#fff" opacity=".85"/>` : ''); }).join('');
  const dots = Array.from({ length: 9 }, () => `<circle cx="${22 + r(200)}" cy="${40 + r(70)}" r="${1 + r(3)}" fill="#fff" opacity=".7"/>`).join('');
  const long = name.length > 17 ? ` textLength="190" lengthAdjust="spacingAndGlyphs"` : '';
  return svg(245, 342, `<rect width="245" height="342" rx="12" fill="${a}"/><rect x="8" y="8" width="229" height="326" rx="7" fill="${b}"/>
<text x="16" y="26" font-size="15" font-weight="700" fill="#20242e"${long}>${esc(name)}</text>
<clipPath id="c"><rect x="14" y="34" width="217" height="144" rx="5"/></clipPath><g clip-path="url(#c)"><rect x="14" y="34" width="217" height="144" fill="${a}" opacity=".35"/>${hills}${dots}</g>
<rect x="14" y="34" width="217" height="144" rx="5" fill="none" stroke="${a}" stroke-width="2"/>
<g fill="${a}" opacity=".32"><rect x="16" y="196" width="150" height="9" rx="4"/><rect x="16" y="214" width="212" height="6" rx="3"/><rect x="16" y="226" width="186" height="6" rx="3"/><rect x="16" y="252" width="126" height="9" rx="4"/><rect x="16" y="270" width="204" height="6" rx="3"/></g>
<text x="16" y="322" font-size="10" fill="#3a4150">${esc(set)}</text><text x="229" y="322" font-size="10" text-anchor="end" fill="#3a4150">${esc(num)}${total ? '/' + esc(total) : ''}</text>`);
}
export function boxSvg(label = 'Sample product') {
  const h = hash(label) % 360;
  return svg(200, 200, `<path d="M30 62 100 34l70 28v82l-70 30-70-30Z" fill="hsl(${h} 45% 52%)"/><path d="M30 62l70 28 70-28-70-28Z" fill="hsl(${h} 55% 72%)"/><path d="M100 90v84l70-30V62Z" fill="hsl(${h} 45% 42%)"/>`);
}
