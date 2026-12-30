/* My account → Download my data / Delete my account (src/mydata.js has the server side). The zip is made here in the browser, stored
   without compression (photos are compressed already), so nothing about the person goes anywhere but their own device. */
(() => {
'use strict';
const $ = s => document.querySelector(s), ME = window.PPB_ME || {id: '', name: '', role: ''};
const say = (el, text, ok) => { el.textContent = text; el.className = 'msg ' + (ok === true ? 'ok' : ok === false ? 'bad' : ''); };
const CRC = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++){ let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
// files: [{name, bytes}] -> a zip Blob
function zip(files){
  const enc = new TextEncoder(), out = [], dir = [], d = new Date(); let at = 0, dirLen = 0;
  const time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, date = d.getFullYear() - 1980 << 9 | d.getMonth() + 1 << 5 | d.getDate();
  for (const f of files){
    const name = enc.encode(f.name), n = f.bytes.length, crc = crc32(f.bytes), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
    h.setUint32(0, 0x04034b50, true); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true);
    for (const [v, o] of [[h, 4], [c, 6]]){ v.setUint16(o, 20, true); v.setUint16(o + 2, 0x0800, true); v.setUint16(o + 6, time, true); v.setUint16(o + 8, date, true);
      v.setUint32(o + 10, crc, true); v.setUint32(o + 14, n, true); v.setUint32(o + 18, n, true); v.setUint16(o + 22, name.length, true); }
    c.setUint32(42, at, true); out.push(h.buffer, name, f.bytes); dir.push(c.buffer, name); at += 30 + name.length + n; dirLen += 46 + name.length;
  }
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, dirLen, true); e.setUint32(16, at, true);
  return new Blob([...out, ...dir, e.buffer], {type: 'application/zip'});
}
const FIN = {R: 'Regular', H: 'Holo', RH: 'Reverse holo', PB: 'Poké Ball', MB: 'Master Ball', '1st': '1st Edition'};
// quoted, and a text cell that a spreadsheet would run as a formula gets a ' in front
const cell = v => { let s = String(v ?? ''); if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
const csv = rows => '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
const get = async u => { const r = await fetch(u, {credentials: 'same-origin'}); if (r.status === 401){ location.href = '/'; throw new Error('signed out'); } if (!r.ok) throw new Error('http ' + r.status); return r; };
async function build(tell){
  const [x, sj] = await Promise.all([get('/api/me/export').then(r => r.json()), get('/sets.json').then(r => r.json())]);
  const S = sj.sets || {}, D = x.data, enc = new TextEncoder(), files = [];
  const nameOf = (code, num) => { const c = S[code] && S[code].cards.find(c => String(c.num) === String(num)); return c ? c.name : ''; };
  const cards = [['Set', 'Set code', 'Number', 'Card', 'Finish', 'Copies']];
  for (const code of Object.keys(D.owned || {})) { const c = (D.owned[code] || {}).c || {};
    for (const num of Object.keys(c).sort((a, b) => a - b)) for (const f in c[num]) if (c[num][f] > 0) cards.push([S[code] ? S[code].name : code, code, num, nameOf(code, num), FIN[f] || f, c[num][f]]); }
  const want = [['Set', 'Number', 'Item', 'Finish', 'Got it', 'Target price', 'Target currency', 'Shop price (CA$)']];
  for (const b of Object.values(D.buylist || {})) if (b) want.push([S[b.set] ? S[b.set].name : b.set || b.gname || '', b.num ?? '', b.name || nameOf(b.set, b.num), FIN[b.finish] || b.finish || '', b.got ? 'yes' : 'no', b.target > 0 ? b.target : '', b.target > 0 ? b.targetCur === 'CAD' ? 'CA$' : 'US$' : '', b.shopPrice ?? '']);
  const where = {}; for (const k in D.photos || {}) if (D.photos[k] && D.photos[k].asset) where[D.photos[k].asset] = k;
  let done = 0, missed = 0; const q = x.photos.slice();
  await Promise.all([1, 2, 3, 4].map(async () => { for (let p; (p = q.shift());) {
    try { const b = new Uint8Array(await (await get('/_blob/' + p.id)).arrayBuffer()), ext = p.type === 'image/png' ? '.png' : p.type === 'image/webp' ? '.webp' : '.jpg';
      p.file = 'photos/' + (where[p.id] ? where[p.id].replace(/[^\w.-]/g, '_') : 'not-in-use-' + p.id.slice(0, 8)) + ext; files.push({name: p.file, bytes: b}); } catch { missed++; }
    tell(`Getting your photos: ${++done} of ${x.photos.length}`); } }));
  files.sort((a, b) => a.name < b.name ? -1 : 1);
  files.unshift({name: 'my-cards.csv', bytes: enc.encode(csv(cards))}, {name: 'my-want-list.csv', bytes: enc.encode(csv(want))}, {name: 'everything.json', bytes: enc.encode(JSON.stringify(x, null, 1))});
  return {blob: zip(files), cards: cards.length - 1, photos: files.length - 3, missed};
}
$('#dl').addEventListener('click', async e => {
  const b = e.currentTarget, m = $('#mdl'); b.disabled = true; say(m, 'Collecting your data…');
  try { const r = await build(t => say(m, t)), a = document.createElement('a'), u = URL.createObjectURL(r.blob);
    a.href = u; a.download = 'pika-pika-binder-' + new Date().toLocaleDateString('en-CA') + '.zip'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
    say(m, r.missed ? `The file is ready, but ${r.missed} photo${r.missed === 1 ? '' : 's'} didn't load. Try again to get ${r.missed === 1 ? 'it' : 'them'}.` : `Your file is ready, with ${r.photos} photo${r.photos === 1 ? '' : 's'}.`, !r.missed); }
  catch { say(m, 'Couldn’t collect your data just now. Try again.', false); }
  b.disabled = false;
});
if (ME.role !== 'member') return;
$('#del').hidden = false; $('#dwho').textContent = ME.name;
$('#fdel').addEventListener('submit', async e => {
  e.preventDefault(); const m = $('#mdel'), b = e.target.querySelector('button'); b.disabled = true; say(m, 'Deleting…');
  try {
    const r = await fetch('/api/me/delete', {method: 'POST', credentials: 'same-origin', headers: {'Content-Type': 'application/json', 'X-Req': '1'}, body: JSON.stringify({name: $('#dname').value, current: $('#dpass').value})});
    const j = await r.json().catch(() => ({}));
    if (r.ok){
      try { const pre = 'u.' + ME.id + '.'; for (const k of Object.keys(localStorage)) if (k.startsWith(pre)) localStorage.removeItem(k);
        const w = JSON.parse(localStorage.getItem('ppb-who') || '[]'); localStorage.setItem('ppb-who', JSON.stringify(w.filter(n => String(n).toLowerCase() !== ME.name.toLowerCase()))); sessionStorage.clear(); } catch {}
      document.querySelector('.wrap').innerHTML = '<section class="tile" role="status"><h2 tabindex="-1">Your account is deleted</h2><p>Everything in it is gone from the site, and you are signed out.</p><p><a href="/">Go to the sign-in page</a></p></section>';
      document.querySelector('.wrap h2').focus(); return;
    }
    say(m, j.error === 'wrong_name' ? 'That isn’t your name. Type it the way it shows above.' : j.error === 'wrong_current' ? 'That passphrase isn’t right.' : j.detail || 'Couldn’t delete it just now. Nothing was removed.', false);
  } catch { say(m, 'Couldn’t reach the site. Check your connection, then reload to see if you are still signed in.', false); }
  b.disabled = false;
});
})();
