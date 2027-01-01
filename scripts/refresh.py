"""Check the Police CR national monthly export format before aggregation."""
import datetime as dt
import zipfile, io
import requests

def month(i):
    d = dt.date.today().replace(day=1)
    for _ in range(i):
        d = (d - dt.timedelta(days=1)).replace(day=1)
    return d.strftime('%Y%m')

def download(key):
    url = f'https://kriminalita.policie.gov.cz/api/v2/downloads/{key}.zip'
    r = requests.get(url, timeout=60)
    print(key, r.status_code, len(r.content), flush=True)
    if r.ok and zipfile.is_zipfile(io.BytesIO(r.content)):
        return zipfile.ZipFile(io.BytesIO(r.content))

if __name__ == '__main__':
    for i in range(1,5):
        z = download(month(i))
        if z:
            print(z.namelist())
            for f in z.namelist():
                if f.endswith('.csv'):
                    print(z.open(f).readline())
                    if 'states' in f: print(z.read(f))
            break
    else:
        raise RuntimeError('No valid monthly ZIP found')
    if not __import__('os').path.exists('data/reports.json'):
        raise RuntimeError('Waiting for aggregation stage')
