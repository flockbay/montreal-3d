const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const base = process.argv[2];

async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ["--enable-gpu", "--use-gl=angle", "--use-angle=metal"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const button = (name) => page.getByRole("button", { name, exact: true });
    async function checkCopy() {
      assert.doesNotMatch(await page.title(), /drolet/i);
      assert.doesNotMatch(await page.locator("body").innerText(), /drolet/i);
    }
    await page.goto(base + "/");
    assert.equal(await page.title(), "Montréal 3D");
    await page.waitForSelector("canvas[data-range]");
    await checkCopy();
    await page.goto(base + "/?facades=1");
    await button("Next façade").waitFor();
    await button("Exit tour").click();
    await button("Search addresses").click();
    await checkCopy();
    await button("About the model").click();
    await checkCopy();
    assert.equal(await page.locator('a[href="/walk.html"]').count(), 0);
    await page.goto(base + "/walk.html");
    await button("Play walk").waitFor();
    await button("Time of day").click();
    await checkCopy();
    await button("About this street").click();
    await checkCopy();
    await page.getByRole("link", { name: "Back to map" }).click();
    await page.waitForSelector("canvas[data-range]");
    await page.goto(base + "/walk.html?m=78&side=even");
    await page.waitForFunction(
      () => document.querySelector(".route input")?.value === "78",
    );
    await page.goto(base + "/catalogue/library.html");
    await checkCopy();
    await page.locator('a[href="/"]').click();
    await page.waitForSelector("canvas[data-range]");
    assert.deepEqual(errors, []);
    console.log(
      "City homepage, façade tour, street walk, saved position and catalogue passed",
    );
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
