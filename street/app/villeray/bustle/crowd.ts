import * as T from "three";
import { Pictures, shownOnce } from "../pictures.ts";
import type { Sight } from "../sight.ts";
import type { Move } from "./walkers.ts";
import { fine, peopleModels, texels, type PeopleModels } from "./peopleModels.ts";

/** One person where they are now, between two frames of their movements. */
export type Figure = {
  who: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  frames: [from: number, to: number, share: number];
  /** How the ground rises towards x and towards z. */
  slope: [number, number];
  /** As a share of the usual height. */
  tall: number;
  /** Sits on a bicycle. */
  riding: boolean;
};

/** What drawing needs to know of the people, whatever they do. */
type Bones = Pick<PeopleModels, "bones"> & { people: { joints: [number, number, number][] }[] };

const storeWidth = 2048;
/** People side by side in the picture of their clothes. */
const across = 8;
const limit = 80;

/** Gives every corner its place on the moving body. */
const posed = (models: Bones) => `
  uniform highp sampler2D poses;
  attribute vec4 spot;
  attribute vec4 look;
  attribute vec4 stance;
  mat3x4 bone(int frame, int which){
    ivec2 at=ivec2(int(look.x)*${models.bones * 3}+which*3,frame);
    return mat3x4(texelFetch(poses,at,0),texelFetch(poses,at+ivec2(1,0),0),texelFetch(poses,at+ivec2(2,0),0));
  }
  mat3x4 boneNow(int which){
    mat3x4 a=bone(int(look.y),which), b=bone(int(look.z),which);
    return a*(1.-look.w)+b*look.w;
  }
`;
const shapeHead = (models: Bones) => `
  uniform highp isampler2D shapes;
  uniform int cornerCount;
  varying vec2 onSheet;
  flat varying float hair;
  ${posed(models)}
  ivec4 stored(int n){ return texelFetch(shapes,ivec2(n%${storeWidth},n/${storeWidth}),0); }
  ivec2 halves(int v){ return ivec2((v<<16)>>24,(v<<24)>>24); }
  vec3 turned(vec3 p){
    float c=cos(spot.w),s=sin(spot.w);
    return vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);
  }
`;
const fetchCorner = `
  int slot=(int(look.x)*cornerCount+gl_VertexID)*${texels};
  ivec4 one=stored(slot),two=stored(slot+1),three=stored(slot+2);
  vec3 own=vec3(one.xyz)/${fine}.;
  vec2 fold=vec2(halves(one.w))/127.;
  vec3 facing=vec3(fold.x,1.-abs(fold.x)-abs(fold.y),fold.y);
  if(facing.y<0.) facing.xz=(1.-abs(facing.zx))*vec2(facing.x<0.?-1.:1.,facing.z<0.?-1.:1.);
  ivec4 which=ivec4(halves(two.z),halves(two.w));
  vec4 held=vec4(halves(three.x),halves(three.y))/127.;
  mat3x4 way=boneNow(which.x)*held.x;
  for(int i=1;i<4;i++) if(held[i]>0.) way+=boneNow(which[i])*held[i];
  vec3 body=vec4(own,1.)*way*stance.z;
  facing=normalize(vec4(facing,0.)*way);
`;

/** The joints whose shadows make up a person, and the parts between them with their radius. */
const joints = [0, 4, 5, 5, 7, 8, 9, 15, 16, 17, 10, 11, 12, 18, 19, 20];
const crownAt = 3;
const limbs = [
  [0, 1, 0.135],
  [2, 3, 0.095],
  [4, 7, 0.07],
  [4, 5, 0.05],
  [5, 6, 0.042],
  [7, 8, 0.05],
  [8, 9, 0.042],
  [0, 10, 0.1],
  [0, 13, 0.1],
  [10, 11, 0.075],
  [11, 12, 0.055],
  [13, 14, 0.075],
  [14, 15, 0.055],
];

/** Numbers as a picture that a shader can look them up in. */
function pictureOf(store: Int16Array) {
  const height = Math.ceil(store.length / 4 / storeWidth);
  const whole = new Int16Array(height * storeWidth * 4);
  whole.set(store);
  const picture = new T.DataTexture(whole, storeWidth, height, T.RGBAIntegerFormat, T.ShortType);
  picture.internalFormat = "RGBA16I";
  picture.needsUpdate = true;
  return shownOnce(picture);
}

/** Walking people and cyclists, moved by their bones on the graphics chip. */
export async function crowd<M extends string = Move>(
  phone: boolean,
  signal: AbortSignal,
  /** The file with their shapes and the picture of their clothes. */
  [bodies, clothes] = ["people", "sheet"],
) {
  const group = new T.Group();
  const [packed, sheet] = await Promise.all([
    fetch(`/people/${bodies}.bin`, { signal }).then((file) => {
      if (!file.ok) throw new Error(`The people answered ${file.status}`);
      return new Response(
        file.body!.pipeThrough(new DecompressionStream("gzip")),
      ).arrayBuffer();
    }),
    new Pictures(false).loadAsync(
      `/people/${clothes}${phone ? "-phone" : ""}.webp`,
    ),
  ]);
  signal.throwIfAborted();
  sheet.anisotropy = phone ? 2 : 4;
  sheet.colorSpace = T.SRGBColorSpace;
  // Only what the movements ask for stays. The graphics chip has the rest.
  const { poses: bends, levels: bodiesAt, ...models } = peopleModels<M>(packed);
  const { people, bones, frames } = models;
  const cast = people.length;
  // The people side by side, and their frames below each other.
  const wide = bones * 3;
  const moves = new Uint16Array(wide * cast * frames * 4);
  for (let who = 0; who < cast; who++)
    for (let f = 0; f < frames; f++) {
      const from = (who * frames + f) * wide * 4;
      moves.set(
        bends.subarray(from, from + wide * 4),
        (f * cast + who) * wide * 4,
      );
    }
  const poses = new T.DataTexture(
    moves,
    wide * cast,
    frames,
    T.RGBAFormat,
    T.HalfFloatType,
  );
  poses.needsUpdate = true;
  shownOnce(poses);

  const instanced = () => {
    const [spot, look, stance] = [0, 1, 2].map(() => {
      const a = new T.InstancedBufferAttribute(new Float32Array(limit * 4), 4);
      a.setUsage(T.DynamicDrawUsage);
      return a;
    });
    return { spot, look, stance };
  };
  type Rows = ReturnType<typeof instanced>;
  const write = ({ spot, look, stance }: Rows, n: number, f: Figure) => {
    spot.setXYZW(n, f.x, f.y, f.z, f.heading);
    look.setXYZW(n, f.who, ...f.frames);
    stance.setXYZW(n, ...f.slope, f.tall, Number(f.riding));
  };
  const send = (rows: Rows, count: number) => {
    for (const a of Object.values(rows)) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, count * 4);
      a.needsUpdate = true;
    }
  };
  const levels = bodiesAt.map(({ count, store }, level) => {
    const shapes = pictureOf(store);
    const rows = instanced();
    const geometry = new T.InstancedBufferGeometry();
    // Places come from the store; three.js only counts these.
    const blank = new T.BufferAttribute(new Uint8Array(count * 3), 3);
    geometry.setAttribute("position", blank);
    geometry.setAttribute("normal", blank);
    for (const [name, a] of Object.entries(rows)) geometry.setAttribute(name, a);
    geometry.instanceCount = 0;
    const material = new T.MeshStandardMaterial({
      roughness: 0.82,
      side: T.DoubleSide,
    });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        shapes: { value: shapes },
        cornerCount: { value: count },
        poses: { value: poses },
        sheet: { value: sheet },
      });
      shader.vertexShader =
        shapeHead(models) +
        shader.vertexShader
          .replace(
            "void main() {",
            `void main() {
            ${fetchCorner}
            hair=float(three.z);
            onSheet=(vec2(mod(look.x,${across}.),floor(look.x/${across}.))+vec2(two.xy)/32767.)
              /vec2(${across}.,${Math.ceil(cast / across)}.);`,
          )
          .replace("#include <beginnormal_vertex>", "vec3 objectNormal=turned(facing);")
          .replace("#include <begin_vertex>", "vec3 transformed=turned(body)+spot.xyz;");
      shader.fragmentShader =
        "uniform sampler2D sheet; varying vec2 onSheet; flat varying float hair;\n" +
        shader.fragmentShader.replace(
          "#include <map_fragment>",
          `vec4 cloth=texture2D(sheet,onSheet);
          if(hair>.5&&cloth.a<.42) discard;
          diffuseColor.rgb=cloth.rgb;`,
        );
    };
    material.customProgramCacheKey = () => `people ${wide} ${Math.ceil(cast / across)}`;
    const mesh = new T.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.name = `people ${level}`;
    group.add(mesh);
    return { mesh, geometry, rows, shapes };
  });

  const shade = peopleShade(models, poses, instanced());
  group.add(shade.mesh);
  const reach = phone ? [7, 26, 140] : [14, 48, 220];
  return Object.assign(group, {
    models,
    /** Draws everyone who is in sight, in the light of the sun. */
    draw(all: Figure[], eye: T.Vector3, sight: Sight, sun: T.Vector3) {
      const counts = levels.map(() => 0);
      let dark = 0;
      for (const f of all) {
        const away = Math.hypot(f.x - eye.x, f.z - eye.z);
        const level = reach.findIndex((r) => away < r);
        if (level < 0 || !sight.sees(f.x, f.y + 1, f.z, 4)) continue;
        if (counts[level] < limit) write(levels[level].rows, counts[level]++, f);
        if (away < reach[1] * 2 && dark < limit) write(shade.rows, dark++, f);
      }
      levels.forEach(({ mesh, geometry, rows }, k) => {
        mesh.visible = counts[k] > 0;
        geometry.instanceCount = counts[k];
        if (counts[k]) send(rows, counts[k]);
      });
      shade.mesh.visible = dark > 0;
      shade.geometry.instanceCount = dark;
      shade.sunward.value.copy(sun);
      if (dark) send(shade.rows, dark);
    },
    dispose() {
      sheet.dispose();
      poses.dispose();
      for (const { shapes, geometry, mesh } of levels) {
        shapes.dispose();
        geometry.dispose();
        mesh.material.dispose();
      }
      shade.geometry.dispose();
      shade.mesh.material.dispose();
    },
  });
}
export type Crowd<M extends string = Move> = Awaited<ReturnType<typeof crowd<M>>>;

/**
 * The shadows of people and their bicycles. The shadow maps stay as they are while people move,
 * so each point of the ground asks which limb stands between it and the sun.
 */
export function peopleShade(
  models: Bones,
  poses: T.DataTexture,
  rows: Record<"spot" | "look" | "stance", T.InstancedBufferAttribute>,
) {
  const sunward = { value: new T.Vector3(0, 1, 0) };
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute(
    "position",
    new T.Float32BufferAttribute([0, 0, -1, 0, 0, 1, 1, 0, 1, 1, 0, -1], 3),
  );
  geometry.setAttribute(
    "normal",
    new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, a] of Object.entries(rows)) geometry.setAttribute(name, a);
  geometry.instanceCount = 0;
  const material = new T.ShadowMaterial({
    opacity: 0.8,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -14,
  });
  const places = joints.length;
  const rest = new Float32Array(models.people.length * places * 4);
  models.people.forEach(({ joints: own }, who) =>
    joints.forEach((bone, k) => {
      const [x, y, z] = own[bone];
      rest.set([x, y + (k === crownAt ? 0.17 : 0), z, bone], (who * places + k) * 4);
    }),
  );
  const starts = new T.DataTexture(
    rest,
    places,
    models.people.length,
    T.RGBAFormat,
    T.FloatType,
  );
  starts.needsUpdate = true;
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      sunward,
      poses: { value: poses },
      starts: { value: starts },
    });
    s.vertexShader =
      `${posed(models)}
      uniform highp sampler2D starts; uniform vec3 sunward;
      varying vec2 onGround;
      flat varying vec4 joint[${places / 2}];
      flat varying vec4 sunHere;
      vec2 fallen(int k){
        vec4 start=texelFetch(starts,ivec2(k,int(look.x)),0);
        vec3 p=vec4(start.xyz,1.)*boneNow(int(start.w))*stance.z;
        return p.xz-sunHere.xz*max(0.,p.y)/sunHere.y;
      }
      ` +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `
        float c=cos(spot.w), si=sin(spot.w);
        vec2 rise=vec2(stance.x*c-stance.y*si,stance.x*si+stance.y*c);
        vec3 light=vec3(sunward.x*c-sunward.z*si,sunward.y,sunward.x*si+sunward.z*c);
        // Over ground that rises towards the light shadows are shorter.
        light.y=max(.12,light.y-dot(light.xz,rise));
        sunHere=vec4(light,stance.w);
        for(int i=0;i<${places / 2};i++) joint[i]=vec4(fallen(i*2),fallen(i*2+1));
        vec2 along=length(light.xz)>1e-3?-normalize(light.xz):vec2(1.,0.);
        float room=stance.w>.5?1.15:.75, tip=2.*length(light.xz)/light.y+room;
        onGround=along*mix(-room,tip,position.x)+vec2(-along.y,along.x)*room*position.z;
        vec3 transformed=vec3(onGround.x*c+onGround.y*si,.02+dot(onGround,rise),onGround.y*c-onGround.x*si)+spot.xyz;`,
      );
    const bar = ([a, b, r]: number[]) => {
      const spot = (k: number) => `joint[${k >> 1}].${k % 2 ? "zw" : "xy"}`;
      return `d=min(d,bar(onGround,${spot(a)},${spot(b)})-${r.toFixed(3)});`;
    };
    s.fragmentShader =
      `varying vec2 onGround; flat varying vec4 joint[${places / 2}]; flat varying vec4 sunHere;
      float bar(vec2 p, vec2 a, vec2 b){
        vec2 q=p-a, e=b-a;
        return length(q-e*clamp(dot(q,e)/max(1e-6,dot(e,e)),0.,1.));
      }
      float under(){
        float d=1e3;
        ${limbs.map(bar).join("\n")}
        float far=length(onGround)*sunHere.y/max(.05,length(sunHere.xz));
        float soft=.012+.02*far;
        float dark=1.-smoothstep(-soft,soft,d);
        if(sunHere.w>.5&&abs(sunHere.z)>.02){
          // The ray to the sun meets the upright plane of the bicycle.
          float t=-onGround.y/sunHere.z;
          vec2 p=vec2(onGround.x+sunHere.x*t,sunHere.y*t);
          float e=abs(length(p-vec2(-.52,.345))-.335);
          e=min(e,abs(length(p-vec2(.53,.345))-.335));
          e=min(e,min(bar(p,vec2(-.08,.29),vec2(-.27,.88)),bar(p,vec2(-.08,.29),vec2(.38,.66))));
          e=min(e,min(bar(p,vec2(-.21,.7),vec2(.36,.8)),bar(p,vec2(.33,.98),vec2(.53,.345))));
          e=min(e,min(bar(p,vec2(-.52,.345),vec2(-.21,.7)),bar(p,vec2(-.52,.345),vec2(-.08,.29))));
          dark=max(dark,(t>0.?1.:0.)*(1.-smoothstep(.012,.034,e))*.85);
        }
        return dark;
      }
      ` +
      s.fragmentShader.replace(
        "opacity * ( 1.0 - getShadowMask() )",
        "opacity * under() * getShadowMask()",
      );
  };
  const mesh = new T.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.name = "people shade";
  return { mesh, geometry, rows, sunward };
}
