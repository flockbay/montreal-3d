// Select a different neighbourhood without leaving the menu or carrying over the first street.
const assert = require("node:assert/strict");
const { open } = require("./browser.cjs");
const site = process.argv[2] || "http://127.0.0.1:3000";

async function check(browser, phone) {
  const page = await browser.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    deviceScaleFactor: phone ? 3 : 2,
    isMobile: phone, hasTouch: phone, reducedMotion: "reduce",
  });
  const errors = [], requests = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", req => requests.push(new URL(req.url()).pathname));
  page.on("response", res => {
    if (res.status() >= 400) errors.push(res.status() + " " + res.url());
  });
  await page.goto(site + "/?season=summer", { waitUntil: "domcontentloaded" });
  assert.equal(await page.getByRole("button", { name: /Lieu précédent|Lieu suivant/ }).count(), 0);
  const picker = page.getByRole("button", { name: /Point de départ/ });
  await picker.waitFor({ timeout: 7000 });
  assert.match(await picker.innerText(), /Saint-Denis/);
  const menu = page.locator('[aria-labelledby="game-title"]');
  const typography = await menu.evaluate(root => {
    const title = root.querySelector("h1");
    const { left, right } = title.getBoundingClientRect();
    return {
      families: Array.from(root.querySelectorAll("h1, h2, h3, button, [lang=fr]"), el => getComputedStyle(el).fontFamily),
      fits: left >= 0 && left + title.scrollWidth <= innerWidth && right <= innerWidth,
    };
  });
  for (const family of typography.families) assert.match(family, /sans-serif$/);
  assert.ok(typography.fits, "the full title fits on screen");
  const ready = page.locator('[data-start="drive"]');
  const choose = async (label) => {
    await picker.click();
    const list = page.getByRole("dialog", { name: "Choisir le point de départ" });
    const previews = list.locator("button img");
    assert.equal(await previews.count(), 7);
    await page.waitForFunction(() => Array.from(document.querySelectorAll("dialog[open] button img")).every(img => img.naturalWidth === 200));
    const current = page.url();
    const navigation = page.waitForURL(url => url.searchParams.has("start") && url.href !== current);
    await list.getByRole("button", { name: label }).click();
    await navigation;
    await list.waitFor({ state: "hidden" });
    assert.match(await picker.innerText(), label);
  };
  if (!phone) {
    await ready.waitFor({ timeout: 90000 });
    assert.ok(!requests.some(p => p.includes("/plots/petite-patrie/")));
    assert.ok(!requests.some(p => p.endsWith("-thumb.webp")));
  }
  await choose(/Marché Jean-Talon/);
  if (phone) await choose(/Îlot Rosemont/);
  await ready.waitFor({ timeout: 90000 });
  const url = new URL(page.url());
  assert.equal(url.searchParams.get("area"), "petite-patrie");
  assert.equal(url.searchParams.get("season"), "summer");
  assert.ok(requests.includes("/plots/petite-patrie/district/district.bin"));
  const photo = page.locator('picture[data-shown=true] img');
  await page.waitForFunction(name => {
    const img = document.querySelector('picture[data-shown=true] img');
    return img?.complete && img.currentSrc.includes(name);
  }, phone ? "rose-phone" : "market");
  assert.match(await photo.evaluate(el => el.currentSrc), phone ? /rose-phone@2x/ : /market@2x/);
  await ready.click();
  await picker.waitFor({ state: "detached" });
  const at = (await page.locator("canvas[data-range]").getAttribute("data-center")).split(",").map(Number);
  const [x, z] = phone ? [1871, 1516] : [544, 942];
  assert.ok(Math.hypot(at[0]-x, at[1]-z) < 160, String(at));
  if (!phone) {
    // The player can open the map before the distant streets have arrived.
    await page.keyboard.press("m");
    const map = page.getByRole("dialog", { name: "Carte de la ville" }).locator("canvas");
    await map.waitFor();
    await page.waitForFunction(() => {
      const canvas = document.querySelector('[role="dialog"] canvas');
      if (!canvas?.width) return false;
      const data = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
      let blue = 0;
      for (let i = 0; i < data.length; i += 16)
        if (data[i] === 18 && data[i + 1] === 108 && data[i + 2] === 212) blue++;
      return blue > 150;
    }, undefined, { polling: 500, timeout: 20000 });
    await page.keyboard.press("m");
    await map.waitFor({ state: "detached" });
  }
  assert.deepEqual(errors, []);
  console.log(phone ? "Îlot Rosemont" : "Marché Jean-Talon", at);
  await page.close();
}
(async () => {
  const browser = await open();
  try {
    for (const phone of [false, true]) await check(browser, phone);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
