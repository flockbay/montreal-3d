import * as T from "three";
import { shownOnce } from "./pictures.ts";
import type { Sight } from "./sight.ts";
import { finest } from "./light.ts";
import { fineness, pieces, pixelAt } from "./pieces.ts";
import { keepShape, once } from "./uploads.ts";
import { takeSnow } from "./snowfall.ts";
import type { District, Face, Roof, Point } from "./geo";
import { craft } from "./craft.ts";
import { arrange } from "./planting.ts";
import type { ShopFront } from "./shopFronts";

type XYZ = [number, number, number];
type YardKind =
  "iron_fence" | "picket_fence" | "chain_link" | "low_wall" | "hedge";
export type Drawing = {
  name: string;
  roof: number;
  a: Point;
  b: Point;
  height: number;
  projection?: XYZ;
  path?: number;
  paths?: number[];
  survey?: [Point, Point];
  // A short stretch of wall that the mapped faces leave out.
  piece?: boolean;
  side?: boolean;
  // Drawn from photos, shop front included.
  read?: boolean;
  hedges?: [number, number, number][];
  rampRails?: [number, number];
  upper?: Point[][];
  remaining?: Point[][][];
  // Height of each remaining part above the ground in the middle of the roof.
  levels?: number[];
  paving?: Point[];
  drive?: XYZ;
  drives?: XYZ[];
  plaque?: [number, number, number, number];
  brick: string;
  iron: string;
  // Left, right, bottom, top, then colour, front and back where a section differs,
  // the turn of a wall that does not face the street squarely, and its surface.
  wall: [
    number,
    number,
    number,
    number,
    string?,
    number?,
    number?,
    number?,
    number?,
  ][];
  // Which tile of `surfaces` covers the walls that do not name their own.
  surface?: number;
  // Flat faces at any angle: roof slopes, bay tops and gables.
  sheets?: [string, XYZ[]][];
  // Kind, left, right, height and colour of what lines the sidewalk.
  yard?: [YardKind, number, number, number, string][];
  // Left, right, bottom, top, distance before the wall, colour and words of each sign.
  signs?: Sign[];
  // The shops at street level.
  fronts?: ShopFront[];
  // Left, right, bottom, top and depth of each recess behind the front wall.
  insets?: [number, number, number, number, number][];
  // Centre, size and colour, then a tilt towards the street, a turn about the vertical
  // the surface of a part built like a wall and a roll in the plane of the wall.
  boxes: [
    number,
    number,
    number,
    number,
    number,
    number,
    string,
    number?,
    number?,
    number?,
    number?,
  ][];
  // Both ends, thickness and colour, then the height of a flat bar.
  rods: [XYZ, XYZ, number, string, number?][];
  // What the boxes and rods stand for: a kind, its first and last box and rod,
  // its place on the front and its look. `craft` draws them in full close by.
  parts?: [string, number, number, number, number, ...(number | string)[]][];
  // Kind, middle, width, height, colour and place of what grows before the front.
  plants?: [string, number, number, number, string, string][];
  // Drawn in full, stairs included.
  full?: boolean;
  flight: [XYZ, XYZ][];
  // The colour of the treads, whether boards close the gaps between them, and the colour of the rails.
  stair?: [string, boolean, string?];
};
// The last colour is that of the board, where the letters have one.
export type Sign = [
  number,
  number,
  number,
  number,
  number,
  string,
  string,
  string?,
  SignLook?,
];
/** The letters of a photographed sign, its small print and the colour of its border. */
export type SignLook = [font: string, small: string, edge: string];
export type Drawings = Map<Face, Drawing>;

export const driveSpecs = (d: Drawing) =>
  d.drives ?? (d.drive ? [d.drive] : []);

const slats = 8;
/**
 * Clay is never bluer or greener than it is red, so a narrow cool piece of a
 * brick wall is a window shutter: slats a little in front of the brick.
 */
export const isShutter = (
  [l, r, b, t, tint]: Drawing["wall"][number],
  surface: number,
) => {
  if (!tint || surface > 4 || r - l > 0.8 || t - b > 2.6) return false;
  const [red, green, blue] = [1, 3, 5].map((i) =>
    parseInt(tint.slice(i, i + 2), 16),
  );
  return Math.max(green, blue) > red + 12;
};

const near = (a: Point, b: Point) =>
  Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02;

function addPiece(
  roof: Roof | undefined,
  { name, side }: Drawing,
  a: Point,
  b: Point,
) {
  const home = roof?.faces.find((f) => f.address === name);
  if (home && !roof!.faces.some((f) => near(f.a, a) && near(f.b, b)))
    roof!.faces.push({ ...home, a, b, side });
}

export function bindDrawings(roofs: Roof[], drawings: Drawing[]) {
  const byId = new Map(roofs.map((b) => [b.id, b]));
  const result: Drawings = new Map();
  for (const d of drawings) {
    const [a, b] = d.survey ?? [d.a, d.b];
    if (d.piece) addPiece(byId.get(d.roof), d, a, b);
    const faces =
      byId.get(d.roof)?.faces.filter(
        (f) =>
          // The side street can give a corner wall its own address.
          (f.address === d.name || d.side) &&
          ((d.projection && !f.side) || (near(f.a, a) && near(f.b, b))),
      ) ?? [];
    if (
      faces.length !== (d.projection ? 2 : 1) ||
      !faces.some((f) => near(f.a, a)) ||
      !faces.some((f) => near(f.b, b))
    )
      continue;
    for (const f of faces) result.set(f, d);
  }
  return result;
}

// A mapped balcony cover can protrude beyond both flanking brick walls.
// Leave the returns at the wall, and let the fitted decks occupy the opening.
export function wallRing(b: Roof, drawings: Drawings) {
  const covers = new Set(
    b.faces.map((f) => drawings.get(f)).filter((d) => d?.projection),
  );
  const ring = b.rings[0];
  if (!covers.size) return ring;
  return ring.filter(([x, z]) => {
    for (const d of covers) {
      const [start, end, depth] = d!.projection!;
      const [a, c] = d!.a,
        dx = d!.b[0] - a,
        dz = d!.b[1] - c,
        w = Math.hypot(dx, dz);
      const u = ((x - a) * dx + (z - c) * dz) / w,
        v = ((x - a) * dz - (z - c) * dx) / w;
      if (
        Math.abs(v - depth) < 0.12 &&
        Math.min(Math.abs(u - start), Math.abs(u - end)) < 0.12
      )
        return false;
    }
    return true;
  });
}

export function frontageFrame(d: Drawing, ground: number) {
  const [x, z] = d.a,
    [a, b] = d.b;
  const across = new T.Vector3(x - a, 0, z - b).normalize();
  const front = new T.Vector3(-across.z, 0, across.x);
  // Leave room between the municipal shell and recessed glazing.
  const origin = new T.Vector3(
    (x + a) / 2,
    ground,
    (z + b) / 2,
  ).addScaledVector(front, 0.21);
  return new T.Matrix4()
    .makeBasis(across, new T.Vector3(0, 1, 0), front)
    .setPosition(origin);
}

type Streets = Pick<District, "walk" | "road">;
type Height = (x: number, z: number) => number;

// A sidewalk or road farther than this never meets a front path.
const reach = 40;
type Polygons = Point[][][];
const nearby = new WeakMap<Polygons, Map<string, Polygons>>();
/** The polygons within reach of a place, by squares as wide as that reach. */
function around(polygons: Polygons, x: number, z: number) {
  let squares = nearby.get(polygons);
  if (!squares) {
    nearby.set(polygons, (squares = new Map()));
    const tile = (v: number) => Math.floor(v / reach);
    for (const rings of polygons) {
      const xs = rings[0].map((p) => p[0]),
        zs = rings[0].map((p) => p[1]);
      for (let i = tile(Math.min(...xs)) - 1; i <= tile(Math.max(...xs)) + 1; i++)
        for (let j = tile(Math.min(...zs)) - 1; j <= tile(Math.max(...zs)) + 1; j++) {
          const key = i + "/" + j;
          if (!squares.has(key)) squares.set(key, []);
          squares.get(key)!.push(rings);
        }
    }
  }
  return (
    squares.get(Math.floor(x / reach) + "/" + Math.floor(z / reach)) ?? []
  );
}

// Project the polygon boundaries into the façade frame. A ray beginning
// inside the sidewalk has no yard, even if it next hits the opposite curb.
function firstContact(polygons: Polygons, frame: T.Matrix4, u: number) {
  const [ux, , uz, , , , , , vx, , vz, , ox, , oz] = frame.elements;
  let first = Infinity;
  const px = ox + u * ux,
    pz = oz + u * uz;
  for (const rings of around(polygons, px, pz)) {
    let inside = false;
    for (const ring of rings) {
      let [a, b] = ring[ring.length - 1];
      let left = (a - ox) * ux + (b - oz) * uz - u;
      for (let i = 0; i < ring.length; i++) {
        const x = ring[i][0],
          z = ring[i][1];
        const right = (x - ox) * ux + (z - oz) * uz - u;
        if (left > 0 !== right > 0) {
          const t = left / (left - right);
          const depth =
            (a + t * (x - a) - ox) * vx + (b + t * (z - b) - oz) * vz;
          if (depth < 0) inside = !inside;
          else first = Math.min(first, depth);
        }
        left = right;
        a = x;
        b = z;
      }
    }
    if (inside) return 0;
  }
  return first;
}

function approach(
  box: Drawing["boxes"][number],
  frame: T.Matrix4,
  streets: Streets,
  height: Height,
  positions: number[],
  colors: number[],
  walks: Walks,
) {
  const [x, y, z, w, h, depth, color] = box;
  const start = z - depth / 2;
  const near: T.Vector3[] = [],
    far: T.Vector3[] = [];
  const edges: Point[] = [];
  for (const u of [x - w / 2, x, x + w / 2]) {
    const end = firstContact(streets.walk, frame, u);
    // Match the district's 14 m setback search and never cross the road.
    if (end <= start || end > 14 || end >= firstContact(streets.road, frame, u))
      return;
    const contact = new T.Vector3(u, 0, end).applyMatrix4(frame);
    contact.y = height(contact.x, contact.z) + 0.007;
    // On a cross slope the yard can be higher than the wall datum.
    const foot = new T.Vector3(u, y + h / 2, start).applyMatrix4(frame);
    foot.y = Math.max(foot.y, height(foot.x, foot.z) + 0.007);
    near.push(foot);
    far.push(contact);
    edges.push([end, contact.y - frame.elements[13]]);
  }
  // The three sidewalk contacts define the same sloping edge as the mesh.
  const [ux, , uz, , , , , , vx, , vz, , ox, , oz] = frame.elements;
  const long = Math.max(...edges.map(([end]) => end)) - start,
    half = start + long / 2;
  walks.add(ox + ux * x + vx * half, oz + uz * x + vz * half, Math.hypot(long, w) / 2 + 0.6, (a, b) => {
    const u = (a - ox) * ux + (b - oz) * uz - x;
    if (Math.abs(u) > w / 2 + 0.32) return false;
    const v = (a - ox) * vx + (b - oz) * vz;
    const end = T.MathUtils.lerp(
      edges[1][0],
      edges[u < 0 ? 0 : 2][0],
      Math.min(1, (2 * Math.abs(u)) / w),
    );
    return v >= start - 0.32 && v <= end + 0.32;
  });
  const paint = new T.Color(color);
  function quad(a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3) {
    for (const p of [a, b, c, a, c, d]) {
      positions.push(p.x, p.y, p.z);
      colors.push(paint.r, paint.g, paint.b);
    }
  }
  function side(a: T.Vector3, b: T.Vector3) {
    const drop = new T.Vector3(0, -0.22, 0);
    quad(a, a.clone().add(drop), b.clone().add(drop), b);
  }
  // A yard can bulge between the foot and the sidewalk. The slab rises with it.
  let bulges = false;
  const slabs = Math.max(1, Math.ceil((edges[1][0] - start) / 0.7));
  const between = Array.from({ length: slabs - 1 }, (_, i) =>
    near.map((foot, j) => {
      const p = foot.clone().lerp(far[j], (i + 1) / slabs);
      const ground = height(p.x, p.z) + 0.007;
      if (ground > p.y) bulges = true;
      p.y = Math.max(p.y, ground);
      return p;
    }),
  );
  const rows = [near, ...(bulges ? between : []), far];
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1],
      b = rows[i];
    for (let j = 0; j < 2; j++) quad(a[j], b[j], b[j + 1], a[j + 1]);
    side(a[0], b[0]);
    side(b[2], a[2]);
  }
  for (let j = 0; j < 2; j++) {
    side(far[j], far[j + 1]);
    side(near[j + 1], near[j]);
  }
  return ([u, v, d]: XYZ): XYZ => {
    const [end, rise] = edges[u < x ? 0 : 2];
    const t = (d - start) / depth;
    return [u, v + rise * t, start + (end - start) * t];
  };
}

const paints = new Map<string, T.Color>();
/** Reads each colour once: a block names a few dozen, thousands of times over. */
function paint(color: string) {
  let known = paints.get(color);
  if (!known) paints.set(color, (known = new T.Color(color)));
  return known;
}

const thicknesses = new WeakMap<T.Object3D, Float32Array>();
// Shadow maps skip the thinnest. These two hold on to nothing of what made a mesh.
const drawn = new WeakMap<T.Object3D, number>();
const skipFinest: T.Object3D["onBeforeShadow"] = (_, object, __, map) => {
  const mesh = object as T.Object3D as T.InstancedMesh;
  drawn.set(mesh, mesh.count);
  mesh.count = countAbove(thicknesses.get(mesh)!, finest(map));
};
const showAgain: T.Object3D["onAfterShadow"] = (_, object) => {
  (object as T.Object3D as T.InstancedMesh).count = drawn.get(object)!;
};
/** The middle one of a box's three sizes: a bar's width, a board's height. */
function thickness({ elements: e }: T.Matrix4) {
  return [0, 4, 8]
    .map((i) => Math.hypot(e[i], e[i + 1], e[i + 2]))
    .sort((a, b) => a - b)[1];
}
/** How many of the values, which only go down, are at least `least`. */
export function countAbove(values: ArrayLike<number>, least: number) {
  let from = 0,
    to = values.length;
  while (from < to) {
    const middle = (from + to) >> 1;
    if (values[middle] >= least) from = middle + 1;
    else to = middle;
  }
  return from;
}

type Covers = (x: number, z: number) => boolean;
/** The paths and driveways through the yards, found by the squares they touch. */
class Walks {
  private squares = new Map<string, Covers[]>();
  add(x: number, z: number, radius: number, covers: Covers) {
    const tile = (v: number) => Math.floor(v / 8);
    for (let i = tile(x - radius); i <= tile(x + radius); i++)
      for (let j = tile(z - radius); j <= tile(z + radius); j++) {
        const key = i + "/" + j;
        if (!this.squares.has(key)) this.squares.set(key, []);
        this.squares.get(key)!.push(covers);
      }
  }
  covers(x: number, z: number) {
    return Boolean(
      this.squares
        .get(Math.floor(x / 8) + "/" + Math.floor(z / 8))
        ?.some((covers) => covers(x, z)),
    );
  }
}
type Cut = { axis: T.Vector4; span: T.Vector4 };

// The yard and the underlying terrain both cover a driveway below grade.
// Use its own two sidewalk contacts so the cut stops at an oblique curb.
export function cutDriveways(
  material: T.Material,
  cuts: Cut[],
  enabled: T.IUniform<boolean>,
) {
  if (!cuts.length) return;
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  const near = cutsNearby(cuts);
  material.addEventListener("dispose", () => near.dispose());
  material.customProgramCacheKey = () => key + "/driveways/" + cuts.length;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.uniforms.showDrives = enabled;
    shader.uniforms.drivesNear = { value: near };
    shader.uniforms.driveAxis = { value: cuts.map((c) => c.axis) };
    shader.uniforms.driveSpan = { value: cuts.map((c) => c.span) };
    shader.fragmentShader =
      `
      uniform bool showDrives;
      uniform sampler2D drivesNear;
      uniform vec4 driveAxis[${cuts.length}], driveSpan[${cuts.length}];
    ` +
      shader.fragmentShader.replace(
        "void main() {",
        `void main() {
      if (showDrives) {
        vec4 found=texelFetch(drivesNear,ivec2(clamp(groundPoint/${cutCell}.+vec2(${cutsWide / 2}.,${cutsLong / 2}.),vec2(0.),vec2(${cutsWide - 1}.,${cutsLong - 1}.))),0)*255.+.5;
        for (int k=0; k<4 && found[k]>=1.; ++k) {
          vec4 axis=driveAxis[int(found[k])-1], bounds=driveSpan[int(found[k])-1];
          vec2 p=groundPoint-axis.xy;
          float u=dot(p,axis.zw);
          float v=dot(p,vec2(-axis.w,axis.z));
          if (abs(u)<bounds.x && v>bounds.y &&
              v<mix(bounds.z,bounds.w,.5+.5*u/bounds.x)) discard;
        }
      }`,
      );
  };
}

const cutCell = 4,
  cutsWide = 1024,
  cutsLong = 896;
/** For every square of the ground, the numbers of up to four cuts that reach into it. */
export function cutsNearby(cuts: Cut[]) {
  if (cuts.length > 255) throw Error("Too many cuts for one byte each");
  const data = new Uint8Array(cutsWide * cutsLong * 4);
  cuts.forEach(({ axis, span }, n) => {
    const corners = [-span.x, span.x].flatMap((u) =>
      [span.y, Math.max(span.z, span.w)].map((v) => [
        axis.x + u * axis.z - v * axis.w,
        axis.y + u * axis.w + v * axis.z,
      ]),
    );
    const [[i0, i1], [j0, j1]] = [cutsWide, cutsLong].map((count, k) => {
      const at = corners.map((c) => c[k] / cutCell + count / 2);
      return [Math.floor(Math.min(...at)), Math.floor(Math.max(...at))].map(
        (i) => T.MathUtils.clamp(i, 0, count - 1),
      );
    });
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const at = (j * cutsWide + i) * 4;
        const free = [0, 1, 2, 3].find((k) => !data[at + k]);
        if (free === undefined)
          throw Error("More than four cuts in one square");
        data[at + free] = n + 1;
      }
  });
  const texture = new T.DataTexture(data, cutsWide, cutsLong);
  texture.needsUpdate = true;
  return shownOnce(texture);
}

function driveway(
  drive: XYZ,
  frame: T.Matrix4,
  streets: Streets,
  height: Height,
  cuts: Cut[],
  walks: Walks,
  vertices: number[],
  colors: number[],
) {
  const [x, width, floor] = drive;
  const half = width / 2;
  const edges = [x - half, x + half].map((u) =>
    firstContact(streets.walk, frame, u),
  );
  if (
    edges.some(
      (v, i) =>
        v < 0.6 ||
        v > 14 ||
        v >= firstContact(streets.road, frame, i ? x + half : x - half),
    )
  )
    return;
  const pt = (u: number, v: number, h = 0) =>
    new T.Vector3(x + u, h, v).applyMatrix4(frame);
  const origin = pt(0, 0);
  const [ux, , uz] = frame.elements;
  cuts.push({
    axis: new T.Vector4(origin.x, origin.z, ux, uz),
    span: new T.Vector4(half + 0.026, -0.09, ...edges),
  });
  const long = Math.max(...edges),
    middle = pt(0, long / 2);
  walks.add(middle.x, middle.z, Math.hypot(long, width) / 2 + 0.6, (a, b) => {
    const u = (a - origin.x) * ux + (b - origin.z) * uz;
    const v = (b - origin.z) * ux - (a - origin.x) * uz;
    return Math.abs(u) < half + 0.24 && v >= 0 && v <= long;
  });
  function quad(
    a: T.Vector3,
    b: T.Vector3,
    c: T.Vector3,
    d: T.Vector3,
    tint: string,
  ) {
    const color = new T.Color(tint);
    for (const p of [a, b, c, a, c, d]) {
      vertices.push(p.x, p.y, p.z);
      colors.push(color.r, color.g, color.b);
    }
  }
  const far = (u: number, z: number, h = 0) => {
    const p = pt(u, z);
    p.y = height(p.x, p.z) + 0.008 + h;
    return p;
  };
  const start = -0.115;
  const ends = [-half, half].map((u, i) => {
    const v = edges[i],
      outer = u + Math.sign(u) * 0.095;
    const low = pt(u, start, floor + 0.006),
      high = far(u, v);
    const a = far(u, start, 0.055),
      b = far(u, v, 0.015);
    const c = far(outer, v, 0.015),
      d = far(outer, start, 0.055);
    quad(low, high, b, a, "#91877a");
    quad(a, b, c, d, "#c2b7a3");
    quad(d, c, far(outer, v, -0.21), far(outer, start, -0.21), "#807870");
    return { low, high };
  });
  quad(ends[0].low, ends[0].high, ends[1].high, ends[1].low, "#726f69");
}

// Triangles of a flat outline in space, seen along its main axis.
export function flatTriangles(points: T.Vector3[]) {
  const normal = new T.Vector3();
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    normal.x += (p.y - q.y) * (p.z + q.z);
    normal.y += (p.z - q.z) * (p.x + q.x);
    normal.z += (p.x - q.x) * (p.y + q.y);
  });
  const [x, y, z] = normal.toArray().map(Math.abs);
  const flat = points.map((p) =>
    y >= x && y >= z
      ? new T.Vector2(p.x, p.z)
      : x >= z
        ? new T.Vector2(p.y, p.z)
        : new T.Vector2(p.x, p.y),
  );
  return T.ShapeUtils.triangulateShape(flat, []).map((t) =>
    t.map((i) => points[i]),
  );
}

type Rod = (a: XYZ, b: XYZ, size: number, color: string, tall?: number) => void;
type Box = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  depth: number,
  color: string,
  tilt?: number,
  turn?: number,
) => void;

// Open the front of the yard where a path or a driveway crosses it.
export function yardSpans(left: number, right: number, d: Drawing) {
  const gaps: Point[] = [d.path ?? [], d.paths ?? []]
    .flat()
    .map((i) => d.boxes[i])
    .map(([x, , , w]) => [x - w / 2 - 0.12, x + w / 2 + 0.12]);
  for (const [x, w] of driveSpecs(d))
    gaps.push([x - w / 2 - 0.2, x + w / 2 + 0.2]);
  let spans: Point[] = [[left, right]];
  for (const [l, r] of gaps)
    spans = spans.flatMap(([a, b]): Point[] =>
      r <= a || l >= b
        ? [[a, b]]
        : [
            [a, l],
            [r, b],
          ],
    );
  // A shorter piece reads as a stray object on the lawn.
  return spans.filter(([a, b]) => b - a > 1);
}

function yardFront(
  [kind, left, right, tall, color]: NonNullable<Drawing["yard"]>[number],
  d: Drawing,
  frame: T.Matrix4,
  streets: Streets,
  height: Height,
  box: Box,
  rod: Rod,
  hedges: XYZ[],
) {
  const base = frame.elements[13];
  for (const [a, b] of yardSpans(left, right, d)) {
    // It stands on the yard side of the sidewalk and follows both slopes.
    const ends = [a, b].map((u) => {
      const out = firstContact(streets.walk, frame, u) - 0.16;
      const p = new T.Vector3(u, 0, out).applyMatrix4(frame);
      return [u, height(p.x, p.z) - base, out] as XYZ;
    });
    if (ends.some(([, , out]) => !(out > 0.7 && out < 14))) continue;
    const [p, q] = ends;
    const at = (t: number, h: number): XYZ => [
      p[0] + (q[0] - p[0]) * t,
      p[1] + (q[1] - p[1]) * t + h,
      p[2] + (q[2] - p[2]) * t,
    ];
    const run = Math.hypot(q[0] - p[0], q[2] - p[2]);
    const turn = -Math.atan2(q[2] - p[2], q[0] - p[0]);
    if (kind === "hedge") {
      const n = Math.max(1, Math.round(run / 0.42));
      for (let i = 0; i <= n; i++) {
        const v = new T.Vector3(...at(i / n, 0));
        v.z -= 0.3;
        v.applyMatrix4(frame);
        hedges.push([v.x, v.z, tall]);
      }
      continue;
    }
    if (kind === "low_wall") {
      const n = Math.max(1, Math.ceil(run / 1.5));
      for (let i = 0; i < n; i++) {
        const [x, y, z] = at((i + 0.5) / n, 0);
        box(x, y + tall / 2 - 0.1, z, run / n, tall + 0.2, 0.2, color, 0, turn);
        box(x, y + tall + 0.03, z, run / n, 0.06, 0.27, "#c2bbad", 0, turn);
      }
      continue;
    }
    const posts = Math.max(1, Math.round(run / 2));
    const white = kind === "picket_fence";
    for (let i = 0; i <= posts; i++)
      rod(
        at(i / posts, -0.1),
        at(i / posts, tall + 0.05),
        white ? 0.09 : 0.045,
        color,
      );
    for (const h of kind === "chain_link" ? [tall] : [0.12, tall - 0.08])
      rod(at(0, h), at(1, h), white ? 0.05 : 0.03, color);
    if (kind === "chain_link") {
      const n = Math.max(1, Math.round(run / 0.22)),
        lean = Math.min(1, tall / run);
      for (let i = 0; i < n; i++) {
        const t = (i / n) * (1 - lean);
        rod(at(t, 0.04), at(t + lean, tall), 0.006, color);
        rod(at(t + lean, 0.04), at(t, tall), 0.006, color);
      }
      continue;
    }
    const n = Math.max(1, Math.round(run / (white ? 0.14 : 0.12)));
    for (let i = 1; i < n; i++) {
      const [x, y, z] = at(i / n, tall / 2);
      if (white) box(x, y, z, 0.075, tall - 0.04, 0.02, color, 0, turn);
      else rod(at(i / n, 0.04), at(i / n, tall), 0.016, color);
    }
  }
}

// The corners of one face of a box, and of all but its foot, which never shows from afar.
const face = 6,
  aboveFoot = 30;
function footLast(box: T.BufferGeometry) {
  const i = [...box.index!.array];
  const side = (n: number) => i.slice(n * face, (n + 1) * face);
  // Three builds a box from its right, left, top, bottom, front and back. Here the front comes
  // first, then the top and the sides, the back and the foot.
  return box.setIndex([4, 2, 0, 1, 5, 3].flatMap(side));
}
const hideFoot: T.Object3D["onBeforeRender"] = (_, __, ___, geometry) =>
  geometry.setDrawRange(0, aboveFoot);
const showFoot: T.Object3D["onAfterRender"] = (_, __, ___, geometry) =>
  geometry.setDrawRange(0, Infinity);

/** A front seen from above: the way it faces, and how far along that way it lies. */
type Plane = [x: number, z: number, at: number];
/** What lies flat on the fronts of a square. The first `crest` of its boxes reach the roof. */
const fronts = new WeakMap<
  T.Object3D,
  { planes: Plane[]; crest: number; all: number }
>();
const behind = (planes: Plane[], { x, z }: T.Vector3) =>
  planes.every(([u, w, at]) => u * x + w * z < at);
function showsFront(this: T.Object3D, eye: T.Vector3) {
  const { planes, crest } = fronts.get(this)!;
  return crest > 0 || !behind(planes, eye);
}
const eye = new T.Vector3();
const faceEye: T.Object3D["onBeforeRender"] = function (
  this: T.Object3D,
  render,
  _,
  camera,
  geometry,
) {
  const mesh = this as T.InstancedMesh;
  const { planes, crest } = fronts.get(mesh)!;
  eye.setFromMatrixPosition(camera.matrixWorld);
  if (behind(planes, eye)) {
    // From behind, the house hides all but the back of what reaches its roof.
    mesh.count = crest;
    geometry.setDrawRange(face, aboveFoot - face);
    return;
  }
  const { center, radius } = mesh.boundingSphere!;
  const away = center.distanceTo(eye) - radius;
  // The reveals around the windows are gone long before the windows are.
  const flat = 0.3 < 1.4 * fineness.share * away * pixelAt(render, camera);
  geometry.setDrawRange(0, flat ? face : aboveFoot - face);
};
const onlyCrest: T.Object3D["onBeforeShadow"] = (_, object) => {
  const mesh = object as T.Object3D as T.InstancedMesh;
  mesh.count = fronts.get(mesh)!.crest;
};
function showAll(this: T.Object3D) {
  const mesh = this as T.InstancedMesh;
  mesh.count = fronts.get(mesh)!.all;
  mesh.geometry.setDrawRange(0, Infinity);
}

// The same box, with the surface of every wall it is drawn for.
function surfaced(
  unit: T.BufferGeometry,
  walls: [T.Matrix4, string, number][],
) {
  const geometry = new T.BufferGeometry().setIndex(unit.index);
  for (const name of ["position", "normal", "uv"])
    geometry.setAttribute(name, unit.attributes[name]);
  return geometry.setAttribute(
    "surface",
    new T.InstancedBufferAttribute(
      new Float32Array(walls.map(([, , tile]) => tile)),
      1,
    ),
  );
}

export function facadeMeshes(
  drawings: Drawing[],
  height: Height,
  masonry: T.Material | undefined,
  streets: Streets,
  // Homes that only appear close by, for one square of `size` metres.
  others: (x: number, z: number, size: number) => Drawing[] = () => [],
  // Whether the details of every home around a spot have arrived.
  ready: (x: number, z: number, near: number) => boolean = () => true,
  snow = { value: 0 },
) {
  const group = new T.Group();
  // Metres of homes drawn in one call.
  const size = 80;
  const tiles = new Map<string, Drawing[]>();
  for (const d of drawings) {
    const key = d.a.map((n) => Math.floor(n / size)).join("/");
    if (!tiles.has(key)) tiles.set(key, []);
    tiles.get(key)!.push(d);
  }
  const cuts: Cut[] = [];
  const hedges: XYZ[] = [];
  const signs: [T.Matrix4, Sign][] = [];
  if (masonry) takeSnow(masonry, snow);
  const solid = takeSnow(new T.MeshLambertMaterial(), snow);
  const walks = new Walks();
  const paths = takeSnow(
    new T.MeshLambertMaterial({ vertexColors: true }),
    snow,
  );
  const unit = keepShape(footLast(new T.BoxGeometry()));
  const up = new T.Vector3(0, 1, 0);
  const treadMaterial = takeSnow(
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    snow,
  );
  type Fit = ReturnType<typeof approach>;
  // The lowest ground under a piece `w` wide, measured from the foot of its house.
  function lowest(frame: T.Matrix4, x: number, w: number, z: number) {
    const ends = [-0.5, 0, 0.5].map((t) => {
      const p = new T.Vector3(x + w * t, 0, z).applyMatrix4(frame);
      return height(p.x, p.z) - frame.elements[13];
    });
    return Math.max(-1.2, Math.min(...ends));
  }
  // Everything that repeats a unit box: walls name a surface, the rest only a colour.
  type Part = [place: T.Matrix4, color: string, surface: number];
  function collect(rows: [Drawing, T.Matrix4, Fit][], planted: XYZ[]) {
    const objects: Part[] = [];
    const walls: Part[] = [];
    for (const [d, frame, fit] of rows) {
      function box(
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        depth: number,
        color: string,
        tilt = 0,
        turn = 0,
        surface?: number,
        roll = 0,
      ) {
        // What stands on the ground reaches down to it where the street slopes.
        const foot = y - h / 2;
        if (!tilt && !roll && Math.abs(foot) < 0.09) {
          const drop = foot - lowest(frame, x, w, z) + 0.06;
          if (drop > 0) {
            h += drop;
            y -= drop / 2;
          }
        }
        const local = new T.Matrix4().makeScale(w, h, depth);
        if (roll) local.premultiply(new T.Matrix4().makeRotationZ(roll));
        if (tilt) local.premultiply(new T.Matrix4().makeRotationX(-tilt));
        if (turn) local.premultiply(new T.Matrix4().makeRotationY(turn));
        local.setPosition(x, y, z);
        local.premultiply(frame);
        if (surface === undefined) objects.push([local, color, 0]);
        else walls.push([local, color, surface]);
      }
      for (const piece of d.wall) {
        const [
          l,
          r,
          b,
          t,
          tint,
          front = 0,
          back = -0.29,
          turn = 0,
          surface = d.surface ?? 0,
        ] = piece;
        if (isShutter(piece, surface))
          box(
            (l + r) / 2,
            (b + t) / 2,
            front + 0.02,
            r - l,
            t - b,
            0.045,
            tint!,
            0,
            turn,
            slats,
          );
        box(
          (l + r) / 2,
          (b + t) / 2,
          (front + back) / 2,
          r - l,
          t - b,
          front - back,
          tint ?? d.brick,
          0,
          turn,
          surface,
        );
      }
      for (const [i, b] of d.boxes.entries())
        if (i !== d.path && !d.paths?.includes(i)) box(...b);
      function rod(a: XYZ, b: XYZ, size: number, color: string, tall?: number) {
        const p = new T.Vector3(...a),
          q = new T.Vector3(...b);
        const axis = q.clone().sub(p),
          length = axis.length();
        if (length < 0.0001) return;
        axis.normalize();
        const turn = new T.Quaternion();
        if (tall === undefined) turn.setFromUnitVectors(up, axis);
        else {
          // A flat bar keeps its narrow side level.
          const level = new T.Vector3().crossVectors(axis, up).normalize();
          const rise = new T.Vector3().crossVectors(level, axis);
          turn.setFromRotationMatrix(
            new T.Matrix4().makeBasis(level, axis, rise),
          );
        }
        const local = new T.Matrix4().compose(
          p.lerp(q, 0.5),
          turn,
          new T.Vector3(size, length, tall ?? size),
        );
        objects.push([local.premultiply(frame), color, 0]);
      }
      for (const [i, r] of d.rods.entries()) {
        if (d.rampRails && i >= d.rampRails[0] && i < d.rampRails[1]) {
          if (fit) rod(fit(r[0]), fit(r[1]), r[2], r[3]);
        } else rod(...r);
      }
      for (const part of d.yard ?? [])
        yardFront(part, d, frame, streets, height, box, rod, planted);
      const lift = ([x, y, z]: XYZ, h: number): XYZ => [x, y + h, z];
      const iron = d.stair?.[2] ?? d.iron;
      for (let i = 1; i < d.flight.length && !d.full; i++) {
        const a = d.flight[i - 1],
          b = d.flight[i];
        for (const side of [0, 1]) {
          const p = a[side],
            q = b[side];
          for (const [h, size] of [
            [-0.075, 0.107],
            [0.14, 0.029],
            [0.98, 0.051],
          ])
            rod(lift(p, h), lift(q, h), size, iron);
          const mid: XYZ = [
            (p[0] + q[0]) / 2,
            (p[1] + q[1]) / 2,
            (p[2] + q[2]) / 2,
          ];
          rod(lift(p, -0.09), lift(p, 0.98), i === 1 ? 0.052 : 0.032, iron);
          rod(lift(mid, -0.09), lift(mid, 0.98), 0.021, iron);
          if (i === d.flight.length - 1) rod(q, lift(q, 0.98), 0.052, iron);
        }
      }
    }
    return { objects, walls };
  }
  function boxes(parts: Part[], textured: boolean) {
    const mesh = new T.InstancedMesh(
      textured ? surfaced(unit, parts) : unit,
      textured ? masonry! : solid,
      parts.length,
    );
    parts.forEach(([matrix, color], i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, paint(color));
    });
    mesh.computeBoundingSphere();
    for (const a of [mesh.instanceMatrix, mesh.instanceColor!]) once(a);
    return mesh;
  }
  function byThickness(parts: Part[], textured: boolean) {
    // The thickest first, so that thin bars can be left out from afar.
    const order = parts
      .map((part) => ({ part, thick: thickness(part[0]) }))
      .sort((a, b) => b.thick - a.thick);
    const mesh = boxes(
      order.map(({ part }) => part),
      textured,
    );
    thicknesses.set(
      mesh,
      Float32Array.from(order, (o) => o.thick),
    );
    mesh.onBeforeShadow = skipFinest;
    mesh.onAfterShadow = showAgain;
    return mesh;
  }
  /** Fronts in full, a few neighbours at a time so that those out of sight are left out. */
  function* instances(rows: Block["fitted"], cell: number) {
    const made = new T.Group();
    const places = new Map<string, Block["fitted"]>();
    for (const row of rows) {
      const { elements: e } = row[1];
      const key = [e[12], e[14]].map((v) => Math.floor(v / cell)).join();
      if (!places.has(key)) places.set(key, []);
      places.get(key)!.push(row);
    }
    for (const neighbours of places.values()) {
      const objects: Part[] = [],
        walls: Part[] = [];
      for (const row of neighbours) {
        const parts = collect([row], []);
        objects.push(...parts.objects);
        walls.push(...parts.walls);
        yield;
      }
      if (objects.length) made.add(byThickness(objects, false));
      yield;
      if (walls.length) made.add(byThickness(walls, Boolean(masonry)));
      yield;
    }
    return made;
  }
  /**
   * Fronts at a distance. What lies flat on them is sorted by the way they face: from behind,
   * only what reaches the roof can show.
   */
  function afar(rows: Block["fitted"], planted: XYZ[]) {
    const made = new T.Group();
    type Side = { crest: Part[]; flat: Part[]; planes: Plane[] };
    const sides = new Map<string, Side>();
    const loose = { objects: [] as Part[], walls: [] as Part[] };
    const out = new T.Vector3();
    // Houses of a square stand along one or two streets.
    let along: number | undefined;
    for (const row of rows) {
      const [d, frame] = row;
      const parts = collect([row], planted);
      const [ox, oy, oz] = frame.elements.slice(12);
      out.setFromMatrixColumn(frame, 2);
      const plane: Plane = [out.x, out.z, out.x * ox + out.z * oz];
      const heading = Math.atan2(out.z, out.x);
      along ??= heading;
      const quarter = Math.round((heading - along) / (Math.PI / 2)) & 3;
      for (const kind of ["objects", "walls"] as const) {
        const key = kind + quarter;
        for (const part of parts[kind]) {
          const e = part[0].elements;
          const deep = Math.hypot(e[8], e[9], e[10]),
            tall = Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9]);
          const straight = out.x * e[8] + out.z * e[10] > 0.999 * deep;
          const reach = out.x * e[12] + out.z * e[14] - plane[2] + deep / 2;
          if (!straight || reach > 0.16) {
            loose[kind].push(part);
            continue;
          }
          let side = sides.get(key);
          if (!side)
            sides.set(key, (side = { crest: [], flat: [], planes: [] }));
          const high = e[13] + tall / 2 > oy + d.height - 0.6;
          side[high ? "crest" : "flat"].push(part);
        }
        sides.get(key)?.planes.push(plane);
      }
    }
    for (const [key, { crest, flat, planes }] of sides) {
      const mesh = boxes(
        [...crest, ...flat],
        key.startsWith("walls") && Boolean(masonry),
      );
      fronts.set(mesh, { planes, crest: crest.length, all: mesh.count });
      Object.assign(mesh, { shows: showsFront });
      mesh.onBeforeRender = faceEye;
      mesh.onAfterRender = showAll;
      mesh.onBeforeShadow = onlyCrest;
      mesh.onAfterShadow = showAll;
      made.add(mesh);
    }
    for (const kind of ["objects", "walls"] as const) {
      if (!loose[kind].length) continue;
      const mesh = byThickness(
        loose[kind],
        kind === "walls" && Boolean(masonry),
      );
      mesh.onBeforeRender = hideFoot;
      mesh.onAfterRender = showFoot;
      made.add(mesh);
    }
    return made;
  }
  /** Leaves out what is far thinner than a pixel. `pixel` is its width a metre away. */
  function look(sight: Sight, pixel: number) {
    for (const { outline, plain, full } of blocks.values())
      for (const made of [outline, plain, full]) {
        if (!made?.visible) continue;
        for (const o of made.children as T.InstancedMesh[]) {
          const thick = thicknesses.get(o);
          if (!thick) continue;
          const { center, radius } = o.boundingSphere!;
          const least =
            fineness.share *
            pixel *
            Math.max(0, center.distanceTo(sight.eye) - radius);
          o.count = countAbove(thick, least);
        }
      }
  }
  type Block = {
    x: number;
    z: number;
    fitted: [Drawing, T.Matrix4, Fit][];
    outline?: T.Group;
    plain?: T.Group;
    full?: T.Group;
    plants?: T.Group;
  };
  function painted(
    vertices: number[],
    colors: number[],
    material: T.Material,
    name: string,
  ) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    if (colors.length)
      g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    const mesh = new T.Mesh(g, material);
    mesh.name = name;
    return mesh;
  }
  const both = takeSnow(
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    snow,
  );
  // What a home keeps at any distance: its paths, driveways, slopes and treads.
  const yards = () => ({
    steps: [] as number[],
    stepColors: [] as number[],
    stepWidths: [] as number[],
    drives: [] as number[],
    driveColors: [] as number[],
    sheets: [] as number[],
    sheetColors: [] as number[],
    pathVertices: [] as number[],
    pathColors: [] as number[],
  });
  type Yards = ReturnType<typeof yards>;
  function settle(rows: Drawing[], walks: Walks, into: Yards) {
    const fitted: Block["fitted"] = [];
    const { steps, stepColors, stepWidths, drives, driveColors } = into;
    const { sheets, sheetColors, pathVertices, pathColors } = into;
    for (const d of rows) {
      const frame = frontageFrame(
        d,
        height((d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2),
      );
      for (const sign of d.signs ?? []) signs.push([frame, sign]);
      for (const drive of driveSpecs(d))
        driveway(
          drive,
          frame,
          streets,
          height,
          cuts,
          walks,
          drives,
          driveColors,
        );
      let fit: Fit;
      // Keep the top flush with the foot of the stair and slope towards the sidewalk.
      for (const i of [d.path ?? [], d.paths ?? []].flat())
        fit = approach(
          d.boxes[i],
          frame,
          streets,
          height,
          pathVertices,
          pathColors,
          walks,
        );
      fitted.push([d, frame, fit]);
      for (const [color, points] of d.sheets ?? []) {
        const paint = new T.Color(color);
        const outline = points.map((p) => new T.Vector3(...p));
        for (const triangle of flatTriangles(outline))
          for (const p of triangle) {
            const q = p.clone().applyMatrix4(frame);
            sheets.push(q.x, q.y, q.z);
            sheetColors.push(paint.r, paint.g, paint.b);
          }
      }
      for (let i = 1; i < d.flight.length; i++) {
        const a = d.flight[i - 1],
          b = d.flight[i];
        const top = b[0][1] + (a[0][1] - b[0][1]) * 0.52;
        const outline = [a[0], a[1], b[1], b[0]];
        const vertices = [top, top - 0.048].flatMap((h) =>
          outline.map(([x, , z]) =>
            new T.Vector3(x, h, z).applyMatrix4(frame).toArray(),
          ),
        );
        if (d.stair?.[1])
          vertices.push(
            ...[a[0], a[1]].map(([x, , z]) =>
              new T.Vector3(x, 2 * top - a[0][1], z)
                .applyMatrix4(frame)
                .toArray(),
            ),
            ...[a[1], a[0]].map(([x, y, z]) =>
              new T.Vector3(x, y, z).applyMatrix4(frame).toArray(),
            ),
          );
        const paint = new T.Color(d.stair?.[0] ?? "#58544d");
        for (const [p, q, r, s] of [
          [0, 1, 2, 3],
          [7, 6, 5, 4],
          [0, 4, 5, 1],
          [1, 5, 6, 2],
          [2, 6, 7, 3],
          [3, 7, 4, 0],
          ...(d.stair?.[1] ? [[8, 9, 10, 11]] : []),
        ])
          for (const j of [p, q, r, p, r, s]) {
            steps.push(...vertices[j]);
            stepColors.push(paint.r, paint.g, paint.b);
          }
        // The tread itself, its thin edges and underside, then the riser.
        stepWidths.push(0.25, ...Array<number>(5).fill(0.05));
        if (d.stair?.[1]) stepWidths.push(0.18);
      }
    }
    return fitted;
  }
  function pave({
    steps,
    stepColors,
    stepWidths,
    drives,
    driveColors,
    sheets,
    sheetColors,
    pathVertices,
    pathColors,
  }: Yards) {
    const made: T.Mesh[] = [];
    if (pathVertices.length)
      made.push(painted(pathVertices, pathColors, paths, "approaches"));
    if (drives.length)
      made.push(painted(drives, driveColors, both, "driveways"));
    if (sheets.length) made.push(painted(sheets, sheetColors, both, "slopes"));
    if (steps.length) {
      const { geometry } = painted(steps, stepColors, treadMaterial, "treads");
      geometry.setIndex(
        new T.BufferAttribute(
          new Uint32Array(steps.length / 3).map((_, i) => i),
          1,
        ),
      );
      for (const mesh of pieces(geometry, treadMaterial, {
        cell: 2 * size,
        size: (t) => stepWidths[t >> 1],
      })) {
        mesh.name = "treads";
        made.push(mesh);
      }
    }
    return made;
  }
  const blocks = new Map<string, Block>();
  // Four by four squares share their paths and stairs.
  const regions = new Map<string, Yards>();
  for (const [key, rows] of tiles) {
    const [x, z] = key.split("/").map(Number);
    const region = [x, z].map((n) => Math.floor(n / 4)).join("/");
    if (!regions.has(region)) regions.set(region, yards());
    const fitted = settle(rows, walks, regions.get(region)!);
    const outline = afar(fitted, hedges);
    outline.name = "outline";
    group.add(outline);
    blocks.set(key, { x, z, outline, fitted });
  }
  for (const region of regions.values())
    for (const mesh of pave(region)) group.add(mesh);
  // Leaves of the shrubs along the fronts, once the gardens have grown them.
  let foliage: { shape: T.BufferGeometry; leaves: T.Material } | undefined,
    winter = false;
  function garden(rows: Block["fitted"]) {
    const plants = new T.Group();
    plants.name = "plants";
    const leafy: [T.Matrix4, string][] = [],
      plain: [T.Matrix4, string][] = [];
    for (const [d, frame] of rows) {
      if (!d.plants?.length) continue;
      const base = frame.elements[13];
      const clumps = arrange(
        d,
        (u) => firstContact(streets.walk, frame, u),
        (u, v) => {
          const p = new T.Vector3(u, 0, v).applyMatrix4(frame);
          return height(p.x, p.z) - base;
        },
      );
      for (const { at, w, h, color, shape, turn } of clumps) {
        const [x, y, z] = at;
        // A crown starts well above its own foot.
        const [middle, tall] =
          shape === "leaf"
            ? [y - h * 0.47, h * 1.52]
            : shape === "blade"
              ? [y + h / 2, h]
              : [y + h * (shape === "box" ? 0.5 : 0.2), h];
        const m = new T.Matrix4().makeRotationY(turn);
        if (shape === "blade") {
          const lean = new T.Matrix4().makeRotationX(0.22);
          m.multiply(lean);
        }
        m.scale(new T.Vector3(w, tall, w)).setPosition(x, middle, z);
        (shape === "leaf" ? leafy : plain).push([m.premultiply(frame), color]);
      }
    }
    const add = (
      parts: [T.Matrix4, string][],
      shape: T.BufferGeometry,
      material: T.Material,
    ) => {
      if (!parts.length) return;
      const mesh = new T.InstancedMesh(shape, material, parts.length);
      parts.forEach(([m, color], i) => {
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, paint(color));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      plants.add(mesh);
    };
    add(plain, unit, solid);
    if (foliage) add(leafy, foliage.shape, foliage.leaves);
    plants.visible = !winter;
    return plants;
  }
  function* build(block: Block) {
    const own = yards();
    const guests = settle(others(block.x, block.z, size), new Walks(), own);
    yield;
    const rows: Block["fitted"] = [];
    for (const [d, frame, fit] of [...block.fitted, ...guests]) {
      rows.push([craft(d), frame, fit]);
      yield;
    }
    const full = yield* instances(rows, size / 3);
    full.name = "full";
    yield;
    block.plants = garden(rows);
    group.add(block.plants);
    const made = pave(own);
    if (made.length) full.add(...made);
    for (const o of full.children) o.castShadow = o.receiveShadow = true;
    group.add((block.full = full));
  }
  function* simplify(block: Block) {
    const plain = yield* instances(block.fitted, size / 2);
    plain.name = "plain";
    for (const o of plain.children) o.castShadow = o.receiveShadow = true;
    group.add((block.plain = plain));
  }
  // The block being drawn, a few milliseconds a frame.
  let work: Generator<void, void> | undefined;
  function release(made: T.Group) {
    for (const o of made.children as T.Mesh[]) {
      if (o.geometry !== unit) o.geometry.dispose();
      if (o instanceof T.InstancedMesh) o.dispose();
    }
    group.remove(made);
  }
  function drop(block: Block) {
    release(block.full!);
    for (const o of block.plants!.children as T.InstancedMesh[]) o.dispose();
    group.remove(block.plants!);
    block.full = block.plants = undefined;
  }
  let spot: [x: number, z: number, near: number, middle: number] | undefined;
  // Homes within `near` metres of a spot are drawn in full, those within `middle`
  // metres as plain blocks and the others in outline.
  function focus(x: number, z: number, near = 90, middle = 240) {
    if (!masonry) return;
    spot = [x, z, near, middle];
    const tile = (v: number) => Math.floor(v / size);
    for (let i = tile(x - near); i <= tile(x + near); i++)
      for (let j = tile(z - near); j <= tile(z + near); j++) {
        const key = i + "/" + j;
        if (!blocks.has(key)) blocks.set(key, { x: i, z: j, fitted: [] });
      }
  }
  /**
   * Draws one more block, the nearest first, as the last call to `focus` asked for. Blocks
   * keep their former look until their turn. Takes about `budget` milliseconds. Says whether
   * there was something to do.
   */
  function advance(budget = Infinity) {
    if (!spot) return false;
    const until = performance.now() + budget;
    while (work) {
      if (work.next().done) work = undefined;
      else if (performance.now() > until) return true;
    }
    const [x, z, near, middle] = spot;
    const rows = [...blocks.values()]
      .map((block) => ({
        block,
        away: Math.hypot(
          Math.max(0, block.x * size - x, x - (block.x + 1) * size),
          Math.max(0, block.z * size - z, z - (block.z + 1) * size),
        ),
      }))
      .sort((a, b) => a.away - b.away);
    let built = false;
    for (const { block, away } of rows) {
      const loaded =
        away < middle &&
        ready((block.x + 0.5) * size, (block.z + 0.5) * size, size / 2 + 30);
      const close = loaded && away < near;
      if (!built && close && !block.full) {
        work = build(block);
        built = true;
      }
      if (block.full && away > near + size) drop(block);
      const whole = close && Boolean(block.full);
      if (block.full) block.full.visible = whole;
      if (block.plants) block.plants.visible = whole && !winter;
      if (block.outline) {
        if (!built && loaded && !close && !block.plain) {
          work = simplify(block);
          built = true;
        }
        if (block.plain && away > middle + size) {
          release(block.plain);
          block.plain = undefined;
        }
        const plainly = loaded && !whole && Boolean(block.plain);
        if (block.plain) block.plain.visible = plainly;
        block.outline.visible = !whole && !plainly;
      }
    }
    if (!built) spot = undefined;
    return true;
  }
  return Object.assign(group, {
    signs,
    cuts,
    hedges,
    focus,
    advance,
    /** Whether blocks are still to be drawn. */
    waiting: () => Boolean(spot),
    look,
    grow(shape: T.BufferGeometry, leaves: T.Material) {
      foliage = { shape, leaves };
    },
    setWinter(on: boolean) {
      winter = on;
      for (const { full, plants } of blocks.values())
        if (plants) plants.visible = Boolean(full?.visible) && !on;
    },
    canPlant: (x: number, z: number) => !walks.covers(x, z),
  });
}
