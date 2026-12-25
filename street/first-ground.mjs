// first-ground.mjs : makes the small maps of the ground that a page shows until the full ones come.
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const folder = fileURLToPath(new URL("public/district/", import.meta.url));
for (const [name, quality] of [
  ["cover", 82],
  ["ground", 68],
]) {
  const { size } = await sharp(`${folder}${name}.webp`)
    .resize({ width: 768 })
    .webp({ quality, effort: 6 })
    .toFile(`${folder}${name}-first.webp`);
  console.log(`${name}-first.webp: ${size} bytes`);
}
