"""Put the Great Lakes and the Detroit River into the OpenStreetMap layers from Overture.

The worldwide bake takes the sea from Overture (subtype 'ocean') and every lake and river from OpenStreetMap. Here
the water is lakes, not ocean, and OpenStreetMap draws Lake Erie, Lake St. Clair and the Detroit River as huge
relations that the cut to land.geojson breaks, so without this step the map has no river and no lakes.
python add_lakes.py <overture water.parquet> <osm layers.pkl>   (rewrites layers.pkl in place; safe to run twice)"""
import sys, pickle, duckdb, shapely
from shapely.geometry import box
from geo import S, W, N, E, to_local
water, pkl = sys.argv[1], sys.argv[2]
c = duckdb.connect(); c.execute('load spatial')
# lakes from about 10 km2 and rivers from about 50 km2: Erie, St. Clair and the Detroit River. Smaller water comes
# through OpenStreetMap already.
rows = c.execute(f"select subtype, coalesce(name, ''), wkb from '{water}' where (subtype = 'lake' and st_area(st_geomfromwkb(wkb)) > 1e-3) "
                 f"or (subtype = 'river' and st_area(st_geomfromwkb(wkb)) > 5e-3)").fetchall()
frame = box(W - 0.01, S - 0.01, E + 0.01, N + 0.01)
L = pickle.load(open(pkl, 'rb'))
L['water'] = [r for r in L['water'] if r[4] != 'overture']  # drop what an earlier run added
added = []
for sub, name, wkb in rows:
    g = shapely.from_wkb(bytes(wkb)).intersection(frame)
    if g.is_empty: continue
    if not name and sub == 'river': name = 'Detroit River'  # the only river this big here, St. Clair to Erie
    L['water'].append((to_local(g.buffer(0)), sub, name, '', 'overture'))
    added.append(name or sub)
assert any('Erie' in n for n in added) and 'Detroit River' in added, f'expected Lake Erie and the Detroit River, got {added}'
pickle.dump(L, open(pkl, 'wb'))
print('added from Overture:', ', '.join(added), flush=True)
