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
    pathToFileURL(homedir() + "/Downloads/Montreal3D-Access.html").href,
  );
  const count = await page.locator("#jump option").count();
  assert.ok(count >= 21);
  const seen = new Set();
  let fourth = 0;
  for (let i = 0; i < count; i++) {
    await page.selectOption("#jump", String(i));
    const address = await page.textContent("#address");
    assert.ok(!seen.has(address));
    seen.add(address);
    await page.click("#switch button:first-child");
    assert.equal(await page.textContent("#label"), "Before");
    await page.click("#switch button:last-child");
    assert.notEqual(await page.textContent("#label"), "Before");
    await page.click("#overlay");
    const cameras = Number(
      (await page.textContent("#angle")).split("/").at(-1),
    );
    assert.ok(cameras >= 2);
    for (let j = 1; j < cameras; j++) {
      await page.click("#other");
      assert.ok((await page.locator("#trace polyline").count()) >= 2);
    }
    if (cameras === 4) {
      assert.match(await page.textContent("#angle"), /Fourth view/);
      fourth++;
    }
    await page.click("#overlay");
  }
  assert.ok(fourth >= 11);
  assert.deepEqual(errors, []);
  console.log(count, "addresses checked,", fourth, "with fourth views");
} finally {
  await browser.close();
}
