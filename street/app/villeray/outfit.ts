import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Thing } from "./roofs.ts";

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

const dark = "#1b1d1e";
// Every shape stands on y = 0 and fits a box of one metre; plants and rooms are stretched to size.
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
    block(0.96, 0.12, 0.9, 0, 0.06, 0, "#6d6b66"),
    block(1, 0.8, 1, 0, 0.52, 0),
    block(1.01, 0.03, 1.02, 0, 0.92, 0, 0.8),
    block(0.015, 0.7, 1.012, -0.18, 0.52, 0, 0.5),
    block(0.015, 0.7, 1.012, 0.2, 0.52, 0, 0.5),
    block(0.24, 0.42, 1.014, 0.34, 0.6, 0, 0.32),
    taper(0.12, 0.8, 0.5, 0.3, -0.54, 0.62, 0, 0.75),
    disc(0.16, 0.32, 0.942, 0, dark),
    disc(0.16, -0.06, 0.942, 0, dark),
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
  balusters: () =>
    Array.from({ length: 8 }, (_, i) =>
      block(0.022, 0.88, 0.022, (i + 0.5) / 8 - 0.5, 0.54, 0),
    ),
  post: () => [block(0.1, 1, 0.1, 0, 0.5, 0)],
  pipe: () => [
    block(0.075, 1, 0.075, 0, 0.5, 0),
    block(0.075, 0.06, 0.22, 0, 0.02, 0.1),
  ],
  flight: () => [
    ...Array.from({ length: 11 }, (_, i) =>
      block(0.94, 0.02, 0.1, 0, (i + 0.5) / 11, 0.5 - (i + 0.5) / 11),
    ),
    ...[-0.47, 0.47].flatMap((x) =>
      [0, 1]
        .map(() => x)
        .map((side, i) => beam(side, i ? 0.32 : -0.02, i ? 0.022 : 0.09)),
    ),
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
  room: () => [
    block(1, 0.95, 1, 0, 0.475, 0),
    block(1.02, 0.05, 1.02, 0, 0.975, 0, "#90928f"),
    block(0.96, 0.02, 0.96, 0, 1.002, 0, "#6b6b68"),
    // Seams of the metal siding, a louvre and a door.
    ...Array.from({ length: 9 }, (_, i) => (i + 0.5) / 9 - 0.5).flatMap((t) => [
      block(0.012, 0.9, 1.012, t, 0.47, 0, 0.72),
      block(1.012, 0.9, 0.012, 0, 0.47, t, 0.72),
    ]),
    block(0.2, 0.34, 1.02, -0.22, 0.7, 0, 0.35),
    block(1.02, 0.66, 0.16, 0, 0.33, 0.2, 0.42),
  ],
};
// What still shows from high above.
const large = new Set(["plant", "room", "duct", "chimney", "condenser"]);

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
  hood: [1.2, 260],
  dish: [1.2, 260],
  rail: [1.2, 360],
  post: [1.2, 300],
  flight: [1.2, 260],
};
const crowd = 9000;
const cell = 60;
type Cell = { x: number; z: number; kinds: Map<string, Thing[]> };

/** What stands on roofs and hangs on walls. Small things are only drawn around the view. */
export function outfit(snow: { value: number }) {
  const group = new T.Group();
  const material = new T.MeshLambertMaterial();
  shader(material, snow);
  const held = new Map<string, Cell[]>();
  const meshes = new Map<string, T.InstancedMesh>();
  const turn = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    at = new T.Vector3(),
    size = new T.Vector3(),
    matrix = new T.Matrix4();
  const colors = new Map<string, T.Color>();
  const colorOf = (name: string) => {
    let color = colors.get(name);
    if (!color) colors.set(name, (color = new T.Color(name)));
    return color;
  };
  /** The shapes of one kind, with places for at least `count` of them. */
  function meshFor(kind: string, count: number) {
    const old = meshes.get(kind);
    if (old && old.instanceMatrix.count >= count) return old;
    const mesh = new T.InstancedMesh(
      old?.geometry ?? mergeGeometries(shapes[kind]())!,
      material,
      Math.ceil(count * 1.4) + 32,
    );
    mesh.setColorAt(0, colorOf("#ffffff"));
    mesh.name = kind;
    mesh.castShadow = kind !== "balusters";
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    if (old) {
      group.remove(old);
      old.dispose();
    }
    meshes.set(kind, mesh);
    group.add(mesh);
    return mesh;
  }
  // The bars between a rail and its deck, a metre at a time.
  const bars = ({ x, y, z, turn: t, size: [wide], color }: Thing): Thing[] => {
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
      };
    });
  };
  let spot: [x: number, z: number, reach: number, full: number] = [
      Infinity,
      Infinity,
      0,
      0,
    ],
    stale = false;
  /** Holds what belongs to one block of buildings, until it is given another list. */
  function keep(place: string, things: Thing[]) {
    const cells = new Map<string, Cell>();
    for (const t of things) {
      const i = Math.floor(t.x / cell),
        j = Math.floor(t.z / cell),
        key = i + " " + j;
      if (!cells.has(key))
        cells.set(key, {
          x: (i + 0.5) * cell,
          z: (j + 0.5) * cell,
          kinds: new Map(),
        });
      const { kinds } = cells.get(key)!;
      if (!kinds.has(t.kind)) kinds.set(t.kind, []);
      kinds.get(t.kind)!.push(t);
    }
    held.set(place, [...cells.values()]);
    stale = true;
  }
  /**
   * Moves the small things to the view. Says whether they changed. Homes within `full` metres
   * bring their own balconies.
   */
  function focus(x: number, z: number, range: number, full: number) {
    const reach = range < 1000 ? T.MathUtils.clamp(range * 1.9, 200, 800) : 0;
    if (
      !stale &&
      Math.hypot(x - spot[0], z - spot[1]) < Math.max(32, spot[2] * 0.15) &&
      reach <= spot[2] * 1.2 &&
      reach >= spot[2] * 0.6 &&
      full === spot[3]
    )
      return false;
    if (!stale && !reach && !spot[2]) return false;
    stale = false;
    spot = [x, z, reach, full];
    const cells = [...held.values()]
      .flat()
      .map((c) => ({ kinds: c.kinds, away: Math.hypot(c.x - x, c.z - z) }))
      .sort((a, b) => a.away - b.away);
    for (const kind of Object.keys(shapes)) {
      const all = large.has(kind);
      const [share, limit] = reaches[kind] ?? [1.9, 800];
      const far = reach
        ? Math.min(limit, Math.max(110, range * share)) + cell / 2
        : 0;
      const drawn: Thing[] = [];
      for (const { kinds, away } of cells) {
        if (!all && (away > far || drawn.length > crowd)) break;
        for (const t of kinds.get(kind === "balusters" ? "rail" : kind) ?? []) {
          if (t.street && full && tileAway(t, x, z) < full) continue;
          if (kind === "balusters") drawn.push(...bars(t));
          else drawn.push(t);
        }
      }
      if (!drawn.length && !meshes.has(kind)) continue;
      const mesh = meshFor(kind, drawn.length);
      drawn.forEach((t, i) => {
        turn.setFromAxisAngle(up, t.turn);
        mesh.setMatrixAt(
          i,
          matrix.compose(at.set(t.x, t.y, t.z), turn, size.set(...t.size)),
        );
        mesh.setColorAt(i, colorOf(t.color));
      });
      mesh.count = drawn.length;
      mesh.visible = drawn.length > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
    return true;
  }
  return Object.assign(group, { focus, keep });
}

// Fronts are drawn in full by squares of 80 m.
function tileAway(t: Thing, x: number, z: number) {
  const gap = (v: number, at: number) => {
    const from = Math.floor(v / 80) * 80;
    return Math.max(0, from - at, at - from - 80);
  };
  return Math.hypot(gap(t.x, x), gap(t.z, z));
}
