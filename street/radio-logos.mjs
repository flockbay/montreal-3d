// Draws the square tiles of the radio from the logos of the stations: node radio-logos.mjs <folder with the logos>
import sharp from "sharp";
import { join } from "node:path";

const side = 288;
/** The file, how wide the logo lies on its tile, the ground, the colour it is drawn in where that differs, and the part of the file. */
const tiles = {
  cism: ["cism.svg", 0.84, "#e2231a"],
  kic: ["kic.png", 0.94, "#efe9dc"],
  ckut: ["ckut.svg", 0.8, "#ffffff"],
  vm: ["vmsq.png", 0.8, "#ffffff"],
  bpm: ["as-bnfafq.png", 0.88, "#1d1d1f", , { left: 370, top: 0, width: 270, height: 102 }],
  beat: ["beat.png", 0.86, "#ffffff"],
  ckoi: ["ckoi.svg", 0.8, "#d3202b", "#ffffff"],
  985: ["985.png", 0.78, "#203f9a", "#ffffff"],
  995: ["995.png", 0.8, "#0c0b63"],
  ckvl: ["ckvl.png", 0.96, "#ffffff"],
  cibl: ["cibl.png", 0.84, "#101010"],
  k103: ["k103mini.png", 0.86, "#111111"],
  mike: ["mike.jpg", 0.94, "#ffffff"],
  rythme: ["rythme.svg", 0.8, "#ffffff"],
  ckac: ["ckac.svg", 0.8, "#23272e"],
  cpam: ["cpam.png", 0.94, "#ffffff"],
  cjlo: ["cjlow.png", 0.84, "#ffffff"],
};
const [folder] = process.argv.slice(2);
for (const [id, [file, share, ground, ink, part]] of Object.entries(tiles)) {
  const wide = Math.round(side * share);
  const whole = sharp(join(folder, file), { density: 400 }).ensureAlpha();
  let logo = await sharp(part ? await whole.extract(part).png().toBuffer() : await whole.png().toBuffer())
    .trim()
    .resize({ width: wide, height: wide, fit: "inside" })
    .png()
    .toBuffer();
  if (ink) {
    const { width, height } = await sharp(logo).metadata();
    logo = await sharp({ create: { width, height, channels: 4, background: ink } })
      .composite([{ input: logo, blend: "dest-in" }])
      .png()
      .toBuffer();
  }
  const { size } = await sharp({
    create: { width: side, height: side, channels: 3, background: ground },
  })
    .composite([{ input: logo }])
    .webp({ quality: 86, smartSubsample: true })
    .toFile(`public/radio/${id}.webp`);
  console.log(id, size);
}
