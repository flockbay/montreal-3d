// Capture a blind comparison of the procedural and fitted streets in the real viewer.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { createHash, randomInt } = require("node:crypto");
const { gunzipSync } = require("node:zlib");
const {
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} = require("node:fs");
const { join } = require("node:path");
const [base, folder] = process.argv.slice(2);
const drawings = JSON.parse(
  gunzipSync(readFileSync("public/district/facades.bin")),
);
const stops = [...new Set(drawings.map((d) => d.name))];
const avenue = stops.filter((name) => name.endsWith("avenue De Chateaubriand"));
assert.equal(avenue.length, 53);
const first = stops.indexOf(avenue[0]) + 1;
const answer = {};
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const receipt = { images: {} };
const output = join(folder, "compare");
mkdirSync(output, { recursive: true });
assert.equal(
  readdirSync(output).length,
  0,
  "Choose an empty comparison folder",
);
async function capture(browser, planted) {
  const errors = [];
  const open = async (model) => {
    const page = await browser.newPage({
      viewport: { width: 960, height: 840 },
    });
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const geometry = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/district/facades.bin",
    );
    await page.goto(
      base +
        "/villeray.html?facades=" +
        first +
        (model ? "&model=" + model : ""),
    );
    await button("Next façade").waitFor();
    const source = await geometry;
    assert.ok(source.ok());
    const fingerprint = digest(await source.body());
    receipt.facades ??= fingerprint;
    assert.equal(fingerprint, receipt.facades);
    if (!planted) {
      await button("Map layers").click();
      await page.getByLabel("Trees, gardens and benches").uncheck();
      await button("Close").click();
    }
    await page.addStyleTag({
      content: "canvas[aria-label] ~ * {opacity:0 !important}",
    });
    return {
      page,
      next: () => button("Next façade").click(),
      position: () =>
        page
          .locator('[aria-label="Jump on neighbourhood map"] div')
          .getAttribute("style"),
      frame: () =>
        page.evaluate(
          () =>
            new Promise((r) =>
              requestAnimationFrame(() => requestAnimationFrame(r)),
            ),
        ),
    };
  };
  const fitted = await open();
  const procedural = await open("base");
  for (const name of avenue) {
    const civic = name.split("–")[0].split(" ")[0];
    const city = answer[civic]?.city ?? (randomInt(2) ? "A" : "B");
    const original = city === "A" ? "B" : "A";
    assert.equal(
      await fitted.page
        .getByTitle("Recenter on this façade")
        .locator("b")
        .textContent(),
      name,
    );
    await fitted.frame();
    await procedural.frame();
    assert.equal(await fitted.position(), await procedural.position());
    const save = (view, key) =>
      view.page.screenshot({
        path: join(
          output,
          civic + "-" + key + (planted ? "-garden.png" : ".png"),
        ),
      });
    const after = await save(fitted, city);
    receipt.images[civic + "-" + city + (planted ? "-garden" : "") + ".png"] =
      digest(after);
    assert.ok(!after.equals(await save(procedural, original)), name);
    answer[civic] = { city, name, stop: stops.indexOf(name) + 1 };
    await fitted.next();
    await procedural.next();
    console.log(name);
  }
  assert.equal(Object.keys(answer).length, avenue.length);
  assert.deepEqual(errors, []);
  await fitted.page.close();
  await procedural.page.close();
  writeFileSync(join(folder, "answer.json"), JSON.stringify(answer, null, 2));
}
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ["--enable-gpu", "--use-gl=angle", "--use-angle=metal"],
  });
  try {
    await capture(browser, true);
    await capture(browser, false);
    writeFileSync(
      join(folder, "renders.json"),
      JSON.stringify(receipt, null, 2),
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
