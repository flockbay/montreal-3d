import { inside, type Point } from "./geo.ts";

type Along = { x: number; y: number; z: number };
export type Standing = {
  center: Point;
  /** Metres from its middle to its farthest corner. */
  reach: number;
  base: number;
  parts: { h: number; rings: Point[][] }[];
};
export type Touch = { which: number; x: number; y: number; z: number; distance: number };

/** The first building that a ray meets, told from its outline and height. */
export function touched(
  { origin: o, direction: d }: { origin: Along; direction: Along },
  buildings: Standing[],
): Touch | undefined {
  let least = Infinity,
    found = -1;
  const level = Math.hypot(d.x, d.z);
  buildings.forEach(({ center: [cx, cz], reach, base, parts }, which) => {
    const x = cx - o.x,
      z = cz - o.z;
    // How far the ray passes beside it, and how far away that is.
    if (level > 1e-9 ? Math.abs(x * d.z - z * d.x) > reach * level : Math.hypot(x, z) > reach)
      return;
    if (level > 1e-9 && (x * d.x + z * d.z) / level < -reach) return;
    for (const { h, rings } of parts) {
      const top = base + h;
      const t = (top - o.y) / d.y;
      if (t > 0 && t < least && inside([o.x + d.x * t, o.z + d.z * t], rings))
        [least, found] = [t, which];
      for (const ring of rings)
        for (let i = 0; i < ring.length; i++) {
          const [ax, az] = ring[i],
            [bx, bz] = ring[(i + 1) % ring.length];
          const ex = bx - ax,
            ez = bz - az,
            across = d.x * ez - d.z * ex;
          if (Math.abs(across) < 1e-12) continue;
          const t = ((ax - o.x) * ez - (az - o.z) * ex) / across,
            along = ((ax - o.x) * d.z - (az - o.z) * d.x) / across;
          if (t <= 0 || t >= least || along < 0 || along > 1) continue;
          const y = o.y + d.y * t;
          // Walls reach below the middle of a building that stands on a slope.
          if (y <= top && y >= base - 3) [least, found] = [t, which];
        }
    }
  });
  if (found < 0) return;
  return {
    which: found,
    x: o.x + d.x * least,
    y: o.y + d.y * least,
    z: o.z + d.z * least,
    distance: least * Math.hypot(d.x, d.y, d.z),
  };
}
