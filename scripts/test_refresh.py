import datetime as dt
import io
import json
from pathlib import Path
import tempfile
import unittest
import zipfile

from refresh import reported, timing, TYPES, ZONES, check_zones, series, refresh, target, window, grouped_archive


def fixture(key, fmt):
    points = [(z[1], z[0]) for z in ZONES[::9]][:180]
    if fmt == "zip":
        raw = io.BytesIO()
        with zipfile.ZipFile(raw, "w") as z:
            csv = "id,x,y,date,state,relevance,types\n"
            for i, (y, x) in enumerate(points):
                row = f"{key}{i},{x},{y},{key[:4]}-{key[4:]}-10,2,4,"
                csv += row + str(TYPES[i % 6]) + "\n"
                if i == 0:
                    csv += row + "42\n"
            z.writestr(key + ".csv", csv)
        return raw.getvalue()
    features = [
        dict(properties=dict(id=int(key + str(i)), date=f"{key[:4]}-{key[4:]}-10",
                             state=2, relevance=4, types=[TYPES[i % 6]]),
             geometry=dict(type="Point", coordinates=[x, y])) for i, (y, x) in enumerate(points)]
    return json.dumps(dict(type="FeatureCollection", features=features)).encode()


class RefreshTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.out, self.status, self.areas = [Path(folder.name) / x for x in ("reports", "status", "areas")]
        self.out.write_text(json.dumps(dict(months=window("202609"), source="police-archive-2026")))

    def publish(self, fetch, date=dt.date(2027, 1, 1)):
        refresh(date, fetch, self.out, self.status, self.areas)
        return json.loads(self.status.read_text())

    def test_prague_local_time(self):
        self.assertEqual(reported("2023-04-30T22:15:00Z"), ("202305", 0, 0))
        self.assertEqual(reported("2023-01-01T22:15:00Z"), ("202301", 6, 23))
        self.assertEqual(reported("2023-01-01"), ("202301", 6, -1))
        self.assertEqual(reported("2023-10-29T02:15:00+02:00"), reported("2023-10-29T02:15:00+01:00"))

    def test_clock_suppression_and_period(self):
        cases = {i: (0, 0, i // 2, i % 7, i % 24) for i in range(24)}
        result = timing(cases)
        self.assertEqual(result["12"]["city"]["0"]["hours"], [1]*24)
        self.assertEqual(result["6"]["city"]["0"]["hours"], [])
        self.assertEqual(sum(result["6"]["city"]["0"]["days"]),12)
        self.assertNotIn("city",result["3"])
        cases[1] = (0,0,0,1,-1)
        self.assertEqual(timing(cases)["12"]["city"]["0"]["hours"], [])

    def test_calendar(self):
        self.assertEqual(target(dt.date(2027, 2, 1)), "202612")
        self.assertEqual(window("202611")[0], "202512")
        with self.assertRaises(ValueError):
            grouped_archive(b"invalid")

    def test_download_switch_formats_advance_skip(self):
        def fetch(key, fmt):
            return b"html" if fmt == "zip" and key == "202604" else fixture(key, fmt)
        self.assertEqual(self.publish(fetch)["state"], "current")
        d = json.loads(self.out.read_text())
        self.assertEqual(d["months"], window("202611"))
        self.assertEqual(sum(sum(map(sum, row)) for row in d["counts"].values()), 180 * 12)
        spread = json.loads(self.areas.read_text())
        self.assertEqual(spread["months"], d["months"])
        self.assertGreater(len(spread["counts"]), len(d["counts"]))
        self.publish(lambda *_: self.fail("unexpected download"))
        self.assertEqual(self.publish(fetch, dt.date(2027, 2, 2))["through"], "202612")

    def test_spreading_keeps_the_total(self):
        zones = {i: [[3] * 12 for _ in TYPES] for i in range(0, len(ZONES), 2)}
        whole, spread = series(zones, window("202609"), TYPES, "test")
        total = lambda d: sum(sum(map(sum, rows)) for rows in d["counts"].values())
        self.assertAlmostEqual(total(spread) / total(whole), 1, places=3)

    def test_new_zoning_is_rejected(self):
        same = {(x, y): i for i, (x, y, _) in enumerate(ZONES)}
        check_zones(same)
        with self.assertRaises(ValueError):
            check_zones({(x + .002, y): i for (x, y), i in same.items()})

    def test_gap_cannot_overwrite(self):
        old = self.out.read_bytes()
        def missing(key, fmt):
            if key == "202606":
                raise OSError("down")
            return fixture(key, fmt)
        self.assertEqual(self.publish(missing)["state"], "delayed")
        self.assertEqual(self.out.read_bytes(), old)

    def test_late_month_and_recovery(self):
        state = self.publish(lambda key, fmt: b"" if key == "202611" else fixture(key, fmt))
        self.assertEqual((state["through"], state["state"]), ("202610", "delayed"))
        self.assertEqual(self.publish(fixture)["through"], "202611")
