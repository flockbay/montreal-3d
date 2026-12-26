/**
 * Packs the cars: five levels of detail for each model, in one file for phones and one for the rest.
 *
 *   node neighbourhood/car_models.mjs <folder with what car_shapes.py wrote> [only these models …]
 *
 * Each finished model waits in that folder too, so that the others need not be made again. One that
 * is not there is taken over from the files of the street as it is.
 * The heavy vehicles have no source: `heavy_models.mjs` draws each of their levels.
 * A car is stored in pieces: the right half of what is the same on both sides, what is not, and one
 * wheel. `carModels.ts` puts them together. The sources are named in street/public/licenses.txt.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { deserialize, serialize } from "node:v8";
import { gunzipSync, gzipSync } from "node:zlib";
import { carModels, parts } from "../street/app/villeray/carModels.ts";
import { tucked } from "./car_inside.mjs";
import { meshOf, skinOf } from "./car_skin.mjs";
import { heavies } from "./heavy_models.mjs";

const street = new URL("../street/", import.meta.url);
const require = createRequire(new URL("package.json", street));
const { MeshoptSimplifier: simplifier, MeshoptEncoder: encoder } = await import(
  require.resolve("meshoptimizer")
);
await Promise.all([simplifier.ready, encoder.ready]);

/** The order is that of the numbers in the street's list of cars; those after the wagon stand in for others. */
const models = JSON.parse(
  readFileSync(new URL("car_models.json", import.meta.url)),
).map((model) => {
  // Whole numbers end at four metres, so a long vehicle is made and stored at half its size.
  const grow = model.length > 8 ? 2 : 1;
  return {
    ...model,
    grow,
    length: model.length / grow,
    plate: model.plate.map((v) => v / grow),
    tandem: model.tandem && model.tandem / grow,
  };
});
/** Triangles of one half, of what has no other side, of the inside and of one wheel. */
const budgets = {
  hero: [10500, 1400, 4600, 2700],
  phone: [6200, 900, 1800, 1400],
  near: [3100, 400, 500, 800],
  // For a phone, those that come later are lighter: it has little room beside the first ones.
  pocket: [4300, 700, 1000, 1100],
  beside: [2100, 300, 300, 600],
  middle: [1200, 0, 0, 16],
  far: [650, 0, 0, 8],
};
/** The same for one that is drawn with few large faces, most of which it keeps. */
const coarse = { ...budgets, hero: [9000, 3600, 4600, 2700], phone: [6500, 3000, 1800, 1400], near: [4200, 400, 500, 640], pocket: [5500, 2600, 1000, 1000], beside: [2600, 400, 300, 560] };
const start = performance.now();
const told = (what) => process.stderr.write(`${((performance.now() - start) / 1000).toFixed(0)} s ${what}\n`);
const [folder, ...only] = process.argv.slice(2);
const isWheel = (k) => k === parts.tyre || k === parts.rim || k === parts.disc;
const isClear = (k) =>
  k === parts.glass || k === parts.lens || k === parts.red;

/** The parts that make the smooth outside. The others are small, or lie behind them. */
const panels = [parts.paint, parts.glass, parts.lens, parts.red, parts.gloss];

// ---------------------------------------------------------------- meshes

/** Vertices that share a place and a part become one, except across a crease. */
function welded(points, normals, kinds, corners) {
  const at = new Map();
  const count = corners.length,
    index = new Uint32Array(count),
    next = [],
    from = [],
    sum = [];
  const step = (v) => Math.round(v * 8000) + 32768;
  for (let k = 0; k < count; k++) {
    const i = corners[k];
    const key =
      (step(points[i * 3]) * 65536 + step(points[i * 3 + 1])) * 65536 + step(points[i * 3 + 2]);
    const [x, y, z] = [normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]];
    let n = at.get(key) ?? -1;
    for (; n >= 0; n = next[n]) {
      if (kinds[from[n]] !== kinds[i]) continue;
      const [a, b, c] = [sum[n * 3], sum[n * 3 + 1], sum[n * 3 + 2]];
      if (a * x + b * y + c * z > 0.82 * Math.hypot(a, b, c)) break;
    }
    if (n < 0) {
      n = from.length;
      next.push(at.get(key) ?? -1);
      at.set(key, n);
      from.push(i);
      sum.push(0, 0, 0);
    }
    sum[n * 3] += x;
    sum[n * 3 + 1] += y;
    sum[n * 3 + 2] += z;
    index[k] = n;
  }
  const mesh = {
    points: new Float32Array(from.length * 3),
    normals: new Float32Array(from.length * 3),
    kinds: new Uint8Array(from.length),
    index: whole(index),
  };
  from.forEach((i, n) => {
    const long = Math.hypot(sum[n * 3], sum[n * 3 + 1], sum[n * 3 + 2]) || 1;
    for (let k = 0; k < 3; k++) {
      mesh.points[n * 3 + k] = points[i * 3 + k];
      mesh.normals[n * 3 + k] = sum[n * 3 + k] / long;
    }
    mesh.kinds[n] = kinds[i];
  });
  return mesh;
}
/** Without the triangles that have become a line. */
function whole(index) {
  const out = [];
  for (let k = 0; k < index.length; k += 3) {
    const [a, b, c] = [index[k], index[k + 1], index[k + 2]];
    if (a !== b && b !== c && a !== c) out.push(a, b, c);
  }
  return Uint32Array.from(out);
}
/** Only the vertices that the triangles use. */
function compact(mesh, index = mesh.index) {
  const at = new Int32Array(mesh.kinds.length).fill(-1),
    from = [];
  const next = index.map((i) => {
    if (at[i] < 0) {
      at[i] = from.length;
      from.push(i);
    }
    return at[i];
  });
  const pick = (list) =>
    Float32Array.from({ length: from.length * 3 }, (_, k) => list[from[(k / 3) | 0] * 3 + (k % 3)]);
  return {
    points: pick(mesh.points),
    normals: pick(mesh.normals),
    kinds: Uint16Array.from(from, (i) => mesh.kinds[i]),
    index: Uint32Array.from(next),
  };
}
const some = (mesh, keep) => {
  const out = [];
  for (let t = 0; t < mesh.index.length / 3; t++)
    if (keep(t, mesh.kinds[mesh.index[t * 3]]))
      out.push(...mesh.index.subarray(t * 3, t * 3 + 3));
  return compact(mesh, Uint32Array.from(out));
};
/** Another copy of a mesh: moved, and seen in the mirror of the plane z = 0. */
function copied(mesh, [x, y, z] = [0, 0, 0], mirrored = false) {
  const side = mirrored ? -1 : 1;
  return {
    points: mesh.points.map((v, i) => (i % 3 === 2 ? v * side + z : i % 3 ? v + y : v + x)),
    normals: mesh.normals.map((v, i) => (i % 3 === 2 ? v * side : v)),
    kinds: mesh.kinds,
    index: mirrored
      ? mesh.index.map((_, k) => mesh.index[k - (k % 3) + [0, 2, 1][k % 3]])
      : mesh.index,
  };
}
function joined(meshes) {
  const sum = (f) => meshes.reduce((n, m) => n + f(m), 0);
  const out = {
    points: new Float32Array(sum((m) => m.points.length)),
    normals: new Float32Array(sum((m) => m.points.length)),
    kinds: new Uint16Array(sum((m) => m.kinds.length)),
    index: new Uint32Array(sum((m) => m.index.length)),
    starts: [],
  };
  let v = 0,
    n = 0;
  for (const m of meshes) {
    out.starts.push(n / 3);
    out.points.set(m.points, v * 3);
    out.normals.set(m.normals, v * 3);
    out.kinds.set(m.kinds, v);
    for (const i of m.index) out.index[n++] = i + v;
    v += m.kinds.length;
  }
  return out;
}

/** Without the loose sheets that are smaller than this every way, or as thin as a rail. */
function cleared(mesh, least) {
  const count = mesh.index.length / 3,
    places = new Float32Array(count * 9);
  mesh.index.forEach((i, n) => places.set(mesh.points.subarray(i * 3, i * 3 + 3), n * 3));
  const sheet = sheets(places, count),
    ends = new Map();
  for (let t = 0; t < count; t++) {
    if (!ends.has(sheet[t])) ends.set(sheet[t], [9, 9, 9, -9, -9, -9]);
    const own = ends.get(sheet[t]);
    for (let k = 0; k < 9; k++) {
      own[k % 3] = Math.min(own[k % 3], places[t * 9 + k]);
      own[(k % 3) + 3] = Math.max(own[(k % 3) + 3], places[t * 9 + k]);
    }
  }
  return some(mesh, (t, kind) => {
    const own = ends.get(sheet[t]);
    const [, second, longest] = [0, 1, 2].map((k) => own[k + 3] - own[k]).sort((a, b) => a - b);
    return kind === parts.red || (longest >= least && second >= least / 3);
  });
}

/** Fewer triangles. Seams between parts stay closed and creases stay sharp. */
function simpler(mesh, triangles, error = 0.02, rough = false, tries = 9, loose = ["Permissive"]) {
  if (!mesh.index.length || mesh.index.length / 3 <= triangles) return mesh;
  const count = mesh.kinds.length,
    extra = new Float32Array(count * 5);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) extra[i * 5 + k] = mesh.normals[i * 3 + k];
    extra[i * 5 + 3] = Number(isClear(mesh.kinds[i]));
    extra[i * 5 + 4] = Number(mesh.kinds[i] === parts.paint);
  }
  const weigh = rough ? 0.2 : 0.12;
  const attempt = (error, flags) =>
    simplifier.simplifyWithAttributes(
      mesh.index,
      mesh.points,
      3,
      extra,
      5,
      [weigh, weigh, weigh, 1, 1],
      null,
      Math.floor(triangles) * 3,
      error,
      [...flags, "ErrorAbsolute"],
    )[0];
  let index = attempt(error, rough ? ["Prune", "Permissive"] : ["Prune"]);
  // What cannot get light enough within the error may open its seams, and then move farther.
  for (let k = 0; k < tries && index.length / 3 > triangles * 1.15; k++) {
    const next = attempt(error * 1.35 ** k, loose);
    if (process.env.TELL) told(`${triangles}: ${index.length / 3} to ${next.length / 3}`);
    if (next.length < index.length) index = next;
  }
  return compact(mesh, index);
}

/** Where large triangles have left the slope of the surface they stand for, their own slope counts. */
function settled(mesh) {
  const { points, normals, index } = mesh,
    sum = new Float32Array(points.length);
  for (let k = 0; k < index.length; k += 3) {
    const [a, b, c] = [index[k] * 3, index[k + 1] * 3, index[k + 2] * 3];
    const [ux, uy, uz] = [0, 1, 2].map((n) => points[b + n] - points[a + n]),
      [wx, wy, wz] = [0, 1, 2].map((n) => points[c + n] - points[a + n]);
    const way = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
    for (const i of [a, b, c]) for (let n = 0; n < 3; n++) sum[i + n] += way[n];
  }
  const out = normals.slice();
  for (let i = 0; i < sum.length; i += 3) {
    // The other half goes on straight across the middle.
    if (points[i + 2] === 0) sum[i + 2] = 0;
    const long = Math.hypot(sum[i], sum[i + 1], sum[i + 2]);
    if (!long) continue;
    const agree = (sum[i] * normals[i] + sum[i + 1] * normals[i + 1] + sum[i + 2] * normals[i + 2]) / long;
    if (agree < 0.9) for (let n = 0; n < 3; n++) out[i + n] = sum[i + n] / long;
  }
  return { ...mesh, normals: out };
}

// ---------------------------------------------------------------- what is seen, and how open it lies

/** The car from far away in one direction: how near each point of a grid is, and which triangle. */
function pictured(mesh, way, dots, size, owner, passes, faces) {
  const [wx, wy, wz] = way;
  const flat = Math.hypot(wx, wz) || 1;
  const u = [-wz / flat, 0, wx / flat],
    v = [wy * u[2], wz * u[0] - wx * u[2], -wy * u[0]];
  const up = v[1] < 0 ? -1 : 1;
  const count = mesh.kinds.length,
    spot = new Float32Array(count * 3);
  const { points, index, kinds } = mesh;
  for (let i = 0; i < count; i++) {
    const x = points[i * 3],
      y = points[i * 3 + 1] - 0.8,
      z = points[i * 3 + 2];
    spot[i * 3] = size / 2 + (x * u[0] + z * u[2]) * dots;
    spot[i * 3 + 1] = size / 2 + (x * v[0] + y * v[1] + z * v[2]) * up * dots;
    spot[i * 3 + 2] = x * wx + y * wy + z * wz;
  }
  const depth = new Float32Array(size * size).fill(-Infinity);
  for (let k = 0; k < index.length; k += 3) {
    if (passes?.(kinds[index[k]])) continue;
    const a = index[k] * 3,
      b = index[k + 1] * 3,
      c = index[k + 2] * 3;
    const ax = spot[a],
      ay = spot[a + 1],
      abx = spot[b] - ax,
      aby = spot[b + 1] - ay,
      acx = spot[c] - ax,
      acy = spot[c + 1] - ay;
    const area = abx * acy - aby * acx;
    if (Math.abs(area) < 1e-7) continue;
    const x0 = Math.max(0, Math.floor(ax + Math.min(0, abx, acx))),
      x1 = Math.min(size - 1, Math.ceil(ax + Math.max(0, abx, acx))),
      y0 = Math.max(0, Math.floor(ay + Math.min(0, aby, acy))),
      y1 = Math.min(size - 1, Math.ceil(ay + Math.max(0, aby, acy)));
    const db = (spot[b + 2] - spot[a + 2]) / area,
      dc = (spot[c + 2] - spot[a + 2]) / area;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const px = x - ax,
          py = y - ay;
        const s = px * acy - py * acx,
          t = abx * py - aby * px;
        if (area > 0 ? s < 0 || t < 0 || s + t > area : s > 0 || t > 0 || s + t < area)
          continue;
        const d = spot[a + 2] + s * db + t * dc,
          o = y * size + x;
        if (d > depth[o]) {
          depth[o] = d;
          if (owner) owner[o] = k / 3;
          if (faces) faces[o] = area > 0 === up > 0 ? 1 : -1;
        }
      }
  }
  return { depth, u, v, up, way, dots, size };
}
const golden = Math.PI * (3 - Math.sqrt(5));
/** Directions spread evenly between two heights. */
const around = (count, low, high) =>
  Array.from({ length: count }, (_, i) => {
    const y = low + ((high - low) * (i + 0.5)) / count,
      r = Math.sqrt(1 - y * y);
    return [Math.cos(i * golden) * r, y, Math.sin(i * golden) * r];
  });

/** The sheets that triangles form with neighbours that face the same way: for each its first triangle. */
function sheets(points, triangles) {
  const places = new Map(),
    at = new Uint32Array(triangles * 3);
  const step = (v) => Math.round(v * 8000) + 32768;
  for (let i = 0; i < triangles * 3; i++) {
    const key =
      (step(points[i * 3]) * 65536 + step(points[i * 3 + 1])) * 65536 + step(points[i * 3 + 2]);
    let n = places.get(key);
    if (n === undefined) places.set(key, (n = places.size));
    at[i] = n;
  }
  const first = Uint32Array.from({ length: triangles }, (_, t) => t);
  const root = (t) => {
    while (first[t] !== t) t = first[t] = first[first[t]];
    return t;
  };
  const edges = new Map();
  for (let i = 0; i < triangles * 3; i++)
    edges.set(at[i] * 2 ** 26 + at[i % 3 === 2 ? i - 2 : i + 1], (i / 3) | 0);
  for (let i = 0; i < triangles * 3; i++) {
    const other = edges.get(at[i % 3 === 2 ? i - 2 : i + 1] * 2 ** 26 + at[i]);
    if (other !== undefined) first[root(other)] = root((i / 3) | 0);
  }
  return first.map((_, t) => root(t));
}
/** Turns the sheets that show their back to those outside, and their normals with them. */
function turned({ points, normals, kind, triangles }) {
  const size = 1000,
    owner = new Int32Array(size * size),
    faces = new Int8Array(size * size),
    votes = new Int32Array(triangles);
  const mesh = { points, kinds: kind, index: Uint32Array.from({ length: triangles * 3 }, (_, i) => i) };
  for (const way of around(40, -0.1, 0.97)) {
    owner.fill(-1);
    pictured(mesh, way, 154, size, owner, isClear, faces);
    owner.forEach((t, o) => t >= 0 && (votes[t] += faces[o]));
  }
  const sheet = sheets(points, triangles),
    wanted = new Int32Array(triangles);
  sheet.forEach((first, t) => (wanted[first] += votes[t]));
  let count = 0;
  for (let t = 0; t < triangles; t++) {
    const p = t * 9;
    if (wanted[sheet[t]] < 0) {
      count++;
      for (let k = 0; k < 3; k++)
        for (const list of [points, normals])
          [list[p + 3 + k], list[p + 6 + k]] = [list[p + 6 + k], list[p + 3 + k]];
    }
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = points.subarray(p, p + 9);
    const n = [
      (by - ay) * (cz - az) - (bz - az) * (cy - ay),
      (bz - az) * (cx - ax) - (bx - ax) * (cz - az),
      (bx - ax) * (cy - ay) - (by - ay) * (cx - ax),
    ];
    for (let c = 0; c < 9; c += 3)
      if (n[0] * normals[p + c] + n[1] * normals[p + c + 1] + n[2] * normals[p + c + 2] < 0)
        for (let k = 0; k < 3; k++) normals[p + c + k] *= -1;
  }
  told(`turned ${count} of ${triangles}`);
}
/** Folds up the loose pieces of an object that lie within so much of the middle: the badges on a panel. */
function unbadged({ points, owners, triangles }, object, wide) {
  const own = [];
  for (let t = 0; t < triangles; t++) if (owners[t] === object) own.push(t);
  const places = new Float32Array(own.length * 9);
  own.forEach((t, n) => places.set(points.subarray(t * 9, t * 9 + 9), n * 9));
  const sheet = sheets(places, own.length),
    far = new Float32Array(own.length);
  own.forEach((_, n) => {
    for (const c of [2, 5, 8]) far[sheet[n]] = Math.max(far[sheet[n]], Math.abs(places[n * 9 + c]));
  });
  own.forEach((t, n) => {
    if (far[sheet[n]] < wide) points.fill(0.8, t * 9, t * 9 + 9);
  });
}
/** The triangles that somebody outside can see, with their neighbours. `passes` hide nothing. */
function seen(mesh, passes) {
  const size = 1200,
    dots = 184;
  const found = new Uint8Array(mesh.index.length / 3),
    owner = new Int32Array(size * size);
  for (const way of around(48, -0.12, 0.97)) {
    owner.fill(-1);
    pictured(mesh, way, dots, size, owner, passes);
    for (const t of owner) if (t >= 0) found[t] = 1;
  }
  const touched = new Uint8Array(mesh.kinds.length);
  found.forEach((yes, t) => {
    if (yes) for (let k = 0; k < 3; k++) touched[mesh.index[t * 3 + k]] = 1;
  });
  return found.map((yes, t) => {
    const [a, b, c] = mesh.index.subarray(t * 3, t * 3 + 3);
    // Black linings right behind a panel would come through it once both have fewer triangles.
    const beside = mesh.kinds[a] !== parts.trim && touched[a] + touched[b] + touched[c] > 1;
    return +(yes || passes?.(mesh.kinds[a]) || beside);
  });
}

/** What stands in the way of the light from each side. */
const shaded = (occluder, passes = isClear) =>
  around(120, -0.5, 1).map((way) => pictured(occluder, way, 84, 540, undefined, passes));
/** How much of the light from above and off the road reaches each vertex, from 0 to 1. */
function openness({ points, normals, kinds }, views) {
  const count = kinds.length,
    got = new Float32Array(count),
    full = new Float32Array(count);
  for (const { depth, u, v, up, way, dots, size } of views) {
    const strength = way[1] < 0 ? 0.35 : 0.5 + 0.5 * way[1];
    for (let i = 0; i < count; i++) {
      const nx = normals[i * 3],
        ny = normals[i * 3 + 1],
        nz = normals[i * 3 + 2];
      const slant = nx * way[0] + ny * way[1] + nz * way[2];
      if (slant <= 0.02) continue;
      const x = points[i * 3] + nx * 0.016,
        y = points[i * 3 + 1] + ny * 0.016 - 0.8,
        z = points[i * 3 + 2] + nz * 0.016;
      full[i] += slant * strength;
      const px = Math.round(size / 2 + (x * u[0] + z * u[2]) * dots),
        py = Math.round(size / 2 + (x * v[0] + y * v[1] + z * v[2]) * up * dots);
      const near = depth[py * size + px] ?? -Infinity;
      if (near < x * way[0] + y * way[1] + z * way[2] + 0.025) got[i] += slant * strength;
    }
  }
  return got.map((g, i) => (full[i] ? g / full[i] : 0.5));
}

// ---------------------------------------------------------------- a car from its source

function source(model) {
  const file = readFileSync(`${folder}/${model.name}.bin`);
  const long = file.readUInt32LE(0),
    head = JSON.parse(file.subarray(4, 4 + long));
  const names = Object.fromEntries(
    head.parts.map((name, i) => [i, parts[name]]),
  );
  const raw = file.buffer.slice(file.byteOffset + 4 + long, file.byteOffset + file.length);
  const n = head.triangles;
  const points = new Float32Array(raw, 0, n * 9),
    normals = new Float32Array(raw, n * 36, n * 9),
    kinds = new Uint16Array(raw, n * 72, n),
    owners = new Uint16Array(raw, n * 74, n);
  const kind = new Uint8Array(n * 3);
  for (let t = 0; t < n; t++) kind.fill(names[kinds[t]], t * 3, t * 3 + 3);
  // Standing in the middle of its own ground, in metres.
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity];
  const wide = [Infinity, -Infinity];
  for (let i = 0; i < n * 3; i++) {
    for (let k = 0; k < 3; k++) {
      const v = points[i * 3 + k];
      if (v < low[k]) low[k] = v;
      if (v > high[k]) high[k] = v;
    }
    if (kind[i] === parts.tyre) {
      wide[0] = Math.min(wide[0], points[i * 3 + 2]);
      wide[1] = Math.max(wide[1], points[i * 3 + 2]);
    }
  }
  const grow = model.length / (high[0] - low[0]);
  const middle = [(low[0] + high[0]) / 2, low[1], (wide[0] + wide[1]) / 2];
  for (let i = 0; i < n * 9; i++) points[i] = (points[i] - middle[i % 3]) * grow;
  if (model.badge) unbadged({ points, kind, owners, triangles: n }, head.objects.indexOf(model.badge.object), model.badge.wide);
  // Red marks the back. Such lamps farther ahead are amber on the road.
  for (let i = 0; i < n * 3; i++) if ((kind[i] === parts.red || kind[i] === parts.bulb) && points[i * 3] > 0) kind.fill(parts.amber, i - (i % 3), i - (i % 3) + 3);
  const plane = mirrorPlane(points, kind);
  for (let i = 2; i < n * 9; i += 3) points[i] -= plane;
  const car = { points, normals, kind, owners, triangles: n };
  // The large ones were drawn with care.
  if (n < 720000) turned(car);
  return car;
}

/** The cell of a grid of 12.5 mm, and those around a point. */
const cell = (x, y, z) =>
  (Math.floor(x * 80) + 512) * 1048576 + (Math.floor(y * 80) + 64) * 1024 + Math.floor(z * 80) + 512;
const near = [-0.003, 0.003];
const beside = (held, x, y, z) =>
  near.some((a) => near.some((b) => near.some((c) => held.has(cell(x + a, y + b, z + c)))));
/** How far the plane between the two sides of the painted body lies from the middle of its tyres. */
function mirrorPlane(points, kind) {
  const held = new Set(),
    some = [];
  for (let i = 0; i < kind.length; i++) {
    if (kind[i] !== parts.paint) continue;
    const point = points.subarray(i * 3, i * 3 + 3);
    held.add(cell(...point));
    if (i % 31 === 0) some.push(point);
  }
  let best = 0,
    most = 0;
  for (let step = 0; step <= 80; step++) {
    // From the middle outwards, so that the nearest of equals wins.
    const plane = (step % 2 ? -1 : 1) * Math.ceil(step / 2) * 0.0005;
    const matched = some.filter(([x, y, z]) => beside(held, x, y, 2 * plane - z)).length;
    if (matched > most * 1.002) [best, most] = [plane, matched];
  }
  return best;
}

/** The part of a triangle with z above 0. */
function cut(corners) {
  const out = [];
  for (let k = 0; k < 3; k++) {
    const a = corners[k],
      b = corners[(k + 1) % 3];
    if (a[2] >= 0) out.push(a);
    if (a[2] >= 0 !== b[2] >= 0) {
      const t = a[2] / (a[2] - b[2]);
      const c = a.map((v, i) => v + (b[i] - v) * t);
      c[2] = 0;
      out.push(c);
    }
  }
  return out.length === 4
    ? [out.slice(0, 3), [out[0], out[2], out[3]]]
    : out.length === 3
      ? [out]
      : [];
}

function pieces(model) {
  const { points, normals, kind, owners, triangles } = source(model);
  const corners = { half: [], own: [], inside: [], wheel: [] };
  // Objects of which each point has another across the middle, theirs or of a twin, looked up on a grid.
  const outside = (i) => !isWheel(kind[i]) && kind[i] !== parts.inside;
  const held = new Set();
  for (let i = 0; i < triangles * 3; i++)
    if (outside(i)) held.add(cell(points[i * 3], points[i * 3 + 1], points[i * 3 + 2]));
  const missing = new Map(),
    all = new Map();
  for (let i = 0; i < triangles * 3; i += 7) {
    if (!outside(i)) continue;
    const own = owners[(i / 3) | 0];
    const x = points[i * 3],
      y = points[i * 3 + 1],
      z = -points[i * 3 + 2];
    all.set(own, (all.get(own) ?? 0) + 1);
    if (!beside(held, x, y, z))
      missing.set(own, (missing.get(own) ?? 0) + 1);
  }
  // A body with one filler cap, or drawn a little unevenly, still has two sides.
  const even = (own) => (missing.get(own) ?? 0) / all.get(own) < 0.35;

  const tyre = { low: [9, 9, 9], high: [-9, -9, -9] },
    rear = { low: 9, high: -9 };
  for (let i = 0; i < triangles * 3; i++) {
    if (kind[i] !== parts.tyre || points[i * 3 + 2] < 0) continue;
    const x = points[i * 3];
    if (x < 0) {
      rear.low = Math.min(rear.low, x);
      rear.high = Math.max(rear.high, x);
      continue;
    }
    for (let k = 0; k < 3; k++) {
      tyre.low[k] = Math.min(tyre.low[k], points[i * 3 + k]);
      tyre.high[k] = Math.max(tyre.high[k], points[i * 3 + k]);
    }
  }
  const mid = (k) => (tyre.low[k] + tyre.high[k]) / 2;
  const hub = [mid(0), mid(1), mid(2)],
    middle = (rear.low + rear.high) / 2,
    // Of two rear axles, the first one counts.
    axles = [hub[0], middle + (model.tandem ?? 0) / 2];

  const list = { points: [], normals: [], kinds: [] };
  const add = (to, corner, k) => {
    to.push(list.kinds.length);
    list.points.push(corner[0], corner[1], corner[2]);
    list.normals.push(corner[3], corner[4], corner[5]);
    list.kinds.push(k);
  };
  for (let t = 0; t < triangles; t++) {
    const k = kind[t * 3];
    const three = [0, 1, 2].map((c) => [
      ...points.subarray((t * 3 + c) * 3, (t * 3 + c) * 3 + 3),
      ...normals.subarray((t * 3 + c) * 3, (t * 3 + c) * 3 + 3),
    ]);
    const [x, , z] = three[0];
    if (isWheel(k)) {
      if (x < 0 || z < 0) continue;
      for (const c of three) add(corners.wheel, [c[0] - hub[0], c[1] - hub[1], c[2] - hub[2], ...c.slice(3)], k);
    } else if (k === parts.inside) for (const c of three) add(corners.inside, c, k);
    else if (!even(owners[t])) for (const c of three) add(corners.own, c, k);
    else if (Math.min(...three.map((c) => c[2])) >= 0)
      for (const c of three) add(corners.half, c, k);
    else for (const piece of cut(three)) for (const c of piece) add(corners.half, c, k);
  }
  const made = Object.fromEntries(
    Object.entries(corners).map(([name, own]) => [
      name,
      compact(welded(list.points, list.normals, list.kinds, own)),
    ]),
  );
  return { ...made, hub, axles, places: model.tandem ? [...axles, axles[1] - model.tandem] : axles };
}
/** The whole car out of its pieces, each with the number of the piece. */
const built = ({ half, own, inside, wheel, hub, places }) =>
  joined([
    half,
    copied(half, undefined, true),
    own,
    inside,
    ...[0, 1].flatMap((side) =>
      places.map((x) => copied(wheel, [x, hub[1], side ? -hub[2] : hub[2]], Boolean(side))),
    ),
  ]);

/** A round tyre as wide as the one of the source, whose tread is finer than anybody sees. */
function tyreOf({ points, kinds }, far, sides) {
  const own = [];
  for (let i = 0; i < kinds.length; i++)
    if (kinds[i] === parts.tyre) own.push([Math.hypot(points[i * 3], points[i * 3 + 1]), points[i * 3 + 2]]);
  const deep = own.reduce((most, [, z]) => Math.max(most, Math.abs(z)), 0);
  const bead = own.reduce((least, [r, z]) => (z > deep * 0.6 ? Math.min(least, r) : least), far);
  const side = [
    [0, 0.72],
    [0.12, 0.93],
    [0.45, 1],
    [0.78, 0.95],
    [0.95, 0.82],
    [1, 0.62],
  ];
  const profile = [...side, ...side.toReversed().map(([r, z]) => [r, -z])].map(([r, z]) => [
    bead + (far - bead) * r,
    z * deep,
  ]);
  const made = { points: [], normals: [], index: [] };
  profile.forEach(([r, z], k) => {
    const [r0, z0] = profile[Math.max(0, k - 1)],
      [r1, z1] = profile[Math.min(profile.length - 1, k + 1)];
    const long = Math.hypot(r1 - r0, z1 - z0);
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * 2 * Math.PI,
        [x, y] = [Math.cos(a), Math.sin(a)];
      made.points.push(x * r, y * r, z);
      made.normals.push((x * (z0 - z1)) / long, (y * (z0 - z1)) / long, (r1 - r0) / long);
      const n = k * (sides + 1) + i;
      if (k && i) made.index.push(n - sides - 2, n - 1, n, n - sides - 2, n, n - sides - 1);
    }
  });
  return {
    points: Float32Array.from(made.points),
    normals: Float32Array.from(made.normals),
    kinds: new Uint8Array(made.points.length / 3).fill(parts.tyre),
    index: Uint32Array.from(made.index),
  };
}
/** A wheel of a few flat faces: tread, side and rim. */
function plainWheel(wheel, far, sides) {
  let deep = 0,
    bright = 0;
  const { points, kinds } = wheel;
  for (let i = 0; i < kinds.length; i++) {
    const r = Math.hypot(points[i * 3], points[i * 3 + 1]);
    if (kinds[i] === parts.tyre) {
      deep = Math.max(deep, Math.abs(points[i * 3 + 2]));
    } else if (kinds[i] === parts.rim && r < far * 0.86) bright = Math.max(bright, r);
  }
  const made = { points: [], normals: [], kinds: [], index: [] };
  const ring = (r, z, normal, kind) =>
    Array.from({ length: sides + 1 }, (_, i) => {
      const a = (i / sides) * 2 * Math.PI,
        x = Math.cos(a),
        y = Math.sin(a);
      made.points.push(x * r, y * r, z);
      made.normals.push(...(normal ?? [x, y, 0]));
      made.kinds.push(kind);
      return made.kinds.length - 1;
    });
  const band = (a, b) => {
    for (let i = 0; i < sides; i++) made.index.push(a[i], b[i], b[i + 1], a[i], b[i + 1], a[i + 1]);
  };
  const { tyre, rim } = parts;
  band(ring(far, deep * 0.9, undefined, tyre), ring(far, -deep * 0.9, undefined, tyre));
  band(ring(bright, deep, [0, 0, 1], tyre), ring(far, deep * 0.9, [0, 0, 1], tyre));
  band(ring(0, deep * 0.8, [0, 0, 1], rim), ring(bright, deep * 0.94, [0, 0, 1], rim));
  return {
    points: Float32Array.from(made.points),
    normals: Float32Array.from(made.normals),
    kinds: Uint8Array.from(made.kinds),
    index: whole(made.index),
  };
}

// ---------------------------------------------------------------- the plate

/** Where a level ray from behind meets the car. */
function behind(mesh, y, z) {
  let far = Infinity;
  const { points: p, index } = mesh;
  for (let k = 0; k < index.length; k += 3) {
    const a = index[k] * 3,
      b = index[k + 1] * 3,
      c = index[k + 2] * 3;
    const area =
      (p[b + 1] - p[a + 1]) * (p[c + 2] - p[a + 2]) - (p[b + 2] - p[a + 2]) * (p[c + 1] - p[a + 1]);
    if (Math.abs(area) < 1e-9) continue;
    const s =
        ((y - p[a + 1]) * (p[c + 2] - p[a + 2]) - (z - p[a + 2]) * (p[c + 1] - p[a + 1])) / area,
      t = ((p[b + 1] - p[a + 1]) * (z - p[a + 2]) - (p[b + 2] - p[a + 2]) * (y - p[a + 1])) / area;
    if (s < 0 || t < 0 || s + t > 1) continue;
    far = Math.min(far, p[a] + (p[b] - p[a]) * s + (p[c] - p[a]) * t);
  }
  return far;
}
/** Screws a plate where the model says, along the slope of what is behind it. */
function plated(mesh, [height, aside]) {
  const rows = [-0.07, -0.035, 0, 0.035, 0.07].map((d) =>
    Math.min(...[-0.13, 0, 0.13].map((z) => behind(mesh, height + d, aside + z))),
  );
  // A ledge or a recess behind it does not tip it over.
  const slope = Math.max(-0.35, Math.min(0.35, (rows[4] - rows[0]) / 0.14));
  const off = Math.min(...rows.map((x, k) => x - rows[2] - slope * (k - 2) * 0.035));
  const at = (v) => rows[2] + off - 0.008 + slope * (v - 0.5) * 0.152;
  const long = Math.hypot(1, slope);
  const corners = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  return {
    // Seen from behind, the left of the plate is the left of the car.
    points: Float32Array.from(
      corners.flatMap(([u, v]) => [at(v), height + (v - 0.5) * 0.152, aside + (u - 0.5) * 0.305]),
    ),
    normals: Float32Array.from(corners.flatMap(() => [-1 / long, slope / long, 0])),
    kinds: new Uint8Array(4).fill(parts.plate),
    index: Uint32Array.from([0, 1, 2, 0, 2, 3]),
    sheet: corners,
  };
}

/** The lamp of a taxi: a box with sloping sides across the roof. */
function roofLamp([x, y]) {
  const made = { points: [], normals: [], kinds: [], index: [] };
  const face = (corners) => {
    const [a, b, c] = corners;
    const u = b.map((v, i) => v - a[i]),
      w = c.map((v, i) => v - a[i]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const first = made.kinds.length;
    for (const p of corners) {
      made.points.push(p[0] + x, p[1] + y, p[2]);
      made.normals.push(...n.map((v) => v / Math.hypot(...n)));
      made.kinds.push(parts.taxi);
    }
    made.index.push(...[0, 1, 2, 0, 2, 3].map((i) => first + i));
  };
  const ring = (h, long, wide) => [
    [long, h, wide],
    [long, h, -wide],
    [-long, h, -wide],
    [-long, h, wide],
  ];
  const levels = [ring(-0.03, 0.08, 0.2), ring(0.03, 0.08, 0.2), ring(0.12, 0.05, 0.16), ring(0.14, 0.03, 0.14)];
  for (let k = 0; k < 3; k++)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      face([levels[k][i], levels[k][j], levels[k + 1][j], levels[k + 1][i]]);
    }
  face(levels[3]);
  return {
    points: Float32Array.from(made.points),
    normals: Float32Array.from(made.normals),
    kinds: Uint8Array.from(made.kinds),
    index: Uint32Array.from(made.index),
  };
}

// ---------------------------------------------------------------- the simplest car

/** A body and a cabin of plain faces, as wide and as high as the model. */
function blocks(mesh, length, box) {
  const { points, kinds } = mesh;
  // What stands on a roof does not say where the roof is: signs, and lights with their covers.
  const upon = [parts.taxi, parts.beacon, parts.lens];
  const each = (f) => {
    for (let i = 0; i < kinds.length; i++)
      if (!isWheel(kinds[i])) f(points[i * 3], points[i * 3 + 1], points[i * 3 + 2], kinds[i]);
  };
  const xs = Array.from({ length: 41 }, (_, i) => ((i / 40) * 0.96 - 0.48) * length);
  const tops = xs.map((at) => {
    let top = 0;
    each((x, y, z, k) => {
      if (Math.abs(x - at) < 0.16 && Math.abs(z) < 0.6 && !upon.includes(k)) top = Math.max(top, y);
    });
    return top;
  });
  const height = Math.max(...tops);
  const roof = xs.filter((_, i) => tops[i] > height * (box ? 0.85 : 0.93));
  const belt = height * (box ? 0.85 : 0.62);
  // The cabin is what rises above the belt without a break around the roof.
  const reach = (step) => {
    let i = xs.indexOf(step < 0 ? roof[0] : roof.at(-1));
    if (box) return xs[i];
    while (tops[i + step] > belt * 1.12 && tops[i + step] < tops[i] + 0.02) i += step;
    return xs[i];
  };
  let wide = 0;
  each((_, y, z) => {
    if (y < 0.7 && y > 0.35) wide = Math.max(wide, Math.abs(z));
  });
  return {
    roof: [roof[0], roof.at(-1)],
    cabin: [reach(-1), reach(1)],
    belt,
    wide,
    hood: Math.min(belt, tops[36]),
    trunk: belt,
    length,
    height,
  };
}

// ---------------------------------------------------------------- pack them

/** Lengths in metres again. */
const grown = (value, grow) =>
  typeof value === "number"
    ? value * grow
    : Array.isArray(value)
      ? value.map((v) => grown(v, grow))
      : Object.fromEntries(Object.entries(value).map(([k, v]) => [k, grown(v, grow)]));
/** Where a model goes that the street can begin without. */
const lateIn = { "models.bin": "more.bin", "models-phone.bin": "more-phone.bin" };
const early = { "models.bin": ["hero", "near", "middle", "far"], "models-phone.bin": ["phone", "near", "middle", "far"] };
const lateFiles = { ...early, "models-phone.bin": ["pocket", "beside", "middle", "far"] };
const packs = Object.fromEntries(
  [...Object.keys(early), ...Object.values(lateIn)].map((name) => [name, { models: [], chunks: [], offset: 0 }]),
);
/** Adds a finished model to a pack. Its places count from its own first number. */
function append(name, { head, chunks }, { later, cab, phone = true }) {
  if (!phone && name.includes("phone")) return;
  head.cab = cab;
  const pack = packs[later ? lateIn[name] : name];
  for (const level of head.levels)
    for (const piece of Object.values(level)) {
      if (!piece) continue;
      piece.vertices[0] += pack.offset;
      piece.index[0] += pack.offset;
    }
  pack.models.push(head);
  pack.chunks.push(...chunks);
  pack.offset += chunks.reduce((n, c) => n + c.length, 0);
}
/** Rows of small numbers as steps, first all their low bytes and then all their high ones. */
function store(pack, rows, wide) {
  const count = rows.length / wide,
    out = Buffer.alloc(rows.length * 2);
  for (let k = 0, n = 0; k < wide; k++)
    for (let i = 0; i < count; i++, n++) {
      const step = (rows[i * wide + k] - (i ? rows[(i - 1) * wide + k] : 0)) << 16 >> 16;
      const even = ((step << 1) ^ (step >> 15)) & 0xffff;
      out[n] = even & 255;
      out[n + rows.length] = even >> 8;
    }
  const place = [pack.offset, count];
  pack.chunks.push(out);
  pack.offset += out.length;
  return place;
}
/** Vertices in the order in which the triangles come to them. */
function stored(pack, mesh, open) {
  if (!mesh.index.length) return;
  const index = mesh.index.slice();
  const [order, count] = encoder.reorderMesh(index, true, true);
  const rows = new Int32Array(count * 7);
  for (let i = 0; i < mesh.kinds.length; i++) {
    const n = order[i];
    if (n >= count) continue;
    const [x, y, z] = mesh.normals.subarray(i * 3, i * 3 + 3);
    const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
    let [a, b] = [x / l, z / l];
    // Normals that point down fold over the edges of the square.
    if (y < 0)
      [a, b] = [(1 - Math.abs(b)) * (a < 0 ? -1 : 1), (1 - Math.abs(a)) * (b < 0 ? -1 : 1)];
    rows.set(
      [
        ...mesh.points.subarray(i * 3, i * 3 + 3).map((v) => Math.round(v * 4000)),
        Math.round(a * 500),
        Math.round(b * 500),
        Math.round(open[i] * 60),
        mesh.kinds[i],
      ],
      n * 7,
    );
  }
  return { vertices: store(pack, rows, 7), index: store(pack, index, 1) };
}

/** A finished model as the files of the street hold it now. */
function before(name) {
  const made = {};
  for (const file of Object.keys(early))
    for (const from of [file, lateIn[file]]) {
      const all = published[from];
      const head = all?.models.find((m) => m.name === name && m.levels);
      if (!head) continue;
      const own = { ...head, levels: [] },
        chunks = [];
      let offset = 0;
      const taken = ({ vertices, index }) => {
        const place = ([at, count], wide) => {
          chunks.push(all.bytes.subarray(at, at + count * wide * 2));
          const here = [offset, count];
          offset += count * wide * 2;
          return here;
        };
        return { vertices: place(vertices, 7), index: place(index, 1) };
      };
      own.levels = head.levels.map((level) => Object.fromEntries(Object.entries(level).map(([piece, p]) => [piece, taken(p)])));
      made[file] = { head: own, chunks };
    }
  return made;
}
const published = Object.fromEntries(
  Object.entries(lateIn).flat().flatMap((name) => {
    const file = new URL(`public/cars/${name}`, street);
    if (!existsSync(file)) return [];
    const all = gunzipSync(readFileSync(file)),
      long = all.readUInt32LE(0);
    return [[name, { models: JSON.parse(all.subarray(4, 4 + long)).models, bytes: all.subarray(4 + long) }]];
  }),
);

/** Draws a heavy vehicle at every level, and stores it as the others are. */
function drawn(model) {
  const { grow } = model,
    heavy = heavies[model.name];
  const smaller = (mesh) => ({ ...mesh, points: mesh.points.map((v) => v / grow) });
  const details = { hero: 4, phone: 3, pocket: 3, near: 2, beside: 2, middle: 1, far: 0 };
  const files = model.later ? lateFiles : early;
  const levels = Object.fromEntries(
    [...new Set(Object.values(files).flat())].map((name) => [
      name,
      Object.fromEntries(Object.entries(heavy.draw(details[name])).map(([piece, mesh]) => [piece, smaller(mesh)])),
    ]),
  );
  const hub = heavy.hub.map((v) => v / grow),
    places = heavy.axles.map((v) => v / grow);
  const whole = ({ half, own, inside, wheel, rear }) =>
    joined([
      half,
      copied(half, undefined, true),
      own,
      inside,
      ...[0, 1].flatMap((side) =>
        places.map((x, n) => copied(n && rear.index.length ? rear : wheel, [x, hub[1], side ? -hub[2] : hub[2]], Boolean(side))),
      ),
    ]);
  const all = whole(levels.hero);
  const low = [9, 9, 9],
    high = [-9, -9, -9];
  all.points.forEach((v, i) => {
    low[i % 3] = Math.min(low[i % 3], v);
    high[i % 3] = Math.max(high[i % 3], v);
  });
  const size = [high[0] - low[0], 2 * Math.max(high[2], -low[2]), high[1]];
  const light = shaded(all, (kind) => isClear(kind & 31)),
    wheelLight = shaded(copied(levels.hero.wheel, [0, 0.8, 0])),
    rearLight = levels.hero.rear.index.length ? shaded(copied(levels.hero.rear, [0, 0.8, 0])) : undefined;
  const opens = Object.fromEntries(
    Object.entries(levels).map(([name, l]) => [
      name,
      Object.fromEntries(
        Object.entries(l).map(([piece, mesh]) => {
          if (piece === "wheel" || piece === "rear")
            return [piece, openness(copied(mesh, [0, 0.8, 0]), piece === "rear" ? (rearLight ?? wheelLight) : wheelLight)];
          const painted = (i) => [parts.paint, parts.coat, parts.metal, parts.tape].includes(mesh.kinds[i] & 31);
          return [piece, openness(mesh, light).map((v, i) => (painted(i) ? Math.max(v, 0.62) : v))];
        }),
      ),
    ]),
  );
  const plate = plated(all, model.plate);
  const finished = {};
  for (const [file, names] of Object.entries(files)) {
    const pack = { chunks: [], offset: 0 };
    const head = {
      name: model.name,
      instead: model.instead,
      tint: model.tint,
      lamps: heavy.lamps,
      grow: grow > 1 ? grow : undefined,
      tandem: heavy.tandem,
      size: grown(size, grow),
      hub: heavy.hub,
      axles: heavy.axles.slice(0, 2),
      shape: heavy.shape,
      plate: { points: grown([...plate.points], grow), normal: [...plate.normals.subarray(0, 3)] },
      levels: names.map((name) =>
        Object.fromEntries(Object.entries(levels[name]).map(([piece, mesh]) => [piece, stored(pack, mesh, opens[name][piece])])),
      ),
    };
    finished[file] = { head, chunks: pack.chunks };
  }
  const count = (l) => (l.half.index.length * 2 + l.own.index.length + l.inside.index.length + (l.wheel.index.length + l.rear.index.length) * 2) / 3;
  console.log(model.name, grown(size, grow).map((v) => v.toFixed(2)).join(" x "), Object.entries(levels).map(([name, l]) => `${name} ${count(l)}`).join(", "));
  return finished;
}

for (const model of models) {
  const kept = `${folder}/${model.name}.baked`;
  if (heavies[model.name] && (!only.length || only.includes(model.name))) {
    const finished = drawn(model);
    writeFileSync(kept, serialize(finished));
    for (const [name, made] of Object.entries(finished)) append(name, made, model);
    continue;
  }
  if (only.length && !only.includes(model.name)) {
    if (!existsSync(kept)) {
      for (const [name, made] of Object.entries(before(model.name))) append(name, made, model);
      continue;
    }
    for (const [name, made] of Object.entries(deserialize(readFileSync(kept)))) append(name, made, model);
    continue;
  }
  const finished = {};
  const raw = pieces(model);
  // One that came empty, or with poor wheels, gets those of another.
  const lent = (name) => pieces(models.find((m) => m.name === name));
  if (model.inside) {
    const { from, grow, move } = model.inside;
    const other = lent(from).inside;
    const fitted = { ...other, points: other.points.map((v, i) => v * grow[i % 3] + move[i % 3]) };
    // The frame of its own back door would stand out behind the car.
    raw.inside = some(fitted, (t) =>
      [0, 1, 2].every((k) => {
        const [x, y] = fitted.points.subarray(fitted.index[t * 3 + k] * 3);
        return x > -1.25 || y < 0.9;
      }),
    );
    const body = joined([raw.half, copied(raw.half, undefined, true), raw.own]);
    raw.inside.points = tucked(raw.inside.points, body, (i) => body.kinds[i] === parts.glass);
  }
  if (model.wheel) {
    const { wheel, hub } = lent(model.wheel);
    raw.wheel = { ...wheel, points: wheel.points.map((v) => (v * raw.hub[1]) / hub[1]) };
  }
  told(`${model.name}: ${Object.entries(raw).map(([k, m]) => (m.index ? `${k} ${m.index.length / 3}` : "")).join(" ")}`);
  const dense = {
    ...raw,
    half: simpler(raw.half, 90000, 0.0012),
    own: simpler(raw.own, 30000, 0.0012),
    inside: simpler(raw.inside, 40000, 0.003),
    wheel: simpler(raw.wheel, 30000, 0.0008),
  };
  /** Each piece without what nobody sees, whether through the windows or not. */
  const all = built(dense),
    outside = seen(all);
  const visible = (passes) => {
    const mesh = all,
      through = passes ? seen(mesh, passes) : outside;
    // The inner side of a panel lies so close to the outer one that it would come through it.
    const yes = through.map((yes, t) => (mesh.kinds[mesh.index[t * 3]] === parts.paint ? outside[t] : yes));
    const [half, other, own, inside, ...wheels] = mesh.starts;
    return {
      ...dense,
      half: some(dense.half, (t) => yes[half + t] || yes[other + t]),
      own: some(dense.own, (t) => yes[own + t]),
      inside: some(dense.inside, (t) => yes[inside + t]),
      wheel: some(dense.wheel, (t) => wheels.some((w) => yes[w + t])),
    };
  };
  told("made lighter");
  const open = visible(isClear),
    shut = visible();
  told("seen from all around");
  const occluder = built({ ...open, inside: open.inside });
  const bounds = { high: 0, wide: 0 };
  for (let i = 0; i < occluder.kinds.length; i++) {
    if (occluder.kinds[i] === parts.taxi) continue;
    bounds.high = Math.max(bounds.high, occluder.points[i * 3 + 1]);
    bounds.wide = Math.max(bounds.wide, Math.abs(occluder.points[i * 3 + 2]));
  }
  const light = shaded(occluder),
    wheelLight = shaded(copied(dense.wheel, [0, 0.8, 0]));
  told("lit");
  const outer = built(dense);
  // Not from below, where a model has no floor.
  const views = around(90, 0, 1).map((way) => {
    const size = 900,
      owner = new Int32Array(size * size);
    return { ...pictured(outer, way, 145, size, owner), owner };
  });
  const seenAs = { [parts.lens]: parts.lamp, [parts.bulb]: parts.red, [parts.inside]: parts.trim, [parts.mirror]: parts.gloss };
  const skin = meshOf(
    skinOf(outer, views, [model.length, bounds.high, bounds.wide * 2], 0.02, 0.15),
    (kind) => (isWheel(kind) ? parts.trim : (seenAs[kind] ?? kind)),
  );
  // Behind each wheel its arch is black.
  skin.points.forEach((z, i) => {
    if (i % 3 === 2 && skin.wheel[(i / 3) | 0]) skin.points[i] = Math.min(z, raw.hub[2] - 0.06);
  });
  told(`skin of ${skin.index.length / 3}`);
  const plate = plated(built(shut), model.plate);
  const withLamp = (own) => (model.lamp ? joined([own, roofLamp(model.lamp)]) : own);
  const sides = { hero: 56, phone: 32, near: 16, pocket: 24, beside: 14 };
  // What reaches as far as the tread belongs to no rim.
  const { points: spokes, index: ends } = open.wheel;
  const metal = some(
    open.wheel,
    (t, kind) =>
      kind !== parts.tyre &&
      [0, 1, 2].every((k) => {
        const i = ends[t * 3 + k] * 3;
        return Math.hypot(spokes[i], spokes[i + 1]) < raw.hub[1] * 0.86;
      }),
  );
  const wheelOf = (name, budget, error) => {
    const tyre = tyreOf(dense.wheel, raw.hub[1], sides[name]);
    return joined([simpler(metal, budget - tyre.index.length / 3, error, name !== "hero"), tyre]);
  };
  // Grilles and other small black things would take their triangles from the panels.
  const shell = (mesh, budget, error, rough) => {
    if (!mesh.index.length) return mesh;
    if (rough) return settled(simpler(mesh, budget, error, rough));
    const small = some(mesh, (_, kind) => !panels.includes(kind)),
      large = some(mesh, (_, kind) => panels.includes(kind));
    const share = large.index.length ? 0.3 : 1;
    const trim = simpler(small, budget * share, error * 1.5, false, 9, ["Permissive", "Prune"]);
    const body = simpler(large, Math.max(budget * 0.6, budget - trim.index.length / 3), error, false, 3);
    return joined([error < 0.03 ? body : settled(body), trim]);
  };
  const level = (name) => {
    const [half, own, inside, wheel] = (model.coarse ? coarse : budgets)[name];
    const rough = name === "far" || name === "middle",
      from = rough && model.coarse
        ? { ...shut, half: cleared(shut.half, 0.3 / model.grow), own: cleared(shut.own, 0.3 / model.grow), inside: some(shut.inside, () => false) }
        : rough ? { ...shut, half: skin, own: some(shut.own, () => false), inside: some(shut.inside, () => false) } : open,
      error = { hero: 0.006, phone: 0.012, near: 0.03, pocket: 0.012, beside: 0.03, middle: 0.03, far: 0.06 }[name];
    return {
      ...from,
      half: shell(from.half, half, error, rough),
      // One whose sides differ everywhere has the room of both halves.
      own: withLamp(shell(from.own, from.half.index.length ? own : half * 2 + own, error, rough)),
      inside: simpler(from.inside, inside, error * 3, true, 14),
      wheel: rough ? plainWheel(dense.wheel, raw.hub[1], wheel) : wheelOf(name, wheel, error),
    };
  };
  const files = model.later ? lateFiles : early;
  const levels = Object.fromEntries([...new Set(Object.values(files).flat())].map((name) => [name, level(name)]));
  const shape = blocks(built(shut), model.length, model.box);
  for (const [file, names] of Object.entries(files)) {
    const pack = { chunks: [], offset: 0 };
    const head = {
      name: model.name,
      instead: model.instead,
      cladding: model.cladding,
      finest: model.finest,
      tint: model.tint,
      grow: model.grow > 1 ? model.grow : undefined,
      tandem: model.tandem && model.tandem * model.grow,
      size: grown([model.length, bounds.wide * 2, bounds.high], model.grow),
      hub: grown(raw.hub, model.grow),
      axles: grown(raw.axles, model.grow),
      shape: grown(shape, model.grow),
      plate: { points: grown([...plate.points], model.grow), normal: [...plate.normals.subarray(0, 3)] },
      levels: names.map((name) => {
        const l = levels[name];
        l.open ??= Object.fromEntries(
          ["half", "own", "inside"].map((piece) => [piece, openness(l[piece], light)]),
        );
        // A dark corner would shade the whole of a large face.
        if (model.coarse)
          for (const piece of ["half", "own"])
            l.open[piece] = l.open[piece].map((v, i) =>
              l[piece].kinds[i] === parts.paint || l[piece].kinds[i] === parts.coat ? Math.max(v, 0.75) : v,
            );
        l.open.wheel ??= openness(copied(l.wheel, [0, 0.8, 0]), wheelLight);
        return Object.fromEntries(
          ["half", "own", "inside", "wheel"].map((piece) => [piece, stored(pack, l[piece], l.open[piece])]),
        );
      }),
    };
    finished[file] = { head, chunks: pack.chunks };
  }
  writeFileSync(kept, serialize(finished));
  for (const [name, made] of Object.entries(finished)) append(name, made, model);
  const count = (l) =>
    (l.half.index.length * 2 + l.own.index.length + l.inside.index.length + l.wheel.index.length * 4) / 3;
  console.log(
    model.name,
    `${built(raw).index.length / 3} triangles;`,
    Object.entries(levels)
      .map(([name, l]) => `${name} ${count(l)} (${["half", "own", "inside", "wheel"].map((p) => l[p].index.length / 3).join(" ")})`)
      .join(", "),
    [bounds.wide * 2, bounds.high, ...raw.hub, ...raw.axles].map((v) => v.toFixed(2)).join(" "),
  );
}
const out = new URL("public/cars/", street);
mkdirSync(out, { recursive: true });
const filed = ({ models, chunks }) => {
  const text = Buffer.from(JSON.stringify({ models }));
  const front = Buffer.alloc(4 + Math.ceil(text.length / 4) * 4, 32);
  front.writeUInt32LE(front.length - 4);
  text.copy(front, 4);
  return Buffer.concat([front, ...chunks]);
};
for (const [name, more] of Object.entries(lateIn)) {
  const late = Uint8Array.from(filed(packs[more])).buffer;
  // The street knows from the start how large they are and how much room they need.
  carModels(late).forEach(({ rooms }, n) => {
    const { levels: _, plate: _plate, ...head } = packs[more].models[n];
    packs[name].models.push({ ...head, rooms });
  });
}
for (const [name, pack] of Object.entries(packs)) {
  const packed = gzipSync(filed(pack), { level: 9 });
  writeFileSync(new URL(name, out), packed);
  console.log(name, Math.round(packed.length / 1024), "KB");
}
