// Starts the browser that photographs the map. CHROME_PATH names one that is installed, else Playwright's own is used.
// `node browser.cjs` says whether it starts.
const { chromium } = require("playwright");

// Without a graphics chip, as in a cloud machine, the processor draws: slower, and the same picture.
const graphics = process.platform === "darwin" ? ["--use-angle=metal", "--enable-gpu"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"];

const open = () => chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: graphics });

module.exports = { graphics, open };

if (require.main === module) open().then((browser) => browser.close()).then(() => console.log("yes"));
