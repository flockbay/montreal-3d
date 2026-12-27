// The pieces that signs are put together from: logos, lines of words and small boards.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const kinds = { svg: "image/svg+xml", png: "image/png", gif: "image/gif" };
/** A logo, `high` of 112 tall. `swap` gives other colours to its parts, `crop` is the part of it to show, in hundredths. */
function logo(file, { high = 112, swap = {}, crop, style = "" } = {}) {
  let bytes = readFileSync(join(__dirname, "logos", file));
  if (Object.keys(swap).length) {
    let text = bytes.toString();
    // All at once, so that two colours can change places.
    text = text.replace(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi, (c) => swap[c.toLowerCase()] ?? c);
    bytes = Buffer.from(text);
  }
  const src = `data:${kinds[file.split(".").pop()]};base64,${bytes.toString("base64")}`;
  if (!crop) return `<img src="${src}" style="height:${high}px;${style}">`;
  const [l, r, t, b, aspect] = crop,
    tall = (high * 100) / (b - t),
    wide = tall * aspect;
  return `<span style="display:inline-block;overflow:hidden;position:relative;height:${high}px;width:${(wide * (r - l)) / 100}px"><img src="${src}" style="position:absolute;height:${tall}px;width:${wide}px;left:${(-wide * l) / 100}px;top:${(-tall * t) / 100}px;${style}"></span>`;
}
const words = (text, size, font, color, more = "") => `<span style="font:${font.replace("$", size + "px")};color:${color};white-space:nowrap;line-height:1;${more}">${text}</span>`;
const white = "filter:brightness(0) invert(1);",
  // A light edge all around, as on a cut-out sign.
  edged = `filter:${[[3, 0], [-3, 0], [0, 3], [0, -3]].map(([x, y]) => `drop-shadow(${x}px ${y}px 0 #fff)`).join(" ")};`;
const board = (color, inside, more = "") => `<span style="display:flex;flex-direction:column;align-items:center;justify-content:center;width:112px;height:112px;box-sizing:border-box;background:${color};${more}">${inside}</span>`;

module.exports = { logo, words, white, edged, board };
