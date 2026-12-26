import * as T from "three";

const columns = 512,
  rows = 448,
  stride = columns + 1,
  step = 8,
  span = 32;

/** The corners of a square of `wide` by `high` cells of the grid. */
function cells(wide: number, high: number) {
  const index = new Uint32Array(wide * high * 6);
  let at = 0;
  for (let j = 0; j < high; j++)
    for (let i = 0; i < wide; i++) {
      const a = j * stride + i,
        b = a + stride;
      index[at++] = a;
      index[at++] = b;
      index[at++] = a + 1;
      index[at++] = b;
      index[at++] = b + 1;
      index[at++] = a + 1;
    }
  return index;
}

/**
 * The ground in tiles that share one grid. Each reads it from its own first corner on, so the
 * same short list of corners serves them all.
 */
export function terrainTiles(heights: number[]) {
  const count = stride * (rows + 1);
  const position = new Float32Array(count * 3),
    uv = new Float32Array(count * 2);
  for (let j = 0, k = 0; j <= rows; j++)
    for (let i = 0; i <= columns; i++, k++) {
      position[3 * k] = (i - columns / 2) * step;
      position[3 * k + 1] = heights[k] / 100;
      position[3 * k + 2] = (j - rows / 2) * step;
      uv[2 * k] = i / columns;
      uv[2 * k + 1] = 1 - j / rows;
    }
  // Normals at the edges of a tile use the faces from both sides.
  const whole = new T.BufferGeometry().setIndex(new T.BufferAttribute(cells(columns, rows), 1));
  whole.setAttribute("position", new T.BufferAttribute(position, 3));
  whole.computeVertexNormals();
  const shared = {
    position: new T.InterleavedBuffer(position, 3),
    uv: new T.InterleavedBuffer(uv, 2),
    normal: new T.InterleavedBuffer(whole.attributes.normal.array as Float32Array, 3),
  };
  const corners = new T.BufferAttribute(Uint16Array.from(cells(span, span)), 1);
  const tiles: T.BufferGeometry[] = [];
  const point = new T.Vector3();
  for (let z = 0; z < rows; z += span)
    for (let x = 0; x < columns; x += span) {
      const first = z * stride + x;
      const tile = new T.BufferGeometry().setIndex(corners);
      for (const [name, buffer] of Object.entries(shared))
        tile.setAttribute(name, new T.InterleavedBufferAttribute(buffer, buffer.stride, first * buffer.stride));
      const bounds = new T.Box3();
      for (let j = 0; j <= span; j++)
        for (let i = 0; i <= span; i++)
          bounds.expandByPoint(point.fromBufferAttribute(tile.attributes.position, j * stride + i));
      // The points are those of the whole grid, so each tile says how far its own reach.
      tile.boundingBox = bounds;
      tile.boundingSphere = bounds.expandByScalar(0.001).getBoundingSphere(new T.Sphere());
      tiles.push(tile);
    }
  return tiles;
}
