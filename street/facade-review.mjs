import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { createInterface } from "node:readline";
import { bundle, study } from "./entrance-study.mjs";

export function frustum(w, h, [x, y, d], near) {
  if (!(d > near && near > 0)) throw Error("Invalid wall camera");
  return [-x, w - x, h - y, -y].map((v) => (v * near) / d);
}
export function baselines() {
  const past = new Map(
    study(true, true, true).map((r) => [r.name, r.models[1]]),
  );
  return study(true, true, false, true).map(({ models, ...house }) => ({
    ...house,
    before: past.get(house.name),
    current: models[2],
  }));
}

async function render() {
  const { chromium } = createRequire(import.meta.url)("playwright");
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ["--enable-gpu", "--use-gl=angle", "--use-angle=metal"],
  });
  try {
    const tab = await browser.newPage({
      viewport: { width: 600, height: 580 },
    });
    tab.on("pageerror", (e) => console.error(e));
    const blank = {
      width: 8,
      height: 8,
      models: [null, null, { panels: [], boxes: [] }],
      name: "",
      photos: [{ image: "", outline: [] }],
      summary: { slab: {}, rails: {}, doors: 0 },
    };
    await tab.setContent(
      bundle([blank]).replace(
        "/*review*/",
        frustum.toString() +
          `
      globalThis.renderWall=({house,poses})=>{
        const {width:w,height:h}=house;
        Object.assign(data[0],house);
        build();
        renderer.setSize(Math.round(480*w/Math.max(w,h)),Math.round(480*h/Math.max(w,h)),false);
        return poses.map(pose=>{
          const [x,y,d]=pose;
          camera.position.set(x-w/2,y,d);
          camera.quaternion.identity();
          camera.projectionMatrix.makePerspective(...frustum(w,h,pose,camera.near),camera.near,camera.far);
          camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
          renderer.render(scene,camera);
          return renderer.domElement.toDataURL("image/jpeg",.94).split(",")[1];
        });
      };
    `,
      ),
    );
    await tab.waitForFunction(() => !!globalThis.renderWall);
    for await (const line of createInterface({ input: process.stdin })) {
      const job = JSON.parse(line);
      const frames = await tab.evaluate((j) => globalThis.renderWall(j), job);
      process.stdout.write(JSON.stringify(frames) + "\n");
    }
  } finally {
    await browser.close();
  }
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  if (process.argv.includes("--list")) console.log(JSON.stringify(baselines()));
  else await render();
}
