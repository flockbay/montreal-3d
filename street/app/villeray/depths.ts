import type * as T from "three";

/**
 * Depths are kept as floating point numbers that run from 1 right before the eye to 0 far away,
 * where a chip can do that. Two surfaces a millimetre apart then stay apart at the end of the street;
 * counted from 0 to 1, they need a centimetre at a hundred metres, and fight for the same pixels.
 */

/** Whether a renderer counts its depths down from 1 to 0. */
export const countsDown = (render: Pick<T.WebGLRenderer, "capabilities">) => render.capabilities.reversedDepthBuffer;

/** Tells a camera how depths are counted before anything is drawn with it. */
export function facing<C extends T.Camera>(camera: C, down: boolean) {
  (camera as unknown as { _reversedDepth: boolean })._reversedDepth = down;
  return camera;
}

/** How many of the smallest steps stand for one unit of a material's `polygonOffsetUnits`. */
const lift = 512;
/**
 * Materials that lie on something lean towards the eye by some of the smallest steps of depth.
 * Counted down those steps are hundreds of times finer, and three.js turns the slope of the lean
 * around but not its steps. Gives back what undoes it.
 */
export function leaning(gl: Pick<WebGL2RenderingContext, "polygonOffset">, down: boolean) {
  if (!down) return () => {};
  const own = gl.polygonOffset,
    offset = own.bind(gl);
  gl.polygonOffset = (factor, units) => offset(factor, -units * lift);
  return () => void (gl.polygonOffset = own);
}

type Drawn = { groupOrder: number; renderOrder: number; material: { id: number }; materialVariant?: number; z: number; id: number };
/**
 * The orders to draw things in where depths are counted down. three.js turns a whole list around
 * after it has sorted it, `renderOrder` and all, so these sort from the last to the first.
 */
export function turns(down: boolean) {
  if (!down) return undefined;
  const asked = (a: Drawn, b: Drawn) => b.groupOrder - a.groupOrder || b.renderOrder - a.renderOrder;
  return {
    /** One material after the other, and what is near before what it hides. */
    opaque: (a: Drawn, b: Drawn) =>
      asked(a, b) || b.material.id - a.material.id || (b.materialVariant ?? 0) - (a.materialVariant ?? 0) || a.z - b.z || b.id - a.id,
    /** What is far before what is seen through. */
    clear: (a: Drawn, b: Drawn) => asked(a, b) || b.z - a.z || b.id - a.id,
  };
}

/** What turns a depth `d` of a picture into metres from the eye: 1 / ( d * x + y ), and the depth where nothing was drawn. */
export function lensDepths({ projectionMatrixInverse: { elements: back } }: T.Camera, down: boolean) {
  return down ? { x: back[11], y: back[15], none: 0 } : { x: 2 * back[11], y: back[15] - back[11], none: 1 };
}

/**
 * Tilts the near plane of a projection onto a plane as the eye sees it, so that nothing behind it
 * shows (after Eric Lengyel). A sliver of what lies behind stays, for the edges.
 */
export function cutBy(projection: T.Matrix4, plane: T.Plane, down: boolean) {
  const p = projection.elements,
    { normal: n, constant } = plane;
  // The corner of the view that lies furthest from the plane.
  const corner = [(Math.sign(n.x) + p[8]) / p[0], (Math.sign(n.y) + p[9]) / p[5], -1, down ? p[10] / p[14] : (1 + p[10]) / p[14]];
  const scale = (down ? 1 : 2) / (n.x * corner[0] + n.y * corner[1] + n.z * corner[2] + constant * corner[3]);
  const [x, y, z, w] = [n.x, n.y, n.z, constant].map((v) => v * scale);
  if (down) {
    p[2] = -x;
    p[6] = -y;
    p[10] = -1 - z + 0.0015;
    p[14] = -w;
  } else {
    p[2] = x;
    p[6] = y;
    p[10] = z + 1 - 0.003;
    p[14] = w;
  }
}
