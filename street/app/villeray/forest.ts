import type { Age, Form } from "./growth";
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

type Colours = {
  form: Form;
  bark: string;
  spring: string;
  color: string;
  autumn: string;
};
const colours = (
  form: Form,
  bark: string,
  spring: string,
  color: string,
  autumn: string,
): Colours => ({ form, bark, spring, color, autumn });
// prettier-ignore
const kinds: [RegExp, Colours][] = [
  // Habit of growth, bark, and the leaves in spring, summer and autumn.
  [/^Acer saccharinum/, colours("silver", "#8d867d", "#8fa257", "#607a3e", "#c4a344")],
  [/^Acer (platanoides|pseudoplatanus|miyabei|campestre)/, colours("norway", "#71695f", "#93a544", "#4c6a2e", "#cf9f2c")],
  [/^Acer (x freemanii|rubrum)/, colours("ash", "#8a847b", "#9a9650", "#557338", "#b2431f")],
  [/^Acer saccharum/, colours("norway", "#7b736a", "#93a64c", "#4f6e31", "#cf6d22")],
  [/^Acer (ginnala|tataricum)/, colours("ornamental", "#7d756b", "#93a54b", "#557036", "#b23a24")],
  [/^Acer negundo/, colours("silver", "#7f7566", "#9bad58", "#66803d", "#c2a64a")],
  [/^Gleditsia/, colours("locust", "#6d6055", "#a3b456", "#6b8439", "#d6ae33")],
  [/^(Gymnocladus|Robinia|Maackia|Phellodendron)/, colours("locust", "#7b6d60", "#9aa65c", "#5d7a37", "#c9a63f")],
  [/^(Fraxinus|Juglans|Carya|Sorbus)/, colours("ash", "#847a6c", "#97ab53", "#577234", "#c9a23b")],
  [/^Tilia/, colours("linden", "#736a5f", "#98ad4c", "#4f6e30", "#c4a03c")],
  [/^(Ulmus (americana|x hollandica|x 'Morton|x 'Accolade|x New|davidiana|wilsoniana)|Zelkova)/, colours("elm", "#786c5e", "#8ea34a", "#4f6d30", "#c39a3a")],
  [/^(Ulmus|Celtis|Ostrya|Carpinus|Betula|Alnus|Corylus)/, colours("elm", "#7e7467", "#96a94f", "#58753a", "#c6a13d")],
  [/^(Quercus|Fagus)/, colours("oak", "#6f665b", "#98a452", "#4a672e", "#93532a")],
  [/^(Catalpa|Magnolia|Aesculus|Platanus)/, colours("linden", "#84796a", "#a0b358", "#64803c", "#b99a42")],
  [/^(Ginkgo|Populus|Liriodendron|Liquidambar)/, colours("ginkgo", "#81776a", "#9fb253", "#668239", "#dcb42e")],
  [/^Picea pungens/, colours("spruce", "#6a5a4c", "#74897a", "#647b6b", "#647b6b")],
  [/^(Pinus)/, colours("pine", "#7b6553", "#5a7443", "#48633c", "#48633c")],
  [/^(Larix|Metasequoia|Taxodium)/, colours("larch", "#75604f", "#94ad57", "#64823f", "#cf9a34")],
  [/^(Picea|Abies|Thuja|Tsuga|Juniperus|Pseudotsuga|Taxus|Chamaecyparis)/, colours("spruce", "#6b594a", "#527040", "#415f37", "#415f37")],
];
const other = colours("ornamental", "#776c62", "#94a94c", "#55723a", "#c1883a");
const orchard = /^(Malus|Prunus|Pyrus|Amelanchier|Magnolia)/;

export function profile(latin: string) {
  const kind = kinds.find(([name]) => name.test(latin))?.[1] ?? other;
  const evergreen = kind.form === "spruce" || kind.form === "pine";
  const purple =
    /Crimson|Schubert|Royal Red|Thundercloud|Royalty|Royal Raindrops|Purpurea|Bloodgood/.test(
      latin,
    );
  const upright =
    !evergreen &&
    /Columnar|Pyramidalis|Fastigiata|Princeton Sentry|Goldspire|Colonnade|Crimson Spire|Armstrong|Chantecleer|Street Keeper/.test(
      latin,
    );
  const golden = /Sunburst|Aurea|Golden|Frisia/.test(latin);
  return {
    ...kind,
    evergreen,
    upright,
    form: upright ? ("column" as Form) : kind.form,
    bark: latin.startsWith("Betula pap") ? "#d8d0c2" : kind.bark,
    color: purple ? "#4b2a2b" : golden ? "#8c9a42" : kind.color,
    spring: purple ? "#6d3a37" : kind.spring,
    autumn: purple ? "#7a3428" : kind.autumn,
    bloom: orchard.test(latin)
      ? /^Malus/.test(latin)
        ? "#d9a5b0"
        : "#e4dcd6"
      : undefined,
  };
}
export type BotanicalProfile = ReturnType<typeof profile>;

const mirrored = new T.Color("#5c7a6c");

/** Two colours that the leaves of one tree mix, as they lie in the light and in age. */
export function leafColors(
  tree: BotanicalProfile,
  index: number,
  season: Season,
): [T.Color, T.Color] {
  const chance = (k: number) => {
    const v = Math.sin(index * 12.9898 + k * 78.233) * 43758.5453;
    return (v - Math.floor(v)) * 2 - 1;
  };
  const turning = season === "autumn" && !tree.evergreen;
  const first = new T.Color(
    season === "spring" || season === "autumn" ? tree[season] : tree.color,
  ).offsetHSL(
    (turning ? 0.03 : 0.013) * chance(1),
    0.05 * chance(2) - (turning ? 0.04 : 0.07),
    0.028 * chance(3),
  );
  // Leaves in the sun of July mirror some of the blue sky.
  if (season === "summer" && !tree.evergreen) first.lerp(mirrored, 0.22);
  // Some trees are still half green in October.
  if (turning) first.lerp(new T.Color(tree.color), Math.max(0, chance(4)) * 0.6);
  const second = first.clone();
  if (season === "spring" && tree.bloom) return [second, new T.Color(tree.bloom)];
  if (turning) second.offsetHSL(-0.025, 0.02, -0.05).lerp(new T.Color(tree.color), 0.25);
  else second.offsetHSL(-0.01, 0, 0.045);
  return [first, second];
}
/** Radius of the trunk in metres, from its measured width 1.4 metres above the ground. */
export const trunkRadius = (diameter: number) =>
  Math.min(0.75, Math.max(0.018, diameter / 200));

/** The model of a plant that suits its size. */
export function ageOf(radius: number, height: number): Age {
  const size = Math.max(radius, height * 0.3);
  return size < 2 ? "young" : size < 5.2 ? "grown" : "great";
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
 transformed*=near*smoothstep(.28,.68,grass)*(1.-step(.05,path.a));`,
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
