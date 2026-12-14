"""VIA's Windsor line as a one-route GTFS file the shapes baker reads -> .geo/windsor-essex/misc/gtfs_via.zip

VIA's own GTFS draws the line with 11 points across the county, which cuts corners off the real track. OpenStreetMap
names the track itself, the VIA Chatham Subdivision, so the route is drawn from that instead. The route keeps VIA's
route_id (119-618, Toronto - Windsor) and colour, so live VIA trains that report it run on this line.
    via_line.py <layers.pkl> <out.zip>"""
import sys, os, io, csv, pickle, zipfile
import numpy as np, shapely
from shapely.ops import linemerge
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '../../tools/bake'))
from geo import inv

STATION = (-83.007134, 42.324933)  # VIA Windsor (WDON)
layers, out = sys.argv[1:3]
L = pickle.load(open(layers, 'rb'))
parts = sorted(shapely.get_parts(linemerge([r[0] for r in L['rail'] if r[5] == 'VIA Chatham Subdivision' and not r[3]])), key=lambda g: -g.length)
assert parts and parts[0].length > 30000, 'VIA Chatham Subdivision not found whole in OpenStreetMap'
xy = np.array(parts[0].coords)[:, :2]
lon, lat = inv(xy[:, 0], xy[:, 1])
if abs(lon[-1] - STATION[0]) < abs(lon[0] - STATION[0]): lon, lat = lon[::-1], lat[::-1]  # from Windsor east

def table(rows):
    b = io.StringIO(); w = csv.writer(b, lineterminator='\n'); w.writerows(rows); return b.getvalue()
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('agency.txt', table([['agency_id', 'agency_name', 'agency_url', 'agency_timezone'], ['1', 'VIA Rail', 'https://www.viarail.ca', 'America/Toronto']]))
    z.writestr('routes.txt', table([['route_id', 'agency_id', 'route_short_name', 'route_long_name', 'route_type', 'route_color'], ['119-618', '1', 'VIA Rail', 'Toronto - Windsor', '2', 'FFCB06']]))
    z.writestr('trips.txt', table([['route_id', 'service_id', 'trip_id', 'direction_id', 'shape_id'], ['119-618', 'all', 'east', '0', 'windsor-east'], ['119-618', 'all', 'west', '1', 'windsor-west']]))
    pts = list(zip(lat, lon))
    z.writestr('shapes.txt', table([['shape_id', 'shape_pt_lat', 'shape_pt_lon', 'shape_pt_sequence']]
                                   + [['windsor-east', f'{a:.6f}', f'{o:.6f}', i] for i, (a, o) in enumerate(pts)]
                                   + [['windsor-west', f'{a:.6f}', f'{o:.6f}', i] for i, (a, o) in enumerate(pts[::-1])]))
print(f'VIA line: {parts[0].length / 1000:.1f} km, {len(pts)} points -> {out}', flush=True)
