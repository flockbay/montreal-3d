// opening.cjs <base> [folder] photographs the landmarks for the start screen.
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
  ["market", "area=petite-patrie&at=-1350,355,168,-0.1,1.03&hour=8.5", 0.56],
  ["pond", "at=-268,1041,106,-0.4,1.32&hour=18", 0.47],
];

async function photograph(browser, name, query, centre) {
  const viewport = { width: 1760, height: 1080 };
  const page = await browser.newPage({ viewport });
  await page.goto(base + "/?" + query);
  await page.waitForSelector("canvas[data-city][data-range]", { timeout: 180000 });
  await page.addStyleTag({
    content: "body * { visibility: hidden !important } canvas[data-range] { visibility: visible !important }",
  });
  // Long enough for the last trees to stand and the picture to come to rest.
  await page.waitForTimeout(9000);
  const picture = await page.screenshot();
  const width = 728;
  const left = Math.min(viewport.width - width, Math.round(centre * viewport.width - width / 2));
  await sharp(picture)
    .resize(1680)
    .webp({ quality: 70, effort: 6 })
    .toFile(join(folder, name + ".webp"));
  await sharp(picture)
    .extract({ left, top: 0, width, height: viewport.height })
    .resize(656)
    .webp({ quality: 72, effort: 6 })
    .toFile(join(folder, name + "-phone.webp"));
  await page.close();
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
