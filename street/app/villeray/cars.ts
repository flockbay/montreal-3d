import * as T from "three";
import { carModels, isWheel, parts, scale, stride, unit, type CarModel } from "./carModels.ts";
import { shownOnce } from "./pictures.ts";
import { licencePlates, permits, plateChoice, plateReading } from "./plates.ts";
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

/** The colours of the wheels, from bright alloy to black ones. */
const rims = ["#c9cbcd", "#a7a9ab", "#8b8d90", "#55575a", "#1b1c1e"];
/** The model that wears a lamp on its roof when it is a taxi. */
const taxi = "camry";

const storeWidth = 2048;

/** Every model of a level: its vertices, and its triangles padded to the same number. */
function shapesTexture(models: CarModel[], level: number) {
  const shapes = models.map((m) => m.levels[level]);
  const clear = Math.max(...shapes.map((s) => s.clear.length)),
    count = clear + Math.max(...shapes.map((s) => s.rest.length));
  const vertices = shapes.reduce((n, s) => n + s.vertices.length / stride, 0);
  const points = new Int16Array(Math.ceil((vertices * 2) / storeWidth) * storeWidth * 4),
    corners = new Uint16Array(Math.ceil((count * shapes.length) / storeWidth) * storeWidth);
  const first: number[] = [];
  let at = 0;
  shapes.forEach((s, m) => {
    first.push(at);
    points.set(s.vertices, at * stride);
    corners.set(s.clear, m * count);
    corners.set(s.rest, m * count + clear);
    at += s.vertices.length / stride;
  });
  const texture = (
    data: Int16Array | Uint16Array,
    wide: number,
    format: T.PixelFormat,
    type: T.TextureDataType,
    inside: T.PixelFormatGPU,
  ) => {
    const made = new T.DataTexture(
      data as Int16Array<ArrayBuffer>,
      storeWidth,
      data.length / wide / storeWidth,
      format,
      type,
    );
    made.internalFormat = inside;
    made.needsUpdate = true;
    return shownOnce(made);
  };
  return {
    points: texture(points, 4, T.RGBAIntegerFormat, T.ShortType, "RGBA16I"),
    corners: texture(corners, 1, T.RedIntegerFormat, T.UnsignedShortType, "R16UI"),
    first,
    clear,
    count,
  };
}

const colours = (list: string[], share: (i: number) => number) =>
  list
    .map(
      (p, i) =>
        `if(n==${i})return vec4(${[...new T.Color(p).toArray(), share(i)]
          .map((v) => v.toFixed(4))
          .join()});`,
    )
    .join("\n");

const vertexHead = `
  uniform highp isampler2D points;
  uniform highp usampler2D corners;
  uniform float winter;
  uniform int vertexCount, firstVertex[MODELS];
  uniform float cladding[MODELS];
  uniform vec2 tints[MODELS];
  uniform vec4 axles[MODELS];
  uniform int driven, taxi;
  // Which share of each model wears a commercial plate, and which a green one.
  uniform vec2 permits[MODELS];
  // A car on its way has a fraction beside its model: how far its wheels have turned.
  uniform vec3 helm;
  // How far the rear wheels of the driven car have rolled, and how far each of its wheels moves up.
  uniform float rearRolled;
  uniform vec4 hop;
  attribute vec4 spot;
  attribute vec4 look;
  varying vec4 paint;
  varying vec4 carPoint;
  varying vec4 marks;
  varying vec3 arm;
  flat varying vec4 rimPaint;
  flat varying float part, clad, braking, lit;
  ivec4 stored(int n){ return texelFetch(points,ivec2(n%${storeWidth},n/${storeWidth}),0); }
  vec3 swing(vec3 p){
    p.xy=vec2(p.x-p.y*look.z,p.y+p.x*look.z);
    p.zy=vec2(p.z-p.y*look.w,p.y+p.z*look.w);
    float c=cos(spot.w),s=sin(spot.w);
    return vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);
  }
  vec4 paintOf(int n){
    ${colours(paints, (i) => flakes[i])}
    return vec4(.5);
  }
  vec4 rimOf(int n){
    ${colours(rims, (i) => (i === rims.length - 1 ? 0.15 : 0.9))}
    return vec4(.5);
  }
  ${plateChoice}
`;
const wheelParts = Object.values(parts).filter(isWheel);
const fetchVertex = `
  int model=int(look.x), corner=model*vertexCount+gl_VertexID;
  int slot=(firstVertex[model]+int(texelFetch(corners,ivec2(corner%${storeWidth},corner/${storeWidth}),0).r))*2;
  ivec4 placed=stored(slot),turned=stored(slot+1);
  vec3 own=vec3(placed.xyz)/${scale}.;
  vec2 fold=vec2(turned.xy)/${unit}.;
  vec3 facing=vec3(fold.x,1.-abs(fold.x)-abs(fold.y),fold.y);
  if(facing.y<0.) facing.xz=(1.-abs(facing.zx))*vec2(facing.x<0.?-1.:1.,facing.z<0.?-1.:1.);
  facing=normalize(facing);
  float seed=fract(look.y);
  bool mine=gl_InstanceID==driven;
  float stir=fract(look.x);
  bool going=stir>.005;
  bool wheel=placed.w>=${Math.min(...wheelParts)}&&placed.w<=${Math.max(...wheelParts)};
  vec3 still=own, reach=vec3(0.);
  if(wheel){
    vec4 axle=axles[model];
    vec3 hub=vec3(own.x>0.?axle.x:axle.y,axle.z,sign(own.z)*axle.w);
    reach=own-hub;
    if(mine||going){
      vec3 turning=reach;
      float rolled=mine?(own.x>0.?helm.y:rearRolled)/axle.z:(stir-.01)/.98*6.2831853, c=cos(rolled), s=sin(rolled);
      turning.xy=vec2(turning.x*c+turning.y*s,turning.y*c-turning.x*s);
      facing.xy=vec2(facing.x*c+facing.y*s,facing.y*c-facing.x*s);
      if(mine&&own.x>0.){
        c=cos(helm.x); s=sin(helm.x);
        turning.xz=vec2(turning.x*c+turning.z*s,turning.z*c-turning.x*s);
        facing.xz=vec2(facing.x*c+facing.z*s,facing.z*c-facing.x*s);
      }
      if(mine) hub.y+=own.x>0.?(own.z>0.?hop.x:hop.y):(own.z>0.?hop.z:hop.w);
      own=hub+turning;
    }
  }
  bool cab=model==taxi&&fract(seed*37.)<.12;
  if(placed.w==${parts.taxi}&&!cab) own=vec3(0.,.5,0.);
  float open=placed.w==${parts.inside}||wheel?0.:1.;
  float cover=winter*open*smoothstep(.3,.8,facing.y)*step(.55,own.y)*step(seed*seed,.72);
  // The whole upper body rises with the snow, so no seam opens beside it.
  float depth=winter*open*step(seed*seed,.72)*smoothstep(.72,.98,own.y);
  vec3 body=own+vec3(0.,depth*(.04+.04*seed+.012*sin(own.x*5.+seed*40.)*cos(own.z*4.)),0.);
`;

/** What each part is made of. Sets the colour, how rough it is, and what lies over it. */
const surfaces = `
  int kind=int(part+.5);
  vec2 spotOnPlate=vec2(marks.x,1.-marks.y)*vec2(512.,256.), plateX=dFdx(spotOnPlate), plateY=dFdy(spotOnPlate);
  vec3 body=paint.rgb;
  float metal=0., rough=.7, polish=0., painted=0., held=marks.x;
  float dust=dustNoise(carPoint.xyz);
  if(kind==${parts.paint}&&carPoint.y>=clad){ painted=1.; polish=1.; rough=.42; metal=paint.a; }
  else if(kind==${parts.paint}||kind==${parts.trim}){ body=vec3(.02); }
  else if(kind==${parts.glass}){ body=vec3(.004,.0055,.0055); rough=.04; polish=1.; }
  else if(kind==${parts.lens}){ body=vec3(.02); rough=.05; polish=1.; }
  else if(kind==${parts.red}){ body=vec3(.07,.001,.0015); rough=.08; polish=1.; }
  else if(kind==${parts.tyre}){
    float away=length(arm.xy);
    body=vec3(.0135); rough=.86;
    // Raised rings on the side and grooves around the tread.
    body*=1.+.5*smoothstep(.012,.0,abs(away-.8))+.35*smoothstep(.01,.0,abs(away-.9));
    float groove=smoothstep(.35,.0,abs(fract(arm.z*26.)-.5))*smoothstep(.955,.975,away);
    held*=1.-.75*groove;
  }
  else if(kind==${parts.rim}){ body=rimPaint.rgb*.8; metal=rimPaint.a; rough=.3; polish=.5;
    #ifndef USE_CLEARCOAT
      // From farther away the wheel is a flat disc, with its spokes drawn on.
      float away=length(arm.xy);
      float open=smoothstep(.35,-.1,cos(atan(arm.y,arm.x)*5.))*smoothstep(.16,.2,away)*smoothstep(.62,.57,away);
      body*=1.-.93*open; metal*=1.-open; rough=mix(rough,.9,open); polish*=1.-open;
    #endif
  }
  else if(kind==${parts.disc}){ body=vec3(.3,.29,.28); metal=.85; rough=.42; }
  else if(kind==${parts.plate}){
    int row=int(marks.z+.5);
    body=plateColour(stamped(spotOnPlate,plateX,plateY,row),row); rough=.4; polish=.15; held=1.;
  }
  else if(kind==${parts.inside}){ body=mix(vec3(.022,.022,.024),vec3(.12,.1,.08),step(.8,fract(carPoint.w*7.))*smoothstep(1.,.8,carPoint.y)); rough=.85; }
  else if(kind==${parts.gloss}){ body=vec3(.007); rough=.12; polish=1.; }
  else if(kind==${parts.chrome}){ body=vec3(.72,.73,.74); metal=1.; rough=.09; }
  else if(kind==${parts.lamp}){ body=vec3(.74,.75,.77); metal=.85; rough=.2; held=max(held,.55); }
  else if(kind==${parts.mirror}){ body=vec3(.75); metal=1.; rough=.03; }
  else if(kind==${parts.glow}){ body=vec3(.75); rough=.25; }
  else if(kind==${parts.amber}){ body=vec3(.55,.16,.012); rough=.2; polish=1.; }
  else if(kind==${parts.bulb}){ body=vec3(.28,.01,.012); rough=.2; polish=.7; }
  else if(kind==${parts.taxi}){ body=vec3(.85,.84,.78); rough=.35; }
  // Strong colours are deeper than white and grey ones.
  body*=1.-.45*painted*(max(body.r,max(body.g,body.b))-min(body.r,min(body.g,body.b)))/max(.02,max(body.r,max(body.g,body.b)));
  // The back of a panel is the lining of the roof and the doors.
  if(!gl_FrontFacing&&painted>.5){ body=vec3(.035); painted=0.; polish=0.; metal=0.; rough=.9; }
  bool within=kind==${parts.inside};
  // Dust from the road below, streaks of salt in winter.
  float low=smoothstep(.95,.18,carPoint.y);
  float grime=low*(.03+.5*carPoint.w*carPoint.w*carPoint.w)+.035*carPoint.w;
  float streak=.5+.5*sin(carPoint.x*61.+sin(carPoint.x*23.+carPoint.w*9.)*2.+carPoint.y*3.);
  grime*=.45+.9*dust;
  grime+=winter*low*(.25+.5*fract(carPoint.w*13.))*(.35+.4*dust+.35*streak);
  grime=clamp(grime,0.,.8)*(within?0.:kind==${parts.rim}||kind==${parts.tyre}||kind==${parts.plate}?.5:1.);
  body=mix(body,mix(vec3(.13,.115,.095),vec3(.42,.42,.41),winter),grime*mix(.5,.75,winter));
  float snowed=smoothstep(.25,.75,marks.w*1.25-.3*dustNoise(carPoint.xyz*.7));
  body=mix(body,vec3(.88,.905,.94),snowed);
  diffuseColor.rgb=body;
  polish*=(1.-.75*grime)*(1.-snowed);
  metal*=(1.-snowed)*(1.-grime);
  rough=mix(mix(rough,.8,grime),.9,snowed);
  held=mix(held,1.,snowed*.6);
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
          marks=vec4(vec2(turned.zw)/${unit}.,tints[model].x>still.x?tints[model].y:.36,cover);
          if(placed.w==${parts.plate}) marks.z=float(plateOf(seed,permits[model],cab));
          paint=paintOf(int(look.y)%32);
          float taste=fract(seed*23.);
          // Many drive on plain black steel in winter.
          rimPaint=rimOf(winter>.5&&fract(seed*61.)<.4?${rims.length - 1}:int(taste*taste*${rims.length}.));
          carPoint=vec4(still,seed);
          arm=vec3(reach.xy/axles[model].z,reach.z);
          lit=mine||going?1.:0.;
          braking=still.x<0.?(mine?helm.z:look.y>31.9?1.:0.):0.;
          clad=cladding[model];`,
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
    ${plateReading}
    uniform float winter;
    varying vec4 paint; varying vec4 carPoint; varying vec4 marks; varying vec3 arm;
    flat varying vec4 rimPaint;
    flat varying float part, clad, braking, lit;
    float dustNoise(vec3 p){
      vec3 q=sin(p*vec3(7.3,9.1,6.7)+carPoint.w*50.)+sin(p.yzx*vec3(17.1,13.3,19.7)+carPoint.w*20.)*.5;
      return .5+q.x*q.y*q.z*.18+q.x*.1;
    }
    vec3 speck(vec3 p){
      p=fract(floor(p)*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33);
      return fract((p.xxy+p.yxx)*p.zyx)-.5;
    }
    ` +
    shader.fragmentShader
      .replace(
        "#include <map_fragment>",
        surfaces +
          (clear
            ? `diffuseColor.a=max(snowed,kind==${parts.lens}?.1:kind==${parts.red}?.72:marks.z);
               diffuseColor.rgb*=diffuseColor.a;`
            : ""),
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        #ifdef USE_CLEARCOAT
          if(kind==${parts.plate}){
            // The frame and the characters are pressed out of the sheet: their edges catch the light.
            int row=int(marks.z+.5);
            const float e=1.6;
            float near=1.-smoothstep(1.5,5.,length(plateX));
            vec2 rise=vec2(stamped(spotOnPlate-vec2(e,0.),plateX,plateY,row)-stamped(spotOnPlate+vec2(e,0.),plateX,plateY,row),
              stamped(spotOnPlate+vec2(0.,e),plateX,plateY,row)-stamped(spotOnPlate-vec2(0.,e),plateX,plateY,row));
            vec3 up=normalize(viewMatrix[1].xyz-normal*dot(viewMatrix[1].xyz,normal));
            normal=normalize(normal+(cross(up,normal)*rise.x+up*rise.y)*1.1*near);
          }
          if(painted>.5){
            // Flakes of metal under the coat, each turned its own way, as long as they are wider than a dot.
            float fine=1.-smoothstep(.25,.9,length(fwidth(carPoint.xyz))*330.);
            if(fine>0.) normal=normalize(normal+speck(carPoint.xyz*330.)*.34*fine*paint.a*(1.-grime));
          }
        #endif`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `if(kind==${parts.bulb}||kind==${parts.red}) totalEmissiveRadiance+=vec3(1.,.008,.005)*(2.6*braking+.08*lit*step(carPoint.x,0.));
         if(kind==${parts.glow}) totalEmissiveRadiance+=vec3(3.2,3.3,3.5)*lit;
         if(kind==${parts.lamp}) totalEmissiveRadiance+=vec3(.3)*lit*step(0.,carPoint.x);`,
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
          material.clearcoatRoughness=mix(.02,.35,grime);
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
        ) +
          `
          // Under the car, in the arches and in every gap there is little to see or to mirror.
          irradiance*=held;
          float mirrored=smoothstep(.12,.75,held);
          radiance*=mirrored;
          #ifdef USE_CLEARCOAT
            clearcoatRadiance*=mirrored;
          #endif`,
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
  const packed = await inflated(`/cars/models${phone ? "-phone" : ""}.bin`, signal);
  signal.throwIfAborted();
  const models = carModels(packed);
  const plates = licencePlates();
  // Twice itself, and those that stand in for it.
  const standIns = models.map((m, own) => [
    own,
    own,
    ...models.flatMap((other, n) => (other.instead === m.name ? [n] : [])),
  ]);
  const helm = { value: new T.Vector3() },
    rearRolled = { value: 0 },
    hop = { value: new T.Vector4() },
    axles = { value: models.map((m) => new T.Vector4(...axlesOf(m))) };
  const levels = models[0].levels.map((_, level) => {
    const { points, corners, first, clear: glass, count } = shapesTexture(models, level);
    const uniforms = {
      points: { value: points },
      corners: { value: corners },
      firstVertex: { value: first },
      vertexCount: { value: count },
      cladding: { value: models.map((m) => m.cladding ?? 0) },
      // Behind the front doors of the larger ones the windows are darker.
      tints: {
        value: models.map((m) => new T.Vector2(m.tint ? m.tint[0] : -9, m.tint ? m.tint[1] : 0)),
      },
      taxi: { value: models.findIndex((m) => m.name === taxi) },
      axles,
      helm,
      rearRolled,
      hop,
      // Which of the cars of this level someone drives.
      driven: { value: -1 },
      winter: snow,
      plates: { value: plates.drawn },
      serials: { value: plates.numbers },
      permits: { value: models.map((m) => new T.Vector2(...permits(m.name))) },
    };
    const near = level < 2;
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
        near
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
      // Panels and grilles are thin sheets, seen from both sides through a window or a gap.
      else if (near) material.side = T.DoubleSide;
      // The body is an open shell, so its lit side has to cast the shadow.
      material.shadowSide = T.DoubleSide;
      material.onBeforeCompile = (s) =>
        dress(s, uniforms, models.length, clear ? "glass" : "body");
      material.customProgramCacheKey = () => `car ${near} ${clear}`;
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
      textures: [points, corners],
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
      const kinds = standIns[model];
      const shape = kinds[Math.floor(((luck * 53) % 1) * kinds.length)];
      rows.set(
        [
          x,
          ground(x, z) + 0.004,
          z,
          heading,
          shape,
          // In whole steps, so that the lamps switched on beside it don't change it.
          paint + (Math.floor(Math.min(0.999, seed) * 4096) + 0.5) / 4096,
          rise(c * 1.4, s * 1.4) / 1.4,
          rise(-s * 0.7, c * 0.7) / 0.7,
        ],
        i * 8,
      );
    });
  }
  place(cars);
  const reach = phone ? [6, 15, 65, 150, 1800] : [9, 26, 75, 240, 3400];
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
    spruce(n) {
      const own = rows[n * 8 + 4],
        kinds = standIns.find((list) => list.includes(own))!;
      rows[n * 8 + 4] = kinds.find((k) => models[k].finest) ?? own;
    },
    halves,
    heights: models.map(({ size }) => size[2]),
  };
  let sorted = 0,
    hiding: ((x: number, z: number, heading: number) => boolean) | undefined,
    looked = -1;
  // How often other cars than before set off or came to rest.
  let stirs = 0;
  return Object.assign(group, {
    get stirs() {
      return stirs;
    },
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
        stirs++;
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
      const above = hidden ? 0.4 : Math.max(3, at.y * 0.05);
      const same = moved < above && hidden === hiding;
      // Those on their way come closer and go away by themselves.
      if (awake.size > 1 && performance.now() - sorted > 220) looked = -1;
      if (same && looked === sight.before) return false;
      looked = sight.before;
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
        // The driver looks at their own car all the time, from wherever the camera hangs.
        const level = i / 8 === driven ? 0 : limits.findIndex((l) => d < l);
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
      plates.drawn.dispose();
      plates.numbers.dispose();
      for (const l of levels) {
        for (const t of l.textures) t.dispose();
        l.depth.dispose();
      }
    },
  });
}
