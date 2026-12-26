import * as T from "three";
import { Pictures } from "../pictures.ts";
import type { Sight } from "../sight.ts";
import { peopleShade } from "./crowd.ts";
import { movesFrom, opened, type Frame, type Pose, type Worn } from "./moves.ts";
import { fine, texels } from "./peopleModels.ts";

/** Someone's body as it comes from the bake: the bones, and the shape in some levels of detail. */
export type Shape = Frame & { name: string; levels: { corners: number; store: Int16Array }[] };
type Head = Frame & { name: string; levels: [rows: number, corners: number][] };

/** Reads the file of one person. */
export function shapeFrom(packed: ArrayBuffer): Shape {
  const [{ levels, ...head }, start] = opened<Head>(packed);
  let at = start;
  /** Numbers side by side, each less the one before. */
  const planes = (rows: number, fields: number) => {
    const steps = new Uint16Array(packed, at, rows * fields);
    at += steps.byteLength;
    return Array.from({ length: fields }, (_, f) => {
      const plane = new Int16Array(rows);
      let v = 0;
      for (let i = 0; i < rows; i++) plane[i] = v += steps[f * rows + i];
      return plane;
    });
  };
  return {
    ...head,
    levels: levels.map(([rows, corners]) => {
      const fields = planes(rows, texels * 4),
        [order] = planes(corners, 1);
      const store = new Int16Array(corners * texels * 4);
      let k = 0;
      for (let i = 0; i < corners; i++) {
        const row = order[i] & 0xffff;
        for (const field of fields) store[k++] = field[row];
      }
      return { corners, store };
    }),
  };
}

/** Someone where they are now, in a pose of their own. */
export type Person = {
  x: number;
  y: number;
  z: number;
  heading: number;
  /** Which of the shapes it is. */
  shape: number;
  /** As a share of the usual height. */
  tall: number;
  /** How the ground rises towards x and towards z. */
  slope: readonly [number, number];
  riding?: boolean;
  /** Casts a shadow, but is not seen. */
  unseen?: boolean;
  /** Is seen, but casts no shadow of its own: inside a car. */
  within?: boolean;
  pose: Pose;
  own: Worn;
};

const storeWidth = 2046;
/** The joints that the shadow of a person hangs on, as `peopleShade` counts them. */
const standing = Array.from({ length: 22 }, (): [number, number, number] => [0, 0, 0]);

/**
 * People drawn by their bones on the graphics chip. Every one has a pose of their own, which is
 * worked out where they are moved and handed over with each picture.
 */
export function folk(
  shapes: readonly Shape[],
  sheet: T.Texture,
  bones: number,
  /** How many are drawn at most. */
  limit: number,
  /** How far off each level of detail is used, in metres. */
  reach: readonly number[],
) {
  const group = new T.Group();
  const wide = bones * 3;
  const table = () => {
    const t = new T.DataTexture(new Float32Array(wide * limit * 4), wide, limit, T.RGBAFormat, T.FloatType);
    t.needsUpdate = true;
    return t;
  };
  const poses = table(),
    joints = table();
  const rows = () =>
    Object.fromEntries(
      ["spot", "look", "stance"].map((name) => {
        const a = new T.InstancedBufferAttribute(new Float32Array(limit * 4), 4);
        a.setUsage(T.DynamicDrawUsage);
        return [name, a];
      }),
    ) as Record<"spot" | "look" | "stance", T.InstancedBufferAttribute>;
  type Rows = ReturnType<typeof rows>;
  const levels = reach.map((_, level) => {
    const count = Math.max(...shapes.map((s) => s.levels[level].corners));
    const lines = Math.ceil((count * texels) / storeWidth);
    const whole = new Int16Array(shapes.length * lines * storeWidth * 4);
    shapes.forEach((s, k) => whole.set(s.levels[level].store, k * lines * storeWidth * 4));
    const store = new T.DataTexture(whole, storeWidth, shapes.length * lines, T.RGBAIntegerFormat, T.ShortType);
    store.internalFormat = "RGBA16I";
    store.needsUpdate = true;
    const own = rows();
    const geometry = new T.InstancedBufferGeometry();
    // Places come from the store; three.js only counts these.
    const blank = new T.BufferAttribute(new Uint8Array(count * 3), 3);
    geometry.setAttribute("position", blank);
    geometry.setAttribute("normal", blank);
    for (const [name, a] of Object.entries(own)) geometry.setAttribute(name, a);
    geometry.instanceCount = 0;
    const material = new T.MeshStandardMaterial({ roughness: 0.82, side: T.DoubleSide });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        shapes: { value: store },
        lines: { value: lines },
        poses: { value: poses },
        sheet: { value: sheet },
      });
      shader.vertexShader =
        `uniform highp isampler2D shapes; uniform highp sampler2D poses; uniform int lines;
        attribute vec4 spot, look, stance;
        varying vec2 onSheet; flat varying float hair;
        ivec4 stored(int n){ return texelFetch(shapes,ivec2(n%${storeWidth},int(look.x)*lines+n/${storeWidth}),0); }
        ivec2 halves(int v){ return ivec2((v<<16)>>24,(v<<24)>>24); }
        mat3x4 bone(int which){
          ivec2 at=ivec2(which*3,int(look.y));
          return mat3x4(texelFetch(poses,at,0),texelFetch(poses,at+ivec2(1,0),0),texelFetch(poses,at+ivec2(2,0),0));
        }
        vec3 turned(vec3 p){
          float c=cos(spot.w),s=sin(spot.w);
          return vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);
        }
        ` +
        shader.vertexShader
          .replace(
            "void main() {",
            `void main() {
            int first=gl_VertexID*${texels};
            ivec4 one=stored(first),two=stored(first+1),three=stored(first+2);
            vec2 fold=vec2(halves(one.w))/127.;
            vec3 facing=vec3(fold.x,1.-abs(fold.x)-abs(fold.y),fold.y);
            if(facing.y<0.) facing.xz=(1.-abs(facing.zx))*vec2(facing.x<0.?-1.:1.,facing.z<0.?-1.:1.);
            ivec4 which=ivec4(halves(two.z),halves(two.w));
            vec4 held=vec4(halves(three.x),halves(three.y))/127.;
            mat3x4 way=bone(which.x)*held.x;
            for(int i=1;i<4;i++) if(held[i]>0.) way+=bone(which[i])*held[i];
            vec3 body=vec4(vec3(one.xyz)/${fine}.,1.)*way*stance.z;
            facing=normalize(vec4(facing,0.)*way);
            hair=float(three.z);
            onSheet=vec2(two.xy)/32767.;`,
          )
          .replace("#include <beginnormal_vertex>", "vec3 objectNormal=turned(facing);")
          .replace("#include <begin_vertex>", "vec3 transformed=turned(body)+spot.xyz;");
      shader.fragmentShader =
        "uniform sampler2D sheet; varying vec2 onSheet; flat varying float hair;\n" +
        shader.fragmentShader.replace(
          "#include <map_fragment>",
          `vec4 cloth=texture2D(sheet,onSheet);
          if(hair>.5&&cloth.a<.42) discard;
          // The skin and the cloth of these pictures are stronger than what daylight leaves of them.
          diffuseColor.rgb=mix(vec3(dot(cloth.rgb,vec3(.3,.59,.11))),cloth.rgb,.82);`,
        );
    };
    material.customProgramCacheKey = () => "folk";
    const mesh = new T.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.name = `folk ${level}`;
    group.add(mesh);
    return { mesh, geometry, rows: own, store, count: 0 };
  });
  const shade = peopleShade({ bones, people: [{ joints: standing.slice(0, bones) }] }, joints, rows());
  group.add(shade.mesh);
  const send = (own: Rows, count: number) => {
    for (const a of Object.values(own)) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, count * 4);
      a.needsUpdate = true;
    }
  };
  const put = ({ spot, look, stance }: Rows, n: number, p: Person, which: number, row: number) => {
    spot.setXYZW(n, p.x, p.y, p.z, p.heading);
    // The shadow finds its pose between two rows, which are one here.
    look.setXYZW(n, which, row, row, 0);
    stance.setXYZW(n, ...p.slope, p.tall, Number(Boolean(p.riding)));
  };
  return Object.assign(group, {
    /** Draws everyone who is in sight, in the light of the sun. */
    draw(all: Iterable<Person>, eye: T.Vector3, sight: Pick<Sight, "sees">, sun: T.Vector3) {
      for (const l of levels) l.count = 0;
      let row = 0,
        dark = 0;
      for (const p of all) {
        if (row === limit) break;
        const away = Math.hypot(p.x - eye.x, p.z - eye.z);
        const level = reach.findIndex((r) => away < r);
        if (level < 0 || !sight.sees(p.x, p.y + 1, p.z, 4)) continue;
        p.own.matrices(p.pose, poses.image.data as Float32Array, row * wide * 4);
        if (!p.unseen) put(levels[level].rows, levels[level].count++, p, p.shape, row);
        // Beyond this nobody makes out the limbs of a shadow.
        if (away < 100 && !p.within) {
          // Only where each joint is matters to a shadow.
          const places = p.own.places(p.pose),
            data = joints.image.data as Float32Array;
          for (let k = 0; k < bones; k++)
            for (let j = 0; j < 3; j++) {
              const o = (row * wide + k * 3 + j) * 4;
              data[o] = data[o + 1] = data[o + 2] = 0;
              data[o + j] = 1;
              data[o + 3] = places[k * 3 + j];
            }
          put(shade.rows, dark++, p, 0, row);
        }
        row++;
      }
      for (const { mesh, geometry, rows, count } of levels) {
        mesh.visible = count > 0;
        geometry.instanceCount = count;
        if (count) send(rows, count);
      }
      shade.mesh.visible = dark > 0;
      shade.geometry.instanceCount = dark;
      shade.sunward.value.copy(sun);
      if (dark) send(shade.rows, dark);
      if (row) poses.needsUpdate = joints.needsUpdate = true;
    },
    dispose() {
      for (const t of [sheet, poses, joints]) t.dispose();
      for (const { store, geometry, mesh } of levels) {
        store.dispose();
        geometry.dispose();
        mesh.material.dispose();
      }
      shade.geometry.dispose();
      shade.mesh.material.dispose();
    },
  });
}
/** A file of numbers that was packed small. */
export async function unzipped(path: string, signal: AbortSignal) {
  const file = await fetch(path, { signal });
  if (!file.ok) throw new Error(`${path} answered ${file.status}`);
  return new Response(file.body!.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

/** The one whom the player moves, with every corner of their shape. */
export async function hero(phone: boolean, signal: AbortSignal) {
  const name = "Male_Adult_20-fine";
  const [recorded, body, sheet] = await Promise.all([
    unzipped("/people/moves.bin", signal),
    unzipped(`/people/${name}.bin`, signal),
    new Pictures(false).loadAsync(`/people/${name}${phone ? "-phone" : ""}.webp`),
  ]);
  signal.throwIfAborted();
  sheet.anisotropy = phone ? 2 : 8;
  sheet.colorSpace = T.SRGBColorSpace;
  const moves = movesFrom(recorded),
    shape = shapeFrom(body);
  return Object.assign(folk([shape], sheet, moves.count, 1, [400]), { moves, shape });
}
export type Hero = Awaited<ReturnType<typeof hero>>;
export type Folk = ReturnType<typeof folk>;
