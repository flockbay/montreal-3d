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
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    if (!geometry.boundingBox) geometry.computeBoundingBox();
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
