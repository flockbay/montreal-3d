import * as T from "three";

const columns = 512,
  rows = 448,
  stride = columns + 1,
  step = 8,
  span = 32;

// All tiles share one grid. Only the index ranges and bounds differ.
export function terrainTiles(heights: number[]) {
  const positions = new T.BufferAttribute(
    new Float32Array(stride * (rows + 1) * 3),
    3,
  );
  const uv = new T.BufferAttribute(
    new Float32Array(stride * (rows + 1) * 2),
    2,
  );
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      const k = j * stride + i;
      positions.setXYZ(
        k,
        (i - columns / 2) * step,
        heights[k] / 100,
        (j - rows / 2) * step,
      );
      uv.setXY(k, i / columns, 1 - j / rows);
    }
  }
  const indices = new Uint32Array(rows * columns * 6);
  const grid = new T.BufferGeometry();
  grid.setAttribute("position", positions);
  grid.setAttribute("uv", uv);
  grid.setIndex(new T.BufferAttribute(indices, 1));
  const tiles: T.BufferGeometry[] = [];
  const point = new T.Vector3();
  let at = 0;
  for (let z = 0; z < rows; z += span) {
    for (let x = 0; x < columns; x += span) {
      const tile = new T.BufferGeometry();
      const start = at;
      const bounds = new T.Box3();
      for (let j = z; j <= z + span; j++) {
        for (let i = x; i <= x + span; i++) {
          const a = j * stride + i,
            b = a + stride;
          bounds.expandByPoint(point.fromBufferAttribute(positions, a));
          if (j === z + span || i === x + span) continue;
          indices[at++] = a;
          indices[at++] = b;
          indices[at++] = a + 1;
          indices[at++] = b;
          indices[at++] = b + 1;
          indices[at++] = a + 1;
        }
      }
      // The points are those of the whole grid, so each tile says how far its own reach.
      tile.boundingBox = bounds;
      tile.boundingSphere = bounds
        .expandByScalar(0.001)
        .getBoundingSphere(new T.Sphere());
      tile.setDrawRange(start, at - start);
      tiles.push(tile);
    }
  }
  // Normals at shared edges use the adjacent faces from both sides.
  grid.computeVertexNormals();
  for (const tile of tiles) {
    tile.setIndex(grid.index);
    tile.setAttribute("position", positions);
    tile.setAttribute("uv", uv);
    tile.setAttribute("normal", grid.attributes.normal);
  }
  return tiles;
}
