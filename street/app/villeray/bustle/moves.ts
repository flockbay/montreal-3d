/** What a file of numbers holds: a header in words, and what follows it. */
export function opened<Head>(packed: ArrayBuffer): [head: Head, at: number] {
  const size = new DataView(packed).getUint32(0, true);
  return [JSON.parse(new TextDecoder().decode(new Uint8Array(packed, 4, size))), 4 + size];
}

type Vec = [x: number, y: number, z: number];
export type Clip = {
  frames: number;
  seconds: number;
  /** Metres ahead and to the right that a person moves in one round. */
  travel: [ahead: number, right: number];
  loops: boolean;
  /** For each frame whether the left and the right foot stand, as 0 and 1. */
  stands?: [left: string, right: string];
  /** Its first frame among all of them. */
  from: number;
};
type Head = {
  bones: string[];
  /** The bone that carries each, which always comes before it. */
  parents: number[];
  joints: Vec[];
  clips: Record<string, Omit<Clip, "from">>;
};
/** Someone's bones: where each starts at rest, and how it lies against those of the recordings. */
export type Frame = { joints: Vec[]; bind: number[][] };

/** How a body is held: the turn of every bone against its rest, and where the pelvis is. */
export type Pose = { turns: Float32Array; seat: Float32Array };

/** Every movement, as it was recorded on one skeleton. */
export function movesFrom(packed: ArrayBuffer) {
  const [head, at] = opened<Head>(packed);
  const count = head.bones.length,
    clips: Record<string, Clip> = {};
  let frames = 0;
  for (const [name, clip] of Object.entries(head.clips)) {
    clips[name] = { ...clip, from: frames };
    frames += clip.frames;
  }
  const turns = new Int16Array(packed, at, frames * count * 4),
    seats = new Int16Array(packed, at + turns.byteLength, frames * 3);
  /** How a body is held at a moment of a movement, from 0 to 1. */
  function read({ from, frames, loops }: Clip, share: number, into: Pose) {
    const t = loops ? (share - Math.floor(share)) * frames : Math.max(0, Math.min(1, share)) * (frames - 1);
    const k = Math.min(frames - 1, Math.floor(t)),
      w = t - k,
      next = loops ? (k + 1) % frames : Math.min(frames - 1, k + 1);
    const a = (from + k) * count * 4,
      b = (from + next) * count * 4;
    for (let i = 0; i < count * 4; i += 4) {
      let dot = 0;
      for (let j = 0; j < 4; j++) dot += turns[a + i + j] * turns[b + i + j];
      const v = dot < 0 ? -w : w;
      for (let j = 0; j < 4; j++) into.turns[i + j] = turns[a + i + j] * (1 - w) + turns[b + i + j] * v;
      even(into.turns, i);
    }
    for (let j = 0; j < 3; j++)
      into.seat[j] = (seats[(from + k) * 3 + j] * (1 - w) + seats[(from + next) * 3 + j] * w) / 8000;
    return into;
  }
  return {
    clips,
    bones: head.bones,
    parents: head.parents,
    joints: head.joints,
    frames,
    count,
    read,
    pose: (): Pose => ({ turns: new Float32Array(count * 4), seat: new Float32Array(3) }),
    bone: (name: string) => head.bones.indexOf(name),
  };
}
export type Moves = ReturnType<typeof movesFrom>;

/** Makes a quaternion as long as 1. */
function even(q: Float32Array, i: number) {
  const long = Math.hypot(q[i], q[i + 1], q[i + 2], q[i + 3]) || 1;
  for (let j = 0; j < 4; j++) q[i + j] /= long;
}

/** Moves a pose towards another one, by a share from 0 to 1. */
export function blend(into: Pose, to: Pose, share: number) {
  if (share <= 0) return into;
  const { turns } = into;
  for (let i = 0; i < turns.length; i += 4) {
    let dot = 0;
    for (let j = 0; j < 4; j++) dot += turns[i + j] * to.turns[i + j];
    const v = dot < 0 ? -share : share;
    for (let j = 0; j < 4; j++) turns[i + j] = turns[i + j] * (1 - share) + to.turns[i + j] * v;
    even(turns, i);
  }
  for (let j = 0; j < 3; j++) into.seat[j] += (to.seat[j] - into.seat[j]) * share;
  return into;
}

/** a = p · a for quaternions x, y, z, w: turns a bone further, seen from outside. */
export function turnBy(q: Float32Array, i: number, x: number, y: number, z: number, w: number) {
  const [a, b, c, d] = [q[i], q[i + 1], q[i + 2], q[i + 3]];
  q[i] = w * a + x * d + y * c - z * b;
  q[i + 1] = w * b - x * c + y * d + z * a;
  q[i + 2] = w * c + x * b - y * a + z * d;
  q[i + 3] = w * d - x * a - y * b - z * c;
}
/** Swaps left and right. */
export function mirrored({ bones }: Moves, pose: Pose) {
  const { turns, seat } = pose,
    from = turns.slice();
  bones.forEach((name, k) => {
    const other = /^[LR] /.test(name) ? bones.indexOf((name[0] === "L" ? "R" : "L") + name.slice(1)) : k;
    for (let j = 0; j < 4; j++) turns[k * 4 + j] = from[other * 4 + j] * (j < 2 ? -1 : 1);
  });
  seat[2] *= -1;
  return pose;
}
const swung = [0, 0, 0];
/** Where a quaternion takes a vector. The answer is only good until the next question. */
export function carried(q: ArrayLike<number>, i: number, x: number, y: number, z: number) {
  const [a, b, c, w] = [q[i], q[i + 1], q[i + 2], q[i + 3]];
  const u = 2 * (b * z - c * y),
    v = 2 * (c * x - a * z),
    t = 2 * (a * y - b * x);
  swung[0] = x + w * u + b * t - c * v;
  swung[1] = y + w * v + c * u - a * t;
  swung[2] = z + w * t + a * v - b * u;
  return swung;
}

/** Moves told on the skeleton of the recordings, on the bones of someone. */
export function worn(moves: Moves, { joints, bind }: Frame) {
  const { count, parents } = moves;
  const grown = joints[0][1] / moves.joints[0][1];
  /** Each bone against the one that carries it. */
  const steps = joints.map((p, k) => (parents[k] < 0 ? p : p.map((v, j) => v - joints[parents[k]][j])));
  const places = new Float32Array(count * 3);
  return {
    /** How large someone is against the person of the recordings. */
    grown,
    joints,
    /** The length of a bone. */
    long: (bone: number) => Math.hypot(...steps[bone]),
    /** Makes a pose of the recordings one of this person. */
    fit(pose: Pose) {
      for (let k = 0; k < count; k++) {
        const [x, y, z, w] = bind[k],
          q = pose.turns,
          i = k * 4;
        const [a, b, c, d] = [q[i], q[i + 1], q[i + 2], q[i + 3]];
        q[i] = d * x + a * w + b * z - c * y;
        q[i + 1] = d * y - a * z + b * w + c * x;
        q[i + 2] = d * z + a * y - b * x + c * w;
        q[i + 3] = d * w - a * x - b * y - c * z;
      }
      for (let j = 0; j < 3; j++) pose.seat[j] *= grown;
      return pose;
    },
    /** Where every bone starts in a pose. The list is written anew by the next question. */
    places({ turns, seat }: Pose) {
      for (let k = 0; k < count; k++) {
        const p = parents[k];
        if (p < 0) {
          places.set(seat, k * 3);
          continue;
        }
        const [x, y, z] = steps[k],
          by = carried(turns, p * 4, x, y, z);
        for (let j = 0; j < 3; j++) places[k * 3 + j] = places[p * 3 + j] + by[j];
      }
      return places;
    },
    /** What takes a point of the resting body to where a pose has it: three rows of four for each bone. */
    matrices(pose: Pose, into: Float32Array | number[], at = 0) {
      this.places(pose);
      const q = pose.turns;
      for (let k = 0; k < count; k++) {
        const i = k * 4,
          o = at + k * 12;
        const [x, y, z, w] = [q[i], q[i + 1], q[i + 2], q[i + 3]];
        const [a, b, c] = joints[k];
        into[o] = 1 - 2 * (y * y + z * z);
        into[o + 1] = 2 * (x * y - w * z);
        into[o + 2] = 2 * (x * z + w * y);
        into[o + 4] = 2 * (x * y + w * z);
        into[o + 5] = 1 - 2 * (x * x + z * z);
        into[o + 6] = 2 * (y * z - w * x);
        into[o + 8] = 2 * (x * z - w * y);
        into[o + 9] = 2 * (y * z + w * x);
        into[o + 10] = 1 - 2 * (x * x + y * y);
        for (let j = 0; j < 3; j++) {
          const r = o + j * 4;
          into[r + 3] = places[k * 3 + j] - (into[r] * a + into[r + 1] * b + into[r + 2] * c);
        }
      }
      return into;
    },
  };
}
export type Worn = ReturnType<typeof worn>;

/** The least turn that takes one direction to another, as a quaternion. */
export function between(ax: number, ay: number, az: number, bx: number, by: number, bz: number): [number, number, number, number] {
  const long = Math.sqrt((ax * ax + ay * ay + az * az) * (bx * bx + by * by + bz * bz)) || 1;
  const x = ay * bz - az * by,
    y = az * bx - ax * bz,
    z = ax * by - ay * bx,
    w = long + ax * bx + ay * by + az * bz;
  const size = Math.hypot(x, y, z, w);
  return size < 1e-6 ? [0, 0, 1, 0] : [x / size, y / size, z / size, w / size];
}

/** Bends a leg or an arm so that its end comes to a place, with the knee or elbow on its own side. */
export function reachFor(
  pose: Pose,
  { places }: Worn,
  /** The upper and the lower bone, and the one at the end. */
  [upper, lower, end]: readonly [number, number, number],
  [x, y, z]: readonly [number, number, number],
) {
  const at = places(pose);
  const p = (b: number): Vec => [at[b * 3], at[b * 3 + 1], at[b * 3 + 2]];
  const [h, k, a] = [p(upper), p(lower), p(end)];
  const span = (u: Vec, v: Vec) => Math.hypot(v[0] - u[0], v[1] - u[1], v[2] - u[2]);
  const first = span(h, k),
    second = span(k, a);
  let way: Vec = [x - h[0], y - h[1], z - h[2]];
  const asked = Math.hypot(...way) || 1;
  const far = Math.max(Math.abs(first - second) * 1.05, Math.min(asked, (first + second) * 0.9985));
  way = [way[0] / asked, way[1] / asked, way[2] / asked];
  const along = (first ** 2 - second ** 2 + far ** 2) / (2 * far),
    out = Math.sqrt(Math.max(0, first ** 2 - along ** 2));
  // The joint keeps the side that it bends to, seen against the new way.
  const old: Vec = [a[0] - h[0], a[1] - h[1], a[2] - h[2]],
    size = Math.hypot(...old) || 1;
  const turn = between(old[0], old[1], old[2], way[0], way[1], way[2]);
  const own: Vec = [k[0] - h[0], k[1] - h[1], k[2] - h[2]];
  const onWay = (own[0] * old[0] + own[1] * old[1] + own[2] * old[2]) / size ** 2;
  let side: Vec = [own[0] - old[0] * onWay, own[1] - old[1] * onWay, own[2] - old[2] * onWay];
  if (Math.hypot(...side) < 1e-4) side = [1, 0, 0];
  const s = [...carried(turn, 0, side[0], side[1], side[2])];
  const dot = s[0] * way[0] + s[1] * way[1] + s[2] * way[2];
  for (let j = 0; j < 3; j++) s[j] -= way[j] * dot;
  const wide = Math.hypot(...s) || 1;
  const knee = way.map((v, j) => h[j] + v * along + (s[j] / wide) * out);
  const tip = way.map((v, j) => h[j] + v * far);
  turnBy(pose.turns, upper * 4, ...between(own[0], own[1], own[2], knee[0] - h[0], knee[1] - h[1], knee[2] - h[2]));
  turnBy(
    pose.turns,
    lower * 4,
    ...between(a[0] - k[0], a[1] - k[1], a[2] - k[2], tip[0] - knee[0], tip[1] - knee[1], tip[2] - knee[2]),
  );
}
