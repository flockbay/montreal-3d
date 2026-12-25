import * as T from "three";
import { Pictures } from "./pictures.ts";
import { carModels, parts, scale, stride, type CarModel } from "./carModels.ts";
import { licencePlates, plateGrid } from "./plates.ts";
import type { Reflections } from "./reflections";
import type { Sight } from "./sight.ts";
import { axlesOf } from "./driving/axles.ts";
import type { Fleet, Helm } from "./driving/ride.ts";

/** x, z, heading, model, paint, moving. */
export type Car = [number, number, number, number, number, number];

const paints = [
  "#e4e4e1",
  "#0b0c0e",
  "#2c2f33",
  "#9da1a5",
  "#5b5f63",
  "#173c74",
  "#7d1014",
  "#121f36",
  "#25402f",
  "#94866f",
  "#b04a1b",
];
/** How much each paint glitters, from plain white to silver. */
const flakes = [0.05, 0.1, 0.5, 0.6, 0.55, 0.45, 0.3, 0.4, 0.4, 0.45, 0.35];

const storeWidth = 2048;

/** Every model of a level in one texture, padded to the same number of vertices. */
function shapesTexture(models: CarModel[], level: number) {
  const shapes = models.map((m) => m.levels[level]);
  const longest = (part: "glass" | "rest") =>
    Math.max(...shapes.map((s) => s[part].length)) / stride;
  const glass = longest("glass"),
    count = glass + longest("rest");
  const texels = count * shapes.length * 2;
  const rows = Math.ceil(texels / storeWidth);
  const store = new Int16Array(rows * storeWidth * 4);
  shapes.forEach((s, m) => {
    store.set(s.glass, m * count * stride);
    store.set(s.rest, (m * count + glass) * stride);
  });
  const texture = new T.DataTexture(
    store,
    storeWidth,
    rows,
    T.RGBAIntegerFormat,
    T.ShortType,
  );
  texture.internalFormat = "RGBA16I";
  texture.needsUpdate = true;
  return { texture, glass, count };
}

const vertexHead = `
  uniform highp isampler2D shapes;
  uniform float winter;
  uniform int vertexCount;
  uniform float cladding[MODELS];
  uniform vec4 axles[MODELS];
  uniform int driven;
  // A car on its way has a fraction beside its model: how far its wheels have turned.
  uniform vec3 helm;
  // How far the rear wheels of the driven car have rolled, and how far each of its wheels moves up.
  uniform float rearRolled;
  uniform vec4 hop;
  attribute vec4 spot;
  attribute vec4 look;
  varying vec2 onSheet;
  varying vec4 paint;
  varying vec4 carPoint;
  varying float powder;
  flat varying float part, clad, braking;
  ivec4 stored(int n){ return texelFetch(shapes,ivec2(n%${storeWidth},n/${storeWidth}),0); }
  vec3 swing(vec3 p){
    p.xy=vec2(p.x-p.y*look.z,p.y+p.x*look.z);
    p.zy=vec2(p.z-p.y*look.w,p.y+p.z*look.w);
    float c=cos(spot.w),s=sin(spot.w);
    return vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);
  }
  vec4 paintOf(int n){
    ${paints
      .map(
        (p, i) =>
          `if(n==${i})return vec4(${[...new T.Color(p).toArray(), flakes[i]]
            .map((v) => v.toFixed(4))
            .join()});`,
      )
      .join("\n")}
    return vec4(.5);
  }
`;
const fetchVertex = `
  int slot=(int(look.x)*vertexCount+gl_VertexID)*2;
  ivec4 placed=stored(slot),turned=stored(slot+1);
  vec3 own=vec3(placed.xyz)/${scale}.;
  vec2 fold=vec2(turned.xy)/32512.;
  vec3 facing=vec3(fold.x,1.-abs(fold.x)-abs(fold.y),fold.y);
  if(facing.y<0.) facing.xz=(1.-abs(facing.zx))*vec2(facing.x<0.?-1.:1.,facing.z<0.?-1.:1.);
  facing=normalize(facing);
  bool mine=gl_InstanceID==driven;
  float stir=fract(look.x);
  bool going=stir>.005;
  if((mine||going)&&placed.w==${parts.wheel}){
    vec4 axle=axles[int(look.x)];
    vec3 hub=vec3(own.x>0.?axle.x:axle.y,axle.z,sign(own.z)*axle.w), arm=own-hub;
    float rolled=mine?(own.x>0.?helm.y:rearRolled)/axle.z:(stir-.01)/.98*6.2831853, c=cos(rolled), s=sin(rolled);
    arm.xy=vec2(arm.x*c+arm.y*s,arm.y*c-arm.x*s);
    facing.xy=vec2(facing.x*c+facing.y*s,facing.y*c-facing.x*s);
    if(mine&&own.x>0.){
      c=cos(helm.x); s=sin(helm.x);
      arm.xz=vec2(arm.x*c+arm.z*s,arm.z*c-arm.x*s);
      facing.xz=vec2(facing.x*c+facing.z*s,facing.z*c-facing.x*s);
    }
    if(mine) hub.y+=own.x>0.?(own.z>0.?hop.x:hop.y):(own.z>0.?hop.z:hop.w);
    own=hub+arm;
  }
  float seed=fract(look.y);
  float open=placed.w==${parts.inside}||placed.w==${parts.wheel}?0.:1.;
  float cover=winter*open*smoothstep(.3,.8,facing.y)*step(.55,own.y)*step(seed*seed,.72);
  // The whole upper body rises with the snow, so no seam opens beside it.
  float depth=winter*open*step(seed*seed,.72)*smoothstep(.72,.98,own.y);
  vec3 body=own+vec3(0.,depth*(.04+.04*seed+.012*sin(own.x*5.+seed*40.)*cos(own.z*4.)),0.);
`;

function dress(
  shader: T.WebGLProgramParametersWithUniforms,
  uniforms: Record<string, T.IUniform>,
  models: number,
  fragment?: "body" | "glass",
) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader =
    vertexHead.replaceAll("MODELS", String(models)) +
    shader.vertexShader
      .replace(
        "void main() {",
        `void main() {
          ${fetchVertex}
          part=float(placed.w);
          onSheet=vec2(turned.zw)/32767.;
          if(placed.w==${parts.plate}){
            float n=floor(seed*16.);
            onSheet=(vec2(mod(n,4.),floor(n/4.))+vec2(onSheet.x,1.-onSheet.y))/vec2(${plateGrid.columns}.,${plateGrid.rows}.);
          }
          paint=paintOf(int(look.y)%32);
          carPoint=vec4(own,seed);
          braking=own.x<0.?(mine?helm.z:look.y>31.9?1.:0.):0.;
          powder=cover; clad=cladding[int(look.x)];`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        "vec3 objectNormal=swing(facing);",
      )
      .replace(
        "#include <begin_vertex>",
        fragment
          ? "vec3 transformed=swing(body)+spot.xyz;"
          : // The shadow of a car on its way goes with it, outside the shadow maps.
            "vec3 transformed=mine||going?vec3(0.,-9999.,0.):swing(body)+spot.xyz;",
      );
  if (!fragment) return;
  const clear = fragment === "glass";
  shader.fragmentShader =
    `
    uniform sampler2D sheet, plates;
    uniform float winter;
    varying vec2 onSheet; varying vec4 paint; varying vec4 carPoint; varying float powder;
    flat varying float part, clad, braking;
    float dustNoise(vec3 p){
      vec3 q=sin(p*vec3(7.3,9.1,6.7)+carPoint.w*50.)+sin(p.yzx*vec3(17.1,13.3,19.7)+carPoint.w*20.)*.5;
      return .5+q.x*q.y*q.z*.18+q.x*.1;
    }
    ` +
    shader.fragmentShader
      .replace(
        "#include <map_fragment>",
        `
        int kind=int(part+.5);
        vec3 drawn=texture2D(sheet,onSheet).rgb;
        float painted=smoothstep(.35,.65,drawn.g), metal=smoothstep(.4,.6,drawn.b), rough=.62;
        float shade=drawn.r;
        vec3 trim=vec3(pow(shade,2.2))*mix(vec3(.85),vec3(1.25),metal);
        if(kind==${parts.panel}||kind==${parts.paint}){ painted=1.; shade=.94; metal=0.; }
        if(kind==${parts.trim}){ painted=0.; metal=0.; trim=vec3(.022); }
        // Black sills and arches of a small off-roader.
        if(kind==${parts.body}&&carPoint.y<clad){ painted*=0.; trim=vec3(.026)*shade; }
        vec3 body=mix(trim,paint.rgb*shade,painted);
        float polish=painted, sparkle=0.;
        if(kind==${parts.inside}){ body=trim*.55+.004; body=mix(body,paint.rgb*.1,painted); polish=0.; metal=0.; rough=.9; painted=0.; }
        if(kind==${parts.wheel}){
          float rim=smoothstep(.16,.4,shade);
          metal=max(metal,rim*.8); rough=mix(.88,.34,rim); painted=0.; polish=0.;
          body=mix(vec3(.011)+trim*.22,vec3(.5)*shade*shade*1.7,rim);
        }
        if(kind==${parts.lamp}){ body=pow(drawn,vec3(2.2))*1.15; polish=1.; painted=0.; metal=0.; rough=.3; }
        if(kind==${parts.plate}){ body=texture2D(plates,onSheet).rgb; polish=.15; painted=0.; metal=0.; rough=.45; }
        if(kind==${parts.glass}){ body=vec3(.006,.008,.0085); polish=1.; painted=0.; metal=0.; rough=.1; }
        float grime=smoothstep(.95,.18,carPoint.y)*(.04+.5*carPoint.w*carPoint.w*carPoint.w)+.05*carPoint.w;
        grime*=.45+.9*dustNoise(carPoint.xyz);
        grime=clamp(grime*(1.+winter*1.6),0.,.85)*(kind==${parts.inside}?0.:kind==${parts.wheel}?.14:1.);
        // Little light reaches the lower edge of the body.
        body*=1.-.4*smoothstep(.36,.14,carPoint.y);
        body=mix(body,mix(vec3(.15,.13,.105),vec3(.36,.36,.36),winter),grime*.5);
        float snowed=smoothstep(.25,.75,powder*1.25-.3*dustNoise(carPoint.xyz*.7));
        body=mix(body,vec3(.88,.905,.94),snowed);
        diffuseColor.rgb=body;
        ${clear ? "diffuseColor.a=max(snowed,mix(.6,.76,carPoint.w));" : ""}
        polish*=(1.-.6*grime)*(1.-snowed);
        metal=max(metal,painted*paint.a)*(1.-snowed)*(1.-grime);
        rough=mix(mix(rough,.42,painted),.9,snowed);
      `,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `if(kind==${parts.lamp}) totalEmissiveRadiance+=vec3(5.,.12,.05)*braking*smoothstep(.12,.4,drawn.r-drawn.g);`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        "float roughnessFactor=rough;",
      )
      .replace(
        "#include <metalnessmap_fragment>",
        "float metalnessFactor=metal;",
      )
      .replace(
        "#include <lights_physical_fragment>",
        `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat=polish;
          material.clearcoatRoughness=mix(.03,.3,grime);
        #else
          material.roughness=mix(material.roughness,.14,polish*(1.-painted*.6));
        #endif`,
      )
      .replace(
        "#include <lights_fragment_maps>",
        // The sky's soft light already comes from the scene's probe.
        T.ShaderChunk.lights_fragment_maps.replace(
          "iblIrradiance += getIBLIrradiance( geometryNormal );",
          "",
        ),
      )
      .replace(
        "#include <opaque_fragment>",
        clear
          ? // Reflections keep their full strength on glass that lets light through.
            "gl_FragColor=vec4(outgoingLight,min(1.,diffuseColor.a));"
          : "#include <opaque_fragment>",
      );
}

async function inflated(address: string, signal: AbortSignal) {
  const file = await fetch(address, { signal });
  if (!file.ok) throw new Error(`${address} answered ${file.status}`);
  return new Response(
    file.body!.pipeThrough(new DecompressionStream("gzip")),
  ).arrayBuffer();
}

/** Every car of the district, each drawn with as much detail as its distance deserves. */
export async function carFleet(
  cars: Car[],
  ground: (x: number, z: number) => number,
  snow: { value: number },
  mirror: Reflections,
  phone: boolean,
  signal: AbortSignal,
) {
  const group = new T.Group();
  const [packed, sheet] = await Promise.all([
    inflated("/cars/models.bin", signal),
    new Pictures(false).loadAsync(`/cars/sheet${phone ? "-phone" : ""}.webp`).then((map) => {
      map.anisotropy = phone ? 4 : 8;
      return map;
    }),
  ]);
  signal.throwIfAborted();
  const models = carModels(packed);
  const plates = licencePlates(phone);
  plates.flipY = false;
  const wagon = models.findIndex((m) => m.name === "wagon");
  const helm = { value: new T.Vector3() },
    rearRolled = { value: 0 },
    hop = { value: new T.Vector4() },
    axles = { value: models.map((m) => new T.Vector4(...axlesOf(m))) };
  const levels = models[0].levels.map((_, level) => {
    const { texture, glass, count } = shapesTexture(models, level);
    const uniforms = {
      shapes: { value: texture },
      vertexCount: { value: count },
      cladding: {
        value: models.map((m) => (m.name === "crossover" ? 0.4 : 0)),
      },
      axles,
      helm,
      rearRolled,
      hop,
      // Which of the cars of this level someone drives.
      driven: { value: -1 },
      winter: snow,
      sheet: { value: sheet },
      plates: { value: plates },
    };
    const near = level === 0;
    const spot = new T.InstancedBufferAttribute(
        new Float32Array(cars.length * 4),
        4,
      ),
      look = new T.InstancedBufferAttribute(
        new Float32Array(cars.length * 4),
        4,
      );
    const counts = { seen: 0, all: 0 };
    // Places come from the store; three.js only counts these.
    const blank = new T.BufferAttribute(new Uint8Array(count * 3), 3);
    const depth = new T.MeshDepthMaterial();
    depth.onBeforeCompile = (s) => dress(s, uniforms, models.length);
    depth.customProgramCacheKey = () => "car depth";
    const layer = (from: number, to: number, clear: boolean) => {
      const geometry = new T.InstancedBufferGeometry();
      geometry.setAttribute("position", blank);
      geometry.setAttribute("normal", blank);
      geometry.setAttribute("spot", spot);
      geometry.setAttribute("look", look);
      geometry.setDrawRange(from, to - from);
      geometry.instanceCount = 0;
      const material = mirror.use(
        level < 2
          ? new T.MeshPhysicalMaterial({ clearcoat: 1 })
          : new T.MeshStandardMaterial(),
      );
      if (clear)
        Object.assign(material, {
          transparent: true,
          depthWrite: false,
          side: T.DoubleSide,
          userData: { hollow: true },
          blending: T.CustomBlending,
          blendSrc: T.OneFactor,
          blendDst: T.OneMinusSrcAlphaFactor,
        });
      // The body is an open shell, so its lit side has to cast the shadow.
      material.shadowSide = T.DoubleSide;
      material.onBeforeCompile = (s) =>
        dress(s, uniforms, models.length, clear ? "glass" : "body");
      material.customProgramCacheKey = () => `car ${level < 2} ${clear}`;
      const mesh = new T.Mesh(geometry, material);
      mesh.customDepthMaterial = depth;
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.name = `cars ${level}${clear ? " glass" : ""}`;
      if (clear) mesh.renderOrder = 5;
      // Those in sight come first. The others only cast shadows.
      mesh.onBeforeRender = () => void (geometry.instanceCount = counts.seen);
      mesh.onBeforeShadow = () => void (geometry.instanceCount = counts.all);
      group.add(mesh);
      return mesh;
    };
    const meshes = near
      ? [layer(glass, count, false), layer(0, glass, true)]
      : [layer(0, count, false)];
    return {
      meshes,
      spot,
      look,
      texture,
      depth,
      counts,
      driven: uniforms.driven,
      /** How many of those in sight are on their way. */
      stirring: { value: 0 },
    };
  });
  let rows: Float32Array;
  function place(list: Car[]) {
    rows = new Float32Array(list.length * 8);
    list.forEach(([x, z, heading, model, paint, moving], i) => {
      const c = Math.cos(heading),
        s = -Math.sin(heading);
      const rise = (dx: number, dz: number) =>
        (ground(x + dx, z + dz) - ground(x - dx, z - dz)) / 2;
      const luck =
        Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
      // Snow rests on cars with a low seed, never on one that is driven.
      const seed = moving ? 0.87 + luck * 0.12 : luck;
      // Some sedans are estates of the same length.
      const shape = model === 1 && (luck * 53) % 1 < 0.2 ? wagon : model;
      rows.set(
        [
          x,
          ground(x, z) + 0.004,
          z,
          heading,
          shape,
          paint + Math.min(0.999, seed),
          rise(c * 1.4, s * 1.4) / 1.4,
          rise(-s * 0.7, c * 0.7) / 0.7,
        ],
        i * 8,
      );
    });
  }
  place(cars);
  const reach = phone ? [10, 34, 110, 1800] : [20, 60, 220, 3400];
  const eye = new T.Vector3(Infinity, 0, 0);
  // The one that is driven, those that moved, and where each of them is drawn.
  let driven = -1;
  const awake = new Map<number, [level: number, place: number]>();
  const write = ({ spot, look }: (typeof levels)[0], n: number, i: number) => {
    for (let k = 0; k < 4; k++) {
      spot.array[n * 4 + k] = rows[i + k];
      look.array[n * 4 + k] = rows[i + 4 + k];
    }
  };
  function nearby(x: number, z: number, limit: number) {
    const found: number[] = [];
    for (let i = 0; i < rows.length; i += 8)
      if (Math.abs(rows[i] - x) < limit && Math.abs(rows[i + 2] - z) < limit)
        found.push(i / 8);
    return found;
  }
  const halves = models.map(({ size, shape }): [number, number] => [
    size[0] / 2,
    shape.wide,
  ]);
  const fleet: Fleet = {
    nearby,
    row: (n) => rows.subarray(n * 8, n * 8 + 8),
    halves,
    heights: models.map(({ size }) => size[2]),
  };
  let sorted = 0,
    hiding: ((x: number, z: number, heading: number) => boolean) | undefined,
    looked = -1;
  return Object.assign(group, {
    /** Half of the length and of the width of each model. */
    halves,
    /** How tall each model stands. */
    heights: models.map(({ size }) => size[2]),
    fleet,
    /** Those that are on the road, not parked. */
    restless: cars.flatMap(([, , , , , moving], n) => (moving ? [n] : [])),
    /** The resting cars within a distance: x, y, z, heading, model, seed and the slope both ways. */
    around: (x: number, z: number, limit: number) =>
      nearby(x, z, limit)
        .filter((n) => !awake.has(n))
        .map(fleet.row)
        .filter((row) => !hiding?.(row[0], row[2], row[3])),
    /** Draws the cars that move where they are now. Nobody drives without a `car`. */
    steer(car: number, moving: Iterable<number>, at?: Helm) {
      if (at) {
        helm.value.set(at.steer, at.rolled, Number(at.braking));
        rearRolled.value = at.rolledRear;
        hop.value.fromArray(at.hop);
      }
      const stirring = new Set(moving);
      if (car >= 0) stirring.add(car);
      const others =
        car !== driven ||
        stirring.size !== awake.size ||
        [...stirring].some((n) => !awake.has(n));
      driven = car;
      if (others) {
        awake.clear();
        for (const n of stirring) awake.set(n, [-1, 0]);
        // Sorted anew with the next view.
        looked = -1;
        return;
      }
      for (const [car, [level, n]] of awake)
        if (level >= 0) write(levels[level], n, car * 8);
      for (const { spot, look, stirring } of levels) {
        if (!stirring.value) continue;
        for (const a of [spot, look]) {
          // They come first in every list.
          a.addUpdateRange(0, stirring.value * 4);
          a.needsUpdate = true;
        }
      }
    },
    /**
     * Sorts the cars by their distance from the eye. Says whether other ones than before
     * cast a shadow.
     */
    follow(
      sight: Sight,
      at: T.Vector3,
      hidden?: (x: number, z: number, heading: number) => boolean,
    ) {
      const moved = eye.distanceTo(at);
      const above = hidden ? 0.4 : Math.max(2, at.y * 0.05);
      const same = moved < above && hidden === hiding;
      // Those on their way come closer and go away by themselves.
      if (awake.size > 1 && performance.now() - sorted > 220) looked = -1;
      if (same && looked === sight.turn) return false;
      looked = sight.turn;
      sorted = performance.now();
      if (!same) eye.copy(at);
      hiding = hidden;
      for (const n of awake.keys()) awake.set(n, [-1, 0]);
      const limits = reach.map((r) => r ** 2);
      const found = levels.map(() => ({
        going: [] as number[],
        seen: [] as number[],
        rest: [] as number[],
      }));
      for (let i = 0; i < rows.length; i += 8) {
        const d =
          (rows[i] - eye.x) ** 2 +
          (rows[i + 1] - eye.y) ** 2 +
          (rows[i + 2] - eye.z) ** 2;
        const level = limits.findIndex((l) => d < l);
        if (level < 0) continue;
        if (d < 900 && hidden?.(rows[i], rows[i + 2], rows[i + 3])) continue;
        const { going, seen, rest } = found[level];
        if (awake.size && awake.has(i / 8)) {
          // They cast no shadow into the maps, and may soon come into sight.
          if (i / 8 === driven || sight.sees(rows[i], rows[i + 1], rows[i + 2], 12))
            going.push(i);
          continue;
        }
        (sight.sees(rows[i], rows[i + 1], rows[i + 2], 3) ? seen : rest).push(
          i,
        );
      }
      levels.forEach((all, level) => {
        const { meshes, spot, look, counts } = all;
        const { going, seen, rest } = found[level];
        counts.seen = going.length + seen.length;
        counts.all = counts.seen + rest.length;
        all.driven.value = -1;
        all.stirring.value = going.length;
        [...going, ...seen, ...rest].forEach((i, n) => {
          write(all, n, i);
          if (!awake.size || !awake.has(i / 8)) return;
          awake.set(i / 8, [level, n]);
          if (i / 8 === driven) all.driven.value = n;
        });
        for (const mesh of meshes) {
          mesh.geometry.instanceCount = counts.all;
          mesh.visible = counts.all > 0;
        }
        for (const a of [spot, look]) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, counts.all * 4);
          a.needsUpdate = true;
        }
      });
      return !same;
    },
    dispose() {
      sheet.dispose();
      plates.dispose();
      for (const l of levels) {
        l.texture.dispose();
        l.depth.dispose();
      }
    },
  });
}
