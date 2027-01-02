import { timeChart } from "./time.js";
import { instructions } from "./connect.js";
import { base, native, track, untrack, notify, once } from "./mobile.js";
import L from "leaflet";
import {
  createElement,
  Sun,
  Moon,
  Bell,
  BellRing,
  Info,
  Download,
  Share,
  MapPin,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  LocateFixed,
  Navigation,
  Search,
  X,
  Plus,
  Minus,
  Bike,
  House,
  Banknote,
  Car,
  CarFront,
  Wallet,
  HeartPulse,
  ShieldAlert,
  Layers,
  Check,
  Globe,
  ArrowUpRight,
  SlidersHorizontal,
  Radio,
  Copy,
  ChartNoAxesColumn,
  Footprints,
  TriangleAlert,
} from "lucide";
import {
  cells,
  places,
  lookup,
  nearest,
  stats,
  grouped,
  late,
  sum,
  valid,
  ranked,
} from "./stats.js";
import backup from "../data/areas.json" with { type: "json" };
import archive from "../data/archive-2023.json" with { type: "json" };
let latest = backup,
  archiveMode = false;
const $ = (q) => document.querySelector(q);
const icon = (i, s = 19) => {
  const el = createElement(i);
  el.setAttribute("width", s);
  el.setAttribute("height", s);
  el.setAttribute("aria-hidden", "true");
  return el.outerHTML;
};
const get = (k) => {
  try {
    return localStorage.getItem(k);
  } catch {}
};
const save = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch {}
};
let cs = get("lang") === "cs",
  dark = get("theme") === "dark",
  data = backup,
  period = 12,
  filter = -1;
let point = [50.0753, 14.4385],
  name = "Vinohrady",
  active = lookup(...point),
  watch = null,
  tracking = false,
  alertFilter = -1,
  lastZone = "",
  timer;
const lastAlert = new Map();
let summary = stats(data),
  layer,
  focus,
  hexes,
  zoomed = false,
  request = 0,
  accuracy;
const tr = (a, b) => (cs ? b : a);
const labels = () =>
  grouped(data)
    ? tr(
        ["Theft", "Burglary", "Fraud", "Violent crime"],
        ["Krádeže", "Vloupání", "Podvody", "Násilná kriminalita"],
      )
    : cs
      ? [
          "Krádeže z vozidel",
          "Krádeže na osobách",
          "Krádeže kol",
          "Krádeže aut",
          "Ublížení na zdraví",
          "Loupeže",
        ]
      : [
          "Theft from vehicles",
          "Theft from people",
          "Bicycle theft",
          "Vehicle theft",
          "Assault",
          "Robbery",
        ];
const actions = () =>
  grouped(data)
    ? tr(
        [
          "Keep valuables secured and out of sight.",
          "Lock doors and close windows when leaving.",
          "Verify requests for money independently.",
          "In an emergency call 112 or 158.",
        ],
        [
          "Cennosti mějte zabezpečené a mimo dohled.",
          "Při odchodu zamkněte dveře a zavřete okna.",
          "Žádosti o peníze si ověřte nezávisle.",
          "V nouzi volejte 112 nebo 158.",
        ],
      )
    : cs
      ? [
          "Nenechávejte ve voze viditelně zavazadla ani elektroniku.",
          "V davu mějte telefon a peněženku v zavřené kapse.",
          "Zamkněte rám kola k pevnému stojanu.",
          "Před odchodem ověřte, že je auto zamčené.",
          "Při pocitu ohrožení vyhledejte rušné, osvětlené místo.",
          "Při přepadení dejte přednost vlastnímu bezpečí. V nouzi volejte 158.",
        ]
      : [
          "Keep bags and electronics out of sight when parking.",
          "Keep your phone and wallet in a zipped pocket in crowds.",
          "Lock the frame of your bike to a fixed rack.",
          "Check that your car is locked before leaving it.",
          "If you feel unsafe, move to a busy, well-lit place.",
          "Prioritize your safety in a robbery. Call 158 in an emergency.",
        ];
const all = () => tr("All categories", "Všechny kategorie");
const icons = () =>
  grouped(data)
    ? [Wallet, House, Banknote, ShieldAlert]
    : [Car, Wallet, Bike, CarFront, HeartPulse, ShieldAlert];
const levels = () =>
  cs
    ? ["Nižší počet", "Střední počet", "Vyšší počet", "Vysoký počet"]
    : ["Lower count", "Medium count", "Higher count", "High count"];
const locale = () => (cs ? "cs-CZ" : "en-GB");
const fmt = (n) => n.toLocaleString(locale(), { maximumFractionDigits: 1 });
const date = (v, month = "short", year = "numeric") =>
  new Date(+v.slice(0, 4), +v.slice(4) - 1, 1).toLocaleDateString(locale(), {
    month,
    year: year || undefined,
  });
const range = () =>
  date(data.months.at(-period)) + " – " + date(data.months.at(-1));
const stale = () => late(data);
function coverage() {
  if (archiveMode)
    return tr(
      "2023 archive · Return to latest data",
      "Archiv 2023 · Zpět na nejnovější data",
    );
  if (grouped(data))
    return tr(
      "Update delayed · 4 broad categories",
      "Aktualizace má zpoždění · 4 hlavní kategorie",
    );
  return stale()
    ? tr(
        "Update delayed · Last verified data",
        "Aktualizace má zpoždění · Ověřená data",
      )
    : tr("6 categories · Czech Police", "6 kategorií · Policie ČR");
}
const escape = (s) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const btn = (a, html, tip, cl = "") =>
  `<button type="button" class="${cl}" data-action="${a}" title="${tip}" aria-label="${tip}">${html}</button>`;
const textButton = (a, i, label, cl = "") =>
  btn(a, icon(i) + "<span>" + label + "</span>", label, cl);
const toast = (text, long = false) => {
  clearTimeout(timer);
  $("#toast").textContent = text;
  $("#toast").hidden = false;
  timer = setTimeout(() => ($("#toast").hidden = true), long ? 11000 : 4700);
};
const outside = () =>
  tr(
    "Outside Prague. Select a location within the city.",
    "Mimo Prahu. Vyberte místo na území města.",
  );
const map = L.map("map", {
  zoomControl: false,
  touchZoom: true,
  scrollWheelZoom: true,
  wheelPxPerZoomLevel: 115,
  zoomDelta: 0.5,
  zoomSnap: 0.25,
  minZoom: 11,
  maxZoom: 17,
  maxBounds: [
    [49.81, 13.99],
    [50.3, 14.95],
  ],
  attributionControl: false,
}).setView(point, innerWidth < 720 ? 12.75 : 13.25);
L.control.attribution({ prefix: false }).addTo(map);
const markers = L.layerGroup().addTo(map);
function tiles() {
  if (layer) layer.remove();
  layer = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution:
      '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
  }).addTo(map);
  let failures = 0,
    ok = false;
  layer.on("tileload", () => (ok = true));
  layer.on("tileerror", () => {
    if (!ok && ++failures === 6)
      toast(
        tr(
          "Street map unavailable. Area counts still work.",
          "Podkladová mapa není dostupná. Počty případů stále fungují.",
        ),
      );
  });
}
// Each area is a hexagon, so colour the whole hexagon rather than a point in it.
function paint() {
  if (hexes) hexes.remove();
  hexes = L.layerGroup().addTo(map);
  for (const [id, cell] of Object.entries(cells))
    L.polygon(cell[4], {
      className: "cell l" + summary.values[id].level,
      weight: 1,
      interactive: false,
    }).addTo(hexes);
}
function mark() {
  markers.clearLayers();
  if (map.getZoom() < 12.5) return;
  const bounds = map.getBounds().pad(0.1);
  for (const [id, [y, x]] of Object.entries(cells)) {
    const { total, level } = summary.values[id];
    if (!total || id === active || !bounds.contains([y, x])) continue;
    L.marker([y, x], {
      interactive: false,
      keyboard: false,
      icon: L.divIcon({
        className: "count l" + level,
        iconSize: [44, 20],
        html: fmt(total),
      }),
    }).addTo(markers);
  }
}
function pin() {
  if (focus) focus.remove();
  focus = L.layerGroup().addTo(map);
  L.polygon(cells[active][4], {
    className: "selected",
    weight: 3,
    fill: false,
    interactive: false,
  }).addTo(focus);
  L.marker(point, {
    interactive: false,
    keyboard: false,
    zIndexOffset: 1000,
    icon: L.divIcon({
      className: "pin",
      iconSize: [30, 36],
      iconAnchor: [15, 35],
      html: '<svg viewBox="0 0 30 36"><path d="M15 34C12 29 2 22 2 14a13 13 0 0 1 26 0c0 8-10 15-13 20Z"/><circle cx="15" cy="14" r="4.5"/></svg>',
    }),
  }).addTo(focus);
  mark();
}
map.on("moveend", mark);
map.on("click", (e) => select([e.latlng.lat, e.latlng.lng], null, false));
function select(coords, title, center, gps = false) {
  const id = lookup(...coords);
  if (!id) return toast(outside());
  if (!gps) {
    request++;
    stop();
    accuracy = null;
    zoomed = false;
    document.body.classList.remove("expanded");
  }
  if (active !== id) cityTime = false;
  active = id;
  point = coords;
  name = title || nearest(...point);
  if (center)
    map.setView(point, Math.max(map.getZoom(), 13), { animate: false });
  pin();
  panel();
  nav();
  toolbar();
  $("aside").scrollTop = 0;
}
function nav() {
  $("nav").innerHTML =
    textButton(
      "alerts",
      tracking ? BellRing : Bell,
      tracking ? tr("Watching", "Sleduji") : tr("Area alerts", "Upozornění"),
      tracking ? "on" : "",
    ) +
    textButton("agent", Radio, tr("Connect an agent", "Připojit agenta")) +
    textButton("about", Info, tr("About the data", "O datech")) +
    (native
      ? ""
      : textButton(
          "install",
          Download,
          tr("Install", "Nainstalovat"),
          "install-link",
        )) +
    "<i></i>" +
    btn(
      "lang",
      icon(Globe, 17) + (cs ? "CS" : "EN") + icon(ChevronDown, 14),
      tr("Language", "Jazyk"),
      "lang",
    ) +
    btn(
      "theme",
      icon(dark ? Sun : Moon, 20),
      tr("Switch theme", "Změnit téma"),
      "theme",
    );
}
function toolbar() {
  const search = tr(
    "Search a neighbourhood or stop",
    "Najít čtvrť nebo zastávku",
  );
  $(".toolbar").innerHTML =
    `<div class="search">${icon(Search, 21)}<input type="search" autocomplete="off" placeholder="${search}" aria-label="${search}"><div id="results" hidden></div></div>` +
    textButton(
      "locate",
      LocateFixed,
      tr("My location", "Moje poloha"),
      "primary locate",
    ) +
    btn(
      "filter",
      icon(Layers, 18) +
        "<span>" +
        categoryLabel(filter) +
        "</span>" +
        icon(ChevronDown, 16),
      tr("Map category", "Kategorie na mapě"),
      "filter",
    );
  const input = $("input"),
    results = $("#results");
  function suggest() {
    const norm = (s) =>
      s
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
    const q = norm(input.value);
    const list = places
      .map(([s], i) => [i, norm(s).indexOf(q)])
      .filter(([, n]) => n >= 0)
      .sort((a, b) => a[1] - b[1])
      .slice(0, 7);
    const coords = q.match(/^(\d+\.\d+)[, ]+\s*(\d+\.\d+)$/);
    results.innerHTML = coords
      ? btn("coords", icon(MapPin) + q, q)
      : list
          .map(([i]) => textButton("place:" + i, MapPin, escape(places[i][0])))
          .join("") ||
        "<p>" +
          tr(
            "No match. Tap a point on the map.",
            "Nic nenalezeno. Klepněte na místo v mapě.",
          ) +
          "</p>";
    results.hidden = false;
  }
  input.onfocus = input.oninput = suggest;
  input.onkeydown = (e) => {
    if (e.key === "Escape") results.hidden = true;
    if (e.key === "Enter" || e.key === "ArrowDown") {
      e.preventDefault();
      const el = results.querySelector("button");
      if (e.key === "Enter") el?.click();
      else el?.focus();
    }
  };
}
function legend() {
  const from = [0, ...summary.cuts];
  const classes = from
    .map((low, i) => [i, low, (from[i + 1] ?? Infinity) - 1])
    .filter(([, low, high]) => high >= low);
  $(".legend").innerHTML =
    "<b>" +
    tr("Records per area", "Záznamy v oblasti") +
    " · " +
    period +
    " " +
    (cs ? (period === 3 ? "měsíce" : "měsíců") : "months") +
    "</b><div>" +
    classes
      .map(
        ([i, low, high]) =>
          `<span class="l${i}"><i></i>${fmt(low)}${high === Infinity ? "+" : "–" + fmt(high)}</span>`,
      )
      .join("") +
    "</div>";
  $(".zoom").innerHTML =
    btn("plus", icon(Plus, 21), tr("Zoom in", "Přiblížit")) +
    btn("minus", icon(Minus, 21), tr("Zoom out", "Oddálit"));
}
let timeView = "months",
  cityTime = false;
function panel() {
  const { total, level, counts, monthly, rank, alertCategories } =
      summary.values[active],
    few = total < 5;
  const desc = few
    ? tr("Too few records to compare", "Na srovnání je záznamů málo")
    : tr(
        `More than in ${rank}% of Prague areas`,
        `Víc než v ${rank} % pražských oblastí`,
      );
  const indices = counts.map((_, i) => i).sort((a, b) => counts[b] - counts[a]);
  $("aside").innerHTML = `
 <div class="sheet">${btn("expand", icon(zoomed ? ChevronDown : ChevronUp), tr("Toggle details", "Přepnout podrobnosti"))}</div>
 <div class="kicker">${icon(MapPin, 16)}${accuracy != null ? tr("Your location", "Vaše poloha") + " ±" + Math.round(accuracy) + " m" : tr("Selected area", "Vybraná oblast")}</div>
 <div class="plate"><h1>${escape(name)}</h1><span>${cells[active][2] === name ? tr("Prague", "Praha") : cells[active][2]}</span></div>
 ${btn("period", icon(CalendarDays, 17) + range() + icon(ChevronDown, 16), tr("Reporting period", "Období"), "period")}
 ${btn(archiveMode ? "latest" : "about", icon(Info, 15) + coverage(), coverage(), "coverage")}
 <section class="summary">
 <div class="row"><h2>${filter < 0 ? tr("Police records", "Policejní záznamy") : labels()[filter]}</h2>${few ? "" : `<span class="badge l${level}"><i></i>${levels()[level]}</span>`}</div>
 <div class="number">${fmt(total)}<span>${desc}</span></div>
 ${few ? "" : `<div class="track"><i style="left:${rank}%"></i></div><div class="ends"><span>${tr("fewest", "nejméně")}</span><span>${tr("typical area", "typická oblast")} · ${fmt(summary.typical)}</span><span>${tr("most", "nejvíce")}</span></div>`}
 ${ranked(active) ? "" : `<p class="hint">${tr("On the city limits. Only the Prague part is counted.", "Oblast na hranici města. Počítáme jen pražskou část.")}</p>`}
 </section>
 <section class="breakdown"><div class="row"><h2>${tr("By category", "Podle kategorie")}</h2>${filter < 0 ? icon(SlidersHorizontal, 17) : btn("cat:-1", tr("Show all", "Zobrazit vše"), all(), "link")}</div>
 ${filter < 0 && alertCategories.length ? `<p class="top-types">${tr("Top 5% in Prague", "Horních 5 % v Praze")} · <strong>${alertCategories.map((i) => labels()[i]).join(", ")}</strong></p>` : ""}
 ${indices.map((i) => btn("cat:" + i, icon(icons()[i], 19) + "<span>" + labels()[i] + '</span><div><i style="width:' + (100 * counts[i]) / Math.max(5, ...counts) + '%"></i></div><b>' + counts[i] + "</b>", labels()[i] + " · " + counts[i], "item " + (filter === i ? "chosen" : ""))).join("")}
 ${grouped(data) ? textButton("archive", CalendarDays, tr("Cars, bikes and robberies in 2023", "Auta, kola a loupeže v roce 2023"), "link more") : ""}
 </section>
 <section class="trend" aria-live="polite">${timeChart({ data, cell: active, category: filter, period, view: timeView, city: cityTime, monthly, areaTotal: total, tr, fmt, date, range: range(), label: filter < 0 ? all() : labels()[filter], tracking })}</section>
 <p class="note">${stale() && !archiveMode ? tr("Historical data. ", "Historická data. ") : ""}${tr("Counts are estimates from anonymised police zones. Busy places have more records because more people pass through, so this is not your personal risk.", "Počty jsou odhad z anonymizovaných policejních zón. Rušná místa mají víc záznamů i proto, že jimi projde víc lidí. Neříkají tedy, jaké riziko hrozí vám.")}</p>
 <footer>${textButton("about", Info, tr("Czech Police · Methodology", "Policie ČR · Metodika"))}${btn("agent", "MCP", "MCP")}</footer>`;
}
function render() {
  document.documentElement.lang = cs ? "cs" : "en";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  summary = stats(data, period, filter);
  nav();
  toolbar();
  legend();
  panel();
  paint();
  pin();
}
const modal = $("dialog");
function show(title, body) {
  modal.innerHTML =
    '<div class="row"><h2 id="dialog-title">' +
    title +
    "</h2>" +
    btn("close", icon(X, 21), tr("Close", "Zavřít")) +
    "</div>" +
    body;
  if (!modal.open) modal.showModal();
}
const choice = (a, label, selected, i) =>
  btn(
    a,
    (i ? icon(i) : "") +
      "<span>" +
      label +
      "</span>" +
      (selected ? icon(Check) : ""),
    label,
    "choice " + (selected ? "chosen" : ""),
  );
// Both selectors pass -1 for all types. Only the map ranks their sum.
const categoryChoices = (action, selected) =>
  choice(action + ":-1", all(), selected < 0, Layers) +
  labels()
    .map((label, i) =>
      choice(action + ":" + i, label, i === selected, icons()[i]),
    )
    .join("");
const categoryLabel = (index) => (index < 0 ? all() : labels()[index]);
function stop() {
  if (tracking) request++;
  if (watch != null) untrack(watch);
  watch = null;
  tracking = false;
  lastZone = "";
}
const busy = () =>
  tr(
    "Among the 5% of areas with the most records.",
    "Patří mezi 5 % oblastí s nejvíce záznamy.",
  );
function locate(follow) {
  if (!native && !navigator.geolocation)
    return toast(
      tr(
        "Location unavailable. Select a place on the map.",
        "Poloha není dostupná. Vyberte místo na mapě.",
      ),
    );
  stop();
  const token = ++request;
  const error = (e) => {
    if (token !== request) return;
    stop();
    nav();
    toast(
      native && e.code === 1
        ? tr(
            "Allow location and notifications in Settings.",
            "Povolte polohu a oznámení v nastavení.",
          )
        : e.code === 1
          ? tr(
              "Location access denied. Allow it in your browser or use search.",
              "Poloha zamítnuta. Povolte ji v prohlížeči nebo použijte hledání.",
            )
          : tr(
              "Unable to locate you. Try again outside.",
              "Polohu se nepodařilo zjistit. Zkuste to venku.",
            ),
    );
  };
  toast(tr("Finding your location…", "Zjišťuji polohu…"));
  const receive = ({ coords: { latitude: y, longitude: x, accuracy: a } }) => {
    if (token !== request) return;
    if (!lastZone) $("#toast").hidden = true;
    const id = lookup(y, x);
    if (!id) {
      if (follow) {
        if (lastZone !== "outside") toast(outside());
        lastZone = "outside";
      } else toast(outside());
      return;
    }
    if (follow && (!Number.isFinite(a) || a < 0 || a > 200)) {
      toast(
        tr("Waiting for better GPS accuracy…", "Čekám na přesnější polohu…"),
      );
      return;
    }
    const moved = id !== lastZone;
    accuracy = a;
    select([y, x], null, true, true);
    if (!follow) return;
    const { alertCategories: hits, counts } = summary.values[id];
    const key = id + ":" + alertFilter;
    if (
      moved &&
      hits.length &&
      Date.now() - (lastAlert.get(key) || 0) > 600000
    ) {
      lastAlert.set(key, Date.now());
      const types = labels();
      const names = hits.map((i) => types[i]).join(", ");
      const records = hits.map((i) => types[i] + " · " + counts[i]).join(", ");
      const title =
        hits.length === 1
          ? names + " · " + name
          : name +
            " · " +
            tr("Top 5% by category", "Horních 5 % podle kategorie");
      const message =
        hits.length === 1
          ? counts[hits[0]] +
            " (" +
            range() +
            "). " +
            busy() +
            " " +
            actions()[hits[0]]
          : records + " (" + range() + ").";
      const heading = hits.length === 1 ? name + " · " + names : title;
      toast(heading + " · " + message, true);
      if (native)
        notify(title, message).catch(() =>
          toast(tr("Notification failed", "Oznámení se nezdařilo")),
        );
      else navigator.vibrate?.([140, 80, 140]);
    } else if (!lastZone)
      toast(
        native
          ? tr("Background alerts enabled.", "Upozornění na pozadí zapnuta.")
          : tr(
              "Area alerts are on while the map is open.",
              "Upozornění jsou aktivní při otevřené mapě.",
            ),
      );
    lastZone = id;
  };
  const opts = { enableHighAccuracy: true, maximumAge: 10000, timeout: 22000 };
  if (native && follow) {
    tracking = true;
    nav();
    const current = () => tracking && request === token;
    track(receive, error, cs, current)
      .then((id) => {
        if (id != null) {
          if (current()) watch = id;
          else untrack(id);
        }
      })
      .catch(() => error({ code: 1 }));
  } else if (native)
    once(opts)
      .then(receive)
      .catch(() => error({ code: 1 }));
  else if (follow) {
    tracking = true;
    nav();
    watch = navigator.geolocation.watchPosition(receive, error, opts);
  } else navigator.geolocation.getCurrentPosition(receive, error, opts);
}
function alerts() {
  if (archiveMode && !tracking) {
    show(
      tr("Area alerts", "Upozornění"),
      "<p>" +
        tr(
          "Alerts are unavailable for the 2023 archive.",
          "Upozornění pro archiv 2023 nejsou dostupná.",
        ) +
        "</p>" +
        textButton(
          "latest",
          CalendarDays,
          tr("Use latest data", "Použít nejnovější data"),
          "primary wide",
        ),
    );
    return;
  }
  show(
    tr("Area alerts", "Upozornění"),
    `<p>${tr("With “All categories”, you get one alert if your area is in Prague’s top 5% for any category. The alert names every matching type. The map colour still shows the combined count. You can also watch just one category.", "Při volbě „Všechny kategorie“ stačí, aby oblast patřila mezi horních 5 % v Praze alespoň v jedné kategorii. V jednom upozornění uvidíte všechny takové kategorie. Barva mapy dál ukazuje součet. Sledovat můžete i jedinou kategorii.")}</p>
 <p><b>${native ? tr("Background tracking continues with the screen locked. Allow precise location and notifications. It uses battery and may stop if you close the app or the system suspends it.", "Sledování běží i se zamčenou obrazovkou. Povolte přesnou polohu a oznámení. Sledování spotřebovává baterii a při ukončení aplikace nebo zásahu systému se může zastavit.") : tr("Web alerts work while this map is visible. For background alerts use the native app.", "Na webu fungují upozornění při zobrazené mapě. Pro sledování na pozadí použijte nativní aplikaci.")}</b></p>
 ${native ? "" : '<p><a href="https://github.com/lstehlik2809/prague-safety-map/releases" target="_blank" rel="noopener">' + tr("Mobile downloads", "Stažení mobilní aplikace") + "</a></p>"}
 <strong>${range()}</strong><p>${tr("This uses historical reports. It cannot detect live threats. Tracking stops if you select a different place, category or period. ", "Využívá historické záznamy. Nezjistí aktuální hrozbu. Výběr jiného místa, kategorie nebo období sledování ukončí. ")}</p>
 ${tracking ? "<strong>" + tr("Watching · ", "Sleduji · ") + categoryLabel(alertFilter) + "</strong>" : categoryChoices("alertcat", alertFilter)}
 <p>${tr("GPS stays on this device. Map tiles are requested from OpenStreetMap for the visible area.", "GPS zůstává v zařízení. Mapové dlaždice pro viditelnou oblast dodává OpenStreetMap.")}</p>
 ${textButton(tracking ? "stop" : "start", Bell, tracking ? tr("Stop tracking", "Ukončit sledování") : tr("Enable location & alerts", "Povolit polohu a upozornění"), "primary wide")}`,
  );
}
function installGuide() {
  const apple =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const title = tr("Install on your phone", "Instalace do telefonu");
  const apk =
    "https://github.com/lstehlik2809/prague-safety-map/releases/download/v1.6.0-preview.1/Prague-Safety-Map-1.6-preview.apk";
  const android = `<section class="install-guide" aria-labelledby="android-title">
    <h3 id="android-title">Android</h3>
    <p>${tr("Version 1.6 · Test release outside Google Play", "Verze 1.6 · Testovací verze mimo Google Play")}</p>
    <a class="primary apk" href="${apk}" rel="noreferrer">${icon(Download, 18)}${tr("Download APK", "Stáhnout APK")} · 3 MB</a>
    <ol>
      <li>${tr("Open the downloaded APK on your phone.", "V telefonu otevřete stažený soubor APK.")}</li>
      <li>${tr("If prompted, allow installs from this browser. Tap <b>Install</b>. You can turn that permission off afterwards.", "Pokud se telefon zeptá, povolte instalaci z tohoto prohlížeče. Klepněte na <b>Instalovat</b>. Oprávnění pak můžete zase vypnout.")}</li>
      <li>${tr("For background alerts, open <b>Area alerts</b>, choose <b>All categories</b> or one category, then allow precise location and notifications.", "Pro sledování na pozadí otevřete <b>Upozornění</b>, vyberte <b>Všechny kategorie</b> nebo jednu kategorii a povolte přesnou polohu a oznámení.")}</li>
    </ol>
  </section>`;
  const iphone = `<section class="install-guide" aria-labelledby="iphone-title">
    <h3 id="iphone-title">iPhone</h3>
    <ol>
      <li>${tr("Open this map in <b>Safari</b> and tap", "Otevřete tuto mapu v <b>Safari</b> a klepněte na")} ${icon(Share, 16)} <b>${tr("Share", "Sdílet")}</b>.</li>
      <li>${tr("Choose <b>Add to Home Screen</b>. If shown, turn on <b>Open as Web App</b>, then tap <b>Add</b>.", "Vyberte <b>Přidat na plochu</b>. Pokud vidíte volbu <b>Otevřít jako webovou aplikaci</b>, zapněte ji a klepněte na <b>Přidat</b>.")}</li>
    </ol>
    <p>${tr("On iPhone, location updates and area alerts work only while the map is visible.", "Na iPhonu funguje sledování polohy a upozornění jen při zobrazené mapě.")}</p>
  </section>`;
  show(title, apple ? iphone + android : android + iphone);
  modal.scrollTop = 0;
}

function about() {
  show(
    tr("About the data", "O datech"),
    `<p><b>${range()} · ${tr("Czech Police", "Policie ČR")}</b></p>
 ${
   grouped(data)
     ? `<p>${tr("The latest available police archive covers four broad classes. It does not distinguish car theft, bike theft or robberies. The counts come from anonymised locations and can include multiple classifications. The incomplete October 2026 export is excluded.", "Dostupný archiv policejních dat rozlišuje čtyři hlavní kategorie. Samostatné krádeže aut, kol ani loupeže neuvádí. Počty vycházejí z anonymizovaných míst a mohou zahrnovat více klasifikací. Neúplný říjen 2026 jsme vynechali.")}</p><p><a href="https://github.com/Nojmi/praha-pod-lupou/tree/ab1adb19065a87c93bde70c640ea41de7b30b7f3/data">Policie ČR · Praha pod lupou</a></p>`
     : `
 <p>${tr("The map covers six categories of offences reported to or detected by the police. Dates refer to reports. Locations are anonymised by the police, so counts cannot identify a building or a particular parking space.", "Mapa zachycuje šest kategorií skutků oznámených policii nebo zjištěných policií. Datum označuje evidenci. Policie polohy anonymizuje, proto nelze určit budovu ani konkrétní parkovací místo.")}</p>
 <p>${tr("Each report is counted once, at the place of the offence. If categories overlap, priority follows the order below. Assault means intentional bodily harm.", "Každý skutek počítáme jednou v místě spáchání. Při souběhu kategorií rozhoduje následující pořadí. Ublížením na zdraví se myslí úmyslné ublížení.")}</p>`
 }
 <p>${labels().join(" · ")}</p><h3>${tr("How areas compare", "Jak porovnáváme oblasti")}</h3>
 <p>${tr("Police publish each record at the centre of a zone, not at its address. Prague has about 1,800 zones. We spread each zone's records over the hexagons it covers by area. The result is an estimate for a neighbourhood, not for a street, and rounded numbers may not add up.", "Policie neuvádí adresu, ale střed zóny, do které případ spadá. Praha má asi 1 800 zón. Záznamy každé zóny rozpočítáváme podle plochy mezi šestiúhelníky, které pokrývá. Výsledek je odhad pro okolí, ne pro konkrétní ulici, a zaokrouhlená čísla nemusí přesně sedět do součtu.")}</p>
 <p>${tr("We rank", "Pořadí počítáme mezi")} ${summary.areas} ${tr("equally large areas that lie in Prague. The shade changes at the median, the top 20% and the top 5%. Areas with fewer than five records are not ranked.", "stejně velkými oblastmi na území Prahy. Odstín se mění na mediánu a u 20 % a 5 % oblastí s nejvíce záznamy. Oblasti s méně než pěti záznamy do pořadí neřadíme.")}</p>
 <p>${tr("Darker does not mean more dangerous. Busy places have more records because more people and vehicles are there. We do not have visitor numbers, so personal risk cannot be calculated.", "Tmavší neznamená nebezpečnější. Na rušných místech je víc záznamů i proto, že je tam víc lidí a aut. Počty návštěvníků nemáme, takže osobní riziko spočítat nejde.")}</p>
 <h3>${tr("Reading the time charts", "Jak číst časové grafy")}</h3>
 <p>${tr("We group notifications by Prague local time. Each hourly bar adds up all reports in that hour across the selected months. For example, 08 covers 08:00 to 08:59. Weekdays are totals, so a period with more Mondays can have more Monday reports.", "Oznámení sčítáme podle pražského času. Sloupec 08 zahrnuje všechna oznámení od 8:00 do 8:59 za celé vybrané období. U dnů v týdnu jde o součty. Pokud je v období více pondělků, může být i více pondělních hlášení.")}</p>
 <p>${tr("Police may hear about an incident hours or days later. These charts do not affect alerts. We require 7 records for weekdays and 24 for hours, one per bar on average. This display rule cannot establish a reliable pattern. Local estimates are rounded separately and can differ from the total. &lt;1 means a positive estimate below one.", "Policie se může o činu dozvědět až po hodinách či dnech. Tyto grafy neovlivňují upozornění. Pro dny v týdnu vyžadujeme 7 záznamů a pro hodiny 24, tedy v průměru jeden na sloupec. Ani tento limit nezaručuje spolehlivý vzorec. Místní odhady zaokrouhlujeme zvlášť, takže součet sloupců se může lišit od celku. Značka &lt;1 znamená nenulový odhad menší než jedna.")}</p>
 <p><a href="https://mv.gov.cz/mvcren/SCRIPT/ViewFile.aspx?docid=22316906#page=98" target="_blank" rel="noopener">${tr("Ministry of the Interior · Reporting time (PDF, p. 98)", "Ministerstvo vnitra · Čas oznámení (PDF, str. 98)")}</a></p>
 <p>${tr("Daily checks for monthly updates retain the last complete year of data if the source is offline. GPS coordinates are processed locally. OpenStreetMap receives map tile requests for the area you view.", "Každodenní kontrola měsíčních dat při výpadku zdroje zachová posledních 12 úplných měsíců. GPS zpracovává zařízení. OpenStreetMap dostává požadavky na dlaždice zobrazené oblasti.")}</p>
 <p><a target="_blank" rel="noopener" href="https://github.com/lstehlik2809/prague-safety-map/actions/workflows/data.yml">${tr("Update history", "Historie aktualizací")}</a></p>
 ${!archiveMode ? textButton("archive", CalendarDays, tr("Detailed archive · 2023", "Podrobný archiv · 2023"), "wide") : ""}
 <p><a href="https://kriminalita.policie.gov.cz/" target="_blank" rel="noopener">Policie ČR</a> · <a href="https://geoportalpraha.cz/">IPR Praha</a> · <a href="https://pid.cz/o-systemu/opendata/">PID</a> · <a href="https://github.com/lstehlik2809/prague-safety-map">GitHub</a></p>
 ${native ? "" : textButton("install", Download, tr("Install on Android or iPhone", "Instalace na Android a iPhone"), "wide install-link")}
 ${textButton("agent", Radio, tr("Connect an AI assistant", "Připojit AI asistenta"), "primary wide")}`,
  );
}
document.addEventListener("click", (e) => {
  if (!e.target.closest(".search") && $("#results"))
    $("#results").hidden = true;
  if (e.target === modal && e.clientX !== 0) {
    const r = modal.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      modal.close();
  }
  const button = e.target.closest("[data-action]");
  if (!button) return;
  const [a, k] = button.dataset.action.split(":"),
    i = Number(k);
  if (!["copy", "prompt"].includes(a)) modal.close();
  switch (a) {
    case "theme":
      dark = !dark;
      save("theme", dark ? "dark" : "light");
      render();
      break;
    case "lang":
      show(
        "Language · Jazyk",
        choice("set:0", "English", !cs) + choice("set:1", "Čeština", cs),
      );
      break;
    case "set":
      cs = !!i;
      save("lang", cs ? "cs" : "en");
      render();
      break;
    case "install":
      installGuide();
      break;
    case "about":
      about();
      break;
    case "agent":
      connect();
      break;
    case "copy":
    case "prompt":
      copyText(a === "copy" ? base + "/api/mcp" : $("#instructions").value);
      break;
    case "alerts":
      if (!tracking) alertFilter = filter;
      alerts();
      break;
    case "alertcat":
      alertFilter = i;
      alerts();
      break;
    case "start":
      filter = alertFilter;
      render();
      locate(true);
      break;
    case "stop":
      request++;
      stop();
      nav();
      break;
    case "period":
      show(
        tr("Reporting period", "Období"),
        choice(
          archiveMode ? "latest" : "archive",
          archiveMode
            ? tr("Latest data", "Nejnovější data")
            : tr("Detailed archive · 2023", "Podrobný archiv · 2023"),
          false,
          CalendarDays,
        ) +
          [12, 6, 3]
            .map((n) =>
              choice(
                "months:" + n,
                date(data.months.at(-n)) + " – " + date(data.months.at(-1)),
                period === n,
                CalendarDays,
              ),
            )
            .join(""),
      );
      break;
    case "view":
    case "scope":
      if (a === "view") {
        timeView = k;
        if (k === "months") cityTime = false;
      } else cityTime = !cityTime;
      panel();
      if (a === "scope") $(".trend").scrollIntoView?.({ block: "start" });
      document
        .querySelector('.trend [data-action="' + button.dataset.action + '"]')
        ?.focus({ preventScroll: true });
      break;
    case "timearchive":
    case "archive":
    case "latest":
      stop();
      archiveMode = a !== "latest";
      timeView = a === "timearchive" ? "hours" : "months";
      cityTime = false;
      data = archiveMode ? archive : latest;
      filter = -1;
      alertFilter = -1;
      if (a !== "timearchive") period = 12;
      render();
      const aside = $("aside");
      aside.scrollTop = 0;
      if (a === "timearchive") {
        aside.scrollTop =
          $(".trend").getBoundingClientRect().top -
          aside.getBoundingClientRect().top;
        $('.trend [aria-pressed="true"]')?.focus({ preventScroll: true });
      }
      break;
    case "months":
      stop();
      period = i;
      render();
      break;
    case "filter":
      show(
        tr("Map category", "Kategorie na mapě"),
        categoryChoices("cat", filter),
      );
      break;
    case "cat":
      stop();
      cityTime = false;
      filter = filter === i ? -1 : i;
      render();
      break;
    case "locate":
      locate(false);
      break;
    case "plus":
      map.zoomIn();
      break;
    case "minus":
      map.zoomOut();
      break;
    case "coords":
      select($("input").value.trim().split(/[, ]+/).map(Number), null, true);
      break;
    case "place":
      select(places[i].slice(1), places[i][0], true);
      break;
    case "expand":
      zoomed = !zoomed;
      document.body.classList.toggle("expanded", zoomed);
      panel();
      break;
  }
});
new ResizeObserver(() => map.invalidateSize()).observe($("#map"));
render();
tiles();
function accept(d) {
  if (
    !valid(d) ||
    d.months[11] < latest.months[11] ||
    JSON.stringify(d) === JSON.stringify(latest)
  )
    return;
  latest = d;
  save("latestAreas", JSON.stringify(d));
  if (archiveMode) return;
  if (grouped(d) !== grouped(data)) {
    stop();
    timeView = "months";
    cityTime = false;
    filter = -1;
    alertFilter = -1;
    toast(
      tr(
        "New police categories available. Review your alert settings.",
        "Nové policejní kategorie jsou dostupné. Zkontrolujte si nastavení upozornění.",
      ),
      true,
    );
  }
  data = d;
  render();
}
try {
  accept(JSON.parse(get("latestAreas")));
} catch {}
let lastCheck = 0;
function refresh() {
  if (Date.now() - lastCheck < 900000) return;
  lastCheck = Date.now();
  fetch(
    "https://raw.githubusercontent.com/lstehlik2809/prague-safety-map/main/data/areas.json",
    { referrerPolicy: "no-referrer" },
  )
    .then((r) => r.json())
    .then(accept)
    .catch(() => {});
}
refresh();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refresh();
});
setInterval(() => {
  if (!document.hidden) refresh();
}, 3600000);
if (!native && "serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(() => {});

function copyText(value) {
  const status = $("#copy-status");
  navigator.clipboard
    ?.writeText(value)
    .then(() => (status.textContent = tr("Copied", "Zkopírováno")))
    .catch(() => {
      status.textContent = tr(
        "Select the text to copy it.",
        "Označte text a zkopírujte ho.",
      );
    });
}
function connect() {
  const select = (key, values) =>
    '<select id="' +
    key +
    '">' +
    Object.entries(values)
      .map(([v, label]) => '<option value="' + v + '">' + label + "</option>")
      .join("") +
    "</select>";
  show(
    tr("Connect an agent", "Připojit agenta"),
    `
 <p>${tr("Add this public MCP server to your agent using Streamable HTTP. No key required.", "Do agenta přidejte tento veřejný MCP server přes Streamable HTTP. Klíč není potřeba.")}</p>
 <div class="endpoint"><code>${base}/api/mcp</code>${btn("copy", icon(Copy), tr("Copy URL", "Zkopírovat URL"))}</div>
 <p><a href="${native ? base : "."}/prague-safety-plugin.zip" download>${tr("Download agent plugin (.zip)", "Stáhnout plugin pro agenta (.zip)")}</a> · <a href="https://github.com/lstehlik2809/prague-safety-map/tree/main/agent-plugin" target="_blank" rel="noopener">${tr("Setup guide", "Návod")}</a></p>
 <label>${tr("When to check", "Kdy kontrolovat")}${select("cadence", { plan: tr("When we plan a trip", "Při plánování cesty"), changes: tr("On calendar changes", "Při změnách v kalendáři"), quarter: tr("Every 15 minutes", "Každých 15 minut"), daily: tr("Daily at 08:00 in Prague", "Denně v 8:00 pražského času") })}</label>
 <label>${tr("Before sharing a place", "Před sdílením místa")}${select("consent", { ask: tr("Ask me first", "Nejdřív se zeptat"), auto: tr("Check approved destinations automatically", "Schválené cíle ověřovat automaticky") })}</label>
 <p>${tr("Paste these instructions into your agent. Calendar triggers require calendar permission and scheduling support in that agent. No schedule is activated here.", "Pokyny vložte do svého agenta. Pro kontrolu kalendáře musí mít agent přístup ke kalendáři a podporovat spouštění úloh. Tady se plán nespustí.")}</p>
 <textarea readonly id="instructions" rows="4" aria-label="${tr("Agent instructions", "Pokyny pro agenta")}"></textarea>
 ${textButton("prompt", Copy, tr("Copy instructions", "Zkopírovat pokyny"), "primary wide")}<div role="status" id="copy-status"></div>`,
  );
  function update() {
    $("#instructions").value = instructions(
      cs,
      $("#consent").value,
      $("#cadence").value,
      base + "/api/mcp",
    );
    $("#copy-status").textContent = "";
  }
  $("#consent").onchange = $("#cadence").onchange = update;
  update();
}
if (location.hash === "#agent") connect();
if (!native && location.hash === "#install") installGuide();
window.addEventListener("hashchange", () => {
  if (!native && location.hash === "#install") installGuide();
});
modal.addEventListener("close", () => {
  if (!modal.open && location.hash === "#install")
    history.replaceState(
      history.state,
      "",
      location.pathname + location.search,
    );
});
