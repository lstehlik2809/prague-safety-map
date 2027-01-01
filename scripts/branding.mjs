import sharp from "sharp";
import { readFile, readdir } from "node:fs/promises";
const svg = await readFile("src/icon.svg");
async function logo(path, scale) {
  const { width, height } = await sharp(path).metadata();
  const size = Math.floor(Math.min(width, height) * scale);
  const img = await sharp(svg).resize(size, size).png().toBuffer();
  await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: path.includes("foreground") ? "transparent" : "white",
    },
  })
    .composite([{ input: img }])
    .flatten(path.includes("foreground") ? false : { background: "white" })
    .png()
    .toFile(path);
}
for (const base of [
  "android/app/src/main/res",
  "ios/App/App/Assets.xcassets",
]) {
  for (const file of await readdir(base, { recursive: true })) {
    if (!file.endsWith(".png")) continue;
    await logo(
      base + "/" + file,
      file.includes("splash")
        ? 0.19
        : file.includes("foreground")
          ? 0.58
          : 0.76,
    );
  }
}
