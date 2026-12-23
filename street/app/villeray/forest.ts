import type { Season } from "./seasons";
import * as T from "three";
import type { District } from "./geo";

export type Forest = {
  species: [string, string][];
  records: [number, number, number, number, number, number, number][];
  beds: [number, number, number, number][];
};

export function treeInfo(forest: Forest, index: number) {
  const [species, diameter, year, planted, height, radius, canopy] =
    forest.records[index];
  const [latin, name] = forest.species[species];
  return {
    latin,
    name,
    diameter,
    year,
    planted,
    height,
    radius,
    canopy,
    index,
  };
}

type Shape = "broad" | "airy" | "spire";
type Leaf =
  "needle" | "compound" | "oval" | "maple" | "oak" | "heart" | "fan" | "fine";

// Heights and radii come from the district inventory. These are normalized
// artistic controls for the distribution of branches inside that envelope.
function habit(
  shape: Shape,
  leaf: Leaf,
  base: number,
  flare: number,
  density: number,
  bark: string,
  spring: string,
  color: string,
  autumn: string,
  evergreen = false,
) {
  return {
    shape,
    leaf,
    base,
    flare,
    density,
    bark,
    spring,
    color,
    autumn,
    evergreen,
  };
}
// prettier-ignore
const types: Record<string, ReturnType<typeof habit>> = {
  // Crown base, outward flare, number of sprays, bark and three leaf colours.
  "Acer platanoides": habit("broad", "maple", 0.36, -0.14, 160, "#968473", "#b4cf55", "#658737", "#f4b331"),
  "Acer saccharinum": habit("broad", "maple", 0.405, 0.47, 139, "#baaa9e", "#bdda87", "#91af67", "#e2b851"),
  "Gleditsia triacanthos": habit("airy", "fine", 0.48, 0.61, 116, "#887564", "#c2d859", "#a3bc50", "#f8c936"),
  "Fraxinus pennsylvanica": habit("airy", "compound", 0.43, 0.31, 131, "#ac9887", "#bdd872", "#7f9e47", "#e9be45"),
  "Gymnocladus dioicus": habit("airy", "compound", 0.51, 0.42, 94, "#8e7766", "#c6ce7d", "#8fa857", "#e4a343"),
  "Tilia cordata": habit("broad", "heart", 0.33, -0.59, 159, "#967f70", "#bcd85d", "#799739", "#ebb73e"),
  "Acer x freemanii": habit("broad", "maple", 0.385, -0.28, 151, "#afa191", "#afc669", "#769039", "#e64b22"),
  "Picea pungens": habit("spire", "needle", 0.15, -0.97, 156, "#927a67", "#7aa99b", "#628e92", "#63898c", true),
  "Ulmus pumila": habit("airy", "oval", 0.435, 0.22, 126, "#96826f", "#b9d575", "#89a353", "#d3ac46"),
  "Celtis occidentalis": habit("airy", "oval", 0.455, 0.44, 134, "#b6a592", "#bed879", "#89a04b", "#e8b532"),
  "Pinus nigra": habit("spire", "needle", 0.36, -0.44, 136, "#826b5b", "#629157", "#416a49", "#44694c", true),
  "Ginkgo biloba": habit("airy", "fan", 0.31, -0.72, 110, "#9e8d78", "#bed961", "#98ac47", "#ffd42b"),
  "Ulmus americana": habit("airy", "oval", 0.49, 0.98, 142, "#8d7b66", "#accc68", "#759149", "#dba442"),
  "Catalpa speciosa": habit("broad", "heart", 0.46, 0.17, 114, "#937b67", "#c2d67d", "#89a64d", "#caa546"),
  "Syringa reticulata": habit("broad", "heart", 0.365, 0.15, 130, "#956e5b", "#acd270", "#62883b", "#c59f4d"),
  "Quercus macrocarpa": habit("broad", "oak", 0.41, 0.23, 156, "#8d7863", "#b3c975", "#698344", "#b97938"),
  "Quercus rubra": habit("broad", "oak", 0.4, 0.07, 148, "#a39486", "#bcbe65", "#678c40", "#b64128"),
  "Acer miyabei": habit("broad", "maple", 0.35, -0.06, 145, "#a28771", "#bacc6b", "#7d993c", "#f1bd43"),
  "Larix laricina": habit("spire", "needle", 0.23, -0.89, 115, "#925d46", "#bcdf6c", "#86ae5b", "#ebaa31"),
  "Ulmus x hollandica": habit("airy", "oval", 0.395, 0.72, 140, "#876e5c", "#aecb73", "#799648", "#e4ae36"),
  "Acer saccharum": habit("broad", "maple", 0.34, -0.32, 158, "#a29080", "#acc65e", "#66863e", "#ee7021"),
  "Picea glauca": habit("spire", "needle", 0.19, -0.82, 147, "#986c51", "#7aab79", "#49765d", "#47765b", true),
};
const broad = habit(
  "broad",
  "oval",
  0.4,
  0,
  154,
  "#ac9280",
  "#b1cf73",
  "#678d3e",
  "#d68f39",
);
const airy = habit(
  "airy",
  "compound",
  0.48,
  0.5,
  108,
  "#ac9280",
  "#badd78",
  "#83a74c",
  "#dfae49",
);
const spruce = habit(
  "spire",
  "needle",
  0.22,
  -1,
  148,
  "#96816e",
  "#649364",
  "#44755a",
  "#477357",
  true,
);
export function profile(latin: string) {
  const key = latin.match(/^([A-Z][a-z]+ (?:x )?[a-z]{2,})(?: |$)/)?.[1] ?? "";
  const species = types[key] ? key : undefined;
  const tree =
    types[key] ??
    (/^Larix/.test(latin)
      ? types["Larix laricina"]
      : /^(Picea|Pinus|Thuja|Abies|Tsuga|Juniperus)/.test(latin)
        ? spruce
        : /^(Gymnocladus|Gleditsia|Fraxinus|Robinia|Ulmus|Celtis|Juglans)/.test(
              latin,
            )
          ? airy
          : broad);
  const purple =
    /Crimson King|Schubert|Royal Red|Thundercloud|Royalty|Royal Raindrops/.test(
      latin,
    );
  const upright =
    /Columnar|Pyramidalis|Fastigiata|Princeton Sentry|Goldspire|Colonnade|Crimson Spire/.test(
      latin,
    );
  const bloom = /^(Malus|Prunus|Magnolia)/.test(latin);
  return {
    ...tree,
    species,
    form:
      (species ?? (tree === types["Larix laricina"] ? "larch" : tree.shape)) +
      (upright ? " upright" : ""),
    upright,
    bark: latin.startsWith("Betula") ? "#f2e8d1" : tree.bark,
    color: purple ? "#955254" : tree.color,
    spring: bloom ? "#f4cccb" : purple ? "#b0645b" : tree.spring,
    autumn: purple ? "#994535" : tree.autumn,
  };
}
export type BotanicalProfile = ReturnType<typeof profile>;
export function leafColor(
  tree: BotanicalProfile,
  index: number,
  season: Season,
) {
  const color =
    season === "summer" || season === "winter" ? tree.color : tree[season];
  return new T.Color(color).offsetHSL(
    (season === "autumn" && !tree.evergreen ? 0.036 : 0.015) *
      Math.sin(index * 12),
    0.04 * Math.cos(index * 14),
    0.046 * Math.cos(index),
  );
}
export function trunkScale(h: number, diameter: number) {
  const length = Math.max(1.75, h * 0.65);
  return { length, radius: diameter / 200 / (1 - (0.6 * 1.4) / length) };
}

export function pickTree(
  points: District["trees"],
  forest: Forest,
  ray: T.Ray,
  ground: (x: number, z: number) => number,
  limit: number,
) {
  let best: number | undefined;
  const p = new T.Vector3(),
    top = new T.Vector3(),
    hit = new T.Vector3(),
    sphere = new T.Sphere();
  for (let i = 0; i < points.length; i++) {
    const [x, z] = points[i];
    if (Math.abs(x - ray.origin.x) > 200 || Math.abs(z - ray.origin.z) > 200)
      continue;
    const [, dbh, , , h, r] = forest.records[i];
    const y = ground(x, z);
    p.set(x, y, z);
    top.set(x, y + h * 0.63, z);
    const trunk =
      ray.distanceSqToSegment(p, top, hit) < (0.09 + dbh * 0.005) ** 2;
    sphere.center.set(x, y + h * 0.69, z);
    sphere.radius = Math.min(0.25 * h, 0.78 * r);
    if (!trunk && !ray.intersectSphere(sphere, hit)) continue;
    const distance = ray.origin.distanceTo(hit);
    if (distance < limit) {
      limit = distance;
      best = i;
    }
  }
  return best;
}

function sequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// A spray has its own forked twigs. Alpha testing leaves gaps between individual leaves.
export function spray(leaf: Leaf) {
  const needles = leaf === "needle";
  const outlines: Partial<Record<Leaf, string>> = {
    fan: "M0 0 Q-.35 -1.1 -1.2 -1.55 Q-.9 -2.15 -.09 -2 L0 -1.65 L.1 -2 Q.9 -2.15 1.2 -1.55 Q.35 -1.1 0 0",
    heart: "M0 0 C-1 .43 -1.59 -.64 0 -2.25 C1.59 -.64 1 .43 0 0",
    maple:
      "M0 0 L-.65 .02 -.51 -.33 -1.25 -.95 -.72 -.93 -.8 -1.51 -.31 -1.21 0 -2.18 .31 -1.21 .8 -1.51 .72 -.93 1.25 -.95 .51 -.33 .65 .02 Z",
    oak: "M0 0 Q-1 -.3 -.33 -.55 Q-1.26 -1 -.39 -1.09 Q-1.03 -1.67 -.27 -1.5 Q0 -2.78 .27 -1.5 Q1.03 -1.67 .39 -1.09 Q1.26 -1 .33 -.55 Q1 -.3 0 0",
  };
  const outline = outlines[leaf] ? new Path2D(outlines[leaf]) : null;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d")!,
    rand = sequence(451);
  function twig(
    x: number,
    y: number,
    a: number,
    length: number,
    level: number,
  ) {
    const dx = Math.sin(a) * length,
      dy = -Math.cos(a) * length;
    ctx.strokeStyle = "#665946";
    ctx.lineWidth = level * 1.7 + 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y + dy);
    ctx.stroke();
    const n = level
      ? level === 2
        ? 7
        : 5
      : needles
        ? 33
        : leaf === "fine"
          ? 22
          : leaf === "compound"
            ? 15
            : 12;
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1,
        t = (i + 1) / n;
      const angle = a + side * (0.32 + rand() * 0.88);
      const u = x + t * dx,
        v = y + t * dy;
      if (level)
        twig(
          u,
          v,
          angle,
          length * (0.48 + rand() * 0.25) * (1.15 - 0.44 * t),
          level - 1,
        );
      else {
        const shade = Math.floor(66 + rand() * 186);
        ctx.fillStyle =
          "rgb(" + shade + "," + shade + "," + Math.round(shade * 0.93) + ")";
        const r =
          (5 + rand() * 8) *
          (leaf === "fine"
            ? 0.67
            : leaf === "compound"
              ? 0.9
              : leaf === "heart"
                ? 1.12
                : 1);
        if (outline) {
          ctx.save();
          ctx.translate(u, v);
          ctx.rotate(angle);
          ctx.scale(r * (0.49 + rand() * 0.49), r);
          ctx.fill(outline);
          ctx.restore();
          continue;
        }
        ctx.beginPath();
        ctx.ellipse(
          u + Math.sin(angle) * r,
          v - Math.cos(angle) * r,
          r,
          needles ? 1.5 : r * (0.29 + rand() * 0.36),
          angle - Math.PI / 2,
          0,
          2 * Math.PI,
        );
        ctx.fill();
      }
    }
  }
  for (const angle of [-0.75, -0.25, 0.22, 0.69])
    twig(256, 423, angle, 178 + rand() * 41, 2);
  const tex = new T.CanvasTexture(canvas);
  tex.premultiplyAlpha = true;
  tex.anisotropy = 2;
  return tex;
}

// Radiating clusters use different inclinations so each tree also reads from above.
export function crownGeometry(
  shape: Shape,
  near: boolean,
  form: ReturnType<typeof habit> & { upright?: boolean } = shape === "broad"
    ? broad
    : shape === "airy"
      ? airy
      : spruce,
) {
  const rand = sequence(131),
    pine = shape === "spire";
  const n = near ? form.density : pine ? 18 : 14;
  const p: number[] = [],
    uv: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.399963 + rand() * 0.63;
    const t = (i + 0.5) / n;
    const spread = pine
      ? Math.pow(1 - t, -form.flare)
      : Math.pow(4 * t * (1 - t), form.upright ? 0.28 : 0.5) *
        (1 + form.flare * (t - 0.5));
    const d = spread * (0.36 + 0.58 * rand()) * (form.upright ? 0.7 : 1);
    const x = d * Math.cos(a),
      z = d * Math.sin(a);
    const y = form.base + t * (0.94 - form.base);
    const width =
      (near ? 0.45 : 1.32) * (0.77 + rand() * 0.56) * (pine ? 1 - 0.67 * t : 1);
    const altitude = (near ? 0.135 : 0.39) * (pine ? 0.7 : 1);
    const turn = a + rand() * 3.1 - 1.55,
      tilt = rand() * 2.7 - 1.3;
    const brightness = (0.46 + 0.89 * t + rand() * 0.47) * (0.79 + 0.31 * d);
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const side = width * 0.5 * u,
        reach = width * 0.54 * v * Math.sin(tilt);
      p.push(
        x + side * Math.sin(turn) + reach * Math.cos(turn),
        Math.min(1, y + v * altitude * 0.55 * Math.cos(tilt)),
        z - side * Math.cos(turn) + reach * Math.sin(turn),
      );
      uv.push((u + 1) * 0.5, (v + 1) * 0.5);
      normals.push(x, 0.28 + (t - 0.25) * 0.83, z);
      colors.push(brightness, brightness, brightness);
    }
    const j = i * (near ? 5 : 4);
    if (near) {
      // Lift the midrib to keep the leaf spray visible at grazing angles.
      p.push(
        x + width * 0.14 * Math.cos(turn) * Math.cos(tilt),
        y - altitude * 0.24 * Math.sin(tilt),
        z + width * 0.14 * Math.sin(turn) * Math.cos(tilt),
      );
      uv.push(0.5, 0.5);
      normals.push(x, 0.63, z);
      colors.push(brightness, brightness, brightness);
      for (let k = 0; k < 4; k++) indices.push(j + k, j + ((k + 1) % 4), j + 4);
    } else indices.push(j, j + 1, j + 2, j, j + 2, j + 3);
  }
  const g = new T.BufferGeometry();
  for (const [key, values, size] of [
    ["position", p, 3],
    ["uv", uv, 2],
    ["normal", normals, 3],
    ["color", colors, 3],
  ] as const)
    g.setAttribute(key, new T.Float32BufferAttribute(values, size));
  g.setIndex(indices);
  return g;
}

export function foliage(map?: T.Texture) {
  const m = new T.MeshLambertMaterial({
    map: map ?? null,
    side: T.DoubleSide,
    alphaTest: 0.265,
    vertexColors: true,
  });
  m.onBeforeCompile = (shader) => {
    // Diffuse light follows the volume of the crown, regardless of which side of a leaf faces the camera.
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
    diffuseColor.rgb /= max(diffuseColor.a, .19);`,
      )
      .replace(
        "#include <normal_fragment_begin>",
        `#include <normal_fragment_begin>
 normal *= faceDirection;`,
      );
  };
  return m;
}

// The branch framework is shared by trees of the same habit. Local radii and height scale independently.
export function branchTree(tree: BotanicalProfile, near: boolean) {
  const points: number[] = [],
    normals: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  function branch(start: T.Vector3, end: T.Vector3, r: number, sides = 5) {
    const along = end.clone().sub(start).normalize();
    const across = new T.Vector3(-along.z, 0, along.x).normalize();
    const third = along.clone().cross(across);
    const first = points.length / 3;
    for (let j = 0; j <= sides; j++) {
      const a = (j * Math.PI * 2) / sides;
      const n = across
        .clone()
        .multiplyScalar(Math.cos(a))
        .addScaledVector(third, Math.sin(a));
      for (const k of [0, 1]) {
        points.push(
          ...(k ? end : start)
            .clone()
            .addScaledVector(n, r * (k ? 0.44 : 1))
            .toArray(),
        );
        normals.push(...n.toArray());
        uv.push(j / sides, k);
      }
      if (j) {
        const b = first + j * 2;
        indices.push(b - 2, b, b + 1, b - 2, b + 1, b - 1);
      }
    }
  }
  const rand = sequence(tree.density * 213);
  const pine = tree.shape === "spire";
  const count = near ? Math.round(5 + tree.density / 16) : 7;
  for (let j = 0; j < count; j++) {
    const t = j / count,
      a = j * 2.39996 + rand() * 0.42,
      spread =
        (tree.upright ? 0.68 : 1) *
        (pine
          ? 0.91 * Math.pow(1 - t, -tree.flare)
          : (0.75 + 0.14 * Math.sin(t * 4.6)) *
            (1 + tree.flare * (t - 0.4)) *
            (1 - 0.39 * t));
    const y = tree.base - 0.065 + t * (0.64 - tree.base);
    const start = new T.Vector3(0, y, 0);
    const point = (theta: number, d: number, up: number) =>
      new T.Vector3(Math.cos(theta) * d, y + up, Math.sin(theta) * d);
    const rise = pine ? 0.036 + t * 0.29 : 0.09 + t * 0.212 + rand() * 0.045;
    const bend = point(
      a,
      spread * (0.27 + rand() * 0.17),
      rise * (pine ? 0.19 : 0.25 + rand() * 0.24),
    );
    const radius = (pine ? 0.012 : 0.02) * (1 - 0.47 * t);
    if (!near) {
      branch(start, point(a, spread, rise), 0.025, 3);
      continue;
    }
    branch(start, bend, radius);
    for (const dir of [-1, 1]) {
      const turn = a + dir * (0.12 + rand() * 0.29);
      const tip = point(
        turn,
        spread * (0.54 + rand() * 0.15),
        rise * (0.55 + rand() * 0.16),
      );
      branch(bend, tip, radius * 0.61);
      for (const side of [-1, 1]) {
        const end = point(
          turn + side * (0.09 + rand() * 0.18),
          spread * (0.72 + rand() * 0.21),
          rise * (0.77 + rand() * 0.2),
        );
        branch(tip, end, radius * 0.31, 3);
        if (!tree.evergreen) {
          for (const fork of [-1, 1]) {
            const joint = tip.clone().lerp(end, fork === 1 ? 1 : 0.36);
            const offset = turn + side * 0.27 + fork * (0.48 + rand() * 0.8);
            const twig = joint
              .clone()
              .add(
                new T.Vector3(
                  0.117 * Math.cos(offset),
                  0.027 + rand() * 0.059,
                  0.117 * Math.sin(offset),
                ),
              );
            twig.y = Math.min(0.99, twig.y);
            branch(joint, twig, radius * 0.17, 3);
            const bud = twig.clone().lerp(joint, 0.46);
            const d = offset + fork * 1.18;
            branch(
              bud,
              bud
                .clone()
                .add(
                  new T.Vector3(
                    0.069 * Math.cos(d),
                    0.036,
                    0.069 * Math.sin(d),
                  ),
                ),
              radius * 0.09,
              3,
            );
          }
        }
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  g.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  return g;
}

// Grid coordinates seed each clump, so crossing a tile edge cannot shift a blade.
export function meadow(
  ground: (x: number, z: number) => number,
  cover: T.Texture,
  paths: T.Texture,
  origin: T.Vector2,
) {
  const blade = new T.BufferGeometry(),
    positions: number[] = [],
    colors: number[] = [],
    normals: number[] = [];
  const rand = sequence(191);
  for (let i = 0; i < 10; i++) {
    const a = i * 2.39996,
      dx = Math.cos(a),
      dz = Math.sin(a),
      r = rand() * 0.088;
    const x = r * dx,
      z = r * dz,
      reach = 0.015 + rand() * 0.064;
    positions.push(
      x + 0.006 * dz,
      -0.011,
      z - 0.006 * dx,
      x - 0.006 * dz,
      -0.011,
      z + 0.006 * dx,
      x + reach * dx,
      0.04 + 0.091 * rand(),
      z + reach * dz,
    );
    colors.push(0.053, 0.071, 0.017, 0.053, 0.071, 0.017, 0.44, 0.515, 0.146);
    for (let j = 0; j < 3; j++) normals.push(dx * 0.37, 1, dz * 0.37);
  }
  blade.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  blade.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  blade.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
  const material = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      greenMap: { value: cover },
      pavement: { value: paths },
      center: { value: origin },
    });
    shader.vertexShader =
      "uniform sampler2D greenMap;uniform sampler2D pavement;uniform vec2 center;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
 #include <begin_vertex>
 vec3 p=instanceMatrix[3].xyz;
 float grass=texture2D(greenMap,p.xz/vec2(4096.,-3584.)+.5).r;
 vec4 path=texture2D(pavement,(p.xz-center)/vec2(160.,-160.)+.5);
 float near=1.-smoothstep(10.,18.,distance(cameraPosition,p));
 transformed*=near*smoothstep(.47,.53,grass)*(1.-step(.05,path.a));`,
      );
  };
  const mesh = new T.InstancedMesh(blade, material, 128 * 128);
  mesh.frustumCulled = false;
  const transform = new T.Matrix4(),
    scale = new T.Vector3();
  let left = Infinity,
    top = Infinity;
  return {
    mesh,
    center(x: number, z: number) {
      const u = Math.round(x / 6) * 16,
        v = Math.round(z / 6) * 16;
      if (u === left && v === top) return;
      left = u;
      top = v;
      let i = 0;
      for (let a = u - 64; a < u + 64; a++)
        for (let b = v - 64; b < v + 64; b++) {
          const rng = sequence(Math.imul(a, 42581173) ^ Math.imul(b, 314867));
          const px = (a + rng()) * 0.375,
            pz = (b + rng()) * 0.375;
          transform
            .makeRotationY(rng() * 6.28)
            .scale(scale.set(1, 0.51 + rng() * 0.82, 1))
            .setPosition(px, ground(px, pz), pz);
          mesh.setMatrixAt(i++, transform);
        }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
