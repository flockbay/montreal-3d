// Check real model delivery, residency, and that the filmed street needs no source switch.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const captures = require("./app/villeray/captures.json");
const base = process.argv[2];
const model = captures.find((c) => c.city);
async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ["--enable-gpu", "--use-gl=angle", "--use-angle=metal"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const errors = [],
      assets = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    page.on("response", (r) => {
      if (r.url().includes("/blocks/survey-"))
        assets.push(r.url().split("/").at(-1));
    });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const ready = () =>
      page.locator('[data-capture="ready"]').waitFor({ timeout: 15000 });
    await page.goto(base + "/villeray.html#overview");
    await page.getByText("Building Villeray…").waitFor({ state: "hidden" });
    assert.equal(assets.length, 2);
    const initial = assets.slice();
    await button("Search addresses").click();
    await button("Filmed block").click();
    await ready();
    assert.deepEqual(assets, initial);
    assert.ok(assets.includes(model.frontage));
    assert.ok(!assets.includes(model.city));
    const camera = () =>
      page
        .locator('[aria-label="Jump on neighbourhood map"] div')
        .getAttribute("style");
    for (const name of [
      "Even side",
      "Frontage",
      "City 360°",
      "Overview",
      "Façades",
      "Walk",
      "Fly",
    ])
      assert.equal(await button(name).count(), 0, name);
    await button("Jump on neighbourhood map").click({
      position: { x: 80, y: 20 },
    });
    await page.locator("[data-capture]").waitFor({ state: "detached" });
    await page.goto(
      base + "/villeray.html?q=7460+drolet&view=street&source=city",
    );
    await ready();
    assert.ok(assets.includes(model.city));
    assert.ok(await button("Forward").isVisible());
    const direct = await camera();
    await page.goto(base + "/villeray.html?q=7460+drolet");
    await button("Street view").click();
    await button("Forward").waitFor();
    await ready();
    await page.waitForFunction(
      (expected) =>
        document
          .querySelector('[aria-label="Jump on neighbourhood map"] div')
          .getAttribute("style") === expected,
      direct,
      { timeout: 4000 },
    );
    assert.equal(await camera(), direct);
    assert.deepEqual(errors, []);
    console.log("Verified street LOD", assets);
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
