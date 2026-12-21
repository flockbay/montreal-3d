// Check both models from one viewpoint, then visit the complete public route.
const { chromium } = require("playwright");
const { gunzipSync } = require("node:zlib");
const { readFileSync } = require("node:fs");
const assert = require("node:assert/strict");
const drawings = [
  ...new Map(
    JSON.parse(gunzipSync(readFileSync("public/district/facades.bin"))).map(
      (d) => [d.name, d],
    ),
  ).values(),
];
const base = process.argv[2];
async function tour(browser, width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: width === 390,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto(base + "/villeray.html?facades=1");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const next = button("Next façade");
  const label = page.getByTitle("Recenter on this façade");
  const marker = page.locator('[aria-label="Jump on neighbourhood map"] div');
  const ready = () =>
    page.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r)),
        ),
    );
  await next.waitFor();
  for (const [i, d] of drawings.entries()) {
    assert.equal(await label.locator("b").textContent(), d.name);
    assert.equal(
      new URL(page.url()).searchParams.get("facades"),
      String(i + 1),
    );
    await ready();
    if (i === 0 || d.projection || d.name.startsWith("7465")) {
      const position = await marker.getAttribute("style");
      const clip = {
        x: Math.floor(width / 2) - 90,
        y: Math.floor(height / 2) - 90,
        width: 180,
        height: 180,
      };
      const before = await page.screenshot({ clip });
      await button("Base model").click();
      await ready();
      assert.equal(await marker.getAttribute("style"), position);
      assert.ok(!before.equals(await page.screenshot({ clip })), d.name);
      await button("City 360°").click();
      await ready();
      assert.equal(await marker.getAttribute("style"), position);
    }
    await next.click();
  }
  assert.equal(await label.locator("b").textContent(), drawings[0].name);
  await button("Exit façade study").click();
  await button("Fly").click();
  await button("Search addresses").click();
  await button("Explore " + drawings.length + " façades").click();
  await next.waitFor();
  assert.deepEqual(errors, []);
  await page.close();
  console.log(
    width + "px, " + drawings.length + " stops, camera and search passed",
  );
}
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ["--enable-gpu", "--use-gl=angle", "--use-angle=metal"],
  });
  try {
    await tour(browser, 390, 844);
    await tour(browser, 1440, 900);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
