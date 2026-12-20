import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { homedir } from "node:os";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--enable-gpu", "--use-gl=angle", "--use-angle=metal"],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(
    pathToFileURL(homedir() + "/Downloads/Montreal3D-Planes.html").href,
  );
  assert.deepEqual(errors, []);
  const n = await page.locator("#jump option").count();
  assert.ok(n >= 2);
  for (let i = 0; i < n; i++) {
    await page.selectOption("#jump", String(i));
    assert.match(await page.textContent("#angle"), /Reference/);
    const controls = page.locator("#switch button:visible");
    const modes = await controls.allTextContents();
    assert.equal(modes[0], "Before");
    assert.ok(modes.includes("Checked") || modes.includes("Trial"));
    if (i === 0) assert.deepEqual(modes, ["Before", "Checked"]);
    if (i === 1) assert.deepEqual(modes, ["Before", "Trial"]);
    await page.click("#overlay");
    const projections = new Set();
    for (const button of await controls.all()) {
      await button.click();
      const points = await page
        .locator("#trace polyline")
        .evaluateAll((all) =>
          all.map((el) => el.getAttribute("points")).join("|"),
        );
      assert.ok(points);
      projections.add(points);
      assert.ok(await page.textContent("#note"));
    }
    assert.equal(projections.size, modes.length);
    await page.click("#overlay");
    await page.click("#other");
    assert.doesNotMatch(await page.textContent("#angle"), /Reference/);
    assert.ok(
      await page.locator("img").evaluate(async (el) => {
        await el.decode();
        return el.naturalWidth > 0;
      }),
    );
  }
  assert.deepEqual(errors, []);
  console.log(n, "addresses checked with all available modes");
} finally {
  await browser.close();
}
