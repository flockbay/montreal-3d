import * as T from "three";
import { distant, furniture, playthings, plot } from "./playthings";
import { Solids, solidMaterial } from "./solids";

type Items = Record<string, number[][]>;

// Closer than this, a site gets the shape with every slat, or with every leaf.
const slats = 150,
  leaves = 60;
// Playgrounds stand together in squares of this size.
const cell = 160;

function standing([x, z, angle]: number[], level: number) {
  return new T.Matrix4().makeRotationY(angle ?? 0).setPosition(x, level, z);
}

/** How far around the target things are drawn, with a margin for its next moves. */
export function around(range: number) {
  return Math.max(110, range * 0.9) + 60;
}

/** Benches, tables, lamps, garden beds and play equipment of every park. */
export function fittings(
  items: Items,
  y: (x: number, z: number) => number,
  snow: { value: number },
  phone: boolean,
) {
  const group = new T.Group();
  const material = solidMaterial(snow);
  const refills: ((x: number, z: number, range: number) => void)[] = [];
  function mesh(shape: Solids, count: number) {
    const m = new T.InstancedMesh(shape.geometry(), material, count);
    m.castShadow = m.receiveShadow = true;
    m.count = 0;
    group.add(m);
    return m;
  }
  function repeated(
    draw: (s: Solids) => void,
    far: ((s: Solids) => void) | undefined,
    sites: number[][],
    reach: number,
    detailed: number,
  ) {
    const shape = (d: (s: Solids) => void) => {
      const s = new Solids();
      d(s);
      return mesh(s, sites.length);
    };
    const near = shape(draw),
      simple = far ? shape(far) : near;
    const places = sites.map((site) => standing(site, y(site[0], site[1])));
    refills.push((x, z, range) => {
      near.count = simple.count = 0;
      // The simple shapes cost little, so they reach as far as they can be seen.
      const within = far ? reach : Math.min(reach, around(range));
      if (range < reach)
        sites.forEach((site, i) => {
          const away = Math.hypot(site[0] - x, site[1] - z);
          if (away > within) return;
          const m = Math.max(away, range) < detailed ? near : simple;
          m.setMatrixAt(m.count++, places[i]);
        });
      for (const m of new Set([near, simple])) {
        m.visible = m.count > 0;
        if (!m.count) continue;
        m.instanceMatrix.needsUpdate = true;
        m.computeBoundingSphere();
      }
    });
  }
  for (const [kind, draw] of Object.entries(furniture)) {
    const sites = items[kind] ?? [];
    if (sites.length)
      repeated(draw, distant[kind], sites, kind === "lamp" ? 900 : 420, slats);
  }
  for (const crop of [0, 1, 2]) {
    const sites = (items.plot ?? []).filter((p) => p[5] % 3 === crop);
    if (sites.length)
      repeated(
        (s) => plot(s, crop, phone),
        (s) => plot(s, crop, phone, true),
        sites,
        phone ? 300 : 520,
        leaves,
      );
  }
  const grounds = new Map<string, Solids>();
  for (const [kind, draw] of Object.entries(playthings))
    for (const item of items[kind] ?? []) {
      const key = `${Math.floor(item[0] / cell)},${Math.floor(item[1] / cell)}`;
      const played = grounds.get(key) ?? new Solids();
      grounds.set(key, played);
      played.place = standing(item, y(item[0], item[1]));
      draw(played, item);
    }
  for (const played of grounds.values()) {
    const m = new T.Mesh(played.geometry(), material);
    m.castShadow = m.receiveShadow = true;
    m.geometry.computeBoundingSphere();
    const { center, radius } = m.geometry.boundingSphere!;
    group.add(m);
    refills.push((x, z, range) => {
      const away = Math.hypot(center.x - x, center.z - z) - radius;
      m.visible = range < 1500 && away < Math.max(300, around(range));
    });
  }
  let last: [number, number, number] | undefined;
  return Object.assign(group, {
    /** Draws what stands around the target; true when that has changed. */
    setRange(range: number, x: number, z: number) {
      if (last) {
        const [r, p, q] = last;
        const near = Math.max(range, 1),
          before = Math.max(r, 1);
        if (
          Math.hypot(x - p, z - q) < 25 &&
          Math.max(near / before, before / near) < 1.25
        )
          return false;
      }
      last = [range, x, z];
      for (const refill of refills) refill(x, z, range);
      return true;
    },
  });
}
