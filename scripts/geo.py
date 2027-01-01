"""One-time map build. Coordinates in [latitude, longitude] order in the client."""
import json, sys
from pathlib import Path
import h3, shapely
from shapely.geometry import shape, mapping, Point, Polygon

features = json.load(open(sys.argv[1]))['features']
areas = {f['properties']['nazev_mc']:shape(f['geometry']) for f in features}
assert len(areas)==57
city = shapely.union_all(list(areas.values())).buffer(0)
shapely.prepare(city)
stops = [[s['name'],round(s['avgLat'],5),round(s['avgLon'],5)] for s in json.load(open(sys.argv[2]))['stopGroups'] if s['municipality']=='Praha' and city.contains(Point(s['avgLon'],s['avgLat']))]
places = [
 ['Vinohrady',50.0753,14.4385],['Staré Město',50.0874,14.4212],['Pražský hrad',50.0909,14.4005],['Karlův most',50.0865,14.4114],
 ['Wenceslas Square · Václavské náměstí',50.081,14.427],['Old Town Square · Staroměstské náměstí',50.0875,14.4213],['Malá Strana',50.088,14.4035],
 ['Josefov',50.09,14.418],['Letná',50.0989,14.4184],['Karlín',50.0924,14.451],['Žižkov',50.0849,14.454],
 ['Smíchov',50.0714,14.4034],['Holešovice',50.1037,14.45],['Dejvice',50.1008,14.3932],['Nusle',50.0653,14.4413],['Vršovice',50.069,14.4601],
 ['Nové Město',50.077,14.4207],['Libeň',50.109,14.473],['Břevnov',50.0832,14.3627],['Bubeneč',50.102,14.405],['Stromovka',50.1067,14.42],
 ['Petřín',50.082,14.395],['Florenc',50.0903,14.439],['Vyšehrad',50.0649,14.419],
 ['Prague Airport · Letiště Václava Havla',50.106,14.269],['Charles Bridge',50.0865,14.4114],['Prague Castle',50.0909,14.4005]]
keys=h3.h3shape_to_cells_experimental(h3.geo_to_h3shape(mapping(city)),8,'overlap')
cells={}
for k in sorted(keys):
    y,x=h3.cell_to_latlng(k)
    boundary=[[round(a,6),round(b,6)] for a,b in h3.cell_to_boundary(k)]
    poly=Polygon([(b,a) for a,b in boundary])
    ratio=poly.intersection(city).area/poly.area
    if not ratio:continue
    pt=Point(x,y) if city.contains(Point(x,y)) else poly.intersection(city).representative_point()
    district=min(areas,key=lambda a:areas[a].distance(pt))
    cells[k]=[round(pt.y,6),round(pt.x,6),district,round(ratio,4),boundary]
for a,p in areas.items():
    c=p.representative_point()
    places.append([a,round(c.y,5),round(c.x,5)])
def save(name,obj):
    Path('data/'+name+'.json').write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':')))
save('geo',dict(cells=cells,city=mapping(city.simplify(.000035))['coordinates'],multi=city.geom_type=='MultiPolygon',places=places+stops))
print(len(cells),len(stops),city.geom_type)
