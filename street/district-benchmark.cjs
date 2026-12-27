// Run against an actual static export served over HTTP. No network interception.
const { chromium } = require("playwright");
const { graphics } = require("./browser.cjs");
const assert = require("node:assert/strict");
const { mkdirSync } = require("node:fs");
const { join } = require("node:path");
const cases = {
  residential: "?q=7473+drolet",
  commercial: "?q=berto",
  pond: "?q=etang+jarry",
  overview: "#overview",
};
function countDraws() {
  const proto = WebGL2RenderingContext.prototype;
  const totals = (window.totals = { calls: 0, triangles: 0, first: 0 });
  for (const method of [
    "drawArrays",
    "drawElements",
    "drawArraysInstanced",
    "drawElementsInstanced",
  ]) {
    const draw = proto[method];
    proto[method] = function (...args) {
      const result = draw.apply(this, args);
      if (!totals.first) totals.first = performance.now();
      totals.calls++;
      const n = method.includes("Arrays") ? args[2] : args[1];
      if (args[0] === this.TRIANGLES)
        totals.triangles +=
          (n / 3) * (method.includes("Instanced") ? args.at(-1) : 1);
      return result;
    };
  }
}
async function orbit(frames) {
  const canvas = document.querySelector("canvas");
  const gl = canvas.getContext("webgl2");
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = info
    ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
    : "unknown";
  const next = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const { left, top, width, height } = canvas.getBoundingClientRect();
  // Wheel events exercise the regular controls at a fixed camera target.
  const draws = [],
    ms = [],
    calls = [];
  for (let i = 0; i < frames + 6; i++) {
    const before = { ...window.totals };
    const start = performance.now();
    canvas.dispatchEvent(
      new WheelEvent("wheel", {
        deltaY: i % 2 === 0 ? 12 : -12,
        clientX: left + width / 2,
        clientY: top + height / 2,
        cancelable: true,
        bubbles: true,
      }),
    );
    await next();
    if (i >= 6) {
      draws.push(window.totals.triangles - before.triangles);
      calls.push(window.totals.calls - before.calls);
      ms.push(performance.now() - start);
    }
  }
  return {
    renderer,
    ms,
    calls,
    draws,
    pixels: [canvas.width, canvas.height],
    first: window.totals.first,
    heap: performance.memory?.usedJSHeapSize,
  };
}
const quantile = (a, q) =>
  a.slice().sort((a, b) => a - b)[Math.ceil(q * a.length) - 1];
async function run() {
  const [base, dir, frameCount = "36"] = process.argv.slice(2);
  const n = Number(frameCount);
  assert.ok(base && dir && n >= 10);
  mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: [
      "--enable-precise-memory-info",
      ...(process.env.METAL ? graphics : []),
    ],
  });
  try {
    for (const [name, query] of Object.entries(cases)) {
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
      });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (msg) => {
        if (msg.type() === "error") errors.push(msg.text());
      });
      await page.addInitScript(countDraws);
      if (name === "residential") await page.addInitScript(() => localStorage.setItem("montreal3d.language", "en"));
      await page.goto(new URL("/villeray.html" + query, base).href);
      await page.waitForFunction(() => window.totals.calls > 1);
      await page.evaluate(
        () =>
          new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(r)),
          ),
      );
      await page.waitForFunction(
        () => document.querySelector("canvas")?.width > 390,
      );
      if (name === "residential") {
        await page.getByRole("button", { name: "Dismiss building" }).click();
        await page.locator('[data-capture="ready"]').waitFor();
      }
      await page.screenshot({ path: join(dir, name + ".png") });
      const row = await page.evaluate(orbit, n);
      assert.deepEqual(errors, []);
      assert.ok(
        row.draws.every((t) => t > 0),
        "missing drawn frame",
      );
      const session = await page.context().newCDPSession(page);
      await session.send("HeapProfiler.collectGarbage");
      const memory = await session.send("Runtime.getHeapUsage");
      const metrics = {
        name,
        firstMs: Math.round(row.first),
        retainedMiB: Math.round(
          (memory.usedSize + memory.backingStorageSize) / 1048576,
        ),
        medianCalls: quantile(row.calls, 0.5),
        triangles: Math.round(quantile(row.draws, 0.5)),
        p50: quantile(row.ms, 0.5).toFixed(1),
        p95: quantile(row.ms, 0.95).toFixed(1),
      };
      console.log(JSON.stringify({ ...metrics, ...row }));
      if (process.env.MAX_RETAINED_MIB) {
        assert.ok(
          metrics.retainedMiB <= Number(process.env.MAX_RETAINED_MIB),
          name + " retained " + metrics.retainedMiB + " MiB",
        );
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
