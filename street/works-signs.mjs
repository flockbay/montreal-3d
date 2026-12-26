/**
 * Draws the boards of street works on one small sheet: node works-signs.mjs FOLDER.
 * FOLDER holds T-050-1.svg, the ministry's drawing named in public/licenses.txt under "Street works".
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { boardCells } from "./app/villeray/works/boards.ts";

const orange = "#ff7a12",
  cell = 256;
const text = (words, y, size) =>
  `<text x="256" y="${y}" font-family="Helvetica Neue" font-stretch="condensed" font-weight="700" font-size="${size}" text-anchor="middle" fill="#111">${words}</text>`;
const board = (wide, tall, body) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${tall}" viewBox="0 0 512 ${(512 * tall) / wide}"><rect width="512" height="512" fill="${orange}"/><rect x="9" y="9" width="494" height="${(512 * tall) / wide - 18}" rx="16" fill="none" stroke="#111" stroke-width="9"/>${body}</svg>`,
  );
const arrow = `<path d="M96 100H306V48L436 128L306 208V156H96Z" fill="#111"/>`;
const flipped = `<g transform="translate(512 0) scale(-1 1)">${arrow}</g>`;
const diamond = (body) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${cell}" height="${cell}" viewBox="0 0 512 512"><rect width="512" height="512" fill="${orange}"/><rect x="83" y="83" width="346" height="346" rx="20" transform="rotate(45 256 256)" fill="none" stroke="#111" stroke-width="9"/>${body}</svg>`,
  );
const worker = await sharp(Buffer.from(readFileSync(join(process.argv[2], "T-050-1.svg"), "utf8").replace(/#e*f*[0-9a-f]7[0-9a-f]{3}/gi, orange)), { density: 200 })
  .trim()
  .resize(cell, cell, { fit: "fill" })
  .flatten({ background: orange })
  .png()
  .toBuffer();
const drawn = {
  worker,
  works: diamond(text("TRAVAUX", 282, 84)),
  passRight: board(cell, cell / 2, arrow),
  passLeft: board(cell, cell / 2, flipped),
  closed: board(cell, cell / 2, text("RUE", 112, 104) + text("BARRÉE", 218, 104)),
  detour: board(cell, cell / 2, text("DÉTOUR", 104, 90) + `<g transform="translate(116 112) scale(.55)">${arrow}</g>`),
  walkClosed: board(cell, cell / 2, text("TROTTOIR", 112, 92) + text("BARRÉ", 212, 92)),
};
const layers = await Promise.all(
  Object.entries(boardCells).map(async ([name, [x, y, w, h]]) => ({
    input: await sharp(name === "blank" ? { create: { width: w, height: h, channels: 3, background: "#fff" } } : drawn[name]).resize(w, h, { fit: "fill" }).png().toBuffer(),
    left: x,
    top: y,
  })),
);
await sharp({ create: { width: 1024, height: 512, channels: 3, background: orange } })
  .composite(layers)
  .webp({ quality: 88 })
  .toFile(new URL("./public/works/signs.webp", import.meta.url).pathname);
