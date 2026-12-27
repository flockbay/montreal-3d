// Takes a parked car, drives off, brakes and gets out, with keys and with thumbs.
const assert = require("node:assert/strict");
const { open } = require("./browser.cjs");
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
  const requests = [];
  page.on("request", (req) => requests.push(new URL(req.url()).pathname));
  await page.addInitScript(() => localStorage.setItem("montreal3d.language", "en"));
  await page.goto(site + "/?at=165,530,60,-0.7,0.9");
  await page.waitForSelector("canvas[data-waiting=no]", { timeout: 60000 });
  const models = requests.filter((path) => /^\/cars\/models(-phone)?\.bin$/.test(path));
  assert.deepEqual(models, [touch ? "/cars/models-phone.bin" : "/cars/models.bin"]);
  assert.ok(requests.indexOf(models[0]) < requests.indexOf("/signs/wayside.bin"), "car shapes load before street furniture");
  await page.getByRole("button", { name: "Drive", exact: true }).click();
  await page.getByLabel("Speed").waitFor();
  await page.waitForTimeout(800);
  const [x, z, yaw] = await place();
  // A finger or the mouse on the picture turns the camera, which then stays while the car stands.
  if (touch) {
    const finger = await context.newCDPSession(page);
    const at = (x) => [{ x, y: 300 }];
    await finger.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(100) });
    for (let to = 120; to <= 300; to += 20)
      await finger.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(to) });
    await finger.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else {
    await page.mouse.move(400, 300);
    await page.mouse.down();
    await page.mouse.move(600, 300, { steps: 10 });
    await page.mouse.up();
  }
  await page.waitForTimeout(700);
  const put = (await place())[2];
  assert.ok(Math.abs(put - yaw) > 0.7 && Math.abs(put - yaw) < 1.3, `turned by ${put - yaw}`);
  await page.waitForTimeout(3000);
  assert.ok(Math.abs((await place())[2] - put) < 0.02, "stays");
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
  // On foot beside the car, which takes one back in.
  await page.getByText(/Get in$/).filter({ visible: true }).waitFor();
  await page.getByLabel("Speed").waitFor({ state: "detached" });
  assert.deepEqual(faults, []);
  console.log(touch ? "Thumbs" : "Keys", "drive at", speed, "km/h");
  await context.close();
}
(async () => {
  const browser = await open();
  await Promise.all([run(browser, false), run(browser, true)]);
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
