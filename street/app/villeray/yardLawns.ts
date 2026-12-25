import { sidewalkRise, type Approach, type Yard } from "./slabs.ts";
import type { Chore } from "./chores.ts";

/** Yards of this finish are lawns. */
const turf = 8;
/** How strongly a lawn is marked: more than nothing, and less than ground that grows no grass. */
export const lawnMark = 0.2;
/** The height above the terrain that full brightness stands for, in metres. */
export const lawnTop = 0.12;

const encoded = (height: number) => {
  const l = Math.min(1, height / lawnTop);
  return 255 * (l < 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055);
};

/** Paints how high the front lawns lie, for the blades of grass that stand on them. */
export function* markLawns(
  ctx: Pick<
    CanvasRenderingContext2D,
    | "beginPath" | "moveTo" | "lineTo" | "closePath" | "fill" | "createLinearGradient"
    | "fillStyle" | "globalCompositeOperation"
  >,
  yards: Yard[],
  approaches: Approach[],
  cx: number,
  cz: number,
  reach: number,
): Chore {
  for (const [id, angle, x, z, depth, rings] of yards) {
    if (id !== turf || Math.abs(x - cx) > reach || Math.abs(z - cz) > reach) continue;
    const dx = Math.cos(angle),
      dz = Math.sin(angle);
    const away = (p: number[]) => (p[0] - x) * dz - (p[1] - z) * dx;
    const spot = (u: number, v: number) => [x + dx * u + dz * v, z + dz * u - dx * v] as const;
    const far = rings[0].map(away),
      [low, high] = [Math.min(...far), Math.max(...far)];
    // The same two heights as the surface of the yard.
    const [wall, walk] = [low, high].map((v) => (v > depth * 0.5 ? sidewalkRise - 0.009 : 0.019));
    const slope = ctx.createLinearGradient(...spot(0, low), ...spot(0, high));
    for (let i = 0; i <= 4; i++)
      slope.addColorStop(i / 4, `rgb(${encoded(wall + ((walk - wall) * i) / 4).toFixed(0)} 0 0 / ${lawnMark})`);
    ctx.fillStyle = slope;
    ctx.beginPath();
    for (const ring of rings) {
      ring.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
      ctx.closePath();
    }
    ctx.fill("evenodd");
    // Nothing grows through the paths to the doors.
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "#000";
    for (const path of approaches) {
      if (Math.abs(x - path.x) > 0.012 || Math.abs(z - path.z) > 0.012) continue;
      const side = path.width / 2 + 0.05;
      ctx.beginPath();
      ctx.moveTo(...spot(path.u - side, path.start));
      ctx.lineTo(...spot(path.u + side, path.start));
      ctx.lineTo(...spot(path.u + side, high + 0.1));
      ctx.lineTo(...spot(path.u - side, high + 0.1));
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
    yield;
  }
}
