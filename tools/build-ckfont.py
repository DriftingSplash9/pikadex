# v174: the printed checklist's letters. Cuts Fredoka (public/fonts/fredoka-latin.woff2, SIL Open Font License) down to the letters a PDF's
# WinAnsi text can hold, regular and bold, and writes public/ckfont.json: the two fonts as base64 and each letter's width.
#   python tools/build-ckfont.py      (needs fonttools and brotli; run again only when the font changes)
import base64, io, json, os
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')
chars = [bytes([b]).decode('cp1252', 'ignore') for b in range(32, 256)]
out = {}
for key, wght in (('r', 400), ('b', 700)):
    f = instantiateVariableFont(TTFont(f'{R}/fonts/fredoka-latin.woff2'), {'wght': wght}); f.flavor = None
    have = f.getBestCmap(); o = subset.Options(); o.layout_features = []; o.hinting = False; o.notdef_outline = True; o.name_IDs = [0, 1, 2, 6, 13, 14]
    s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in chars if c and ord(c) in have]); s.subset(f)
    b = io.BytesIO(); f.save(b); cm = f.getBestCmap(); k = 1000 / f['head'].unitsPerEm; h = f['head']
    out[key] = {'w': [round(f['hmtx'][cm[ord(c)]][0] * k) if c and ord(c) in cm else 0 for c in chars], 'box': [round(v * k) for v in (h.xMin, h.yMin, h.xMax, h.yMax)],
                'up': round(f['hhea'].ascent * k), 'down': round(f['hhea'].descent * k), 'ttf': base64.b64encode(b.getvalue()).decode()}
    print(key, len(b.getvalue()), 'bytes,', sum(1 for w in out[key]['w'] if w), 'letters')
out['chars'] = ''.join(c or '\0' for c in chars)
open(f'{R}/ckfont.json', 'w', encoding='utf8', newline='\n').write(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
