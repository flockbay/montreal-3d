import { between, carried, reachFor, turnBy, type Moves, type Pose, type Worn } from "./moves.ts";

import { turnBetween } from "./path.ts";

type Vec = readonly [x: number, y: number, z: number];
/** A car as a falling body meets it. */
export type Block = { x: number; z: number; heading: number; long: number; wide: number; tall?: number; vx: number; vz: number };
/** What stops someone who falls. */
export type Obstacles = {
  ground(x: number, z: number): number;
  /** The nearest place with so much room to walls and posts. */
  hold(x: number, z: number, room: number): readonly [number, number];
  cars(): readonly Block[];
};
/** How fast something hits someone, and how high above the ground. */
export type Blow = { vx: number; vz: number; high: number; up?: number };

/** The points that a falling body is made of. Left always comes before right. */
const [hip, shoulder, head, crown, elbow, hand, knee, ankle, toe] = [0, 2, 4, 5, 6, 8, 10, 12, 14];
const points = 16;
/** The bone that begins at each of them. */
const bones = [10, 18, 7, 15, 5, -1, 8, 16, 9, 17, 11, 19, 12, 20, 13, 21];
const girth = [0.12, 0.12, 0.11, 0.11, 0.1, 0.09, 0.05, 0.05, 0.04, 0.04, 0.07, 0.07, 0.06, 0.06, 0.03, 0.03];
/** One over the weight of each. The trunk weighs more than hands and feet. */
const light = [0.35, 0.35, 0.4, 0.4, 0.8, 1.2, 1.5, 1.5, 2, 2, 1, 1, 1.6, 1.6, 2.4, 2.4];
const gravity = 9.81,
  /** Clothes on asphalt. */
  rub = 0.72,
  beat = 1 / 90;
/** How high a car is so far ahead of its middle, as a share of half its length. */
function topAt(ahead: number, roof: number) {
  // Vans and buses have a flat face.
  const bonnet = roof > 1.95 ? roof : roof * 0.64;
  return bonnet + (roof - bonnet) * Math.max(0, Math.min(1, (0.5 - ahead) / 0.35));
}

/** Someone who falls: points held together by their bones, with weight, and without any will. */
export function tumble(
  joints: readonly Vec[],
  { x, y, z, heading, tall }: { x: number; y: number; z: number; heading: number; tall: number },
  from: "stands" | "rides",
  [vx, vz]: readonly [number, number],
  blow: Blow,
) {
  const rest = bones.map((b) => (b < 0 ? [joints[5][0], joints[5][1] + 0.2, joints[5][2]] : [...joints[b]]).map((v) => v * tall));
  const apart = (a: number, b: number) => Math.hypot(...rest[a].map((v, j) => v - rest[b][j]));
  /** Which points a bone holds at a distance, and how firmly. */
  const sticks: [a: number, b: number, long: number, firm: number][] = [];
  const tie = (a: number, b: number, firm = 1, share = 1) => sticks.push([a, b, apart(a, b) * share, firm]);
  const trunk = [0, 1, 2, 3, head];
  trunk.forEach((a, i) => trunk.slice(i + 1).forEach((b) => tie(a, b)));
  tie(head, crown);
  for (const side of [0, 1]) {
    tie(shoulder + side, crown, 0.12);
    tie(shoulder + side, elbow + side);
    tie(elbow + side, hand + side);
    tie(hip + side, knee + side);
    tie(knee + side, ankle + side);
    tie(ankle + side, toe + side);
    tie(knee + side, toe + side, 0.4);
  }
  const bony = sticks.filter(([, , , firm]) => firm === 1);
  // Limbs are never quite limp.
  const slack: typeof sticks = [];
  for (const side of [0, 1]) {
    const arm = apart(shoulder + side, elbow + side) + apart(elbow + side, hand + side),
      leg = apart(hip + side, knee + side) + apart(knee + side, ankle + side);
    slack.push([shoulder + side, hand + side, arm * 0.8, 0.02], [hip + side, ankle + side, leg * 0.86, 0.025]);
  }

  // Arms hang down before a fall, and those who ride sit on a saddle.
  const start = rest.map((p) => [...p]);
  for (const side of [0, 1]) {
    const out = side ? 1 : -1;
    const [upper, lower] = [apart(shoulder + side, elbow + side), apart(elbow + side, hand + side)];
    if (from === "rides") {
      for (const k of [shoulder + side, ...(side ? [] : [head, crown])]) {
        const high = start[k][1] - rest[hip][1];
        start[k][0] += Math.sin(0.5) * high;
        start[k][1] -= (1 - Math.cos(0.5)) * high;
      }
      const thigh = apart(hip + side, knee + side) * 0.7;
      start[knee + side] = [rest[hip][0] + thigh, rest[hip][1] - thigh, rest[knee + side][2]];
      start[ankle + side] = [start[knee + side][0] - 0.08, start[knee + side][1] - apart(knee + side, ankle + side), rest[ankle + side][2]];
      start[toe + side] = [start[ankle + side][0] + apart(ankle, toe), start[ankle + side][1] - 0.04, rest[toe + side][2]];
      const [a, b, c] = start[shoulder + side];
      start[elbow + side] = [a + upper * 0.6, b - upper * 0.8, c + out * 0.05];
      start[hand + side] = [a + upper * 0.6 + lower * 0.8, b - upper * 0.8 - lower * 0.6, c + out * 0.03];
    } else {
      const [a, b, c] = start[shoulder + side];
      start[elbow + side] = [a, b - upper, c + out * 0.04];
      start[hand + side] = [a + lower * 0.35, b - upper - lower * 0.93, c + out * 0.04];
    }
  }
  const c = Math.cos(heading),
    s = Math.sin(heading);
  const spots = new Float32Array(points * 3),
    last = new Float32Array(points * 3);
  const strong = Math.min(1, 13 / (Math.hypot(blow.vx - vx, blow.vz - vz) || 1));
  start.forEach(([u, h, v], k) => {
    const place = [x + u * c + v * s, y + h, z + v * c - u * s];
    // What is hit goes along at once, and the rest is dragged after it.
    const share = strong * Math.max(0.12, 1 - Math.abs(h - blow.high) / 0.95) * 0.9;
    const lift = blow.up ?? Math.hypot(blow.vx - vx, blow.vz - vz) * strong * 0.09;
    const speed = [vx + (blow.vx - vx) * share, lift, vz + (blow.vz - vz) * share];
    for (let j = 0; j < 3; j++) {
      spots[k * 3 + j] = place[j];
      last[k * 3 + j] = place[j] - speed[j] * beat;
    }
  });
  let owed = 0,
    still = 0,
    turning = 0;

  const span = (a: number, b: number) =>
    Math.hypot(spots[a * 3] - spots[b * 3], spots[a * 3 + 1] - spots[b * 3 + 1], spots[a * 3 + 2] - spots[b * 3 + 2]);
  const mean = (a: number, j: number) => (spots[a * 3 + j] + spots[a * 3 + 3 + j]) / 2;
  const facing: [number, number, number] = [1, 0, 0];
  /** Which way the chest looks. */
  function chest() {
    const up = [0, 1, 2].map((j) => mean(shoulder, j) - mean(hip, j)),
      right = [0, 1, 2].map((j) => spots[(hip + 1) * 3 + j] - spots[hip * 3 + j] + spots[(shoulder + 1) * 3 + j] - spots[shoulder * 3 + j]);
    facing[0] = up[1] * right[2] - up[2] * right[1];
    facing[1] = up[2] * right[0] - up[0] * right[2];
    facing[2] = up[0] * right[1] - up[1] * right[0];
    const long = Math.hypot(...facing) || 1;
    for (let j = 0; j < 3; j++) facing[j] /= long;
    return facing;
  }
  function pull([a, b, long, firm]: (typeof sticks)[number]) {
    const far = span(a, b) || 1e-6;
    const by = ((far - long) / far / (light[a] + light[b])) * firm;
    for (let j = 0; j < 3; j++) {
      const d = (spots[b * 3 + j] - spots[a * 3 + j]) * by;
      spots[a * 3 + j] += d * light[a];
      spots[b * 3 + j] -= d * light[b];
    }
  }
  /** Knees only bend forward, and elbows only back. */
  function bend(from: number, joint: number, end: number, way: 1 | -1) {
    let off = 0;
    for (let j = 0; j < 3; j++) off += (spots[joint * 3 + j] - (spots[from * 3 + j] + spots[end * 3 + j]) / 2) * facing[j];
    if (off * way >= 0) return;
    for (let j = 0; j < 3; j++) {
      const d = facing[j] * off * 0.3;
      spots[joint * 3 + j] -= d;
      spots[end * 3 + j] += d * 0.5;
      spots[from * 3 + j] += d * 0.2;
    }
  }
  /** Keeps two points from coming closer than this. */
  function spread(a: number, b: number, least: number) {
    if (span(a, b) < least) pull([a, b, least, 0.5]);
  }
  /** Slows what slides over something that goes on by itself, by so many metres. */
  function grip(k: number, by: number, onX = 0, onZ = 0) {
    const dx = spots[k * 3] - last[k * 3] - onX,
      dz = spots[k * 3 + 2] - last[k * 3 + 2] - onZ;
    const far = Math.hypot(dx, dz);
    if (far < 1e-7) return;
    const share = Math.min(1, by / far);
    last[k * 3] += dx * share;
    last[k * 3 + 2] += dz * share;
  }
  /** Something lifts a point, but does not throw it up faster than so many metres a second. */
  function ease(k: number, most: number) {
    last[k * 3 + 1] = Math.max(last[k * 3 + 1], spots[k * 3 + 1] - most * beat);
  }
  function meet(k: number, { x, z, heading, long, wide, tall: roof = 1.45, vx, vz }: Block, side: number) {
    const c = Math.cos(heading),
      s = -Math.sin(heading),
      r = girth[k];
    const dx = spots[k * 3] - x,
      dz = spots[k * 3 + 2] - z;
    const a = dx * c + dz * s,
      b = dz * c - dx * s;
    const p = long + r - Math.abs(a),
      q = wide + r - Math.abs(b);
    if (p <= 0 || q <= 0) return;
    const floor = spots[k * 3 + 1] - r - topAt(a / long, roof) - y;
    if (floor >= 0) return;
    if (-floor < Math.min(p, q) + 0.12) {
      spots[k * 3 + 1] -= floor;
      ease(k, 2.4);
      // Sheet metal is slippery, and roofs are round.
      const off = side * 0.05 * beat;
      last[k * 3] += s * off;
      last[k * 3 + 2] -= c * off;
      return grip(k, Math.min(0.03, -floor) * 0.15, vx * beat, vz * beat);
    }
    const [e, f] = q < p ? [0, Math.sign(b) * q] : [Math.sign(a) * p, 0];
    const nx = c * e - s * f,
      nz = s * e + c * f;
    spots[k * 3] += nx;
    spots[k * 3 + 2] += nz;
    // It leaves the car no faster than the car goes.
    const deep = Math.hypot(nx, nz) || 1,
      out = Math.max(0, (vx * nx + vz * nz) / deep) * beat;
    const now = ((spots[k * 3] - last[k * 3]) * nx + (spots[k * 3 + 2] - last[k * 3 + 2]) * nz) / deep;
    last[k * 3] += (nx / deep) * (now - out);
    last[k * 3 + 2] += (nz / deep) * (now - out);
    // Whoever is pushed along by the front rolls off to the nearer side.
    if (p <= q) {
      const off = side * 0.06 * beat;
      last[k * 3] += s * off;
      last[k * 3 + 2] -= c * off;
    }
  }

  function step(world: Obstacles, cars: readonly Block[]) {
    for (let k = 0; k < points; k++)
      for (let j = 0; j < 3; j++) {
        const i = k * 3 + j,
          now = spots[i];
        spots[i] += (now - last[i]) * 0.9985 - (j === 1 ? gravity * beat * beat : 0);
        last[i] = now;
      }
    if (turning) {
      // Whoever lies on their face rolls over by themselves.
      const axis = [0, 1, 2].map((j) => mean(shoulder, j) - mean(hip, j)),
        long = Math.hypot(...axis) || 1;
      const by = (turning * beat) / long;
      const middle = [0, 1, 2].map((j) => (mean(shoulder, j) + mean(hip, j)) / 2);
      for (let k = 0; k < points; k++) {
        const [u, h, v] = [0, 1, 2].map((j) => last[k * 3 + j] - middle[j]);
        last[k * 3] = spots[k * 3] - (axis[1] * v - axis[2] * h) * by;
        last[k * 3 + 1] = spots[k * 3 + 1] - (axis[2] * u - axis[0] * v) * by;
        last[k * 3 + 2] = spots[k * 3 + 2] - (axis[0] * h - axis[1] * u) * by;
      }
    }
    chest();
    for (let n = 0; n < 6; n++) {
      if (!n) for (const t of slack) pull(t);
      for (const side of [0, 1]) {
        bend(hip + side, knee + side, ankle + side, 1);
        bend(shoulder + side, elbow + side, hand + side, -1);
        spread(hip + side, ankle + side, 0.32 * tall);
        spread(shoulder + side, hand + side, 0.2 * tall);
        // Knees come no closer to the chest than a belly allows, and legs do not cross.
        spread(shoulder + side, knee + side, 0.34 * tall);
      }
      spread(knee, knee + 1, 0.13 * tall);
      spread(ankle, ankle + 1, 0.1 * tall);
      for (const t of sticks) pull(t);
      for (let k = 0; k < points; k++) {
        const low = world.ground(spots[k * 3], spots[k * 3 + 2]) + girth[k] - spots[k * 3 + 1];
        if (low > 0) {
          spots[k * 3 + 1] += low;
          ease(k, 1.2);
          grip(k, low * rub);
        }
      }
    }
    for (const car of cars) {
      const dx = mean(hip, 0) - car.x,
        dz = mean(hip, 2) - car.z;
      if (Math.hypot(dx, dz) > car.long + 2.5) continue;
      // All of the body goes to the side that is nearer to its hips.
      const side = dz * Math.cos(car.heading) + dx * Math.sin(car.heading) < 0 ? -1 : 1;
      for (let k = 0; k < points; k++) meet(k, car, side);
    }
    // Joints take the swing out of every limb.
    for (const [a, b] of bony)
      for (let j = 0; j < 3; j++) {
        const [p, q] = [a * 3 + j, b * 3 + j];
        const d = (spots[q] - last[q] - (spots[p] - last[p])) * 0.02;
        last[q] += d;
        last[p] -= d;
      }
  }

  return {
    spots: spots as ArrayLike<number>,
    sticks: bony as readonly (readonly [number, number, number, number])[],
    far: span,
    /** Where the hips are. */
    middle: (): [number, number, number] => [mean(hip, 0), mean(hip, 1), mean(hip, 2)],
    /** Which way the body lies, from the hips to the head, as a heading. */
    get way() {
      return Math.atan2(mean(hip, 2) - mean(shoulder, 2), mean(shoulder, 0) - mean(hip, 0));
    },
    /** How far the chest looks up: 1 on the back, -1 on the face. */
    get up() {
      return chest()[1];
    },
    /** Seconds that it has hardly moved. */
    get still() {
      return still;
    },
    /** Turns over by itself, by so many radians a second. */
    roll(speed: number) {
      turning = speed;
    },
    /** Falls on for a moment. */
    advance(dt: number, world: Obstacles) {
      const [ax, ay, az] = this.middle(),
        cars = world.cars();
      owed = Math.min(owed + dt, 5 * beat);
      while (owed >= beat) {
        owed -= beat;
        step(world, cars);
      }
      for (let k = 0; k < points; k++) {
        const [u, , v] = [spots[k * 3], 0, spots[k * 3 + 2]];
        const [p, q] = world.hold(u, v, girth[k]);
        if (p === u && q === v) continue;
        // A wall takes away the speed towards it.
        const nx = p - u,
          nz = q - v,
          deep = Math.hypot(nx, nz) || 1;
        const into = Math.min(0, ((u - last[k * 3]) * nx + (v - last[k * 3 + 2]) * nz) / deep);
        spots[k * 3] = p;
        spots[k * 3 + 2] = q;
        last[k * 3] += nx + (nx / deep) * into;
        last[k * 3 + 2] += nz + (nz / deep) * into;
      }
      const [bx, by, bz] = this.middle();
      const calm = Math.hypot(bx - ax, by - ay, bz - az) < 0.16 * dt && by - y < 0.6;
      still = calm ? still + dt : 0;
    },
  };
}
export type Tumble = ReturnType<typeof tumble>;

type Turn = [x: number, y: number, z: number, w: number];
/** The turn that takes one body to another, each told by its way up and its way to the right. */
function turned(up: Vec, right: Vec, toUp: Vec, toRight: Vec): Turn {
  const first = between(...up, ...toUp);
  const side = [...carried(first, 0, ...right)] as unknown as Vec;
  const long = Math.hypot(...toUp) || 1,
    axis = toUp.map((v) => v / long) as unknown as Vec;
  const flat = (v: Vec): Vec => {
    const d = v[0] * axis[0] + v[1] * axis[1] + v[2] * axis[2];
    return [v[0] - axis[0] * d, v[1] - axis[1] * d, v[2] - axis[2] * d];
  };
  const [a, b] = [flat(side), flat(toRight)];
  const sine = (a[1] * b[2] - a[2] * b[1]) * axis[0] + (a[2] * b[0] - a[0] * b[2]) * axis[1] + (a[0] * b[1] - a[1] * b[0]) * axis[2];
  const half = Math.atan2(sine, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / 2;
  const q = new Float32Array(first);
  turnBy(q, 0, axis[0] * Math.sin(half), axis[1] * Math.sin(half), axis[2] * Math.sin(half), Math.cos(half));
  return [q[0], q[1], q[2], q[3]];
}

/** Holds a body the way someone has fallen, seen from where that person is said to stand. */
export function laid(
  moves: Moves,
  own: Worn,
  { spots }: Pick<Tumble, "spots">,
  person: { x: number; y: number; z: number; heading: number; tall: number },
  into: Pose,
) {
  const c = Math.cos(person.heading) / person.tall,
    s = Math.sin(person.heading) / person.tall;
  const at = (k: number): Vec => {
    const dx = spots[k * 3] - person.x,
      dz = spots[k * 3 + 2] - person.z;
    return [dx * c - dz * s, (spots[k * 3 + 1] - person.y) / person.tall, dz * c + dx * s];
  };
  const { joints } = own,
    { turns, seat } = into;
  const rest = (k: number): Vec => joints[bones[k]];
  const less = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const half = (a: Vec, b: Vec): Vec => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const middle = (where: (k: number) => Vec, k: number) => half(where(k), where(k + 1));
  const up = less(middle(rest, shoulder), middle(rest, hip)),
    toUp = less(middle(at, shoulder), middle(at, hip));
  const across = (where: (k: number) => Vec, k: number) => less(where(k + 1), where(k));
  const low = turned(up, across(rest, hip), toUp, across(at, hip)),
    high = turned(up, across(rest, shoulder), toUp, across(at, shoulder));
  const put = (bone: number, q: ArrayLike<number>) => {
    for (let j = 0; j < 4; j++) turns[bone * 4 + j] = q[j];
  };
  const same = low[0] * high[0] + low[1] * high[1] + low[2] * high[2] + low[3] * high[3] < 0 ? -1 : 1;
  const mixed = (t: number) => {
    const q = low.map((v, j) => v * (1 - t) + high[j] * same * t),
      long = Math.hypot(...q) || 1;
    return q.map((v) => v / long);
  };
  // Pelvis, three parts of the back, neck, and what carries the arms.
  [0, 0.33, 0.66, 1].forEach((t, k) => put(k, mixed(t)));
  for (const bone of [4, 6, 14]) put(bone, high);
  /** Turns a bone from where the one that carries it has it to where the body lies. */
  const limb = (bone: number, carrier: number, was: Vec, is: Vec) => {
    put(bone, turns.subarray(carrier * 4, carrier * 4 + 4));
    const way = carried(turns, carrier * 4, ...was);
    turnBy(turns, bone * 4, ...between(way[0], way[1], way[2], ...is));
  };
  limb(5, 3, [0, 0.2, 0], less(at(crown), at(head)));
  for (const side of [0, 1]) {
    const arm = side ? 15 : 7,
      leg = side ? 18 : 10;
    limb(arm, 3, less(rest(elbow + side), rest(shoulder + side)), less(at(elbow + side), at(shoulder + side)));
    limb(arm + 1, arm, less(rest(hand + side), rest(elbow + side)), less(at(hand + side), at(elbow + side)));
    put(arm + 2, turns.subarray((arm + 1) * 4, (arm + 2) * 4));
    limb(leg, 0, less(rest(knee + side), rest(hip + side)), less(at(knee + side), at(hip + side)));
    limb(leg + 1, leg, less(rest(ankle + side), rest(knee + side)), less(at(ankle + side), at(knee + side)));
    limb(leg + 2, leg + 1, less(rest(toe + side), rest(ankle + side)), less(at(toe + side), at(ankle + side)));
    put(leg + 3, turns.subarray((leg + 2) * 4, (leg + 3) * 4));
  }
  const hips = middle(at, hip),
    under = carried(turns, 0, ...less(middle(rest, hip), joints[0]));
  for (let j = 0; j < 3; j++) seat[j] = hips[j] - under[j];
  return into;
}

/** Seconds that the recordings of getting up last, and how long they take over from a body. */
export const rising = { "rise front": 3.8, "rise back": 4.8 },
  fade = 0.7;
export const smooth = (v: number) => {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
};
const arms = [7, 15].map((k) => [k, k + 1, k + 2] as const);
/** Keeps the hands of someone who gets up out of the ground. */
export function handsOnGround(pose: Pose, own: Worn) {
  for (const arm of arms) {
    const [x, y, z] = own.places(pose).subarray(arm[2] * 3, arm[2] * 3 + 3);
    if (y < 0.04) reachFor(pose, own, arm, [x, 0.04, z]);
  }
}
/** Where someone who lies there stands while a recording gets them up, and which way they face. */
export function gettingUp(body: Pick<Tumble, "middle" | "way">, how: Lying) {
  const [x, , z] = body.middle(),
    heading = turnBetween(0, body.way - how.way);
  const c = Math.cos(heading),
    s = Math.sin(heading);
  return { heading, x: x - how.ahead * c - how.right * s, z: z - how.right * c + how.ahead * s };
}

/** How someone lies when a recording of getting up begins. */
export type Lying = {
  /** The hips, ahead and to the right of where they will stand, and above the ground. */
  ahead: number;
  right: number;
  high: number;
  /** From the hips to the head, as a heading, and how far the chest looks up. */
  way: number;
  up: number;
};
export function lying(moves: Moves): Record<"front" | "back", Lying> {
  const own = moves.joints;
  const how = (name: string): Lying => {
    const { turns, seat } = moves.read(moves.clips[name], 0, moves.pose());
    // The way from the pelvis to the neck.
    const to = [...carried(turns, 0, 0, 1, 0)],
      up = [...carried(turns, 3 * 4, 1, 0, 0)];
    return { ahead: seat[0], right: seat[2], high: seat[1] / own[0][1], way: Math.atan2(-to[2], to[0]), up: up[1] };
  };
  return { front: how("rise front"), back: how("rise back") };
}
