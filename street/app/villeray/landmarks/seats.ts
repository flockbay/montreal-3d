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
    const g = new T.BoxGeometry(w, h, d).rotateX(lean).translate(x, y, z).toNonIndexed();
    position.push(...g.attributes.position.array);
    normal.push(...g.attributes.normal.array);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  return g;
}

/** A moulded seat that looks along +z: a rounded back, a slatted pan, arms and a leg. */
export function seatShape() {
  const pieces: Piece[] = [];
  // The back curves around the sitter in five staves.
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.088,
      z = -0.2 + 0.016 * i * i;
    pieces.push([x, 0.63, z, 0.09, 0.4 - 0.018 * i * i, 0.028, -0.16]);
  }
  for (let i = 0; i < 4; i++) pieces.push([0, 0.425 + 0.008 * i, -0.1 + i * 0.105, 0.43, 0.026, 0.096, -0.07]);
  for (const s of [-1, 1]) {
    pieces.push([s * 0.243, 0.62, 0.02, 0.045, 0.03, 0.34, -0.04]);
    pieces.push([s * 0.243, 0.41, -0.08, 0.035, 0.42, 0.1, -0.3]);
    pieces.push([s * 0.243, 0.12, -0.1, 0.05, 0.26, 0.07]);
  }
  return merged(pieces);
}

/** The same seat in three boxes. */
export function plainSeat() {
  return merged([
    [0, 0.61, -0.18, 0.44, 0.4, 0.05, -0.16],
    [0, 0.435, 0.03, 0.47, 0.05, 0.4],
    [0, 0.2, -0.1, 0.4, 0.4, 0.05],
  ]);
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
        m.makeRotationY(a).setPosition(u, h, v).toArray(this.matrices, k * 16);
        // Sun and rain have faded some more than others.
        const fade = 0.93 + 0.14 * Math.abs(Math.sin(k * 12.9898) * 43758.5453 % 1);
        c.copy(base).multiplyScalar(fade).toArray(this.colors, k * 3);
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
    this.near = new T.InstancedMesh(seatShape(), material, most);
    this.middle = new T.InstancedMesh(plainSeat(), material, this.count);
    const bounds = new T.Sphere(new T.Vector3(-20, 5, 30), 120);
    for (const mesh of [this.near, this.middle]) {
      mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(mesh.count * 3), 3);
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
    const room = near.instanceMatrix.count;
    near.count = middle.count = 0;
    const order = this.bays.map((b) => ({ ...b, d: b.centre.distanceTo(eye) })).sort((a, b) => a.d - b.d);
    for (const { from, count, d } of order) {
      const mesh = d < this.close && near.count + count <= room ? near : middle;
      mesh.instanceMatrix.array.set(this.matrices.subarray(from * 16, (from + count) * 16), mesh.count * 16);
      mesh.instanceColor!.array.set(this.colors.subarray(from * 3, (from + count) * 3), mesh.count * 3);
      mesh.count += count;
    }
    for (const mesh of [near, middle]) mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
  }
}

type Spot = [number, number, number, number];
function strip(position: number[], normal: number[], tint: number[], p: Spot, q: Spot, color: T.Color) {
  const a = (p[3] + q[3]) / 2,
    f = [Math.sin(a), Math.cos(a)];
  const l = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1,
    s = [((q[0] - p[0]) / l) * 0.24, ((q[2] - p[2]) / l) * 0.24];
  const at = (end: number, z: number, y: number) => {
    const o = end ? q : p,
      k = end ? 1 : -1;
    return [o[0] + s[0] * k + f[0] * z, o[1] + y, o[2] + s[1] * k + f[1] * z];
  };
  const quad = (z0: number, y0: number, z1: number, y1: number, n: number[]) => {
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
