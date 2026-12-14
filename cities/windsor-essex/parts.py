"""OpenStreetMap building parts into the Overture buildings the bake reads.  parts.py <building.parquet> <layers.pkl>

Overture gives a building with parts one outline at its tallest height, so Caesars Windsor, a low casino with two
hotel towers, bakes as a 108 m block 3.6 hectares across. Here each part from OpenStreetMap becomes its own building
at its own height, and the outline under it drops to the lowest part, so the towers stand on the podium.
Safe to run twice: earlier parts are dropped and the outline only ever comes down."""
import sys, os, re, pickle
import duckdb, numpy as np, shapely
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '../../tools/bake'))
from geo import inv

LEVEL = 3.4  # metres a storey, where a part gives levels and no height
pq, layers = sys.argv[1:3]
num = lambda v: float(m.group()) if v and (m := re.match(r'-?\d+(\.\d+)?', str(v).strip())) else None

def height(t):
    h = num(t.get('height')); lv = num(t.get('building:levels'))
    top = h if h else (lv * LEVEL + (2 if t.get('roof:shape') not in (None, 'flat') else 0) if lv else None)
    low = num(t.get('min_height')) or ((num(t.get('building:min_level')) or 0) * LEVEL)
    return (top, low) if top and top > low + 1 else (None, None)

parts = []
for g, t in pickle.load(open(layers, 'rb'))['part']:
    top, low = height(t)
    if not top: continue
    for p in shapely.get_parts(g):
        if p.geom_type != 'Polygon' or p.area < 20: continue
        xy = np.array(p.exterior.coords)[:, :2]; lon, lat = inv(xy[:, 0], xy[:, 1])
        parts.append((shapely.Polygon(np.column_stack([lon, lat])), top, low, t.get('building:material')))

con = duckdb.connect(); con.execute('install spatial; load spatial')
con.execute(f"create table b as select * from read_parquet('{pq}')")
con.execute("delete from b where id like 'part:%'")
rows, under = [], {}
for i, (p, top, low, mat) in enumerate(parts):
    w = shapely.to_wkb(p)
    rows.append((f'part:{i}', top, None, low or None, None, None, w, None, None, 'part', False, 'parts.py'))
    for bid, bw, h, fl, nm in con.execute("select id, wkb, height, num_floors, name from b where has_parts and ds <> 'parts.py' and st_intersects(st_geomfromwkb(wkb), st_geomfromwkb(?))", [w]).fetchall():
        o = shapely.from_wkb(bw)
        if o.intersection(p).area > 0.5 * p.area:
            under.setdefault(bid, [o, h, fl, []])[3].append((p, top, low))
            if nm and rows[-1][7] is None: rows[-1] = rows[-1][:7] + (nm,) + rows[-1][8:]  # a tower says which building it is
lowered = {}
for bid, (o, h, fl, ps) in under.items():
    cover = shapely.union_all([q for q, _, _ in ps]).intersection(o).area / o.area
    # parts that fill the outline: it sits under the lowest of them. Parts that leave most of it bare: the bare rest
    # is a podium nobody mapped. shortcut: 4 storeys when the outline gives no floor count; map the podium as a part to fix
    lowest = min(t if lw < 3 else lw for _, t, lw in ps)
    lowered[bid] = min(h or lowest, lowest if cover > 0.8 else (fl * LEVEL if fl else 4 * LEVEL))
for bid, h in lowered.items(): con.execute('update b set height = ? where id = ?', [h, bid])
con.executemany('insert into b (id, height, num_floors, min_height, roof_shape, roof_height, wkb, name, subtype, class, has_parts, ds) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', rows)
con.execute(f"copy b to '{pq}.tmp' (format parquet)"); os.replace(pq + '.tmp', pq)
cz = con.execute("select height from b where name = 'Caesars Windsor'").fetchone()
print(f'building parts {len(rows)}, outlines lowered {len(lowered)}, Caesars Windsor outline {cz and cz[0]} m', flush=True)
assert len(rows) > 20
