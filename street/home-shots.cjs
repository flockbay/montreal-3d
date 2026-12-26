// AREA=<slug> node home-shots.cjs <shots.json>: photographs each drawn home of the built map in out/ from the street, without trees,
// cars or buttons. The list holds [[address, [x, z, heading], file]...]. Pictures that exist are kept.
const { existsSync, readFileSync } = require("node:fs");
const { createServer } = require("node:http");
const { extname, join, normalize } = require("node:path");
const { gunzipSync, gzipSync } = require("node:zlib");
const { chromium } = require("playwright");

const area = process.env.AREA;
const files = `public/areas/${area}`;
const unpacked = (name) => JSON.parse(gunzipSync(readFileSync(`${files}/${name}`)));
const packed = (data) => gzipSync(JSON.stringify(data));
const KINDS = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".woff2": "font/woff2" };
const PAGE = 60; // homes photographed before the page starts afresh

function served() {
  const server = createServer((request, answer) => {
    const path = normalize(decodeURIComponent(new URL(request.url, "http://x").pathname));
    const file = join("out", path.endsWith("/") ? path + "index.html" : path);
    if (!existsSync(file)) return answer.writeHead(404).end();
    answer.writeHead(200, { "content-type": KINDS[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
  });
  return new Promise((ready) => server.listen(0, "127.0.0.1", () => ready(server)));
}

// Neighbours follow each other, so most of what a picture needs is loaded already.
const walk = ([, a], [, b]) => Math.round(a[0] / 60) - Math.round(b[0] / 60) || a[1] - b[1];

async function main() {
  const left = JSON.parse(readFileSync(process.argv[2])).filter(([, , file]) => !existsSync(file)).sort(walk);
  const forest = unpacked("greenery/forest.bin");
  for (const tree of forest.records) tree[4] = tree[5] = 0.01;
  const cleared = {
    "greenery/forest.bin": packed(forest),
    "greenery/yard-trees.bin": packed([]),
    "district/streetlife.bin": packed({ ...unpacked("district/streetlife.bin"), cars: [], buses: [], bins: [] }),
  };
  const server = await served();
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ args: process.platform === "darwin" ? ["--use-angle=metal", "--enable-gpu"] : ["--enable-gpu"] });
  const context = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  for (const [name, body] of Object.entries(cleared))
    await context.route(`**/${name}`, (route) => route.fulfill({ body, contentType: "application/octet-stream" }));
  const link = ([x, z, heading]) => `/?area=${area}&view=street&at=${x},${z},20,${heading}`;
  let page,
    loading = 0,
    before = [1e9, 0],
    count = 0,
    failed = 0;

  async function start(at) {
    await page?.close();
    page = await context.newPage();
    loading = 0;
    const home = (request) => request.url().includes("/district/homes/");
    page.on("request", (r) => home(r) && loading++);
    for (const event of ["requestfinished", "requestfailed"]) page.on(event, (r) => home(r) && loading--);
    page.on("pageerror", (error) => console.log("page:", error.message.slice(0, 200)));
    await page.goto(base + link(at));
    await page.waitForFunction(() => document.querySelector("canvas")?.dataset.range, null, { timeout: 90000 });
    await page.addStyleTag({ content: "body *:not(canvas):not(:has(canvas)){visibility:hidden!important}" });
    await page.waitForTimeout(3000);
  }

  // The view is still once no home is on its way and six looks in a row show the same count of drawn frames.
  async function still() {
    let seen = "";
    for (let look = 0, calm = 0; look < 250 && calm < 6; look++) {
      await page.waitForTimeout(120);
      const [frames, waiting] = await page.evaluate(() => {
        const { frames, waiting } = document.querySelector("canvas").dataset;
        return [frames, waiting];
      });
      calm = loading > 0 || frames !== seen || waiting === "yes" ? 0 : calm + 1;
      seen = frames;
    }
  }

  for (const [address, at, file] of left) {
    try {
      if (count++ % PAGE === 0) await start(at);
      else
        await page.evaluate((url) => {
          history.replaceState(history.state, "", url);
          dispatchEvent(new PopStateEvent("popstate"));
        }, link(at));
      await page.waitForTimeout(Math.hypot(at[0] - before[0], at[1] - before[1]) > 60 ? 3500 : 500);
      before = at;
      await still();
      await page.screenshot({ path: file, type: "jpeg", quality: 88 });
    } catch (error) {
      console.log(address, "failed:", error.message.slice(0, 200));
      failed++;
      count = 0;
    }
  }
  await browser.close();
  server.close();
  console.log(`${left.length - failed} pictures, ${failed} failed`);
}

main();
