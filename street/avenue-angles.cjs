// Private geometry inspection in the municipal elevation crop, including the reserved camera.
const { chromium } = require("playwright");
const { readFileSync, writeFileSync, mkdirSync } = require("node:fs");
const { resolve, join } = require("node:path");
const { pathToFileURL } = require("node:url");
const { gunzipSync } = require("node:zlib");
const { createHash } = require("node:crypto");
const ts = require("typescript");

const root = resolve(process.argv[2]);
const output = join(root, "angles");
mkdirSync(output, { recursive: true });
const sha = (data) => createHash("sha256").update(data).digest("hex");
const source = readFileSync(join(root, "cameras.json"));
const eyes = JSON.parse(source);
const district = readFileSync(join(root, "preview/district/facades.bin"));
const all = JSON.parse(gunzipSync(district));
const rows = process.argv.includes("--cohort")
  ? all
  : all.filter((d) => d.name.endsWith("avenue De Chateaubriand"));
const { walk, road, heights } = JSON.parse(
  gunzipSync(readFileSync(join(root, "preview/district/district.bin"))),
);
const three = pathToFileURL(
  resolve(__dirname, "node_modules/three/build/three.module.js"),
).href;
const index = join(output, "index.html");
writeFileSync(
  index,
  '<!doctype html><script type="importmap">' +
    JSON.stringify({ imports: { three } }) +
    "</script>",
);
for (const name of ["facades", "slabs"]) {
  const code = readFileSync(
    join(__dirname, "app/villeray", name + ".ts"),
    "utf8",
  );
  writeFileSync(
    join(output, name + ".mjs"),
    ts.transpileModule(code, {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
  );
}
async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: [
      "--allow-file-access-from-files",
      "--enable-gpu",
      "--use-gl=angle",
      "--use-angle=metal",
    ],
  });
  const receipt = { facades: sha(district), cameras: sha(source), images: {} };
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.goto(pathToFileURL(index).href);
    await page.evaluate(
      async ({ rows, walk, road, heights, pixels }) => {
        const T = await import("three");
        const { facadeMeshes, frontageFrame } = await import("./facades.mjs");
        const { pavementHeight, sidewalkRise } = await import("./slabs.mjs");
        const height = (x, z) => pavementHeight(heights, x, z) + sidewalkRise;
        const scene = new T.Scene();
        scene.background = new T.Color("#bec7c8");
        const sun = new T.DirectionalLight(0xffebd7, 1.8);
        sun.position.set(3, 8, 5);
        scene.add(
          new T.HemisphereLight(0xffffff, 0xcac3b8, 1.7),
          sun,
          facadeMeshes(rows, height, undefined, { walk, road }),
        );
        const renderer = new T.WebGLRenderer({ antialias: true });
        const camera = new T.PerspectiveCamera();
        window.capture = ({ a, b, width, eyes, window: view }) => {
          const frame = frontageFrame(
            { a, b },
            height((a[0] + b[0]) / 2, (a[1] + b[1]) / 2),
          );
          camera.quaternion.setFromRotationMatrix(frame);
          const scale = (width + 8) / 480;
          const { left, right, bottom, top, size } = view ?? {
            left: -240 * scale,
            right: 240 * scale,
            bottom: -44 * scale,
            top: (pixels - 44) * scale,
            size: [480, pixels],
          };
          renderer.setSize(...size);
          const shots = {};
          for (const [id, [x, h, d]] of Object.entries(eyes)) {
            camera.position.set(x, h, d - 0.21).applyMatrix4(frame);
            const near = 0.08,
              s = near / d;
            camera.projectionMatrix.makePerspective(
              (left - x) * s,
              (right - x) * s,
              (top - h) * s,
              (bottom - h) * s,
              near,
              110,
            );
            camera.projectionMatrixInverse
              .copy(camera.projectionMatrix)
              .invert();
            renderer.render(scene, camera);
            shots[id] = renderer.domElement
              .toDataURL("image/jpeg", 0.9)
              .split(",")[1];
          }
          return shots;
        };
      },
      {
        rows,
        walk,
        road,
        heights,
        pixels: process.argv.includes("--cohort") ? 520 : 360,
      },
    );
    for (const [k, item] of Object.entries(eyes)) {
      const shots = await page.evaluate((item) => window.capture(item), item);
      if (errors.length) throw Error(errors.join("\n"));
      for (const [key, data] of Object.entries(shots)) {
        const bytes = Buffer.from(data, "base64"),
          name = k + "-" + key + ".jpg";
        writeFileSync(join(output, name), bytes);
        receipt.images[name] = sha(bytes);
      }
    }
    writeFileSync(join(output, "receipt.json"), JSON.stringify(receipt));
    console.log(Object.keys(receipt.images).length, "camera renders");
  } finally {
    await browser.close();
  }
}
main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
