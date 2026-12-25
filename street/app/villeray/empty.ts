import * as T from "three";

/**
 * The shape of a mesh whose surface is still to come. three.js writes a different program for
 * shapes without normals, so it has to know from the start that these will have some.
 */
export const emptySurface = () =>
  new T.BufferGeometry().setAttribute(
    "normal",
    new T.Float32BufferAttribute([], 3),
  );
