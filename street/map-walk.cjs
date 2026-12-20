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
    await page.getByRole("button", { name: "Drolet", exact: true }).click();
    await pause();
    await page.getByRole("button", { name: "Whole neighbourhood" }).click();
    await pause();
    assert.equal(surveys.length, 2);
    assert.deepEqual(errors, []);
    console.log(
      "Mouse and touch pan, pinch, wheel, double-click, rotation, north reset and resident rows passed",
    );
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
