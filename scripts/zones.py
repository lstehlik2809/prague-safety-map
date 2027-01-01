"""One-time build of data/zones.json from the two pinned archives.

The police publish every record at the centre of a fixed Voronoi zone clipped to
its municipality. Each zone is stored as [lon, lat, {hexagon: share of area}], so
refresh.py can spread a zone's records over the hexagons the zone really covers.
Rarely used zones may appear in only one file, so both contribute.
Usage: python scripts/zones.py kriminalita_praha_bunky_mesice.csv 2023_554782.csv
"""
import csv
import json
import math
import sys
from pathlib import Path

import h3
import shapely
from shapely.geometry import MultiPoint, Polygon, shape

GEO = json.loads(Path("data/geo.json").read_text())
SCALE = math.cos(math.radians(50.08))  # Equal units in both axes around Prague.


def flat(geom):
    return shapely.transform(geom, lambda c: c * [SCALE, 1])


city = shape(dict(type="MultiPolygon" if GEO["multi"] else "Polygon", coordinates=GEO["city"]))


def centres(path, x, y):
    with open(path, encoding="utf-8-sig") as f:
        found = {(r[x], r[y]) for r in csv.DictReader(f) if r.get("relevance", "4") == "4"}
    found = sorted((float(a), float(b)) for a, b in found if a and b)
    return [p for p in found if shapely.contains_xy(city, *p)]


points = centres(sys.argv[1], "lon", "lat")
known = shapely.STRtree(shapely.points(points))
points += [p for p in centres(sys.argv[2], "x", "y")
           if math.dist(p, points[known.nearest(shapely.Point(p))]) > 0.0005]
points.sort()
city = flat(city)
polygons = shapely.voronoi_polygons(MultiPoint([(x * SCALE, y) for x, y in points]),
                                    extend_to=city, ordered=True).geoms
keys = list(GEO["cells"])
hexes = [flat(Polygon([(x, y) for y, x in h3.cell_to_boundary(k)])) for k in keys]
tree = shapely.STRtree(hexes)
zones = []
for (x, y), polygon in zip(points, polygons, strict=True):
    assert polygon.contains(shapely.Point(x * SCALE, y))
    zone = polygon.intersection(city)
    parts = {keys[i]: zone.intersection(hexes[i]).area for i in tree.query(zone)}
    total = sum(parts.values())
    assert math.isclose(total, zone.area, rel_tol=0.01)
    shares = {k: round(a / total, 4) for k, a in sorted(parts.items()) if a / total >= 0.001}
    zones.append([x, y, shares])
Path("data/zones.json").write_text(json.dumps(zones, separators=(",", ":")) + "\n")
print(len(zones), "zones")
