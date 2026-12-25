import * as T from "three";
import { inside, type Point } from "./geo.ts";
import type { Chore } from "./chores.ts";
import {
  pavementHeight,
  sidewalkRise,
  subdivide,
  treeBeds,
  type Vertex,
} from "./slabs.ts";

/** Metres from the sidewalk down to the soil. */
const recess = 0.03;
/** Concrete left between a pit and the outline of the sidewalk: the kerb. */
const kerb = 0.19;

function lot(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export type Pit = {
  x: number;
  z: number;
  /** Unit vector along the kerb. */
  along: Point;
  /** Half of the length and of the width. */
  half: Point;
};

/** Direction of the closest long side of a sidewalk: pits are cut parallel to the kerb. */
function kerbBeside(outline: Point[][], x: number, z: number): Point {
  let nearest = Infinity,
    along: Point = [1, 0];
  for (const ring of outline)
    ring.forEach(([px, pz], i) => {
      const [qx, qz] = ring[(i + 1) % ring.length];
      const dx = qx - px,
        dz = qz - pz,
        l = Math.hypot(dx, dz);
      if (l < 1.5) return;
      const t = Math.max(
        0,
        Math.min(1, ((x - px) * dx + (z - pz) * dz) / (l * l)),
      );
      const far = Math.hypot(px + dx * t - x, pz + dz * t - z);
      if (far < nearest) [nearest, along] = [far, [dx / l, dz / l]];
    });
  return along;
}

/** Rectangles cut in the sidewalk around its trees, kept clear of the kerb. */
export function* pitsAround(
  walks: Point[][][],
  trees: number[][],
  cx: number,
  cz: number,
): Chore<Pit[]> {
  const pits: Pit[] = [];
  for (const { x, z, outline } of treeBeds(walks, trees, inside, cx, cz)) {
    yield;
    if (pits.some((p) => Math.hypot(p.x - x, p.z - z) < 1.7)) continue;
    const along = kerbBeside(outline, x, z);
    const holds = (u: number, v: number) =>
      inside(
        [x + along[0] * u - along[1] * v, z + along[1] * u + along[0] * v],
        outline,
      );
    /** Room on one side of the tree, up to a wish. */
    const room = (wish: number, at: (far: number) => boolean) => {
      let far = 0;
      while (far < wish + kerb && at(far + 0.05)) far += 0.05;
      return Math.max(0, Math.min(wish, far - kerb));
    };
    const wide = 1.1,
      long = 1.5;
    const spread = (size: number, a: number, b: number) => {
      const low = Math.min(a, Math.max(size / 2, size - b));
      return [low, Math.min(b, size - low)];
    };
    const [left, right] = spread(
      wide,
      room(wide, (d) => holds(0, -d)),
      room(wide, (d) => holds(0, d)),
    );
    const every = (u: number) =>
      [-left - kerb + 0.02, 0, right + kerb - 0.02].every((v) => holds(u, v));
    const [back, front] = spread(
      long,
      room(long, (d) => every(-d)),
      room(long, (d) => every(d)),
    );
    if (left + right < 0.4 || back + front < 0.5) continue;
    const u = (front - back) / 2,
      v = (right - left) / 2;
    pits.push({
      x: x + along[0] * u - along[1] * v,
      z: z + along[1] * u + along[0] * v,
      along,
      half: [(back + front) / 2, (left + right) / 2],
    });
  }
  return pits;
}

const greens = ["#4d6a2c", "#5f7a34", "#6f7f3e", "#3f5a28"];
const scraps = ["#7b5a34", "#8d6b3c", "#5d4327", "#d8d6cf", "#a9803f"];

/** Openings, weeds and fallen leaves. A point carries its pit, its size and what it is. */
export function pitGeometry(pits: Pit[], heights: number[]) {
  const position: number[] = [],
    place: number[] = [],
    tint: number[] = [];
  const colour = new T.Color();
  for (const { x, z, along, half } of pits) {
    const [hu, hv] = half;
    const point = (
      u: number,
      v: number,
      up: number,
      kind: number,
      c: number[],
    ) => {
      const px = x + along[0] * u - along[1] * v,
        pz = z + along[1] * u + along[0] * v;
      position.push(
        px,
        pavementHeight(heights, px, pz) + sidewalkRise + up,
        pz,
      );
      place.push(u, v, hu, hv, along[0], along[1], kind);
      tint.push(...c);
    };
    const corners = [
      [-hu, -hv],
      [-hu, hv],
      [hu, hv],
      [hu, -hv],
    ].map(([u, v]): Vertex => [
      x + along[0] * u - along[1] * v,
      z + along[1] * u + along[0] * v,
      0,
      0,
    ]);
    // Bends with the slab around it.
    subdivide(corners, 0, (part) => {
      for (let j = 2; j < part.length; j++)
        for (const [px, pz] of [part[0], part[j - 1], part[j]]) {
          const dx = px - x,
            dz = pz - z;
          point(
            dx * along[0] + dz * along[1],
            dz * along[0] - dx * along[1],
            0.004,
            0,
            [1, 1, 1],
          );
        }
    });
    const luck = (n: number) => lot(x * 3.1 + n * 1.7, z * 2.3 - n);
    // Weeds keep to the edges, where nobody steps.
    const tufts = Math.floor(luck(1) * 6);
    for (let t = 0; t < tufts; t++) {
      const n = 10 + t * 40;
      const edge = luck(n) < 0.5 ? -1 : 1;
      const u = (luck(n + 1) * 2 - 1) * (hu - 0.08),
        v = edge * (hv - 0.05 - 0.12 * luck(n + 2));
      const tall = 0.05 + 0.13 * luck(n + 3);
      colour.set(greens[Math.floor(luck(n + 4) * greens.length)]);
      for (let b = 0; b < 9; b++) {
        const turn = luck(n + 5 + b) * 6.283,
          lean = (0.25 + 0.7 * luck(n + 15 + b)) * tall,
          up = tall * (0.5 + 0.5 * luck(n + 25 + b));
        const c = Math.cos(turn),
          s = Math.sin(turn);
        const shade = colour.toArray();
        point(
          u - s * 0.006,
          v + c * 0.006,
          0,
          1,
          shade.map((k) => k * 0.45),
        );
        point(
          u + s * 0.006,
          v - c * 0.006,
          0,
          1,
          shade.map((k) => k * 0.45),
        );
        point(u + c * lean, v + s * lean, up, 1, shade);
      }
    }
    const litter = Math.floor(luck(2) * 9);
    for (let t = 0; t < litter; t++) {
      const n = 300 + t * 9;
      const u = (luck(n) * 2 - 1) * (hu - 0.08),
        v = (luck(n + 1) * 2 - 1) * (hv - 0.08),
        turn = luck(n + 2) * 6.283,
        size = 0.018 + 0.026 * luck(n + 3);
      colour.set(scraps[Math.floor(luck(n + 4) * scraps.length)]);
      const c = Math.cos(turn) * size,
        s = Math.sin(turn) * size;
      const tip = 0.005 + 0.014 * luck(n + 5);
      const corners: [number, number, number][] = [
        [u + c * 1.5, v + s * 1.5, 0.006],
        [u - s, v + c, tip],
        [u - c * 1.5, v - s * 1.5, 0.006],
        [u + s, v - c, tip],
      ];
      for (const k of [0, 1, 2, 0, 2, 3])
        point(...corners[k], 1, colour.toArray());
    }
  }
  const g = new T.BufferGeometry();
  const set = (name: string, list: number[], size: number) =>
    g.setAttribute(name, new T.Float32BufferAttribute(list, size));
  set("position", position, 3);
  set(
    "normal",
    position.map((_, i) => +(i % 3 === 1)),
    3,
  );
  const part = (from: number, size: number) =>
    place.filter((_, i) => i % 7 >= from && i % 7 < from + size);
  set("pit", part(0, 4), 4);
  set("run", part(4, 3), 3);
  set("tint", tint, 3);
  return g;
}

/** Soil around the street trees, seen through clean cuts in the concrete. */
export function treePits(
  mulch: T.Texture | undefined,
  snow: { value: number },
) {
  const material = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -4,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.mulch = { value: mulch };
    shader.uniforms.snow = snow;
    shader.vertexShader =
      `attribute vec4 pit; attribute vec3 run, tint; uniform float snow;
      varying vec4 opening; varying vec3 looks, tinted; varying float kind; varying vec2 spotAt;
      ` +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        // Weeds and leaves go under the snow.
        if(run.z>.5) transformed.y-=snow*.4;
        opening=pit; tinted=tint; kind=run.z; spotAt=position.xz;
        vec3 sight=position-cameraPosition;
        looks=vec3(dot(sight.xz,run.xy),sight.y,dot(sight.xz,vec2(-run.y,run.x)));`,
      );
    shader.fragmentShader =
      `uniform sampler2D mulch; uniform float snow;
      varying vec4 opening; varying vec3 looks, tinted; varying float kind; varying vec2 spotAt;
      float lot(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float soft(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f);
        return mix(mix(lot(i),lot(i+vec2(1,0)),f.x),mix(lot(i+vec2(0,1)),lot(i+1.),f.x),f.y); }
      ` +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
        if(kind>.5) diffuseColor.rgb=tinted;
        else {
          // Follows the sight line down to the soil, or to the cut face before it.
          vec2 slide=looks.xz/max(.02,-looks.y);
          vec2 rim=(sign(slide)*opening.zw-opening.xy)/(sign(slide)*max(abs(slide),vec2(1e-4)));
          float down=min(abs(rim.x),abs(rim.y)), deep=${recess}*(1.-.45*snow);
          if(down<deep){
            diffuseColor.rgb=mix(vec3(.27,.255,.235)*mix(1.,.45,down/deep)*(.85+.3*soft(spotAt*37.)),vec3(.62,.65,.7),snow);
          } else {
            vec2 at=opening.xy+slide*deep;
            vec2 local=spotAt+(at-opening.xy);
            float wall=min(opening.z-abs(at.x),opening.w-abs(at.y));
            float chips=texture2D(mulch,local/1.3).r, clumps=soft(local*5.), fine=texture2D(mulch,local.yx/.47).r;
            vec3 soil=mix(vec3(.021,.018,.016),vec3(.058,.046,.037),clamp(chips*1.5-.2+(clumps-.5)*.7,0.,1.));
            soil*=.55+fine*1.1;
            // Trodden dust and moss near the edges.
            soil=mix(soil,vec3(.085,.077,.062),smoothstep(.5,.85,clumps)*.4);
            soil*=mix(.5,1.,smoothstep(0.,.07,wall));
            diffuseColor.rgb=mix(soil,vec3(.84,.865,.9)*(.9+.12*clumps),snow*smoothstep(.02,.3,.35+clumps*.6-chips*.35));
          }
        }`,
      );
  };
  const mesh = new T.Mesh(new T.BufferGeometry(), material);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.name = "tree pits";
  return mesh;
}
