/* v91: names and pictures for the older sets a person adds from Search (codes t.<TCGdex id>), which sets.json leaves out. Reads
   public/catalog.json only when one of those codes turns up. PPB_oldsets(SETS, codes) adds them to SETS. */
window.PPB_oldsets = async (SETS, codes) => {
  const need = [...new Set(codes)].filter(c => /^t\./.test(c) && !SETS[c]); if (!need.length) return;
  try {
    const cat = await (await fetch('/catalog.json', {credentials: 'same-origin'})).json();
    for (const code of need){
      const e = cat.sets.find(x => x.id === code.slice(2)); if (!e || !e.c) continue;
      const seen = new Set(), img = {}; let next = 1000;   // the same numbering as catSet() in src/worker.js and fsSet() in pages/find.js
      const cards = e.c.map(x => { const [no, name, pic] = x.split('|'); let num = parseInt(no, 10); if (!num || seen.has(num)) num = ++next; seen.add(num);
        if (e.im && pic !== '0') img[num] = e.im + '/' + no; return {num, name}; });
      SETS[code] = {name: e.n, printed: e.p, cards, img};
    }
  } catch {}
};
