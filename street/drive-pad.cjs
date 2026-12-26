// Plays with a made-up controller: connects in the middle, takes a car, drives, slides, looks around,
// changes the camera, pauses, loses the controller, gets out, runs, and takes another car. No real controller takes part.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const site = process.argv[2] || "http://127.0.0.1:3000";
const shots = process.argv[3];

/** Stands in for the browser's Gamepad API. */
function fake() {
  let pad = null;
  window.felt = [];
  navigator.getGamepads = () => [null, pad];
  // What a script does here counts as a gesture, where a controller's button does not.
  let touched = false;
  addEventListener("pointerdown", () => (touched = true), { capture: true });
  Object.defineProperty(navigator, "userActivation", {
    value: { get hasBeenActive() { return touched; } },
  });
  const tell = (name) => window.dispatchEvent(new Event(name));
  window.plugIn = (id, mapping = "standard") => {
    pad = {
      id,
      mapping,
      index: 1,
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false })),
      vibrationActuator: {
        playEffect: async (kind, how) => void window.felt.push([kind, how]),
        reset: async () => void window.felt.push(["reset"]),
      },
    };
    tell("gamepadconnected");
  };
  window.unplug = () => {
    pad = null;
    tell("gamepaddisconnected");
  };
  window.hold = (buttons = {}, axes = [0, 0, 0, 0]) => {
    pad.axes = axes;
    pad.buttons = pad.buttons.map((_, n) => {
      const value = buttons[n] ?? 0;
      return { value, pressed: value > 0.1 };
    });
  };
}

async function run(browser, name, id, view) {
  const context = await browser.newContext(view),
    page = await context.newPage(),
    faults = [];
  page.on("pageerror", (e) => faults.push(e.message));
  page.on("console", (m) => {
    if (/WebGL.*INVALID|LINK|SHADER/.test(m.text())) faults.push(m.text());
  });
  await page.addInitScript(fake);
  const hold = (...a) => page.evaluate((a) => window.hold(...a), a);
  // A controller is looked at once a frame, so a tap lasts a few of them on a slow machine too.
  const frames = () =>
    page.evaluate(
      () =>
        new Promise((done) => {
          let n = 4;
          const next = () => (n-- ? requestAnimationFrame(next) : done());
          next();
        }),
    );
  const tap = async (n) => {
    await hold({ [n]: 1 });
    await frames();
    await hold();
    await frames();
  };
  const place = () =>
    page.evaluate(() =>
      document.querySelector("canvas").dataset.center.split(",").map(Number),
    );
  const speed = async () =>
    parseInt(await page.getByLabel("Speed").textContent());
  let taken = 0;
  const shot = async () =>
    shots &&
    page.screenshot({ path: `${shots}-${name}-${++taken}.jpg`, type: "jpeg", quality: 85 });

  await page.goto(site + "/?at=165,530,60,-0.7,0.9");
  await page.waitForSelector("canvas[data-waiting=no]", { timeout: 60000 });
  await page.waitForTimeout(3000);
  // The view rests, so only the controller itself can wake it.
  await page.evaluate((id) => plugIn(id), id);
  await tap(3);
  await page.getByLabel("Speed").waitFor({ timeout: 60000 });
  await page.waitForTimeout(1500);
  await shot();
  assert.ok(await page.getByText("to hear the car").isVisible(), "tells how to get sound");
  const start = await place();
  await hold({ 7: 0.45 });
  await page.waitForTimeout(1800);
  const gentle = await speed();
  await hold({ 7: 1 });
  await page.waitForTimeout(1400);
  const fast = await speed();
  assert.ok(gentle > 4 && fast > gentle + 5, `${gentle}, then ${fast} km/h`);
  await hold({ 0: 1, 7: 0.3 }, [-1, 0, 0, 0]);
  await page.waitForTimeout(700);
  await shot();
  await hold({ 6: 1 });
  await page.waitForTimeout(1200);
  const felt = await page.evaluate(() => felt.filter(([k]) => k === "dual-rumble"));
  assert.ok(felt.length > 0, "the slide is felt");
  const end = await place();
  assert.ok(Math.hypot(end[0] - start[0], end[1] - start[1]) > 5);

  await hold();
  // The camera only turns by itself while the car moves.
  let before = NaN;
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(3000);
    const now = (await place())[2];
    if ((await speed()) === 0 && Math.abs(now - before) < 0.01) break;
    before = now;
  }
  await hold({}, [0, 0, 1, 0]);
  await page.waitForTimeout(700);
  await shot();
  assert.ok(Math.abs((await place())[2] - before) > 0.8, "looks around");
  await hold();
  await page.waitForTimeout(1500);
  const put = (await place())[2];
  await page.waitForTimeout(2500);
  assert.ok(Math.abs((await place())[2] - put) < 0.02, "stays while the car stands");
  await tap(5);
  await page.waitForTimeout(500);
  await shot();
  await tap(5);
  await page.waitForTimeout(500);
  await shot();
  await tap(5);

  await tap(9);
  await page.getByRole("dialog", { name: "Paused" }).waitFor();
  const pace = (name) => page.getByRole("button", { name, exact: true });
  await tap(14);
  await pace("Slow").and(page.locator("[aria-pressed=true]")).waitFor();
  await tap(15);
  await tap(15);
  await pace("Fast").and(page.locator("[aria-pressed=true]")).waitFor();
  await tap(13);
  await page.getByRole("switch", { name: "Invert up and down", checked: true }).waitFor();
  await shot();
  assert.equal(
    await page.evaluate(() => localStorage.getItem("gaze")),
    '{"speed":"fast","flipped":true}',
  );
  await pace("Normal").click();
  await page.getByRole("switch", { name: "Invert up and down" }).click();
  await page.waitForTimeout(1500);
  const frozen = await place();
  await page.waitForTimeout(600);
  assert.deepEqual(await place(), frozen, "stands still");
  await tap(0);
  await page.getByRole("dialog", { name: "Paused" }).waitFor({ state: "detached" });
  await page.evaluate(() => unplug());
  await page.getByRole("dialog", { name: "Paused" }).waitFor();
  await page.getByRole("button", { name: "Drive on" }).click();
  assert.ok(await page.getByText("to hear the car").isHidden(), "the click brought sound");

  await page.evaluate((id) => plugIn(id), id);
  await tap(3);
  await page.getByText("Left stick to walk and run").waitFor();
  await page.getByText(/Get in$/).last().waitFor();
  await shot();
  const [x, z] = await place();
  // Towards the camera, because the car stands on the other side.
  await hold({}, [0, 1, 0, 0]);
  await page.waitForTimeout(1200);
  await shot();
  const [u, v] = await place();
  const jogged = Math.hypot(u - x, v - z);
  assert.ok(jogged > 1.5, `jogs ${jogged} m`);
  await hold();
  await page.waitForTimeout(400);
  const faced = (await place())[2];
  await hold({}, [0, 0, 0.6, 0]);
  await page.waitForTimeout(900);
  await hold();
  const turned = (await place())[2];
  assert.ok(Math.abs(turned - faced) > 0.3, `turned from ${faced} to ${turned}`);
  await hold({ 0: 1 }, [0, -1, 0, 0]);
  await page.waitForTimeout(600);
  await shot();
  await tap(2);
  await tap(9);
  await page.getByRole("dialog", { name: "Paused" }).waitFor();
  // Phones have no room for the list of keys.
  if (name === "desk") await page.getByText("Get into a car").waitFor();
  await shot();
  await tap(0);
  await page.getByRole("dialog", { name: "Paused" }).waitFor({ state: "detached" });
  // Runs along the street until some car is at hand, and takes it.
  const offered = page.getByText(/Get in$/).last();
  for (let i = 0; i < 24 && !(await offered.isVisible()); i++) {
    await hold({}, [i % 6 < 3 ? 1 : 0, i % 6 < 3 ? 0 : 1, 0, 0]);
    await page.waitForTimeout(500);
    await hold();
    await page.waitForTimeout(300);
  }
  await tap(3);
  await page.getByLabel("Speed").waitFor({ timeout: 20000 });
  await page.waitForTimeout(1500);
  await shot();
  assert.deepEqual(faults, []);
  console.log(name, "drives at", gentle, "and", fast, "km/h with", id);
  await context.close();
}
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ["--use-angle=metal", "--enable-gpu"],
  });
  await run(
    browser,
    "desk",
    "DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)",
    { viewport: { width: 1280, height: 800 } },
  );
  await run(browser, "phone", "Xbox Wireless Controller Extended Gamepad", {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
