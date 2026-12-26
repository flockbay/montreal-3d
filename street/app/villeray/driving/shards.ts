import * as T from "three";

/**
 * Takes a shape apart into at most so many pieces. Corners that touch belong together, so no board or
 * bar is cut, and those that are close to each other stay in one piece.
 */
export function shards(shape: T.BufferGeometry, most: number): T.BufferGeometry[] {
  const loose = shape.index ? shape.toNonIndexed() : shape,
    { position } = loose.attributes,
    many = position.count / 3;
  const owner = Int32Array.from({ length: many }, (_, i) => i);
  const root = (i: number): number => {
    while (owner[i] !== i) i = owner[i] = owner[owner[i]];
    return i;
  };
  const corners = new Map<string, number>();
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v * 500)).join(),
      triangle = Math.floor(i / 3),
      other = corners.get(key);
    if (other === undefined) corners.set(key, triangle);
    else owner[root(triangle)] = root(other);
  }
  const bodies = new Map<number, { triangles: number[]; x: number; y: number; z: number }>();
  for (let i = 0; i < many; i++) {
    const r = root(i);
    if (!bodies.has(r)) bodies.set(r, { triangles: [], x: 0, y: 0, z: 0 });
    const body = bodies.get(r)!;
    body.triangles.push(i);
    for (let k = 0; k < 3; k++) {
      body.x += position.getX(3 * i + k);
      body.y += position.getY(3 * i + k);
      body.z += position.getZ(3 * i + k);
    }
  }
  const all = [...bodies.values()].map(({ triangles, x, y, z }) => {
    const n = triangles.length * 3;
    return { triangles, at: [x / n, y / n, z / n] };
  });
  // The places furthest from each other, around which the rest gathers.
  const middles = [all[0]];
  const away = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const least = all.map(({ at }) => away(at, all[0].at));
  while (middles.length < Math.min(most, all.length)) {
    const next = least.indexOf(Math.max(...least));
    if (!least[next]) break;
    middles.push(all[next]);
    all.forEach(({ at }, i) => (least[i] = Math.min(least[i], away(at, all[next].at))));
  }
  const heaps = middles.map((): number[] => []);
  for (const { triangles, at } of all) {
    let best = 0;
    middles.forEach((m, i) => away(at, m.at) < away(at, middles[best].at) && (best = i));
    heaps[best].push(...triangles);
  }
  return heaps
    .filter((heap) => heap.length)
    .map((heap) => {
      const piece = new T.BufferGeometry();
      for (const [name, a] of Object.entries(loose.attributes) as [string, T.BufferAttribute][]) {
        const step = a.itemSize * 3,
          array = new (a.array.constructor as Float32ArrayConstructor)(heap.length * step);
        heap.forEach((t, i) => array.set(a.array.subarray(t * step, (t + 1) * step), i * step));
        piece.setAttribute(name, new T.BufferAttribute(array, a.itemSize, a.normalized));
      }
      return piece;
    });
}
