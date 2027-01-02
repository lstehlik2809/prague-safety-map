import { destinationTool, destination } from "./destination.js";
import {
  stats,
  lookup,
  nearest,
  cells,
  valid,
  categories,
  groups,
  keys,
  grouped,
  late,
  ranked,
} from "./stats.js";
import areas from "../data/areas.json" with { type: "json" };
import whole from "../data/reports.json" with { type: "json" };
import archive from "../data/archive-2023.json" with { type: "json" };
const source =
  "https://raw.githubusercontent.com/lstehlik2809/prague-safety-map/main/data/";
import initialStatus from "../data/status.json" with { type: "json" };
const series = {
  "areas.json": { data: areas, until: 0, origin: "embedded" },
  // Whole records at zone centres. Clients up to version 1.1 still read these.
  "reports.json": { data: whole, until: 0, origin: "embedded" },
};
async function reports(file = "areas.json") {
  const s = series[file];
  if (s.until > Date.now()) return s.data;
  let fetched = false;
  try {
    const r = await fetch(source + file, {
      signal: AbortSignal.timeout(4000),
      cf: { cacheTtl: 300 },
    });
    if (r.ok) {
      const d = await r.json();
      if (valid(d) && d.months[11] >= s.data.months[11]) {
        s.data = d;
        s.origin = "github";
        fetched = true;
      }
    }
  } catch {}
  if (!fetched && s.origin === "github") s.origin = "cache";
  s.until = Date.now() + (fetched ? 300000 : 60000);
  return s.data;
}
const tool = {
  name: "area_report",
  description:
    "Look up historical Czech Police report counts around a Prague destination. Get consent before sharing coordinates. Never infer personal odds. No automatic location access. Specific crimes missing from the current series come from the 2023 archive with status archive. Always state that year. Never substitute a broader class for a specific crime.",
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: true,
  },
  inputSchema: {
    type: "object",
    properties: {
      latitude: { type: "number" },
      longitude: { type: "number" },
      category: { type: "string", enum: ["all", ...categories, ...groups] },
      months: { type: "integer", enum: [3, 6, 12] },
    },
    required: ["latitude", "longitude"],
    additionalProperties: false,
  },
};
export function report(
  { latitude, longitude, category = "all", months = 12 },
  d,
) {
  const id = lookup(latitude, longitude),
    idx = keys(d).indexOf(category);
  if (!id) throw Error("Location outside Prague or missing coordinates");
  if (![3, 6, 12].includes(months)) throw Error("Unknown reporting period");
  if (
    idx < 0 &&
    category !== "all" &&
    [...categories, ...groups].includes(category)
  ) {
    if (categories.includes(category))
      return {
        status: "archive",
        requestedCategory: category,
        ...report({ latitude, longitude, category, months }, archive),
        alert: false,
        currentlyAvailable: keys(d),
        interpretation:
          "The current series has no breakdown for this category. These are 2023 archive counts for the same area. State the year and do not present them as current or as a warning.",
      };
    return {
      status: "unavailable",
      requestedCategory: category,
      available: keys(d),
      period: d.months.slice(-months),
      alert: false,
      interpretation:
        "No current breakdown for this category. Say this explicitly. Never substitute other classes.",
    };
  }
  if ((idx < 0 && category !== "all") || ![3, 6, 12].includes(months))
    throw Error("Unknown category or reporting period");
  const { values, average, typical, areas } = stats(d, months, idx);
  const { total, monthly, counts, level, rank } = values[id];
  return {
    near: nearest(latitude, longitude),
    districtAtCellCentre: cells[id][2],
    h3: id,
    edge: !ranked(id),
    period: d.months.slice(-months),
    category,
    total,
    monthly,
    allCategories: Object.fromEntries(keys(d).map((k, i) => [k, counts[i]])),
    moreThanPercentOfAreas: total < 5 ? null : rank,
    typicalArea: typical,
    cityMean: +average.toFixed(2),
    referenceAreas: areas,
    level: ["lower", "average", "elevated", "high"][level],
    alert: values[id].alertCategories.length > 0,
    alertCategories: values[id].alertCategories.map((i) => keys(d)[i]),
    delayed: late(d),
    breakdown: grouped(d)
      ? "broad classes, no subtype counts"
      : "six selected subtypes",
    source:
      d.source === "archive-2023"
        ? "Policie ČR, 2023 · https://github.com/ondrejsvorc/UJEP"
        : grouped(d)
          ? "Policie ČR via Praha pod lupou · https://github.com/Nojmi/praha-pod-lupou/tree/ab1adb19065a87c93bde70c640ea41de7b30b7f3/data"
          : "Policie ČR · https://kriminalita.policie.gov.cz/",
    interpretation:
      "Historical reports at anonymized locations, not live risk or personal odds. Counts are estimates: police publish records by zone and we spread each zone over the hexagons it covers. Busy areas have more records because more people are there. Use moreThanPercentOfAreas for comparison. It is null below 5 records, too few to rank. For all, level and rank describe the total. Name each type in alertCategories. Each reached its own top 5% cutoff with at least 5 records. Alerts are disabled in the archive.",
  };
}
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, MCP-Protocol-Version, MCP-Session-Id, Accept",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};
export async function handle(request, assets = {}) {
  const path = new URL(request.url).pathname;

  if (request.method === "OPTIONS")
    return new Response(null, { status: 204, headers });
  if (path === "/mcp" || path === "/api/mcp") {
    if (request.method !== "POST")
      return new Response("POST JSON-RPC", {
        status: 405,
        headers: { ...headers, Allow: "POST, OPTIONS" },
      });
    let id = null;
    const send = (body) =>
      Response.json({ jsonrpc: "2.0", id, ...body }, { headers });
    const error = (code, message) => send({ error: { code, message } });
    if (Number(request.headers.get("Content-Length")) > 16384)
      return error(-32600, "Body too large");
    let input;
    try {
      input = await request.json();
    } catch {
      return error(-32700, "Parse error");
    }
    if (input?.jsonrpc !== "2.0" || typeof input.method !== "string")
      return error(-32600, "Invalid request");
    if (!("id" in input)) return new Response(null, { status: 202, headers });
    id = input.id;
    const { params, method } = input;
    const serverInfo = { name: "prague-safety-map", version: "1.2.0" },
      capabilities = { tools: {} };
    if (method === "server/discover")
      return send({
        result: { serverInfo, capabilities, supportedVersions: ["2026-07-28"] },
      });
    if (method === "initialize")
      return send({
        result: {
          serverInfo,
          capabilities,
          protocolVersion: [
            "2024-11-05",
            "2025-03-26",
            "2025-06-18",
            "2025-11-25",
            "2026-07-28",
          ].includes(params?.protocolVersion)
            ? params.protocolVersion
            : "2025-11-25",
        },
      });
    if (method === "ping") return send({ result: {} });
    if (method === "tools/list")
      return send({ result: { tools: [tool, destinationTool] } });
    if (method !== "tools/call") return error(-32601, "Method not found");
    if (params?.name !== tool.name && params?.name !== destinationTool.name)
      return error(-32602, "Unknown tool");
    try {
      const d = await reports();
      const row =
        params.name === destinationTool.name
          ? destination(params.arguments || {}, d, report)
          : report(params.arguments || {}, d);
      return send({
        result: {
          content: [{ type: "text", text: JSON.stringify(row) }],
          structuredContent: row,
        },
      });
    } catch (e) {
      return send({
        result: { isError: true, content: [{ type: "text", text: e.message }] },
      });
    }
  }
  if (path === "/api/destination" && request.method === "POST") {
    try {
      const data = await request.json();
      return Response.json(destination(data, await reports(), report), {
        headers,
      });
    } catch {
      return Response.json(
        { error: "Expected place and optional activity" },
        { status: 400, headers },
      );
    }
  }
  if (path === "/api/status") {
    const d = await reports();
    let status = initialStatus;
    try {
      const r = await fetch(source + "status.json", {
        signal: AbortSignal.timeout(4500),
        cf: { cacheTtl: 300 },
      });
      const state = await r.json();
      if (
        /^\d{4}-\d{2}-\d{2}$/.test(state.checked) &&
        state.through === d.months[11]
      )
        status = state;
    } catch {}
    return Response.json(
      {
        through: d.months[11],
        source: d.source,
        categories: keys(d),
        delayed: late(d),
        origin: series["areas.json"].origin,
        target: status.through === d.months[11] ? status.target : null,
        checked: status.through === d.months[11] ? status.checked : null,
      },
      { headers },
    );
  }
  if (path === "/api/reports")
    return Response.json(await reports("reports.json"), {
      headers: { ...headers, "Cache-Control": "public,max-age=300" },
    });
  const asset = assets[path === "/" ? "/index.html" : path];
  if (!Array.isArray(asset)) return new Response("Not found", { status: 404 });
  const [mime, body, binary] = asset;
  return new Response(
    binary ? Uint8Array.from(atob(body), (c) => c.charCodeAt(0)) : body,
    {
      headers: {
        "Content-Type": mime,
        "Cache-Control": "no-cache",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "X-Content-Type-Options": "nosniff",
        "Permissions-Policy": "geolocation=(self)",
      },
    },
  );
}
