import { build } from "esbuild";
import { mkdir, readFile, writeFile, copyFile } from "node:fs/promises";
import sharp from "sharp";
import { createHash } from "node:crypto";
import { zipSync } from "fflate";
const files = {};
const kit = {};
for (const file of [
  "README.md",
  "package.json",
  "package-lock.json",
  "calendar.mjs",
  "stdio.mjs",
  ".codex-plugin/plugin.json",
  ".claude-plugin/plugin.json",
  ".mcp.json",
  "skills/prague-safety/SKILL.md",
]) {
  kit["prague-safety/" + file] = await readFile("agent-plugin/" + file);
}
files["/prague-safety-plugin.zip"] = [
  "application/zip",
  Buffer.from(
    zipSync(kit, { mtime: new Date("2025-01-01T00:00:00Z") }),
  ).toString("base64"),
  true,
];

await mkdir("dist/client", { recursive: true });
await mkdir("dist/server", { recursive: true });
await mkdir("dist/.openai", { recursive: true });
async function add(name, mime, body, binary = false) {
  files["/" + name] = [mime, binary ? body.toString("base64") : body, binary];
  await writeFile("dist/client/" + name, body);
}
const script = (
  await build({
    entryPoints: ["src/app.js"],
    bundle: true,
    format: "iife",
    minify: true,
    write: false,
  })
).outputFiles[0].text;
const css =
  (await readFile("node_modules/leaflet/dist/leaflet.css", "utf8")).replace(
    /url\(images[^)]*\)/g,
    "none",
  ) +
  "\n" +
  (await readFile("src/app.css", "utf8"));
await add("app.js", "application/javascript", script);
await add("app.css", "text/css", css);
await add(
  "index.html",
  "text/html;charset=utf-8",
  await readFile("src/index.html", "utf8"),
);
const svg = await readFile("src/icon.svg", "utf8");
await add("icon.svg", "image/svg+xml", svg);
const icons = [];
for (const size of [192, 512]) {
  const name = "icon-" + size + ".png";
  // Leave room for home screen masks, as in the native launcher icons.
  const pad = Math.round(size * 0.11);
  await add(
    name,
    "image/png",
    await sharp(Buffer.from(svg), { density: 600 })
      .resize(size - 2 * pad, size - 2 * pad)
      .extend({
        top: pad,
        bottom: pad,
        left: pad,
        right: pad,
        background: "white",
      })
      .flatten({ background: "white" })
      .png()
      .toBuffer(),
    true,
  );
  icons.push({ src: "./" + name, sizes: size + "x" + size, type: "image/png" });
}
await add(
  "app.webmanifest",
  "application/manifest+json",
  JSON.stringify({
    name: "Prague Safety Map",
    short_name: "Prague Safety",
    start_url: "./",
    scope: "./",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#1f3a68",
    icons,
  }),
);
for (const [name, family] of [
  ["text", "sofia-sans"],
  ["display", "sofia-sans-condensed"],
])
  for (const subset of ["latin", "latin-ext"])
    await add(
      name + (subset === "latin" ? "" : "-ext") + ".woff2",
      "font/woff2",
      await readFile(
        `node_modules/@fontsource-variable/${family}/files/${family}-${subset}-wght-normal.woff2`,
      ),
      true,
    );
await add(
  "sw.js",
  "application/javascript",
  (await readFile("src/sw.js", "utf8")).replace(
    "__VERSION__",
    createHash("sha256")
      .update(JSON.stringify(files))
      .digest("hex")
      .slice(0, 12),
  ),
);
await build({
  stdin: {
    contents: `import {handle} from './src/worker.js';const assets=${JSON.stringify(files)};export default {fetch:r=>handle(r,assets)}`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: "browser",
  format: "esm",
  outfile: "dist/server/index.js",
  minify: true,
});
await copyFile(".openai/hosting.json", "dist/.openai/hosting.json");

// Export only public client files. Keep the Worker bundle and credentials out of Pages.
await mkdir("dist/pages", { recursive: true });
for (const [path, [, content, binary]] of Object.entries(files)) {
  await writeFile(
    "dist/pages" + path,
    binary ? Buffer.from(content, "base64") : content,
  );
}
await writeFile("dist/pages/.nojekyll", "");
