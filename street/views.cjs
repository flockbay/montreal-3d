// AREA=<slug> node views.cjs <folder> <name> <link> [<name> <link>...]: photographs places on the built map in out/.
// A link is what follows the address of the map, such as "q=780+bernard&view=street". "#overview" shows the whole area, "" the street where a visit begins.
const { mkdirSync } = require("node:fs");
const { join } = require("node:path");
const { open, served, settling, viewport } = require("./browser.cjs");

async function main() {
  const [folder, ...asked] = process.argv.slice(2);
  mkdirSync(folder, { recursive: true });
  const server = await served();
  const browser = await open();
  for (let i = 0; i < asked.length; i += 2) {
    const page = await browser.newPage({ viewport });
    await page.goto(`http://127.0.0.1:${server.address().port}/?area=${process.env.AREA}&${asked[i + 1]}`);
    await page.waitForFunction(() => document.querySelector("canvas")?.dataset.range, null, { timeout: 180000, polling: 1000 });
    // The homes around the viewer arrive after the first picture.
    await page.waitForTimeout(settling);
    const file = join(folder, `${asked[i]}.jpg`);
    await page.screenshot({ path: file, type: "jpeg", quality: 90, timeout: 120000 });
    console.log(file);
    await page.close();
  }
  await browser.close();
  server.close();
}

main();
