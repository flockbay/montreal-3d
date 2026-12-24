const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const base = process.argv[2];
async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ["--enable-gpu", "--use-gl=angle", "--use-angle=metal"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    const names = new Set(),
      errors = [];
    page.on("response", (r) => {
      if (r.ok() && r.url().includes("/greenery/"))
        names.add(r.url().split("/").pop());
    });
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("pageerror", (e) => errors.push(e.message));
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    await page.goto(base + "/?tree=134,636", { waitUntil: "networkidle" });
    await page.locator("canvas[data-range]").waitFor();
    await page.locator('figure[data-gone="true"]').waitFor({ state: "attached" });
    assert.match(await page.locator("body").innerText(), /Acer saccharinum/);
    assert.match(await page.locator("body").innerText(), /64 cm/);
    assert.match(await page.locator("body").innerText(), /2015 canopy/);
    await click("Dismiss tree");
    await page.touchscreen.tap(195, 422);
    await page.getByText("Acer saccharinum").waitFor({ timeout: 4000 });
    await click("Back to map");
    await click("Map layers");
    await click("Identify nearest tree");
    assert.match(await page.locator("body").innerText(), /Acer saccharinum/);
    await page.goto(base + "/?tree=126,633", { waitUntil: "networkidle" });
    await page.locator("canvas[data-range]").waitFor();
    await page.locator('figure[data-gone="true"]').waitFor({ state: "attached" });
    assert.match(await page.locator("body").innerText(), /Planted 2020/);
    assert.doesNotMatch(await page.locator("body").innerText(), /2015 canopy/);
    const tiles = require("./app/villeray/ground-materials.json");
    assert.deepEqual(
      names,
      new Set([
        "bark.webp",
        "lawn.webp",
        "forest.bin",
        "yard-trees.bin",
        "yards.bin",
        ...tiles.map(({ name }) => name + ".webp"),
      ]),
    );
    assert.deepEqual(errors, []);
    console.log(
      "Tree taps, map layers, canopy sources and tree planting dates passed",
    );
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
