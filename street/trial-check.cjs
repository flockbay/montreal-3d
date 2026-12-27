// Browser regression against a built district with the municipal trial installed.
const { chromium } = require("playwright");
const { graphics } = require("./browser.cjs");
const assert = require("node:assert/strict");
const { mkdirSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const sharp = require("sharp");

async function capture(page, out, name) {
  // The renderer batches geometry and light changes on the next frame.
  await page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      ),
  );
  const png = await page.screenshot({ path: join(out, name + ".png") });
  const { width, height } = page.viewportSize();
  return sharp(png)
    .extract({
      left: Math.floor(width * 0.21),
      top: Math.floor(height * 0.26),
      width: Math.floor(width * 0.58),
      height: Math.floor(height * 0.46),
    })
    .removeAlpha()
    .raw()
    .toBuffer();
}
async function check(browser, base, out, mobile) {
  const viewport = mobile
    ? { width: 390, height: 844 }
    : { width: 1280, height: 820 };
  const page = await browser.newPage({
    viewport,
    hasTouch: mobile,
    isMobile: mobile,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const t = Date.now();
  const prefix = mobile ? "mobile" : "desktop";
  try {
    const trial = await page.request.get(
      new URL("/district/trial.json", base).href,
    );
    assert.ok(trial.ok());
    const { examples } = await trial.json();
    await page.addInitScript(() => localStorage.setItem("montreal3d.language", "en"));
    await page.goto(new URL("/villeray.html?trial=1", base).href);
    await button("Next façade").waitFor();
    const readyMs = Date.now() - t;
    const changes = [];
    for (let i = 0; i < examples.length; i++) {
      const label = page.getByTitle("Recenter on this façade");
      assert.ok((await label.textContent()).includes(examples[i]));
      assert.equal(
        await button("City 360°").getAttribute("aria-pressed"),
        "true",
      );
      const reference = button("Photo");
      assert.equal(await reference.count(), 1);
      await reference.click();
      const photo = page.getByRole("img", {
        name: "Municipal view of " + examples[i],
      });
      await photo.waitFor({ timeout: 3500 });
      await photo.evaluate((img) => img.decode());
      assert.equal(
        new URL(await photo.getAttribute("src"), base).pathname,
        "/district/views/" + (i + 1) + ".webp",
      );
      const frame = await photo.boundingBox();
      assert.ok(
        frame &&
          frame.x >= 0 &&
          frame.y >= 0 &&
          frame.x + frame.width <= viewport.width &&
          frame.y + frame.height <= viewport.height,
      );
      if (!i)
        await page.screenshot({ path: join(out, prefix + "-reference.png") });
      await reference.click();
      await photo.waitFor({ state: "hidden" });
      const city = await capture(page, out, prefix + "-" + (i + 1) + "-city");
      await button("Base model").click();
      assert.equal(new URL(page.url()).searchParams.get("model"), "base");
      const basic = await capture(page, out, prefix + "-" + (i + 1) + "-base");
      const delta =
        city.reduce((n, v, j) => n + Number(Math.abs(v - basic[j]) > 10), 0) /
        city.length;
      changes.push(+delta.toFixed(3));
      await button("City 360°").click();
      await button("Next façade").click();
    }
    assert.equal(new URL(page.url()).searchParams.get("trial"), "1");
    await button("Previous façade").click();
    assert.equal(
      new URL(page.url()).searchParams.get("trial"),
      String(examples.length),
    );
    await button("Exit tour").click();
    await button("Map layers").click();
    await button("Resume façade study").click();
    await button("Next façade").waitFor();
    const session = await page.context().newCDPSession(page);
    await session.send("HeapProfiler.collectGarbage");
    const memory = await session.send("Runtime.getHeapUsage");
    const report = {
      prefix,
      readyMs,
      retainedMiB: Math.round(
        (memory.usedSize + memory.backingStorageSize) / 1048576,
      ),
      changes,
      errors,
      examples,
    };
    writeFileSync(join(out, prefix + ".json"), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
    assert.deepEqual(errors, []);
    assert.ok(
      changes.every((value) => value > 0.01),
      "Check stops with nearly identical renders",
    );
  } finally {
    await page.close();
  }
}
async function run() {
  const [base, out] = process.argv.slice(2);
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: process.env.METAL ? graphics : [],
  });
  try {
    for (const mobile of [false, true]) await check(browser, base, out, mobile);
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
