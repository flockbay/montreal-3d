const { chromium } = require("playwright");
const sharp = require("sharp");
const assert = require("node:assert/strict");
const base = process.argv[2];
async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ["--enable-gpu", "--use-gl=angle", "--use-angle=metal"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    });
    const loaded = new Set(),
      errors = [];
    page.on("response", (r) => {
      if (r.ok() && r.url().includes("/paving/"))
        loaded.add(new URL(r.url()).pathname);
    });
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.goto(
      base + "/villeray.html?q=7413+drolet&view=street&look=along",
      { waitUntil: "networkidle" },
    );
    await page.locator('[data-capture="ready"]').waitFor();
    const ground = await page.screenshot({
      clip: { x: 540, y: 590, width: 310, height: 150 },
    });
    const { channels } = await sharp(ground).stats();
    assert.ok(channels[0].stdev > 4, "Expected visible asphalt grain");
    assert.equal(loaded.size, 3);
    await page.goto(base + "/villeray.html?crossing=220", {
      waitUntil: "networkidle",
    });
    await page.waitForSelector("canvas[data-range]");
    const image = await sharp(await page.screenshot())
      .removeAlpha()
      .raw()
      .toBuffer();
    let marked = 0;
    for (let i = 0; i < image.length; i += 3)
      if (
        image[i] > 205 &&
        image[i + 1] > 202 &&
        image[i + 2] < 219 &&
        image[i] - image[i + 2] > 12
      )
        marked++;
    assert.ok(marked > 2500, "Crosswalk paint missing");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base + "/walk.html", { waitUntil: "networkidle" });
    await page.mouse.move(184, 486);
    await page.mouse.down();
    await page.mouse.move(72, 353);
    await page.mouse.up();
    await page.screenshot();
    assert.deepEqual(errors, []);
    console.log(
      "Surface maps, asphalt contrast, crosswalk paint and mobile Drolet passed",
    );
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
