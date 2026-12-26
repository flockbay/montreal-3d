import * as T from "three";

/**
 * The shape of a mesh whose surface is still to come. three.js writes a different program for
 * shapes without places or normals, so it has to know from the start that these will have both.
 */
export const emptySurface = () => {
  const shape = new T.BufferGeometry();
  for (const name of ["position", "normal"])
    shape.setAttribute(name, new T.Float32BufferAttribute([], 3));
  return shape;
};
