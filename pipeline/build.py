"""Reconcile every raw source onto one 500 m hex grid and write data/*.js for the site.
Usage: python build.py <cache dir with raw files>   (see README for how the cache is filled)"""
import sys, json, csv, io, math, zipfile, base64, pickle, glob
from collections import defaultdict, Counter
from pathlib import Path
import numpy as np
import shapefile, openpyxl
from PIL import Image
from pyproj import Transformer
from shapely.geometry import shape, Point, LineString, Polygon, box
from shapely.ops import unary_union, linemerge
from shapely import transform
from shapely.prepared import prep
from shapely.strtree import STRtree
from manual import CENSUS, CENSUS_YEARS, WONDERS, CREATOR, people

C = Path(sys.argv[1]); RAW = C / 'raw'; OUT = Path(__file__).resolve().parent.parent / 'data'
G, near, U = pickle.load(open(C / 'com.pkl', 'rb'))
IDS = sorted(G); IX = {c: i for i, c in enumerate(IDS)}
fwd = Transformer.from_crs(4326, 32632, always_xy=True).transform
num = lambda v: float(v) if v not in (None, '', '..') else None
pct = lambda a, b: round(100 * a / b, 1) if b else None

# ------------------------------------------------ hex grid: pointy-top, 500 m across, EPSG:32632
W = 500.0; S = W / math.sqrt(3); DY = 1.5 * S; M = 4500
bx = U.bounds; X0 = bx[0] - M; Y0 = bx[3] + M
COLS = int((bx[2] - bx[0] + 2 * M) / W) + 1; ROWS = int((bx[3] - bx[1] + 2 * M) / DY) + 1; N = COLS * ROWS
hexc = lambda i: (X0 + (i % COLS + 0.5 * ((i // COLS) & 1)) * W, Y0 - (i // COLS) * DY)
rel = lambda x, y: (int(round(x - X0)), int(round(Y0 - y)))       # map metres, y down


def hexof(x, y):
    x = np.asarray(x, float) - X0; y = Y0 - np.asarray(y, float)
    q = x / W - y / (3 * S); r = y / DY; s = -q - r
    rq, rr, rs = np.round(q), np.round(r), np.round(s)
    dq, dr, ds = abs(rq - q), abs(rr - r), abs(rs - s)
    fq = np.where((dq > dr) & (dq > ds), -rr - rs, rq)
    fr = np.where(~((dq > dr) & (dq > ds)) & (dr > ds), -rq - rs, rr).astype(int)
    col = np.round(fq + (fr - (fr & 1)) / 2).astype(int)
    return np.where((col >= 0) & (col < COLS) & (fr >= 0) & (fr < ROWS), fr * COLS + col, -1)


cen = [hexc(i) for i in range(N)]
assert (hexof([c[0] for c in cen], [c[1] for c in cen]) == np.arange(N)).all()
com = np.full(N, -1)
for c, (n, g) in G.items():
    p = prep(g)
    for i, (x, y) in enumerate(cen):
        if com[i] < 0 and p.contains(Point(x, y)): com[i] = IX[c]
inside = com >= 0
print('grid', COLS, ROWS, N, 'inside', inside.sum())

# ------------------------------------------------ rasters
z = np.load(C / 'rast.npz'); dem, lc = z['dem'], z['lc']; ox, oy, R = z['origin']


def pixhex(shape_, res):
    yy, xx = np.mgrid[0:shape_[0], 0:shape_[1]]
    return hexof(ox + (xx + .5) * res, oy - (yy + .5) * res).ravel()


h = pixhex(dem.shape, R); ok = h >= 0; v = dem.ravel()
cnt = np.bincount(h[ok], minlength=N); elev = np.bincount(h[ok], v[ok], N) / np.maximum(cnt, 1)
hi = np.full(N, -1e9); lo = np.full(N, 1e9); np.maximum.at(hi, h[ok], v[ok]); np.minimum.at(lo, h[ok], v[ok])
relief = np.where(cnt > 0, hi - lo, 0)
h = pixhex(lc.shape, 10); ok = h >= 0; lv = lc.ravel(); tot = np.maximum(np.bincount(h[ok], minlength=N), 1)
CLS = dict(tree=[10], shrub=[20], grass=[30], crop=[40], built=[50], bare=[60], water=[80, 90])
share = {k: np.bincount(h[ok], np.isin(lv[ok], cs), N) / tot for k, cs in CLS.items()}


def demat(x, y):
    c = min(max((x - ox) / R - .5, 0), dem.shape[1] - 2); r = min(max((oy - y) / R - .5, 0), dem.shape[0] - 2)
    i, j = int(r), int(c); a, b = r - i, c - j
    return float(dem[i, j] * (1 - a) * (1 - b) + dem[i, j + 1] * (1 - a) * b + dem[i + 1, j] * a * (1 - b) + dem[i + 1, j + 1] * a * b)


# terrain: 0 urban 1 farmland 2 pasture 3 hill woodland 4 montane forest 5 high meadow 6 water 7 mixed
T = np.full(N, 7)
for i in range(N):
    s = {k: share[k][i] for k in share}
    if s['water'] > .3: T[i] = 6
    elif s['built'] > .2: T[i] = 0
    elif s['tree'] >= .5: T[i] = 4 if elev[i] >= 900 else 3
    elif s['crop'] >= .25 and s['crop'] >= s['grass']: T[i] = 1
    elif s['grass'] + s['shrub'] >= .35: T[i] = 5 if elev[i] >= 1000 else 2
# hillshade image over the whole grid extent, 40 m per pixel
d2 = dem[:dem.shape[0] // 2 * 2, :dem.shape[1] // 2 * 2].reshape(dem.shape[0] // 2, 2, -1, 2).mean((1, 3))
gy, gx = np.gradient(d2, 40.0); slope = np.arctan(1.6 * np.hypot(gx, gy)); shade = np.zeros_like(d2)
for (lx, ly), w in (((-.707, -.707), .65), ((-1, 0), .2), ((0, -1), .15)):        # light from NW, W, N (image axes)
    g = np.hypot(gx, gy) + 1e-9
    shade += w * (.68 * np.cos(slope) + .73 * np.sin(slope) * (-(gx * lx + gy * ly) / g))
buf = io.BytesIO(); Image.fromarray((np.clip(.5 + (shade - .68) * .85, 0, 1) * 255).astype('u1')).save(buf, 'WEBP', quality=72)
relief_meta = dict(x=ox - X0, y=Y0 - oy, w=d2.shape[1] * 40, h=d2.shape[0] * 40)

# ------------------------------------------------ climate: ERA5 points -> lapse-rate temperature, distance-weighted rain
cl = json.load(open(RAW / 'climate.json')); E = np.array([c['elev'] for c in cl]); CP = np.array([(c['x'], c['y']) for c in cl])
tfit = np.polyfit(E, [c['t'] for c in cl], 1); temp = np.polyval(tfit, elev)
print('lapse C/km', tfit[0] * 1000, 'resid', np.std([c['t'] for c in cl] - np.polyval(tfit, E)))
D = 1 / (((np.array(cen)[:, None] - CP[None]) ** 2).sum(2) + 1e6); D /= D.sum(1, keepdims=True)
rain = D @ np.array([c['p'] for c in cl]); tm = np.array([c['tm'] for c in cl]); pm = np.array([c['pm'] for c in cl])

# ------------------------------------------------ OpenStreetMap
nodes, ways, _ = pickle.load(open(C / 'osm.pkl', 'rb')); ways += pickle.load(open(C / 'areas.pkl', 'rb'))      # multipolygons, such as castles with a courtyard
parks = pickle.load(open(C / 'parks.pkl', 'rb'))
Ub = U.buffer(250); pU = prep(U); pUb = prep(Ub)
pts = [(*fwd(x, y), t) for _, x, y, t in nodes]
WL = [(LineString([fwd(*p) for p in c]), t, c[0] == c[-1]) for _, c, t in ways if len(c) > 1]
allf = pts + [(g.centroid.x, g.centroid.y, t) for g, t, closed in WL if closed]
allf = [f for f in allf if pU.contains(Point(f[0], f[1]))]


def lines(sel, tol, key):
    g = defaultdict(list); out = []
    for l, t, _ in WL:
        if sel(t) and pUb.intersects(l): g[key(t)].append(l)
    for k, ls in g.items():
        m = unary_union(ls).intersection(Ub)
        if m.geom_type == 'MultiLineString': m = linemerge(m)
        for l in getattr(m, 'geoms', [m]):
            if l.geom_type == 'LineString' and l.length > 60:
                out.append([k, [c for p in l.simplify(tol).coords for c in rel(*p)]])
    return out


def rivkey(t):
    n = t['name']; return ('0' if n in ('Arno', 'Fiume Arno') else '1' if t['waterway'] == 'river' or n.startswith(('Torrente', 'Fiume')) else '2') + n


rivers = lines(lambda t: t.get('waterway') in ('river', 'stream', 'canal') and 'name' in t, 18, rivkey)
rc = {'primary': 0, 'trunk': 0, 'secondary': 1, 'tertiary': 2, 'unclassified': 3}
roads = lines(lambda t: t.get('highway') in rc, 18, lambda t: rc[t['highway']])
rail = lines(lambda t: t.get('railway') == 'rail' and 'service' not in t, 15, lambda t: 4)
print('rivers', len(rivers), 'roads', len(roads), 'rail', len(rail), {r[0] for r in rivers if r[0][0] == '0'})
roadl = [l for l, t, _ in WL if t.get('highway') in (*rc, 'residential')]; rt = STRtree(roadl)
ph = [(p[0], p[1]) for p in pts if p[2].get('amenity') == 'pharmacy'] + [(g.centroid.x, g.centroid.y) for g, t, c in WL if c and t.get('amenity') == 'pharmacy']
distroad = np.array([roadl[rt.nearest(Point(c))].distance(Point(c)) if inside[i] else 0 for i, c in enumerate(cen)])
distph = np.array([min(math.hypot(c[0] - a, c[1] - b) for a, b in ph) if inside[i] else 0 for i, c in enumerate(cen)])
PK = [(t, transform(g, fwd, interleaved=False)) for t, g in parks if t.get('name')]
npark = next(g for t, g in PK if t.get('boundary') == 'national_park')
oth = unary_union([g for t, g in PK if t.get('boundary') != 'national_park'])
prot = np.array([0 if not inside[i] else 2 if npark.contains(Point(c)) else 1 if oth.contains(Point(c)) else 0 for i, c in enumerate(cen)])


def rings(g, tol):
    g = g.simplify(tol)
    return [[c for p in q.exterior.coords for c in rel(*p)] for q in getattr(g, 'geoms', [g]) if q.geom_type == 'Polygon' and q.area > 4e3]


water = [r for l, t, c in WL if c and t.get('natural') == 'water' and len(l.coords) > 3 and Polygon(l.coords).area > 5000 and pU.intersects(l) for r in rings(Polygon(l.coords).buffer(0), 5)]

# ------------------------------------------------ 2021 census sections -> hexes and localities
sec = {int(d['SEZ21_ID']): d for d in pickle.load(open(C / 'sezrows.pkl', 'rb'))}
rd = shapefile.Reader(str(RAW / 'sez/SHP/R09_21_WGS84'), encoding='utf8'); SG = []
for i, r in enumerate(rd.iterRecords(fields=['PRO_COM', 'SEZ21_ID', 'LOC21_ID', 'TIPO_LOC'])):
    if int(r['PRO_COM']) in IX:
        SG.append((int(r['SEZ21_ID']), int(r['LOC21_ID'] or 0), int(r['TIPO_LOC']), int(r['PRO_COM']), shape(rd.shape(i).__geo_interface__).buffer(0)))
bld = [(Polygon(l.coords), t) for l, t, c in WL if c and 'building' in t and len(l.coords) > 3]
bld = [(p if p.is_valid else p.buffer(0), t) for p, t in bld]; bld = [(p, t) for p, t in bld if p.area > 15]
NORES = {'industrial', 'church', 'barn', 'farm_auxiliary', 'greenhouse', 'garage', 'garages', 'shed', 'ruins', 'school', 'chapel', 'roof', 'warehouse', 'cabin', 'stable'}
res = [(p.centroid, p.area) for p, t in bld if t['building'] not in NORES]; bt = STRtree([p for p, _ in res])
VARS = dict(pop=['P1'], old=['P27', 'P28', 'P29'], young=['P14', 'P15', 'P16'], y9=['P83'], deg=['P90'], forn=['ST1'], fam=['PF1'], single=['PF3'],
            home=['A8'], empty=['A3'], emp=['P101'], wa=['P17', 'P18', 'P19', 'P20', 'P21', 'P22', 'P23', 'P24', 'P25', 'P26'])
HX = {k: np.zeros(N) for k in VARS}; LOC = defaultdict(lambda: dict(v=Counter(), w=0, x=0, y=0)); nob = 0
for sid, loc, tipo, pc, g in SG:
    d = sec.get(sid)
    if not d: continue
    val = {k: sum(num(d[c]) or 0 for c in f) for k, f in VARS.items()}
    ix = [j for j in bt.query(g) if g.contains(res[j][0])]
    if ix: w = [(res[j][0].x, res[j][0].y, min(res[j][1], 400)) for j in ix]
    else: p = g.representative_point(); w = [(p.x, p.y, 1.0)]; nob += val['pop']
    tw = sum(a for *_, a in w); hh = hexof([a[0] for a in w], [a[1] for a in w])
    for k, vv in val.items():
        for q, a in zip(hh, w):
            if q >= 0: HX[k][q] += vv * a[2] / tw
    L = LOC[(pc, loc if tipo in (1, 2) else 0)]; L['v'].update(val); pw = val['pop'] + .01
    L['w'] += pw; L['x'] += pw * sum(a[0] * a[2] for a in w) / tw; L['y'] += pw * sum(a[1] * a[2] for a in w) / tw
print('section population', round(HX['pop'].sum()), 'on hexes; placed without buildings', nob)
LN = {}
for r in csv.DictReader(io.StringIO(open(glob.glob(str(RAW / 'sez/TAB/LOC*'))[0], 'rb').read().decode('utf-16')), delimiter='\t'):
    if int(r['PRO_COM']) in IX: LN[int(r['LOC21_ID'])] = r['NOME']
locs = []
for (pc, l), L in LOC.items():
    if l in LN and L['v']['pop'] >= 1:
        v = L['v']; x, y = L['x'] / L['w'], L['y'] / L['w']; f = (lambda a, b: pct(v[a], v[b])) if v['pop'] >= 20 else (lambda a, b: None)
        locs.append(dict(n=LN[l], c=IX[pc], p=int(v['pop']), x=rel(x, y)[0], y=rel(x, y)[1], e=round(demat(x, y)), old=f('old', 'pop'), young=f('young', 'pop'),
                         deg=f('deg', 'y9'), forn=f('forn', 'pop'), empty=f('empty', 'home'), emp=f('emp', 'wa'), single=f('single', 'fam')))
locs.sort(key=lambda l: -l['p']); print('localities', len(locs), locs[:2])

# ------------------------------------------------ comune table
COMS = {c: dict(id=c, n=G[c][0], area=round(G[c][1].area / 1e6, 1)) for c in IDS}; IT = {}


def sdmx(k): return list(csv.DictReader(open(RAW / f'sdmx/{k}.csv', encoding='utf8')))
def code(a): return 'IT' if a == 'IT' else int(a) if a.isdigit() else a


def put(c, k, v):
    if c == 'IT': IT[k] = v
    elif c in COMS: COMS[c][k] = v


def latest(k, filt, key):
    q = [r for r in sdmx(k) if filt(r) and num(r['OBS_VALUE']) is not None]; y = max(r['TIME_PERIOD'] for r in q)
    for r in q:
        if r['TIME_PERIOD'] == y: put(code(r['REF_AREA']), key, num(r['OBS_VALUE']))


# population
for c in IDS: COMS[c]['hist'] = [[y, p] for y, p in zip(CENSUS_YEARS, CENSUS[c])]
TV1 = sorted((r for r in sdmx('DF_DCSS_POP_DEMCITMIG_TV_1') if r['GENDER'] == 'T' and r['AGE_CLASS'] == 'TOTAL'), key=lambda r: r['TIME_PERIOD'])
for r in TV1:
    if code(r['REF_AREA']) in COMS: COMS[code(r['REF_AREA'])]['hist'].append([int(r['TIME_PERIOD']), int(num(r['OBS_VALUE']))])
ages = defaultdict(Counter)
for r in sdmx('22_289_DF_DCIS_POPRES1_24'):
    if r['TIME_PERIOD'] != '2026': continue
    c = code(r['REF_AREA']); v = num(r['OBS_VALUE']) or 0
    if r['AGE'] == 'TOTAL':
        if r['SEX'] == '9': put(c, 'pop', int(v))
    elif r['SEX'] in '12':
        a = int(''.join(ch for ch in r['AGE'] if ch.isdigit())); ages[(c, r['SEX'])][min(a // 5, 18)] += v; ages[(c, 'a')][a] += v
for c in [*IDS, 'IT']:
    a = ages[(c, 'a')]; t = sum(a.values()); old = sum(v for k, v in a.items() if k >= 65); yo = sum(v for k, v in a.items() if k < 15)
    put(c, 'old', pct(old, t)); put(c, 'ageing', round(100 * old / yo)); put(c, 'meanage', round(sum((k + .5) * v for k, v in a.items()) / t, 1))
    if c != 'IT':
        assert t == COMS[c]['pop'], (c, t)
        COMS[c]['pyr'] = [[int(ages[(c, s)][i]) for i in range(19)] for s in '12']; COMS[c]['hist'].append([2026, COMS[c]['pop']])
for r in sdmx('165_1245_DF_DCIS_PREVCOM_1'):
    if r['SEX'] == '9' and r['AGE'] == 'TOTAL' and r['TIME_PERIOD'] == '2050': put(code(r['REF_AREA']), 'pop2050', int(num(r['OBS_VALUE'])))


def table(k, year, dim, **eq):
    o = defaultdict(dict)
    for r in sdmx(k):
        if r['TIME_PERIOD'] == year and all(r[a] == b for a, b in eq.items()) and num(r['OBS_VALUE']) is not None: o[code(r['REF_AREA'])][r[dim]] = num(r['OBS_VALUE'])
    return o


# education, activity, commuting, employment branches, foreigners, homes
for c, e in table('DF_DCSS_ISTR_LAV_PEN_2_TV_1', '2024', 'EDU_ATTAIN', GENDER='T', AGE_NOCLASS='Y_GE9').items():
    ter = e.get('BL', 0) + (e.get('ML_RDD') or e.get('ML', 0) + e.get('RDD', 0)); put(c, 'grads', int(ter)); put(c, 'deg', pct(ter, e['ALL']))
for c, e in table('DF_DCSS_ISTR_LAV_PEN_2_TV_3', '2024', 'CUR_ACT_STAT', GENDER='T', AGE_NOCLASS='Y_GE15').items():
    put(c, 'emprate', pct(e['1'], e['99'])); put(c, 'unemp', pct(e['12'], e['22'])); put(c, 'employed', int(e['1'])); put(c, 'pens', pct(e['24'], e['99']))
for c, e in table('DF_DCSS_ISTR_LAV_PEN_2_TV_5', '2019', 'LOC_DEST', GENDER='T', REAS_COMMUTING='ALL').items(): put(c, 'commute', pct(e['OMPUR'], e['ALL']))
for c, e in table('DF_DCSS_EMPLP_2_COM', '2021', 'BRANCH_ECON_ACT', GENDER='T').items(): put(c, 'work', [int(e.get(k) or 0) for k in ('A', '0011', '0026', '0091', '0092', '0093')])
CN = dict(RO='Romania', AL='Albania', MA='Morocco', PK='Pakistan', BD='Bangladesh', IN='India', UA='Ukraine', PL='Poland', MK='North Macedonia', MD='Moldova', CN='China', PH='Philippines', NG='Nigeria', SN='Senegal', DO='Dominican Rep.', UK='United Kingdom', DE='Germany', NL='Netherlands', BR='Brazil', PE='Peru', TN='Tunisia', EG='Egypt', LK='Sri Lanka', XK='Kosovo', BG='Bulgaria', RU='Russia', FR='France', ES='Spain', CU='Cuba', GM='Gambia', ML='Mali', CI="Côte d'Ivoire", GH='Ghana')
p24 = {code(r['REF_AREA']): num(r['OBS_VALUE']) for r in TV1 if r['TIME_PERIOD'] == '2024'}; unk = set()
for c, e in table('DF_DCSS_POP_DEMCITMIG_TV_3', '2024', 'AREA_CONTRY_CITIZEN', GENDER='T').items():
    put(c, 'forn', pct(e.get('ALL') or e.get('999'), p24[c])); top = sorted(((v, k) for k, v in e.items() if len(k) == 2 and k != 'EU' and v), reverse=True)[:4]
    unk |= {k for _, k in top if k not in CN}
    if c != 'IT': COMS[c]['origins'] = [[CN.get(k, k), int(v)] for v, k in top]
print('country codes without a name:', unk)
for c, e in table('DF_DCSS_ABITAZIONI_TV_1', '2023', 'INDICATOR').items(): put(c, 'homes', int(e['NUM_DW_AV'])); put(c, 'empty', pct(e['NUM_UNOCC_DW_AV'], e['NUM_DW_AV']))
# jobs by industry (ASIA local units, 2024)
GRP = {'Electrical & electronics': '26 27', 'Metal & machinery': '24 25 28 29 30 33', 'Cement, stone & glass': '08 23', 'Textiles & clothing': '13 14 15', 'Wood & furniture': '16 31', 'Paper & printing': '17 18', 'Food & drink': '10 11', 'Plastics & chemicals': '20 21 22', 'Other manufacturing': '12 19 32', 'Energy, water & waste': '35 36 37 38 39', 'Construction': '41 42 43', 'Shops & trade': '45 46 47', 'Transport': '49 50 51 52 53', 'Hospitality': '55 56 79', 'Professional & IT': '58 59 60 61 62 63 69 70 71 72 73 74 75', 'Finance & property': '64 65 66 68', 'Business services': '77 78 80 81 82', 'Health & care': '86 87 88', 'Education (private)': '85', 'Arts, sport & personal': '90 91 92 93 95 96'}
IND = list(GRP)[:11]; J = defaultdict(dict); JT = defaultdict(dict)
for r in sdmx('183_285_DF_DICA_ASIAULP_7'):
    if r['PERS_EMPL_SIZE_CLASS'] != 'TOTAL' or num(r['OBS_VALUE']) is None: continue
    c, v, nace = code(r['REF_AREA']), num(r['OBS_VALUE']), r['ECON_ACTIVITY_NACE_2007']
    if r['DATA_TYPE'] == 'LU':
        if r['TIME_PERIOD'] == '2024' and nace == '0010': put(c, 'firms', int(v))
    else:
        if nace == '0010': JT[c][int(r['TIME_PERIOD'])] = v
        if r['TIME_PERIOD'] == '2024': J[c][nace] = v
gr = lambda c: {g: sum(J[c].get(k, 0) for k in ks.split()) for g, ks in GRP.items()}
itg = gr('IT'); itt = J['IT']['0010']; IT['indpct'] = pct(sum(itg[k] for k in IND), itt); cov = {}
for c in IDS:
    t = J[c]['0010']; g = gr(c); ind = sum(g[k] for k in IND); cov[G[c][0]] = round(sum(g.values()) / t, 3)
    COMS[c].update(jobs=round(t), jobst=[[y, round(v)] for y, v in sorted(JT[c].items())], ind=round(ind), indpct=pct(ind, t),
                   sect=sorted([[k, round(v), round(v / t / (itg[k] / itt), 2)] for k, v in g.items() if v >= .5], key=lambda a: -a[1]))
print('share of jobs covered by sector groups', cov)
# income: IRPEF taxable income per taxpayer
for y in (2012, 2016, 2020, 2024):
    zf = zipfile.ZipFile(RAW / f'irpef{y}.zip'); nat = [0, 0]
    for r in csv.DictReader(io.StringIO(zf.read(zf.namelist()[0]).decode('utf8', 'replace')), delimiter=';'):
        a = num(next(v for k, v in r.items() if k and k.startswith('Reddito imponibile - Amm'))); n = num(r['Numero contribuenti'])
        if not (a and n): continue
        nat[0] += a; nat[1] += n; i = int(r['Codice Istat Comune'] or 0)
        if i in COMS:
            COMS[i].setdefault('inct', []).append([y, round(a / n)])
            if y == 2024: COMS[i].update(gold=round(a), income=round(a / n), taxp=int(n))
    IT[f'inc{y}'] = round(nat[0] / nat[1])
for c in IDS: d = COMS[c]['inct']; assert len(d) == 4; COMS[c]['incgr'] = round(100 * (d[-1][1] / d[0][1] - 1), 1)
IT['income'] = IT['inc2024']; IT['incgr'] = round(100 * (IT['inc2024'] / IT['inc2012'] - 1), 1)
# tourism (Regione Toscana 2024, short lets excluded)
for c in IDS: COMS[c].update(nights=0, arrivals=0, beds=0, lodg=0, _f=0)
for r in csv.DictReader(open(RAW / 'tur2024_2.csv', encoding='utf-8-sig'), delimiter=';'):
    d = COMS.get(code(r['CodIstatComune']))
    if d: d['nights'] += int(r['Presenze']); d['arrivals'] += int(r['Arrivi']); d['_f'] += int(r['Presenze']) if r['MacroProvenienza'] == 'Stranieri' else 0
for r in csv.DictReader(open(RAW / 'tur2024_1.csv', encoding='utf-8-sig'), delimiter=';'):
    d = COMS.get(code(r['CodIstatComune']))
    if d: d['beds'] += int(num(r['media_letti'].replace(',', '.')) or 0); d['lodg'] += int(num(r['media_strutture'].replace(',', '.')) or 0)
for c in IDS: d = COMS[c]; d['nightspc'] = round(d['nights'] / d['pop'], 1); d['fshare'] = pct(d.pop('_f'), d['nights'])
# hazards, soil, vehicles, crashes, agritourism, banks, museums, fragility
for c in IDS:
    j = json.load(open(RAW / f'ispra{c}.json', encoding='utf8'))
    COMS[c].update(slide=round(j['ar_frp3p4p'], 1), slidepop=round(j['popfrp3p4p'], 1), flood=round(j['aridp2_p'], 1), floodpop=round(j['popidp2_p'], 1), heritage=int(j['n_vir']), agrit=0, banks=0, museums=0, musvis=None)
it = openpyxl.load_workbook(RAW / 'suolo.xlsx', read_only=True)['Comuni_2006_2025'].iter_rows(values_only=True); H = list(next(it))
for r in it:
    if str(r[0]).isdigit() and int(r[0]) in COMS: put(int(r[0]), 'soil', round(r[H.index('Suolo consumato 2025 [%]')], 1))
for c, e in table('41_993_DCIS_VEICOLIPRA_COM_1', '2024', 'VEHICLE_TYPE').items():
    if c in COMS: COMS[c].update(cars=int(e['1']), carspc=round(1000 * e['1'] / COMS[c]['pop']), oldcars=pct(sum(e.get(k, 0) for k in ('13', '14', '15', '16')), e['1']))
acc = defaultdict(Counter)
for r in sdmx('41_983_DF_DCIS_INCIDMORFER_COM_1'):
    if int(r['TIME_PERIOD']) >= 2016: acc[code(r['REF_AREA'])][r['DATA_TYPE'] + r['RESULT']] += num(r['OBS_VALUE']) or 0
for c in IDS: put(c, 'crashes', int(acc[c]['ROADACC9'])); put(c, 'deaths', int(acc[c]['KILLINJM']))
latest('101_1039_DF_DCSP_AGRITURISMO_COM_1', lambda r: r['AGRIT_AUTHORIZATION'] == 'ALL', 'agrit')
latest('117_1035_DF_DCAT_SERVBANC_COM_1', lambda r: r['DATA_TYPE'] == 'BANK_BRN', 'banks')
latest('60_1004_DF_DCIS_MUSVIS_COM_1', lambda r: r['DATA_TYPE'] == 'INSTITUTES' and r['TIME_PERIOD'] <= '2019', 'museums')
latest('60_1004_DF_DCIS_MUSVIS_COM_1', lambda r: r['DATA_TYPE'] == 'ADMISSIONS' and r['TIME_PERIOD'] <= '2019', 'musvis')
for k, n in (('COMP_FRAG_INDEX_DECILE_B2021', 'frag'), ('INDEX_ACCES_ESSENT_SERVICES', 'minserv'), ('UNDIF_COLL_URBAN_WASTE', 'waste')): latest('DF_COMP_FRA_IND_MUNICIPAL_01', lambda r: r['DATA_TYPE'] == k, n)
# schools
norm = lambda s: s.upper().replace("'", '').replace('Ò', 'O').strip(); BYN = {norm(G[c][0]): c for c in IDS}
KIND = {'SCUOLA INFANZIA': 'Nursery', 'SCUOLA PRIMARIA': 'Primary', 'SCUOLA PRIMO GRADO': 'Middle', 'LICEO SCIENTIFICO': 'High (liceo)', 'CENTRO TERRITORIALE': 'Adult education'}
for c in IDS: COMS[c]['schools'] = []
for r in csv.DictReader(open(RAW / 'scuole.csv', encoding='utf8')):
    c = BYN.get(norm(r['DESCRIZIONECOMUNE'])); k = r['DESCRIZIONETIPOLOGIAGRADOISTRUZIONESCUOLA']
    if c and r['PROVINCIA'] == 'AREZZO' and k not in ('ISTITUTO COMPRENSIVO', 'ISTITUTO SUPERIORE'):
        COMS[c]['schools'].append([r['DENOMINAZIONESCUOLA'].replace('"', '').title(), KIND.get(k, 'High (technical)' if k.startswith('IST') else k.capitalize())])
# summaries from hexes
for c in IDS:
    m = com == IX[c]; d = COMS[c]; hs = dict(map(tuple, d['hist']))
    for k in ('tree', 'crop', 'grass', 'built'): d[k] = round(100 * share[k][m].mean(), 1)
    d.update(farmha=round(share['crop'][m].sum() * W * DY / 1e4), elev=round(elev[m].mean()), maxel=round(float(hi[m].max())), prot=round(100 * (prot[m] > 0).mean(), 1), temp=round(temp[m].mean(), 1), rain=round(rain[m].mean()),
             dens=round(d['pop'] / d['area'], 1), ch51=round(100 * (hs[2026] / hs[1951] - 1), 1), ch01=round(100 * (hs[2026] / hs[2001] - 1), 1), peak=max(d['hist'], key=lambda a: a[1])[0], farmers=d['work'][0])


# ------------------------------------------------ resources and sites
def kind(t):
    g = t.get; n = g('name', '')
    if g('historic') in ('castle', 'tower'): return 'castle'
    if 'monastery' in (g('amenity'), g('historic')): return 'monastery'
    if g('tourism') == 'museum': return 'museum'
    if g('historic') == 'archaeological_site': return 'ruins'
    if g('amenity') == 'place_of_worship' and n: return 'church'
    for k in ('library', 'theatre', 'hospital'):
        if g('amenity') == k: return k
    if g('tourism') in ('alpine_hut', 'wilderness_hut'): return 'hut'
    if g('natural') == 'cave_entrance': return 'cave'
    if g('waterway') == 'waterfall': return 'waterfall'
    if g('natural') == 'spring' and n: return 'spring'
    if g('generator:source') == 'wind': return 'wind'
    if g('power') == 'plant' and g('plant:source', g('generator:source')) == 'solar': return 'solar'
    if 'hydro' in (g('generator:source'), g('plant:source')): return 'hydro'
    if 'watermill' in (g('man_made'), g('building')): return 'mill'
    if g('landuse') == 'industrial' and n: return 'cement' if 'ementer' in n else 'industry'
    if g('landuse') == 'quarry': return 'quarry'
    if 'sawmill' in (g('craft'), g('industrial')): return 'wood'
    if g('craft') == 'brewery': return 'beer'
    if g('tourism') == 'zoo': return 'zoo'
    if g('railway') in ('station', 'halt'): return 'station'
    if g('historic') == 'battlefield': return 'battle'
    if g('natural') == 'peak' and n and g('ele', '').replace('.', '').isdigit() and float(g('ele')) >= 1000: return 'peak'
    if g('landuse') == 'vineyard': return 'wine'
    if g('landuse') == 'orchard' and g('trees') == 'olive_trees': return 'olive'


sites = []; seen = set()
for x, y, t in allf:
    k = kind(t)
    if not k: continue
    i = int(hexof(x, y)); n = t.get('name', '').replace('Ecomuseo del Casentino - ', '').replace('EcoMuseo del Casentino - ', ''); p = rel(x, y)
    if k == 'battle': n = 'Battlefield of Campaldino, 1289'      # OSM has 1269, a typo
    if not n and (k, i) in seen: continue
    if n and any(s['k'] == k and s['n'] == n and math.hypot(s['x'] - p[0], s['y'] - p[1]) < 600 for s in sites): continue
    seen.add((k, i)); s = dict(k=k, n=n, x=p[0], y=p[1], h=i)
    if k == 'peak': s['e'] = int(float(t['ele']))
    sites.append(s)
ch = Counter((int(com[s['h']]), s['k']) for s in sites)
for c in IDS:
    q = lambda *ks: sum(ch[(IX[c], k)] for k in ks); d = COMS[c]
    d.update(churches=q('church', 'monastery'), sites=q('castle', 'museum', 'ruins', 'library', 'theatre', 'battle')); d['faithpc'] = round(1000 * d['churches'] / d['pop'], 1)
print(Counter(s['k'] for s in sites)); print([s for s in sites if s['k'] in ('wind', 'solar', 'hydro', 'cement', 'quarry', 'battle', 'zoo', 'hospital', 'station')])
xyh = lambda lo_, la: dict(zip('xy', rel(*fwd(lo_, la))), h=int(hexof(*fwd(lo_, la))))
wonders = [dict(n=n, c=IX[c], s=s, k=k, d=d, **xyh(lo_, la)) for n, c, lo_, la, s, k, d in WONDERS]
wonders.append(dict(n="Capo d'Arno", c=IX[51041], s=None, k='spring', d='The spring on Monte Falterona traditionally marked as the source of the Arno, the river that runs on to Florence and Pisa.', **xyh(11.6896, 43.8687)))
top = max((s for s in sites if s['k'] == 'peak'), key=lambda s: s['e']); print('highest peak inside', top)
wonders.append(dict(n=top['n'], c=int(com[top['h']]), s=None, k='peak', d=f"The highest named summit mapped inside the Casentino's comuni, at {top['e']:,} m.", x=top['x'], y=top['y'], h=top['h']))

# ------------------------------------------------ comune seats (town hall, else the place label)
SEAT = {51004: 'Bibbiena', 51006: 'Capolona', 51008: 'Rassina', 51010: 'Strada in Casentino', 51014: 'Chitignano', 51015: 'Chiusi della Verna', 51023: 'Montemignaio', 51027: 'San Piero in Frassino', 51031: 'Poppi', 51041: 'Pratovecchio', 51037: 'Subbiano', 51038: 'Talla'}
th = [(x, y) for x, y, t in allf if t.get('amenity') == 'townhall']; pl = {t['name']: (x, y) for x, y, t in allf if t.get('place') in ('town', 'village', 'hamlet') and 'name' in t}; seat = {}
for c in IDS:
    q = [p for p in th if G[c][1].contains(Point(p))]; pp = pl.get(SEAT[c]) or next((v for k, v in pl.items() if k.startswith(SEAT[c])), None)
    seat[c] = pp if c == 51031 or not q else min(q, key=lambda p: math.hypot(p[0] - pp[0], p[1] - pp[1])) if pp else q[0]
    COMS[c].update(seat=SEAT[c], h=int(hexof(*seat[c])), lv=round(demat(*seat[c])), **dict(zip('xy', rel(*seat[c]))))
    print(G[c][0], SEAT[c], 'townhalls', len(q), 'offset m', round(math.hypot(seat[c][0] - pp[0], seat[c][1] - pp[1])) if pp else None, COMS[c]['lv'])
pe = people(RAW / 'wd_3.txt')
for c in IDS: COMS[c]['people'] = pe.get(c, [])[:8]
COMS[CREATOR[0]]['people'].insert(0, CREATOR[1])

# ------------------------------------------------ city views: real footprints on real relief
RAD = 650; CV = {}


def btype(t):
    if t['building'] in ('church', 'chapel', 'cathedral', 'monastery', 'basilica') or t.get('amenity') == 'place_of_worship': return 1
    if t['building'] in ('industrial', 'warehouse', 'factory', 'retail', 'commercial', 'supermarket'): return 2
    if t['building'] in ('school', 'hospital', 'public', 'civic', 'castle', 'townhall') or t.get('amenity') in ('school', 'townhall', 'hospital', 'library') or t.get('historic') == 'castle': return 3
    return 0


btr = STRtree([p for p, _ in bld]); wt = STRtree([l for l, _, _ in WL])
LK = {'primary': 0, 'secondary': 0, 'tertiary': 1, 'unclassified': 1, 'residential': 1, 'living_street': 1, 'pedestrian': 2, 'service': 2}
for c in IDS:
    sx, sy = seat[c]; B = box(sx - RAD, sy - RAD, sx + RAD, sy + RAD); L = lambda p: (int(round(p[0] - sx)), int(round(sy - p[1]))); bs = []; rs = []
    for j in btr.query(B):
        p, t = bld[j]; q = p.centroid
        if not B.contains(q) or p.geom_type != 'Polygon': continue
        k = btype(t); lv_ = t.get('building:levels', ''); hgt = float(lv_) * 3.1 + 1 if lv_.replace('.', '').isdigit() else (7.5 if p.area > 60 else 4, 12, 8, 14)[k]
        bs.append([k, round(hgt), round(demat(q.x, q.y)), [v for a in list(p.simplify(.8).exterior.coords)[:-1] for v in L(a)], t.get('name', '')])
    for j in wt.query(B):
        l, t, _ = WL[j]; k = LK.get(t.get('highway'), 3 if t.get('railway') == 'rail' else 5 if t.get('waterway') == 'river' else 4 if t.get('waterway') in ('stream', 'canal') else None)
        if k is None: continue
        g = l.intersection(B)
        for q in getattr(g, 'geoms', [g]):
            if q.geom_type == 'LineString' and q.length > 5: rs.append([k, [v for a in q.simplify(2).coords for v in L(a)]])
    n = 27; stp = 2 * RAD / (n - 1); gz = [round(demat(sx - RAD + stp * i, sy + RAD - stp * j)) for j in range(n) for i in range(n)]; gl = []
    for j in range(n - 1):
        for i in range(n - 1):
            a, b = int((oy - (sy + RAD - stp * (j + .5))) / 10), int((sx - RAD + stp * (i + .5) - ox) / 10)
            gl.append({10: 0, 20: 1, 30: 2, 40: 3, 50: 4, 60: 4, 80: 5, 90: 5}.get(Counter(lc[a - 2:a + 3, b - 2:b + 3].ravel().tolist()).most_common(1)[0][0], 2))
    CV[IX[c]] = dict(r=RAD, n=n, z=gz, g=gl, b=bs, l=rs); print(G[c][0], 'buildings', len(bs), 'z', min(gz), max(gz))

# ------------------------------------------------ earthquakes
qk = []
for l in open(RAW / 'quakes.txt', encoding='utf8').read().splitlines()[1:]:
    f = l.split('|'); x, y = fwd(float(f[3]), float(f[2]))
    if U.buffer(M).contains(Point(x, y)): qk.append([*rel(x, y), float(f[10]), f[1][:10], round(float(f[4] or 0), 1), int(U.contains(Point(x, y)))])
qk.sort(key=lambda q: -q[2]); print('quakes', len(qk), 'inside', sum(q[5] for q in qk), qk[:3]); qn = np.zeros(N, int)
for q in qk:
    if q[5]: qn[int(hexof(q[0] + X0, Y0 - q[1]))] += 1
for c in IDS: put(c, 'quakes', sum(1 for q in qk if G[c][1].contains(Point(q[0] + X0, Y0 - q[1]))))

# ------------------------------------------------ write
pp = HX['pop']; share3 = lambda a, b: [None if not inside[i] or pp[i] < 5 or not b[i] else pct(a[i], b[i]) for i in range(N)]


def ins(a, n=0): return [None if not inside[i] else round(float(a[i]), n) if n else int(round(a[i])) for i in range(N)]


big = [l for l in locs if l['p'] >= 15]; LA = np.array([(l['x'], l['y']) for l in big]); nearl = [0] * N
for i in range(N):
    if inside[i]: x, y = rel(*cen[i]); d = np.hypot(LA[:, 0] - x, LA[:, 1] - y); j = int(d.argmin()); nearl[i] = [j, round(float(d[j]) / 1000, 1)]
MAP = dict(cols=COLS, rows=ROWS, w=W, s=S, dy=DY, relief=relief_meta, com=com.tolist(), elev=[int(round(e)) for e in elev], rel=[int(round(e)) for e in relief], t=T.tolist(), pop=ins(pp, 1),
           tree=ins(100 * share['tree']), crop=ins(100 * share['crop']), grass=ins(100 * (share['grass'] + share['shrub'])), built=ins(100 * share['built'], 1), temp=ins(temp, 1), rain=ins(rain), prot=prot.tolist(), road=ins(distroad), pharm=ins(distph / 1000, 1), quake=ins(qn),
           old=share3(HX['old'], pp), deg=share3(HX['deg'], HX['y9']), forn=share3(HX['forn'], pp), empty=share3(HX['empty'], HX['home']), emp=share3(HX['emp'], HX['wa']), single=share3(HX['single'], HX['fam']),
           near=nearl, rivers=rivers, roads=roads + rail, water=water, park=rings(npark.intersection(Ub), 40), reserves=rings(oth.intersection(U), 30), borders=[[IX[c], rings(G[c][1], 25)] for c in IDS], outline=rings(U, 25),
           locs=locs, sites=sites, wonders=wonders, quakes=qk, climate=dict(t=[round(v, 1) for v in tm.mean(0)], p=[round(v) for v in pm.mean(0)]))


def js(n, o):
    (OUT / f'{n}.js').write_text(f'window.CAS=window.CAS||{{}};CAS.{n}=' + json.dumps(o, ensure_ascii=False, separators=(',', ':'), default=float) + ';', encoding='utf8')


js('map', MAP); js('comuni', dict(list=[COMS[c] for c in IDS], italy=IT)); js('cities', CV); js('relief', 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode())
Image.open(buf).save(C / 'relief.png')
for f in OUT.glob('*.js'): print(f.name, f.stat().st_size // 1024, 'KB')
json.dump(dict(COMS=[COMS[c] for c in IDS], IT=IT), open(C / 'check.json', 'w', encoding='utf8'), ensure_ascii=False)
