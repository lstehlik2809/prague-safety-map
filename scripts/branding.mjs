import sharp from "sharp";
import { readFile, readdir } from "node:fs/promises";
const svg = await readFile("src/icon.svg");
const navy = "#1f3a68";
async function logo(path, scale) {
  const { width, height } = await sharp(path).metadata();
  const size = Math.floor(Math.min(width, height) * scale);
  const background = path.toLowerCase().includes("splash") ? "white" : navy;
  const img = await sharp(svg, { density: 600 })
    .resize(size, size)
    .png()
    .toBuffer();
  const icon = await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: path.includes("foreground") ? "transparent" : background,
    },
  })
    .composite([{ input: img }])
    .png()
    .toBuffer();
  const output = sharp(icon);
  if (!path.includes("foreground")) output.removeAlpha();
  await output.png().toFile(path);
}
for (const base of [
  "android/app/src/main/res",
  "ios/App/App/Assets.xcassets",
]) {
  for (const file of await readdir(base, { recursive: true })) {
    if (!file.endsWith(".png") || !/ic_launcher|appicon|splash/i.test(file))
      continue;
    await logo(
      base + "/" + file,
      file.includes("splash")
        ? 0.19
        : file.includes("foreground")
          ? 0.55 // keep towers and bridge inside the adaptive icon safe circle
          : 1,
    );
  }
}
