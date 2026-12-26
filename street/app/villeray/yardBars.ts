import * as T from "three";

type XYZ = [x: number, y: number, z: number];
export type YardKind = "iron_fence" | "picket_fence" | "chain_link" | "low_wall" | "hedge";
/** A straight fence before a home, from post to post in the world, with its height and colour. */
export type YardRun = { p: XYZ; q: XYZ; kind: YardKind; tall: number; color: string };
/** A bar as a unit box in its place, with its colour. */
export type Bar = [place: T.Matrix4, color: string];

const up = new T.Vector3(0, 1, 0);
const fine = 1e-4;
/** The middle one of a box's three sizes: a bar's width, a board's height. */
export function thickness({ elements: e }: T.Matrix4) {
  const middle = [0, 4, 8].map((i) => Math.hypot(e[i], e[i + 1], e[i + 2])).sort((a, b) => a - b)[1];
  return Math.round(middle / fine) * fine;
}
/** The same bars from the thickest down. Those of one thickness keep their order. */
export const sorted = <B extends readonly [T.Matrix4, ...unknown[]]>(bars: readonly B[]) =>
  bars.map((bar) => ({ bar, thick: thickness(bar[0]) })).sort((a, b) => b.thick - a.thick);

/** A fence is known by the middle of its foot. */
export const runKey = (p: Readonly<XYZ>, q: Readonly<XYZ>) =>
  [p[0] + q[0], p[2] + q[2]].map((v) => Math.round(v * 10)).join();
/** Where the bars of each fence lie among all of a mesh: stretches of a first row and how many. */
export type Rows = Record<string, number[]>;

/** The bars of a fence between two shares of its length. */
export function fenceBars({ p, q, kind, tall, color }: YardRun, from = 0, to = 1): Bar[] {
  const bars: Bar[] = [];
  const at = (t: number, h: number): XYZ => [
    p[0] + (q[0] - p[0]) * t,
    p[1] + (q[1] - p[1]) * t + h,
    p[2] + (q[2] - p[2]) * t,
  ];
  const run = Math.hypot(q[0] - p[0], q[2] - p[2]),
    turn = -Math.atan2(q[2] - p[2], q[0] - p[0]);
  const rod = (a: XYZ, b: XYZ, size: number) => {
    const axis = new T.Vector3(...b).sub(new T.Vector3(...a)),
      length = axis.length();
    if (length < 0.0001) return;
    const middle = new T.Vector3(...a).add(new T.Vector3(...b)).multiplyScalar(0.5);
    bars.push([
      new T.Matrix4().compose(
        middle,
        new T.Quaternion().setFromUnitVectors(up, axis.normalize()),
        new T.Vector3(size, length, size),
      ),
      color,
    ]);
  };
  if (kind === "low_wall") {
    // Slabs of a wall with a coping, as long as they fit.
    const n = Math.max(1, Math.ceil((run * (to - from)) / 1.5));
    for (let i = 0; i < n; i++) {
      const place = (h: number, high: number, wide: number) =>
        new T.Matrix4()
          .makeScale((run * (to - from)) / n, high, wide)
          .premultiply(new T.Matrix4().makeRotationY(turn))
          .setPosition(...at(from + ((to - from) * (i + 0.5)) / n, h));
      bars.push([place(tall / 2 - 0.1, tall + 0.2, 0.2), color], [place(tall + 0.03, 0.06, 0.27), "#c2bbad"]);
    }
    return bars;
  }
  const within = (t: number) => t >= from - 1e-6 && t <= to + 1e-6;
  const white = kind === "picket_fence";
  const posts = Math.max(1, Math.round(run / 2));
  for (let i = 0; i <= posts; i++)
    if (within(i / posts)) rod(at(i / posts, -0.1), at(i / posts, tall + 0.05), white ? 0.09 : 0.045);
  for (const h of kind === "chain_link" ? [tall] : [0.12, tall - 0.08])
    rod(at(from, h), at(to, h), white ? 0.05 : 0.03);
  if (kind === "chain_link") {
    const n = Math.max(1, Math.round(run / 0.22)),
      lean = Math.min(1, tall / run);
    // Of a wire only what lies within the stretch.
    const wire = (t: number, rises: boolean) => {
      const [a, b] = [Math.max(from, t), Math.min(to, t + lean)];
      if (b <= a) return;
      const high = (u: number) => {
        const share = (u - t) / lean;
        return 0.04 + (tall - 0.04) * (rises ? share : 1 - share);
      };
      rod(at(a, high(a)), at(b, high(b)), 0.006);
    };
    for (let i = 0; i < n; i++)
      for (const rises of [true, false]) wire((i / n) * (1 - lean), rises);
    return bars;
  }
  const n = Math.max(1, Math.round(run / (white ? 0.14 : 0.12)));
  for (let i = 1; i < n; i++) {
    if (!within(i / n)) continue;
    if (!white) {
      rod(at(i / n, 0.04), at(i / n, tall), 0.016);
      continue;
    }
    const board = new T.Matrix4().makeScale(0.075, tall - 0.04, 0.02).premultiply(new T.Matrix4().makeRotationY(turn));
    bars.push([board.setPosition(...at(i / n, tall / 2)), color]);
  }
  return bars;
}
