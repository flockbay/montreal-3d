import { turning, type Body } from "./car.ts";

/** A car from above, as eight corners with the way each side looks. Made once and traced anew. */
export type Outline = {
  x: Float64Array;
  z: Float64Array;
  /** The normal of the side from each corner to the next. */
  nx: Float64Array;
  nz: Float64Array;
  middleX: number;
  middleZ: number;
  /** No corner lies further from the middle. */
  reach: number;
};
const corners = 8;
export const outline = (): Outline => ({
  x: new Float64Array(corners),
  z: new Float64Array(corners),
  nx: new Float64Array(corners),
  nz: new Float64Array(corners),
  middleX: 0,
  middleZ: 0,
  reach: 0,
});

/** How far the corners of a bumper are rounded off, along the car and across it. */
const cut = [0.34, 0.24] as const;
/** Lays the outline around a body, less what is pushed in at its front, back, right and left. */
export function trace(o: Outline, b: Body) {
  const c = Math.cos(b.heading),
    s = Math.sin(b.heading);
  const { crush } = b;
  const front = b.long - (crush ? crush[0] : 0),
    back = b.long - (crush ? crush[1] : 0),
    right = b.wide - (crush ? crush[2] : 0),
    left = b.wide - (crush ? crush[3] : 0);
  const [u, v] = cut;
  const put = (i: number, ahead: number, side: number) => {
    o.x[i] = b.x + ahead * c + side * s;
    o.z[i] = b.z - ahead * s + side * c;
  };
  put(0, front, right - v);
  put(1, front - u, right);
  put(2, u - back, right);
  put(3, -back, right - v);
  put(4, -back, v - left);
  put(5, u - back, -left);
  put(6, front - u, -left);
  put(7, front, v - left);
  for (let i = 0; i < corners; i++) {
    const j = (i + 1) % corners,
      ex = o.x[j] - o.x[i],
      ez = o.z[j] - o.z[i],
      long = Math.sqrt(ex * ex + ez * ez);
    o.nx[i] = ez / long;
    o.nz[i] = -ex / long;
  }
  o.middleX = b.x;
  o.middleZ = b.z;
  o.reach = Math.sqrt(b.long * b.long + b.wide * b.wide);
}

/** Two bodies at one point, or a body and something that never gives way. */
export type Touch = {
  a: Body;
  b: Body | undefined;
  x: number;
  z: number;
  /** Points towards `a`. */
  nx: number;
  nz: number;
  depth: number;
  /** How fast they met, and how fast they slid along each other. */
  hard: number;
  rub: number;
  /** What it took to part them, in tonnes times metres per second: away from each other, and along. */
  push: number;
  drag: number;
  /** How far into `a` a post reaches at most, or 0 for something flat. */
  round: number;
  /** Whether it is the second of two points between the same two. */
  second: boolean;
  bounce: number;
  massN: number;
  massT: number;
  armAN: number;
  armBN: number;
  armAT: number;
  armBT: number;
};

/** Metal gives in a crash, so a hard hit bounces less than a slow one. */
export const springiness = (speed: number) =>
  speed < 0.6 ? 0 : 0.05 + 0.27 * Math.exp(-speed / 8);
// Along walls and posts, and between two cars.
const rubbing = 0.34,
  sliding = 0.18,
  // Bodies may rest this deep in each other, which keeps a touch from starting and ending over and over.
  slop = 0.008,
  // A wall is hit on its face, unless it reaches this much deeper into the car.
  end = 0.08;

/** All that touches in one moment, and what follows from it. Nothing is made anew from moment to moment. */
export function touches() {
  const all: Touch[] = [];
  let count = 0;
  // The bodies in play and how far they were set apart.
  const bodies: Body[] = [];
  let present = 0;
  let shiftX = new Float64Array(64),
    shiftZ = new Float64Array(64),
    turned = new Float64Array(64);

  function next(): Touch {
    if (count === all.length)
      all.push({
        a: undefined as unknown as Body, b: undefined, x: 0, z: 0, nx: 0, nz: 0, depth: 0, hard: 0, rub: 0,
        push: 0, drag: 0, round: 0, second: false, bounce: 0, massN: 0, massT: 0, armAN: 0, armBN: 0, armAT: 0, armBT: 0,
      });
    return all[count++];
  }
  function add(a: Body, b: Body | undefined, x: number, z: number, nx: number, nz: number, depth: number, round: number, second: boolean) {
    const t = next();
    t.a = a;
    t.b = b;
    t.x = x;
    t.z = z;
    t.nx = nx;
    t.nz = nz;
    t.depth = depth;
    t.round = round;
    t.second = second;
    t.push = t.drag = 0;
    // A turn to the left takes a point ahead of the middle towards -z.
    const rx = a.vx + a.spin * (z - a.z) - (b ? b.vx + b.spin * (z - b.z) : 0),
      rz = a.vz - a.spin * (x - a.x) - (b ? b.vz - b.spin * (x - b.x) : 0);
    t.hard = Math.max(0, -(rx * nx + rz * nz));
    t.rub = rz * nx - rx * nz;
    t.bounce = springiness(t.hard) * t.hard;
  }

  /** The side of `p` that keeps `x, z` furthest away. */
  let bestSide = 0;
  function apart(p: Outline, x: Float64Array, z: Float64Array, n: number) {
    let most = -Infinity;
    for (let i = 0; i < corners; i++) {
      const nx = p.nx[i],
        nz = p.nz[i],
        from = p.x[i] * nx + p.z[i] * nz;
      let least = Infinity;
      for (let j = 0; j < n; j++) {
        const d = x[j] * nx + z[j] * nz - from;
        if (d < least) least = d;
      }
      if (least > most) {
        most = least;
        bestSide = i;
        if (most > 0) return most;
      }
    }
    return most;
  }
  /**
   * The part of the line from (ax, az) to (bx, bz) that lies behind side `i` of `p`, as one or two
   * points. `flip` tells that `p` is the other body.
   */
  function clip(
    p: Outline, i: number,
    ax: number, az: number, bx: number, bz: number,
    a: Body, b: Body | undefined, flip: boolean,
  ) {
    const j = (i + 1) % corners,
      nx = p.nx[i],
      nz = p.nz[i];
    // Along the side.
    const tx = nz,
      tz = -nx,
      from = p.x[i] * tx + p.z[i] * tz,
      to = p.x[j] * tx + p.z[j] * tz,
      base = p.x[i] * nx + p.z[i] * nz;
    let sa = ax * tx + az * tz,
      sb = bx * tx + bz * tz;
    if (sa > sb) {
      [ax, az, bx, bz] = [bx, bz, ax, az];
      [sa, sb] = [sb, sa];
    }
    const low = Math.min(from, to),
      high = Math.max(from, to),
      whole = sb - sa;
    let found = 0;
    const point = (x: number, z: number) => {
      const depth = base - (x * nx + z * nz);
      if (depth <= 0) return;
      add(a, b, x + nx * depth * 0.5, z + nz * depth * 0.5, flip ? nx : -nx, flip ? nz : -nz, depth, 0, found > 0);
      found++;
    };
    if (whole < 1e-6) {
      point(ax, az);
      return found;
    }
    if (sb < low || sa > high) {
      // Only corners meet.
      if (sb < low) point(bx, bz);
      else point(ax, az);
      return found;
    }
    const t0 = sa < low ? (low - sa) / whole : 0,
      t1 = sb > high ? (high - sa) / whole : 1;
    const x0 = ax + (bx - ax) * t0,
      z0 = az + (bz - az) * t0,
      x1 = ax + (bx - ax) * t1,
      z1 = az + (bz - az) * t1,
      deep0 = x0 * nx + z0 * nz < base,
      deep1 = x1 * nx + z1 * nz < base;
    // A short stretch counts as its middle.
    if (deep0 && deep1 && (t1 - t0) * whole < 0.4) {
      point((x0 + x1) / 2, (z0 + z1) / 2);
      return found;
    }
    point(x0, z0);
    if (t1 > t0) point(x1, z1);
    return found;
  }

  function place(o: Body) {
    for (let i = 0; i < present; i++) if (bodies[i] === o) return i;
    if (present === shiftX.length) {
      shiftX = new Float64Array(present * 2);
      shiftZ = new Float64Array(present * 2);
      turned = new Float64Array(present * 2);
    }
    bodies[present] = o;
    return present++;
  }
  function shove(t: Touch, ux: number, uz: number, size: number, armA: number, armB: number) {
    const { a, b } = t;
    a.vx += (size * ux) / a.mass;
    a.vz += (size * uz) / a.mass;
    a.spin += (size * armA) / turning(a);
    if (!b) return;
    b.vx -= (size * ux) / b.mass;
    b.vz -= (size * uz) / b.mass;
    b.spin -= (size * armB) / turning(b);
  }

  return {
    all,
    get count() {
      return count;
    },
    clear() {
      count = 0;
    },
    /** Forgets what was added after there were so many. */
    keep(n: number) {
      count = n;
    },
    /** Two cars. Returns at how many points they touch. */
    cars(a: Body, A: Outline, b: Body, B: Outline) {
      const dx = A.middleX - B.middleX,
        dz = A.middleZ - B.middleZ,
        far = A.reach + B.reach;
      if (dx * dx + dz * dz > far * far) return 0;
      const ofA = apart(A, B.x, B.z, corners),
        sideA = bestSide;
      if (ofA > 0) return 0;
      const ofB = apart(B, A.x, A.z, corners),
        sideB = bestSide;
      if (ofB > 0) return 0;
      const flip = ofB > ofA + 0.002;
      const [p, q, i] = flip ? [B, A, sideB] : [A, B, sideA];
      // The side of the other that faces this one.
      let facing = 0,
        least = Infinity;
      for (let j = 0; j < corners; j++) {
        const d = p.nx[i] * q.nx[j] + p.nz[i] * q.nz[j];
        if (d < least) {
          least = d;
          facing = j;
        }
      }
      const k = (facing + 1) % corners;
      return clip(p, i, q.x[facing], q.z[facing], q.x[k], q.z[k], a, b, flip);
    },
    /** A straight piece of wall. */
    wall(a: Body, A: Outline, ax: number, az: number, bx: number, bz: number) {
      const ex = bx - ax,
        ez = bz - az,
        whole = ex * ex + ez * ez;
      if (!whole) return 0;
      const dx = A.middleX - ax,
        dz = A.middleZ - az;
      const t = Math.max(0, Math.min(1, (dx * ex + dz * ez) / whole));
      const px = dx - ex * t,
        pz = dz - ez * t;
      if (px * px + pz * pz > A.reach * A.reach) return 0;
      // Its face looks to where the middle of the car is.
      const long = Math.sqrt(whole);
      let nx = -ez / long,
        nz = ex / long;
      const off = dx * nx + dz * nz;
      if (off < 0) {
        nx = -nx;
        nz = -nz;
      }
      let deepest = Infinity,
        first = 0;
      for (let i = 0; i < corners; i++) {
        const d = (A.x[i] - ax) * nx + (A.z[i] - az) * nz;
        if (d < deepest) {
          deepest = d;
          first = i;
        }
      }
      if (deepest > 0) return 0;
      let most = -Infinity,
        side = 0;
      for (let i = 0; i < corners; i++) {
        const from = A.x[i] * A.nx[i] + A.z[i] * A.nz[i];
        const d = Math.min(ax * A.nx[i] + az * A.nz[i], bx * A.nx[i] + bz * A.nz[i]) - from;
        if (d > most) {
          most = d;
          side = i;
        }
      }
      if (most > 0) return 0;
      if (most > deepest + end) return clip(A, side, ax, az, bx, bz, a, undefined, false);
      // The two corners of the car that lie behind the face.
      const tx = ex / long,
        tz = ez / long;
      let found = 0;
      for (const i of [first, neighbour(A, first, nx, nz)]) {
        const depth = -((A.x[i] - ax) * nx + (A.z[i] - az) * nz);
        if (depth <= 0) continue;
        const along = Math.max(0, Math.min(long, (A.x[i] - ax) * tx + (A.z[i] - az) * tz));
        add(a, undefined, ax + tx * along, az + tz * along, nx, nz, depth, 0, found > 0);
        found++;
      }
      return found;
    },
    /** Something round that stands. */
    post(a: Body, A: Outline, x: number, z: number, radius: number) {
      const far = A.reach + radius,
        dx = x - A.middleX,
        dz = z - A.middleZ;
      if (dx * dx + dz * dz > far * far) return 0;
      let most = -Infinity,
        side = 0;
      for (let i = 0; i < corners; i++) {
        const d = (x - A.x[i]) * A.nx[i] + (z - A.z[i]) * A.nz[i];
        if (d > most) {
          most = d;
          side = i;
        }
      }
      if (most > radius) return 0;
      const j = (side + 1) % corners;
      let nx = A.nx[side],
        nz = A.nz[side],
        away = most;
      if (most > 0) {
        const ex = A.x[j] - A.x[side],
          ez = A.z[j] - A.z[side];
        const t = ((x - A.x[side]) * ex + (z - A.z[side]) * ez) / (ex * ex + ez * ez);
        if (t < 0 || t > 1) {
          const k = t < 0 ? side : j;
          const ux = x - A.x[k],
            uz = z - A.z[k];
          away = Math.sqrt(ux * ux + uz * uz);
          if (away > radius) return 0;
          if (away > 1e-9) {
            nx = ux / away;
            nz = uz / away;
          }
        }
      }
      add(a, undefined, x - nx * radius, z - nz * radius, -nx, -nz, radius - away, radius, false);
      return 1;
    },
    /** Parts everything that touches: first their speeds, then their places. */
    solve() {
      for (let i = 0; i < count; i++) {
        const t = all[i],
          { a, b, x, z, nx, nz } = t;
        t.armAN = (z - a.z) * nx - (x - a.x) * nz;
        t.armAT = (z - a.z) * -nz - (x - a.x) * nx;
        const ia = turning(a);
        let n = 1 / a.mass + t.armAN ** 2 / ia,
          s = 1 / a.mass + t.armAT ** 2 / ia;
        if (b) {
          const ib = turning(b);
          t.armBN = (z - b.z) * nx - (x - b.x) * nz;
          t.armBT = (z - b.z) * -nz - (x - b.x) * nx;
          n += 1 / b.mass + t.armBN ** 2 / ib;
          s += 1 / b.mass + t.armBT ** 2 / ib;
        }
        t.massN = 1 / n;
        t.massT = 1 / s;
      }
      for (let round = 0, change = 1; round < 32 && change > 0.002; round++) {
        change = 0;
        for (let k = 0; k < count; k++) {
          // To and fro, so that neither end of a flat touch takes more than the other.
          const t = all[round % 2 ? count - 1 - k : k],
            { a, b, x, z, nx, nz } = t;
          let rx = a.vx + a.spin * (z - a.z),
            rz = a.vz - a.spin * (x - a.x);
          if (b) {
            rx -= b.vx + b.spin * (z - b.z);
            rz -= b.vz - b.spin * (x - b.x);
          }
          const push = Math.max(0, t.push - (rx * nx + rz * nz - t.bounce) * t.massN);
          change = Math.max(change, Math.abs(push - t.push));
          shove(t, nx, nz, push - t.push, t.armAN, t.armBN);
          t.push = push;
          rx = a.vx + a.spin * (z - a.z);
          rz = a.vz - a.spin * (x - a.x);
          if (b) {
            rx -= b.vx + b.spin * (z - b.z);
            rz -= b.vz - b.spin * (x - b.x);
          }
          const most = (b ? sliding : rubbing) * t.push,
            drag = Math.max(-most, Math.min(most, t.drag - (rz * nx - rx * nz) * t.massT));
          shove(t, -nz, nx, drag - t.drag, t.armAT, t.armBT);
          t.drag = drag;
        }
      }
      present = 0;
      for (let i = 0; i < count; i++) {
        place(all[i].a);
        if (all[i].b) place(all[i].b!);
      }
      shiftX.fill(0, 0, present);
      shiftZ.fill(0, 0, present);
      turned.fill(0, 0, present);
      for (let round = 0; round < 6; round++)
        for (let i = 0; i < count; i++) {
          const t = all[i],
            { a, b, x, z, nx, nz } = t,
            p = place(a),
            q = b ? place(b) : -1;
          let moved = shiftX[p] * nx + shiftZ[p] * nz + turned[p] * t.armAN;
          if (b) moved -= shiftX[q] * nx + shiftZ[q] * nz + turned[q] * t.armBN;
          const left = t.depth - moved - slop;
          if (left <= 0) continue;
          const size = left * 0.7 * t.massN;
          shiftX[p] += (size * nx) / a.mass;
          shiftZ[p] += (size * nz) / a.mass;
          turned[p] += (size * t.armAN) / turning(a);
          if (!b) continue;
          shiftX[q] -= (size * nx) / b.mass;
          shiftZ[q] -= (size * nz) / b.mass;
          turned[q] -= (size * t.armBN) / turning(b);
        }
      for (let i = 0; i < present; i++) {
        bodies[i].x += shiftX[i];
        bodies[i].z += shiftZ[i];
        bodies[i].heading += turned[i];
      }
    },
  };
}
export type Touches = ReturnType<typeof touches>;

/** Which of the two corners beside a corner lies lower in a direction. */
function neighbour(p: Outline, i: number, nx: number, nz: number) {
  const j = (i + 1) % corners,
    k = (i + corners - 1) % corners;
  return p.x[j] * nx + p.z[j] * nz < p.x[k] * nx + p.z[k] * nz ? j : k;
}
