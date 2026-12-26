import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { folded, writePlaces, writeTints, type Folded } from "./folded.ts";
import type { Thing } from "./roofs.ts";
import { shareOut } from "./crossings.ts";
import type { Fronts, Whole } from "./facades.ts";
import type { Sight } from "./sight.ts";
import { finest } from "./light.ts";

// Shades between 0 and 1 are kept as they are; the instance gives the colour.
function paint(g: T.BufferGeometry, tone: number | string) {
  const color =
    typeof tone === "number"
      ? new T.Color().setScalar(tone)
      : new T.Color(tone);
  const plain = g.index ? g.toNonIndexed() : g;
  plain.deleteAttribute("uv");
  const n = plain.attributes.position.count;
  // A negative red marks parts that keep their own colour.
  const own = typeof tone === "string";
  plain.setAttribute(
    "shade",
    new T.Float32BufferAttribute(
      Array.from({ length: n }, () => [
        color.r,
        color.g,
        color.b,
        own ? 1 : 0,
      ]).flat(),
      4,
    ),
  );
  return plain;
}
const block = (
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  tone: number | string = 1,
) => paint(new T.BoxGeometry(w, h, d).translate(x, y, z), tone);
const tube = (
  r: number,
  s: number,
  h: number,
  x: number,
  y: number,
  z: number,
  tone: number | string = 1,
  sides = 8,
) => paint(new T.CylinderGeometry(r, s, h, sides).translate(x, y, z), tone);
/** A box whose top is smaller than its foot. */
const taper = (
  w: number,
  d: number,
  top: number,
  h: number,
  x: number,
  y: number,
  z: number,
  tone: number | string = 1,
) => {
  const g = new T.CylinderGeometry(
    Math.SQRT1_2 * top,
    Math.SQRT1_2,
    h,
    4,
    1,
  ).rotateY(Math.PI / 4);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return paint(flat.scale(w, 1, d).translate(x, y, z), tone);
};
/** A box or a taper without its foot, or without both ends. */
const sheath = (
  w: number,
  d: number,
  top: number,
  h: number,
  x: number,
  y: number,
  z: number,
  tone: number | string = 1,
  open = false,
) => {
  const g = taper(w, d, top, h, x, y, z, tone);
  // Four sides of two triangles come first, then the four triangles of the top.
  for (const name of Object.keys(g.attributes)) {
    const a = g.attributes[name];
    g.setAttribute(
      name,
      new T.BufferAttribute(
        a.array.slice(0, (open ? 24 : 36) * a.itemSize) as Float32Array,
        a.itemSize,
      ),
    );
  }
  return g;
};
const disc = (
  r: number,
  x: number,
  y: number,
  z: number,
  tone: number | string,
) =>
  paint(
    new T.CircleGeometry(r, 12).rotateX(-Math.PI / 2).translate(x, y, z),
    tone,
  );

// A slanting bar from the top of a stair to its foot, `lift` above its treads.
const beam = (x: number, lift: number, thick: number) => {
  const g = new T.BoxGeometry(0.05, thick, 1).toNonIndexed();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++)
    p.setY(i, p.getY(i) + 0.5 - p.getZ(i) + lift);
  return paint(g.translate(x, 0, 0), 0.85);
};

// Bars between a rail and its foot, which hide their ends. They cover a sixth of the metre.
const pickets = (count: number) =>
  Array.from({ length: count }, (_, i) =>
    paint(
      new T.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 0.88, 4, 1, true)
        .rotateY(Math.PI / 4)
        .toNonIndexed()
        .scale(0.176 / count, 1, 0.022)
        .translate((i + 0.5) / count - 0.5, 0.54, 0),
      1,
    ),
  );

const stringers = () =>
  [
    [-0.02, 0.09],
    [0.32, 0.022],
  ].flatMap(([lift, thick]) =>
    [-0.47, 0.47].map((x) => beam(x, lift, thick)),
  );
/** One flat side of the treads of a stair: the upper (-1) or the lower (1). */
const treads = (side: number) =>
  Array.from({ length: 11 }, (_, i) =>
    paint(
      new T.PlaneGeometry(0.94, 0.1)
        .rotateX((side * Math.PI) / 2)
        .translate(0, (i + 0.5) / 11 + 0.01, 0.5 - (i + 0.5) / 11),
      1,
    ),
  );

const dark = "#1b1d1e";
// Every shape stands on y = 0 and fits a box of one metre; plants are stretched to size.
const shapes: Record<string, () => T.BufferGeometry[]> = {
  vent: () => [
    tube(0.055, 0.055, 0.44, 0, 0.22, 0, 1, 7),
    tube(0.06, 0.2, 0.09, 0, 0.045, 0, 0.7, 8),
    disc(0.042, 0, 0.442, 0, dark),
  ],
  // The square aluminium ventilators that crown most of the city's homes.
  hood: () => [
    block(0.52, 0.34, 0.52, 0, 0.17, 0, 0.62),
    block(0.74, 0.05, 0.74, 0, 0.37, 0),
    block(0.6, 0.3, 0.6, 0, 0.54, 0, 0.3),
    ...[0.44, 0.54, 0.64].map((y) =>
      taper(0.76, 0.76, 0.84, 0.05, 0, y, 0, 0.95),
    ),
    taper(0.84, 0.84, 0.72, 0.1, 0, 0.76, 0),
  ],
  skylight: () => [
    block(1, 0.2, 1, 0, 0.1, 0, "#8e9190"),
    taper(0.92, 0.92, 0.8, 0.1, 0, 0.25, 0, 0.8),
    taper(0.72, 0.72, 0.45, 0.07, 0, 0.33, 0, 0.92),
  ],
  hatch: () => [
    block(0.92, 0.34, 0.92, 0, 0.17, 0, 0.72),
    taper(1.02, 1.02, 0.94, 0.09, 0, 0.385, 0),
    block(0.3, 0.05, 0.04, 0, 0.3, 0.49, dark),
  ],
  condenser: () => [
    block(1, 0.07, 0.12, 0, 0.035, -0.36, "#5b5046"),
    block(1, 0.07, 0.12, 0, 0.035, 0.36, "#5b5046"),
    block(0.94, 0.78, 0.94, 0, 0.47, 0, 0.42),
    ...[0.16, 0.3, 0.44, 0.58, 0.72].map((y) =>
      block(1, 0.035, 1, 0, y, 0, 0.9),
    ),
    block(1.02, 0.07, 1.02, 0, 0.875, 0),
    disc(0.39, 0, 0.915, 0, dark),
    disc(0.1, 0, 0.925, 0, 0.7),
  ],
  plant: () => [
    // A curb of flashed sheet metal carries it over the felt.
    block(1.06, 0.05, 1.06, 0, 0.025, 0, "#5f605e"),
    block(0.98, 0.14, 0.94, 0, 0.1, 0, "#85888a"),
    block(1, 0.76, 1, 0, 0.54, 0),
    block(1.01, 0.03, 1.02, 0, 0.92, 0, 0.8),
    block(0.015, 0.7, 1.012, -0.18, 0.52, 0, 0.5),
    block(0.015, 0.7, 1.012, 0.2, 0.52, 0, 0.5),
    block(0.24, 0.42, 1.014, 0.34, 0.6, 0, 0.32),
    taper(0.12, 0.8, 0.5, 0.3, -0.54, 0.62, 0, 0.75),
    disc(0.16, 0.32, 0.942, 0, dark),
    disc(0.16, -0.06, 0.942, 0, dark),
  ],
  drain: () => [
    tube(0.5, 0.5, 0.05, 0, 0.025, 0, "#77797a", 10),
    tube(0.16, 0.28, 0.24, 0, 0.15, 0, dark, 8),
  ],
  duct: () => [
    block(1, 0.8, 1, 0, 0.8, 0),
    ...[-0.35, 0, 0.35].map((x) => block(0.015, 0.86, 1.08, x, 0.8, 0, 0.75)),
    ...[-0.42, 0.42].map((x) => block(0.03, 0.42, 0.9, x, 0.2, 0, 0.4)),
    block(0.12, 0.85, 1, -0.46, 0.42, 0, 0.9),
  ],
  chimney: () => [
    block(1, 0.92, 1, 0, 0.46, 0),
    block(1.14, 0.07, 1.18, 0, 0.945, 0, "#a39f95"),
    tube(0.14, 0.16, 0.2, -0.2, 1.06, 0, "#8d5a41", 8),
    tube(0.14, 0.16, 0.16, 0.22, 1.04, 0, "#8d5a41", 8),
    disc(0.11, -0.2, 1.162, 0, dark),
    disc(0.11, 0.22, 1.122, 0, dark),
  ],
  // Before a wall, z runs away from it.
  deck: () => [block(1, 1, 1, 0, 0.5, 0)],
  rail: () => [
    block(1, 0.05, 0.06, 0, 0.99, 0),
    block(1, 0.04, 0.035, 0, 0.1, 0),
  ],
  balusters: () => pickets(8),
  post: () => [block(0.1, 1, 0.1, 0, 0.5, 0)],
  pipe: () => [
    block(0.075, 1, 0.075, 0, 0.5, 0),
    block(0.075, 0.06, 0.22, 0, 0.02, 0.1),
  ],
  flight: () => [
    ...Array.from({ length: 11 }, (_, i) =>
      block(0.94, 0.02, 0.1, 0, (i + 0.5) / 11, 0.5 - (i + 0.5) / 11),
    ),
    ...stringers(),
  ],
  dish: () => [
    tube(0.02, 0.02, 0.8, 0, 0.4, 0, 0.6, 5),
    paint(
      new T.SphereGeometry(0.5, 10, 3, 0, 6.2832, 0, 0.62)
        .translate(0, -0.42, 0)
        .rotateX(-1)
        .rotateY(0)
        .translate(0, 0.85, 0.08),
      1,
    ),
    paint(
      new T.BoxGeometry(0.02, 0.02, 0.4).rotateX(0.5).translate(0, 0.72, -0.2),
      0.5,
    ),
  ],
};
type Shape = () => T.BufferGeometry[];
/**
 * The same things seen from so many metres on, where a bar or a rim is less than a pixel wide
 * and nobody looks at them from below. The nearest first.
 */
const distant: Record<string, [from: number, shape: Shape][]> = {
  balusters: [
    [140, () => pickets(3)],
    // Flat bars, seen from both sides.
    [
      260,
      () =>
        [0, Math.PI].flatMap((turn) =>
          [-1, 0, 1].map((i) =>
            paint(
              new T.PlaneGeometry(0.0587, 0.88)
                .rotateY(turn)
                .translate(i / 3, 0.54, 0),
              1,
            ),
          ),
        ),
    ],
  ],
  rail: [
    [
      110,
      () => [
        sheath(1, 0.06, 1, 0.05, 0, 0.99, 0),
        sheath(1, 0.035, 1, 0.04, 0, 0.1, 0, 1, true),
      ],
    ],
    [200, () => [sheath(1, 0.06, 1, 0.05, 0, 0.99, 0)]],
  ],
  post: [[90, () => [sheath(0.1, 0.1, 1, 1, 0, 0.5, 0, 1, true)]]],
  deck: [[90, () => [sheath(1, 1, 1, 1, 0, 0.5, 0)]]],
  vent: [
    [
      150,
      () => [
        sheath(0.1, 0.1, 1, 0.44, 0, 0.22, 0),
        sheath(0.34, 0.34, 0.3, 0.09, 0, 0.045, 0, 0.7),
      ],
    ],
    [260, () => [sheath(0.1, 0.1, 1, 0.44, 0, 0.22, 0)]],
  ],
  hood: [
    [
      170,
      () => [
        sheath(0.52, 0.52, 1, 0.34, 0, 0.17, 0, 0.62, true),
        sheath(0.74, 0.74, 1, 0.05, 0, 0.37, 0),
        sheath(0.74, 0.74, 0.92, 0.3, 0, 0.55, 0, 0.72, true),
        sheath(0.84, 0.84, 0.72, 0.1, 0, 0.76, 0),
      ],
    ],
    [
      330,
      () => [
        sheath(0.52, 0.52, 1, 0.34, 0, 0.17, 0, 0.62, true),
        sheath(0.78, 0.78, 0.86, 0.46, 0, 0.58, 0, 0.8),
      ],
    ],
  ],
  skylight: [
    [
      170,
      () => [
        sheath(1, 1, 1, 0.2, 0, 0.1, 0, "#8e9190"),
        sheath(0.92, 0.92, 0.62, 0.15, 0, 0.275, 0, 0.88),
      ],
    ],
  ],
  condenser: [
    [
      200,
      () => [
        sheath(0.98, 0.98, 1, 0.78, 0, 0.47, 0, 0.55, true),
        sheath(1.02, 1.02, 1, 0.07, 0, 0.875, 0),
        paint(
          new T.CircleGeometry(0.39, 8)
            .rotateX(-Math.PI / 2)
            .translate(0, 0.925, 0),
          dark,
        ),
      ],
    ],
  ],
  chimney: [
    [
      150,
      () => [
        sheath(1, 1, 1, 0.92, 0, 0.46, 0, 1, true),
        sheath(1.14, 1.18, 1, 0.07, 0, 0.945, 0, "#a39f95"),
        sheath(0.25, 0.25, 0.9, 0.2, -0.2, 1.06, 0, "#8d5a41"),
        sheath(0.25, 0.25, 0.9, 0.16, 0.22, 1.04, 0, "#8d5a41"),
      ],
    ],
  ],
  flight: [
    [110, () => [...treads(-1), ...stringers()]],
    [220, () => [...treads(-1), ...stringers().slice(0, 2)]],
  ],
};
// A shadow comes from the faces turned away from the sun, and shows no detail.
const cast: Record<string, Shape> = {
  ...Object.fromEntries(
    ["vent", "hood", "skylight", "condenser", "chimney"].map((name) => [
      name,
      distant[name][0][1],
    ]),
  ),
  flight: () => [...treads(1), ...stringers()],
};
// What still shows from high above.
const large = new Set(["plant", "duct", "chimney", "condenser"]);

function shader(material: T.Material, snow: { value: number }) {
  material.onBeforeCompile = (s) => {
    s.uniforms.snow = snow;
    s.vertexShader =
      "attribute vec4 shade;\nvarying vec4 part;\nvarying float up;\n" +
      s.vertexShader.replace(
        "#include <uv_vertex>",
        "#include <uv_vertex>\npart=shade;up=normal.y;",
      );
    s.fragmentShader =
      "uniform float snow;\nvarying vec4 part;\nvarying float up;\n" +
      s.fragmentShader.replace(
        "#include <color_fragment>",
        `diffuseColor.rgb=part.a>.5 ? part.rgb : vColor.rgb*part.rgb;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.82,.87),snow*.92*smoothstep(.45,.8,up));`,
      );
  };
}

// How far each kind reaches: metres for every metre of camera range, and at most.
const reaches: Record<string, [number, number]> = {
  balusters: [0.9, 110],
  pipe: [1.2, 200],
  vent: [1.2, 300],
  drain: [1.2, 160],
  hood: [1.2, 260],
  dish: [1.2, 260],
  rail: [1.2, 360],
  post: [1.2, 300],
  flight: [1.2, 260],
};
// How thick the kinds are that a coarse shadow map can miss.
const thin: Record<string, number> = {
  rail: 0.05,
  post: 0.1,
  pipe: 0.075,
  vent: 0.11,
  dish: 0.1,
};
const crowd = 9000;
const cell = 40;
/** What one block of buildings has of one kind in a square of 40 m. */
export type Chunk = {
  kind: string;
  x: number;
  z: number;
  street: boolean;
  packed: Packed;
};
type Packed = {
  /** The places and tints of the block, and which of them are of this kind and square. */
  block: Required<Folded>;
  from: number;
  count: number;
  ball: T.Sphere;
  /** The square of fronts that it belongs to, if any. */
  square?: string;
};
type Drawn = T.InstancedMesh<T.BufferGeometry, T.Material>;

const colors = new Map<string, T.Color>();
const colorOf = (name: string) => {
  let color = colors.get(name);
  if (!color) colors.set(name, (color = new T.Color(name)));
  return color;
};
const turn = new T.Quaternion(),
  up = new T.Vector3(0, 1, 0),
  at = new T.Vector3(),
  size = new T.Vector3(),
  matrix = new T.Matrix4();
/** Writes where the things stand from place number `from` on, and says around where that is. */
function lay(things: Thing[], places: Float32Array, tints: Float32Array, from: number) {
  const box = new T.Box3();
  things.forEach((t, i) => {
    turn.setFromAxisAngle(up, t.turn);
    matrix
      .compose(at.set(t.x, t.y, t.z), turn, size.set(...t.size))
      .toArray(places, (from + i) * 16);
    colorOf(t.color).toArray(tints, (from + i) * 3);
    const wide = Math.max(t.size[0], t.size[2]);
    box.expandByPoint(at.subScalar(wide));
    box.expandByPoint(
      at.set(t.x + wide, t.y + Math.max(wide, t.size[1] * 1.3), t.z + wide),
    );
  });
  return box.getBoundingSphere(new T.Sphere());
}
/** Sorts the things of one block of buildings into squares, as numbers. */
export function chunksOf(things: Thing[]): Chunk[] {
  const chunks = new Map<
    string,
    Omit<Chunk, "packed"> & { things: Thing[] }
  >();
  const add = (kind: string, t: Thing) => {
    const i = Math.floor(t.x / cell),
      j = Math.floor(t.z / cell),
      key = [kind, i, j, Boolean(t.street)].join();
    let chunk = chunks.get(key);
    if (!chunk)
      chunks.set(
        key,
        (chunk = {
          kind,
          x: (i + 0.5) * cell,
          z: (j + 0.5) * cell,
          street: Boolean(t.street),
          things: [],
        }),
      );
    chunk.things.push(t);
  };
  for (const t of things) {
    add(t.kind, t);
    if (t.kind === "rail") for (const bar of bars(t)) add("balusters", bar);
  }
  // Tens of thousands of things stay in memory, so those of a block share their lists of numbers.
  const all = [...chunks.values()],
    many = all.reduce((n, { things }) => n + things.length, 0),
    places = new Float32Array(many * 16),
    tints = new Float32Array(many * 3);
  let from = 0;
  const laid = all.map(({ things, ...chunk }) => {
    const row = { chunk, from, count: things.length, ball: lay(things, places, tints, from) };
    from += things.length;
    return row;
  });
  const block = folded(places, tints) as Required<Folded>;
  return laid.map(({ chunk, ...own }) => ({ ...chunk, packed: { block, ...own } }));
}

/** What stands on roofs and hangs on walls. Small things are only drawn around the view. */
export function outfit(snow: { value: number }) {
  const group = new T.Group();
  const material = new T.MeshLambertMaterial();
  shader(material, snow);
  const held = new Map<string, Chunk[]>();

  /** A mesh that is given whole chunks at a time. */
  function pile(geometry: T.BufferGeometry, name: string) {
    let mesh: Drawn | undefined,
      filled: Packed[] = [];
    return {
      get mesh() {
        return mesh;
      },
      fill(chunks: Packed[], dress: (mesh: Drawn) => void) {
        if (
          chunks.length === filled.length &&
          chunks.every((c, i) => c === filled[i])
        )
          return;
        filled = chunks;
        const count = chunks.reduce((n, c) => n + c.count, 0);
        if (!mesh || mesh.instanceMatrix.count < count) {
          if (!count) return;
          if (mesh) {
            group.remove(mesh);
            mesh.dispose();
          }
          mesh = new T.InstancedMesh(
            geometry,
            material,
            Math.ceil(count * 1.4) + 32,
          );
          mesh.setColorAt(0, new T.Color("#ffffff"));
          mesh.name = name;
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;
          dress(mesh);
          group.add(mesh);
        }
        const { instanceMatrix: places, instanceColor: tints } = mesh;
        let n = 0;
        for (const c of chunks) {
          writePlaces(c.block, c.from, c.count, places.array as Float32Array, n);
          writeTints(c.block.tints, c.from, c.count, tints!.array as Float32Array, n);
          n += c.count;
        }
        mesh.count = n;
        mesh.visible = n > 0;
        for (const a of [places, tints!]) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, n * a.itemSize);
          a.needsUpdate = true;
        }
      },
    };
  }
  type Kind = {
    chunks: Packed[];
    /** Those that cast a shadow. */
    thrown: Packed[];
    /** One for each distance, the nearest first. */
    seen: {
      from: number;
      pile: ReturnType<typeof pile>;
      /** What gives way to a square of fronts, and what takes its place. */
      passing: ReturnType<typeof pile>[];
    }[];
    shade?: ReturnType<typeof pile>;
    thin: number;
  };
  const kinds = new Map<string, Kind>();
  const piles = (geometry: T.BufferGeometry, name: string) => ({
    pile: pile(geometry, name),
    passing: [pile(geometry, `${name} leaving`), pile(geometry, `${name} coming`)],
  });
  function kindOf(name: string) {
    let kind = kinds.get(name);
    if (!kind) {
      const geometry = mergeGeometries(shapes[name]())!;
      kind = {
        chunks: [],
        thrown: [],
        seen: [
          { from: 0, ...piles(geometry, name) },
          ...(distant[name] ?? []).map(([from, shape]) => ({
            from,
            ...piles(mergeGeometries(shape())!, `${name} from ${from} m`),
          })),
        ],
        shade:
          name === "balusters"
            ? undefined
            : pile(
                cast[name] ? mergeGeometries(cast[name]())! : geometry,
                name + " shade",
              ),
        thin: thin[name] ?? 1,
      };
      kinds.set(name, kind);
    }
    return kind;
  }
  /** Only the shadow maps draw this one, as far as the light's own view reaches. */
  const shadeOnly = (kind: Kind) => (mesh: Drawn) => {
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    Object.assign(mesh, { shows: () => false });
    const frustum = new T.Frustum(),
      view = new T.Matrix4();
    let all = 0;
    mesh.onBeforeRender = () => {
      if (mesh.count) all = mesh.count;
      mesh.count = 0;
    };
    mesh.onAfterRender = () => void (mesh.count = all);
    mesh.onBeforeShadow = (_, __, ___, light) => {
      all = mesh.count;
      if (kind.thin < finest(light)) {
        mesh.count = 0;
        return;
      }
      frustum.setFromProjectionMatrix(
        view.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse),
      );
      // Chunks lie in the order of their distance.
      let n = 0,
        last = 0;
      for (const c of kind.thrown) {
        n += c.count;
        if (frustum.intersectsSphere(c.ball)) last = n;
      }
      mesh.count = last;
    };
    mesh.onAfterShadow = () => void (mesh.count = all);
  };

  let spot: [x: number, z: number, reach: number] = [Infinity, Infinity, 0],
    stale = false,
    looked = -1,
    stirred = -1;
  // What the fronts and the things that stand in for them share the picture by.
  const shared = { share: 1 };
  /** Holds what belongs to one block of buildings, until it is given another list. */
  function keep(place: string, chunks: Chunk[]) {
    for (const { packed, street, x, z } of chunks) {
      packed.ball = new T.Sphere().copy(packed.ball);
      if (street) packed.square = Math.floor(x / 80) + "/" + Math.floor(z / 80);
    }
    held.set(place, chunks);
    stale = true;
  }
  /**
   * Moves the small things to the view. Says whether they changed. Homes that are drawn in full
   * bring their own balconies.
   */
  function focus(x: number, z: number, range: number, fronts: Fronts) {
    const reach = range < 1000 ? T.MathUtils.clamp(range * 1.9, 200, 800) : 0;
    if (
      !stale &&
      Math.hypot(x - spot[0], z - spot[1]) < Math.max(32, spot[2] * 0.15) &&
      reach <= spot[2] * 1.2 &&
      reach >= spot[2] * 0.6
    )
      return false;
    if (!stale && !reach && !spot[2]) return false;
    stale = false;
    spot = [x, z, reach];
    looked = stirred = -1;
    const near = [...held.values()]
      .flat()
      .map((chunk) => ({ chunk, away: Math.hypot(chunk.x - x, chunk.z - z) }))
      .sort((a, b) => a.away - b.away);
    for (const name of Object.keys(shapes)) {
      const all = large.has(name);
      const [share, limit] = reaches[name] ?? [1.9, 800];
      const far = reach
        ? Math.min(limit, Math.max(110, range * share)) + 30
        : 0;
      const chunks: Packed[] = [];
      let count = 0;
      for (const { chunk, away } of near) {
        if (!all && (away > far || count > crowd)) break;
        if (chunk.kind !== name) continue;
        const { packed } = chunk;
        chunks.push(packed);
        if (!packed.square || fronts.whole(packed.square) !== "yes") count += packed.count;
      }
      if (!count && !kinds.has(name)) continue;
      const kind = kindOf(name);
      kind.chunks = chunks;
    }
    return true;
  }
  /** Draws only what the camera sees, and what the fronts do not bring. */
  function look(sight: Sight, fronts: Fronts) {
    shared.share = fronts.passing()?.share ?? 1;
    const stirs = fronts.stirs();
    if (looked === sight.turn && stirred === stirs) return;
    looked = sight.turn;
    const plain = () => {};
    const passes = ["leaving", "coming"].map((_, side) => (mesh: Drawn) => void shareOut(mesh, shared, !side));
    // These leave as the fronts come, and the other way round.
    const turns = ["coming", "leaving"] as const;
    const whole = ({ square }: Packed) => (square ? fronts.whole(square) : "no");
    for (const kind of kinds.values()) {
      if (stirred !== stirs) {
        kind.thrown = kind.chunks.filter((c) => whole(c) === "no" || whole(c) === "leaving");
        kind.shade?.fill(kind.thrown, shadeOnly(kind));
      }
      const seen = kind.chunks.filter(({ ball: { center: c, radius } }) =>
        sight.sees(c.x, c.y, c.z, radius),
      );
      const away = seen.map(
        ({ ball }) => ball.center.distanceTo(sight.eye) - ball.radius,
      );
      const states = seen.map(whole);
      kind.seen.forEach(({ from, pile, passing }, i) => {
        const to = kind.seen[i + 1]?.from ?? Infinity;
        const own = (state: Whole) =>
          seen.filter((_, k) => states[k] === state && (away[k] >= from || !i) && away[k] < to);
        pile.fill(own("no"), plain);
        passing.forEach((p, side) => p.fill(own(turns[side]), passes[side]));
      });
    }
    stirred = stirs;
  }
  return Object.assign(group, { focus, keep, look });
}

// The bars between a rail and its deck, a metre at a time.
function bars(rail: Thing): Thing[] {
  const { x, y, z, turn: t, color, street } = rail,
    [wide] = rail.size;
  const n = Math.max(1, Math.round(wide));
  return Array.from({ length: n }, (_, i) => {
    const s = ((i + 0.5) / n - 0.5) * wide;
    return {
      kind: "balusters",
      x: x + Math.cos(t) * s,
      y,
      z: z - Math.sin(t) * s,
      turn: t,
      size: [wide / n, 1, 1],
      color,
      street,
    };
  });
}
