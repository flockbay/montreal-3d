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

export function profile(latin: string) {
  if (/^(Picea|Pinus|Thuja|Abies|Tsuga|Juniperus|Larix)/.test(latin))
    return {
      shape: "spire",
      color: latin.includes("pungens") ? "#699c92" : "#44755a",
    } as const;
  if (
    /^(Gymnocladus|Gleditsia|Fraxinus|Robinia|Ulmus|Celtis|Juglans)/.test(latin)
  )
    return {
      shape: "airy",
      color: /^(Gymnocladus|Gleditsia)/.test(latin) ? "#9dbd51" : "#83a74c",
    } as const;
  const color = /Crimson King|Schubert|Royal Red|Thundercloud|Royalty/.test(
    latin,
  )
    ? "#955254"
    : /saccharinum|Betula|Salix/.test(latin)
      ? "#91af67"
      : /Tilia|Malus/.test(latin)
        ? "#779938"
        : "#678d3e";
  return { shape: "broad", color } as const;
}
type Shape = ReturnType<typeof profile>["shape"];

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
export function spray(needles: boolean) {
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
    const n = level ? (level === 2 ? 7 : 5) : needles ? 33 : 12;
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
        const r = (needles ? 6 : 5) + rand() * 8;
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
export function crownGeometry(shape: Shape, near: boolean) {
  const rand = sequence(131),
    pine = shape === "spire",
    airy = shape === "airy";
  const n = near ? (pine ? 148 : airy ? 108 : 154) : pine ? 18 : 14;
  const p: number[] = [],
    uv: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.399963 + rand() * 0.63;
    const t = (i + 0.5) / n;
    const spread = pine
      ? 1 - t
      : Math.sqrt(1 - (2 * t - 1) ** 2) * (airy ? 0.68 + 0.5 * t : 1);
    const d = spread * (0.36 + 0.58 * rand());
    const x = d * Math.cos(a),
      z = d * Math.sin(a);
    const y =
      (pine ? 0.22 : airy ? 0.48 : 0.4) +
      t * (pine ? 0.74 : airy ? 0.46 : 0.54);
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
export function branchTree(pine: boolean) {
  const points: number[] = [],
    normals: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  function branch(start: T.Vector3, end: T.Vector3, r: number) {
    const along = end.clone().sub(start).normalize();
    const across = new T.Vector3(-along.z, 0, along.x).normalize();
    const third = along.clone().cross(across);
    const first = points.length / 3;
    for (let j = 0; j <= 5; j++) {
      const a = j * Math.PI * 0.4;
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
        uv.push(j / 5, k);
      }
      if (j) {
        const b = first + j * 2;
        indices.push(b - 2, b, b + 1, b - 2, b + 1, b - 1);
      }
    }
  }
  for (let j = 0; j < 13; j++) {
    const t = j / 13,
      a = j * 2.39996,
      spread = pine ? 0.82 * (1 - t) : 0.47 + 0.14 * Math.sin(t * 4.6);
    const y = pine ? 0.26 + 0.67 * t : 0.35 + t * 0.26;
    const start = new T.Vector3(0, y, 0);
    const point = (theta: number, d: number, up: number) =>
      new T.Vector3(Math.cos(theta) * d, y + up, Math.sin(theta) * d);
    const bend = point(a, spread * 0.44, pine ? 0.016 : 0.13);
    branch(start, bend, 0.016);
    for (const dir of [-1, 1])
      branch(
        bend,
        point(a + dir * 0.26, spread, pine ? 0.03 : 0.215 + 0.052 * t),
        0.008,
      );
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
