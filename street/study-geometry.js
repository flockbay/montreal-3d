const objects = [];
function solid(geometry, material) {
  const obj = new T.Mesh(geometry, new T.MeshStandardMaterial(material));
  obj.castShadow = obj.receiveShadow = true;
  model.add(obj);
  return obj;
}
function block(x, y, z, a, b, c, color, slope = 0) {
  const rot = new T.Quaternion().setFromAxisAngle(vec(1, 0, 0), slope);
  objects.push([
    new T.Matrix4().compose(vec(x, y, z), rot, vec(a, b, c)),
    color,
  ]);
}
function rod(a, b, diameter, color) {
  const p = vec(...a),
    q = vec(...b),
    axis = q.clone().sub(p);
  objects.push([
    new T.Matrix4().compose(
      p.lerp(q, 0.5),
      new T.Quaternion().setFromUnitVectors(
        vec(0, 1, 0),
        axis.clone().normalize(),
      ),
      vec(diameter, axis.length(), diameter),
    ),
    color,
  ]);
}
const base = m.brick || house.color || "#bb805a";
const surface = document.createElement("canvas");
surface.width = surface.height = 1024;
const ctx = surface.getContext("2d");
ctx.fillStyle = m.drawn
  ? new T.Color(base).multiplyScalar(0.69).getStyle()
  : "#a69887";
ctx.fillRect(0, 0, 1024, 1024);
let state = 1547;
const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
for (let i = 0; i < 128; i++)
  for (let j = -1; j < 46; j++) {
    ctx.fillStyle = new T.Color(base)
      .multiplyScalar(m.drawn ? 0.78 + random() * 0.43 : 0.84 + random() * 0.68)
      .getStyle();
    ctx.fillRect((1024 / 46) * (j + (i % 2) / 2), 8 * i, 21.35, 7.2);
  }
const brick = new T.CanvasTexture(surface);
brick.colorSpace = T.SRGBColorSpace;
brick.anisotropy = 8;
if (m.ashlar) brick.repeat.set(0.43, 0.31);
if (m.drawn) brick.wrapS = brick.wrapT = T.RepeatWrapping;
function masonry(left, right, low, high) {
  if (high <= low || right <= left) return;
  const shape = new T.BoxGeometry(right - left, high - low, 3.8);
  const uv = shape.attributes.uv;
  for (let i = 0; i < uv.count; i++)
    uv.setXY(
      i,
      m.drawn && i < 8
        ? (uv.getX(i) * 3.8) / w
        : (left + uv.getX(i) * (right - left)) / w,
      (low + uv.getY(i) * (high - low)) / h,
    );
  const wall = solid(shape, { map: brick, roughness: 0.96 });
  wall.position.set((left + right - w) / 2, (low + high) / 2, -1.9);
}
if (m.wallCells) for (const cell of m.wallCells) masonry(...cell);
let start = 0;
for (const cut of m.recesses ?? []) {
  const l = cut.x - cut.width / 2,
    right = l + cut.width;
  if (!m.wallCells) {
    masonry(start, l, 0, h);
    masonry(l, right, cut.top, h);
    masonry(l, right, 0, cut.bottom);
  }
  block(
    cut.x - w / 2,
    (cut.top + cut.bottom) / 2,
    cut.back - 0.08,
    cut.width,
    cut.top - cut.bottom,
    0.16,
    "#443d37",
  );
  start = right;
}
if (!m.wallCells) masonry(start, w, 0, h);
for (const [a, b, size, color] of m.rods ?? [])
  rod([a[0] - w / 2, a[1], a[2]], [b[0] - w / 2, b[1], b[2]], size, color);
const datum = m.terrain?.street ?? 0;
const sidewalk = m.terrain?.walk ?? 4.49;
block(
  0,
  Math.min(datum, m.porch?.grade ?? 0, m.garage?.base ?? Infinity) - 0.115,
  0,
  140,
  0.2,
  140,
  "#c2c4bc",
);
if (!m.garage && !m.drawn) block(0, 0.11, 0.02, w, 0.22, 0.14, "#968a79");
if (!m.drawn) block(0, h + 0.04, -1.85, w + 0.1, 0.08, 4.16, "#585957");
for (let i = -4; i <= 4; i++)
  block(i * 1.4, datum - 0.045, sidewalk + 0.86, 1.385, 0.09, 1.72, "#cdc9bd");
for (const p of m.panels) {
  if (m.drawn || p.kind === "balcony") continue;
  const x = -p.u,
    offset = (p.plane ?? 0.13) - 0.13;
  if (p.kind === "door") {
    block(
      x,
      p.y,
      0.064 + offset,
      p.w,
      p.h,
      0.105,
      p.finish || m.door || "#553f32",
    );
    block(
      x,
      p.y + 0.13 * p.h,
      0.127 + offset,
      p.w * 0.65,
      p.h * 0.47,
      0.024,
      "#30464b",
    );
  } else {
    block(x, p.y, 0.07 + offset, p.w, p.h, 0.12, "#3d5255");
    block(
      x,
      p.y + p.h * 0.22,
      0.133 + offset,
      p.w * 0.96,
      p.h * 0.5,
      0.005,
      "#667d82",
    );
  }
}
for (const [u, y, v, a, b, c, t, s] of m.boxes)
  block(-u, y, v, a, b, c, t, -(s || 0));
if (m.flight) {
  const iron = m.iron || "#292f30",
    run = m.flight.map((pair) => pair.map(([x, y, z]) => [x - w / 2, y, z]));
  const lift = ([x, y, z], v) => [x, y + v, z];
  for (let i = 1; i < run.length; i++) {
    const a = run[i - 1],
      b = run[i],
      top = b[0][1] + (a[0][1] - b[0][1]) * 0.52;
    if (a[0][1] === b[0][1]) {
      const p = a[0],
        q = b[0],
        corner = [q[0], top, p[2]];
      block(
        (p[0] + q[0]) / 2,
        top - 0.055,
        (p[2] + q[2]) / 2,
        Math.abs(q[0] - p[0]),
        0.11,
        Math.abs(q[2] - p[2]),
        "#58544d",
      );
      block(corner[0], (top - 0.1) / 2, corner[2], 0.08, top - 0.1, 0.08, iron);
      for (const end of [p, q]) {
        for (const dy of [0.14, 0.98])
          rod(lift(end, dy), lift(corner, dy), dy > 0.5 ? 0.051 : 0.029, iron);
        for (let j = 0; j < 8; j++) {
          const foot = corner.map((v, k) => v + ((end[k] - v) * j) / 8);
          rod(foot, lift(foot, 0.98), j === 0 ? 0.05 : 0.024, iron);
        }
      }
      continue;
    }
    const pts = [a[0], a[1], b[1], b[0]];
    const contour = new T.Shape(pts.map(([x, , z]) => new T.Vector2(x, -z)));
    const board = solid(
      new T.ExtrudeGeometry(contour, {
        depth: 0.048,
        bevelEnabled: false,
      }),
      { color: "#58544d" },
    );
    board.rotation.x = -Math.PI / 2;
    board.position.y = top - 0.048;
    for (let k = 0; k < 2; k++) {
      const p = a[k],
        q = b[k];
      for (const [dy, diam] of [
        [-0.075, m.slender ? 0.068 : 0.107],
        [0.14, 0.029],
        [0.98, m.slender ? 0.031 : 0.051],
      ])
        rod(lift(p, dy), lift(q, dy), diam, iron);
      if (m.slender) {
        rod(lift(p, 0.55), lift(q, 0.55), 0.016, iron);
        if (i % 3 === 1) rod(lift(p, -0.06), lift(p, 0.98), 0.024, iron);
        if (i === run.length - 1) rod(q, lift(q, 0.98), 0.034, iron);
        continue;
      }
      for (const t of [0, 0.5]) {
        const foot = p.map((v, j) => v + t * (q[j] - v));
        rod(lift(foot, -0.09), lift(foot, 0.98), t === 0 ? 0.032 : 0.021, iron);
      }
      if (i === run.length - 1) rod(q, lift(q, 0.98), 0.052, iron);
    }
  }
  const [outer, inner] = run[0];
  for (const foot of [outer, inner])
    rod(lift(foot, -0.08), lift(foot, 0.99), 0.052, iron);
  const deck = m.panels.find((p) => p.accessSide);
  if (deck)
    for (const x of [
      -deck.u - deck.w / 2 + 0.055,
      -deck.u + deck.w / 2 - 0.055,
    ])
      block(
        x,
        outer[1] / 2,
        deck.depth - 0.09,
        0.085,
        outer[1] - 0.13,
        0.085,
        iron,
      );
}
const mesh = new T.InstancedMesh(
  new T.BoxGeometry(),
  new T.MeshStandardMaterial({ roughness: 0.78 }),
  objects.length,
);
objects.forEach(([matrix, color], i) => {
  mesh.setMatrixAt(i, matrix);
  mesh.setColorAt(i, new T.Color(color));
});
mesh.castShadow = mesh.receiveShadow = true;
model.add(mesh);
