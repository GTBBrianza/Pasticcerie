"""Ospedali e caserme (polizia, carabinieri, polizia locale) da OpenStreetMap -> src/emergency-data.js

  python3 tools/build_emergency.py <area.osm.pbf>

Si prendono amenity=hospital (pronto soccorso se emergency=yes) e amenity=police, sia punti sia
edifici/aree (si usa il centro). Il file e' piccolo e si importa direttamente dal gioco.
Il tipo di caserma si ricava da operator/name: carabinieri, polizia di stato, polizia locale.
"""
import json, os, sys
import osmium

pbf = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'emergency-data.js')


def force_kind(t):
    s = ' '.join((t.get(k) or '') for k in ('operator', 'name', 'police:type', 'official_name')).lower()
    if 'carabinieri' in s:
        return 'cc'
    if 'locale' in s or 'municipale' in s or 'comunale' in s or 'vigili' in s:
        return 'pl'
    if 'finanza' in s:
        return 'gdf'
    return 'ps'


class H(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.out = []

    def add(self, t, lat, lon):
        am = t.get('amenity')
        if am == 'hospital':
            self.out.append({'t': 'h', 'lat': round(lat, 6), 'lon': round(lon, 6), 'n': t.get('name', ''), 'ps': 1 if t.get('emergency') == 'yes' else 0})
        elif am == 'police':
            self.out.append({'t': 'p', 'k': force_kind(t), 'lat': round(lat, 6), 'lon': round(lon, 6), 'n': t.get('name', '')})

    def node(self, n):
        if n.tags.get('amenity') in ('hospital', 'police'):
            self.add(n.tags, n.location.lat, n.location.lon)

    def area(self, a):
        if a.tags.get('amenity') not in ('hospital', 'police'):
            return
        la = lo = c = 0
        try:
            for r in a.outer_rings():
                for nd in r:
                    la += nd.lat; lo += nd.lon; c += 1
        except Exception:
            return
        if c:
            self.add(a.tags, la / c, lo / c)


h = H()
h.apply_file(pbf, locations=True)
# doppioni (punto dentro l'area dello stesso posto): uno solo entro 80 m con lo stesso tipo
res = []
for e in sorted(h.out, key=lambda e: -len(e['n'])):
    if any(r['t'] == e['t'] and abs(r['lat'] - e['lat']) < 0.0008 and abs(r['lon'] - e['lon']) < 0.0011 for r in res):
        continue
    res.append(e)
res.sort(key=lambda e: (e['t'], e['lat'], e['lon']))
with open(OUT, 'w') as f:
    f.write('// Generato da tools/build_emergency.py (dati OpenStreetMap, ODbL): ospedali e caserme.\n')
    f.write('// t: h ospedale (ps: pronto soccorso), p polizia (k: cc carabinieri, ps polizia di stato, pl polizia locale, gdf finanza)\n')
    f.write('export const EMERGENCY = ' + json.dumps(res, ensure_ascii=False, separators=(',', ':')).replace('},{', '},\n{') + ';\n')
from collections import Counter
print(len(res), Counter(e['t'] + ('-' + e.get('k', '') if e['t'] == 'p' else ('-ps' if e.get('ps') else '')) for e in res))
