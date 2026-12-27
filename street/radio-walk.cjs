// Turns the knob of the radio in a real browser: node radio-walk.cjs <site> <pictures> [desk] [keys] [touch] [stations]
// "stations" plays every station in Chrome and in WebKit, and says how far each one came.
const assert = require("node:assert/strict");
const { chromium, webkit } = require("playwright");
const { graphics } = require("./browser.cjs");
const [, , site = "http://127.0.0.1:3000", shots, ...only] = process.argv;
const wanted = (name) => !only.length || only.includes(name);

/** Stands in for a controller. */
function fake() {
  let pad = null;
  navigator.getGamepads = () => [pad];
  window.plugIn = (id) => {
    const buttons = Array.from({ length: 18 }, () => ({ value: 0, pressed: false }));
    pad = { id, mapping: "standard", index: 0, connected: true, axes: [0, 0, 0, 0], buttons };
    window.dispatchEvent(new Event("gamepadconnected"));
  };
  window.hold = (buttons = {}, axes = [0, 0, 0, 0]) => {
    pad.axes = axes;
    pad.buttons = pad.buttons.map((_, n) => ({ value: buttons[n] ?? 0, pressed: Boolean(buttons[n]) }));
  };
}
/** Remembers every audio element that is played, which the page keeps to itself. */
function listen() {
  window.sets = [];
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    window.sets.push(this);
    return play.call(this);
  };
}
const heard = (page) =>
  page.evaluate(() => {
    const a = window.sets.at(-1);
    return a && { src: a.src, time: a.currentTime, paused: a.paused, volume: a.volume };
  });
async function open(browser, view, ...scripts) {
  const context = await browser.newContext(view),
    page = await context.newPage();
  page.faults = [];
  page.asked = [];
  page.on("pageerror", (e) => page.faults.push(e.message));
  page.on("request", (r) => page.asked.push(r.url()));
  await page.addInitScript(listen);
  for (const script of scripts) await page.addInitScript(script);
  await page.addInitScript(() => localStorage.setItem("montreal3d.language", "en"));
  await page.goto(site + "/");
  await page.locator('[data-start="drive"]').click({ timeout: 120000 });
  await page.waitForSelector("canvas[data-waiting=no]", { timeout: 60000 });
  await page.getByLabel("Speed").waitFor({ timeout: 60000 });
  await page.waitForTimeout(2500);
  assert.ok(!page.asked.some((u) => /\/radio\/|streamtheworld|triton/.test(u)), "no radio before it is asked for");
  page.shot = (name) =>
    shots && page.screenshot({ path: `${shots}-${name}.jpg`, type: "jpeg", quality: 88 });
  page.row = page.getByRole("group", { name: "Radio" });
  page.middle = () => page.row.locator("[data-middle=true]").getAttribute("aria-label");
  page.plays = async (long = 14000) => {
    await page.waitForFunction(() => window.sets.at(-1)?.currentTime > 1.5, null, { timeout: long });
    return heard(page);
  };
  return page;
}
const desk = { viewport: { width: 1280, height: 800 } };

async function pad(browser) {
  const page = await open(browser, desk, fake);
  await page.mouse.click(640, 300);
  await page.evaluate(() => plugIn("DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)"));
  const hold = async (buttons, axes) => {
    await page.evaluate((a) => hold(...a), [buttons ?? {}, axes ?? [0, 0, 0, 0]]);
    await page.waitForTimeout(160);
  };
  const place = () =>
    page.evaluate(() => document.querySelector("canvas").dataset.center.split(",").map(Number));
  await hold({ 7: 1 });
  await page.waitForTimeout(1500);
  const straight = (await place())[2];
  await hold({ 7: 1, 14: 1 });
  await page.row.locator("[data-middle=true]").waitFor();
  const first = await page.middle();
  await page.waitForTimeout(400);
  assert.ok(Math.abs((await place())[2] - straight) < 0.15, "the arrow does not steer");
  await hold({ 7: 1, 14: 1, 5: 1 });
  await hold({ 7: 1, 14: 1 });
  assert.notEqual(await page.middle(), first);
  await hold({ 7: 1, 14: 1, 4: 1 });
  await hold({ 7: 1, 14: 1 });
  assert.equal(await page.middle(), first);
  await hold({ 7: 1, 14: 1 }, [0, 0, 1, 0]);
  await hold({ 7: 1, 14: 1 });
  const chosen = await page.middle();
  assert.notEqual(chosen, first, "the right stick steps too");
  await page.waitForTimeout(300);
  await page.shot("pad-open");
  await hold({ 7: 0.4 });
  await page.waitForTimeout(400);
  console.log("pad", chosen, await page.plays());
  await page.shot("pad-label");
  await hold({ 14: 1 });
  await page.waitForTimeout(700);
  await page.shot("pad-playing");
  await hold({ 14: 1, 0: 1 });
  await hold({ 14: 1 });
  await page.row.getByText("Radio off").waitFor();
  await page.shot("pad-off");
  await hold();
  await page.waitForTimeout(500);
  assert.ok((await heard(page)).paused);
  for (let n = 0; n < 2; n++) {
    await hold({ 14: 1 });
    await hold();
  }
  await page.plays();
  await hold({ 9: 1 });
  await hold();
  await page.waitForTimeout(500);
  await page.shot("pad-pause");
  assert.ok((await heard(page)).paused, "silent while paused");
  await hold({ 9: 1 });
  await hold();
  await page.plays();
  await hold({ 3: 1 });
  await hold();
  await page.waitForTimeout(700);
  assert.ok((await heard(page)).paused, "silent out of the car");
  assert.deepEqual(page.faults, []);
  await page.context().close();
}

async function keys(browser) {
  const page = await open(browser, desk);
  await page.keyboard.down("w");
  await page.waitForTimeout(1200);
  await page.keyboard.down("q");
  await page.row.locator("[data-middle=true]").waitFor();
  const first = await page.middle();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.mouse.move(640, 500);
  await page.mouse.wheel(0, 100);
  await page.waitForTimeout(250);
  const third = await page.middle();
  assert.notEqual(third, first);
  await page.shot("keys-open");
  await page.keyboard.up("q");
  await page.keyboard.up("w");
  console.log("keys", third, await page.plays());
  await page.keyboard.press("n");
  await page.waitForTimeout(500);
  assert.ok((await heard(page)).paused, "silent with the sound off");
  await page.keyboard.press("n");
  await page.plays();
  await page.getByRole("button", { name: "Map", exact: true }).click();
  await page.waitForFunction(() => window.sets.at(-1).paused, null, { timeout: 8000 });
  // The next visit begins with the station that was left on, once the page is touched.
  await page.reload();
  await page.getByLabel("Speed").waitFor({ timeout: 60000 });
  await page.waitForTimeout(3000);
  await page.mouse.click(640, 300);
  console.log("again", await page.plays(20000));
  // A dead stream says so and stops nothing.
  await page.route(/streamtheworld|radioca|statsradio|leclerc/, (r) => r.abort());
  await page.keyboard.down("q");
  await page.waitForTimeout(400);
  await page.keyboard.press("ArrowRight");
  await page.row.getByText("No signal").waitFor({ timeout: 40000 });
  await page.shot("keys-dead");
  await page.keyboard.up("q");
  assert.deepEqual(page.faults, []);
  await page.context().close();
}

async function touch(browser) {
  const page = await open(browser, {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });
  await page.shot("touch-before");
  await page.getByRole("button", { name: "Radio", exact: true }).tap();
  await page.row.locator("[data-middle=true]").waitFor();
  await page.waitForTimeout(500);
  await page.shot("touch-open");
  await page.row.getByRole("button", { name: /98\.5/ }).tap();
  console.log("touch", await page.middle(), await page.plays());
  await page.shot("touch-playing");
  await page.waitForTimeout(3000);
  await page.shot("touch-label");
  assert.equal(await page.row.locator("[data-middle=true]").count(), 0, "it closes by itself");
  assert.deepEqual(page.faults, []);
  await page.context().close();
}

async function every(browser, name) {
  const { stations } = await import("./app/villeray/driving/radio/stations.ts");
  const page = await (await browser.newContext()).newPage();
  await page.goto(site + "/licenses.txt");
  for (const { id, streams } of stations)
    for (const src of streams)
      console.log(
        name,
        id,
        await page.evaluate(
          (src) =>
            new Promise((done) => {
              const a = new Audio(src),
                began = performance.now();
              const say = (what) => {
                a.pause();
                a.removeAttribute("src");
                a.load();
                done(what);
              };
              const slow = setTimeout(() => say("FAILS: no sound in 15 s"), 15000);
              a.onerror = () => a.src && (clearTimeout(slow), done("FAILS: " + a.error?.message));
              a.ontimeupdate = () => {
                if (a.currentTime < 2) return;
                clearTimeout(slow);
                a.ontimeupdate = a.onerror = null;
                say(`plays, at ${a.currentTime.toFixed(1)} s after ${((performance.now() - began) / 1000).toFixed(1)} s`);
              };
              a.play().catch((e) => e.name !== "AbortError" && (clearTimeout(slow), done("FAILS: " + e.name)));
            }),
          src,
        ),
        src.split("/").slice(2).join("/"),
      );
  await page.context().close();
}

(async () => {
  // Playwright's own Chromium cannot decode AAC. The Chrome that people use can.
  const args = [...graphics, "--mute-audio"];
  const browser = await chromium.launch({ channel: "chrome", args });
  if (wanted("desk")) await pad(browser);
  if (wanted("keys")) await keys(browser);
  if (wanted("touch")) await touch(browser);
  if (only.includes("stations")) {
    const free = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"], channel: "chrome" });
    await every(free, "chrome");
    await free.close();
    const safari = await webkit.launch();
    await every(safari, "webkit");
    await safari.close();
  }
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
