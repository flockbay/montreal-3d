/**
 * Puts the clothes, heads, helmets and tools of the street crews on one picture:
 * node crew-sheet.mjs FOLDER, which holds raw/<avatar>/body.png, head.png and helmet.png.
 * Each person has 512 by 768 pixels: clothes on top, then the head, and beside it the helmet over the
 * sign and the colours of the tools.
 */
import { readFileSync } from "node:fs";
import sharp from "sharp";

const folder = process.argv[2];
const crew = JSON.parse(readFileSync(new URL("../neighbourhood/crew.json", import.meta.url)));
const between = (v, a, b) => v > a && v < b;

/** How each kind of clothes changes a colour at a place on the picture, all from 0 to 1. */
const dyes = {
  // Yellow as strong as only the vest has it becomes the orange of Québec's crews.
  orange: (r, g, b, _, y) => (y < 0.74 && r > 0.35 && g > r * 0.6 && b < r * 0.55 ? [r, g * 0.42, b * 0.6] : [r, g, b]),
  lime: (r, g, b, _, y) => (y < 0.74 && r > 0.35 && g > r * 0.6 && b < r * 0.55 ? [r * 0.84, Math.min(1, g * 1.1), b] : [r, g, b]),
  // A blue jacket turns orange, with bright bands around it. The trousers stay as they are.
  jacket(r, g, b, x, y) {
    const middle = between(x, 0.29, 0.71);
    if (!(b > r * 1.5 && b > 0.12 && ((middle && y < 0.74) || between(y, 0.435, 0.8)))) return [r, g, b];
    const band = middle && [[0.085, 0.105], [0.16, 0.18], [0.595, 0.62], [0.66, 0.685]].some(([a, c]) => between(y, a, c));
    const lit = Math.min(1, b * 1.75);
    return band ? [0.6 + b * 0.4, 0.6 + b * 0.4, 0.56 + b * 0.4] : [lit, lit * 0.37, lit * 0.12];
  },
};
/** Work trousers and sleeves are navy, not the bright blue of the avatars. */
const navy = ([r, g, b]) => (b > r * 1.5 && b > g * 1.2 && b > 0.12 ? [r * 0.6 + 0.02, g * 0.5 + 0.01, b * 0.42] : [r, g, b]);
async function dyed(file, dye) {
  const { data, info } = await sharp(file).removeAlpha().resize(512, 512, { fit: "fill" }).raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 3) {
    const n = i / 3;
    navy(dye(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255, (n % 512) / 512, Math.floor(n / 512) / 512)).forEach((v, k) => (data[i + k] = Math.round(v * 255)));
  }
  return sharp(data, { raw: info }).png().toBuffer();
}
const tools = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="128"><rect width="128" height="128" fill="#b5102a"/><text x="64" y="75" font-family="Helvetica Neue" font-stretch="condensed" font-weight="700" font-size="42" text-anchor="middle" fill="#fff">ARRÊT</text>` +
    ["#a9824f", "#8c9092", "#ff5a10", "#222426"].map((c, i) => `<rect x="${128 + (i % 2) * 64}" y="${i > 1 ? 64 : 0}" width="64" height="64" fill="${c}"/>`).join("") +
    "</svg>",
);
const layers = [];
for (const [k, { avatar, vest }] of crew.entries()) {
  const part = (name, w, h) => sharp(`${folder}/raw/${avatar}/${name}.png`).removeAlpha().resize(w, h, { fit: "fill" }).png().toBuffer();
  const left = k * 512;
  layers.push(
    { input: await dyed(`${folder}/raw/${avatar}/body.png`, dyes[vest]), left, top: 0 },
    { input: await part("head", 256, 256), left, top: 512 },
    { input: await part("helmet", 256, 128), left: left + 256, top: 512 },
    { input: tools, left: left + 256, top: 640 },
  );
}
const whole = await sharp({ create: { width: crew.length * 512, height: 768, channels: 3, background: "#3c2d23" } })
  .composite(layers)
  .png()
  .toBuffer();
const to = (name) => new URL(`./public/people/${name}.webp`, import.meta.url).pathname;
await sharp(whole).webp({ quality: 80 }).toFile(to("crew"));
await sharp(whole).resize(crew.length * 256).webp({ quality: 80 }).toFile(to("crew-phone"));
