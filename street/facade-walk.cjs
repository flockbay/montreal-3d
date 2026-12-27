// Visit the complete public route and compare a few stops with the procedural model.
const { open } = require("./browser.cjs");
const { gunzipSync } = require("node:zlib");
const { readFileSync } = require("node:fs");
const assert = require("node:assert/strict");
const read = (name) =>
  JSON.parse(gunzipSync(readFileSync("public/district/" + name + ".bin")));
// Fronts of buildings that a modelled landmark takes over have no stop.
async function stops() {
  await import("./here.mjs");
  const { clearSites } = await import("./app/villeray/landmarks/index.ts");
  const { bindDrawings } = await import("./app/villeray/facades.ts");
  const map = read("district");
  clearSites(map);
  const kept = new Set(bindDrawings(map.buildings, read("facades")).values());
  const names = new Set([...kept].map((d) => d.name));
  return [...new Map(read("facades").map((d) => [d.name, d])).values()].filter(
    (d) => names.has(d.name),
  );
}
let drawings;
const base = process.argv[2];
// Walks the stops from one number up to another, and past the last back to the first.
async function tour(browser, width, height, from, to) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: width === 390,
  });
  const errors = [];
  const watch = (view) => {
    // A busy machine can take minutes to open a page that is sound.
    view.setDefaultTimeout(300000);
    view.on("pageerror", (e) => errors.push(e.message));
    view.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
  };
  watch(page);
  await page.addInitScript(() => localStorage.setItem("montreal3d.language", "en"));
  await page.goto(base + "/villeray.html?facades=" + (from + 1));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const next = button("Next façade");
  const label = page.getByTitle("Recenter on this façade");
  const marker = (view) =>
    view.locator("canvas[data-center]").getAttribute("data-center");
  const ready = (view) =>
    view.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r)),
        ),
    );
  await next.waitFor();
  for (let i = from; i < to; i++) {
    const d = drawings[i];
    assert.equal(await label.locator("b").textContent(), d.name);
    assert.equal(
      new URL(page.url()).searchParams.get("facades"),
      String(i + 1),
    );
    await ready(page);
    if (i === from || d.projection || d.name.startsWith("7465")) {
      const clip = {
        x: Math.floor(width / 2) - 90,
        y: Math.floor(height / 2) - 90,
        width: 180,
        height: 180,
      };
      const plain = await browser.newPage({ viewport: { width, height } });
      watch(plain);
      await plain.addInitScript(() => localStorage.setItem("montreal3d.language", "en"));
      await plain.goto(base + "/villeray.html?model=base&facades=" + (i + 1));
      await plain.getByRole("button", { name: "Next façade" }).waitFor();
      await ready(plain);
      assert.equal(await marker(plain), await marker(page));
      const drawn = await page.screenshot({ clip });
      assert.ok(!drawn.equals(await plain.screenshot({ clip })), d.name);
      await plain.close();
    }
    await next.click();
  }
  assert.equal(await label.locator("b").textContent(), drawings[to % drawings.length].name);
  await button("Exit tour").click();
  await next.waitFor({ state: "hidden" });
  assert.equal(new URL(page.url()).searchParams.get("facades"), null);
  await button("Search addresses").click();
  await page.getByRole("textbox").fill(drawings[2].name);
  await page.getByRole("textbox").press("Enter");
  await button("Dismiss building").waitFor();
  for (const name of ["Open in tour", "Focus", "Street view"])
    assert.equal(await button(name).count(), 0, name);
  assert.deepEqual(errors, []);
  await page.close();
  console.log(
    width +
      "px, " +
      (to - from) +
      " stops, comparison, exit and card passed",
  );
}
(async () => {
  drawings = await stops();
  const launch = open;
  // Two visitors share the route, one on a phone and one at a desk. Each walks
  // it in legs with a browser of its own, so that memory stays bounded.
  const half = drawings.length >> 1;
  const leg = 150;
  const walk = async (width, height, from, to) => {
    for (let at = from; at < to; at += leg) {
      const browser = await launch();
      try {
        await tour(browser, width, height, at, Math.min(at + leg, to));
      } finally {
        await browser.close();
      }
    }
  };
  await Promise.all([
    walk(390, 844, 0, half),
    walk(1440, 900, half, drawings.length),
  ]);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
