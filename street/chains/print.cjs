// Lays drawn signs on one sheet: node chains/print.cjs chains, or emblems
// Leaves public/signs/<sheet>.webp, a half-size one for phones, and the list of what lies where.
const { execFileSync } = require("node:child_process");
const { readFileSync, rmSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { open } = require("../browser.cjs");

const sheet = process.argv[2];
const sheets = {
  chains: { drawings: "./drawings.cjs", sign: { w: 512, h: 128, across: 4 } },
  // A shop of its own has one long board, seen at its full size.
  emblems: { drawings: "./emblems.cjs", sign: { w: 1024, h: 128, across: 2 } },
};
if (!sheets[sheet]) throw new Error("Which sheet: chains or emblems?");
const { sign } = sheets[sheet],
  drawings = require(sheets[sheet].drawings);
const out = join(__dirname, "../public/signs"),
  wide = 2048,
  mark = { w: 128, h: 128, across: 16 },
  margin = 8;
const letter = (name) => readFileSync(join(__dirname, `../public/lettering/${name}.woff2`)).toString("base64");
const fonts = ["archivo", "bebas", "pacifico"].map((n) => `@font-face{font-family:${n};src:url(data:font/woff2;base64,${letter(n)})}`);
const names = { sign: Object.keys(drawings), mark: Object.keys(drawings).filter((n) => drawings[n].mark) };
const marks = Math.ceil(names.sign.length / sign.across) * sign.h,
  high = marks + Math.ceil(names.mark.length / mark.across) * mark.h;
const cell = (kind, name, i) => {
  const { w, h, across } = kind === "sign" ? sign : mark;
  const x = (i % across) * w,
    y = Math.floor(i / across) * h + (kind === "mark" ? marks : 0);
  return `<div class="cell" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"><div class="row" data-kind="${kind}" data-name="${name}">${drawings[name][kind].join("")}</div></div>`;
};

(async () => {
  const browser = await open();
  const page = await browser.newPage({ viewport: { width: wide, height: high } });
  await page.setContent(`<style>${fonts.join("")}body{margin:0}.cell{position:absolute;overflow:hidden;display:flex;align-items:center;justify-content:center}.row{display:flex;align-items:center;gap:18px;flex:none}img,svg{display:block;flex:none}</style>${["sign", "mark"].flatMap((k) => names[k].map((n, i) => cell(k, n, i))).join("")}`);
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  // Each row shrinks until it fits, and the list holds the part of its cell that it fills.
  const laid = await page.evaluate((margin) => {
    const list = {};
    for (const row of document.querySelectorAll(".row")) {
      const room = row.parentElement.getBoundingClientRect(),
        own = row.getBoundingClientRect();
      const fit = Math.min((room.width - margin) / own.width, (room.height - margin) / own.height, 1.07);
      row.style.transform = `scale(${fit})`;
      const { left, top, width, height } = row.getBoundingClientRect();
      (list[row.dataset.name] ??= {})[row.dataset.kind] = [left - 2, top - 2, width + 4, height + 4].map((v) => Math.round(v));
    }
    return list;
  }, margin);
  const shot = join(out, `${sheet}.png`);
  await page.screenshot({ path: shot, omitBackground: true });
  await browser.close();
  execFileSync("cwebp", ["-quiet", "-q", "84", "-alpha_q", "90", shot, "-o", join(out, `${sheet}.webp`)]);
  execFileSync("cwebp", ["-quiet", "-q", "82", "-alpha_q", "90", "-resize", String(wide / 2), "0", shot, "-o", join(out, `${sheet}-phone.webp`)]);
  if (!process.argv.includes("--keep")) rmSync(shot);
  writeFileSync(join(out, `${sheet}.json`), JSON.stringify({ wide, logos: laid }));
})();
