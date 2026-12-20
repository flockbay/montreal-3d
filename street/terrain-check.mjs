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
  for (const suffix of ["", "-Street"]) {
    const file = homedir() + "/Downloads/Montreal3D-Terrain" + suffix + ".html";
    await page.goto(pathToFileURL(file).href);
    const count = Number((await page.textContent("#count")).split("/").at(-1));
    if (!suffix) assert.equal(count, 10);
    else assert.ok(count > 4);
    const seen = new Set();
    for (let i = 0; i < count; i++) {
      const address = await page.textContent("#address");
      assert.ok(!seen.has(address));
      seen.add(address);
      await page.click("#switch button:first-child");
      assert.equal(await page.textContent("#label"), "Flat ground");
      await page.click("#switch button:last-child");
      assert.equal(await page.textContent("#label"), "Terrain fit");
      const hidden = address.startsWith("7391");
      assert.equal(await page.isVisible("#overlay"), !hidden);
      if (!hidden) {
        await page.click("#overlay");
        const rises = Number(
          (await page.textContent("#note")).match(/(\d+) rises/)[1],
        );
        assert.equal(await page.locator("#trace polyline").count(), rises + 1);
        await page.click("#overlay");
      }
      await page.click("#other");
      assert.match(await page.textContent("#angle"), /2 \/ /);
      await page.click("#next");
    }
    console.log(count, "entrances checked in", file);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
