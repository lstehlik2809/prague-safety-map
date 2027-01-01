"""Roll forward only after twelve consecutive, validated police exports."""
import csv, datetime as dt, hashlib, io, json, sys, zipfile
from pathlib import Path
from collections import defaultdict
import h3, requests, shapely
from shapely.geometry import shape

GEO = json.loads(Path('data/geo.json').read_text())
CITY = shape(dict(type='MultiPolygon' if GEO['multi'] else 'Polygon', coordinates=GEO['city']))
shapely.prepare(CITY)
OUT = Path('data/reports.json')
TYPES = (41,43,42,37,8,3)
SNAPSHOT = 'ea0c3cc603770cb847ecbf3772ccc3eeed7ae04f856c4cd32c0c06c05d6b8a8a'

def month(i):
    d = dt.date.today().replace(day=1)
    for _ in range(i):
        d = (d - dt.timedelta(days=1)).replace(day=1)
    return d.strftime('%Y%m')

def download(key):
    url = f'https://kriminalita.policie.gov.cz/api/v2/downloads/{key}.zip'
    r = requests.get(url, timeout=60)
    print(key, r.status_code, len(r.content), flush=True)
    if r.status_code in (400,404,204): return
    r.raise_for_status()
    z = zipfile.ZipFile(io.BytesIO(r.content))
    return z.read(next(n for n in z.namelist() if Path(n).name==key+'.csv'))

def aggregate(raw,months,cases):
    reader=csv.DictReader(io.TextIOWrapper(io.BytesIO(raw),encoding='utf-8-sig'))
    assert {'id','x','y','date','state','relevance','types'} <= set(reader.fieldnames)
    for row in reader:
        if row['relevance']!='4' or row['state'] not in ('1','2'):continue
        if not row['types'].isdigit(): raise ValueError('Police classification changed')
        t=int(row['types'])
        if t not in TYPES:continue
        lon,lat=float(row['x']),float(row['y'])
        if not (14.2<lon<14.72 and 49.92<lat<50.19 and shapely.contains_xy(CITY,lon,lat)):continue
        k=h3.latlng_to_cell(lat,lon,8)
        m=row['date'][:7].replace('-','')
        if m not in months: continue
        if k not in GEO['cells']: raise ValueError('Unknown cell')
        # A report with more than one selected class belongs to the first in TYPES.
        v=(TYPES.index(t),k,months.index(m))
        cases[row['id']]=min(v,cases.get(row['id'],v))

def build():
    cases={}
    if len(sys.argv)>1:
        raw=Path(sys.argv[1]).read_bytes()
        assert hashlib.sha256(raw).hexdigest()==SNAPSHOT
        months=[f'2023{i:02}' for i in range(1,13)]
        aggregate(raw,months,cases)
    else:
        for i in range(1,5):
            raw=download(month(i))
            if raw:break
        else: raise RuntimeError('No valid monthly ZIP found')
        months=[month(i+j) for j in reversed(range(12))]
        for key in reversed(months):
            aggregate(raw if key==months[-1] else download(key),months,cases)
    counts=defaultdict(lambda:[[0]*12 for _ in TYPES])
    for t,k,m in cases.values(): counts[k][t][m]+=1
    totals=[[sum(c[t][m] for c in counts.values()) for m in range(12)] for t in range(len(TYPES))]
    print(months,totals,len(cases))
    if any(sum(col)<150 for col in zip(*totals)) or any(sum(row)<10 for row in totals):
        raise ValueError('Incomplete series, leaving published version intact')
    if OUT.exists() and json.loads(OUT.read_text())['months'][-1]>months[-1]:
        raise ValueError('Refusing to overwrite newer data')
    OUT.write_text(json.dumps(dict(months=months,types=TYPES,counts=counts),sort_keys=True,separators=(',',':'))+'\n')
if __name__=='__main__':build()
