import * as T from "three";
import { inside, ringBounds, type District, type Point } from "./geo.ts";
import { sequence, type Leaf } from "./growth.ts";
import { paths } from "./leafage.ts";
import { pavementHeight, sidewalkRise } from "./slabs.ts";

/** A plant that drops leaves: how many of them it has lost, and their two colours. */
export type Shedder = {
  x: number;
  z: number;
  radius: number;
  lost: number;
  colors: [T.Color, T.Color];
};
export type Patch = { x: number; y: number; z: number; turn: number; size: number };

type Area = { rings: Point[][]; box: [number, number, number, number] };
const areas = (list: Point[][][]): Area[] => list.map((rings) => ({ rings, box: ringBounds(rings) }));

/** Where the leaves of a tree lie: thinner further out, and swept from the roadway to its edge. */
export function litter(data: Pick<District, "road" | "walk" | "heights">) {
  const roads = areas(data.road),
    walks = areas(data.walk);
  const close = (list: Area[], x: number, z: number, r: number) =>
    list.filter(({ box: [a, b, c, d] }) => a < x + r && c > x - r && b < z + r && d > z - r);
  return ({ x, z, radius, lost }: Omit<Shedder, "colors">, seed: number): Patch[] => {
    const rand = sequence(seed + 1);
    const spread = radius * 1.35;
    const road = close(roads, x, z, spread),
      walk = close(walks, x, z, spread + 6);
    const over = (list: Area[], p: Point) => list.some(({ rings }) => inside(p, rings));
    const patches: Patch[] = [];
    const count = Math.round(radius * radius * 1.7 * lost);
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      let d = spread * rand() ** 0.62;
      const spot = (): Point => [x + Math.cos(a) * d, z + Math.sin(a) * d];
      let level = walk.length ? sidewalkRise + 0.012 : 0.035;
      if (over(road, spot())) {
        // Cars blow the leaves to the kerb.
        if (rand() < 0.15) continue;
        while (d > 0 && over(road, spot())) d -= 0.25;
        if (d <= 0) continue;
        d += 0.3 + 0.45 * rand() ** 2;
        level = 0.02;
      }
      const [u, v] = spot();
      patches.push({
        x: u,
        y: pavementHeight(data.heights, u, v) + level + 0.004 * rand(),
        z: v,
        turn: rand() * Math.PI * 2,
        size: 1.3 + 0.6 * rand(),
      });
    }
    return patches;
  };
}

/** A square of ground with some fallen leaves on it. */
function scatter(size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const rand = sequence(83);
  const shapes = (["maple", "maple", "heart", "oval"] as Leaf[]).map((leaf) => new Path2D(paths[leaf]));
  for (let i = 0; i < 30; i++) {
    const long = size * (0.06 + 0.03 * rand());
    const light = 0.8 + 0.2 * rand();
    ctx.save();
    ctx.translate(size * (0.06 + 0.88 * rand()), size * (0.06 + 0.88 * rand()));
    ctx.rotate(rand() * 7);
    ctx.scale(long * (0.6 + 0.4 * rand()), long);
    ctx.translate(0, 0.5);
    // Some leaves have turned brown on the ground.
    const brown = rand() < 0.3 ? 0.55 : 1;
    ctx.fillStyle = `rgb(${255 * light},${255 * light * (0.55 + 0.45 * brown)},${255 * light * brown})`;
    ctx.fill(shapes[i % shapes.length]);
    ctx.restore();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** Fallen leaves around the walker. */
export function fallen(data: Pick<District, "road" | "walk" | "heights">, phone: boolean) {
  const [most, range] = phone ? [1000, 26] : [4200, 48];
  const square = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const mesh = new T.InstancedMesh(
    square,
    new T.MeshLambertMaterial({ alphaTest: 0.25, alphaToCoverage: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    most,
  );
  mesh.name = "litter";
  mesh.count = 0;
  mesh.visible = false;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const lay = litter(data);
  const known = new Map<number, Patch[]>();
  let trees: (Shedder | undefined)[] = [];
  let [x0, z0] = [Infinity, Infinity];
  const m = new T.Matrix4(),
    size = new T.Vector3(),
    color = new T.Color();
  return Object.assign(mesh, {
    shed(list: (Shedder | undefined)[]) {
      trees = list;
      known.clear();
      x0 = Infinity;
      mesh.visible = list.length > 0;
      if (mesh.visible && !mesh.material.map) mesh.material.map = scatter(512);
    },
    /** Lays the leaves again once the walker has gone some way. */
    follow({ x, y, z }: T.Vector3) {
      if (!trees.length) return;
      mesh.visible = y - pavementHeight(data.heights, x, z) < range;
      if (!mesh.visible || Math.hypot(x - x0, z - z0) < 5) return;
      [x0, z0] = [x, z];
      const near = trees
        .map((t, i) => [t ? Math.hypot(t.x - x, t.z - z) : Infinity, i])
        .filter(([d]) => d < range)
        .sort((a, b) => a[0] - b[0]);
      let n = 0;
      for (const [, i] of near) {
        const tree = trees[i]!;
        if (!known.has(i)) known.set(i, lay(tree, i));
        for (const [k, p] of known.get(i)!.entries()) {
          if (n === most) break;
          m.makeRotationY(p.turn).scale(size.set(p.size, 1, p.size)).setPosition(p.x, p.y, p.z);
          mesh.setMatrixAt(n, m);
          mesh.setColorAt(n++, color.lerpColors(...tree.colors, (k * 0.618) % 1).offsetHSL(0, 0.05, 0.1));
        }
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    drain() {
      mesh.material.map?.dispose();
      mesh.material.dispose();
      square.dispose();
      mesh.dispose();
    },
  });
}
