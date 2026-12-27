/**
 * Photographs one landmark on its own, among the plain blocks of its neighbours, without building the map.
 *
 *   AREA=petite-patrie node site-view.mjs <folder> "<part of its name>" [level=0|1|2] [size=1200x800] [winter] [together] <view>...
 *
 * A view is name=u,v,h,u,v,h[,degrees]: where the eye stands, what it looks at and how wide it sees (45).
 * With "together" the other landmarks near by stand there as models too.
 * u runs right along the front, v out of the front and h up, in metres from the origin of the building.
 */
import { createRequire, stripTypeScriptTypes } from "node:module";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { gunzipSync } from "node:zlib";
import { area, files } from "./here.mjs";
import { Matrix4 } from "three";
import { height } from "./app/villeray/geo.ts";
import { carve, clearSites, modelsOf } from "./app/villeray/landmarks/index.ts";

const { open } = createRequire(import.meta.url)("./browser.cjs");
const [folder, name, ...rest] = process.argv.slice(2);
const views = rest.filter((r) => /=-?[\d.]+,/.test(r)),
  option = (key, usual) => rest.find((r) => r.startsWith(`${key}=`))?.slice(key.length + 1) ?? usual;
const level = +option("level", 0),
  [width, tall] = option("size", "1200x800").split("x").map(Number);
const { sites } = await modelsOf(area.slug);
const site = sites.find((s) => s.name.toLowerCase().includes(name?.toLowerCase()));
if (!site || !views.length) throw Error(`Name a landmark and a view. There are: ${sites.map((s) => s.name).join(", ")}`);

const data = JSON.parse(gunzipSync(readFileSync(new URL("district/district.bin", files))));
clearSites(data, { sites: [site] });
const [ox, oz] = site.origin,
  t = (site.degrees * Math.PI) / 180;
const own = ([x, z]) => [(x - ox) * Math.cos(t) + (z - oz) * Math.sin(t), (z - oz) * Math.cos(t) - (x - ox) * Math.sin(t)];
const reach = site.radius + 60;
const others = rest.includes("together") ? sites.filter((s) => s !== site && Math.hypot(...own(s.origin)) < reach + s.radius) : [];
const blocks = data.buildings
  .filter((b) => !b.modelled && b.rings.flat().some((p) => Math.hypot(...own(p)) < reach))
  .map((b) => ({ h: b.h, rings: b.rings.map((ring) => ring.map(own)) }));
const kit = carve(site, level, data.heights),
  shape = kit.geometry();
/** The model of another landmark, moved into the plan of this one. */
function beside(other) {
  const g = carve(other, level, data.heights).geometry(),
    turn = ((site.degrees - other.degrees) * Math.PI) / 180,
    [u, v] = own(other.origin);
  return g.applyMatrix4(new Matrix4().makeRotationY(turn).setPosition(u, height(data.heights, ...other.origin) - height(data.heights, ...site.origin), v));
}
const shapes = [shape, ...others.map(beside)];
const joined = (key) => {
  const [first, ...more] = shapes.map((g) => g.attributes[key].array),
    all = new first.constructor(first.length + more.reduce((n, a) => n + a.length, 0));
  let from = 0;
  for (const a of [first, ...more]) {
    all.set(a, from);
    from += a.length;
  }
  return all;
};
const parts = Object.entries(shape.attributes).map(([key, a]) => ({ key, size: a.itemSize, normalized: a.normalized, kind: a.array.constructor.name, at: joined(key) }));
console.log(`${site.name}: ${kit.triangles} triangles at level ${level}`);

const page = `<!doctype html><style>body{margin:0}</style><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>
<script type="module">
import * as T from "three";
import "/app/villeray/cityLights.ts";
import { finishes } from "/app/villeray/landmarks/finishes.ts";
import { clearPanes, paneGlass } from "/app/villeray/landmarks/panes.ts";
const given = await (await fetch("/given")).json();
const render = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
render.setSize(innerWidth, innerHeight); render.shadowMap.enabled = true; render.shadowMap.type = T.PCFSoftShadowMap;
render.toneMapping = T.AgXToneMapping; render.toneMappingExposure = 1.1; document.body.append(render.domElement);
const scene = new T.Scene(); scene.background = new T.Color("#a9c3dc");
scene.add(new T.HemisphereLight("#cfe0f5", "#7d776c", 2.2));
const sun = new T.DirectionalLight("#fff1dc", 4.6), far = given.radius + 20;
sun.position.set(far * 0.7, far * 1.3, far); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
Object.assign(sun.shadow.camera, { left: -far, right: far, top: far, bottom: -far, near: 1, far: far * 5 }); scene.add(sun);
const plain = (colour) => new T.MeshStandardMaterial({ color: colour, roughness: 1, side: T.DoubleSide });
const ground = new T.Mesh(new T.PlaneGeometry(900, 900), plain(given.winter ? "#dfe4ea" : "#77776f")); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = true; scene.add(ground);
for (const b of given.blocks) for (const ring of b.rings) {
  const block = new T.Mesh(new T.ExtrudeGeometry(new T.Shape(ring.map(([u, v]) => new T.Vector2(u, -v))), { depth: b.h, bevelEnabled: false }), plain("#a89f94"));
  block.rotation.x = -Math.PI / 2; block.castShadow = block.receiveShadow = true; scene.add(block);
}
const shape = new T.BufferGeometry();
for (const { key, size, normalized, kind, bytes } of given.parts) {
  const raw = await (await fetch("/part/" + key)).arrayBuffer();
  shape.setAttribute(key, new T.BufferAttribute(new globalThis[kind](raw), size, normalized));
}
shape.userData.clear = given.clear;
const snow = { value: given.winter ? 1 : 0 }, mesh = new T.Mesh(shape, finishes(render, false, snow)); clearPanes(mesh, paneGlass(snow)); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
const eye = new T.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 3000);
window.look = ([u, v, h, a, b, c, wide = 45]) => { eye.fov = wide; eye.updateProjectionMatrix(); eye.position.set(u, h, v); eye.up.set(0, 1, 0);
  if (Math.hypot(a - u, b - v) < 0.01) eye.up.set(0, 0, -1); eye.lookAt(a, c, b); render.render(scene, eye); };
window.look([0, 60, 20, 0, 0, 5]); window.ready = true;
</script>`;
const given = JSON.stringify({ radius: site.radius, blocks, winter: rest.includes("winter"), clear: shape.userData.clear, parts: parts.map(({ at, ...told }) => told) });
const kinds = { ".js": "text/javascript", ".ts": "text/javascript", ".json": "application/json" };
const server = createServer((request, answer) => {
  const path = decodeURIComponent(new URL(request.url, "http://x").pathname),
    send = (type, body) => answer.writeHead(200, { "content-type": type }).end(body);
  if (path === "/") return send("text/html", page);
  if (path === "/given") return send("application/json", given);
  if (path.startsWith("/part/")) {
    const { at } = parts.find((p) => p.key === path.slice(6));
    return send("application/octet-stream", Buffer.from(at.buffer, at.byteOffset, at.byteLength));
  }
  const file = [path, `${path}.ts`].map((p) => join(import.meta.dirname, p)).find((p) => extname(p) && existsSync(p));
  if (!file) return answer.writeHead(404).end();
  const text = readFileSync(file, "utf8");
  send(kinds[extname(file)] ?? "application/octet-stream", file.endsWith(".ts") ? stripTypeScriptTypes(text) : text);
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
mkdirSync(folder, { recursive: true });
const browser = await open();
try {
  const tab = await browser.newPage({ viewport: { width, height: tall } });
  tab.on("pageerror", (e) => console.error(e.message));
  tab.on("console", (m) => m.type() === "error" && console.error(m.text(), m.location().url));
  await tab.goto(`http://127.0.0.1:${server.address().port}/`);
  await tab.waitForFunction(() => window.ready, null, { timeout: 25_000 });
  for (const view of views) {
    const [called, numbers] = view.split("=");
    await tab.evaluate((v) => window.look(v), numbers.split(",").map(Number));
    const file = join(folder, `${called}.jpg`);
    await tab.screenshot({ path: file, type: "jpeg", quality: 90 });
    console.log(file);
  }
} finally {
  await browser.close();
  server.close();
}
