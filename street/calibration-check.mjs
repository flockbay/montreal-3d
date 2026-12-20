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
    pathToFileURL(homedir() + "/Downloads/Montreal3D-Calibration.html").href,
  );
  assert.deepEqual(errors, []);
  const n = await page.locator("#jump option").count();
  assert.ok(n >= 2);
  for (let j = 0; j < n; j++) {
    await page.selectOption("#jump", String(j));
    assert.match(await page.textContent("#angle"), /Check view/);
    const overlays = new Set();
    for (const [index, text] of [
      "Before",
      "Camera",
      "Camera + depth",
    ].entries()) {
      const button = page.locator("#switch button").nth(index);
      assert.equal(await button.textContent(), text);
      await button.click();
      assert.equal(await button.getAttribute("aria-pressed"), "true");
      assert.ok(await page.isVisible("#trace"));
      overlays.add(
        await page.locator("#trace polyline").first().getAttribute("points"),
      );
    }
    assert.equal(overlays.size, 3);
    await page.click("#overlay");
    assert.ok(await page.isHidden("#trace"));
    await page.click("#overlay");
    await page.click("#other");
    assert.match(await page.textContent("#angle"), /Fit view/);
  }
  assert.deepEqual(errors, []);
  console.log(n, "addresses checked in three modes");
} finally {
  await browser.close();
}
