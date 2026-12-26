import { walls } from "./things.mjs";

const round = 16,
  heights = [0.5, 0.62, 0.76];
/** How far leaves may go into a wall: the outer twigs brush along it. */
const brush = 0.35;
/** A crown that goes in no deeper than this stays as it grew. */
const least = 0.6;
/** Ways to grow, from the one that changes a tree the least: a share of its width, and an angle. */
const ways = [...Array(9)].flatMap((_, a) => [...Array(9)].map((_, s) => ({ share: 1 - s / 20, angle: a / 50 }))).slice(1);

/** How deep a crown reaches into walls, and where that pushes it. */
export function reach(inside, [x, y, z], tall, wide, [aside, along] = [0, 0]) {
  let deep = 0;
  const away = [0, 0];
  for (const h of heights) {
    // The crown is round: narrower above and below its middle.
    const r = wide * Math.sqrt(1 - ((h - 0.62) / 0.42) ** 2);
    for (let i = 0; i < round; i++) {
      const [u, v] = [Math.cos((i * 2 * Math.PI) / round), Math.sin((i * 2 * Math.PI) / round)];
      for (const t of [0.4, 0.7, 0.95]) {
        const at = inside([x + aside * tall * h + u * r * t, y + tall * h, z + along * tall * h + v * r * t]).deep;
        if (at <= 0) continue;
        deep = Math.max(deep, Math.min(at, r * t));
        away[0] -= u * at;
        away[1] -= v * at;
      }
    }
  }
  return { deep, away };
}

/**
 * Trees that grew up beside a wall: they lean away from it and are narrower, as little as keeps their
 * crown out of it. Lists the tree, the twentieths of its width that it lost, and its lean in fiftieths
 * of a radian around a line on the ground.
 */
export function besideWalls(map, records) {
  const inside = walls(map),
    list = [];
  map.data.trees.forEach(([x, z], i) => {
    const [, , , , tall, wide] = records[i],
      foot = [x, map.ground(x, z), z];
    const first = reach(inside, foot, tall, wide);
    if (first.deep <= least) return;
    const long = Math.hypot(...first.away) || 1,
      [dx, dz] = first.away.map((v) => v / long);
    let best = { cost: Infinity };
    for (const way of ways.map((w) => ({ ...w, cost: (1 - w.share) * wide + w.angle * tall * 0.3 })).sort((a, b) => a.cost - b.cost)) {
      if (way.cost >= best.cost) break;
      const { deep } = reach(inside, foot, tall, wide * way.share, [dx * way.angle, dz * way.angle]);
      const cost = way.cost + Math.max(0, deep - brush) * 10;
      if (cost < best.cost) best = { ...way, cost };
    }
    const lost = Math.round((1 - best.share) * 20),
      lean = [dz, -dx].map((v) => Math.round(v * best.angle * 50) || 0);
    if (lost || lean[0] || lean[1]) list.push([i, lost, ...lean]);
  });
  return list;
}
