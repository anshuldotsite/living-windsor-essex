"""Keep only the buildings in an Overture parquet whose centre lies inside an outline (GeoJSON).
python keep_inside.py building.parquet land.geojson   (rewrites the parquet in place)"""
import sys, os, json, duckdb
pq, land = sys.argv[1], sys.argv[2]
geom = json.dumps(json.load(open(land))['features'][0]['geometry'])
c = duckdb.connect()
c.execute("install spatial; load spatial")
before = c.execute(f"select count(*) from '{pq}'").fetchone()[0]
c.execute(f"copy (select * from '{pq}' where st_contains(st_geomfromgeojson(?), st_centroid(st_geomfromwkb(wkb)))) "
          f"to '{pq}.tmp' (format parquet)", [geom])
after = c.execute(f"select count(*) from read_parquet('{pq}.tmp')").fetchone()[0]
assert after > 300, f'only {after} of {before} buildings are inside {land}: check the outline'
os.replace(pq + '.tmp', pq)
print(f'kept {after} of {before} buildings inside {land}', flush=True)
