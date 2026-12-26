import * as T from "three";

const asphalt = "#55544f",
  concrete = "#a8a39a";

/** Lane lines painted across a deck of so many lanes, repeating every 12 metres. */
function paint(lanes: number, width: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const c = canvas.getContext("2d")!;
  c.fillStyle = asphalt;
  c.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 2600; i++) {
    c.fillStyle = `rgba(${i % 2 ? "255,250,240" : "0,0,0"},${0.02 + 0.05 * ((i * 7919) % 97) / 97})`;
    c.fillRect((i * 4663) % 512, (i * 3571) % 256, 3, 2 + ((i * 31) % 14));
  }
  const scale = 512 / width,
    edge = (width - 3.6 * lanes) / 2;
  // Tyres polish two darker tracks into every lane.
  for (let lane = 0; lane < lanes; lane++)
    for (const side of [0.95, 2.65]) {
      const x = (edge + 3.6 * lane + side) * scale;
      const g = c.createLinearGradient(x - 26, 0, x + 26, 0);
      g.addColorStop(0, "rgba(20,20,22,0)");
      g.addColorStop(0.5, "rgba(20,20,22,.2)");
      g.addColorStop(1, "rgba(20,20,22,0)");
      c.fillStyle = g;
      c.fillRect(x - 26, 0, 52, 256);
    }
  c.fillStyle = "#d9d7cf";
  const line = 0.15 * scale;
  for (let i = 0; i <= lanes; i++) {
    const x = (edge + 3.6 * i) * scale - line / 2;
    c.fillStyle = i ? "#d9d7cf" : "#d2b464";
    if (i === 0 || i === lanes) c.fillRect(x, 0, line, 256);
    else c.fillRect(x, 0, line, 64);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapT = T.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}

/** A shape swept along the deck. `outline` runs across it as [side, up] pairs; each pair of points is one flat strip. */
function sweep(
  points: T.Vector3[],
  sides: T.Vector3[],
  outline: number[][],
  textured = false,
) {
  const position: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  let far = 0;
  points.forEach((p, i) => {
    if (i) far += p.distanceTo(points[i - 1]);
    for (let k = 0; k + 1 < outline.length; k++)
      for (const [u, [side, up]] of [outline[k], outline[k + 1]].entries()) {
        position.push(p.x + sides[i].x * side, p.y + up, p.z + sides[i].z * side);
        uv.push(u, far / 12);
      }
  });
  const n = 2 * (outline.length - 1);
  for (let i = 0; i + 1 < points.length; i++)
    for (let k = 0; k < n; k += 2) {
      const a = i * n + k,
        b = a + n;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const shape = new T.BufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  if (textured) shape.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
}

/** The elevated motorway along Crémazie: decks, parapets, the frames that carry them and their lamps. */
export function motorway(rows: number[][]) {
  /** Where its columns stand on the ground. */
  const feet: [x: number, z: number][] = [];
  const group = Object.assign(new T.Group(), { feet });
  const shell = new T.MeshLambertMaterial({
    color: concrete,
    side: T.DoubleSide,
  });
  const roads = new Map<number, T.Material>();
  const beams: T.Matrix4[] = [],
    columns: T.Matrix4[] = [],
    poles: T.Matrix4[] = [];
  const up = new T.Vector3(0, 1, 0);
  for (const [lanes, wide, ...rest] of rows) {
    const width = wide / 10;
    const points: T.Vector3[] = [],
      rises: number[] = [];
    for (let i = 0; i < rest.length; i += 4) {
      points.push(
        new T.Vector3(rest[i] / 10, rest[i + 1] / 10 + 0.12, rest[i + 2] / 10),
      );
      rises.push(rest[i + 3] / 10);
    }
    const sides = points.map((_, i) => {
      const d = points[Math.min(i + 1, points.length - 1)]
        .clone()
        .sub(points[Math.max(i - 1, 0)]);
      return d.setY(0).normalize().cross(up);
    });
    const half = width / 2;
    if (!roads.has(wide))
      roads.set(
        wide,
        new T.MeshLambertMaterial({ map: paint(lanes, width), side: T.DoubleSide }),
      );
    const top = new T.Mesh(
      sweep(points, sides, [[-half, 0], [half, 0]], true),
      roads.get(wide)!,
    );
    const body = new T.Mesh(
      sweep(points, sides, [
        [-half, 0],
        [-half, 0.85],
        [-half - 0.35, 0.85],
        [-half - 0.35, -0.55],
        [-half + 1.1, -1.5],
        [half - 1.1, -1.5],
        [half + 0.35, -0.55],
        [half + 0.35, 0.85],
        [half, 0.85],
        [half, 0],
      ]),
      shell,
    );
    top.receiveShadow = body.castShadow = body.receiveShadow = true;
    group.add(top, body);
    // A frame every 24 metres where there is room to stand under the deck.
    points.forEach((p, i) => {
      if (i % 2 || rises[i] < 4) return;
      const turn = new T.Quaternion().setFromUnitVectors(
        new T.Vector3(1, 0, 0),
        sides[i],
      );
      beams.push(
        new T.Matrix4().compose(
          new T.Vector3(p.x, p.y - 2.05, p.z),
          turn,
          new T.Vector3(width - 1.2, 1.2, 1.3),
        ),
      );
      const legs = lanes > 1 ? [-half + 2, half - 2] : [0];
      for (const leg of legs) {
        const x = p.x + sides[i].x * leg,
          z = p.z + sides[i].z * leg;
        const floor = p.y - rises[i] - 0.6,
          tall = p.y - 2.4 - floor;
        feet.push([x, z]);
        columns.push(
          new T.Matrix4().compose(
            new T.Vector3(x, floor + tall / 2, z),
            turn,
            new T.Vector3(1.1, tall, 1.1),
          ),
        );
      }
      if (lanes > 1 && i % 4 === 0)
        poles.push(
          new T.Matrix4().compose(
            new T.Vector3(p.x + sides[i].x * (half + 0.15), p.y, p.z + sides[i].z * (half + 0.15)),
            turn,
            new T.Vector3(1, 1, 1),
          ),
        );
    });
  }
  const many = (shape: T.BufferGeometry, material: T.Material, at: T.Matrix4[]) => {
    const mesh = new T.InstancedMesh(shape, material, at.length);
    at.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  const box = new T.BoxGeometry(1, 1, 1);
  many(box, shell, beams);
  many(box, shell, columns);
  const pole = new T.CylinderGeometry(0.07, 0.13, 10.5, 6).translate(0, 5.25, 0);
  const steel = new T.MeshLambertMaterial({ color: "#8d9194" });
  many(pole, steel, poles);
  many(new T.BoxGeometry(2.2, 0.09, 0.12).translate(-1, 10.5, 0), steel, poles);
  many(new T.BoxGeometry(0.7, 0.12, 0.28).translate(-2.2, 10.5, 0), steel, poles);
  return group;
}
