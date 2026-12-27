// Drives from a fresh visit and measures the frames the renderer actually drew.
const assert = require("node:assert/strict");
const { open } = require("./browser.cjs");
const site = process.argv[2] || "http://127.0.0.1:3000";

async function visit(browser, phone) {
  const context = await browser.newContext(phone
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }
    : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const faults = [];
  page.on("pageerror", (e) => faults.push(e.message));
  page.on("console", (m) => {
    if (/WebGL.*INVALID/.test(m.text())) faults.push(m.text());
  });
  if (phone) await (await context.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.addInitScript(() => {
    performance.setResourceTimingBufferSize(3000);
    window.pictures = [];
    new MutationObserver((records) => {
      for (const r of records) if (r.target.matches("canvas[data-range]")) pictures.push(performance.now());
    }).observe(document, { subtree: true, attributeFilter: ["data-frames"] });
    window.addEventListener("whole", () => window.ready = performance.now(), { capture: true, once: true });
  });
  await page.goto(site + "/", { waitUntil: "domcontentloaded" });
  const menu = page.getByRole("dialog", { name: "Montréal 3D" });
  await menu.waitFor({ timeout: 5000 });
  await menu.getByRole("progressbar").waitFor();
  assert.equal(await page.locator("html").getAttribute("lang"), "fr");
  await menu.getByRole("button", { name: "Crédits" }).click();
  const credits = page.getByRole("dialog", { name: "Crédits", exact: true });
  await credits.getByRole("link", { name: "GitHub", exact: true }).waitFor();
  await credits.getByRole("link", { name: "Peich Technologies" }).waitFor();
  await page.keyboard.press("Escape");
  await menu.getByRole("button", { name: "English" }).click();
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
  assert.equal(await page.evaluate(() => localStorage.getItem("montreal3d.language")), "en");
  const drive = menu.getByRole("button", { name: "Drive", exact: true });
  await drive.waitFor({ timeout: 120000 });
  const where = () => page.locator("canvas[data-range]").getAttribute("data-center");
  const start = await where();
  // The overlay of street names belongs to the aerial view.
  const labels = page.locator("canvas[data-names]");
  assert.equal(await labels.evaluate((canvas) => canvas.width), 0);
  await page.keyboard.down("w");
  await page.waitForTimeout(600);
  await page.keyboard.up("w");
  assert.equal(await where(), start);
  assert.equal(await page.evaluate(() => pictures.length), 2);
  if (phone) await drive.tap();
  else await drive.click();
  await menu.waitFor({ state: "detached" });
  await page.evaluate(() => pictures.length = 0);
  await page.keyboard.down("w");
  await page.waitForTimeout(6000);
  await page.keyboard.up("w");
  assert.notEqual(await where(), start);
  const report = await page.evaluate(() => {
    const spans = pictures.slice(1).map((t, i) => t - pictures[i]).sort((a, b) => a - b);
    const files = performance.getEntriesByType("resource");
    const mb = (list) => +(list.reduce((n, r) => n + r.encodedBodySize, 0) / 1e6).toFixed(2);
    return {
      ready: Math.round(ready),
      fps: +(1000 * spans.length / (pictures.at(-1) - pictures[0])).toFixed(1),
      p95: Math.round(spans[Math.floor(spans.length * 0.95)]),
      over100: spans.filter((t) => t > 100).length,
      mbAtStart: mb(files.filter((f) => f.responseEnd < ready)),
      totalMB: mb(files),
      otherDistricts: files.filter((f) => f.name.includes("/plots/") && f.name.includes("/district/")).length,
    };
  });
  console.log(phone ? "Phone" : "Desktop", report);
  assert.equal(report.otherDistricts, 0);
  if (phone) {
    await page.getByRole("button", { name: "Pause", exact: true }).tap();
    await page.getByRole("button", { name: "To the map" }).tap();
  } else await page.getByRole("button", { name: "Map", exact: true }).click();
  await page.waitForFunction(() => document.querySelector("canvas[data-names]").width > 0);
  await page.getByRole("button", { name: "Drive", exact: true }).waitFor();
  assert.deepEqual(faults, []);
  await context.close();
}
async function choose(browser, mode) {
  const page = await browser.newPage({ reducedMotion: mode === "On foot" ? "reduce" : "no-preference" });
  const requests = [];
  page.on("request", (req) => requests.push(new URL(req.url()).pathname));
  const fly = mode === "Fly over";
  const began = Date.now();
  await page.goto(site + (fly ? "/?lang=en" : "/?area=petite-patrie&lang=en"), { waitUntil: "domcontentloaded" });
  const menu = page.getByRole("dialog", { name: "Montréal 3D" });
  const choice = menu.getByRole("button", { name: mode, exact: true });
  if (fly) {
    assert.equal(await menu.getByRole("button", { name: /Next landmark|Previous landmark/ }).count(), 0);
    await menu.getByRole("button", { name: "Pause slideshow" }).waitFor();
    await menu.getByText("Stade IGA").waitFor({ timeout: 7000 });
    assert.ok(Date.now() - began >= 3850);
    assert.match(await menu.getByRole("button", { name: /Starting point/ }).innerText(), /Saint-Denis/);
    assert.equal(await menu.locator("picture").count(), 2, "the previous picture stays behind the incoming view");
    await menu.getByRole("button", { name: "Pause slideshow" }).click();
  }
  await choice.waitFor({ timeout: 120000 });
  assert.ok(requests.includes("/people/moves.bin"));
  assert.ok(!requests.includes("/people/cast.bin"), "the crowd waits until play begins");
  if (fly) {
    assert.ok(!requests.includes("/plots/petite-patrie/district/district.bin"));
    await page.evaluate(() => document.querySelector("canvas[data-range]").addEventListener("parts", () => {
      window.neighbour = true;
    }, { once: true }));
  } else {
    assert.ok(requests.includes("/plots/petite-patrie/district/district.bin"));
    assert.ok(!requests.includes("/district/district.bin"));
  }
  await choice.click();
  await menu.waitFor({ state: "detached" });
  if (fly) {
    await page.waitForFunction(() => Number(document.querySelector("canvas[data-range]").dataset.range) > 300);
    await page.getByRole("button", { name: "Drive", exact: true }).waitFor();
    await page.waitForFunction(() => window.neighbour, undefined, { timeout: 90000 });
    assert.ok(requests.includes("/plots/petite-patrie/district/district.bin"));
  } else {
    await page.getByText(/Get in$/).filter({ visible: true }).waitFor();
  }
  await page.close();
}
(async () => {
  const browser = await open();
  try {
    for (const phone of [false, true]) await visit(browser, phone);
    for (const mode of ["On foot", "Fly over"]) await choose(browser, mode);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
