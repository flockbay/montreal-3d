/**
 * Packs the parked cars: one sheet of drawings and four levels of detail for each model.
 *
 *   node neighbourhood/car_models.mjs <generic-passenger-car-pack.glb>
 *
 * The source is "Generic passenger car pack" by Comrade1280, CC BY 4.0.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { gzipSync } from "node:zlib";

const street = new URL("../street/", import.meta.url);
const require = createRequire(new URL("package.json", street));
const sharp = require("sharp");
const { MeshoptSimplifier: simplifier } = await import(
  require.resolve("meshoptimizer")
);
await simplifier.ready;

const parts = {
  body: 0,
  glass: 1,
  lamp: 2,
  wheel: 3,
  plate: 4,
  panel: 5,
  inside: 6,
};

// Name in the pack, then length, width with mirrors, height, and the height of the plate.
const models = [
  { name: "hatch", from: "Hatchback", size: [4.2, 1.86, 1.48], plate: 0.62 },
  { name: "sedan", from: "Sedan", size: [4.62, 1.98, 1.45], plate: 0.7 },
  {
    name: "crossover",
    from: "Hatchback",
    size: [4.42, 1.95, 1.65],
    plate: 0.72,
    lift: 0.05,
    tyre: 1.17,
  },
  { name: "suv", from: "SUV", size: [4.8, 2.1, 1.78], plate: 0.88 },
  { name: "minivan", from: "minivan", size: [4.95, 2.02, 1.78], plate: 0.72 },
  { name: "pickup", from: "Pickup", size: [5.7, 2.15, 1.86], plate: 0.6 },
  {
    name: "van",
    from: "minivan",
    size: [5.5, 2.15, 2.25],
    plate: 0.8,
    tyre: 1.12,
    panels: true,
  },
  { name: "citycar", from: "Compact", size: [3.85, 1.85, 1.53], plate: 0.5 },
  { name: "wagon", from: "Wagon", size: [4.66, 1.98, 1.5], plate: 0.72 },
];
// Triangles of the middle and the far level; close by, a model keeps all of its own.
const budgets = [1500, 200];

// ---------------------------------------------------------------- the pack

const file = readFileSync(process.argv[2]);
const jsonLength = file.readUInt32LE(12);
const pack = JSON.parse(file.subarray(20, 20 + jsonLength).toString());
const bytes = file.subarray(28 + jsonLength);
const readers = {
  5121: [1, "readUInt8"],
  5123: [2, "readUInt16LE"],
  5125: [4, "readUInt32LE"],
  5126: [4, "readFloatLE"],
};
const widths = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function read(index) {
  const a = pack.accessors[index],
    view = pack.bufferViews[a.bufferView];
  const [size, method] = readers[a.componentType],
    wide = widths[a.type];
  const start = (view.byteOffset ?? 0) + (a.byteOffset ?? 0),
    stride = view.byteStride ?? size * wide;
  return Array.from({ length: a.count }, (_, i) =>
    Array.from({ length: wide }, (_, k) =>
      bytes[method](start + i * stride + k * size),
    ),
  );
}
function matrix({ matrix, translation, rotation, scale }) {
  if (matrix) return matrix;
  const [x, y, z, w] = rotation ?? [0, 0, 0, 1],
    s = scale ?? [1, 1, 1],
    t = translation ?? [0, 0, 0];
  const r = [
    [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)],
    [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)],
    [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)],
  ];
  return [...r.flatMap((c, i) => [...c.map((v) => v * s[i]), 0]), ...t, 1];
}
const times = (a, b) =>
  Array.from({ length: 16 }, (_, i) =>
    [0, 1, 2, 3].reduce(
      (sum, k) => sum + a[k * 4 + (i % 4)] * b[(i >> 2) * 4 + k],
      0,
    ),
  );
const nodes = [];
(function visit(ids, above, parent) {
  for (const id of ids) {
    const node = pack.nodes[id],
      world = times(above, matrix(node));
    nodes.push({ id, node, world, parent });
    visit(node.children ?? [], world, node.name);
  }
})(pack.scenes[pack.scene ?? 0].nodes, matrix({}), "");

const turn = (m, [x, y, z], w) =>
  [0, 1, 2].map((i) => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i] * w);
const unit = (v) => {
  const l = Math.hypot(...v) || 1;
  return v.map((c) => c / l);
};
const sourceOf = (material) => {
  const m = pack.materials[material].pbrMetallicRoughness;
  return [m.baseColorTexture, m.metallicRoughnessTexture].map(
    (t) => t && pack.textures[t.index].source,
  );
};

/** One model of the pack: forward along x, up along y, on the ground, centred. */
function take(from) {
  const own = nodes.filter(
    (n) =>
      n.node.mesh !== undefined &&
      n.node.name.toLowerCase().startsWith(`${from.toLowerCase()} body`),
  );
  const frame = own[0].world;
  const axes = [0, 1, 2].map((k) => unit(frame.slice(k * 4, k * 4 + 3)));
  const local = (p) => {
    const [x, y, z] = axes.map((a) =>
      a.reduce((sum, c, i) => sum + c * p[i], 0),
    );
    return [-y, z, -x];
  };
  const pieces = [];
  function add({ node, world }, part, wheel) {
    const flat = world.slice();
    flat[12] = flat[13] = flat[14] = 0;
    for (const p of pack.meshes[node.mesh].primitives) {
      const points = read(p.attributes.POSITION).map((v) =>
        local(turn(world, v, 1)),
      );
      const normals = read(p.attributes.NORMAL).map((v) =>
        unit(local(turn(flat, v, 0))),
      );
      const uvs = read(p.attributes.TEXCOORD_0),
        index = read(p.indices).flat();
      pieces.push({
        part,
        wheel,
        points,
        normals,
        uvs,
        index,
        material: p.material,
      });
    }
  }
  for (const n of own) {
    const name =
      pack.materials[pack.meshes[n.node.mesh].primitives[0].material].name;
    add(
      n,
      name.startsWith("Glass")
        ? parts.glass
        : name.startsWith("Optics")
          ? parts.lamp
          : parts.body,
    );
  }
  const middle = [0, 2].map((k) => {
    const all = pieces.flatMap((p) => p.points.map((v) => v[k]));
    return (Math.min(...all) + Math.max(...all)) / 2;
  });
  const wheels = nodes.filter(
    (n) => n.node.mesh !== undefined && n.node.name.startsWith("Wheel"),
  );
  let count = 0;
  for (const n of wheels) {
    const p = local(turn(n.world, [0, 0, 0], 1));
    if (Math.abs(p[0] - middle[0]) > 2.4 || Math.abs(p[2] - middle[1]) > 1.05)
      continue;
    const name =
      pack.materials[pack.meshes[n.node.mesh].primitives[0].material].name;
    add(n, name.startsWith("Body") ? parts.body : parts.wheel, p);
    count++;
  }
  if (count < 4) throw new Error(`${from} has ${count} wheels`);
  for (const p of pieces) {
    p.points = p.points.map(([x, y, z]) => [x - middle[0], y, z - middle[1]]);
    if (p.wheel)
      p.wheel = [p.wheel[0] - middle[0], p.wheel[1], p.wheel[2] - middle[1]];
  }
  return pieces;
}

// ---------------------------------------------------------------- the sheet

const cell = 1024,
  wheelCell = 256;
const bodies = [
  "Hatchback",
  "Sedan",
  "SUV",
  "minivan",
  "Pickup",
  "Compact",
  "Wagon",
];
const sheet = Buffer.alloc(cell * 4 * cell * 2 * 3);
const pixels = async (source, size) => {
  const v = pack.bufferViews[pack.images[source].bufferView];
  return sharp(
    bytes.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength),
  )
    .toColourspace("srgb")
    .removeAlpha()
    .resize(size, size, { kernel: "lanczos3" })
    .raw()
    .toBuffer();
};
function blurred(values, weights, size, radius) {
  let v = values.map((c, i) => c * weights[i]),
    w = Float32Array.from(weights);
  const pass = (a, step, line) => {
    const out = new Float32Array(a.length);
    for (let row = 0; row < size; row++) {
      let sum = 0;
      const at = (k) => row * line + k * step;
      for (let k = -radius; k < size; k++) {
        if (k + radius < size) sum += a[at(k + radius)];
        if (k - radius - 1 >= 0) sum -= a[at(k - radius - 1)];
        if (k >= 0) out[at(k)] = sum;
      }
    }
    return out;
  };
  for (let n = 0; n < 2; n++) {
    v = pass(pass(v, 1, size), size, 1);
    w = pass(pass(w, 1, size), size, 1);
  }
  return v.map((c, i) => c / Math.max(1e-3, w[i]));
}
/** Shade in red, the share of paint in green, and how metallic it is in blue. */
async function draw(material, size, x0, y0, plain) {
  const [colour, finish] = sourceOf(material);
  const c = await pixels(colour, size),
    f = plain ? undefined : await pixels(finish, size);
  const light = new Float32Array(size * size),
    paint = new Float32Array(size * size);
  if (f)
    for (let i = 0; i < size * size; i++) {
      light[i] = Math.max(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]) / 255;
      paint[i] =
        Math.max(0, 1 - f[i * 3 + 2] / 40) *
        Math.max(0, 1 - Math.abs(f[i * 3 + 1] - 27) / 24);
    }
  // The drawings hold light from above. Only seams, creases and a little shade stay.
  const wide = f && blurred(light, paint, size, Math.round(size / 28));
  const full =
    f && [...light].filter((_, i) => paint[i] > 0.9).sort((a, b) => a - b);
  const top = full?.length ? full[Math.floor(full.length * 0.93)] : 1;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x,
        o = ((y0 + y) * cell * 4 + x0 + x) * 3;
      if (plain) {
        for (let k = 0; k < 3; k++) sheet[o + k] = c[i * 3 + k];
        continue;
      }
      const detail = Math.min(1.08, light[i] / Math.max(0.02, wide[i]));
      const broad = Math.min(1, wide[i] / top) ** 0.22;
      const shade = detail ** 1.15 * broad * 0.92;
      const p = paint[i];
      sheet[o] = 255 * Math.min(1, shade * p + light[i] * (1 - p));
      sheet[o + 1] = 255 * p;
      sheet[o + 2] = f[i * 3 + 2] > 180 && f[i * 3 + 1] < 60 ? 255 : 0;
    }
}
const bodySpot = (from) => {
  const i = bodies.indexOf(from);
  return [(i % 4) * cell, Math.floor(i / 4) * cell];
};
const lampSpot = [3 * cell, cell];
const wheelSpots = new Map();

// ---------------------------------------------------------------- shapes

function joined(pieces) {
  const out = { points: [], normals: [], uvs: [], kind: [], index: [] };
  for (const p of pieces) {
    const base = out.points.length;
    p.points.forEach((v, i) => {
      out.points.push(v);
      out.normals.push(p.normals[i]);
      out.uvs.push(p.uvs[i]);
      out.kind.push(p.part);
    });
    out.index.push(...p.index.map((i) => i + base));
  }
  return out;
}
const merged = (meshes) => ({
  ...joined(meshes),
  kind: meshes.flatMap((m) => m.kind),
});
/** The triangles that somebody outside can see. Clear glass hides nothing. */
function seen(mesh, clear) {
  const size = 620,
    count = mesh.index.length / 3,
    found = new Uint8Array(count);
  const depth = new Float32Array(size * size),
    owner = new Int32Array(size * size);
  for (const rise of [-0.04, 0.12, 0.35, 0.7, 1.2])
    for (let k = 0; k < 14; k++) {
      const a = ((k + rise * 3) / 14) * 2 * Math.PI;
      const w = [
          Math.cos(a) * Math.cos(rise),
          Math.sin(rise),
          Math.sin(a) * Math.cos(rise),
        ],
        u = [-Math.sin(a), 0, Math.cos(a)],
        v = [
          w[1] * u[2] - w[2] * u[1],
          w[2] * u[0] - w[0] * u[2],
          w[0] * u[1] - w[1] * u[0],
        ];
      const flat = mesh.points.map((p) => [
        size / 2 + (p[0] * u[0] + p[1] * u[1] + p[2] * u[2]) * 100,
        size / 2 + (p[0] * v[0] + (p[1] - 0.8) * v[1] + p[2] * v[2]) * 100,
        p[0] * w[0] + p[1] * w[1] + p[2] * w[2],
      ]);
      depth.fill(-Infinity);
      owner.fill(-1);
      for (let t = 0; t < count; t++) {
        const ids = mesh.index.slice(t * 3, t * 3 + 3);
        if (clear && mesh.kind[ids[0]] === parts.glass) {
          found[t] = 1;
          continue;
        }
        const [p, q, r] = ids.map((i) => flat[i]);
        const area =
          (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
        if (Math.abs(area) < 1e-6) continue;
        const x0 = Math.max(0, Math.floor(Math.min(p[0], q[0], r[0]))),
          x1 = Math.min(size - 1, Math.ceil(Math.max(p[0], q[0], r[0]))),
          y0 = Math.max(0, Math.floor(Math.min(p[1], q[1], r[1]))),
          y1 = Math.min(size - 1, Math.ceil(Math.max(p[1], q[1], r[1])));
        for (let y = y0; y <= y1; y++)
          for (let x = x0; x <= x1; x++) {
            const s =
                ((x - p[0]) * (r[1] - p[1]) - (y - p[1]) * (r[0] - p[0])) /
                area,
              e =
                ((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])) /
                area;
            if (s < -0.02 || e < -0.02 || s + e > 1.02) continue;
            const d = p[2] + (q[2] - p[2]) * s + (r[2] - p[2]) * e;
            const o = y * size + x;
            if (d > depth[o]) {
              depth[o] = d;
              owner[o] = t;
            }
          }
      }
      for (const t of owner) if (t >= 0) found[t] = 1;
    }
  return found;
}
function keep(mesh, chosen) {
  const at = new Map(),
    out = { points: [], normals: [], uvs: [], kind: [], index: [] };
  mesh.index.forEach((i, k) => {
    if (!chosen[Math.floor(k / 3)]) return;
    const key = [
      ...mesh.points[i].map((v) => Math.round(v * 8000)),
      ...mesh.normals[i].map((v) => Math.round(v * 60)),
      ...mesh.uvs[i].map((v) => Math.round(v * 16000)),
      mesh.kind[i],
    ].join();
    let n = at.get(key);
    if (n === undefined) {
      n = out.points.length;
      at.set(key, n);
      out.points.push(mesh.points[i]);
      out.normals.push(mesh.normals[i]);
      out.uvs.push(mesh.uvs[i]);
      out.kind.push(mesh.kind[i]);
    }
    out.index.push(n);
  });
  return out;
}
function simpler(mesh, triangles, loose) {
  if (mesh.index.length / 3 <= triangles) return mesh;
  const points = Float32Array.from(mesh.points.flat());
  const extra = Float32Array.from(
    mesh.points.flatMap((_, i) => [
      ...mesh.normals[i],
      ...mesh.uvs[i],
      mesh.kind[i] === parts.glass ? 1 : 0,
      mesh.kind[i] === parts.lamp ? 1 : 0,
    ]),
  );
  const [index] = simplifier.simplifyWithAttributes(
    Uint32Array.from(mesh.index),
    points,
    3,
    extra,
    7,
    loose
      ? [0.1, 0.1, 0.1, 0.5, 0.5, 1, 1]
      : [0.35, 0.35, 0.35, 2.5, 2.5, 2, 2],
    null,
    triangles * 3,
    loose ? 0.3 : 0.03,
    loose ? ["Prune", "Permissive"] : ["Prune"],
  );
  return keep(
    { ...mesh, index: [...index] },
    new Uint8Array(index.length / 3).fill(1),
  );
}

/** Where a level ray from behind meets the car. */
function behind(mesh, y, z) {
  let far = Infinity;
  for (let k = 0; k < mesh.index.length; k += 3) {
    const [a, b, c] = mesh.index.slice(k, k + 3).map((i) => mesh.points[i]);
    const area = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    if (Math.abs(area) < 1e-9) continue;
    const s = ((y - a[1]) * (c[2] - a[2]) - (z - a[2]) * (c[1] - a[1])) / area,
      t = ((b[1] - a[1]) * (z - a[2]) - (b[2] - a[2]) * (y - a[1])) / area;
    if (s < 0 || t < 0 || s + t > 1) continue;
    far = Math.min(far, a[0] + (b[0] - a[0]) * s + (c[0] - a[0]) * t);
  }
  return far;
}
/** Screws a plate to the flattest spot of the back near the wished height. */
function addPlate(mesh, wish) {
  const reach = new Map();
  for (let y = 0.3; y < 1.2; y += 0.02) {
    const row = Math.round(y * 50);
    reach.set(
      row,
      Math.min(...[-0.14, 0, 0.14].map((z) => behind(mesh, row / 50, z))),
    );
  }
  let best = { cost: Infinity };
  for (let row = 20; row < 55; row++) {
    const rows = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((k) => reach.get(row + k));
    if (!rows.every(Number.isFinite)) continue;
    const [first, last] = [rows[0], rows[8]];
    const off = rows.map((x, k) => x - (first + ((last - first) * k) / 8));
    const cost =
      Math.max(...off) - Math.min(...off) + 0.06 * Math.abs(row / 50 - wish);
    if (cost < best.cost)
      best = {
        cost,
        height: row / 50,
        low: first + Math.min(...off) - 0.006,
        high: last + Math.min(...off) - 0.006,
      };
  }
  const { height, low, high } = best;
  const n = unit([-0.14, high - low, 0]);
  const base = mesh.points.length;
  // Seen from behind, the left of the plate is the left of the car.
  for (const [u, v] of [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ]) {
    mesh.points.push([
      v ? high : low,
      height + (v ? 0.076 : -0.076),
      (u - 0.5) * 0.305,
    ]);
    mesh.normals.push(n);
    mesh.uvs.push([u, v]);
    mesh.kind.push(parts.plate);
  }
  mesh.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

/** A body and a cabin of plain faces, as wide and as high as the model. */
function blocks(mesh, length, height) {
  const profile = (x) => {
    const near = mesh.points.filter(
      (p, i) =>
        Math.abs(p[0] - x) < 0.16 &&
        Math.abs(p[2]) < 0.6 &&
        mesh.kind[i] !== parts.wheel,
    );
    return Math.max(...near.map((p) => p[1]));
  };
  const xs = Array.from(
    { length: 41 },
    (_, i) => ((i / 40) * 0.96 - 0.48) * length,
  );
  const tops = xs.map(profile);
  const roof = xs.filter((_, i) => tops[i] > height * 0.93);
  const belt = height * 0.62;
  // The cabin is what rises above the belt without a break around the roof.
  const reach = (step) => {
    let i = xs.indexOf(step < 0 ? roof[0] : roof.at(-1));
    while (tops[i + step] > belt * 1.12 && tops[i + step] < tops[i] + 0.02)
      i += step;
    return xs[i];
  };
  const cabin = [reach(-1), reach(1)];
  const wide = Math.max(
    ...mesh.points
      .filter((p) => p[1] < 0.6 && p[1] > 0.35)
      .map((p) => Math.abs(p[2])),
  );
  const hood = Math.min(belt, tops[36]),
    trunk = belt;
  return {
    roof: [roof[0], roof.at(-1)],
    cabin,
    belt,
    wide,
    hood,
    trunk,
    length,
    height,
  };
}

// ---------------------------------------------------------------- pack them

const sources = new Map(bodies.map((b) => [b, take(b)]));
for (const from of bodies) {
  const pieces = sources.get(from);
  await draw(
    pieces.find((p) => p.part === parts.body).material,
    cell,
    ...bodySpot(from),
  );
  for (const p of pieces) {
    if (p.part !== parts.wheel) continue;
    const [source] = sourceOf(p.material);
    if (wheelSpots.has(source)) continue;
    const n = wheelSpots.size;
    const spot = [
      lampSpot[0] + 512 + (n % 2) * wheelCell,
      lampSpot[1] + Math.floor(n / 2) * wheelCell,
    ];
    wheelSpots.set(source, spot);
    await draw(p.material, wheelCell, ...spot);
  }
}
const lampMaterial = sources
  .get("Sedan")
  .find((p) => p.part === parts.lamp).material;
await draw(lampMaterial, 512, ...lampSpot, true);

const inCell = (x, size, limit) =>
  Math.min(1 - 0.6 / size, Math.max(0.6 / size, x)) * (size / limit);
function fitted({ from, size, lift = 0, tyre, panels }) {
  const pieces = sources.get(from);
  const all = pieces.filter((p) => !p.wheel).flatMap((p) => p.points);
  const extent = [0, 2].map(
    (k) => Math.max(...all.map((p) => Math.abs(p[k]))) * 2,
  );
  const high = Math.max(...all.map((p) => p[1]));
  const [length, width, height] = size;
  const sx = length / extent[0],
    sz = width / extent[1],
    sy = (height - lift) / high;
  const round = tyre ?? sy;
  return pieces.map((p) => {
    const [source] = sourceOf(p.material);
    const [spot, cells] =
      p.part === parts.wheel
        ? [wheelSpots.get(source), wheelCell]
        : p.part === parts.lamp
          ? [lampSpot, 512]
          : [bodySpot(from), cell];
    const hub = p.wheel && [p.wheel[0] * sx, 0, p.wheel[2] * sz];
    const stretched = !p.wheel && [1 / sx, 1 / sy, 1 / sz];
    return {
      ...p,
      points: p.points.map((v) =>
        hub
          ? [
              hub[0] + (v[0] - p.wheel[0]) * round,
              v[1] * round,
              hub[2] + (v[2] - p.wheel[2]) * round,
            ]
          : [v[0] * sx, v[1] * sy + lift, v[2] * sz],
      ),
      normals: stretched
        ? p.normals.map((n) => unit(n.map((c, k) => c * stretched[k])))
        : p.normals,
      uvs: p.uvs.map(([u, v]) => [
        spot[0] / (4 * cell) + inCell(u, cells, 4 * cell),
        spot[1] / (2 * cell) + inCell(v, cells, 2 * cell),
      ]),
      panels,
    };
  });
}

/** Four wheels as ten-sided discs with a tread, for cars down the street. */
function discs(tyres) {
  const sides = 10,
    out = { points: [], normals: [], uvs: [], kind: [], index: [] };
  for (const front of [-1, 1])
    for (const side of [-1, 1]) {
      const own = [...new Set(tyres.index)].filter(
        (i) => tyres.points[i][0] * front > 0 && tyres.points[i][2] * side > 0,
      );
      const range = (k) => {
        const v = own.map((i) => tyres.points[i][k]);
        return [Math.min(...v), Math.max(...v)];
      };
      const [back, ahead] = range(0),
        [low, high] = range(1),
        [near, far] = range(2);
      const radius = (high - low) / 2,
        hub = [(back + ahead) / 2, (low + high) / 2];
      const [outer, inner] = side > 0 ? [far, near] : [near, far];
      const add = (r, turn, z, normal) => {
        const point = [
          hub[0] + Math.cos(turn) * r,
          hub[1] + Math.sin(turn) * r,
          z,
        ];
        let best = Infinity,
          nearest;
        for (const i of own) {
          const d =
            Math.hypot(...tyres.points[i].map((v, k) => v - point[k])) +
            0.1 * Math.hypot(...tyres.normals[i].map((v, k) => v - normal[k]));
          if (d < best) [best, nearest] = [d, i];
        }
        out.points.push(point);
        out.normals.push(normal);
        out.uvs.push(tyres.uvs[nearest]);
        out.kind.push(parts.wheel);
        return out.points.length - 1;
      };
      const quad = (a, b, c, d) =>
        out.index.push(...(side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]));
      const middle = add(0, 0, outer, [0, 0, side]);
      const rings = Array.from({ length: sides }, (_, i) => {
        // A flat side rests on the ground.
        const turn = ((i + 0.5) / sides) * 2 * Math.PI - Math.PI / 2;
        const full = radius / Math.cos(Math.PI / sides);
        const round = [Math.cos(turn), Math.sin(turn), 0];
        return [
          add(radius * 0.62, turn, outer, [0, 0, side]),
          add(full, turn, outer, [0, 0, side]),
          add(full, turn, outer, round),
          add(full, turn, inner, round),
        ];
      });
      rings.forEach((a, i) => {
        const b = rings[(i + 1) % sides];
        out.index.push(
          ...(side > 0 ? [middle, a[0], b[0]] : [middle, b[0], a[0]]),
        );
        quad(a[0], a[1], b[1], b[0]);
        // The top of the tread sits inside the arch.
        if (out.points[a[2]][1] + out.points[b[2]][1] < hub[1] * 2 + 0.01)
          quad(a[3], b[3], b[2], a[2]);
      });
    }
  return out;
}

const head = { parts, models: [] };
const chunks = [];
let offset = 0;
function store(array) {
  const buffer = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
  const place = [offset, array.length];
  chunks.push(buffer);
  offset += buffer.length;
  if (offset % 4) {
    chunks.push(Buffer.alloc(4 - (offset % 4)));
    offset += 4 - (offset % 4);
  }
  return place;
}
/** Each field in a row of its own, as steps from one vertex to the next. */
function steps(rows) {
  const wide = rows[0].length,
    out = new Int16Array(rows.length * wide);
  for (let k = 0; k < wide; k++)
    for (let i = 0; i < rows.length; i++)
      out[k * rows.length + i] = rows[i][k] - (i ? rows[i - 1][k] : 0);
  return out;
}
for (const model of models) {
  const pieces = fitted(model);
  const whole = joined(pieces);
  if (model.panels)
    // Behind the front doors a delivery van has sheet metal where a minivan has windows.
    whole.kind = whole.kind.map((k, i) =>
      k === parts.glass &&
      whole.points[i][0] < 0.45 &&
      Math.abs(whole.normals[i][2]) > 0.6
        ? parts.panel
        : k,
    );
  const open = seen(whole, true),
    closed = seen(whole, false);
  const outside = keep(
      whole,
      open.map((v, i) => v & closed[i]),
    ),
    inside = keep(
      whole,
      open.map((v, i) => v & +!closed[i]),
    );
  // What only shows through the windows is the cabin, where little light comes.
  inside.kind = inside.kind.map((k) => (k === parts.body ? parts.inside : k));
  const near = merged([outside, inside]);
  const shut = keep(whole, closed);
  const tyres = (m, yes) =>
    keep(
      m,
      Uint8Array.from(
        { length: m.index.length / 3 },
        (_, t) => +((m.kind[m.index[t * 3]] === parts.wheel) === yes),
      ),
    );
  const levels = [near];
  for (const [n, budget] of budgets.entries()) {
    const share = n ? 0 : 0.3;
    const body = simpler(
        tyres(shut, false),
        Math.round(budget * (1 - share)),
        n > 0,
      ),
      wheels = n
        ? discs(tyres(shut, true))
        : simpler(tyres(shut, true), Math.round(budget * share), false);
    levels.push(merged([body, wheels]));
  }
  addPlate(levels[0], model.plate);
  addPlate(levels[1], model.plate);
  const shape = blocks(whole, model.size[0], model.size[2]);
  head.models.push({
    name: model.name,
    size: model.size,
    shape,
    levels: levels.map((m) => {
      // Neighbouring triangles use neighbouring vertices, which packs well.
      const order = new Map();
      for (const i of m.index) if (!order.has(i)) order.set(i, order.size);
      const from = [...order.keys()];
      const rows = from.map((i) => {
        const [x, y, z] = m.normals[i];
        const l = Math.abs(x) + Math.abs(y) + Math.abs(z);
        let [a, b] = [x / l, z / l];
        if (y < 0)
          [a, b] = [
            (1 - Math.abs(b)) * (a < 0 ? -1 : 1),
            (1 - Math.abs(a)) * (b < 0 ? -1 : 1),
          ];
        return [
          ...m.points[i].map((v) => Math.round(v * 8000)),
          Math.round(a * 127) * 256,
          Math.round(b * 127) * 256,
          Math.round(m.uvs[i][0] * 32767),
          Math.round(m.uvs[i][1] * 32767),
          m.kind[i],
        ];
      });
      const ids = m.index.map((i) => order.get(i));
      return {
        vertices: rows.length,
        fields: store(steps(rows)),
        index: store(steps(ids.map((i) => [i]))),
      };
    }),
  });
  console.log(
    model.name,
    whole.index.length / 3,
    levels.map((m) => m.index.length / 3).join(" "),
    JSON.stringify(shape),
  );
}

const out = new URL("public/cars/", street);
mkdirSync(out, { recursive: true });
const text = Buffer.from(JSON.stringify(head));
const start = Buffer.alloc(4 + Math.ceil(text.length / 4) * 4, 32);
start.writeUInt32LE(start.length - 4);
text.copy(start, 4);
const packed = gzipSync(Buffer.concat([start, ...chunks]), { level: 9 });
writeFileSync(new URL("models.bin", out), packed);
const picture = sharp(sheet, {
  raw: { width: cell * 4, height: cell * 2, channels: 3 },
});
for (const [name, scale] of [
  ["sheet", 1],
  ["sheet-phone", 0.5],
]) {
  const { size } = await picture
    .clone()
    .resize(cell * 4 * scale)
    .webp({ quality: 84, smartSubsample: true, effort: 6 })
    .toFile(new URL(`${name}.webp`, out).pathname);
  console.log(name, Math.round(size / 1024), "KB");
}
console.log("models", Math.round(packed.length / 1024), "KB");
