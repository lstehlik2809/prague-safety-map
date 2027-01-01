"""Publish a rolling year of Prague counts. Never fill gaps with estimates."""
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

import h3
import requests
import shapely
from shapely.geometry import shape

GEO = json.loads(Path("data/geo.json").read_text())
CITY = shape(dict(type="MultiPolygon" if GEO["multi"] else "Polygon", coordinates=GEO["city"]))
shapely.prepare(CITY)
OUT = Path("data/reports.json")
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


def grid(x, y):
    x, y = float(x), float(y)
    if not (math.isfinite(x) and math.isfinite(y)):
        raise ValueError("Invalid coordinates")
    if not (14.2 < x < 14.72 and 49.92 < y < 50.19 and shapely.contains_xy(CITY, x, y)):
        return None
    key = h3.latlng_to_cell(y, x, 8)
    if key not in GEO["cells"]:
        raise ValueError("Unknown cell")
    return key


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
    counts = defaultdict(lambda: [[0] * 12 for _ in GROUPS])
    for row in csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))):
        if row["class"] not in GROUPS or row["month"] not in months:
            continue
        key = grid(row["lon"], row["lat"])
        if key:
            counts[key][list(GROUPS).index(row["class"])][months.index(row["month"])] += int(row["count"])
    return snapshot(months, GROUPS.values(), counts, "police-archive-2026")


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


def select(rows, months):
    cases = {}
    for row, x, y, codes in rows:
        if str(row["relevance"]) != "4" or str(row["state"]) not in ("1", "2"):
            continue
        selected = [TYPES.index(int(t)) for t in codes if int(t) in TYPES]
        if not selected:
            continue
        key = grid(x, y)
        if not key:
            continue
        month = row["date"][:7].replace("-", "")
        if month not in months:
            continue
        identifier = str(row["id"])
        if not identifier.isdigit():
            raise ValueError("Missing police ID")
        value = (min(selected), key, months.index(month))
        cases[identifier] = min(value, cases.get(identifier, value))
    return cases


def detailed(cases, months, source="police"):
    counts = defaultdict(lambda: [[0] * 12 for _ in TYPES])
    for t, key, m in cases.values():
        counts[key][t][m] += 1
    return snapshot(months, TYPES, counts, source)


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
            cases.update((i, (t, cell, months.index(key))) for i, (t, cell, _) in batch.items())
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
                cases.update((i, (t, cell, months.index(key))) for i, (t, cell, _) in batch.items())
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


def refresh(today, fetch=download, out=OUT, status=STATUS):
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
            d = official(end, fetch, seen)
        except (RuntimeError, ValueError) as err:
            print("Skipped", end, err, flush=True)
            continue
        if d["months"][-1] < old["months"][-1]:
            raise ValueError("Refusing to overwrite newer data")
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
        d = grouped_archive(response.content)
        if OUT.exists() and (json.loads(OUT.read_text())["months"][-1] > d["months"][-1] or json.loads(OUT.read_text()).get("source") == "police"):
            raise ValueError("Refusing rollback")
        write_json(OUT, d)
    elif args.old_csv:
        raw = args.old_csv.read_bytes()
        if hashlib.sha256(raw).hexdigest() != SNAPSHOT:
            raise ValueError("Wrong 2023 CSV")
        months = window("202312")
        write_json(Path("data/archive-2023.json"), detailed(select(csv_rows(raw), months), months, "archive-2023"))
    else:
        fetch = download if not args.directory else lambda k, fmt: (args.directory / (k + "." + fmt)).read_bytes()
        refresh(dt.datetime.now(dt.timezone.utc).date(), fetch)
