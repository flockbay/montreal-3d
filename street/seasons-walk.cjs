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
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.goto(base + "/?q=pique+nique+jarry&view=street&season=autumn", {
      waitUntil: "networkidle",
    });
    await page
      .getByRole("button", { name: "Forward", exact: true })
      .waitFor({ timeout: 15000 });
    await page.goto(base + "/?tree=134,636&season=autumn", {
      waitUntil: "networkidle",
    });
    const picker = page.getByRole("combobox", { name: "Season" });
    await page.locator("canvas[data-range]").waitFor();
    await page.getByText("Building Villeray…").waitFor({ state: "hidden" });
    assert.equal(await picker.inputValue({ timeout: 4000 }), "autumn");
    const canvas = page.locator("canvas[data-range]");
    const range = await canvas.getAttribute("data-range");
    const shots = new Set();
    for (const season of ["autumn", "winter", "spring", "summer"]) {
      await picker.selectOption(season);
      await page.waitForTimeout(350);
      const url = new URL(page.url());
      assert.equal(url.searchParams.get("season") ?? "summer", season);
      assert.equal(url.searchParams.get("tree"), "134,636");
      assert.equal(await canvas.getAttribute("data-range"), range);
      assert.match(await page.locator("body").innerText(), /Acer saccharinum/);
      shots.add(
        (
          await page.screenshot({
            clip: { x: 10, y: 180, width: 365, height: 198 },
          })
        ).toString("base64"),
      );
    }
    assert.equal(shots.size, 4);
    for (const width of [320, 375, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 820 });
      const title = await page
        .getByRole("heading", { name: "Montréal 3D" })
        .boundingBox();
      const search = await page
        .getByRole("button", { name: "Search addresses" })
        .boundingBox();
      assert.ok(title.x + title.width < search.x, width + "px toolbar overlap");
    }
    await page.setViewportSize({ width: 940, height: 820 });
    await page.goto(base + "/?season=winter", { waitUntil: "networkidle" });
    await page.locator("canvas[data-range]").waitFor();
    await page.getByText("Building Villeray…").waitFor({ state: "hidden" });
    const roof = await require("sharp")(
      await page.screenshot({
        clip: { x: 610, y: 451, width: 22, height: 15 },
      }),
    ).stats();
    assert.ok(
      roof.channels[2].mean > 155,
      "Snow cover on a flat roof at the map entry point",
    );
    const surveyed = await require("sharp")(
      await page.screenshot({
        clip: { x: 679, y: 658, width: 22, height: 13 },
      }),
    ).stats();
    assert.ok(
      surveyed.channels[2].mean > 155,
      "Snow cover on the detailed survey block",
    );
    await page.goto(base + "/?facades=1&season=unknown", {
      waitUntil: "networkidle",
    });
    await page.locator("canvas[data-range]").waitFor();
    await page.getByText("Building Villeray…").waitFor({ state: "hidden" });
    assert.equal(await picker.inputValue(), "summer");
    for (const width of [940, 1040, 1180]) {
      await page.setViewportSize({ width, height: 820 });
      const search = await page
        .getByRole("button", { name: "Search addresses" })
        .boundingBox();
      const next = await page
        .getByRole("button", { name: "Next façade" })
        .boundingBox();
      assert.ok(
        next.x + next.width < search.x || next.y > search.y + search.height,
        width + "px façade controls overlap",
      );
    }
    await picker.selectOption("winter");
    await page.getByRole("button", { name: "Next façade" }).click();
    assert.equal(new URL(page.url()).searchParams.get("season"), "winter");
    assert.deepEqual(errors, []);
    console.log(
      "Four seasons rendered in place, deep links, toolbar and façade navigation passed",
    );
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
