// Starts the browser that photographs the map, and serves the built map in out/ to it. CHROMIUM or CHROME_PATH names one that is installed, else Playwright's own is used.
// `node browser.cjs` says whether it starts.
const { existsSync, readFileSync } = require("node:fs");
const { createServer } = require("node:http");
const { extname, join, normalize } = require("node:path");
const { chromium } = require("playwright");

// Without a graphics chip, as in a cloud machine, the processor draws: minutes for a view instead of seconds, and the same picture.
const chip = process.platform === "darwin";
const graphics = chip ? ["--use-angle=metal", "--enable-gpu"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"];

/** The window for a picture of the map, and the milliseconds after which all that belongs in it has been drawn. */
const viewport = chip ? { width: 1440, height: 900 } : { width: 720, height: 450 };
const settling = chip ? 12000 : 300000;

const open = () => chromium.launch({ executablePath: process.env.CHROMIUM || process.env.CHROME_PATH || undefined, args: graphics });

const KINDS = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".woff2": "font/woff2" };

/** A server on a free port of this machine. */
function served() {
  const server = createServer((request, answer) => {
    const path = normalize(decodeURIComponent(new URL(request.url, "http://x").pathname));
    const file = join("out", path.endsWith("/") ? path + "index.html" : path);
    if (!existsSync(file)) return answer.writeHead(404).end();
    answer.writeHead(200, { "content-type": KINDS[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
  });
  return new Promise((ready) => server.listen(0, "127.0.0.1", () => ready(server)));
}

module.exports = { graphics, open, served, settling, viewport };

if (require.main === module) open().then((browser) => browser.close()).then(() => console.log("yes"));
