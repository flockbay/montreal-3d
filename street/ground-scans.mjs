import sharp from "sharp";
import { join } from "node:path";
import { readFileSync } from "node:fs";

const scans = JSON.parse(
  readFileSync(
    new URL("./app/villeray/ground-materials.json", import.meta.url),
  ),
);
for (const { name, source: id } of scans) {
  const file = join(process.argv[2], id + ".jpg");
  const photo = sharp(readFileSync(file));
  const { channels } = await photo.stats();
  const mean = channels.slice(0, 3).map((c) => Math.round(c.mean));
  console.log(name, mean);
  await photo
    .resize(640, 640)
    .webp({ quality: 78, effort: 5 })
    .toFile("public/greenery/" + name + ".webp");
}
