import * as T from "three";

type Drawn = { meshes: T.Mesh[]; shapes: Set<T.BufferGeometry>; materials: Set<T.Material>; pictures: Set<T.Texture> };

/** Everything that a part of the scene is drawn with. */
function drawnWith(render: T.WebGLRenderer, part: T.Object3D): Drawn {
  const all: Drawn = { meshes: [], shapes: new Set(), materials: new Set(), pictures: new Set() };
  part.traverse((o) => {
    if (!(o instanceof T.Mesh || o instanceof T.Line || o instanceof T.Points)) return;
    all.meshes.push(o as T.Mesh);
    all.shapes.add(o.geometry);
    const { customDepthMaterial, customDistanceMaterial } = o;
    for (const material of [o.material, customDepthMaterial ?? [], customDistanceMaterial ?? []].flat() as T.Material[]) all.materials.add(material);
  });
  for (const material of all.materials) for (const picture of picturesOf(render, material)) all.pictures.add(picture);
  return all;
}
/** The materials that these parts of the scene are drawn with. */
export function materialsOf(parts: readonly T.Object3D[]) {
  const all = new Set<T.Material>();
  for (const part of parts) part.traverse((o) => [(o as Partial<T.Mesh>).material ?? []].flat().forEach((one) => all.add(one)));
  return all;
}
const listOf = (held: T.BufferAttribute | T.InterleavedBufferAttribute) => (held instanceof T.InterleavedBufferAttribute ? held.data : held);
const listsOf = ({ index, attributes }: T.BufferGeometry) => [...(index ? [index] : []), ...Object.values(attributes).map(listOf)];
/** The pictures that a material was drawn with, also those that only its program knows. */
export function picturesOf(render: T.WebGLRenderer, material: T.Material) {
  const { uniforms = {} } = render.properties.get(material) as { uniforms?: Record<string, T.IUniform> };
  const values = [...Object.values(material), ...Object.values(uniforms).flatMap(({ value }) => value)];
  return values.filter((one): one is T.Texture => one instanceof T.Texture);
}

/**
 * Gives back what a part of the scene took on the graphics chip once it is out of the `world`: all
 * but what others there are drawn with too, and what is `kept` for the next part.
 */
export function letGoOf(render: T.WebGLRenderer, part: T.Object3D, world: T.Object3D, kept: readonly (T.Material | T.Texture)[] = []) {
  const [mine, others] = [drawnWith(render, part), drawnWith(render, world)];
  for (const one of kept) {
    if (one instanceof T.Texture) others.pictures.add(one);
    else {
      others.materials.add(one);
      for (const picture of picturesOf(render, one)) others.pictures.add(picture);
    }
  }
  for (const mesh of mine.meshes) if (mesh instanceof T.InstancedMesh || mesh instanceof T.BatchedMesh) mesh.dispose();
  // Shapes may share lists of numbers, which go from the chip with the first of them.
  const shared = new Set([...others.shapes].flatMap(listsOf));
  for (const shape of mine.shapes) {
    if (others.shapes.has(shape)) continue;
    for (const [name, list] of Object.entries(shape.attributes)) if (shared.has(listOf(list))) shape.deleteAttribute(name);
    if (shape.index && shared.has(shape.index)) shape.setIndex(null);
    shape.dispose();
  }
  for (const picture of mine.pictures) if (!others.pictures.has(picture)) picture.dispose();
  for (const material of mine.materials) if (!others.materials.has(material)) material.dispose();
}
