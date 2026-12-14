#!/bin/sh
# Windsor-Essex: the worldwide recipe (tools/bake/world.sh), with everything outside Windsor-Essex left out.
# The bounds are a rectangle, and the river border means a rectangle always takes in part of Detroit and Michigan.
# land.geojson is the real outline (Essex County, the City of Windsor and Pelee Township, plus the whole of both bridges, from OpenStreetMap), and
# only streets and buildings inside it are kept. Needs osmium-tool (brew install osmium-tool).
set -e
: "${ROOT:?run this with: npm run bake}"; cd "$ROOT"; C=cities/$CITY; V=$ROOT/.geo/venv-world
command -v osmium >/dev/null || { echo "osmium-tool is missing: brew install osmium-tool"; exit 1; }
[ -x "$V/bin/python" ] || { uv venv -q --python 3.12 "$V"; uv pip install -q --python "$V/bin/python" -r tools/bake/requirements.txt; }
mkdir -p "$G/osm" "$G/overture"

# OpenStreetMap: download the region in bake.json "osm", plus any in "osm_more" (Michigan, for the US half of the
# bridges), keep only what is inside the outline, merge them, and drop the big files.
if [ ! -s "$G/osm/region.osm.pbf" ]; then
  i=0
  "$V/bin/python" -c "import json; d=json.load(open('$C/bake.json')); print('\\n'.join([d['osm']] + d.get('osm_more', [])))" | while read -r u; do
    echo "downloading $u"
    curl -fSL --retry 3 -o "$G/osm/full.osm.pbf.part" "$u" && mv "$G/osm/full.osm.pbf.part" "$G/osm/full.osm.pbf"
    osmium extract --overwrite -p "$C/land.geojson" "$G/osm/full.osm.pbf" -o "$G/osm/part_$i.osm.pbf"
    rm "$G/osm/full.osm.pbf"; i=$((i + 1))
  done
  osmium merge --overwrite "$G"/osm/part_*.osm.pbf -o "$G/osm/region.osm.pbf"
  rm "$G"/osm/part_*.osm.pbf
fi

# Overture buildings come in by the rectangle: keep those whose centre is inside the outline.
if [ ! -s "$G/overture/water.parquet" ]; then
  "$V/bin/python" tools/bake/fetch_overture.py "$G/overture"
  "$V/bin/python" "$C/keep_inside.py" "$G/overture/building.parquet" "$C/land.geojson"
fi

# The lakes and the Detroit River: from Overture, since the cut breaks OpenStreetMap's (see add_lakes.py).
[ -s "$G/osm/layers.pkl" ] || "$V/bin/python" tools/bake/osm_extract.py "$G/osm/region.osm.pbf" "$G/osm/layers.pkl"
"$V/bin/python" "$C/bridges.py" "$G/overture/building.parquet"
"$V/bin/python" "$C/parts.py" "$G/overture/building.parquet" "$G/osm/layers.pkl"
"$V/bin/python" "$C/via_line.py" "$G/osm/layers.pkl" "$G/misc/gtfs_via.zip"
"$V/bin/python" "$C/add_lakes.py" "$G/overture/water.parquet" "$G/osm/layers.pkl"

exec sh tools/bake/world.sh
