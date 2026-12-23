import * as T from "three";
import { height, type District } from "./geo";
import { ageOf, leafColors, profile, trunkRadius, type Forest } from "./forest";
import { growPlant, stature, type Age, type Form, type Leaf, type Plant } from "./growth";
import { leafMaterial, leafSheet, shared, sprigMaterial, woodMaterial } from "./leafage";
import { parkFurniture } from "./model";
import { capacity, portraits, type Portraits } from "./portraits";
import type { Season } from "./seasons";
import { pavementHeight, sidewalkRise } from "./slabs";

/** Every model: habit, age and how many different plants of it exist. */
export const nursery: [Form, Age, number][] = [
  ["silver", "grown", 1],
  ["silver", "great", 2],
  ["norway", "young", 1],
  ["norway", "grown", 2],
  ["norway", "great", 1],
  ["locust", "young", 1],
  ["locust", "grown", 2],
  ["locust", "great", 1],
  ["ash", "young", 1],
  ["ash", "grown", 2],
  ["ash", "great", 1],
  ["linden", "young", 1],
  ["linden", "grown", 1],
  ["linden", "great", 1],
  ["elm", "grown", 1],
  ["elm", "great", 1],
  ["oak", "grown", 1],
  ["oak", "great", 1],
  ["column", "young", 1],
  ["column", "grown", 1],
  ["ornamental", "grown", 1],
  ["ginkgo", "grown", 1],
  ["spruce", "young", 1],
  ["spruce", "grown", 2],
  ["pine", "grown", 1],
  ["pine", "great", 1],
  ["larch", "grown", 1],
  ["shrub", "young", 2],
  ["hedge", "young", 1],
];
// Habits without a model of an age borrow another's.
const stand: Partial<Record<string, [Form, Age]>> = {
  "silver young": ["ash", "young"],
  "elm young": ["ash", "young"],
  "oak young": ["norway", "young"],
  "ornamental young": ["linden", "young"],
  "ginkgo young": ["linden", "young"],
  "pine young": ["pine", "grown"],
  "larch young": ["larch", "grown"],
  "column great": ["column", "grown"],
  "ornamental great": ["linden", "great"],
  "ginkgo great": ["ginkgo", "grown"],
  "spruce great": ["spruce", "grown"],
  "larch great": ["larch", "grown"],
};
export function modelOf(form: Form, age: Age, index: number) {
  const [f, a] = nursery.some(([f, a]) => f === form && a === age)
    ? [form, age]
    : stand[`${form} ${age}`]!;
  let first = 0;
  for (const [g, b, count] of nursery) {
    if (g === f && b === a) return first + (index % count);
    first += count;
  }
  throw Error(`No model of ${form} ${age}`);
}
export const modelCount = nursery.reduce((n, [, , count]) => n + count, 0);
if (modelCount > capacity) throw Error("Too many plants for the album");

const stride = 17;
// Where each part of an instance starts in its numbers.
const fields: [string, number, number][] = [
  ["place", 4, 0],
  ["build", 4, 4],
  ["tintA", 3, 8],
  ["tintB", 3, 11],
  ["bark", 3, 14],
];
function instances(shape: T.BufferGeometry, buffer: T.InstancedInterleavedBuffer) {
  const g = new T.InstancedBufferGeometry();
  g.index = shape.index;
  for (const [name, value] of Object.entries(shape.attributes)) g.setAttribute(name, value);
  for (const [name, size, offset] of fields)
    g.setAttribute(name, new T.InterleavedBufferAttribute(buffer, size, offset));
  g.instanceCount = 0;
  return g;
}

type Planting = {
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
  trunk: number;
  model: number;
  tints: (season: Season) => [T.Color, T.Color];
  bark: T.Color;
};
/** Everything that grows on public ground, in three versions by distance. */
export function gardens(
  data: District,
  forest: Forest,
  bark?: T.Texture,
  hedges: [number, number, number][] = [],
  canPlant?: (x: number, z: number) => boolean,
  stage?: { render: T.WebGLRenderer; phone: boolean; changed: () => void; signal: AbortSignal },
) {
  const result = new T.Group();
  const phone = Boolean(stage?.phone);
  shared.near.value.set(...((phone ? [2.6, 3] : [6, 6.6]) as [number, number]));
  shared.middle.value.set(...((phone ? [12, 13.5] : [25, 28]) as [number, number]));
  const kinds = forest.species.map(([latin]) => profile(latin));
  const plants: Planting[] = data.trees.map(([x, z], i) => {
    const [species, diameter, , , tall, wide] = forest.records[i];
    const kind = kinds[species];
    return {
      x,
      y: height(data.heights, x, z),
      z,
      radius: wide * 1.04,
      height: tall,
      trunk: trunkRadius(diameter),
      model: modelOf(kind.form, ageOf(wide, tall), i),
      tints: (season) => leafColors(kind, i, season),
      bark: new T.Color(kind.bark).offsetHSL(0, 0.02, -0.07 + 0.04 * Math.sin(i * 7)),
    };
  });
  const greens = ["#56713a", "#456033", "#6c7f41", "#4f6a45", "#3f5a2e", "#5c6f33"];
  const flowers = ["#d9b9cb", "#b85a66", "#d99b34", "#9a86c6", "#e9e2c4"];
  const stems = new T.Color("#5b4a3b");
  const low = (
    x: number,
    y: number,
    z: number,
    radius: number,
    tall: number,
    model: number,
    n: number,
    bloom?: string,
  ): Planting => ({
    x,
    y,
    z,
    radius,
    height: tall,
    trunk: 0.013,
    model,
    bark: stems,
    tints(season) {
      const first = new T.Color(greens[n % greens.length]).offsetHSL(
        0,
        0,
        0.03 * Math.sin(n * 5.3),
      );
      if (season === "spring") first.offsetHSL(-0.01, 0.05, 0.08);
      if (season === "autumn")
        first.lerp(new T.Color(["#a8472a", "#b98f3a", "#6f6a35"][n % 3]), 0.65);
      const second =
        bloom && (season === "spring" || season === "summer")
          ? first.clone().lerp(new T.Color(bloom), 0.75)
          : first.clone().offsetHSL(-0.01, 0.02, 0.05);
      return [first, second];
    },
  });
  forest.beds.forEach(([x, z, angle, w], i) => {
    const n = Math.ceil(w / 0.55);
    for (let j = 0; j < n; j++) {
      const wobble = Math.sin(i * 3.7 + j * 9.1);
      const u = ((j + 0.5 + wobble * 0.25) / n - 0.5) * w,
        a = x + Math.cos(angle) * u - Math.sin(angle) * wobble * 0.12,
        b = z + Math.sin(angle) * u + Math.cos(angle) * wobble * 0.12;
      if (canPlant && !canPlant(a, b)) continue;
      const tall = 0.42 + (i % 7) * 0.09 + 0.14 * Math.cos(j * 3 + i);
      plants.push(
        low(
          a,
          height(data.heights, a, b),
          b,
          0.34 + 0.09 * Math.sin(i + j * 2),
          tall,
          modelOf("shrub", "young", i + j),
          i * 3 + (j % 2),
          i % 3 === 1 ? flowers[(i * 17) % 5] : undefined,
        ),
      );
    }
  });
  let frontage: T.Group | undefined;
  if (hedges.length) {
    frontage = new T.Group();
    const soil = new T.InstancedMesh(
      new T.SphereGeometry(1, 10, 6),
      new T.MeshLambertMaterial({ color: "#3f3126" }),
      hedges.length,
    );
    const roots = new T.InstancedMesh(
      new T.CylinderGeometry(0.4, 1, 1, 5),
      new T.MeshLambertMaterial({ color: "#4a3a2c" }),
      hedges.length,
    );
    const m = new T.Matrix4(),
      size = new T.Vector3();
    hedges.forEach(([x, z, h], i) => {
      const y = pavementHeight(data.heights, x, z) + sidewalkRise;
      m.makeRotationY(i * 2.4).scale(size.set(0.32, 0.068, 0.31)).setPosition(x, y - 0.031, z);
      soil.setMatrixAt(i, m);
      m.makeScale(0.02, h * 0.5, 0.02).setPosition(x, y + h * 0.2, z);
      roots.setMatrixAt(i, m);
      plants.push(low(x, y, z, 0.37, h * 1.08, modelOf("hedge", "young", 0), Math.floor(i / 40) * 5 + 1));
    });
    soil.name = "soil";
    roots.name = "stems";
    soil.receiveShadow = roots.receiveShadow = true;
    frontage.add(soil, roots);
    result.add(frontage);
  }

  // The numbers of every plant, in one table that the pictures read directly.
  const table = new Float32Array(plants.length * stride);
  const pages = new Float32Array(plants.length * 2);
  const members: number[][] = Array.from({ length: modelCount }, () => []);
  plants.forEach((p, i) => {
    const [form, age] = specimens[p.model];
    const [R, H] = stature(form, age);
    // Sprays grow with the tree, but never by half.
    const leaf = T.MathUtils.clamp(Math.cbrt((p.radius / R) ** 2 * (p.height / H)), 0.6, 1.45);
    table.set([p.x, p.y, p.z, (i * 2.39996) % 6.2831853], i * stride);
    table.set([p.radius, p.height, leaf, p.trunk], i * stride + 4);
    table.set(p.bark.toArray(), i * stride + 14);
    pages.set([p.model % 7, Math.floor(p.model / 7)], i * 2);
    members[p.model].push(i);
  });
  const all = new T.InstancedInterleavedBuffer(table, stride);

  const materials: T.Material[] = [];
  const keep = <M extends T.Material>(m: M) => (materials.push(m), m);
  const painted = typeof document !== "undefined" && Boolean(bark);
  const sheets = new Map<Leaf | "twigs", T.Texture>();
  const sheet = (leaf: Leaf | "twigs") => {
    if (!painted) return null;
    if (!sheets.has(leaf)) sheets.set(leaf, leafSheet(leaf, phone ? 512 : 1024));
    return sheets.get(leaf)!;
  };
  type Version = { mesh: T.Mesh<T.InstancedBufferGeometry, T.MeshLambertMaterial>; leaf?: Leaf };
  type Batch = { data: Float32Array; buffer: T.InstancedInterleavedBuffer; versions: Version[]; count: number };
  const batches: { near: Batch; middle: Batch }[] = [];
  const close = new T.Group();
  close.name = "close";
  result.add(close);
  const models: Plant[] = [];
  const timber = (["near", "middle"] as const).map((level) => keep(woodMaterial(bark ?? null, level)));
  const foliage = new Map<string, T.MeshLambertMaterial>();
  function leaves(leaf: Leaf, level: "near" | "middle") {
    const key = leaf + level;
    if (!foliage.has(key)) foliage.set(key, keep(leafMaterial(sheet(leaf), level)));
    return foliage.get(key)!;
  }
  const wintry = new Map<string, T.MeshLambertMaterial>();
  function bare(level: "near" | "middle") {
    if (!wintry.has(level)) wintry.set(level, keep(leafMaterial(sheet("twigs"), level)));
    return wintry.get(level)!;
  }
  function plant(n: number) {
    const model = (models[n] = growPlant(...specimens[n]));
    const room = members[n].length;
    const made = (["near", "middle"] as const).map((level, k): Batch => {
      const data = new Float32Array(room * stride);
      const buffer = new T.InstancedInterleavedBuffer(data, stride);
      buffer.setUsage(T.DynamicDrawUsage);
      const versions = (["leaves", "wood"] as const).map((part): Version => {
        const mesh = new T.Mesh(
          instances(model[level][part], buffer),
          part === "wood" ? timber[k] : leaves(model.leaf, level),
        );
        mesh.name = `${part} ${level}`;
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        mesh.visible = false;
        close.add(mesh);
        return { mesh, leaf: part === "leaves" ? model.leaf : undefined };
      });
      return { data, buffer, versions, count: 0 };
    });
    batches[n] = { near: made[0], middle: made[1] };
  }

  let season: Season = "summer",
    album: Portraits | undefined,
    pictured: boolean | undefined,
    ready = false;
  const evergreen = (n: number) => ["spruce", "pine"].includes(specimens[n][0]);
  const twigShare = 0.4;
  function dress() {
    const winter = season === "winter";
    batches.forEach(({ near, middle }, n) => {
      for (const [level, batch] of [
        ["near", near],
        ["middle", middle],
      ] as const)
        for (const { mesh, leaf } of batch.versions) {
          if (!leaf) continue;
          const naked = winter && !evergreen(n);
          mesh.material = naked ? bare(level) : leaves(leaf, level);
          mesh.geometry.setDrawRange(
            0,
            naked ? Math.floor((mesh.geometry.index!.count * twigShare) / 6) * 6 : Infinity,
          );
        }
    });
    if (album && ready && pictured !== winter) {
      pictured = winter;
      album.bare = winter;
      album.shoot(models, (p) => {
        const naked = winter && !["spruce", "pine"].includes(p.form);
        return { map: sheet(naked ? "twigs" : p.leaf)!, share: naked ? twigShare : 1 };
      });
    }
  }
  let seen = "";
  function setSeason(next: Season) {
    season = next;
    shared.snow.value = season === "winter" ? 1 : 0;
    plants.forEach((p, i) => {
      const [a, b] = p.tints(season);
      a.toArray(table, i * stride + 8);
      b.toArray(table, i * stride + 11);
    });
    all.needsUpdate = true;
    dress();
    seen = "";
  }

  const frustum = new T.Frustum(),
    matrix = new T.Matrix4(),
    ball = new T.Sphere();
  /** Chooses the version of every plant for this view. */
  function look(camera: T.PerspectiveCamera) {
    if (!ready) return;
    camera.updateMatrixWorld();
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const key = matrix.elements.join();
    if (key === seen) return;
    seen = key;
    frustum.setFromProjectionMatrix(matrix);
    const eye = camera.position;
    for (const { near, middle } of batches) near.count = middle.count = 0;
    const furthest = shared.middle.value.y,
      nearest = shared.near.value;
    plants.forEach((p, i) => {
      const reach = 1.2 + 0.8 * Math.max(p.radius, p.height * 0.4);
      const [dx, dz] = [p.x - eye.x, p.z - eye.z];
      const limit = furthest * reach;
      if (dx > limit || dx < -limit || dz > limit || dz < -limit) return;
      const far = Math.hypot(dx, p.y + p.height * 0.5 - eye.y, dz) / reach;
      if (far > furthest) return;
      ball.center.set(p.x, p.y + p.height * 0.5, p.z);
      ball.radius = Math.max(p.radius, p.height * 0.5) * 1.3;
      if (!frustum.intersectsSphere(ball)) return;
      const { near, middle } = batches[p.model];
      const row = table.subarray(i * stride, (i + 1) * stride);
      if (far < nearest.y) near.data.set(row, near.count++ * stride);
      if (far > nearest.x) middle.data.set(row, middle.count++ * stride);
    });
    for (const { near, middle } of batches)
      for (const batch of [near, middle]) {
        if (batch.count) {
          batch.buffer.clearUpdateRanges();
          batch.buffer.addUpdateRange(0, batch.count * stride);
          batch.buffer.needsUpdate = true;
        }
        for (const { mesh } of batch.versions) {
          mesh.visible = batch.count > 0;
          mesh.geometry.instanceCount = batch.count;
        }
      }
  }

  function hang(pictures: Portraits) {
    const square = new T.BufferGeometry();
    square.setAttribute("position", new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    square.setIndex([0, 1, 2, 0, 2, 3]);
    const page = new T.InstancedBufferAttribute(pages, 2);
    const [distant, shade] = [0, 1].map(() => {
      const g = instances(square, all);
      g.setAttribute("page", page);
      g.instanceCount = plants.length;
      return g;
    });
    const pictureMesh = new T.Mesh(distant, pictures.material);
    pictureMesh.name = "distant";
    pictureMesh.frustumCulled = false;
    pictureMesh.receiveShadow = true;
    // One flat picture of each plant, turned to the sun, throws its shadow. It is never seen itself.
    const caster = new T.Mesh(shade, new T.MeshBasicMaterial({ side: T.DoubleSide, colorWrite: false, depthWrite: false }));
    materials.push(caster.material);
    caster.name = "shade";
    caster.frustumCulled = false;
    caster.castShadow = true;
    caster.customDepthMaterial = pictures.shade;
    caster.onBeforeRender = () => void (shade.instanceCount = 0);
    caster.onBeforeShadow = () => void (shade.instanceCount = plants.length);
    result.add(pictureMesh, caster);
  }

  const small = growPlant("shrub", "young", 3).middle.leaves;
  const sprigs = sprig(small);
  const sprigLeaves = keep(sprigMaterial(sheet("small")));
  async function grow() {
    if (!stage) return;
    const { render, changed, signal } = stage;
    let since = performance.now();
    for (let n = 0; n < modelCount; n++) {
      if (performance.now() - since > 14) {
        await new Promise((next) => setTimeout(next));
        since = performance.now();
      }
      if (signal.aborted) return;
      plant(n);
      sheet(models[n].leaf);
    }
    await new Promise((next) => setTimeout(next));
    if (signal.aborted) return;
    album = portraits(render, phone);
    hang(album);
    ready = true;
    dress();
    changed();
  }
  if (stage) grow().catch((error) => console.error("Trees unavailable", error));
  else for (let n = 0; n < modelCount; n++) plant(n);
  if (!stage) ready = true;

  const furniture = parkFurniture(data);
  furniture.castShadow = furniture.receiveShadow = true;
  result.add(furniture);
  setSeason("summer");
  return Object.assign(result, {
    setSeason,
    look,
    frontage,
    plants: plants.length,
    shrub: { shape: sprigs, leaves: sprigLeaves },
    dispose() {
      album?.dispose();
      for (const map of sheets.values()) map.dispose();
      for (const m of materials) m.dispose();
      for (const { near, middle } of models)
        for (const g of [near.leaves, near.wood, middle.leaves, middle.wood]) g.dispose();
    },
  });
}
const specimens = nursery.flatMap(([form, age, count]) =>
  Array.from({ length: count }, (_, i): [Form, Age, number] => [form, age, i + 1]),
);

/** A shrub in the box that a front gives its plants: one unit wide, from 0.31 to 1 in height. */
function sprig(shape: T.BufferGeometry) {
  const g = shape.clone();
  const { position, reach } = g.attributes;
  const [R, H] = stature("shrub", "young");
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [0, 1, 2].map((k) => position.getComponent(i, k) + reach.getComponent(i, k) / [R, H, R][k]);
    position.setXYZ(i, x, 0.31 + Math.max(0, y) * 0.69, z);
  }
  g.deleteAttribute("reach");
  g.setAttribute("normal", new T.Float32BufferAttribute(new Float32Array(position.count * 3).fill(0.577), 3));
  return g;
}
