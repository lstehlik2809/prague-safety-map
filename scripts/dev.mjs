import { createServer } from "node:http";
import "./build.mjs";
const { default: worker } = await import("../dist/server/index.js");
createServer(async (req, res) => {
  const request = new Request("http://localhost" + req.url, {
    method: req.method,
    headers: req.headers,
    body: req.method === "POST" ? req : undefined,
    duplex: "half",
  });
  const response = await worker.fetch(request);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(
  Number(
    process.argv[process.argv.indexOf("--port") + 1] &&
      process.argv.includes("--port")
      ? process.argv[process.argv.indexOf("--port") + 1]
      : process.env.PORT || 3000,
  ),
  process.argv.includes("--host")
    ? process.argv[process.argv.indexOf("--host") + 1]
    : "0.0.0.0",
);
