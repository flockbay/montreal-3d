import * as T from "three";

export type Bay = {
  // Place on the tread and direction of every seat.
  seats: [number, number, number, number][];
  color: string;
};

type Piece = [number, number, number, number, number, number, number?];

function merged(pieces: Piece[]) {
  const position: number[] = [],
    normal: number[] = [];
  for (const [x, y, z, w, h, d, lean = 0] of pieces) {
    const g = new T.BoxGeometry(w, h, d)
      .rotateX(lean)
      .translate(x, y, z)
      .toNonIndexed();
    position.push(...g.attributes.position.array);
    normal.push(...g.attributes.normal.array);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  return g;
}

/** Smooth sheet over a grid of points, `wide` points to a row. */
function skin(points: [number, number, number][], wide: number) {
  const index: number[] = [];
  for (let k = 0; k + wide < points.length; k++)
    if ((k + 1) % wide)
      index.push(k, k + 1, k + wide + 1, k, k + wide + 1, k + wide);
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(points.flat(), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

/** Joins geometries that only have places and directions. */
function joined(parts: T.BufferGeometry[]) {
  const g = new T.BufferGeometry();
  for (const name of ["position", "normal"])
    g.setAttribute(
      name,
      new T.Float32BufferAttribute(
        parts.flatMap((p) => [...p.attributes[name].array]),
        3,
      ),
    );
  return g;
}

/** A moulded seat that looks along +z: a back that curves around the sitter, a dished pan, arms and legs. */
export function seatShape() {
  const across = [-2, -1, 0, 1, 2];
  const back = (h: number, lean: number, set: number) =>
    across.map((i): [number, number, number] => [
      i * 0.108,
      h - 0.007 * i * i,
      -0.21 - lean + 0.017 * i * i + set,
    ]);
  // Up the front, over the rounded lip and down behind.
  const shell = skin(
    [
      ...back(0.43, 0, 0),
      ...back(0.62, 0.02, 0),
      ...back(0.82, 0.07, 0),
      ...back(0.835, 0.09, -0.012),
      ...back(0.8, 0.085, -0.04),
      ...back(0.43, 0.02, -0.035),
    ],
    5,
  );
  const pan = skin(
    [
      [0.225, 0.38],
      [0.235, 0.425],
      [0.2, 0.445],
      [0.06, 0.425],
      [-0.215, 0.44],
    ].flatMap(([z, h]) =>
      across.map((i): [number, number, number] => [
        i * 0.108,
        h + 0.004 * i * i,
        z,
      ]),
    ),
    5,
  );
  const pieces: Piece[] = [];
  for (const s of [-1, 1]) {
    pieces.push([s * 0.235, 0.63, -0.01, 0.04, 0.028, 0.36, 0.05]);
    pieces.push([s * 0.235, 0.52, 0.1, 0.03, 0.22, 0.05, 0.35]);
    pieces.push([s * 0.235, 0.2, -0.1, 0.045, 0.42, 0.06]);
  }
  return joined([shell, pan, merged(pieces)]);
}

/** The outline of the same seat, in a few flat faces. */
export function plainSeat() {
  const sheet = (...points: [number, number, number][]) => skin(points, 2);
  const parts = [
    sheet(
      [-0.216, 0.43, -0.17],
      [0.216, 0.43, -0.17],
      [-0.216, 0.82, -0.235],
      [0.216, 0.82, -0.235],
    ),
    sheet(
      [-0.216, 0.82, -0.235],
      [0.216, 0.82, -0.235],
      [-0.216, 0.82, -0.275],
      [0.216, 0.82, -0.275],
    ),
    sheet(
      [-0.216, 0.82, -0.275],
      [0.216, 0.82, -0.275],
      [-0.216, 0.4, -0.225],
      [0.216, 0.4, -0.225],
    ),
    sheet(
      [-0.216, 0.38, 0.23],
      [0.216, 0.38, 0.23],
      [-0.216, 0.44, 0.225],
      [0.216, 0.44, 0.225],
    ),
    sheet(
      [-0.216, 0.44, 0.225],
      [0.216, 0.44, 0.225],
      [-0.216, 0.435, -0.17],
      [0.216, 0.435, -0.17],
    ),
    sheet(
      [0.235, 0, -0.09],
      [-0.235, 0, -0.09],
      [0.235, 0.42, -0.1],
      [-0.235, 0.42, -0.1],
    ),
  ];
  for (const s of [-1, 1]) {
    parts.push(
      sheet(
        [s * 0.235 - 0.02, 0.645, 0.17],
        [s * 0.235 + 0.02, 0.645, 0.17],
        [s * 0.235 - 0.02, 0.645, -0.2],
        [s * 0.235 + 0.02, 0.645, -0.2],
      ),
    );
    parts.push(
      sheet(
        [s * 0.24, 0.6, 0.15],
        [s * 0.24, 0.645, 0.17],
        [s * 0.24, 0.42, 0.08],
        [s * 0.24, 0.6, 0.0],
      ),
    );
  }
  return joined(parts);
}

/** Thousands of seats: moulded ones nearby, plain ones across the court, whole rows from afar. */
export class Seating {
  group = new T.Group();
  count = 0;
  private near: T.InstancedMesh;
  private middle: T.InstancedMesh;
  private far: T.Mesh;
  private bays: { from: number; count: number; centre: T.Vector3 }[] = [];
  private matrices: Float32Array;
  private colors: Float32Array;
  private last = new T.Vector3(Infinity, 0, 0);
  private detailed = new Set([-1]);
  private close: number;
  private wide: number;
  constructor(bays: Bay[], material: T.Material, phone: boolean) {
    this.close = phone ? 15 : 24;
    this.wide = phone ? 170 : 300;
    this.count = bays.reduce((n, b) => n + b.seats.length, 0);
    this.matrices = new Float32Array(this.count * 16);
    this.colors = new Float32Array(this.count * 3);
    const m = new T.Matrix4(),
      c = new T.Color();
    const rows: number[] = [],
      facing: number[] = [],
      tint: number[] = [];
    let k = 0;
    for (const { seats, color } of bays) {
      const base = new T.Color(color);
      const centre = new T.Vector3();
      this.bays.push({ from: k, count: seats.length, centre });
      for (const [u, h, v, a] of seats) {
        centre.add(new T.Vector3(u, h, v).divideScalar(seats.length));
        m.makeRotationY(a)
          .setPosition(u, h, v)
          .toArray(this.matrices, k * 16);
        // Sun and rain have faded some more than others.
        const fade =
          0.93 + 0.14 * Math.abs((Math.sin(k * 12.9898) * 43758.5453) % 1);
        c.copy(base)
          .multiplyScalar(fade)
          .toArray(this.colors, k * 3);
        k++;
      }
      // Long rows keep their shape as strips, a few seats at a time.
      const chunk = 9;
      for (let i = 0; i < seats.length; i += chunk) {
        const p = seats[i],
          q = seats[Math.min(seats.length - 1, i + chunk - 1)];
        strip(rows, facing, tint, p, q, base);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(rows, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(facing, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
    const strips = material.clone() as T.MeshLambertMaterial;
    strips.onBeforeCompile = material.onBeforeCompile;
    strips.customProgramCacheKey = () => "stadium-rows";
    strips.vertexColors = true;
    this.far = new T.Mesh(g, strips);
    const most = phone ? 500 : 1500;
    // One material for single meshes and rows of copies would change its program at every turn.
    const chairs = material.clone() as T.MeshLambertMaterial;
    chairs.onBeforeCompile = material.onBeforeCompile;
    chairs.customProgramCacheKey = () => "stadium-chairs";
    this.near = new T.InstancedMesh(seatShape(), chairs, most);
    this.middle = new T.InstancedMesh(plainSeat(), chairs, this.count);
    const bounds = new T.Sphere(new T.Vector3(-20, 5, 30), 120);
    for (const mesh of [this.near, this.middle]) {
      mesh.instanceColor = new T.InstancedBufferAttribute(
        new Float32Array(mesh.count * 3),
        3,
      );
      mesh.boundingSphere = bounds;
      mesh.count = 0;
    }
    for (const mesh of [this.near, this.middle, this.far]) {
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
    }
  }
  follow(eye: T.Vector3) {
    if (eye.distanceTo(this.last) < 2.5) return;
    this.last.copy(eye);
    const { near, middle, far } = this;
    const away = Math.min(...this.bays.map((b) => b.centre.distanceTo(eye)));
    far.visible = away > this.wide;
    near.visible = middle.visible = !far.visible;
    if (far.visible) return;
    let room = near.instanceMatrix.count;
    const close = new Set<number>();
    const order = this.bays
      .map((b, i) => ({ i, d: b.centre.distanceTo(eye) }))
      .filter((b) => b.d < this.close);
    for (const { i } of order.sort((a, b) => a.d - b.d)) {
      room -= this.bays[i].count;
      if (room < 0) break;
      close.add(i);
    }
    // The buffers only change when another bay comes close.
    if (
      close.size === this.detailed.size &&
      [...close].every((i) => this.detailed.has(i))
    )
      return;
    this.detailed = close;
    near.count = middle.count = 0;
    this.bays.forEach(({ from, count }, i) => {
      const mesh = close.has(i) ? near : middle;
      mesh.instanceMatrix.array.set(
        this.matrices.subarray(from * 16, (from + count) * 16),
        mesh.count * 16,
      );
      mesh.instanceColor!.array.set(
        this.colors.subarray(from * 3, (from + count) * 3),
        mesh.count * 3,
      );
      mesh.count += count;
    });
    for (const mesh of [near, middle])
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
  }
}

type Spot = [number, number, number, number];
function strip(
  position: number[],
  normal: number[],
  tint: number[],
  p: Spot,
  q: Spot,
  color: T.Color,
) {
  const a = (p[3] + q[3]) / 2,
    f = [Math.sin(a), Math.cos(a)];
  const l = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1,
    s = [((q[0] - p[0]) / l) * 0.24, ((q[2] - p[2]) / l) * 0.24];
  const at = (end: number, z: number, y: number) => {
    const o = end ? q : p,
      k = end ? 1 : -1;
    return [o[0] + s[0] * k + f[0] * z, o[1] + y, o[2] + s[1] * k + f[1] * z];
  };
  const quad = (
    z0: number,
    y0: number,
    z1: number,
    y1: number,
    n: number[],
  ) => {
    const c = [at(0, z0, y0), at(1, z0, y0), at(1, z1, y1), at(0, z1, y1)];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      position.push(...c[i]);
      normal.push(...n);
      tint.push(color.r, color.g, color.b);
    }
  };
  quad(0.23, 0.46, -0.16, 0.46, [0, 1, 0]);
  quad(0.23, 0.4, 0.23, 0.46, [f[0], 0, f[1]]);
  quad(-0.16, 0.42, -0.22, 0.81, [f[0], 0.15, f[1]]);
  quad(-0.21, 0.02, -0.25, 0.81, [-f[0], 0, -f[1]]);
  quad(-0.25, 0.81, -0.19, 0.82, [0, 1, 0]);
}
