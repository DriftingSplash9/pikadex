"""v91: public/catalog.json and public/symbols.webp, what the Search page needs to know about every English set ever printed.
   python tools/build-catalog.py            (about a minute; needs Pillow)
Sets, card names and numbers: api.tcgdex.net. Set symbols: TCGdex, and images.pokemontcg.io where TCGdex has none.
Price groups: tcgcsv.com, matched by name (GROUP below for the ones whose names differ) or taken from src/worker.js PX_GROUP.
TCG Pocket (phone-only cards) is left out. A set the site already has (sets.json) carries its code and no card list; the page and
the price job read the others' cards from here. Run it when a new set comes out, then tools/pages/build.mjs."""
import subprocess, concurrent.futures as cf, datetime, io, json, os, re, sys, unicodedata, urllib.parse, urllib.request
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PUB = os.path.join(ROOT, 'public')
def get(u, tries=4):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'pikadex/1.0'}), timeout=40) as r: return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
        except Exception: pass
    return None
J = lambda u: json.loads(get(u))
API = 'https://api.tcgdex.net/v2/en/'
norm = lambda s: re.sub(r'[^a-z0-9]', '', unicodedata.normalize('NFD', s or '').lower().replace('&', 'and'))
SETS = json.load(open(os.path.join(PUB, 'sets.json'), encoding='utf8'))['sets']
INFO = json.load(open(os.path.join(PUB, 'setinfo.json'), encoding='utf8'))['sets']
worker = open(os.path.join(ROOT, 'src', 'worker.js'), encoding='utf8').read()
PX = json.loads(re.search(r'const PX_GROUP = (\{.*?\});?\s', worker, re.S).group(1))
# TCGdex id -> this site's code, where neither the Pokemon TCG API id (setinfo.json) nor the name says it
CODE = {'bw11': 'LTR', '30th': '30C', '30th-c': '30CC', 'sv03.5': 'MEW', 'xy12': 'EVO', 'sma': 'HIFSV', 'swsh4.5sv': 'SHFSV', 'swsh12.5gg': 'CRZGG', 'swsh9tg': 'BRSTG', 'swsh10tg': 'ASRTG', 'swsh11tg': 'LORTG',
        'swsh12tg': 'SITTG', 'swshp': 'SWSHP', 'mep': 'MEP', 'g1': 'GEN', 'dc1': 'DCR', '2018sm': 'M18', '2019sm': 'M19', '2021swsh': 'M21', '2022swsh': 'M22', '2023sv': 'M23'}
# a set printed inside another one carries its symbol
PARENT = {'swsh4.5sv': 'swsh4.5', 'swsh12.5gg': 'swsh12.5', 'swsh9tg': 'swsh9', 'swsh10tg': 'swsh10', 'swsh11tg': 'swsh11', 'swsh12tg': 'swsh12', 'sma': 'sm115', 'cel25cc': 'cel25', 'exu': 'ex10', 'tk-ex-m': 'tk-ex-p', '30th-c': '30th'}
# pokemontcg.io's name for a TCGdex set, for symbols
PTCG = {'sm3.5': 'sm35', 'sm7.5': 'sm75', 'sv03.5': 'sv3pt5', 'sv08.5': 'sv8pt5', 'svp': 'svp', 'sve': 'sve', 'mep': 'mep', 'mee': 'mee', '2011bw': 'mcd11', '2012bw': 'mcd12', '2014xy': 'mcd14', '2015xy': 'mcd15',
        '2016xy': 'mcd16', '2017sm': 'mcd17', '2018sm': 'mcd18', '2019sm': 'mcd19', '2022swsh': 'mcd22', '30th': 'me55'}
GROUP = {'base3': 630, 'basep': 1418, 'base1': 604, 'si1': 648, 'ecard1': 1375, 'np': 1423, 'bog': 1455, 'dpp': 1421, 'hgssp': 1453, 'bwp': 1407, 'xyp': 1451, 'bw1': 1400, 'dp1': 1430, 'ex1': 1393, 'ru1': 1433, 'col1': 1415,
         '2011bw': 1401, '2012bw': 1427, 'tk-hs-r': 1540, 'tk-hs-g': 1540, 'tk-dp-m': 1541, 'tk-dp-l': 1541, 'tk-bw-e': 1538, 'tk-bw-z': 1538,
         'tk-ex-latia': 1543, 'tk-ex-latio': 1543, 'tk-ex-p': 1542, 'tk-ex-m': 1542, 'tk-xy-n': 1532, 'tk-xy-sy': 1532, 'tk-xy-b': 1533, 'tk-xy-w': 1533, 'tk-xy-latia': 1536, 'tk-xy-latio': 1536,
         'tk-xy-p': 1796, 'tk-xy-su': 1796, 'tk-sm-l': 2069, 'tk-sm-r': 2069, 'xya': 1938, 'smp': 1861, 'svp': 22872, 'mep': 24451, '2014xy': 1692, '2015xy': 1694, '2016xy': 3087, '2017sm': 2148, '2024sv': 24163}
FIRST = {'base1', 'base2', 'base3', 'base5', 'gym1', 'gym2', 'neo1', 'neo2', 'neo3', 'neo4'}   # sets with a 1st Edition print run
NOSYM = {'base1'}   # printed without a symbol
def main():
    groups = J('https://tcgcsv.com/tcgplayer/3/groups')['results']
    byname = {}
    for g in groups:
        for k in {norm(g['name']), norm(re.sub(r'^(EX|SM|SWSH\d*|SV\d*|XY|ME\d*)[ :-]+', '', g['name'])), norm(re.sub(r'^.*?: ', '', g['name']))}: byname.setdefault(k, g['groupId'])
    abbr = {g['groupId']: g.get('abbreviation') or '' for g in groups}
    ids = [s['id'] for s in J(API + 'sets')]
    with cf.ThreadPoolExecutor(8) as ex: det = list(ex.map(lambda i: json.loads(get(API + 'sets/' + urllib.parse.quote(i)) or 'null'), ids))
    bad = [i for i, d in zip(ids, det) if not d]
    if bad: sys.exit('no answer for ' + ', '.join(bad))
    det = [d for d in det if d['serie']['id'] != 'tcgp' and d.get('cards')]
    ours, ptc = {}, {v.get('ptcg'): k for k, v in INFO.items() if v.get('ptcg')}
    for d in det:
        i = d['id']; p = re.sub(r'^([a-z]+)0(\d)', r'\1\2', i).replace('.', 'pt')
        k = CODE.get(i) or ptc.get(i) or ptc.get(p) or next((c for c, s in SETS.items() if norm(s['name']) == norm(d['name'])), None)
        if k in SETS and k not in ours.values(): ours[i] = k
    out = []
    for d in det:
        i, k = d['id'], ours.get(d['id']); ab = (d.get('abbreviation') or {}).get('official') or d.get('tcgOnline') or ''
        g = PX.get(k) or GROUP.get(i) or byname.get(norm(d['name']))
        e = {'id': i, 'n': d['name'], 'd': d.get('releaseDate') or '', 'e': d['serie']['name'], 'p': d['cardCount']['official'], 't': len(d['cards'])}
        if k: e['k'] = k
        if ab or (g and abbr.get(g) not in ('PR', None)): e['a'] = ab or abbr[g]
        if g: e['g'] = g
        if i in FIRST: e['fe'] = 1
        if not k:
            im = next((c['image'] for c in d['cards'] if c.get('image')), '')
            base = im.replace('https://assets.tcgdex.net/', '').rsplit('/', 1)[0]; e['im'] = base; e['c'] = []
            for c in d['cards']:
                u = (c.get('image') or '').replace('https://assets.tcgdex.net/', '')
                if u and u != f"{base}/{c['localId']}": sys.exit(f"{i} {c['localId']}: picture at an address of its own: {u}")
                e['c'].append(f"{c['localId']}|{c['name']}" + ('' if u else '|0'))
        out.append((e, d))
    def sym(x):
        e, d = x; i = PARENT.get(e['id'], e['id']); dd = next((y for _, y in out if y['id'] == i), d)
        if i in NOSYM: return None
        for u in filter(None, [dd.get('symbol') and dd['symbol'] + '.png', 'https://images.pokemontcg.io/' + PTCG.get(i, re.sub(r'^([a-z]+)0(\d)', r'\1\2', i).replace('.', 'pt')) + '/symbol.png']):
            b = get(u)
            if b:
                try: return Image.open(io.BytesIO(b)).convert('RGBA')
                except Exception: pass
        return None
    with cf.ThreadPoolExecutor(8) as ex: syms = list(ex.map(sym, out))
    C, W = 72, 14; have = [n for n, s in enumerate(syms) if s]; sheet = Image.new('RGBA', (W * C, -(-len(have) // W) * C))
    for n, j in enumerate(have):
        s = syms[j]; bb = s.getchannel('A').getbbox(); s = s.crop(bb) if bb else s
        s.thumbnail((C - 8, C - 8), Image.LANCZOS) if max(s.size) > C - 8 else None
        if max(s.size) < C - 8: f = (C - 8) / max(s.size); s = s.resize((max(1, round(s.width * f)), max(1, round(s.height * f))), Image.LANCZOS)
        sheet.paste(s, (n % W * C + (C - s.width) // 2, n // W * C + (C - s.height) // 2)); out[j][0]['s'] = n
    sheet.save(os.path.join(PUB, 'symbols.webp'), quality=88, method=6)
    L = sorted((e for e, _ in out), key=lambda e: (e['d'] or '9999', e['id']))
    json.dump({'src': 'api.tcgdex.net, images.pokemontcg.io, tcgcsv.com', 'built': datetime.date.today().isoformat(), 'cols': W, 'rows': -(-len(have) // W), 'sets': L}, open(os.path.join(PUB, 'catalog.json'), 'w', encoding='utf8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
    print(len(L), 'sets,', sum(e['t'] for e in L), 'cards;', len(ours), 'are in sets.json; not found there:', [k for k in SETS if k not in ours.values()])
    subprocess.run(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'catalog-fins.mjs')], check=True)
    print('no symbol:', [e['id'] + ' ' + e['n'] for e in L if 's' not in e]); print('no price group:', [e['id'] + ' ' + e['n'] for e in L if 'g' not in e])
    print('groups used twice:', {g: [e['id'] for e in L if e.get('g') == g] for g in {e.get('g') for e in L} if g and sum(e.get('g') == g for e in L) > 1})
main()
