/**
 * Looks for surfaces that fight for the same pixels (they flicker when the camera moves), all over
 * the map, in a finished build that is being served.
 *
 *   node seams.cjs <base> <folder> [views.json]
 *
 * Every view is a line of `views.json`: a query such as "?at=165,-107,20,0,0.8&view=street". Without
 * that file it takes a sample along every street, set by VIEWS (120). SEASON=winter, KIND=phone,
 * DRIVE=1 looks from the wheel and on foot, along the way from the first view, instead of from the views.
 * PLAIN=1 counts depths as browsers without EXT_clip_control do.
 * SHOTS=1 keeps a picture of each view with fights, SWAPS=1 also looks for things at the same depth
 * whose order of drawing decides. The folder gets views.jsonl; the end sums up what fights with what.
 */
const { chromium, devices, webkit } = require("playwright");
const { appendFileSync, mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const { gunzipSync } = require("node:zlib");
const { join } = require("node:path");

const [, , base = "http://127.0.0.1:3917/", folder = "/tmp/seams", list] = process.argv;
const { SEASON = "summer", KIND = "desk", SHOTS, SWAPS, DRIVE, PLAIN, VIEWS = "120", FROM = "0", UPTO, HOUR = "14" } = process.env;

/** Views along every street and in the parks: behind a car, on foot, from low and from the map. */
function sample(many) {
  const read = (name) => JSON.parse(gunzipSync(readFileSync(join(__dirname, "public/district", name))));
  const { names } = read("streets.bin");
  const { outline } = JSON.parse(readFileSync(join(__dirname, "app/villeray/zone.json")));
  const inside = ([x, z]) => {
    let odd = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const [a, b] = outline[i],
        [c, d] = outline[j];
      if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) odd = !odd;
    }
    return odd;
  };
  const spots = [];
  for (const { lines } of names)
    for (const line of lines)
      for (let i = 1; i < line.length; i++) {
        const [a, b] = line[i - 1],
          [c, d] = line[i],
          long = Math.hypot(c - a, d - b);
        for (let s = 5; s < long; s += 10) {
          const at = [a + ((c - a) * s) / long, b + ((d - b) * s) / long];
          if (inside(at)) spots.push([...at, Math.atan2(a - c, b - d)]);
        }
      }
  const views = [];
  for (let k = 0; k < many; k++) {
    const [x, z, along] = spots[Math.floor(((k * 0.618034) % 1) * spots.length)],
      n = (v) => v.toFixed(2);
    // Ahead, back, across to either side, from above at a slant, and the map.
    const way = along + (k % 2 ? Math.PI : 0);
    const kind = k % 10;
    if (kind < 5) views.push(`?at=${n(x)},${n(z)},20,${n(way + [0, 0.35, -0.35, 0.8, -0.8][kind])}&view=street`);
    else if (kind < 7) views.push(`?at=${n(x)},${n(z)},${[14, 30][kind - 5]},${n(way)},1.3`);
    else if (kind < 9) views.push(`?at=${n(x)},${n(z)},${[70, 140][kind - 7]},${n(way)},0.95`);
    else views.push(`?at=${n(x)},${n(z)},${[320, 700, 1500][Math.floor(k / 10) % 3]},${n(way)},0.8`);
  }
  return views;
}

const season = SEASON === "summer" ? "" : `&season=${SEASON}`;
const always = `${season}&hour=${HOUR}&clock=off`;

(async () => {
  mkdirSync(folder, { recursive: true });
  const views = (list ? JSON.parse(readFileSync(list)) : sample(Number(VIEWS))).slice(Number(FROM), UPTO ? Number(UPTO) : undefined);
  const out = join(folder, "views.jsonl");
  const browser = await (process.env.WEBKIT ? webkit.launch() : chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
  }));
  const context = await browser.newContext(
    KIND === "phone"
      ? { ...devices["iPhone 13"], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, defaultBrowserType: undefined }
      : { viewport: { width: 1280, height: 800 } },
  );
  const page = await context.newPage();
  page.on("pageerror", (e) => console.log("ERR", e.message));
  await page.addInitScript({ path: join(__dirname, "seams-page.js") });
  if (PLAIN)
    await page.addInitScript(() => {
      const { getExtension, getSupportedExtensions } = WebGL2RenderingContext.prototype;
      Object.assign(WebGL2RenderingContext.prototype, {
        getExtension(name) {
          return name === "EXT_clip_control" ? null : getExtension.call(this, name);
        },
        getSupportedExtensions() {
          return getSupportedExtensions.call(this).filter((name) => name !== "EXT_clip_control");
        },
      });
    });
  await page.goto(base + views[0] + always);
  await page.waitForSelector("canvas[data-waiting=no]", { timeout: 90000 });
  await page.waitForSelector("canvas[data-city]", { state: "attached", timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(3000);
  const hold = async (key, ms) => {
    await page.keyboard.down(key);
    await page.waitForTimeout(ms);
    await page.keyboard.up(key);
  };
  /** Further along the street: at the wheel, from each of its places, and in the end on foot. */
  async function onward(i) {
    const steps = views.length,
      leave = Math.floor(steps * 0.7);
    if (!i) {
      await page.getByRole("button", { name: "Drive" }).first().click();
      return page.waitForTimeout(3000);
    }
    if (i === leave) {
      await hold("s", 1500);
      await page.waitForTimeout(1500);
      await page.keyboard.press("e");
      return page.waitForTimeout(2500);
    }
    if (i % 3 === 0) await page.keyboard.press("v");
    await hold("w", i < leave ? 1700 : 2500);
    await hold(i % 2 ? "a" : "d", i < leave ? 250 : 500);
    await page.waitForTimeout(500);
  }
  for (const [i, place] of views.entries()) {
    const began = Date.now();
    const view = DRIVE ? `${views[0]} step ${i}` : place;
    if (DRIVE) await onward(i);
    else await page.evaluate((to) => window.seams.go(to), place + always);
    await page.waitForTimeout(400);
    // What stands around has come, and the picture has nothing more to gain.
    await page
      .waitForFunction(() => {
        const c = document.querySelector("canvas");
        return c.dataset.waiting === "no" && Number(c.dataset.frames) > 5;
      }, undefined, { timeout: 25000 })
      .catch(() => console.log("not settled", view));
    const told = await page.evaluate((o) => window.seams.look(o), { ties: Boolean(SWAPS) });
    const { mask, ...rest } = told;
    const line = { view, season: SEASON, kind: KIND, ...rest };
    appendFileSync(out, JSON.stringify(line) + "\n");
    if (SHOTS && told.pixels > Number(SHOTS)) {
      await page.evaluate(
        ({ mask, wide, high }) => {
          const over = document.createElement("canvas");
          over.id = "seams";
          over.width = wide;
          over.height = high;
          over.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;z-index:9999;pointer-events:none";
          const c = over.getContext("2d"),
            d = c.createImageData(wide, high);
          for (const i of mask) {
            const k = 4 * ((high - 1 - Math.floor(i / wide)) * wide + (i % wide));
            d.data.set([255, 0, 200, 255], k);
          }
          c.putImageData(d, 0, 0);
          document.body.append(over);
        },
        { mask, wide: told.wide, high: told.high },
      );
      await page.screenshot({ path: join(folder, `${SEASON}-${KIND}-${Number(FROM) + i}.jpg`), type: "jpeg", quality: 70 });
      await page.evaluate(() => document.getElementById("seams").remove());
    }
    console.log(Number(FROM) + i, view, told.error ?? `${told.pixels} px, ${told.patches} patches`, `${Date.now() - began} ms`);
  }
  await browser.close();
  const seen = readFileSync(out, "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((l) => !l.error && l.season === SEASON && l.kind === KIND);
  // What fights with what, by the pixels of the patches they were found in.
  const pairs = new Map();
  for (const { found = [], view } of seen)
    for (const f of found) {
      const who = (f.who ?? []).slice(0, 2).map((w) => w.name);
      const key = who.length > 1 ? who.sort().join("\n     ") : who.join();
      const p = pairs.get(key) ?? { pixels: 0, views: new Set(), sample: f };
      p.pixels += f.pixels;
      p.views.add(view);
      pairs.set(key, p);
    }
  const total = seen.reduce((n, s) => n + (s.pixels ?? 0), 0);
  const share = (n) => ((100 * n) / seen.reduce((k, s) => k + s.wide * s.high, 0)).toFixed(4);
  const text = [`${seen.length} views, ${total} pixels (${share(total)} %), ${seen.filter((s) => s.pixels > 40).length} views with more than 40`];
  for (const [key, p] of [...pairs].sort((a, b) => b[1].pixels - a[1].pixels).slice(0, 40)) text.push(`${p.pixels} px in ${p.views.size} views\n     ${key}`);
  writeFileSync(join(folder, `sum-${SEASON}-${KIND}.txt`), text.join("\n"));
  console.log(text.slice(0, 24).join("\n"));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
