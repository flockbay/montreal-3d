import * as T from "three";
import { axisPoint, lanesOf, lengthOf, passes } from "./axes.ts";
import type { Point } from "./geo";
import type { Surface } from "./roadworks";
import type { pavingScans } from "../paving";

type Ground = (x: number, z: number) => number;
type Parked = (
  x: number,
  z: number,
) => Iterable<
  [x: number, z: number, heading: number, long: number, wide: number]
>;

function lot(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
/** Smooth noise from 0 to 1. */
export function noise(x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y);
  const ease = (t: number) => t * t * (3 - 2 * t);
  const u = ease(x - i),
    v = ease(y - j);
  const low = lot(i, j) + (lot(i + 1, j) - lot(i, j)) * u,
    high = lot(i, j + 1) + (lot(i + 1, j + 1) - lot(i, j + 1)) * u;
  return low + (high - low) * v;
}
const ramp = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Metres across a bank, from the sidewalk to the lane, zero at the kerb. */
export const across = [
  -0.62, -0.46, -0.26, -0.06, 0.14, 0.36, 0.62, 0.92, 1.3, 1.7, 2.05, 2.3,
];

/**
 * How deep the plough left the snow, `s` metres along a kerb and `v` metres
 * from it. `lane` says how close parked cars are: snow stays between them.
 */
export function bankDepth(s: number, v: number, seed: number, lane: number) {
  const swell = noise(s * 0.16, seed) * 0.75 + noise(s * 0.55, seed + 9) * 0.45;
  const block = noise(s * 1.25 + v * 0.5, v * 1.7 + seed);
  const lumps =
    0.28 +
    0.55 * noise(s * 0.8 + seed, v * 1.3) +
    0.3 * noise(s * 2.1 - v, v * 2.6 + seed) +
    0.9 * (1 - Math.abs(2 * block - 1)) * noise(s * 0.4, seed + 2);
  const top = 0.14 + 0.4 * swell;
  const side = v < 0.12 ? (v - 0.12) / 0.74 : (v - 0.12) / (0.6 + 0.42 * swell);
  const ridge = top * Math.max(0, 1 - side * side) ** 1.15;
  const end = 1.75 + 0.5 * noise(s * 0.8, seed + 4);
  const left =
    lane *
    (0.15 + 0.17 * noise(s * 0.7, v + seed)) *
    ramp(end + 0.25, end - 0.35, v) *
    ramp(-0.4, 0.1, v);
  return Math.max(ridge, left) * lumps;
}

/** Ploughed banks along the kerbs, and the slush that tyres leave in the lanes. */
export function winterStreets(
  data: Pick<Surface, "axes"> & { hydrants: number[][]; buses: number[][] },
  ground: Ground,
  parked: Parked,
  driveway: (x: number, z: number) => boolean,
  snow: { value: number },
  scans: ReturnType<typeof pavingScans>,
  phone: boolean,
) {
  const group = new T.Group();
  const reach = phone ? 60 : 100,
    pace = phone ? 0.5 : 0.3;
  const field = `
    float lot(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float soft(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f);
      return mix(mix(lot(i),lot(i+vec2(1,0)),f.x),mix(lot(i+vec2(0,1)),lot(i+1.),f.x),f.y); }
  `;
  const heap = new T.MeshLambertMaterial();
  heap.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, scans);
    shader.vertexShader =
      "attribute vec3 bank; varying vec3 lay; varying vec3 spotAt;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nlay=bank; spotAt=position;",
      );
    shader.fragmentShader =
      `
      varying vec3 lay; varying vec3 spotAt;
      uniform sampler2D aggregate,fractured,castStone;
      float read(sampler2D scan,vec2 p,float mean){ return textureSize(scan,0).x<2?0.:texture2D(scan,p).r-mean; }
      // Steep sides are read from the side, so that nothing stretches down them.
      vec3 faces;
      float crust(sampler2D scan,float size,float mean){
        return faces.y*read(scan,mat2(.83,-.56,.56,.83)*spotAt.xz*size,mean)
          +faces.x*read(scan,spotAt.zy*size,mean)+faces.z*read(scan,spotAt.xy*size,mean);
      }
      ` +
      shader.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
          float near_=1.-smoothstep(.01,.08,max(fwidth(spotAt.x),fwidth(spotAt.z)));
          faces=pow(abs(inverseTransformDirection(normalize(vNormal),viewMatrix)),vec3(3.));
          faces/=faces.x+faces.y+faces.z;
          float lumps=crust(castStone,.41,.49), crumbs=crust(aggregate,.29,.51);
          float clods=.5+lumps*2.2+crumbs*1.5;
          float grit=crust(aggregate,1.1,.51)*near_;
          float broad=.5+read(castStone,spotAt.xz*.13,.49)*3.;
          // The side towards the traffic takes the spray, and the crust turns grey with it.
          float spray=smoothstep(-.3,.75,lay.y+(clods-.5)*.55+(broad-.5)*.5);
          float low=1.-smoothstep(.02,.3,lay.x+(clods-.5)*.14);
          float dirt=clamp(.24+spray*(.7+.5*low)+low*.5+(broad-.5)*.7+(clods-.5)*.5,0.,1.);
          vec3 clean=vec3(.76,.78,.8)*(.9+.16*clods);
          vec3 soiled=mix(vec3(.2,.165,.125),vec3(.46,.415,.355),clamp(clods,0.,1.));
          diffuseColor.rgb=mix(clean,soiled,dirt*.94);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.1,.085,.07),smoothstep(.06,.15,-grit)*(.12+dirt*.65));
          `,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `
          // The height of the crust, turned into a slope across the picture.
          float high=(lumps*.045+crumbs*.012)*(1.-smoothstep(.015,.08,max(fwidth(spotAt.x),fwidth(spotAt.z))));
          vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition);
          vec3 r1=cross(sy,normal), r2=cross(normal,sx);
          float det=dot(sx,r1);
          normal=normalize(abs(det)*normal-sign(det)*(dFdx(high)*r1+dFdy(high)*r2));
          `,
        );
  };
  const slush = new T.MeshLambertMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -10,
  });
  slush.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "attribute vec4 trace; attribute vec4 rows; varying vec4 at; flat varying vec4 middles; varying vec2 street;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nat=trace; middles=rows; street=position.xz;",
      );
    shader.fragmentShader =
      "varying vec4 at; flat varying vec4 middles; varying vec2 street;\n" +
      field +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
        // Two tracks for each lane, wandering a little.
        float sway=(soft(vec2(at.x*.07,at.z))-.5)*.5;
        float beside=9.;
        for(int i=0;i<4;i++) if(middles[i]<50.) beside=min(beside,abs(abs(at.y+sway-middles[i])-.76));
        float grain=soft(street*21.), clods=soft(street*5.3), broad=soft(street*.8), long_=soft(vec2(at.x*.35,at.y*5.));
        float patchy=soft(vec2(at.x*.09,at.y*.6+at.z));
        float track=1.-smoothstep(.12,.62,beside+(clods-.5)*.24+(long_-.5)*.42+(patchy-.5)*.5);
        float middle=smoothstep(.0,1.,min(1.,beside/.8));
        float cover=mix(.5+.45*broad+.3*(clods-.5),.22*long_+.1*clods,track);
        vec3 wet=vec3(.23,.18,.13)*(.72+.5*clods), pale=vec3(.5,.435,.365)*(.88+.2*grain);
        // Between the tracks it stays paler; beside them it is thrown up brown.
        vec3 c=mix(wet,pale,clamp(middle*.6+broad*.7+patchy*.4-.65,0.,1.));
        c=mix(c,vec3(.17,.14,.108),smoothstep(.7,.92,grain)*.4);
        c=mix(c,vec3(.115,.092,.066),track*.6);
        float ends=smoothstep(0.,6.,at.w);
        diffuseColor=vec4(c,clamp(mix(cover,.42+.12*track,track*.8),0.,.96)*ends);
        `,
      );
  };
  const banks = new T.Mesh(new T.BufferGeometry(), heap),
    lanes = new T.Mesh(new T.BufferGeometry(), slush);
  lanes.renderOrder = 4;
  for (const m of [banks, lanes]) {
    m.receiveShadow = true;
    m.frustumCulled = false;
    group.add(m);
  }

  function build(cx: number, cz: number) {
    const places: number[] = [],
      lay: number[] = [],
      index: number[] = [];
    const flat: number[] = [],
      trace: number[] = [],
      rows: number[] = [],
      ids: number[] = [];
    const cars = [...parked(cx, cz)];
    const cleared = [
      ...data.hydrants.map(([x, z]) => [x, z, 1.5]),
      ...data.buses.map(([x, z]) => [x, z, 6]),
    ].filter(([x, z]) => Math.hypot(x - cx, z - cz) < reach + 20);
    for (const [
      n,
      [points, right, left, a, b, main, oneway],
    ] of data.axes.entries()) {
      if (a === null || b === null || b - a < 6) continue;
      if (!passes(points, [cx, cz], reach)) continue;
      const long = lengthOf(points);
      const middles = lanesOf(right, left, main, oneway);
      const from = Math.max(0, a - 7),
        to = Math.min(long, b + 7),
        parts = Math.max(1, Math.ceil((to - from) / 6));
      for (let i = 0; i <= parts; i++) {
        const s = from + ((to - from) * i) / parts;
        const at = flat.length / 3;
        // The middle of the road rides on its own row, so the strip follows its crown.
        [-left, 0, right].forEach((off) => {
          const [x, z] = axisPoint(points, s, off);
          flat.push(x, ground(x, z) + 0.013, z);
          trace.push(s, off, n * 3.7, Math.min(s - from, to - s));
          rows.push(...[0, 1, 2, 3].map((k) => middles[k] ?? 99));
        });
        if (i)
          for (const k of [0, 1])
            ids.push(
              at - 3 + k,
              at - 2 + k,
              at + k,
              at + k,
              at - 2 + k,
              at + 1 + k,
            );
      }
      for (const [side, half] of [
        [1, right],
        [-1, left],
      ]) {
        const seed = n * 7.13 + side * 3;
        const near = cars
          .map(([x, z, h, l, w]) => ({
            x,
            z,
            c: Math.cos(h),
            s: -Math.sin(h),
            l,
            w,
          }))
          .filter(({ x, z }) => passes(points, [x, z], half + 2));
        const steps = Math.max(2, Math.round((b - a) / pace));
        let last = -1;
        for (let i = 0; i <= steps; i++) {
          const s = a + ((b - a) * i) / steps;
          const kerb = axisPoint(points, s, side * half);
          if (Math.hypot(kerb[0] - cx, kerb[1] - cz) > reach) {
            last = -1;
            continue;
          }
          let clear = Math.min(ramp(0, 2.2, s - a), ramp(0, 2.2, b - s));
          if (driveway(...kerb)) clear = 0;
          for (const [x, z, r] of cleared)
            clear *= ramp(r * 0.6, r, Math.hypot(kerb[0] - x, kerb[1] - z));
          // Here and there somebody dug a way through to a car.
          const stretch = Math.floor(s / 13);
          const cut = (stretch + 0.2 + 0.6 * lot(stretch, seed)) * 13;
          if (lot(seed, stretch) < 0.6)
            clear *= 0.08 + 0.92 * ramp(0.3, 0.75, Math.abs(s - cut));
          const beside = near.filter(
            ({ x, z }) => Math.hypot(x - kerb[0], z - kerb[1]) < 9,
          );
          const lane = beside.reduce(
            (most, { x, z, l }) =>
              Math.max(
                most,
                ramp(l + 6, l + 2, Math.hypot(x - kerb[0], z - kerb[1])),
              ),
            0,
          );
          const at = places.length / 3;
          across.forEach((v, k) => {
            const wander = (noise(s * 0.7, seed + k * 0.6) - 0.5) * 0.34;
            const [x, z] = axisPoint(points, s, side * (half - v - wander));
            let free = Infinity;
            for (const car of beside) {
              const dx = x - car.x,
                dz = z - car.z;
              const u = Math.abs(dx * car.c + dz * car.s) - car.l,
                w = Math.abs(dz * car.c - dx * car.s) - car.w;
              free = Math.min(
                free,
                Math.hypot(Math.max(u, 0), Math.max(w, 0)) +
                  Math.min(0, Math.max(u, w)),
              );
            }
            const rim = k === 0 || k === across.length - 1;
            const deep = rim
              ? 0
              : bankDepth(s, v, seed, lane) *
                clear *
                (0.12 + 0.88 * ramp(-0.08, 0.42, free));
            // Snow too thin to matter sinks out of sight.
            const sunk = deep < 0.035 ? 0.09 : 0;
            places.push(
              x,
              ground(x, z) + (v < 0 ? 0.1 : 0) + deep - 0.012 - sunk,
              z,
            );
            lay.push(deep, v, seed);
          });
          if (last >= 0)
            for (let k = 0; k < across.length - 1; k++)
              index.push(
                last + k,
                last + k + 1,
                at + k,
                at + k,
                last + k + 1,
                at + k + 1,
              );
          last = at;
        }
      }
    }
    const make = (
      mesh: T.Mesh,
      list: number[],
      order: number[],
      extra: [string, number[], number][],
    ) => {
      mesh.geometry.dispose();
      const g = (mesh.geometry = new T.BufferGeometry());
      g.setAttribute("position", new T.Float32BufferAttribute(list, 3));
      for (const [name, values, size] of extra)
        g.setAttribute(name, new T.Float32BufferAttribute(values, size));
      // The two sides of a street mirror each other; every triangle looks up.
      for (let i = 0; i < order.length; i += 3) {
        const [p, q, r] = [0, 1, 2].map((k) => order[i + k] * 3);
        const up =
          (list[q + 2] - list[p + 2]) * (list[r] - list[p]) -
          (list[q] - list[p]) * (list[r + 2] - list[p + 2]);
        if (up < 0) [order[i + 1], order[i + 2]] = [order[i + 2], order[i + 1]];
      }
      g.setIndex(order);
      g.computeVertexNormals();
      mesh.visible = order.length > 0;
    };
    make(banks, places, index, [["bank", lay, 3]]);
    make(lanes, flat, ids, [
      ["trace", trace, 4],
      ["rows", rows, 4],
    ]);
  }
  let centre: [number, number] = [Infinity, Infinity];
  return Object.assign(group, {
    /** Rebuilds around a point while it is winter. */
    focus(x: number, z: number) {
      group.visible = snow.value > 0.5;
      if (!group.visible || Math.hypot(x - centre[0], z - centre[1]) < 28)
        return;
      centre = [x, z];
      build(x, z);
    },
    /** Forgets what was built, for when cars appear or go. */
    reset() {
      centre = [Infinity, Infinity];
    },
  });
}
