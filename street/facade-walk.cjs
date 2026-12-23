// Visit the complete public route and compare a few stops with the procedural model.
const { chromium } = require("playwright");
const { gunzipSync } = require("node:zlib");
const { readFileSync } = require("node:fs");
const assert = require("node:assert/strict");
const read = (name) =>
  JSON.parse(gunzipSync(readFileSync("public/district/" + name + ".bin")));
// Fronts of buildings that a modelled landmark takes over have no stop.
async function stops() {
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
async function tour(browser, width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: width === 390,
  });
  const plain = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  for (const view of [page, plain]) {
    view.on("pageerror", (e) => errors.push(e.message));
    view.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
  }
  await page.goto(base + "/villeray.html?facades=1");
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
  for (const [i, d] of drawings.entries()) {
    assert.equal(await label.locator("b").textContent(), d.name);
    assert.equal(
      new URL(page.url()).searchParams.get("facades"),
      String(i + 1),
    );
    await ready(page);
    if (i === 0 || d.projection || d.name.startsWith("7465")) {
      const clip = {
        x: Math.floor(width / 2) - 90,
        y: Math.floor(height / 2) - 90,
        width: 180,
        height: 180,
      };
      await plain.goto(base + "/villeray.html?model=base&facades=" + (i + 1));
      await plain.getByRole("button", { name: "Next façade" }).waitFor();
      await ready(plain);
      assert.equal(await marker(plain), await marker(page));
      const drawn = await page.screenshot({ clip });
      assert.ok(!drawn.equals(await plain.screenshot({ clip })), d.name);
    }
    await next.click();
  }
  assert.equal(await label.locator("b").textContent(), drawings[0].name);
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
  await plain.close();
  console.log(
    width +
      "px, " +
      drawings.length +
      " stops, comparison, exit and card passed",
  );
}
(async () => {
  drawings = await stops();
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ["--enable-gpu", "--use-gl=angle", "--use-angle=metal"],
  });
  try {
    await Promise.all([tour(browser, 390, 844), tour(browser, 1440, 900)]);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
