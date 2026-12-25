// Takes a parked car, drives off, brakes and gets out, with keys and with thumbs.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const site = process.argv[2] || "http://127.0.0.1:3000";

async function run(browser, touch) {
  const context = await browser.newContext(
    touch
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
      : { viewport: { width: 1280, height: 800 } },
  );
  const page = await context.newPage(),
    faults = [];
  page.on("pageerror", (e) => faults.push(e.message));
  page.on("console", (m) => {
    if (/WebGL.*INVALID/.test(m.text())) faults.push(m.text());
  });
  const place = () =>
    page.evaluate(() =>
      document.querySelector("canvas").dataset.center.split(",").map(Number),
    );
  await page.goto(site + "/?at=165,530,60,-0.7,0.9");
  await page.waitForSelector("canvas[data-waiting=no]", { timeout: 60000 });
  await page.getByRole("button", { name: "Drive", exact: true }).click();
  await page.getByLabel("Speed").waitFor();
  await page.waitForTimeout(800);
  const [x, z] = await place();
  if (touch) {
    const box = await page.getByLabel("Accelerate").boundingBox();
    const tap = await context.newCDPSession(page);
    const touchPoints = [{ x: box.x + 30, y: box.y + 30 }];
    await tap.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints });
    await page.waitForTimeout(1500);
    await tap.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else {
    await page.keyboard.down("w");
    await page.waitForTimeout(1500);
    await page.keyboard.up("w");
  }
  const speed = parseInt(await page.getByLabel("Speed").textContent());
  assert.ok(speed > 10, `drives at ${speed} km/h`);
  const [u, v] = await place();
  assert.ok(Math.hypot(u - x, v - z) > 3, "moves along");
  await page.getByRole("button", { name: "Get out" }).click();
  await page.getByRole("button", { name: "Drive", exact: true }).waitFor();
  assert.deepEqual(faults, []);
  console.log(touch ? "Thumbs" : "Keys", "drive at", speed, "km/h");
  await context.close();
}
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ["--use-angle=metal", "--enable-gpu"],
  });
  await Promise.all([run(browser, false), run(browser, true)]);
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
