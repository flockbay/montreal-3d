import * as T from "three";

const known = new WeakSet<T.BufferGeometry>();
const kept = new WeakSet<object>();
const least = 16384;

function forget(this: { array: unknown }) {
  this.array = null;
}
/** Lets go of an attribute's numbers once the graphics chip has its own copy. */
export const once = (attribute: T.BufferAttribute) =>
  attribute.onUpload(forget as () => void);

/** Keeps the numbers of a shape whose attributes outlive the meshes drawn with them. */
export function keepShape(geometry: T.BufferGeometry) {
  for (const a of [geometry.index, ...Object.values(geometry.attributes)])
    if (a) kept.add(a);
  return geometry;
}

type Points = T.BufferAttribute | T.InterleavedBufferAttribute;
/** Calls back with every point, read straight from the numbers where they lie side by side. */
function each(points: Points, see: (x: number, y: number, z: number) => void) {
  const plain =
    points instanceof T.BufferAttribute &&
    points.itemSize === 3 &&
    points.array instanceof Float32Array;
  if (plain) {
    const { array } = points;
    for (let i = 0; i < array.length; i += 3)
      see(array[i], array[i + 1], array[i + 2]);
  } else
    for (let i = 0; i < points.count; i++)
      see(points.getX(i), points.getY(i), points.getZ(i));
}
export function boxOf(points: Points) {
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity];
  each(points, (x, y, z) => {
    if (x < low[0]) low[0] = x;
    if (y < low[1]) low[1] = y;
    if (z < low[2]) low[2] = z;
    if (x > high[0]) high[0] = x;
    if (y > high[1]) high[1] = y;
    if (z > high[2]) high[2] = z;
  });
  return new T.Box3(new T.Vector3(...low), new T.Vector3(...high));
}
/** The sphere around the middle of the box that holds every point. */
export function sphereOf(points: Points, box: T.Box3) {
  const center = box.getCenter(new T.Vector3());
  let far = 0;
  each(points, (x, y, z) => {
    const d =
      (x - center.x) ** 2 + (y - center.y) ** 2 + (z - center.z) ** 2;
    if (d > far) far = d;
  });
  return new T.Sphere(center, Math.sqrt(far));
}

/**
 * Shapes that never change need no second copy in memory. Those that do change say so
 * with a dynamic usage. A lost graphics context cannot be filled again after this.
 * The triangles of a `traced` shape stay, for the taps that land on it.
 */
export function lightenShape(geometry: T.BufferGeometry, traced = false) {
  if (known.has(geometry)) return;
  known.add(geometry);
  const { index, attributes } = geometry;
  const { position } = attributes;
  if (!position?.count) return;
  if (position.array) {
    if (!geometry.boundingBox) geometry.boundingBox = boxOf(position);
    if (!geometry.boundingSphere)
      geometry.boundingSphere = sphereOf(position, geometry.boundingBox);
  }
  for (const [name, a] of Object.entries({ index, ...attributes }))
    if (
      !(traced && /^(index|position|normal|uv)$/.test(name)) &&
      a instanceof T.BufferAttribute &&
      !kept.has(a) &&
      !(a instanceof T.InstancedBufferAttribute) &&
      a.usage === T.StaticDrawUsage &&
      a.array?.byteLength >= least
    )
      once(a);
}

export function lighten(world: T.Object3D) {
  world.traverse((o) => {
    const { geometry, userData } = o as T.Mesh;
    if (geometry)
      lightenShape(geometry, Boolean(userData.owners || userData.poles));
  });
}
