import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import { pathToFileURL } from "node:url";
import { homedir } from "node:os";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--enable-gpu", "--use-gl=angle", "--use-angle=metal"],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const report = pathToFileURL(
    homedir() + "/Downloads/Montreal3D-Inspection.html",
  );
  await page.goto(report.href);
  await page.locator("#address").selectOption("6");
  await page.click("#held");
  assert.equal(await page.locator("#frames img").count(), 4);
  const href = await page.locator("#orbit").getAttribute("href");
  await page.goto(new URL(href, report).href);
  assert.deepEqual(errors, []);
  assert.match(await page.textContent("#address"), /7411/);
  for (let i = 0; i < 10; i++) {
    for (const button of await page.locator("#switch button").all()) {
      await button.click();
      assert.equal(await button.getAttribute("aria-pressed"), "true");
    }
    await page.click("#other");
    assert.match(await page.textContent("#angle"), /2 \/ 2/);
    await page.click("#next");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
