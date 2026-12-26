// Solid boxes at any angle, by the tens of thousands, and which of them stand inside each other.

/** A box takes its middle, its three half sizes and its three directions. */
const wide = 15;
const cell = 4;

export class Solids {
  /** Numbers of the boxes. */
  rows = new Float64Array(wide * 4096);
  /** The kind of each box, whose thing it is a part of, and a name for the reader. */
  kinds = [];
  owners = [];
  names = [];
  count = 0;
  /** `axes` are unit vectors, three numbers each. */
  add(kind, owner, middle, half, axes, name = "") {
    if (!half.every((v) => v > 0) || !middle.every(Number.isFinite)) return;
    if ((this.count + 1) * wide > this.rows.length) {
      const more = new Float64Array(this.rows.length * 2);
      more.set(this.rows);
      this.rows = more;
    }
    this.rows.set([...middle, ...half, ...axes], this.count * wide);
    this.kinds.push(kind);
    this.owners.push(owner);
    this.names.push(name);
    this.count++;
  }
  /** Forgets every box from this one on. */
  drop(from) {
    this.kinds.length = this.owners.length = this.names.length = this.count = from;
  }
  /** An upright box that is turned by `heading`, from its foot `y` up. */
  upright(kind, owner, [x, y, z], [long, tall, across], heading = 0, name = "") {
    const c = Math.cos(heading),
      s = Math.sin(heading);
    this.add(kind, owner, [x, y + tall / 2, z], [long / 2, tall / 2, across / 2], [c, 0, -s, 0, 1, 0, s, 0, c], name);
  }
  /** A bar from one point to another. */
  bar(kind, owner, p, q, thick, tall = thick, name = "") {
    const d = q.map((v, k) => v - p[k]),
      long = Math.hypot(...d);
    if (long < 1e-3) return;
    const u = d.map((v) => v / long);
    // Across it and level, then square to both.
    let side = [-u[2], 0, u[0]];
    const flat = Math.hypot(side[0], side[2]);
    side = flat < 1e-6 ? [1, 0, 0] : side.map((v) => v / flat);
    const up = [side[1] * u[2] - side[2] * u[1], side[2] * u[0] - side[0] * u[2], side[0] * u[1] - side[1] * u[0]];
    this.add(kind, owner, p.map((v, k) => (v + q[k]) / 2), [long / 2, tall / 2, thick / 2], [...u, ...up, ...side], name);
  }
  /** How far it reaches from its middle along x, y and z. */
  reach(i) {
    const r = this.rows,
      o = i * wide;
    return [0, 1, 2].map(
      (k) => Math.abs(r[o + 6 + k]) * r[o + 3] + Math.abs(r[o + 9 + k]) * r[o + 4] + Math.abs(r[o + 12 + k]) * r[o + 5],
    );
  }
  middle(i) {
    return [...this.rows.subarray(i * wide, i * wide + 3)];
  }
  foot(i) {
    return this.rows[i * wide + 1] - this.reach(i)[1];
  }
  /** From where to where along the longest side of the first the second runs, from its start. */
  shared(i, j) {
    const r = this.rows,
      [a, b] = [i * wide, j * wide];
    const at = [0, 1, 2].reduce((sum, k) => sum + (r[b + k] - r[a + k]) * r[a + 6 + k], 0) + r[a + 3];
    return [at - r[b + 3], at + r[b + 3]];
  }
  /** Its middle and points along its longest side at both flanks, to be tried against outlines. */
  *samples(i, gap = 0.4) {
    const r = this.rows.subarray(i * wide, i * wide + wide);
    const steps = [3, 4, 5].map((k) => Math.max(1, Math.ceil((2 * r[k]) / gap)));
    for (let a = 0; a <= steps[0]; a++)
      for (const b of [-1, 1])
        for (let c = 0; c <= steps[2]; c++) {
          const s = [((2 * a) / steps[0] - 1) * r[3], b * r[4], ((2 * c) / steps[2] - 1) * r[5]];
          yield [0, 1, 2].map((k) => r[k] + s[0] * r[6 + k] + s[1] * r[9 + k] + s[2] * r[12 + k]);
        }
  }
}

/** Metres that one box must move to stand clear of the other: 0 when they do not touch. */
export function sunk({ rows: r }, i, j) {
  const a = i * wide,
    b = j * wide;
  const d = [r[b] - r[a], r[b + 1] - r[a + 1], r[b + 2] - r[a + 2]];
  let least = Infinity;
  const apart = (x, y, z) => {
    const size = Math.hypot(x, y, z);
    if (size < 1e-4) return false;
    let both = 0;
    for (const o of [a, b])
      for (let k = 0; k < 3; k++) {
        const e = o + 6 + 3 * k;
        both += r[o + 3 + k] * Math.abs(r[e] * x + r[e + 1] * y + r[e + 2] * z);
      }
    const over = (both - Math.abs(d[0] * x + d[1] * y + d[2] * z)) / size;
    if (over < least) least = over;
    return over <= 0;
  };
  for (const o of [a, b]) for (let k = 0; k < 3; k++) if (apart(r[o + 6 + 3 * k], r[o + 7 + 3 * k], r[o + 8 + 3 * k])) return 0;
  for (let k = 0; k < 3; k++)
    for (let l = 0; l < 3; l++) {
      const p = a + 6 + 3 * k,
        q = b + 6 + 3 * l;
      if (apart(r[p + 1] * r[q + 2] - r[p + 2] * r[q + 1], r[p + 2] * r[q] - r[p] * r[q + 2], r[p] * r[q + 1] - r[p + 1] * r[q])) return 0;
    }
  return least;
}

/** Whether two long things run side by side in each other for more than `share` metres, and do not merely meet or cross. */
export function doubled({ rows: r }, i, j, share = 0.5) {
  const [a, b] = [i * wide, j * wide];
  const straight = Math.abs(r[a + 6] * r[b + 6] + r[a + 8] * r[b + 8]) / (Math.hypot(r[a + 6], r[a + 8]) * Math.hypot(r[b + 6], r[b + 8]));
  if (straight < 0.985) return false;
  const apart = Math.abs((r[b] - r[a]) * r[a + 6] + (r[b + 2] - r[a + 2]) * r[a + 8]);
  return r[a + 3] + r[b + 3] - apart > share;
}

/**
 * Every two boxes that a rule names and that stand deeper in each other than it allows.
 * `allowed(kindA, kindB, sameOwner)` gives metres, or undefined for two that are never compared.
 */
export function* clashes(solids, allowed) {
  const squares = new Map();
  const reaches = new Float64Array(solids.count * 3);
  const spans = (i) => {
    const [x, , z] = solids.middle(i),
      [u, , v] = [reaches[3 * i], 0, reaches[3 * i + 2]];
    return [x - u, x + u, z - v, z + v].map((n) => Math.floor(n / cell));
  };
  for (let i = 0; i < solids.count; i++) {
    reaches.set(solids.reach(i), 3 * i);
    const [x0, x1, z0, z1] = spans(i);
    for (let x = x0; x <= x1; x++)
      for (let z = z0; z <= z1; z++) {
        const key = x * 8192 + z;
        if (!squares.has(key)) squares.set(key, []);
        squares.get(key).push(i);
      }
  }
  const r = solids.rows;
  for (const [key, list] of squares)
    for (let m = 0; m < list.length; m++)
      for (let n = m + 1; n < list.length; n++) {
        const [i, j] = [list[m], list[n]];
        const most = allowed(solids.kinds[i], solids.kinds[j], solids.owners[i] === solids.owners[j]);
        if (most === undefined) continue;
        const [a, b] = [i * wide, j * wide];
        if (
          Math.abs(r[a] - r[b]) > reaches[3 * i] + reaches[3 * j] ||
          Math.abs(r[a + 1] - r[b + 1]) > reaches[3 * i + 1] + reaches[3 * j + 1] ||
          Math.abs(r[a + 2] - r[b + 2]) > reaches[3 * i + 2] + reaches[3 * j + 2]
        )
          continue;
        // Two that share several squares count in the first of them.
        const p = spans(i),
          q = spans(j);
        if (Math.max(p[0], q[0]) * 8192 + Math.max(p[2], q[2]) !== key) continue;
        const deep = sunk(solids, i, j);
        if (deep > most) yield { i, j, deep };
      }
}

/** Boxes that are asked, one at a time, whether something would stand clear of them. */
export class Space {
  solids = new Solids();
  squares = new Map();
  gone = new Set();
  #keys(i) {
    const [x, , z] = this.solids.middle(i),
      [u, , v] = this.solids.reach(i),
      keys = [];
    for (let a = Math.floor((x - u) / cell); a <= Math.floor((x + u) / cell); a++)
      for (let b = Math.floor((z - v) / cell); b <= Math.floor((z + v) / cell); b++) keys.push(a * 8192 + b);
    return keys;
  }
  /** Takes in what `draw` adds, and gives the numbers of its boxes. */
  put(draw) {
    const from = this.solids.count;
    draw(this.solids);
    const added = [];
    for (let i = from; i < this.solids.count; i++) {
      added.push(i);
      for (const key of this.#keys(i)) {
        if (!this.squares.has(key)) this.squares.set(key, []);
        this.squares.get(key).push(i);
      }
    }
    return added;
  }
  take(boxes) {
    for (const i of boxes) this.gone.add(i);
  }
  /** What shares a square with a box. */
  near(i) {
    const seen = new Set();
    for (const key of this.#keys(i)) for (const j of this.squares.get(key) ?? []) if (j !== i && !this.gone.has(j)) seen.add(j);
    return [...seen];
  }
  sunk(i, j) {
    return sunk(this.solids, i, j);
  }
  /** The boxes that what `draw` adds would stand in by more than `most(kind)`, and how deep; it is not kept. */
  met(draw, most) {
    const { solids } = this,
      from = solids.count,
      found = [];
    draw(solids);
    for (let i = from; i < solids.count; i++)
      for (const j of this.near(i)) {
        const least = most(solids.kinds[j]);
        if (least === undefined) continue;
        const deep = sunk(solids, i, j);
        if (deep > least) found.push([j, deep]);
      }
    solids.drop(from);
    return found;
  }
}
