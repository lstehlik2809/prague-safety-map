import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";
import { handle, report } from "../src/worker.js";
import { lookup, stats, valid, places, cells } from "../src/stats.js";
import data from "../data/reports.json" with { type: "json" };
const read = (file) => readFileSync("dist/client/" + file, "utf8");
test("data contract and edge checks", () => {
  assert.ok(valid(data));
  assert.ok(!valid({ ...data, months: data.months.slice(1) }));
  assert.equal(lookup(49.8, 14.4), undefined);
  assert.equal(lookup(NaN, 14.5), undefined);
  for (const [name, y, x] of places) assert.ok(lookup(y, x), name);
  for (const [id, [y, x]] of Object.entries(cells))
    assert.equal(lookup(y, x), id);
});
test("point, period and category have the same meaning for agents and map", async () => {
  const location = { latitude: 50.0753, longitude: 14.4385 };
  const m = report({ ...location, category: "from_vehicle", months: 3 }, data);
  const id = lookup(location.latitude, location.longitude);
  assert.equal(
    m.total,
    data.counts[id][0].slice(-3).reduce((a, b) => a + b),
  );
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
    url: "https://test.invalid/",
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
  w.fetch = async () => ({ json: () => data });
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
  assert.equal(d.documentElement.lang, "en");
  assert.equal(d.documentElement.dataset.theme, "light");
  assert.equal($("h1").textContent, "Vinohrady");
  assert.ok($(".spot"));
  // Exercise Leaflet's actual mouse and two-touch handlers in a simulated DOM.
  const markers = () => d.querySelectorAll(".spot").length;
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
  click("agent");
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
  click("cat:0");
  assert.match($(".summary h2").textContent, /vozidel/);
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
  click("start");
  watcher({ coords: { latitude: 50.0753, longitude: 14.4385, accuracy: 500 } });
  assert.match($("#toast").textContent, /přesnější/);
  watcher({ coords: { latitude: 50.0753, longitude: 14.4385, accuracy: 5 } });
  assert.match($(".kicker").textContent, /5 m/);
  click("alerts");
  click("stop");
  assert.ok(cleared);
});
test("agent resolves known places, rejects event details and clarifies unknowns", async () => {
  const { destination } = await import("../src/destination.js");
  const matched = destination(
    { place: "Karlin, Praha", activity: "parking" },
    data,
    report,
  );
  assert.equal(matched.matchedPlace, "Karlín");
  assert.equal(matched.category, "from_vehicle");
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
