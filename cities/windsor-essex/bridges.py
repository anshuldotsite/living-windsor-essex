"""Add the Ambassador and Gordie Howe bridges' decks and cables to the buildings, as parts lifted off the ground.

The towers are already in the data (OpenStreetMap pylons, 118 m and 220 m). This adds what joins them, sized from the
real bridges and placed from the towers' positions. Safe to run again: it first drops the parts it made before.
    python bridges.py building.parquet
"""
import math, sys
import duckdb, numpy as np, shapely
from shapely.geometry import Polygon

# tower positions (lat, lon) from OSM ways 656928839 / 469346651 and 1323474508 / 1323474509
BRIDGES = [
    dict(name='Ambassador Bridge', kind='suspension', a=(42.30989, -83.07272), b=(42.31446, -83.07568),
         tower=118, deck=46, width=18, ramp=600, back=250),
    dict(name='Gordie Howe International Bridge', kind='stayed', a=(42.28500, -83.09409), b=(42.29015, -83.10172),
         tower=220, deck=42, width=37, ramp=900, back=420),
]
M_LAT = 111132.0

class Frame:
    """metres along the bridge (t, from tower a toward b) and across it (s, to the left), to lon/lat"""
    def __init__(s, a, b):
        s.lat0, s.lon0 = a; s.mlon = M_LAT * math.cos(math.radians(a[0]))
        d = np.array([(b[1] - a[1]) * s.mlon, (b[0] - a[0]) * M_LAT]); s.L = float(np.linalg.norm(d)); s.u = d / s.L; s.v = np.array([-s.u[1], s.u[0]])
    def ll(s, t, w):
        x, y = s.u * t + s.v * w; return (s.lon0 + x / s.mlon, s.lat0 + y / M_LAT)

def road(B, F, t):
    """the deck height bake.json "decks" gives the road at t: full between the towers, ramping down beyond"""
    out = max(0.0, -t, t - F.L); return B['deck'] * max(0.0, 1 - out / B['ramp'])

def bar(F, p, q, width):
    """a flat rectangle `width` wide from p to q, each (t, s)"""
    (t0, s0), (t1, s1) = p, q; dt, ds = t1 - t0, s1 - s0; n = math.hypot(dt, ds) or 1.0
    ot, os_ = -ds / n * width / 2, dt / n * width / 2
    if n < width: ot, os_ = width / 2, 0.0  # a near-vertical piece: a square around it
    pts = [(t0 + ot, s0 + os_), (t1 + ot, s1 + os_), (t1 - ot, s1 - os_), (t0 - ot, s0 - os_)]
    if n < width: pts = [(t0 - width / 2, s0 - width / 2), (t0 + width / 2, s0 - width / 2), (t0 + width / 2, s0 + width / 2), (t0 - width / 2, s0 + width / 2)]
    return Polygon([F.ll(*q) for q in pts])

def line(F, pts, width, step):
    """a cable through 3D points (t, s, z), cut into short lifted pieces: (polygon, bottom, top)"""
    out = []
    for (t0, s0, z0), (t1, s1, z1) in zip(pts, pts[1:]):
        n = max(1, int(math.ceil(math.dist((t0, s0, z0), (t1, s1, z1)) / step)))
        for k in range(n):
            a, b = k / n, (k + 1) / n
            p = (t0 + (t1 - t0) * a, s0 + (s1 - s0) * a); q = (t0 + (t1 - t0) * b, s0 + (s1 - s0) * b)
            za, zb = z0 + (z1 - z0) * a, z0 + (z1 - z0) * b
            out.append((bar(F, p, q, width), min(za, zb) - width / 2, max(za, zb) + width / 2))
    return out

def parts(B):
    F = Frame(B['a'], B['b']); L, H, D, W, back = F.L, B['tower'], B['deck'], B['width'], B['back']; out = []
    # the deck girder, just under the road the whole way it is lifted
    for t in np.arange(-back - 200, L + back + 200, 40.0):
        top = road(B, F, t + 20) - 0.3
        if top > 4.5: out.append((bar(F, (t, 0), (t + 40, 0), W), top - 4.0, top))
    if B['kind'] == 'suspension':
        side, low = W / 2 + 1.5, D + 4.0
        for s in (-side, side):
            main = [(t, s, low + (H - 2 - low) * (2 * t / L - 1) ** 2) for t in np.linspace(0, L, 41)]
            out += line(F, main, 1.6, 8.0)
            for t0, t1 in ((0, -back), (L, L + back)):  # backstays down to the anchorages
                out += line(F, [(t0, s, H - 2), (t1, s, road(B, F, t1) + 1.0)], 1.6, 8.0)
            for t, _, z in main[1:-1]:  # hangers from the cable down to the deck
                out.append((bar(F, (t, s), (t, s), 0.7), D, z))
    else:
        n = 8  # the real bridge has 27 per fan; fewer, thinner ones read as cables at this scale, not a wall
        for t0, way in ((0.0, 1), (L, -1)):  # each tower, its stays fan out toward the river and the shore
            for side in (1, -1):
                for k in range(n):
                    d = 40 + k * (back - 40) / (n - 1); z = 150 + k * 62 / (n - 1)
                    t1 = t0 + side * way * d
                    for s in (-1, 1):
                        out += line(F, [(t0, s * 3.0, z), (t1, s * (W / 2 - 1), road(B, F, t1) + 0.5)], 0.9, 10.0)
    return out

def main(pq):
    con = duckdb.connect(); con.execute('install spatial; load spatial')
    con.execute(f"create table b as select * from read_parquet('{pq}')")
    con.execute("delete from b where id like 'bridge:%'")
    rows = []
    for B in BRIDGES:
        for i, (g, z0, z1) in enumerate(parts(B)):
            rows.append((f"bridge:{B['name']}:{i}", z1, None, z0, None, None, shapely.to_wkb(g), B['name'], 'transportation', 'bridge_part', False, 'bridges.py'))
        for t in (B['a'], B['b']):  # name the towers already there, so they take the bridge's look
            con.execute("update b set name = ?, class = 'bridge_part' where st_contains(st_geomfromwkb(wkb), st_point(?, ?))", [B['name'], t[1], t[0]])
    con.executemany('insert into b (id, height, num_floors, min_height, roof_shape, roof_height, wkb, name, subtype, class, has_parts, ds) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', rows)
    named = con.execute("select name, count(*) from b where class = 'bridge_part' and id not like 'bridge:%' group by name").fetchall()
    con.execute(f"copy b to '{pq}.tmp' (format parquet)")
    con.close()
    import os; os.replace(pq + '.tmp', pq)
    print('bridge parts', len(rows), 'towers named', named)
    assert len(rows) > 500 and len(named) == 2, 'expected both bridges and their towers'

if __name__ == '__main__':
    main(sys.argv[1])
