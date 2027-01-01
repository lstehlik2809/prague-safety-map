// For hosts supporting only newline-delimited MCP on standard input.
import { createInterface } from "node:readline";
const url = "https://prague-safety-map.louies2809.chatgpt.site/api/mcp";
for await (const line of createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
})) {
  let m;
  try {
    m = JSON.parse(line);
    if (!("id" in m)) continue;
    if (
      ![
        "initialize",
        "ping",
        "server/discover",
        "tools/list",
        "tools/call",
      ].includes(m.method)
    )
      throw Error("Unsupported method");
    const r = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: line,
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) throw Error("Request failed");
    console.log(JSON.stringify(await r.json()));
  } catch {
    console.log(
      JSON.stringify({
        jsonrpc: "2.0",
        id: m?.id ?? null,
        error: {
          code: -32603,
          message: "Unable to complete Prague Safety Map call",
        },
      }),
    );
  }
}
