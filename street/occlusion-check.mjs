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
    pathToFileURL(homedir() + "/Downloads/Montreal3D-Occlusion.html").href,
  );
  assert.equal(await page.locator("#jump option").count(), 32);
  assert.equal(await page.locator("#jump optgroup").count(), 2);
  const seen = new Set();
  let previews = 0,
    joined = 0;
  for (let i = 0; i < 32; i++) {
    await page.selectOption("#jump", String(i));
    const name = await page.textContent("#address");
    assert.ok(!seen.has(name));
    seen.add(name);
    const preview = await page.isVisible("#switch");
    if (preview) {
      previews++;
      await page.click("#switch button:first-child");
      assert.equal(await page.textContent("#label"), "Before");
      await page.click("#switch button:last-child");
      await page.click("#overlay");
    } else assert.match(await page.textContent("#label"), /Unchanged/);
    const n = Number((await page.textContent("#angle")).split("/").at(-1));
    const cameras = new Set();
    for (let j = 0; j < n; j++) {
      if (j) await page.click("#other");
      const camera = await page.getAttribute("#credit", "href");
      if (await page.isVisible("#credit2")) {
        joined++;
        assert.match(await page.textContent("#angle"), /joined/);
        assert.notEqual(camera, await page.getAttribute("#credit2", "href"));
        assert.ok(await page.isHidden("#overlay"));
      } else {
        assert.ok(!cameras.has(camera));
        cameras.add(camera);
        if (preview)
          assert.ok((await page.locator("#trace polyline").count()) >= 2);
      }
    }
    assert.match(await page.textContent("#angle"), /Check view/);
    if (preview) await page.click("#overlay");
  }
  assert.equal(previews, 7);
  assert.ok(joined >= 2);
  assert.deepEqual(errors, []);
  console.log(
    seen.size,
    "addresses,",
    previews,
    "stair previews,",
    joined,
    "split views",
  );
} finally {
  await browser.close();
}
