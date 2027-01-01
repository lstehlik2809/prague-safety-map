import { monthlyExport } from "./export.js";
import { destinationTool, destination } from "./destination.js";
import { stats, lookup, nearest, cells, valid, categories } from "./stats.js";
import backup from "../data/reports.json" with { type: "json" };
const source =
  "https://raw.githubusercontent.com/lstehlik2809/prague-safety-map/main/data/reports.json";
let cached,
  until = 0;
async function reports() {
  if (until > Date.now()) return cached;
  try {
    const r = await fetch(source, {
      signal: AbortSignal.timeout(4000),
      cf: { cacheTtl: 3600 },
    });
    if (r.ok) {
      const d = await r.json();
      if (valid(d) && d.months[11] >= (cached || backup).months[11]) cached = d;
    }
  } catch {}
  cached ||= backup;
  until = Date.now() + 3600000;
  return cached;
}
const tool = {
  name: "area_report",
  description:
    "Look up historical Czech Police report counts around a Prague destination. Get consent before sharing coordinates. Never infer personal odds. No automatic location access.",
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
      category: { type: "string", enum: ["all", ...categories] },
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
    idx = categories.indexOf(category);
  if (!id) throw Error("Location outside Prague or missing coordinates");
  if ((idx < 0 && category !== "all") || ![3, 6, 12].includes(months))
    throw Error("Unknown category or reporting period");
  const { values, average, areas } = stats(d, months, idx);
  const { total, monthly, counts, level } = values[id];
  return {
    near: nearest(latitude, longitude),
    districtAtCellCentre: cells[id][2],
    h3: id,
    edge: cells[id][3] < 0.95,
    period: d.months.slice(-months),
    category,
    total,
    monthly,
    allCategories: Object.fromEntries(categories.map((k, i) => [k, counts[i]])),
    cityMean: +average.toFixed(2),
    referenceAreas: areas,
    level: ["lower", "average", "elevated", "high"][level],
    alert: level === 3 && cells[id][3] >= 0.95,
    source: "Policie ČR · https://kriminalita.policie.gov.cz/",
    interpretation:
      "Historical reports at anonymized locations, not live risk or personal odds. Compare similar areas. Boundary counts can be low. Alerts require at least 5 reports and 5 times the mean.",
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
  if (request.method === "GET" && path.startsWith("/api/exports/"))
    return monthlyExport(path.slice(13));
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
    const serverInfo = { name: "prague-safety-map", version: "1.0.0" },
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
  if (path === "/api/reports")
    return Response.json(await reports(), {
      headers: { ...headers, "Cache-Control": "public,max-age=3600" },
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
