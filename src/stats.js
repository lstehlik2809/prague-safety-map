import geo from "../data/geo.json" with { type: "json" };
export const { cells, places } = geo;
export const categories = [
  "from_vehicle",
  "personal_theft",
  "bicycle",
  "vehicle",
  "assault",
  "robbery",
];
export const groups = ["theft", "burglary", "fraud", "violence"];
export const grouped = (d) => d.types.join() === "35,18,54,1";
export const keys = (d) => (grouped(d) ? groups : categories);
export function late(d, now = new Date()) {
  const end = d.months.at(-1);
  return (
    (now.getUTCFullYear() - Number(end.slice(0, 4))) * 12 +
      now.getUTCMonth() +
      1 -
      Number(end.slice(4)) >
    2
  );
}
export const sum = (values) => values.reduce((a, b) => a + b, 0);
const ids = Object.keys(cells);
const reference = ids.filter((id) => cells[id][3] >= 0.95);
const boxes = ids.map((id) => {
  const coords = cells[id][4],
    lats = coords.map((p) => p[0]),
    lons = coords.map((p) => p[1]);
  return [
    id,
    Math.min(...lats),
    Math.max(...lats),
    Math.min(...lons),
    Math.max(...lons),
  ];
});
function inside(x, y, ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i],
      [c, d] = ring[j];
    if (b > y != d > y && x < ((c - a) * (y - b)) / (d - b) + a) hit = !hit;
  }
  return hit;
}
export function lookup(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
  const id = boxes.find(
    ([key, s, n, w, e]) =>
      lat >= s &&
      lat <= n &&
      lon >= w &&
      lon <= e &&
      inside(lat, lon, cells[key][4]),
  )?.[0];
  if (!id) return;
  if (
    (geo.multi ? geo.city : [geo.city]).some(
      ([outer, ...holes]) =>
        inside(lon, lat, outer) && !holes.some((h) => inside(lon, lat, h)),
    )
  )
    return id;
}
export function nearest(lat, lon) {
  let best,
    dist = Infinity;
  for (const [name, y, x] of places) {
    const d = (y - lat) ** 2 + ((x - lon) * 0.64) ** 2;
    if (d < dist) {
      dist = d;
      best = name;
    }
  }
  return best;
}
export function stats(data, period = 12, filter = -1) {
  const values = {},
    blank = keys(data).map(() => Array(12).fill(0));
  for (const id of ids) {
    const rows = data.counts[id] || blank,
      counts = rows.map((row) => sum(row.slice(-period)));
    values[id] = {
      counts,
      total: filter < 0 ? sum(counts) : counts[filter],
      monthly: rows[0]
        .map((_, i) =>
          filter < 0 ? sum(rows.map((r) => r[i])) : rows[filter][i],
        )
        .slice(-period),
    };
  }
  const average =
    sum(reference.map((id) => values[id].total)) / reference.length;
  const cuts = [
    Math.max(1, Math.ceil(average)),
    Math.max(2, Math.ceil(2 * average)),
    Math.max(5, Math.ceil(5 * average)),
  ];
  for (const v of Object.values(values))
    v.level = cuts.filter((n) => v.total >= n).length;
  return { values, average, cuts, areas: reference.length };
}
export function valid(d) {
  return (
    Array.isArray(d?.types) &&
    (grouped(d) || d.types.join() === "41,43,42,37,8,3") &&
    d.counts &&
    typeof d.counts === "object" &&
    Array.isArray(d.months) &&
    d.months?.length === 12 &&
    d.months.every(
      (m, i, a) =>
        /^20\d\d(0[1-9]|1[012])$/.test(m) &&
        (!i || +m - +a[i - 1] === (m.endsWith("01") ? 89 : 1)),
    ) &&
    Object.keys(d.counts).length > 100 &&
    Object.entries(d.counts).every(
      ([k, r]) =>
        cells[k] &&
        Array.isArray(r) &&
        r.length === d.types.length &&
        r.every(
          (t) =>
            Array.isArray(t) &&
            t.length === 12 &&
            t.every((n) => Number.isSafeInteger(n) && n >= 0 && n < 50000),
        ),
    )
  );
}
