import * as T from "three";
import { cutOf } from "./pieces.ts";
import type { Skyline } from "./skyline.ts";

// What the buildings hide moves to a layer that only the shadow maps draw.
const hidden = 1;

type Cast = T.WebGLRenderer["shadowMap"]["render"];
/** Lets the shadow maps draw what houses hide from the camera, in the way that `by` does it. */
export function castHidden(
  render: T.WebGLRenderer,
  by: (render: T.WebGLRenderer, cast: Cast, ...what: Parameters<Cast>) => void,
) {
  const { shadowMap } = render,
    cast = shadowMap.render;
  shadowMap.render = (lights, scene, camera) => {
    camera.layers.enable(hidden);
    by(render, cast, lights, scene, camera);
    camera.layers.disable(hidden);
  };
}

/** `set` counts how often the places of a repeated shape were written, which moves its box. */
type Known = { shape: T.BufferGeometry; set: number; box: T.Box3 };
const known = new WeakMap<T.Mesh, Known>();
/** The space that a mesh which stays in place takes up. */
function boxOf(mesh: T.Mesh) {
  const had = known.get(mesh),
    set = mesh instanceof T.InstancedMesh ? mesh.instanceMatrix.version : 0;
  if (had?.shape === mesh.geometry && had.set === set) return had.box;
  const own =
    mesh instanceof T.InstancedMesh
      ? (mesh.boundingBox ?? mesh.boundingSphere?.getBoundingBox(new T.Box3()))
      : (cutOf(mesh)?.box ?? mesh.geometry.boundingBox);
  if (!own) return;
  const box = new T.Box3().copy(own).applyMatrix4(mesh.matrixWorld);
  known.set(mesh, { shape: mesh.geometry, set, box });
  return box;
}

/** The meshes that stay in place, of which the buildings may hide some. */
export function fixtures(parts: T.Object3D[]) {
  const found: T.Mesh[] = [];
  for (const part of parts)
    part.traverse((o) => {
      if (o instanceof T.Mesh && o.frustumCulled && !(o.geometry instanceof T.InstancedBufferGeometry)) found.push(o);
    });
  return found;
}
export function screenOff(meshes: T.Mesh[], skyline: Skyline) {
  for (const mesh of meshes) {
    const box = skyline.on && boxOf(mesh);
    mesh.layers.set(box && skyline.hidesBox(box) ? hidden : 0);
  }
}
