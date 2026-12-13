"""Download and clip every raw source into a cache folder. Steps whose output already exists are skipped.
Usage: python fetch.py <cache dir>      (needs about 900 MB; keep it outside OneDrive)
raw/wd_3.txt, the Wikidata people table, is saved by hand from query.wikidata.org (see README)."""
import sys, os, io, csv, json, math, pickle, time, zipfile
from pathlib import Path
import numpy as np, requests, shapefile, openpyxl, osmium, rasterio
import shapely.wkb as wkb
from PIL import Image
from pyproj import Transformer
from rasterio.transform import from_origin
from rasterio.warp import reproject, Resampling
from rasterio.windows import from_bounds
from shapely.geometry import shape, Point
from shapely.ops import unary_union

C = Path(sys.argv[1]); RAW = C / 'raw'; (RAW / 'sdmx').mkdir(parents=True, exist_ok=True)
S = requests.Session(); S.headers['User-Agent'] = 'Mozilla/5.0 (compatible; data-fetch)'
IDS = {51000 + int(c) for c in '04 06 08 10 14 15 23 27 31 37 38 41'.split()}
ISTAT = 'https://www.istat.it/storage/cartografia/'; MEF = 'https://www1.finanze.gov.it/finanze/analisi_stat/public/v_4_0_0/contenuti/Redditi_e_principali_variabili_IRPEF_su_base_comunale_CSV_'
TUR = 'https://dati.toscana.it/dataset/c63b398a-7deb-4b5a-b1e3-c766dc49857e/resource/'
FILES = {
    'centro.osm.pbf': 'https://download.geofabrik.de/europe/italy/centro-latest.osm.pbf',
    'lim2024.zip': ISTAT + 'confini_amministrativi/non_generalizzati/2024/Limiti01012024.zip',
    'R09_21.zip': ISTAT + 'basi_territoriali/2021/R09_21.zip',
    'sez21.zip': 'https://esploradati.istat.it/databrowser/DWL/PERMPOP/SUBCOM/Dati_regionali_2021.zip',
    'suolo.xlsx': 'https://www.snpambiente.it/wp-content/uploads/2026/10/consumo_suolo_2026_dati_principali-1.xlsx',
    'scuole.csv': 'https://dati.istruzione.it/opendata/opendata/catalogo/elements1/leaf/SCUANAGRAFESTAT20262720260901.csv',
    'tur2024_1.csv': TUR + '5eff93b6-567b-46f2-8e5b-a1bcd860c72a/download/consistenza-media-2024-no-locazioni.csv',
    'tur2024_2.csv': TUR + '1242ae03-f232-4fff-ac83-8caf117f3e10/download/movimento-2024-no-locazioni.csv',
    'quakes.txt': 'https://webservices.ingv.it/fdsnws/event/1/query?starttime=1985-01-01&minlatitude=43.45&maxlatitude=43.95&minlongitude=11.5&maxlongitude=12.1&minmagnitude=2&format=text',
    **{f'irpef{y}.zip': f'{MEF}{y}.zip' for y in (2012, 2016, 2020, 2024)},
    **{f'ispra{c}.json': f'https://idrogeo.isprambiente.it/api/pir/comuni/{c}' for c in IDS},
}
for name, url in FILES.items():
    if (RAW / name).exists(): continue
    with S.get(url, stream=True, timeout=600) as r:
        r.raise_for_status(); tmp = RAW / (name + '.part')
        with open(tmp, 'wb') as f:
            for b in r.iter_content(1 << 20): f.write(b)
        tmp.rename(RAW / name)
    print('downloaded', name, flush=True)

# ---- ISTAT data service. It blocks clients that send more than about 5 queries a minute, hence the pause.
FLOWS = {'101_1039_DF_DCSP_AGRITURISMO_COM_1': 4, '117_1035_DF_DCAT_SERVBANC_COM_1': 3, '183_285_DF_DICA_ASIAULP_7': 5, '41_983_DF_DCIS_INCIDMORFER_COM_1': 4, '41_993_DCIS_VEICOLIPRA_COM_1': 4, '60_1004_DF_DCIS_MUSVIS_COM_1': 3, 'DF_COMP_FRA_IND_MUNICIPAL_01': 3, 'DF_DCSS_ABITAZIONI_TV_1': 9, 'DF_DCSS_EMPLP_2_COM': 7, 'DF_DCSS_ISTR_LAV_PEN_2_TV_1': 10, 'DF_DCSS_ISTR_LAV_PEN_2_TV_3': 10, 'DF_DCSS_ISTR_LAV_PEN_2_TV_5': 10, 'DF_DCSS_POP_DEMCITMIG_TV_1': 9, 'DF_DCSS_POP_DEMCITMIG_TV_3': 9, '165_1245_DF_DCIS_PREVCOM_1': 5, '22_289_DF_DCIS_POPRES1_24': 6}
areas = '+'.join(f'{c:06d}' for c in sorted(IDS)) + '+ITI18+ITI1+IT'
for flow, dims in FLOWS.items():
    out = RAW / f'sdmx/{flow}.csv'
    if out.exists(): continue
    r = requests.get(f'https://esploradati.istat.it/SDMXWS/rest/data/IT1,{flow}/A.{areas}{"." * (dims - 2)}/ALL/', headers={'Accept': 'application/vnd.sdmx.data+csv;version=1.0.0'}, timeout=400)
    r.raise_for_status(); assert 'OBS_VALUE' in r.text[:2000], flow; out.write_bytes(r.content); print('istat', flow, flush=True); time.sleep(20)

# ---- boundaries
if not (C / 'com.pkl').exists():
    z = zipfile.ZipFile(RAW / 'lim2024.zip'); p = 'Limiti01012024/Com01012024/Com01012024_WGS84'
    rd = shapefile.Reader(**{k: io.BytesIO(z.read(f'{p}.{k}')) for k in ('shp', 'dbf', 'shx')}, encoding='utf8')
    G = {int(r['PRO_COM']): (r['COMUNE'], shape(rd.shape(i).__geo_interface__).buffer(0)) for i, r in enumerate(rd.iterRecords(fields=['PRO_COM', 'COMUNE'])) if int(r['PRO_COM']) in IDS}
    pickle.dump((G, {}, unary_union([g for _, g in G.values()])), open(C / 'com.pkl', 'wb'))
G, _, U = pickle.load(open(C / 'com.pkl', 'rb')); inv = Transformer.from_crs(32632, 4326, always_xy=True).transform
assert len(G) == 12


def bbox(m):
    b = U.buffer(m).bounds; xs, ys = zip(*[inv(x, y) for x in (b[0], b[2]) for y in (b[1], b[3])]); return b, min(xs), min(ys), max(xs), max(ys)


# ---- census sections
if not (C / 'sezrows.pkl').exists():
    zipfile.ZipFile(RAW / 'sez21.zip').extract('R09_indicatori_2021_sezioni.xlsx', RAW / 'sez')
    z = zipfile.ZipFile(RAW / 'R09_21.zip'); [z.extract(n, RAW / 'sez') for n in z.namelist() if n.startswith(('SHP/', 'TAB/LOC'))]
    it = openpyxl.load_workbook(RAW / 'sez/R09_indicatori_2021_sezioni.xlsx', read_only=True).worksheets[0].iter_rows(values_only=True); H = list(next(it))
    rows = [d for d in (dict(zip(H, r)) for r in it) if str(d['PROCOM']).isdigit() and int(d['PROCOM']) in IDS]
    pickle.dump(rows, open(C / 'sezrows.pkl', 'wb')); print('census sections', len(rows), flush=True)

# ---- OpenStreetMap: tagged nodes and ways near the valley, multipolygon outlines, protected areas
if not (C / 'areas.pkl').exists():
    _, x0, y0, x1, y1 = bbox(6000); inb = lambda l: x0 <= l.lon <= x1 and y0 <= l.lat <= y1
    N, W, A, P = [], [], [], []; fab = osmium.geom.WKBFactory(); KEYS = ('building', 'historic', 'amenity', 'tourism', 'natural', 'landuse', 'power')

    class H_(osmium.SimpleHandler):
        def node(s, n):
            if len(n.tags) and inb(n.location): N.append((n.id, n.location.lon, n.location.lat, dict(n.tags)))

        def way(s, w):
            if not len(w.tags): return
            c = [(p.location.lon, p.location.lat) for p in w.nodes if p.location.valid()]
            if c and any(x0 <= c[i][0] <= x1 and y0 <= c[i][1] <= y1 for i in (0, len(c) // 2, -1)): W.append((w.id, c, dict(w.tags)))

        def area(s, a):
            t = dict(a.tags)
            if t.get('boundary') in ('national_park', 'protected_area') or t.get('leisure') == 'nature_reserve':
                try: g = wkb.loads(fab.create_multipolygon(a), hex=True)
                except RuntimeError: return
                b = g.bounds
                if b[0] < x1 and b[2] > x0 and b[1] < y1 and b[3] > y0: P.append((t, g))
            elif not a.from_way() and any(k in t for k in KEYS) and t.get('natural') not in ('wood', 'scrub', 'grassland', 'heath') and t.get('landuse') not in ('forest', 'farmland', 'meadow', 'grass'):
                for r in a.outer_rings():
                    c = [(n.lon, n.lat) for n in r]
                    if x0 <= c[0][0] <= x1 and y0 <= c[0][1] <= y1: A.append((a.orig_id(), c, t))

    H_().apply_file(str(RAW / 'centro.osm.pbf'), locations=True, idx='flex_mem')
    pickle.dump((N, W, []), open(C / 'osm.pkl', 'wb')); pickle.dump(P, open(C / 'parks.pkl', 'wb')); pickle.dump(A, open(C / 'areas.pkl', 'wb')); print('osm', len(N), len(W), len(A), len(P), flush=True)

# ---- elevation (20 m) and land cover (10 m), in UTM 32N
if not (C / 'rast.npz').exists():
    b, x0, y0, x1, y1 = bbox(6500); R = 20; w, h = int((b[2] - b[0]) / R), int((b[3] - b[1]) / R); n = 2 ** 13
    tx = lambda lon: int((lon + 180) / 360 * n); ty = lambda lat: int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
    X, Y = range(tx(x0), tx(x1) + 1), range(ty(y1), ty(y0) + 1); D = np.zeros((len(Y) * 256, len(X) * 256), 'f4')
    for i, x in enumerate(X):
        for j, y in enumerate(Y):
            a = np.asarray(Image.open(io.BytesIO(S.get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/13/{x}/{y}.png', timeout=60).content)).convert('RGB')).astype('f4')
            D[j * 256:j * 256 + 256, i * 256:i * 256 + 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    c = 40075016.685578488; dem = np.zeros((h, w), 'f4')
    reproject(D, dem, src_transform=from_origin(-c / 2 + X[0] * c / n, c / 2 - Y[0] * c / n, c / n / 256, c / n / 256), src_crs='EPSG:3857', dst_transform=from_origin(b[0], b[3], R, R), dst_crs='EPSG:32632', resampling=Resampling.average)
    with rasterio.open('/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N42E009_Map.tif') as d:
        win = from_bounds(x0, y0, x1, y1, d.transform).round_offsets().round_lengths(); a = d.read(1, window=win); t = d.window_transform(win); crs = d.crs
    lc = np.zeros((h * 2, w * 2), 'u1'); reproject(a, lc, src_transform=t, src_crs=crs, dst_transform=from_origin(b[0], b[3], 10, 10), dst_crs='EPSG:32632', resampling=Resampling.nearest)
    np.savez_compressed(C / 'rast.npz', dem=dem, lc=lc, origin=np.array([b[0], b[3], R])); print('rasters', dem.shape, flush=True)

# ---- climate: ERA5 on a 7 km grid, 2016-2025
if not (RAW / 'climate.json').exists():
    b = U.bounds; near = U.buffer(2500); out = []
    pts = [(x, y, *inv(x, y)) for x in np.arange(b[0] + 3500, b[2], 7000) for y in np.arange(b[1] + 3500, b[3], 7000) if near.contains(Point(x, y))]
    for i in range(0, len(pts), 6):
        q = pts[i:i + 6]
        for _ in range(5):
            r = S.get('https://archive-api.open-meteo.com/v1/archive', params=dict(latitude=','.join('%.4f' % p[3] for p in q), longitude=','.join('%.4f' % p[2] for p in q), start_date='2016-01-01', end_date='2025-12-31', daily='temperature_2m_mean,precipitation_sum', timezone='Europe/Rome'), timeout=120)
            if r.status_code == 200: break
            time.sleep(65)                                   # free tier: limited calls per minute
        r.raise_for_status(); J = r.json()
        for p, j in zip(q, J if isinstance(J, list) else [J]):
            d = j['daily']; m = np.array([int(s[5:7]) for s in d['time']]); te, pr = np.array(d['temperature_2m_mean'], float), np.array(d['precipitation_sum'], float)
            out.append(dict(x=p[0], y=p[1], elev=j['elevation'], t=float(np.nanmean(te)), p=float(np.nansum(pr)) / 10, tm=[float(np.nanmean(te[m == k])) for k in range(1, 13)], pm=[float(np.nansum(pr[m == k])) / 10 for k in range(1, 13)]))
        time.sleep(15)
    json.dump(out, open(RAW / 'climate.json', 'w')); print('climate points', len(out), flush=True)
print('done')
