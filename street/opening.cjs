// opening.cjs <base> : photographs the opening view, without its controls, for the page to show while it builds.
const { chromium } = require("playwright");
const sharp = require("sharp");
const { mkdirSync } = require("node:fs");
const { join } = require("node:path");
const base = process.argv[2];
const folder = join(__dirname, "public/opening");
async function photograph(browser, name, view, width) {
  const context = await browser.newContext(view);
  const page = await context.newPage();
  await page.goto(base + "/");
  await page.waitForSelector("canvas[data-city][data-waiting=no]");
  await page.addStyleTag({
    content: "body * { visibility: hidden } canvas[data-range] { visibility: visible }",
  });
  // Long enough for the last trees to stand and the picture to come to rest.
  await page.waitForTimeout(9000);
  await sharp(await page.screenshot())
    .resize({ width })
    .webp({ quality: 74, effort: 6 })
    .toFile(join(folder, name + ".webp"));
  await context.close();
}
async function run() {
  mkdirSync(folder, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ["--enable-gpu", "--use-gl=angle", "--use-angle=metal"],
  });
  try {
    await Promise.all([
      photograph(
        browser,
        "phone",
        {
          viewport: { width: 500, height: 844 },
          deviceScaleFactor: 2,
          isMobile: true,
          hasTouch: true,
        },
        900,
      ),
      photograph(
        browser,
        "desk",
        { viewport: { width: 1900, height: 900 }, deviceScaleFactor: 1.5 },
        2400,
      ),
    ]);
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
