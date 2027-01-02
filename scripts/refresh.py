"""Publish a rolling year of Prague counts. Never fill missing months with estimates."""
import argparse
import csv
import datetime as dt
import gzip
import hashlib
import io
import json
import math
import os
from collections import defaultdict
from pathlib import Path
import tempfile
import zipfile
from zoneinfo import ZoneInfo

import h3
import requests
import shapely
from shapely.geometry import shape

GEO = json.loads(Path("data/geo.json").read_text())
CITY = shape(dict(type="MultiPolygon" if GEO["multi"] else "Polygon", coordinates=GEO["city"]))
shapely.prepare(CITY)
# Police zones as [lon, lat, {hexagon: share of area}]. Built by scripts/zones.py.
ZONES = json.loads(Path("data/zones.json").read_text())
TREE = shapely.STRtree(shapely.points([z[:2] for z in ZONES]))
OUT = Path("data/reports.json")  # Whole records at zone centres, for clients up to 1.1.
AREAS = Path("data/areas.json")  # The same records spread over each zone's area.
STATUS = Path("data/status.json")
TYPES = (41, 43, 42, 37, 8, 3)
GROUPS = {"Krádeže": 35, "Krádeže vloupáním": 18, "Podvody": 54, "Násilná": 1}
SNAPSHOT = "ea0c3cc603770cb847ecbf3772ccc3eeed7ae04f856c4cd32c0c06c05d6b8a8a"
BASE = "https://kriminalita.policie.gov.cz/api/v2/downloads/"
ARCHIVE = "https://raw.githubusercontent.com/Nojmi/praha-pod-lupou/ab1adb19065a87c93bde70c640ea41de7b30b7f3/data/kriminalita_praha_bunky_mesice.csv"
DIGEST = "8f9482e55a93d1aa4c6b532d3e080a317912e140ec11085d1d7c058a9c3e3dc2"


def shift(key, delta):
    y, m = divmod(int(key[:4]) * 12 + int(key[4:]) - 1 + delta, 12)
    return f"{y:04d}{m+1:02d}"


def window(end):
    return [shift(end, i) for i in range(-11, 1)]


def target(today):
    # Allow at least a full calendar month for reporting backfill.
    return shift(today.strftime("%Y%m"), -2)


def locate(x, y):
    """Return the index of the police zone, or None outside Prague."""
    x, y = float(x), float(y)
    if not (math.isfinite(x) and math.isfinite(y)):
        raise ValueError("Invalid coordinates")
    if not (14.2 < x < 14.72 and 49.92 < y < 50.19 and shapely.contains_xy(CITY, x, y)):
        return None
    return int(TREE.nearest(shapely.Point(x, y)))


def check_zones(points):
    """Tolerate a few rare zones unseen in the archives, but not a new zoning."""
    moved = sum(math.dist(p, ZONES[i][:2]) > 0.0005 for p, i in points.items())
    if moved > 0.05 * len(points):
        raise ValueError(f"{moved} of {len(points)} police zones moved. Rebuild data/zones.json")


def home(zone):
    key = h3.latlng_to_cell(ZONES[zone][1], ZONES[zone][0], 8)
    if key not in GEO["cells"]:
        raise ValueError("Unknown cell")
    return key


def series(zones, months, types, source):
    """Return whole counts by zone centre and counts spread by area."""
    counts = defaultdict(lambda: [[0] * 12 for _ in types])
    spread = defaultdict(lambda: [[0] * 12 for _ in types])
    for zone, rows in sorted(zones.items()):
        key, shares = home(zone), ZONES[zone][2]
        whole = sum(shares.values())
        for t, row in enumerate(rows):
            for m, n in enumerate(row):
                if not n:
                    continue
                counts[key][t][m] += n
                for cell, share in shares.items():
                    spread[cell][t][m] += n * share / whole
    d = snapshot(months, types, counts, source)
    spread = {k: [[round(n, 2) for n in row] for row in rows] for k, rows in spread.items()}
    return d, dict(d, counts=spread)


def snapshot(months, types, counts, source):
    totals = [[sum(c[t][m] for c in counts.values()) for m in range(12)] for t in range(len(types))]
    volumes = list(map(sum, zip(*totals)))
    if (months != window(months[-1]) or len(counts) < 100 or min(volumes) < 150
            or min(map(sum, totals)) < 10 or volumes[-1] < 0.77 * sorted(volumes)[5] or min(volumes) < 0.55 * sorted(volumes)[5]
            or max(volumes) > 2.5 * sorted(volumes)[5]):
        raise ValueError(f"Incomplete or anomalous series: {volumes}")
    print(months[0], months[-1], "monthly:", volumes, "total:", sum(volumes))
    return dict(months=months, types=list(types), counts=dict(counts), source=source)


def grouped_archive(raw):
    if hashlib.sha256(raw).hexdigest() != DIGEST:
        raise ValueError("Unrecognised archive version")
    months = window("202609")  # October 2026 was still incomplete at extraction.
    zones, points = defaultdict(lambda: [[0] * 12 for _ in GROUPS]), {}
    for row in csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))):
        if row["class"] not in GROUPS or row["month"] not in months:
            continue
        zone = locate(row["lon"], row["lat"])
        if zone is not None:
            points[float(row["lon"]), float(row["lat"])] = zone
            zones[zone][list(GROUPS).index(row["class"])][months.index(row["month"])] += int(row["count"])
    check_zones(points)
    return series(zones, months, list(GROUPS.values()), "police-archive-2026")


def csv_rows(raw):
    reader = csv.DictReader(io.TextIOWrapper(io.BytesIO(raw), encoding="utf-8-sig"))
    if not {"id", "x", "y", "date", "state", "relevance", "types"} <= set(reader.fieldnames or []):
        raise ValueError("Police CSV headers changed")
    for row in reader:
        yield row, row["x"], row["y"], [row["types"]]


def police_rows(raw, key, fmt):
    if fmt == "zip":
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            members = [f for f in archive.infolist() if Path(f.filename).name == key + ".csv"]
            if len(members) != 1 or members[0].file_size > 160_000_000:
                raise ValueError("Unexpected ZIP contents")
            yield from csv_rows(archive.read(members[0]))
    else:
        if raw[:2] == b"\x1f\x8b":
            raw = gzip.decompress(raw)
        obj = json.loads(raw)
        if obj["type"] != "FeatureCollection":
            raise ValueError("Not a GeoJSON collection")
        for f in obj["features"]:
            p = f["properties"]
            if str(p["relevance"]) != "4":
                continue
            if not isinstance(p["types"], list) or f["geometry"]["type"] != "Point":
                raise ValueError("Unexpected GeoJSON feature")
            x, y = f["geometry"]["coordinates"][:2]
            yield p, x, y, p["types"]


PRAGUE = ZoneInfo("Europe/Prague")


def reported(value):
    """Police notification time in Prague. A date alone gives no hour."""
    stamp = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
    if stamp.tzinfo:
        stamp = stamp.astimezone(PRAGUE)
    return stamp.strftime("%Y%m"), stamp.weekday(), stamp.hour if len(value) > 10 else -1


def timing(cases):
    """Release separate, thresholded histograms. Never export individual timestamps."""
    result = {}
    hours_known = all(v[4] >= 0 for v in cases.values()) and len({v[4] for v in cases.values()}) > 1
    for period in (3, 6, 12):
        profiles = defaultdict(lambda: defaultdict(lambda: [[0.] * 7, [0.] * 24]))
        for t, zone, month, day, hour in cases.values():
            if month < 12 - period:
                continue
            shares = ZONES[zone][2]
            total = sum(shares.values())
            for cell, share in [("city", total), *shares.items()]:
                for category in (-1, t):
                    days, hours = profiles[cell][category]
                    days[day] += share / total
                    if hours_known:
                        hours[hour] += share / total
        # One record per bin on average is a display floor, not a significance test.
        output = {}
        for cell, categories in profiles.items():
            kept = {}
            for category, (days, hours) in categories.items():
                if sum(days) < 7 - 1e-8:
                    continue
                kept[str(category)] = {
                    "days": [round(n, 2) for n in days],
                    "hours": [round(n, 2) for n in hours] if sum(hours) >= 24 - 1e-8 else [],
                }
            if kept:
                output[cell] = kept
        result[str(period)] = output
    return result


def select(rows, months):
    cases, points = {}, {}
    for row, x, y, codes in rows:
        if str(row["relevance"]) != "4" or str(row["state"]) not in ("1", "2"):
            continue
        selected = [TYPES.index(int(t)) for t in codes if int(t) in TYPES]
        if not selected:
            continue
        zone = locate(x, y)
        if zone is None:
            continue
        points[float(x), float(y)] = zone
        month, day, hour = reported(row["date"])
        if month not in months:
            continue
        identifier = str(row["id"])
        if not identifier.isdigit():
            raise ValueError("Missing police ID")
        value = (min(selected), zone, months.index(month), day, hour)
        cases[identifier] = min(value, cases.get(identifier, value))
    check_zones(points)
    return cases


def detailed(cases, months, source="police"):
    zones = defaultdict(lambda: [[0] * 12 for _ in TYPES])
    for t, zone, m, _, _ in cases.values():
        zones[zone][t][m] += 1
    whole, estimates = series(zones, months, TYPES, source)
    estimates["timing"] = timing(cases)
    return whole, estimates


def download(key, fmt):
    r = requests.get(BASE + key + "." + fmt, timeout=(15, 90))
    r.raise_for_status()
    return r.content


def official(end, fetch=download, seen=None):
    if seen is None:
        seen = {}
    months = window(end)
    cases = {}
    for key in reversed(months):
        if key in seen:
            batch = seen[key]
            if not batch or cases.keys() & batch.keys():
                raise RuntimeError("Missing or overlapping month " + key)
            cases.update((i, (t, z, months.index(key), day, hour))
                             for i, (t, z, _, day, hour) in batch.items())
            continue
        errors = []
        for fmt in ("zip", "geojson"):
            try:
                raw = fetch(key, fmt)
                batch = select(police_rows(raw, key, fmt), [key])
                if (len(batch) < 150 or len({v[1] for v in batch.values()}) < 40
                        or any(sum(v[0] == t for v in batch.values()) < 10 for t in (0, 1))):
                    raise ValueError("Insufficient monthly coverage")
                if cases.keys() & batch.keys():
                    raise ValueError("Duplicate case across months")
                cases.update((i, (t, z, months.index(key), day, hour))
                             for i, (t, z, _, day, hour) in batch.items())
                seen[key] = batch
                print(key, fmt, len(batch), flush=True)
                break
            except (requests.RequestException, OSError, ValueError, KeyError, TypeError,
                    IndexError, zipfile.BadZipFile, EOFError, csv.Error) as exc:
                errors.append(f"{fmt}: {type(exc).__name__} {str(exc)[:155]}")
        else:
            seen[key] = None
            raise RuntimeError(key + " — " + " / ".join(errors))
    return detailed(cases, months)


def write_json(path, data):
    text = json.dumps(data, sort_keys=True, separators=(",", ":")) + "\n"
    if path.exists() and path.read_text() == text:
        return
    with tempfile.NamedTemporaryFile("w", dir=path.parent, delete=False) as f:
        f.write(text)
    os.replace(f.name, path)


def refresh(today, fetch=download, out=OUT, status=STATUS, areas=AREAS):
    old = json.loads(out.read_text())
    goal = target(today)
    if old["months"][-1] >= goal and old.get("source") == "police":
        print("Already current", goal)
        return
    # A late export need not prevent publishing a more recent complete year.
    # Cache only selected records to avoid repeating national downloads.
    seen = {}
    d, state = old, "delayed"
    for end in (goal, shift(goal, -1), shift(goal, -2)):
        if end < old["months"][-1] or (end == old["months"][-1] and old.get("source") == "police"):
            break
        try:
            d, spread = official(end, fetch, seen)
        except (RuntimeError, ValueError) as err:
            print("Skipped", end, err, flush=True)
            continue
        if d["months"][-1] < old["months"][-1]:
            raise ValueError("Refusing to overwrite newer data")
        write_json(areas, spread)
        write_json(out, d)
        state = "current" if end == goal else "delayed"
        break
    write_json(status, dict(checked=today.isoformat(), target=goal, through=d["months"][-1],
                            state=state, source=d.get("source","archive")))
    if state == "delayed":
        print("::warning::New monthly data unavailable. A retry is scheduled.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--archive", action="store_true", help="Reproduce the verified grouped snapshot")
    parser.add_argument("--directory", type=Path, help="Local monthly YYYYMM.zip or YYYYMM.geojson inputs")
    parser.add_argument("--old-csv", type=Path, help="Reproduce the 2023 detail archive")
    args = parser.parse_args()
    if args.archive:
        response = requests.get(ARCHIVE, timeout=60)
        response.raise_for_status()
        d, spread = grouped_archive(response.content)
        if OUT.exists() and (json.loads(OUT.read_text())["months"][-1] > d["months"][-1] or json.loads(OUT.read_text()).get("source") == "police"):
            raise ValueError("Refusing rollback")
        write_json(AREAS, spread)
        write_json(OUT, d)
    elif args.old_csv:
        raw = args.old_csv.read_bytes()
        if hashlib.sha256(raw).hexdigest() != SNAPSHOT:
            raise ValueError("Wrong 2023 CSV")
        months = window("202312")
        write_json(Path("data/archive-2023.json"), detailed(select(csv_rows(raw), months), months, "archive-2023")[1])
    else:
        fetch = download if not args.directory else lambda k, fmt: (args.directory / (k + "." + fmt)).read_bytes()
        refresh(dt.datetime.now(dt.timezone.utc).date(), fetch)
