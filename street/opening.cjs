// opening.cjs <base> [folder] photographs the landmarks for the start screen.
// The local capture build has a 12,000,000 pixel desktop budget in film.ts.
const { open } = require("./browser.cjs");
const sharp = require("sharp");
const { mkdirSync } = require("node:fs");
const { join } = require("node:path");
const base = process.argv[2];
const folder = process.argv[3] || join(__dirname, "public/opening");

// The camera and light of each view, and the centre of its portrait crop.
const views = [
  ["cecile", "at=215,827,175,0.72,1.29&hour=8.5&season=autumn", 0.697],
  ["stadium", "at=-485,1278,230,-0.87,0.86&hour=17", 0.675],
  ["market", "area=petite-patrie&at=-1372,351,172,-0.1,1.03&hour=8.5", 0.62],
  ["pond", "at=-282,1035,106,-0.4,1.32&hour=18", 0.58],
  ["rose", "area=petite-patrie&at=45,859,134,-2.49,1.23&hour=18.3", 0.67],
];

async function photograph(browser, name, query, centre) {
  const page = await browser.newPage({ viewport: { width: 1024, height: 640 }, deviceScaleFactor: 2 });
  // A connected controller can move a camera while the district loads.
  await page.addInitScript(() => Object.defineProperty(navigator, "getGamepads", { value: undefined }));
  await page.goto(base + "/?" + query + "&clock=off");
  await page.addStyleTag({
    content: "body * { visibility: hidden !important } canvas[data-range] { visibility: visible !important }",
  });
  const canvas = await page.waitForSelector("canvas[data-city][data-range][data-waiting=no]", { timeout: 180000 });
  const width = await canvas.evaluate((el) => el.width);
  // Only the still needs the full 4320 by 2700 pixels. The film averages successive samples at rest.
  await page.setViewportSize({ width: 2160, height: 1350 });
  await page.waitForFunction((initial) => {
    const canvas = document.querySelector("canvas[data-range]");
    if (canvas.width === initial) return false;
    if (canvas.width !== 4320 || canvas.height !== 2700) throw Error("The capture build needs a 12 MP desktop budget.");
    return canvas.dataset.waiting === "no" && Number(canvas.dataset.frames) >= 16;
  }, width, { timeout: 120000 });
  const picture = await page.screenshot();
  await page.close();
  const crop = (width, height, top) => {
    const left = Math.min(4320 - width, Math.max(0, Math.round(centre * 4320 - width / 2)));
    return sharp(picture).extract({ left, top, width, height });
  };
  for (const scale of [1, 2]) {
    const suffix = scale === 1 ? ".webp" : "@2x.webp";
    await sharp(picture)
      .resize(1680 * scale)
      .webp({ quality: scale === 1 ? 81 : 84, effort: 5 })
      .toFile(join(folder, name + suffix));
    await crop(1600, 2700, 0)
      .resize(720 * scale)
      .webp({ quality: scale === 1 ? 82 : 85, effort: 5 })
      .toFile(join(folder, name + "-phone" + suffix));
  }
  await crop(2880, 1800, 170)
    .resize(200)
    .webp({ quality: 81, effort: 5 })
    .toFile(join(folder, name + "-thumb.webp"));
}
async function run() {
  mkdirSync(folder, { recursive: true });
  const browser = await open();
  try {
    for (const view of views) await photograph(browser, ...view);
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
