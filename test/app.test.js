import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";
import { handle, report } from "../src/worker.js";
import {
  keys,
  grouped,
  lookup,
  stats,
  valid,
  places,
  cells,
} from "../src/stats.js";
import data from "../data/areas.json" with { type: "json" };
import whole from "../data/reports.json" with { type: "json" };
import archive from "../data/archive-2023.json" with { type: "json" };
const read = (file) => readFileSync("dist/client/" + file, "utf8");
test("data contract and edge checks", () => {
  assert.ok(valid(data));
  assert.ok(valid(archive));
  assert.ok(!valid({ ...data, months: Array(12).fill("202601") }));
  if (data.source === "police-archive-2026") {
    const total = (d) =>
      Object.values(d.counts)
        .flat(2)
        .reduce((a, b) => a + b, 0);
    assert.equal(total(whole), 21401);
    assert.ok(Math.abs(total(data) - 21401) < 5, "spreading keeps the total");
    assert.equal(data.months[11], "202609");
    assert.deepEqual(whole.months, data.months);
    const point = { latitude: 50.0753, longitude: 14.4385 };
    assert.deepEqual(
      Object.values(report(point, data).allCategories),
      [188, 87, 55, 46],
    );
    const bike = report({ ...point, category: "bicycle" }, data);
    assert.equal(bike.status, "archive");
    assert.equal(bike.alert, false);
    assert.equal(bike.period[0], "202301");
    assert.match(bike.source, /2023/);
    assert.equal(
      report({ ...point, category: "theft" }, archive).status,
      "unavailable",
    );
    // No police zone is centred in this hexagon, yet several zones cover it.
    const kolovraty = lookup(50.0114, 14.6257);
    assert.ok(!whole.counts[kolovraty]);
    assert.ok(stats(data).values[kolovraty].total > 0);
  }
  assert.ok(!valid({ ...data, months: data.months.slice(1) }));
  assert.equal(lookup(49.8, 14.4), undefined);
  assert.equal(lookup(NaN, 14.5), undefined);
  for (const [name, y, x] of places) assert.ok(lookup(y, x), name);
  for (const [id, [y, x]] of Object.entries(cells))
    assert.equal(lookup(y, x), id);
});
test("any category can trigger one area alert, independent of the total", () => {
  for (const months of [3, 6, 12]) {
    const all = stats(data, months);
    const separate = keys(data).map((_, i) => stats(data, months, i));
    for (const [id, v] of Object.entries(all.values)) {
      const expected = [];
      separate.forEach((s, i) => {
        const qualifies = cells[id][3] >= 0.95 && s.values[id].level === 3;
        if (qualifies) expected.push(i);
        assert.deepEqual(s.values[id].alertCategories, qualifies ? [i] : []);
      });
      assert.deepEqual(v.alertCategories, expected);
    }
    assert.ok(
      Object.values(stats(archive, months).values).every(
        (v) => !v.alertCategories.length,
      ),
    );
  }
  // With sparse data, a high combined count alone must never trigger.
  const latitude = 50.0753,
    longitude = 14.4385,
    id = lookup(latitude, longitude);
  const sparse = { ...data, counts: { [id]: keys(data).map(() => [4]) } };
  const v = stats(sparse).values[id];
  assert.equal(v.level, 3);
  assert.deepEqual(v.alertCategories, []);
  if (data.source === "police-archive-2026") {
    const stop = { latitude: 50.07269, longitude: 14.49107 };
    const r = report(stop, data);
    assert.equal(r.level, "elevated");
    assert.equal(r.alert, true);
    assert.deepEqual(r.alertCategories, ["burglary"]);
    assert.equal(report({ ...stop, category: "theft" }, data).alert, false);
    assert.deepEqual(
      report({ ...stop, category: "bicycle" }, data).alertCategories,
      [],
    );
  }
});
test("point, period and category have the same meaning for agents and map", async () => {
  const location = { latitude: 50.0753, longitude: 14.4385 };
  const m = report({ ...location, category: keys(data)[0], months: 3 }, data);
  const id = lookup(location.latitude, location.longitude);
  assert.equal(
    m.total,
    Math.round(data.counts[id][0].slice(-3).reduce((a, b) => a + b)),
  );
  // Few records never rank, whatever the category or period.
  for (const d of [data, archive])
    for (const months of [3, 6, 12])
      for (let f = -1; f < d.types.length; f++) {
        const s = stats(d, months, f);
        assert.ok(
          Object.values(s.values).every((v) => v.total >= 5 || v.level < 2),
        );
        assert.ok(s.cuts[0] <= s.cuts[1] && s.cuts[1] <= s.cuts[2]);
      }
  assert.equal(stats(data, 3, 0).values[id].total, m.total);
  assert.throws(() => report({ ...location, months: 7 }, data));
  const call = async (method, params) =>
    (
      await handle(
        new Request("https://example.org/mcp", {
          method: "POST",
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        }),
      )
    ).json();
  assert.equal((await call("tools/list")).result.tools[0].name, "area_report");
  assert.ok((await call("server/discover")).result.capabilities.tools);
  assert.ok((await call("initialize")).result.serverInfo);
});
test("English map, language, category, theme, zoom, search and location states", async (t) => {
  const dom = new JSDOM(read("index.html"), {
    url: "https://lstehlik2809.github.io/prague-safety-map/",
    runScripts: "outside-only",
    pretendToBeVisual: true,
  });
  const w = dom.window,
    d = w.document,
    $ = (q) => d.querySelector(q),
    click = (a) => $('[data-action="' + a + '"]').click();
  t.after(() => w.close());
  w.ResizeObserver = class {
    observe() {}
  };
  const requests = [];
  w.fetch = async (url) => {
    requests.push(url);
    return { json: () => data };
  };
  let swPath;
  Object.defineProperty(w.navigator, "serviceWorker", {
    value: {
      register: async (path) => {
        swPath = new URL(path, w.location.href).pathname;
      },
    },
  });
  w.SVGSVGElement.prototype.createSVGRect = () => ({});
  w.HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  w.HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  const b = $("#map");
  Object.defineProperties(b, {
    clientWidth: { value: 900 },
    clientHeight: { value: 780 },
  });
  let watcher,
    cleared = false;
  Object.defineProperty(w.navigator, "geolocation", {
    value: {
      getCurrentPosition: (cb, err) => err({ code: 1 }),
      watchPosition: (cb) => {
        watcher = cb;
        return 7;
      },
      clearWatch: (id) => {
        cleared = id === 7;
      },
    },
  });
  w.onwheel = null;
  w.ontouchstart = null;
  w.L_DISABLE_3D = true;
  w.eval(read("app.js"));
  assert.equal(swPath, "/prague-safety-map/sw.js");
  assert.deepEqual(requests, [
    "https://raw.githubusercontent.com/lstehlik2809/prague-safety-map/main/data/areas.json",
  ]);
  assert.equal(d.documentElement.lang, "en");
  assert.equal(d.documentElement.dataset.theme, "light");
  assert.equal($("h1").textContent, "Vinohrady");
  assert.ok($(".count"));
  assert.equal(d.querySelectorAll(".cell").length, Object.keys(cells).length);
  // Exercise Leaflet's actual mouse and two-touch handlers in a simulated DOM.
  const markers = () => d.querySelectorAll(".count").length;
  const pause = () => new Promise((resolve) => setTimeout(resolve, 450));
  const initial = markers();
  b.dispatchEvent(
    new w.WheelEvent("wheel", {
      clientX: 450,
      clientY: 390,
      deltaY: -160,
      bubbles: true,
      cancelable: true,
    }),
  );
  await pause();
  const afterWheel = markers();
  assert.ok(afterWheel < initial, "wheel zoom should narrow the visible area");
  const touch = (type, distance) => {
    const event = new w.Event(type, { bubbles: true, cancelable: true });
    const touches = distance
      ? [-1, 1].map((sign, index) => ({
          identifier: index,
          clientX: 450 + sign * distance,
          clientY: 390,
          target: b,
        }))
      : [];
    Object.assign(event, { touches, changedTouches: touches });
    b.dispatchEvent(event);
  };
  touch("touchstart", 50);
  touch("touchmove", 110);
  touch("touchend", 0);
  await pause();
  assert.ok(
    markers() < afterWheel,
    "pinch zoom should narrow the visible area",
  );
  click("plus");
  click("minus");
  if (grouped(data)) {
    assert.equal($(".time-options"), null);
    click("timearchive");
    assert.match($(".time-explain").textContent, /police received reports/);
    assert.equal(d.querySelectorAll(".trend .col").length, 24);
    assert.match($(".time-context").textContent, /2023/);
    assert.equal(d.querySelectorAll(".trend .bars").length, 2);
    click("latest");
  }
  click("alerts");
  assert.equal($("dialog .chosen").textContent, "All categories");
  assert.equal(
    d.querySelectorAll("dialog .choice").length,
    keys(data).length + 1,
  );
  click("close");
  click("install");
  assert.ok($("dialog").open);
  assert.equal($(".install-guide h3").textContent, "Android");
  assert.match($("dialog").textContent, /Add to Home Screen/);
  assert.equal(
    $("dialog .apk").href,
    "https://github.com/lstehlik2809/prague-safety-map/releases/download/v1.5.0-preview.1/Prague-Safety-Map-1.5-preview.apk",
  );
  click("close");
  click("agent");
  assert.equal(
    $(".endpoint code").textContent,
    "https://prague-safety-map.louies2809.chatgpt.site/api/mcp",
  );
  assert.equal(
    $("dialog a[download]").pathname,
    "/prague-safety-map/prague-safety-plugin.zip",
  );
  assert.match($("#instructions").value, /Wait for consent/);
  $("#cadence").value = "daily";
  $("#cadence").onchange();
  assert.match($("#instructions").value, /08:00/);
  click("close");
  click("theme");
  assert.equal(d.documentElement.dataset.theme, "dark");
  click("lang");
  click("set:1");
  assert.equal(d.documentElement.lang, "cs");
  Object.defineProperty(w.navigator, "userAgent", {
    value: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)",
  });
  w.location.hash = "install";
  await pause();
  assert.ok($("dialog").open);
  assert.equal($(".install-guide h3").textContent, "iPhone");
  assert.match($("dialog").textContent, /Přidat na plochu/);
  assert.match($("dialog").textContent, /jen při zobrazené mapě/);
  assert.match($("dialog .apk").textContent, /Stáhnout APK/);
  click("close");
  $("dialog").dispatchEvent(new w.Event("close"));
  assert.equal(w.location.hash, "");
  click("about");
  $("dialog .install-link").click();
  assert.equal($("#dialog-title").textContent, "Instalace do telefonu");
  click("close");
  click("cat:0");
  assert.match(
    $(".summary h2").textContent,
    grouped(data) ? /Krádeže/ : /vozidel/,
  );
  click("alerts");
  assert.equal($("dialog .chosen").dataset.action, "alertcat:0");
  click("alertcat:-1");
  assert.equal($("dialog .chosen").textContent, "Všechny kategorie");
  click("close");
  assert.match(
    $(".summary h2").textContent,
    grouped(data) ? /Krádeže/ : /vozidel/,
  );
  click("period");
  click("archive");
  assert.match($(".coverage").textContent, /Archiv 2023/);
  click("cat:0");
  assert.match($(".summary h2").textContent, /vozidel/);
  click("view:hours");
  const chartNumbers = () =>
    Array.from(d.querySelectorAll(".trend .col b"), (b) => b.textContent);
  assert.equal(chartNumbers().length, 24);
  assert.match($(".time-explain").textContent, /až ráno/);
  assert.match($(".time-help").textContent, /nespouštějí upozornění/);
  click("scope");
  assert.match($(".time-context").textContent, /Celá Praha/);
  assert.equal(chartNumbers()[8], "508");
  assert.equal(
    chartNumbers().reduce((s, n) => s + Number(n), 0),
    4766,
  );
  click("view:days");
  assert.deepEqual(chartNumbers(), [
    "743",
    "710",
    "669",
    "726",
    "697",
    "577",
    "644",
  ]);
  click("period");
  click("months:3");
  assert.ok(chartNumbers().reduce((s, n) => s + Number(n), 0) < 4766);
  click("period");
  click("months:12");
  click("cat:2");
  click("view:hours");
  assert.equal(chartNumbers().length, 0);
  assert.match($(".time-note").textContent, /málo oznámení/);
  click("view:days");
  assert.equal(chartNumbers().length, 7);
  click("view:months");
  assert.equal(chartNumbers().length, 12);
  click("alerts");
  assert.ok(!$('[data-action="start"]'));
  click("latest");
  assert.ok(!$(".coverage").textContent.includes("2023"));
  click("period");
  click("months:3");
  assert.equal(d.querySelectorAll(".col").length, 3);
  $("input").value = "karlin";
  $("input").oninput();
  $("#results button").click();
  assert.equal($("h1").textContent, "Karlín");
  click("locate");
  assert.match($("#toast").textContent, /zamítnuta/);
  click("alerts");
  click("alertcat:0");
  click("alertcat:-1");
  assert.equal($("dialog .chosen").textContent, "Všechny kategorie");
  click("start");
  watcher({ coords: { latitude: 50.0753, longitude: 14.4385, accuracy: 500 } });
  assert.match($("#toast").textContent, /přesnější/);
  const combined = stats(data, 3);
  const single = stats(data, 3, 0);
  const point = places.find(([, y, x]) => {
    const id = lookup(y, x);
    return id && combined.values[id].alertCategories.includes(0);
  });
  const [, latitude, longitude] = point;
  const id = lookup(latitude, longitude);
  const here = { coords: { latitude, longitude, accuracy: 5 } };
  let alertsSent = 0;
  w.navigator.vibrate = () => ++alertsSent;
  watcher(here);
  watcher(here);
  assert.equal(alertsSent, 1);
  assert.match($(".kicker").textContent, /5 m/);
  const czLabels = Array.from(d.querySelectorAll(".breakdown .item"))
    .sort(
      (a, b) =>
        Number(a.dataset.action.split(":")[1]) -
        Number(b.dataset.action.split(":")[1]),
    )
    .map((b) => b.querySelector("span").textContent);
  const message = $("#toast").textContent;
  czLabels.forEach((label, i) => {
    const hit = combined.values[id].alertCategories.includes(i);
    assert.equal(
      message.includes(label + " · " + combined.values[id].counts[i]),
      hit,
    );
    assert.equal($(".top-types").textContent.includes(label), hit);
  });
  assert.doesNotMatch(message, /undefined/);
  if (data.source === "police-archive-2026") {
    watcher({
      coords: { latitude: 50.07269, longitude: 14.49107, accuracy: 10 },
    });
    assert.equal(alertsSent, 2);
    assert.match($("#toast").textContent, /Vloupání/);
    assert.doesNotMatch($("#toast").textContent, /Krádeže|Podvody|Násilná/);
    watcher(here);
    assert.equal(alertsSent, 2);
  }
  const beforeSingle = alertsSent;
  click("alerts");
  assert.match($("dialog").textContent, /Sleduji · Všechny kategorie/);
  click("stop");
  assert.ok(cleared);
  click("alerts");
  click("alertcat:0");
  click("start");
  watcher(here);
  assert.equal(alertsSent, beforeSingle + 1);
  assert.ok(
    $("#toast").textContent.includes(
      (grouped(data) ? "Krádeže" : "Krádeže z vozidel") +
        " · " +
        single.values[id].total,
    ),
  );
  assert.match(
    $("#toast").textContent,
    grouped(data) ? /Cennosti/ : /zavazadla/,
  );
  click("alerts");
  click("stop");
});
test("agent resolves known places, rejects event details and clarifies unknowns", async () => {
  const { destination } = await import("../src/destination.js");
  const matched = destination(
    { place: "Karlin, Praha", activity: "parking" },
    data,
    report,
  );
  assert.equal(matched.matchedPlace, "Karlín");
  if (grouped(data)) {
    assert.equal(matched.status, "archive");
    assert.equal(matched.requestedCategory, "from_vehicle");
    assert.equal(matched.category, "from_vehicle");
    assert.equal(matched.period.at(-1), "202312");
    assert.equal(matched.alert, false);
  } else assert.equal(matched.category, "from_vehicle");
  assert.equal(
    destination({ place: "Unknown stop" }, data, report).status,
    "clarify",
  );
  assert.throws(() =>
    destination({ place: "Karlín", title: "Private" }, data, report),
  );
  const { instructions } = await import("../src/connect.js");
  assert.match(
    instructions(false, "ask", "daily", "https://example.test"),
    /Wait for consent/,
  );
  assert.match(
    instructions(true, "auto", "quarter", "https://example.test"),
    /15 minut/,
  );
});
