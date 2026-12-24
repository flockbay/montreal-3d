import * as T from "three";

// Widths fall into steps of half an octave, from a centimetre up.
const steps = 26;
const stepOf = (metres: number) =>
  T.MathUtils.clamp(Math.floor(2 * Math.log2(metres / 0.01)), 0, steps - 1);

/**
 * The share of a pixel under which a part is left out of the picture. A moving picture can
 * spare more than a settled one, which adds up many.
 */
export const fineness = { share: 0.2 };

/** The width of a triangle across its longest side. */
export function cutting(a: number[], b: number[], c: number[]) {
  const long = (p: number[], q: number[]) =>
    Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const [k, l, m] = [long(a, b), long(b, c), long(c, a)];
  const s = (k + l + m) / 2;
  return (
    (2 * Math.sqrt(Math.max(0, s * (s - k) * (s - l) * (s - m)))) /
    Math.max(k, l, m, 1e-9)
  );
}

/** The width of a pixel of the present picture a metre away from the camera. */
export const pixelAt = (render: T.WebGLRenderer, camera: T.Camera) =>
  2 /
  (camera.projectionMatrix.elements[5] *
    (render.getRenderTarget()?.height ?? render.domElement.height));

const eye = new T.Vector3();
/** A mesh that knows whether any of it shows from a place. */
export type Showing = T.Mesh & { shows: (eye: T.Vector3) => boolean };
/**
 * Hides the meshes of which nothing shows, because even an empty one takes time. While a shadow
 * map is drawn they all stay, since the light sees other sides than the eye.
 */
export function hideUnseen(world: T.Object3D, camera: T.Camera, casting: boolean) {
  eye.setFromMatrixPosition(camera.matrixWorld);
  const place = eye.clone();
  world.traverseVisible((o) => {
    for (const mesh of o.children as Showing[])
      if (mesh.shows) mesh.visible = casting || mesh.shows(place);
  });
}
/** Which triangles of a shape a piece draws, and from where. */
export type PieceCut = {
  kind: "piece";
  box: T.Box3;
  near: Uint32Array;
  /** What replaces it from so many metres away. */
  afar?: Uint32Array;
  from: number;
  /** The lowest of what only shows from above. */
  lid: number;
  whole: boolean;
};
/** Part of a shape that several meshes share. Each says which of its triangles are worth drawing. */
class Piece extends T.Mesh {
  readonly boundingSphere: T.Sphere;
  readonly cut: PieceCut;
  private readonly box: T.Box3;
  private readonly near: Uint32Array;
  private readonly afar: Uint32Array | undefined;
  private readonly from: number;
  private readonly lid: number;
  private readonly whole: boolean;
  constructor(shape: T.BufferGeometry, material: T.Material, cut: PieceCut) {
    super(shape, material);
    this.cut = cut;
    this.box = new T.Box3().copy(cut.box);
    this.near = cut.near;
    this.afar = cut.afar;
    this.from = cut.from;
    this.lid = cut.lid;
    this.whole = cut.whole;
    this.boundingSphere = this.box.getBoundingSphere(new T.Sphere());
  }
  /** From below, only a piece with more than what faces the sky. */
  shows({ y }: T.Vector3) {
    return y > this.lid || this.near[2 * steps] > this.near[steps];
  }
  private span(starts: Uint32Array, least: number, above: boolean) {
    const step = stepOf(least);
    const from = starts[above ? step : steps];
    this.geometry.setDrawRange(from, starts[2 * steps - step] - from);
  }
  onBeforeRender(
    render: T.WebGLRenderer,
    _scene: T.Scene,
    camera: T.Camera,
  ) {
    eye.setFromMatrixPosition(camera.matrixWorld);
    const away = this.box.distanceToPoint(eye);
    this.span(
      this.afar && away > this.from ? this.afar : this.near,
      away * pixelAt(render, camera) * fineness.share,
      eye.y > this.lid,
    );
  }
  onBeforeShadow(
    _render: T.WebGLRenderer,
    _object: T.Object3D,
    _camera: T.Camera,
    light: T.Camera,
  ) {
    this.span(this.near, 0.5 * (light.userData.texel ?? 0), true);
  }
  // One of the pieces answers for the whole shape.
  raycast(ray: T.Raycaster, hits: T.Intersection[]) {
    if (!this.whole) return;
    this.geometry.setDrawRange(0, Infinity);
    super.raycast(ray, hits);
  }
}

/** Triangles as three corners each, and what is known of every one of them. */
export type Parts = {
  index: ArrayLike<number>;
  /** The width of the part it belongs to. */
  size: (triangle: number) => number;
  /** Whether nobody sees it from below. These are drawn before the others. */
  skyward?: (triangle: number) => boolean;
  /** Whether it is drawn before the others, thinnest first, whoever sees it. */
  first?: (triangle: number) => boolean;
  /** A place on the part, for parts that must stay whole. */
  place?: (triangle: number) => readonly [x: number, z: number];
};

/**
 * Cuts a shape into squares of `cell` metres that share its numbers, and sorts the triangles of
 * each by the width of the part they belong to. A coarser set of triangles can stand in from
 * some distance on. The owners follow their triangles.
 */
export function pieces(
  shape: T.BufferGeometry,
  material: T.Material,
  {
    cell,
    owners,
    afar,
    ...near
  }: Omit<Parts, "index"> & {
    cell: number;
    owners?: number[];
    afar?: Parts & { from: number };
  },
): T.Mesh[] {
  const p = shape.attributes.position.array;
  const cells = new Map<number, number>();
  const row = 2 * steps;
  const boxes: T.Box3[] = [],
    lids: number[] = [];
  const corner = new T.Vector3();
  /** The cell and the width of every triangle, in the order in which they are drawn. */
  function slots({ index, size, skyward, first, place }: Parts) {
    const slot = new Uint32Array(index.length / 3);
    for (let t = 0; t < slot.length; t++) {
      const a = index[3 * t] * 3,
        b = index[3 * t + 1] * 3,
        c = index[3 * t + 2] * 3;
      const own = place?.(t);
      const x = own ? own[0] : (p[a] + p[b] + p[c]) / 3,
        z = own ? own[1] : (p[a + 2] + p[b + 2] + p[c + 2]) / 3;
      const key = Math.floor(x / cell) * 1e6 + Math.floor(z / cell);
      let at = cells.get(key);
      if (at === undefined) {
        cells.set(key, (at = cells.size));
        boxes.push(new T.Box3());
        lids.push(skyward ? Infinity : -Infinity);
      }
      const box = boxes[at];
      box.expandByPoint(corner.set(p[a], p[a + 1], p[a + 2]));
      box.expandByPoint(corner.set(p[b], p[b + 1], p[b + 2]));
      box.expandByPoint(corner.set(p[c], p[c + 1], p[c + 2]));
      const above = skyward?.(t) ?? false;
      if (above) lids[at] = Math.min(lids[at], p[a + 1], p[b + 1], p[c + 1]);
      const step = stepOf(size(t));
      slot[t] = at * row + (above || first?.(t) ? step : row - 1 - step);
    }
    return slot;
  }
  const sets = [{ ...near, index: shape.index!.array }, ...(afar ? [afar] : [])];
  const sorted = new Uint32Array(sets.reduce((n, s) => n + s.index.length, 0));
  const owned = owners && new Uint32Array(owners.length);
  const placed = sets.map(slots);
  let before = 0;
  const starts = placed.map((slot, i) => {
    const { index } = sets[i];
    const from = new Uint32Array(cells.size * row + 1);
    from[0] = before;
    for (const s of slot) from[s + 1]++;
    for (let k = 1; k < from.length; k++) from[k] += from[k - 1];
    const next = from.slice();
    slot.forEach((s, t) => {
      const to = next[s]++;
      for (let k = 0; k < 3; k++) sorted[3 * to + k] = index[3 * t + k];
      if (owned && !i) owned[to] = owners[t];
    });
    before += slot.length;
    return from.map((n) => n * 3);
  });
  shape.setIndex(new T.BufferAttribute(sorted, 1));
  return boxes.map((box, i) => {
    const [own, other] = starts.map((s) => s.slice(i * row, (i + 1) * row + 1));
    const piece = new Piece(shape, material, {
      kind: "piece",
      box,
      near: own,
      afar: other,
      from: afar?.from ?? Infinity,
      lid: lids[i],
      whole: i === 0 && !afar,
    });
    if (owned) piece.userData.owners = owned;
    return piece;
  });
}

const quarter = Math.PI / 2;
/** Which triangles of a shape face each quarter of the compass. */
export type SidesCut = {
  kind: "sides";
  box: T.Box3;
  /** Where the faces of each quarter start. The first two quarters follow again after the last, so
   * that any three neighbours lie in one stretch. */
  starts: number[];
  /** The first and last direction that occur in each quarter, as unit vectors. */
  spans: [number, number][][];
  whole: boolean;
};
/** A shape of upright faces, sorted by the side they look to. */
class Sides extends T.Mesh {
  readonly boundingSphere: T.Sphere;
  readonly cut: SidesCut;
  private readonly box: T.Box3;
  private readonly starts: number[];
  private readonly spans: [number, number][][];
  private readonly whole: boolean;
  constructor(shape: T.BufferGeometry, material: T.Material, cut: SidesCut) {
    super(shape, material);
    this.cut = cut;
    this.box = new T.Box3().copy(cut.box);
    this.starts = cut.starts;
    this.spans = cut.spans;
    this.whole = cut.whole;
    this.boundingSphere = this.box.getBoundingSphere(new T.Sphere());
  }
  shows(place: T.Vector3) {
    return [0, 1, 2, 3].some((q) => this.turned(q, place));
  }
  /** Whether a wall of a quarter may face a place. */
  private turned(q: number, eye: T.Vector3) {
    const { min, max } = this.box;
    for (const [x, z] of this.spans[q])
      if (
        Math.max(x * (eye.x - min.x), x * (eye.x - max.x)) +
          Math.max(z * (eye.z - min.z), z * (eye.z - max.z)) >
        0
      )
        return true;
    return false;
  }
  onBeforeRender(_render: T.WebGLRenderer, _scene: T.Scene, camera: T.Camera) {
    eye.setFromMatrixPosition(camera.matrixWorld);
    const shown = [0, 1, 2, 3].map((q) => this.turned(q, eye));
    let first = 0,
      many = 4;
    for (let q = 0; q < 4; q++) {
      let last = 3;
      while (last >= 0 && !shown[(q + last) % 4]) last--;
      if (last + 1 < many) [first, many] = [q, last + 1];
    }
    const { starts } = this;
    this.geometry.setDrawRange(
      starts[first],
      starts[first + many] - starts[first],
    );
  }
  onBeforeShadow() {
    this.geometry.setDrawRange(
      this.starts[0],
      this.starts[4] - this.starts[0],
    );
  }
  raycast(ray: T.Raycaster, hits: T.Intersection[]) {
    if (!this.whole) return;
    this.geometry.setDrawRange(0, Infinity);
    super.raycast(ray, hits);
  }
}

/**
 * Cuts a shape made of upright faces into squares of `cell` metres that share its numbers. Each
 * only draws the faces turned towards the eye. The owners follow their triangles.
 */
export function sides(
  shape: T.BufferGeometry,
  material: T.Material,
  { cell, owners }: { cell: number; owners: number[] },
): T.Mesh[] {
  const index = shape.index!.array,
    p = shape.attributes.position.array,
    normal = shape.attributes.normal;
  const angles = new Float32Array(owners.length);
  // The streets cross at right angles: quarters are centred on the ways the walls face.
  let c = 0,
    s = 0;
  for (let t = 0; t < owners.length; t++) {
    const k = index[3 * t];
    angles[t] = Math.atan2(normal.getZ(k), normal.getX(k));
    c += Math.cos(4 * angles[t]);
    s += Math.sin(4 * angles[t]);
  }
  const middle = Math.atan2(s, c) / 4;
  type Square = {
    box: T.Box3;
    quarters: { triangles: number[]; low: number; high: number }[];
  };
  const squares = new Map<string, Square>();
  const corner = new T.Vector3();
  for (let t = 0; t < owners.length; t++) {
    const [a, b, c] = [0, 1, 2].map((k) => index[3 * t + k] * 3);
    const key = [0, 2]
      .map((k) => Math.floor((p[a + k] + p[b + k] + p[c + k]) / 3 / cell))
      .join();
    let square = squares.get(key);
    if (!square)
      squares.set(
        key,
        (square = {
          box: new T.Box3(),
          quarters: [0, 1, 2, 3].map(() => ({
            triangles: [],
            low: Infinity,
            high: -Infinity,
          })),
        }),
      );
    for (const k of [a, b, c])
      square.box.expandByPoint(corner.set(p[k], p[k + 1], p[k + 2]));
    const turned = Math.round((angles[t] - middle) / quarter);
    const quarterOf = square.quarters[((turned % 4) + 4) % 4],
      off = angles[t] - middle - turned * quarter;
    quarterOf.triangles.push(t);
    quarterOf.low = Math.min(quarterOf.low, off);
    quarterOf.high = Math.max(quarterOf.high, off);
  }
  const sorted: number[] = [],
    owned: number[] = [];
  const made = [...squares.values()].map(({ box, quarters }, i) => {
    const starts = [0, 1, 2, 3, 0, 1].map((q) => {
      const from = sorted.length;
      for (const t of quarters[q].triangles) {
        sorted.push(index[3 * t], index[3 * t + 1], index[3 * t + 2]);
        owned.push(owners[t]);
      }
      return from;
    });
    starts.push(sorted.length);
    const spans = quarters.map(({ triangles, low, high }, q) =>
      triangles.length
        ? [low, (low + high) / 2, high].map((off): [number, number] => {
            const angle = middle + q * quarter + off;
            return [Math.cos(angle), Math.sin(angle)];
          })
        : [],
    );
    return new Sides(shape, material, {
      kind: "sides",
      box,
      starts,
      spans,
      whole: i === 0,
    });
  });
  shape.setIndex(new T.BufferAttribute(new Uint32Array(sorted), 1));
  const owner = new Uint32Array(owned);
  for (const mesh of made) mesh.userData.owners = owner;
  return made;
}

export type Cut = PieceCut | SidesCut;
/** A mesh that draws part of a shape, made again from its cut. */
export const cutMesh = (
  shape: T.BufferGeometry,
  material: T.Material,
  cut: Cut,
): T.Mesh =>
  cut.kind === "piece"
    ? new Piece(shape, material, cut)
    : new Sides(shape, material, cut);
export const cutOf = (mesh: T.Mesh): Cut | undefined =>
  mesh instanceof Piece || mesh instanceof Sides ? mesh.cut : undefined;
