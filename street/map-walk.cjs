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
      viewport: { width: 1024, height: 800 },
      hasTouch: true,
    });
    const errors = [],
      surveys = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      if (r.url().includes("/blocks/survey-")) surveys.push(r.url());
    });
    await page.goto(base + "/villeray.html#overview");
    const canvas = page.locator('canvas[aria-label="Villeray 3D map"]');
    await page.getByText("Building Villeray…").waitFor({ state: "hidden" });
    assert.equal(await page.title(), "Montréal 3D · Villeray");
    assert.equal(
      await page.getByRole("heading", { level: 1 }).textContent(),
      "Montréal 3D",
    );
    await page.getByText("Villeray", { exact: true }).first().waitFor();
    const marker = page.locator('[aria-label="Jump on neighbourhood map"] div');
    const position = () =>
      marker.evaluate((e) => [
        parseFloat(e.style.left),
        parseFloat(e.style.top),
        e.style.transform,
      ]);
    const pause = () => page.waitForTimeout(480);
    const from = await position();
    await page.mouse.move(510, 400);
    await page.mouse.down();
    await page.mouse.move(460, 410, { steps: 5 });
    await page.mouse.up();
    await pause();
    const to = await position();
    assert.ok(to[0] > from[0]);
    assert.equal(to[2], from[2]);
    assert.equal(surveys.length, 2);
    const range = () => canvas.evaluate((el) => Number(el.dataset.range));
    const wide = await range();
    await page.mouse.move(605, 460);
    await page.mouse.wheel(0, -120);
    await pause();
    assert.ok((await range()) < wide * 0.8);
    const d = await range();
    await page.mouse.dblclick(460, 395);
    await pause();
    assert.ok((await range()) < d * 0.7);
    await page.mouse.move(500, 460);
    await page.mouse.down({ button: "right" });
    await page.mouse.move(570, 380, { steps: 4 });
    await page.mouse.up({ button: "right" });
    await pause();
    assert.notEqual((await position())[2], to[2]);
    await page.getByRole("button", { name: "Reset north" }).click();
    await pause();
    assert.equal((await position())[2], from[2]);
    const session = await page.context().newCDPSession(page);
    const send = (type, xy) =>
      session.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: xy.map(([x, y], id) => ({ x, y, id })),
      });
    const start = await position();
    await send("touchStart", [[520, 405]]);
    await send("touchMove", [[460, 405]]);
    await send("touchEnd", []);
    await pause();
    assert.ok((await position())[0] > start[0]);
    const before = await range();
    await send("touchStart", [
      [420, 400],
      [580, 400],
    ]);
    await send("touchMove", [
      [360, 400],
      [640, 400],
    ]);
    await send("touchEnd", []);
    await pause();
    assert.ok((await range()) < before * 0.7);
    await page.getByRole("button", { name: "Search addresses" }).click();
    await page.getByRole("button", { name: "Filmed block", exact: true }).click();
    await pause();
    await page.getByRole("button", { name: "Whole neighbourhood" }).click();
    await pause();
    await page.setViewportSize({ width: 390, height: 844 });
    await pause();
    const overhead = page.getByRole("button", { name: "Tilt to 3D" });
    const oblique = page.getByRole("button", { name: "View from above" });
    if (await oblique.isVisible()) await oblique.click();
    await overhead.waitFor();
    const focus = await position(),
      distance = await range();
    const swipe = async (start, dy) => {
      await send("touchStart", [
        [107, start],
        [257, start + 16],
      ]);
      // One finger may cross the movement threshold before the other.
      await send("touchMove", [
        [107, start + 9 * Math.sign(dy)],
        [257, start + 16],
      ]);
      await page.waitForTimeout(80);
      for (let i = 1; i <= 6; i++) {
        const y = start + (i * dy) / 6;
        await send("touchMove", [
          [107 + i, y],
          [257 - i, y + 16 + i],
        ]);
      }
      await send("touchEnd", []);
      await pause();
    };
    await swipe(480, -120);
    assert.ok(await oblique.isVisible(), "two fingers up should tilt the map");
    assert.deepEqual(
      await position(),
      focus,
      "tilt should preserve the center and compass",
    );
    assert.equal(await range(), distance);
    await swipe(350, 170);
    assert.ok(
      await overhead.isVisible(),
      "two fingers down should return to overhead",
    );
    assert.deepEqual(await position(), focus);
    assert.equal(await range(), distance);
    await send("touchStart", [
      [110, 400],
      [270, 400],
    ]);
    await send("touchMove", [
      [110, 353],
      [270, 447],
    ]);
    await send("touchEnd", []);
    await pause();
    assert.notEqual(
      (await position())[2],
      focus[2],
      "twist still rotates after tilting",
    );
    assert.ok(await overhead.isVisible());
    assert.equal(surveys.length, 2);
    assert.deepEqual(errors, []);
    console.log(
      "Mouse and touch pan, two-finger tilt, twist, pinch, wheel, double-click, rotation, north reset and resident rows passed",
    );
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
