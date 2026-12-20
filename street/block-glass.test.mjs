import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import sharp from "sharp";

const base = process.env.BLOCK_PREVIEW;
test(
  "trial window shader preserves highlight detail on both sides of the street",
  { skip: !base },
  async () => {
    const { chromium } = createRequire(import.meta.url)("playwright");
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM,
      args: ["--enable-gpu", "--use-gl=angle", "--use-angle=metal"],
    });
    try {
      const page = await browser.newPage({
        viewport: { width: 1280, height: 820 },
      });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      // Highlight fragments of the real glass pass so the test excludes white sky and trim.
      await page.addInitScript(() => {
        const gl = WebGL2RenderingContext.prototype;
        const upload = gl.shaderSource;
        gl.shaderSource = function (shader, src) {
          if (
            src.includes("varying vec2 pane;") &&
            src.includes("outgoingLight")
          ) {
            const end = src.lastIndexOf("}");
            src =
              src.slice(0, end) +
              "\ngl_FragColor = all(greaterThan(gl_FragColor.rgb,vec3(0.985))) ? vec4(1.,0.,1.,1.) : vec4(0.,1.,0.,1.);\n" +
              src.slice(end);
          }
          return upload.call(this, shader, src);
        };
      });
      const next = page.getByRole("button", {
        name: "Next façade",
        exact: true,
      });
      await page.goto(new URL("/villeray.html?trial=1", base).href);
      await next.waitFor();
      const { examples } = await (
        await page.request.get(new URL("/district/trial.json", base).href)
      ).json();
      let panes = 0,
        clipped = 0;
      for (const name of examples) {
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            ),
        );
        const rgb = await sharp(await page.screenshot())
          .removeAlpha()
          .raw()
          .toBuffer();
        let p = 0,
          c = 0;
        for (let i = 0; i < rgb.length; i += 3) {
          if (rgb[i] === 255 && rgb[i + 1] === 0 && rgb[i + 2] === 255) c++;
          if (rgb[i] === 0 && rgb[i + 1] === 255 && rgb[i + 2] === 0) p++;
        }
        panes += p + c;
        clipped += c;
        console.log(name, p + c, c);
        await next.click();
      }
      assert.deepEqual(errors, []);
      assert.ok(panes > 1000, "No visible window geometry");
      assert.ok(
        clipped / panes < 0.001,
        clipped + " of " + panes + " glass pixels clipped",
      );
    } finally {
      await browser.close();
    }
  },
);
