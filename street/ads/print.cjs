// Draws the made-up advertisements of bus shelters and billboards onto one sheet: node ads/print.cjs
// Leaves public/ads/sheet.webp, a half-size one for phones, and the list of what lies where.
const { execFileSync } = require("node:child_process");
const { mkdirSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { open } = require("../browser.cjs");
const { posters, boards } = require("./drawings.cjs");

const out = join(__dirname, "../public/ads"),
  side = 2048,
  poster = { w: 256, h: 384, across: 8, top: 0, own: [512, 768] },
  board = { w: 682, h: 227, across: 3, top: 768, own: [1200, 400] };
const letter = (name) => readFileSync(join(__dirname, `../public/lettering/${name}.woff2`)).toString("base64");
const fonts = ["archivo", "bebas", "bitter", "oswald", "pacifico"].map((n) => `@font-face{font-family:${n};src:url(data:font/woff2;base64,${letter(n)});font-weight:400 700}`);

const place = ({ w, h, across, top, own }, drawings) =>
  drawings.map((art, i) => {
    const x = (i % across) * w,
      y = top + Math.floor(i / across) * h;
    return { x, y, w, h, svg: `<svg style="position:absolute;left:${x}px;top:${y}px" width="${w}" height="${h}" viewBox="0 0 ${own.join(" ")}" preserveAspectRatio="none">${art}</svg>` };
  });

(async () => {
  const laid = { posters: place(poster, posters), boards: place(board, boards) };
  const browser = await open();
  const page = await browser.newPage({ viewport: { width: side, height: side } });
  await page.setContent(`<style>${fonts.join("")}body{margin:0;background:#888}text{dominant-baseline:alphabetic}</style>${[...laid.posters, ...laid.boards].map((a) => a.svg).join("")}`);
  await page.evaluate(() => document.fonts.ready);
  // Letters that leave their board would be cut in the street.
  const cut = await page.evaluate(() =>
    [...document.querySelectorAll("svg")].flatMap((svg) => {
      const r = svg.getBoundingClientRect();
      return [...svg.querySelectorAll("text")].filter((t) => { const b = t.getBoundingClientRect(); return b.left < r.left + 4 || b.right > r.right - 4 || b.bottom > r.bottom; }).map((t) => t.textContent);
    }),
  );
  if (cut.length) console.error("Too wide:", cut);
  mkdirSync(out, { recursive: true });
  const shot = join(out, "sheet.png");
  await page.screenshot({ path: shot });
  await browser.close();
  execFileSync("cwebp", ["-quiet", "-q", "82", shot, "-o", join(out, "sheet.webp")]);
  execFileSync("cwebp", ["-quiet", "-q", "80", "-resize", String(side / 2), "0", shot, "-o", join(out, "sheet-phone.webp")]);
  if (!process.argv.includes("--keep")) rmSync(shot);
  const share = ({ x, y, w, h }) => [x, y, w, h].map((v) => +(v / side).toFixed(5));
  writeFileSync(join(out, "sheet.json"), JSON.stringify({ posters: laid.posters.map(share), boards: laid.boards.map(share) }));
})();
