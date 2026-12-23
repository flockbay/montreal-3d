import * as T from "three";
import { carDetails, carMesh, carModels, views } from "./carShapes.ts";
import { carSheets, onSheet, plateGrid, sheet } from "./carSkins.ts";
import type { Reflections } from "./reflections";

/** x, z, heading, model, paint, moving. */
export type Car = [number, number, number, number, number, number];

const paints = [
  "#e9e9e6",
  "#0d0e10",
  "#33363a",
  "#a4a8ac",
  "#63676b",
  "#1c4480",
  "#8c1519",
  "#15233c",
  "#2b4538",
  "#9f957f",
  "#bd5320",
];

// Fields of a vertex in the shared store, two texels each.
const storeWidth = 2048;

function shapesTexture(level: number) {
  const meshes = carModels.map((m) => carMesh(m, level));
  const count = meshes[0].positions.length / 4;
  const rows = Math.ceil((count * meshes.length * 2) / storeWidth);
  const store = new Float32Array(rows * storeWidth * 4);
  meshes.forEach((mesh, m) => {
    for (let i = 0; i < count; i++) {
      const [x, y, z, view] = mesh.positions.slice(i * 4, i * 4 + 4);
      const [u, v] = onSheet(carModels[m], m, view, [
        mesh.uvs[i * 2],
        mesh.uvs[i * 2 + 1],
      ]);
      const plate = view === views.plate ? 2 : 0;
      store.set(
        [
          x,
          y,
          z,
          u / sheet.width + plate,
          ...mesh.normals.slice(i * 3, i * 3 + 3),
          1 - v / sheet.height,
        ],
        (m * count + i) * 8,
      );
    }
  });
  const texture = new T.DataTexture(
    store,
    storeWidth,
    rows,
    T.RGBAFormat,
    T.FloatType,
  );
  texture.needsUpdate = true;
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute(
    "position",
    new T.BufferAttribute(
      Float32Array.from({ length: count * 3 }, (_, i) => (i % 3 ? 0 : i / 3)),
      3,
    ),
  );
  // The store holds the real normals; without this one three.js shades flat.
  geometry.setAttribute("normal", geometry.attributes.position);
  geometry.setIndex(meshes[0].indices);
  return { texture, geometry, count };
}

const vertexHead = `
  uniform highp sampler2D shapes;
  uniform float vertexCount, winter;
  attribute vec4 spot;
  attribute vec4 look;
  varying vec2 onSheet;
  varying vec3 paint;
  varying vec4 carPoint;
  varying float powder, lid;
  uniform vec4 hoods[${carModels.length}];
  varying vec4 hood;
  vec4 stored(int n){ return texelFetch(shapes,ivec2(n%${storeWidth},n/${storeWidth}),0); }
  vec3 swing(vec3 p){
    p.xy=vec2(p.x-p.y*look.z,p.y+p.x*look.z);
    p.zy=vec2(p.z-p.y*look.w,p.y+p.z*look.w);
    float c=cos(spot.w),s=sin(spot.w);
    return vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);
  }
  vec3 paintOf(int n){
    ${paints
      .map(
        (p, i) =>
          `if(n==${i})return vec3(${new T.Color(p)
            .toArray()
            .map((v) => v.toFixed(4))
            .join()});`,
      )
      .join("\n")}
    return vec3(.5);
  }
`;
const fetchVertex = `
  int slot=(int(look.x)*int(vertexCount)+int(position.x+.5))*2;
  vec4 shapeA=stored(slot),shapeB=stored(slot+1);
  float seed=fract(look.y);
  float cover=winter*smoothstep(.35,.85,shapeB.y)*step(.6,shapeA.y)*step(seed*seed,.72);
  vec3 body=shapeA.xyz+vec3(0.,cover*(.05+.05*seed+.018*sin(shapeA.x*5.+seed*40.)*cos(shapeA.z*4.)),0.);
`;

function dress(
  shader: T.WebGLProgramParametersWithUniforms,
  uniforms: Record<string, T.IUniform>,
  surface: boolean,
) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader =
    vertexHead +
    shader.vertexShader
      .replace(
        "void main() {",
        `void main() {
          ${fetchVertex}
          float plateOf=floor(seed*16.);
          onSheet=vec2(shapeA.w>1.?shapeA.w-2.+mod(plateOf,4.)*${(plateGrid.width / sheet.width).toFixed(8)}:shapeA.w,
                       shapeA.w>1.?shapeB.w-floor(plateOf/4.)*${(plateGrid.height / sheet.height).toFixed(8)}:shapeB.w);
          paint=paintOf(int(look.y));
          carPoint=vec4(shapeA.xyz,seed);
          powder=cover; lid=shapeB.y; hood=hoods[int(look.x)];`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        "vec3 objectNormal=swing(shapeB.xyz);",
      )
      .replace(
        "#include <begin_vertex>",
        "vec3 transformed=swing(body)+spot.xyz;",
      );
  if (!surface) return;
  shader.fragmentShader =
    `
    uniform sampler2D sheetColour, sheetFinish;
    uniform float winter;
    varying vec2 onSheet; varying vec3 paint; varying vec4 carPoint; varying float powder, lid; varying vec4 hood;
    float dustNoise(vec3 p){
      vec3 q=sin(p*vec3(7.3,9.1,6.7)+carPoint.w*50.)+sin(p.yzx*vec3(17.1,13.3,19.7)+carPoint.w*20.)*.5;
      return .5+q.x*q.y*q.z*.18+q.x*.1;
    }
    ` +
    shader.fragmentShader
      .replace(
        "#include <map_fragment>",
        `
        vec4 drawn=texture2D(sheetColour,onSheet);
        vec3 finish=texture2D(sheetFinish,onSheet).rgb;
        float grime=smoothstep(.95,.18,carPoint.y)*(.1+.55*carPoint.w*carPoint.w)+.1*carPoint.w;
        grime*=.45+.9*dustNoise(carPoint.xyz);
        grime=clamp(grime*(1.+winter*1.1),0.,.85);
        vec3 body=drawn.rgb+paint*finish.r*finish.r;
        // The joint around the hood: two sides, its front edge and the cowl.
        float back=clamp((hood.x-carPoint.x)/(hood.x-hood.y),0.,1.),
              across=abs(carPoint.z)/mix(hood.z,hood.w,back),
              lip=hood.x-.1*across*across;
        float joint=min(max(abs(abs(carPoint.z)-mix(hood.z,hood.w,back)),max(hood.y-carPoint.x,carPoint.x-lip)),
                        max(abs(carPoint.x-lip),(across-1.)*hood.z));
        float pixel=max(fwidth(carPoint.x),fwidth(carPoint.z));
        body*=1.-.93*(1.-smoothstep(.0022,.0036+pixel,joint))*min(1.,.0045/pixel)*smoothstep(.35,.55,lid);
        // Little light reaches the lower edge of the body.
        body*=1.-.45*smoothstep(.42,.16,carPoint.y);
        body=mix(body,mix(vec3(.15,.13,.105),vec3(.36,.36,.36),winter),grime*.5);
        float snowed=smoothstep(.25,.75,powder*1.25-.3*dustNoise(carPoint.xyz*.7));
        body=mix(body,vec3(.76,.81,.88),snowed);
        diffuseColor.rgb=body;
        float polish=finish.g*(1.-.6*grime)*(1.-snowed);
      `,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        "float roughnessFactor=mix(mix(.82,.42,finish.r),.3,finish.b);",
      )
      .replace(
        "#include <metalnessmap_fragment>",
        "float metalnessFactor=finish.b*(1.-snowed);",
      )
      .replace(
        "#include <lights_physical_fragment>",
        `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat=polish;
          material.clearcoatRoughness=mix(.035,.3,grime);
        #else
          material.roughness=mix(material.roughness,.12,polish*(1.-finish.r));
        #endif`,
      )
      .replace(
        "#include <lights_fragment_maps>",
        // The sky's soft light already comes from the scene's probe.
        T.ShaderChunk.lights_fragment_maps.replace(
          "iblIrradiance += getIBLIrradiance( geometryNormal );",
          "",
        ),
      );
}

/** Every car of the district, each drawn with as much detail as its distance deserves. */
export function carFleet(
  cars: Car[],
  ground: (x: number, z: number) => number,
  snow: { value: number },
  mirror: Reflections,
  phone: boolean,
) {
  const group = new T.Group();
  const { colour, finish } = carSheets(carModels, phone ? 0.5 : 1);
  const [sheetColour, sheetFinish] = [colour, finish].map((canvas, i) => {
    const texture = new T.CanvasTexture(canvas);
    if (!i) texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = phone ? 4 : 8;
    return texture;
  });
  const levels = Array.from({ length: carDetails }, (_, level) => {
    const { texture, geometry, count } = shapesTexture(level);
    const uniforms = {
      shapes: { value: texture },
      vertexCount: { value: count },
      winter: snow,
      hoods: {
        value: carModels.map(
          ({ length, width, cabin }) =>
            new T.Vector4(
              length / 2 - 0.13,
              length / 2 - cabin[0] + 0.03,
              width * 0.36,
              width * 0.445,
            ),
        ),
      },
      sheetColour: { value: sheetColour },
      sheetFinish: { value: sheetFinish },
    };
    const near = level < 2;
    const material = mirror.use(
      near
        ? new T.MeshPhysicalMaterial({ clearcoat: 1 })
        : new T.MeshStandardMaterial(),
    );
    // The body is an open shell, so its lit side has to cast the shadow.
    material.shadowSide = T.DoubleSide;
    material.onBeforeCompile = (s) => dress(s, uniforms, true);
    material.customProgramCacheKey = () => "car" + near;
    const depth = new T.MeshDepthMaterial();
    depth.onBeforeCompile = (s) => dress(s, uniforms, false);
    depth.customProgramCacheKey = () => "car depth";
    const spot = new T.InstancedBufferAttribute(
        new Float32Array(cars.length * 4),
        4,
      ),
      look = new T.InstancedBufferAttribute(
        new Float32Array(cars.length * 4),
        4,
      );
    geometry.setAttribute("spot", spot);
    geometry.setAttribute("look", look);
    geometry.instanceCount = 0;
    const mesh = new T.Mesh(geometry, material);
    mesh.customDepthMaterial = depth;
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = "cars " + level;
    group.add(mesh);
    return { mesh, geometry, spot, look, texture, depth };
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
      rows.set(
        [
          x,
          ground(x, z) + 0.004,
          z,
          heading,
          model,
          paint + Math.min(0.999, seed),
          rise(c * 1.4, s * 1.4) / 1.4,
          rise(-s * 0.7, c * 0.7) / 0.7,
        ],
        i * 8,
      );
    });
  }
  place(cars);
  const reach = phone ? [12, 34, 110, 1800] : [22, 64, 240, 3400];
  const eye = new T.Vector3(Infinity, 0, 0);
  let hiding: ((x: number, z: number, heading: number) => boolean) | undefined;
  return Object.assign(group, {
    /** Leaves out the cars that stand where `blocked` says they cannot. */
    keep(blocked: (car: Car) => boolean) {
      place(cars.filter((c) => !blocked(c)));
      eye.x = Infinity;
    },
    /** Sorts the cars by their distance from the eye. */
    follow(
      at: T.Vector3,
      hidden?: (x: number, z: number, heading: number) => boolean,
    ) {
      const moved = eye.distanceTo(at);
      const above = hidden ? 0.4 : Math.max(2, at.y * 0.05);
      if (moved < above && hidden === hiding) return false;
      eye.copy(at);
      hiding = hidden;
      const limits = reach.map((r) => r ** 2);
      const counts = levels.map(() => 0);
      for (let i = 0; i < rows.length; i += 8) {
        const d =
          (rows[i] - at.x) ** 2 +
          (rows[i + 1] - at.y) ** 2 +
          (rows[i + 2] - at.z) ** 2;
        const level = limits.findIndex((l) => d < l);
        if (level < 0) continue;
        if (d < 900 && hidden?.(rows[i], rows[i + 2], rows[i + 3])) continue;
        const { spot, look } = levels[level];
        const n = counts[level]++ * 4;
        for (let k = 0; k < 4; k++) {
          spot.array[n + k] = rows[i + k];
          look.array[n + k] = rows[i + 4 + k];
        }
      }
      levels.forEach(({ geometry, spot, look, mesh }, i) => {
        geometry.instanceCount = counts[i];
        mesh.visible = counts[i] > 0;
        for (const a of [spot, look]) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, counts[i] * 4);
          a.needsUpdate = true;
        }
      });
      return true;
    },
    dispose() {
      sheetColour.dispose();
      sheetFinish.dispose();
      for (const l of levels) {
        l.texture.dispose();
        l.depth.dispose();
      }
    },
  });
}
