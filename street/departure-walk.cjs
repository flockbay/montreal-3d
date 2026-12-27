// Check the overhead map both from a shared view and from the opening menu.
const assert = require("node:assert/strict");
const { open } = require("./browser.cjs");
const base = process.argv[2];

async function check(browser, mobile) {
  const page = await browser.newPage(mobile
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
    : { viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto(base + (mobile ? "/?lang=en" : "/?at=165,530,700,-0.4,0.8"));
  if (mobile) await button("Fly over").tap();
  const drive = button(mobile ? "Drive" : "Conduire");
  await drive.waitFor();
  const canvas = page.locator("canvas[data-range]");
  const center = async () => (await canvas.getAttribute("data-center")).split(",").map(Number);
  const range = async () => Number(await canvas.getAttribute("data-range"));
  const pin = page.locator("[data-departure]");
  assert.ok(await pin.isVisible(), "the map marks the parked car");
  const press = async (fr, en) => {
    if (mobile) await button(en).tap();
    else await button(fr).click();
    await page.waitForTimeout(650);
  };
  const before = await center(), wide = await range();
  await press("Zoom avant", "Zoom in");
  assert.ok((await range()) < wide * 0.8);
  await press("Zoom arrière", "Zoom out");
  assert.ok(Math.abs((await range()) - wide) < 1);
  await press("Tourner à gauche", "Rotate left");
  assert.ok(Math.abs((await center())[2] - before[2]) > 0.35);
  await press("Tourner à droite", "Rotate right");
  assert.deepEqual(await center(), before);
  await page.mouse.move(220, 400);
  await page.mouse.down();
  await page.mouse.move(95, 350, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(600);
  const start = await pin.getAttribute("data-departure");
  assert.ok(await pin.isVisible() && start);
  await drive.click();
  await page.getByLabel(mobile ? "Speed" : "Vitesse").waitFor();
  assert.equal(await canvas.getAttribute("data-start"), start, "Drive takes the marked car");
  assert.ok(await pin.isHidden());
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  const browser = await open();
  try {
    await check(browser, false);
    await check(browser, true);
    console.log("Direct and menu map controls and Drive destinations passed");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
