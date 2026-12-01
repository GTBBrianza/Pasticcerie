"""Recinzioni dalle particelle del catasto (Agenzia delle Entrate, CC BY 4.0) -> dati a blocchi del gioco.

  python3 tools/add_parcel_fences.py <PARCELS.geoparquet> <area.osm.pbf> [data/tiles]

Le particelle sono quelle della cartografia catastale, convertite in geoparquet dal dataset
"Italian_Parcels" (huggingface.co/datasets/do-me/Italian_Parcels, file LOMBARDIA_parcels.geoparquet).
Il DBGT e OpenStreetMap disegnano solo le recinzioni viste dall'alto: molte mancano (coperte da
alberi e siepi, o mai rilevate). Qui si chiudono i lotti abitati:
  - si tengono le particelle con dentro una casa o un capannone e un po' di cortile o giardino
    (80-6000 m2, edifici sotto il 75% del lotto);
  - lato verso la strada (entro 14 m da una strada carrabile): cancellata su muretto (villette e
    palazzine) o rete alta (capannoni);
  - altri lati: siepe o rete (scelta fissa per lotto), un solo tratto dove due lotti si toccano;
  - mai sopra strade, marciapiedi, vialetti e sentieri (si lascia il varco), mai attraverso gli
    edifici (case a schiera: muri in comune), e non dove c'e' gia' una recinzione o un muro (DBGT, OSM).
Le recinzioni aggiunte vanno in coda a 'ba' di ogni blocco; 'bcat' ne conta il numero, cosi' lo script
si puo' rilanciare (prima toglie quelle della volta precedente).
"""
import base64, gzip, json, math, os, re, sys, zlib
from collections import defaultdict
import numpy as np
import osmium
import pyarrow.parquet as pq
import shapely
from shapely.geometry import LineString, Polygon, MultiLineString
from shapely.ops import unary_union
from shapely.strtree import STRtree

pq_path, pbf = sys.argv[1], sys.argv[2]
TILES = sys.argv[3] if len(sys.argv) > 3 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'tiles')
DATA = os.path.dirname(os.path.abspath(TILES))
# solo per prove: AREA=lat_min,lon_min,lat_max,lon_max limita le particelle a un riquadro
AREA = [float(v) for v in os.environ['AREA'].split(',')] if os.environ.get('AREA') else None


def read_js(path):
    t = open(path).read()
    m = re.match(r'BDS_DATA\("([^"]+)","(\w+)","([^"]+)"\);', t)
    return m.group(1), json.loads(gzip.decompress(base64.b64decode(m.group(3))))


def write_js(path, key, obj):
    payload = json.dumps(obj, separators=(',', ':')).encode()
    b64 = base64.b64encode(gzip.compress(payload, 9, mtime=0)).decode()
    with open(path, 'w') as f:
        f.write('BDS_DATA(%s,%s,"%s");\n' % (json.dumps(key), json.dumps('json'), b64))


def dec_ring(a, i0):
    pts, x, z = [], 0, 0
    for i in range(i0, len(a) - 1, 2):
        x += a[i]; z += a[i + 1]
        pts.append((x / 10, z / 10))
    return pts


def enc_ring(pts):
    out, px, pz = [], 0, 0
    for x, z in pts:
        qx, qz = int(round(x * 10)), int(round(z * 10))
        out += [qx - px, qz - pz]; px, pz = qx, qz
    return out


def dp(pts, eps):
    if len(pts) < 3:
        return pts
    a, b = np.array(pts[0]), np.array(pts[-1])
    ab = b - a; L = np.hypot(*ab) or 1e-9
    d = [abs((ab[0] * (p[1] - a[1]) - ab[1] * (p[0] - a[0])) / L) for p in pts[1:-1]]
    i = int(np.argmax(d)) + 1
    if d[i - 1] > eps:
        return dp(pts[:i + 1], eps)[:-1] + dp(pts[i:], eps)
    return [pts[0], pts[-1]]


_, meta = read_js(os.path.join(DATA, 'meta.js'))
P = meta['proj']; lat0, lon0, kx, kz = P['lat0'], P['lon0'], P['kx'], P['kz']
S, W, N, E = P['bbox']
TILE = meta['tile']
xmin = (W - lon0) * kx; zmin = -(N - lat0) * kz
fwd = lambda lat, lon: ((lon - lon0) * kx, -(lat - lat0) * kz)
tile_of = lambda x, z: (int((x - xmin) // TILE), int((z - zmin) // TILE))

# ---------------------------------------------------------------- blocchi: edifici, recinzioni, sentieri
print('lettura blocchi...')
tiles = {}
blds, bkinds, bars, paths = [], [], [], []
for fn in os.listdir(TILES):
    if not fn.startswith('t_'):
        continue
    key, d = read_js(os.path.join(TILES, fn))
    n_old = d.pop('bcat', 0)
    if n_old:
        d['ba'] = d['ba'][:len(d['ba']) - n_old]
    tiles[fn] = (key, d)
    for b in d.get('b', []):
        r = dec_ring(b, 8)
        if len(r) >= 3:
            blds.append(r); bkinds.append(b[0])
    for b in d.get('ba', []):
        r = dec_ring(b, 2)
        if len(r) >= 2:
            bars.append(r)
    for p in d.get('pa', []):
        r = dec_ring(p, 3)
        if len(r) >= 2:
            paths.append((p[1] / 10, r))
print('edifici', len(blds), 'recinzioni esistenti', len(bars), 'sentieri', len(paths))

# ---------------------------------------------------------------- strade da OSM
# larghezze stimate per eccesso (le strade del gioco hanno corsie, sosta e banchine)
HW = {'motorway': 14, 'trunk': 12, 'primary': 10, 'secondary': 9, 'tertiary': 8, 'unclassified': 6.5, 'residential': 6.5,
      'living_street': 5.5, 'service': 4, 'motorway_link': 7, 'trunk_link': 7, 'primary_link': 7, 'secondary_link': 7,
      'tertiary_link': 7, 'track': 3, 'pedestrian': 6, 'footway': 2, 'path': 1.6, 'cycleway': 2.2, 'steps': 2, 'bridleway': 2}
CARR = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street',
        'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'pedestrian'}


class RH(osmium.SimpleHandler):
    def __init__(self):
        super().__init__(); self.out = []

    def way(self, w):
        h = w.tags.get('highway')
        if h not in HW:
            return
        try:
            pts = [fwd(n.lat, n.lon) for n in w.nodes]
        except Exception:
            return
        if len(pts) >= 2:
            wd = HW[h]
            try:
                wd = max(wd, float((w.tags.get('width') or '').replace(',', '.').split()[0]))
            except Exception:
                pass
            self.out.append((h, wd, pts))


print('strade da OSM...')
rh = RH(); rh.apply_file(pbf, locations=True)
roads = rh.out
print('strade', len(roads))

# ---------------------------------------------------------------- particelle nel riquadro
print('particelle...')
f = pq.ParquetFile(pq_path)
polys, pids = [], []
for g in range(f.metadata.num_row_groups):
    t = f.read_row_group(g, columns=['lowerCorner', 'upperCorner', 'gml_id', 'geometry'])
    lo = np.array([s.split() for s in t.column('lowerCorner').to_pylist()], dtype=float)
    up = np.array([s.split() for s in t.column('upperCorner').to_pylist()], dtype=float)
    sel = (lo[:, 0] > S) & (up[:, 0] < N) & (lo[:, 1] > W) & (up[:, 1] < E)
    if AREA:
        sel &= (lo[:, 0] > AREA[0]) & (up[:, 0] < AREA[2]) & (lo[:, 1] > AREA[1]) & (up[:, 1] < AREA[3])
    idx = np.nonzero(sel)[0]
    if not len(idx):
        continue
    geoms = shapely.from_wkb(np.array(t.column('geometry').to_pylist(), dtype=object)[idx])
    ids = np.array(t.column('gml_id').to_pylist(), dtype=object)[idx]
    for gm, pid in zip(geoms, ids):
        if gm is None or gm.is_empty:
            continue
        for pg in (gm.geoms if gm.geom_type == 'MultiPolygon' else [gm]):
            # WKB in gradi: x = lon, y = lat (asse lat/lon invertito in alcuni file: si controlla)
            c = np.asarray(pg.exterior.coords)
            if c[0, 0] > 30:          # (lat, lon)
                c = c[:, ::-1]
            x = (c[:, 0] - lon0) * kx; z = -(c[:, 1] - lat0) * kz
            polys.append(Polygon(np.column_stack([x, z]))); pids.append(pid)
    print(' gruppo', g, 'particelle finora', len(polys))
del f

# ---------------------------------------------------------------- scelta dei lotti
bpoly = [Polygon(r) for r in blds]
bpoly = [p if p.is_valid else p.buffer(0) for p in bpoly]
btree = STRtree(bpoly)
cent = shapely.centroid(bpoly)
lot_kind = {}          # indice particella -> 'res' | 'ind'
for i, pg in enumerate(polys):
    if not pg.is_valid:
        pg = pg.buffer(0)
        if pg.geom_type == 'MultiPolygon':          # riparata in piu' pezzi: si tiene il piu' grande
            pg = max(pg.geoms, key=lambda g: g.area)
        if pg.geom_type != 'Polygon' or pg.is_empty:
            continue
        polys[i] = pg
    a = pg.area
    if a < 80 or a > 6000:
        continue
    hits = [j for j in btree.query(pg) if pg.contains(cent[j])]
    if not hits:
        continue
    ba = sum(bpoly[j].area for j in hits)
    if ba > 0.75 * a:
        continue
    kinds = {bkinds[j] for j in hits}
    if kinds & {4, 5}:           # negozi, chiese: aperti
        continue
    lot_kind[i] = 'ind' if 3 in kinds else 'res'
print('lotti da recintare', len(lot_kind), 'su', len(polys))

# ---------------------------------------------------------------- ostacoli
obst, pad = [], []
for h, wd, pts in roads:
    obst.append(LineString(pts)); pad.append(wd / 2 + (2.0 if h in CARR else 0.6))      # carreggiata + marciapiede
for pw, pts in paths:
    obst.append(LineString(pts)); pad.append(pw / 2 + 0.4)
for r in bars:
    obst.append(LineString(r)); pad.append(1.6)
for p in bpoly:
    obst.append(p); pad.append(0.45)
otree = STRtree(obst)
car = [LineString(pts) for h, wd, pts in roads if h in CARR]
ctree = STRtree(car)

# ---------------------------------------------------------------- recinzioni, blocco per blocco
by_tile = defaultdict(list)
for i in lot_kind:
    c = polys[i].centroid
    by_tile[tile_of(c.x, c.y)].append(i)
added = defaultdict(list)
n_seg = 0
bufc = {}
hsh = lambda s: (zlib.crc32(s.encode()) & 0xffff) / 65535
for nt, (tk, lots) in enumerate(by_tile.items()):
    bufc.clear()                      # ingombri calcolati per blocco (memoria)
    if nt % 50 == 0:
        print(' blocco', nt, 'di', len(by_tile), 'tratti finora', n_seg, flush=True)
    # linee dei confini (i lati in comune una volta sola), con il lotto di appartenenza
    edges = {}
    for i in lots:
        c = list(polys[i].exterior.coords)
        for a, b in zip(c[:-1], c[1:]):
            ka = (round(a[0], 1), round(a[1], 1)); kb = (round(b[0], 1), round(b[1], 1))
            k = (ka, kb) if ka <= kb else (kb, ka)
            if k[0] != k[1] and k not in edges:
                edges[k] = i
    # lati uniti in polilinee per lotto
    per_lot = defaultdict(list)
    for (a, b), i in edges.items():
        per_lot[i].append(LineString([a, b]))
    for i, segs in per_lot.items():
        line = shapely.line_merge(MultiLineString(segs))
        near = []
        for j in otree.query(line.buffer(3.0)):
            bj = bufc.get(j)
            if bj is None:
                bj = bufc[j] = obst[j].buffer(pad[j], cap_style='flat' if obst[j].geom_type == 'LineString' else 'round')
            near.append(bj)
        rest = line.difference(unary_union(near)) if near else line
        style = lot_kind[i]
        rnd = hsh(pids[i])
        for g in (getattr(rest, 'geoms', [rest])):
            if g.geom_type != 'LineString' or g.length < 3:
                continue
            pts = dp(list(g.coords), 0.25)
            mid = g.interpolate(0.5, normalized=True)
            front = any(car[j].distance(mid) < 14 for j in ctree.query(mid.buffer(14)))
            if front:
                kind, h = (4, 1.6) if style == 'res' else (5, 2.0)          # cancellata / rete alta
            elif style == 'ind':
                kind, h = 5, 2.0
            else:
                kind, h = (1, 1.6) if rnd < 0.45 else (5, 1.5)             # siepe o rete
            tk2 = tile_of(*pts[len(pts) // 2])
            added[tk2].append([kind, int(h * 10)] + enc_ring(pts)); n_seg += 1
print('tratti di recinzione aggiunti', n_seg)

# ---------------------------------------------------------------- scrittura
for fn, (key, d) in tiles.items():
    tx, tz = map(int, fn[2:-3].split('_'))
    new = added.get((tx, tz), [])
    d['ba'] = d.get('ba', []) + new
    if new:
        d['bcat'] = len(new)
    write_js(os.path.join(TILES, fn), key, d)
print('fatto')
