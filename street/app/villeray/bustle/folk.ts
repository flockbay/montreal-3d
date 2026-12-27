import * as T from "three";
import { Pictures, shownOnce } from "../pictures.ts";
import type { Sight } from "../sight.ts";
import type { Underfoot } from "./footing.ts";
import { bearing, type Passing } from "./bearing.ts";
import { belongings } from "./belongings.ts";
import type { Dog } from "./bustle.ts";
import { peopleShade } from "./crowd.ts";
import { kennel } from "./dogs.ts";
import { drivers, type Driven } from "./drivers.ts";
import { movesFrom, opened, type Frame, type Moves, type Pose, type Worn } from "./moves.ts";
import { fine, texels } from "./peopleModels.ts";

/** The corners of a body, each kept once, and the order in which triangles take them. */
type Level = { rows: Int16Array; order: Uint16Array };
/** Someone's body as it comes from the bake: the bones, and the shape in some levels of detail. */
export type Shape = Frame & {
  name: string;
  levels: Level[];
  /** The skull above the brow: its middle ahead, its top, its middle aside, and half its length and width. */
  crown?: [number, number, number, number, number];
  /** The bridge of the nose, between the eyes: how far ahead it is, and how high. */
  face?: [ahead: number, high: number];
  /** How light the cloth is that can be dyed. */
  light?: number;
};
type Head = Omit<Shape, "levels" | "face"> & { levels: [rows: number, corners: number][] };

/** Finds the bridge of the nose on the bare skin down the middle of a face, a little above the tip of the nose. */
function bridge([{ rows }]: Level[], [middle, top, aside, long]: NonNullable<Shape["crown"]>): Shape["face"] {
  const skin: [ahead: number, high: number][] = [];
  for (let i = 0; i < rows.length; i += texels * 4) {
    const [x, y, z] = [rows[i] / fine, rows[i + 1] / fine, rows[i + 2] / fine];
    if (rows[i + 10] === 2 && Math.abs(z - aside) < 0.012 && y < top - 0.09 && y > top - 0.2) skin.push([x, y]);
  }
  const [, tip] = skin.reduce((a, b) => (b[0] > a[0] ? b : a), [middle, top - 0.155]);
  const high = tip + 0.031;
  const near = skin.filter(([, y]) => y > high - 0.009 && y < high + 0.019).map(([x]) => x);
  return [near.length ? Math.max(...near) : middle + long, high];
}

function shapesFrom(packed: ArrayBuffer, heads: Head[], start: number): Shape[] {
  let at = start;
  /** Numbers side by side, each less the one before. */
  const planes = (rows: number, fields: number) => {
    const steps = new Uint16Array(packed, at, rows * fields),
      into = new Int16Array(rows * fields);
    at += steps.byteLength;
    for (let f = 0; f < fields; f++)
      for (let i = 0, v = 0; i < rows; i++) into[i * fields + f] = v += steps[f * rows + i];
    return into;
  };
  return heads.map(({ levels: sizes, ...head }) => {
    const levels = sizes.map(([rows, corners]) => ({
      rows: planes(rows, texels * 4),
      order: new Uint16Array(planes(corners, 1).buffer),
    }));
    return { ...head, levels, face: head.crown && bridge(levels, head.crown) };
  });
}
/** Reads the file of one person. */
export function shapeFrom(packed: ArrayBuffer): Shape {
  const [head, at] = opened<Head>(packed);
  return shapesFrom(packed, [head], at)[0];
}
/** Reads the file of everyone. */
export function castFrom(packed: ArrayBuffer): Shape[] {
  const [{ people }, at] = opened<{ people: Head[] }>(packed);
  return shapesFrom(packed, people, at);
}

/** What someone wears over the clothes of their picture, and how their body differs. */
export type Dress = {
  /** The colour that the dyed cloth takes on, against its usual light, and how much of it. */
  dye?: [r: number, g: number, b: number, share: number];
  /** A coat: its colour, and how thick it is in metres. */
  coat?: [r: number, g: number, b: number, thick: number];
  /** The coat is sewn in bands that hold down. */
  quilted?: boolean;
  /** Boots and gloves. */
  warm?: boolean;
  /** Dark tights over bare legs. */
  tights?: boolean;
  /** How much rounder the body is, in metres. */
  round?: number;
  /** The colour of the hair, where it is not that of the picture, and how much of it. */
  hair?: [r: number, g: number, b: number, share: number];
  /** The colour of the trousers, where it is not that of the picture. */
  legs?: readonly [r: number, g: number, b: number];
  /** The hair lies under something that covers the head. */
  covered?: boolean;
};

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
  dress?: Dress;
};

const storeWidth = 2046,
  orderWidth = 2048;
/** Where a coat ends, against the height of the hips. */
const hem = 0.86;
/** The shapes that one shader can tell apart. */
const most = 56;
const plain: Dress = {},
  none: [number, number, number, number] = [0, 0, 0, 0];
/** The joints that the shadow of a person hangs on, as `peopleShade` counts them. */
const standing = Array.from({ length: 22 }, (): [number, number, number] => [0, 0, 0]);

/** One level of every body as pictures of numbers, and where each begins. */
function stored(own: Level[]) {
  const count = Math.max(...own.map(({ order }) => order.length)),
    kept = own.reduce((n, l) => n + l.rows.length / 4, 0);
  const whole = new Int16Array(Math.ceil(kept / storeWidth) * storeWidth * 4),
    turns = new Uint16Array(Math.ceil((count * own.length) / orderWidth) * orderWidth);
  const first: number[] = [];
  let at = 0;
  own.forEach((l, k) => {
    first.push(at / 4 / texels);
    whole.set(l.rows, at);
    at += l.rows.length;
    // Those with fewer corners end in triangles without a size.
    turns.set(l.order, k * count);
  });
  const store = new T.DataTexture(whole, storeWidth, whole.length / 4 / storeWidth, T.RGBAIntegerFormat, T.ShortType),
    order = new T.DataTexture(turns, orderWidth, turns.length / orderWidth, T.RedIntegerFormat, T.UnsignedShortType);
  store.internalFormat = "RGBA16I";
  order.internalFormat = "R16UI";
  for (const t of [store, order]) {
    t.needsUpdate = true;
    shownOnce(t);
  }
  return { store, order, first, count };
}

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
  /** How many have their clothes side by side and below each other in the picture. */
  [across, down]: readonly [number, number] = [1, 1],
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
  const rows = (extra: string[] = []) =>
    Object.fromEntries(
      ["spot", "look", "stance", ...extra].map((name) => {
        const a = new T.InstancedBufferAttribute(new Float32Array(limit * 4), 4);
        a.setUsage(T.DynamicDrawUsage);
        return [name, a];
      }),
    ) as Record<"spot" | "look" | "stance", T.InstancedBufferAttribute> &
      Partial<Record<"dye" | "coat" | "build" | "crown" | "mane" | "legs", T.InstancedBufferAttribute>>;
  type Rows = ReturnType<typeof rows>;
  const levels = reach.map((_, level) => {
    const { store, order, first, count } = stored(shapes.map((s) => s.levels[level]));
    const lists = rows(["dye", "coat", "build", "crown", "mane", "legs"]);
    const geometry = new T.InstancedBufferGeometry();
    // Places come from the store; three.js only counts these.
    const blank = new T.BufferAttribute(new Uint8Array(count * 3), 3);
    geometry.setAttribute("position", blank);
    geometry.setAttribute("normal", blank);
    for (const [name, a] of Object.entries(lists)) geometry.setAttribute(name, a);
    geometry.instanceCount = 0;
    const material = new T.MeshStandardMaterial({ roughness: 0.82, side: T.DoubleSide });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        shapes: { value: store },
        order: { value: order },
        // As long as the shader says.
        first: { value: Object.assign(new Array(most).fill(0), first) },
        corners: { value: count },
        cells: { value: new T.Vector2(across, down) },
        poses: { value: poses },
        sheet: { value: sheet },
      });
      shader.vertexShader =
        `uniform highp isampler2D shapes; uniform highp usampler2D order; uniform highp sampler2D poses;
        uniform int first[${most}], corners; uniform vec2 cells;
        attribute vec4 spot, look, stance, dye, coat, build, crown, mane, legs;
        varying vec2 onSheet; varying vec3 onBody; varying float under, hand;
        flat varying float kind, brow, nape; flat varying vec4 dyed, coated, built, haired, trousers;
        ivec4 stored(int n){ return texelFetch(shapes,ivec2(n%${storeWidth},n/${storeWidth}),0); }
        ivec2 halves(int v){ return ivec2((v<<16)>>24,(v<<24)>>24); }
        mat3x4 bone(int which){
          ivec2 at=ivec2(which*3,int(look.y));
          return mat3x4(texelFetch(poses,at,0),texelFetch(poses,at+ivec2(1,0),0),texelFetch(poses,at+ivec2(2,0),0));
        }
        // How much of a coat lies over what moves with a bone.
        float cover(int b){
          if(b<4||(b>5&&b<9)||(b>13&&b<17)) return 1.;
          if(b==4) return .55;
          return b==10||b==18?1.:0.;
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
            int corner=int(look.x)*corners+gl_VertexID;
            int slot=(first[int(look.x)]+int(texelFetch(order,ivec2(corner%${orderWidth},corner/${orderWidth}),0).r))*${texels};
            ivec4 one=stored(slot),two=stored(slot+1),three=stored(slot+2);
            vec2 fold=vec2(halves(one.w))/127.;
            vec3 facing=vec3(fold.x,1.-abs(fold.x)-abs(fold.y),fold.y);
            if(facing.y<0.) facing.xz=(1.-abs(facing.zx))*vec2(facing.x<0.?-1.:1.,facing.z<0.?-1.:1.);
            facing=normalize(facing);
            ivec4 which=ivec4(halves(two.z),halves(two.w));
            vec4 held=vec4(halves(three.x),halves(three.y))/127.;
            kind=float(three.z); dyed=dye; coated=coat; built=build; haired=mane; trousers=legs; under=0.; hand=0.; brow=crown.y-.1; nape=crown.x;
            onBody=vec3(one.xyz)/${fine}.;
            // Against the height of the hips.
            float high=onBody.y/build.x;
            vec3 grown=onBody;
            if(kind<.5){
              if(coat.w>0.) for(int i=0;i<4;i++) under+=held[i]*cover(which[i]);
              for(int i=0;i<4;i++) if(which[i]==9||which[i]==17) hand+=held[i];
              float middle=0.;
              for(int i=0;i<4;i++) if(which[i]<4||which[i]==10||which[i]==18) middle+=held[i];
              grown+=facing*coat.w*smoothstep(.1,.7,under)*smoothstep(${(hem - 0.02).toFixed(3)},${(hem + 0.03).toFixed(3)},high);
              grown.xz+=facing.xz*build.y*middle*smoothstep(.55,.95,high)*(1.-smoothstep(1.2,1.5,high)*.6);
              if(build.w>.5&&high<.72) grown+=facing*(high<.28?.012:.004);
            } else if(crown.w>0.&&onBody.y>crown.y-.12){
              vec2 middle=vec2(crown.x,crown.z);
              grown.xz=middle+(grown.xz-middle)*min(1.,crown.w/max(.01,length(grown.xz-middle)));
              grown.y=min(grown.y,crown.y);
            }
            mat3x4 way=bone(which.x)*held.x;
            for(int i=1;i<4;i++) if(held[i]>0.) way+=bone(which[i])*held[i];
            vec3 body=vec4(grown,1.)*way*stance.z;
            facing=normalize(vec4(facing,0.)*way);
            float cell=look.x;
            onSheet=(vec2(mod(cell,cells.x),floor(cell/cells.x))+vec2(two.xy)/32767.)/cells;`,
          )
          .replace("#include <beginnormal_vertex>", "vec3 objectNormal=turned(facing);")
          .replace("#include <begin_vertex>", "vec3 transformed=turned(body)+spot.xyz;");
      shader.fragmentShader =
        `uniform sampler2D sheet; varying vec2 onSheet; varying vec3 onBody; varying float under, hand;
        flat varying float kind, brow, nape; flat varying vec4 dyed, coated, built, haired, trousers;
        ` +
        shader.fragmentShader.replace(
          "#include <map_fragment>",
          `vec4 cloth=texture2D(sheet,onSheet);
          if(kind>.5&&kind<1.5&&cloth.a<.42) discard;
          float light=dot(cloth.rgb,vec3(.3,.59,.11));
          // The skin and the cloth of these pictures are stronger than what daylight leaves of them.
          vec3 look=mix(vec3(light),cloth.rgb,.82);
          if(kind<.5){
            // The least that is kept there keeps the colour in the file.
            look=mix(look,dyed.rgb*light,max(0.,(cloth.a-.3)/.7)*dyed.w);
            float high=onBody.y/built.x;
            // From the shoes to the belt, below whatever hangs over it of the top.
            float leg=trousers.w*smoothstep(.115,.135,high)*(1.-smoothstep(.95,1.,high))*max(1.-smoothstep(.78,.84,high),1.-smoothstep(.32,.5,cloth.a));
            look=mix(look,trousers.rgb*(.6+1.5*min(light,.45)),leg);
            int wears=int(built.w+.5);
            if(wears>0){
              if(hand>.5) look=vec3(.02,.021,.026)*(.8+light);
              else if(high<.29) look=vec3(.026,.02,.016)*(.6+light);
              else if((wears&4)>0&&high<.95) look=vec3(.014,.015,.019)*(.9+.3*light);
            }
            if(coated.a>0.&&under>.4&&hand<.5&&high>${hem}){
              float grain=.82+.5*min(light,.6);
              if((wears&2)>0){
                float band=fract(onBody.y/.085), seam=min(band,1.-band);
                grain=(.55+.5*smoothstep(0.,.16,seam))*(.86+.3*band);
              }
              float zip=onBody.x>0.&&high>.7?smoothstep(.003,.008,abs(onBody.z)):1.;
              look=coated.rgb*grain*mix(.35,1.,zip);
              // The hem, and the cuffs.
              if(high<${(hem + 0.018).toFixed(3)}||hand>.3) look*=.6;
            }
          } else if(haired.w>0.) {
            // Hair, and what is painted of it on the head: above the brow, and lower at the back.
            float over=onBody.y-brow+.13*smoothstep(.03,-.03,onBody.x-nape);
            float hair=kind<1.5?1.:smoothstep(.15,.06,light)*smoothstep(-.015,.015,over);
            look=mix(look,haired.rgb*(.55+2.2*light),hair*haired.w);
          }
          diffuseColor.rgb=look;`,
        )
          // Strands of hair are flat, and one that is seen from behind would mirror the whole sky.
          .replace("#include <normal_fragment_maps>", "if(kind>.5&&dot(normal,vViewPosition)<0.) normal=-normal;")
          .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\nif(kind>.5&&kind<1.5){ material.specularColor*=.4; material.specularF90*=.15; }");
    };
    material.customProgramCacheKey = () => "folk";
    const mesh = new T.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.name = `folk ${level}`;
    group.add(mesh);
    return { mesh, geometry, rows: lists, pictures: [store, order], count: 0 };
  });
  // The graphics chip has the bodies from here on.
  for (const s of shapes) s.levels = [];
  const shade = peopleShade({ bones, people: [{ joints: standing.slice(0, bones) }] }, joints, rows());
  group.add(shade.mesh);
  const send = (own: Rows, count: number) => {
    for (const a of Object.values(own)) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, count * 4);
      a.needsUpdate = true;
    }
  };
  const put = ({ spot, look, stance, dye, coat, build, crown, mane, legs }: Rows, n: number, p: Person, which: number, row: number) => {
    spot.setXYZW(n, p.x, p.y, p.z, p.heading);
    // The shadow finds its pose between two rows, which are one here.
    look.setXYZW(n, which, row, row, 0);
    stance.setXYZW(n, ...p.slope, p.tall, Number(Boolean(p.riding)));
    if (!dye) return;
    const { dye: tint, coat: over, quilted, warm, tights, round = 0, hair, legs: cloth, covered } = p.dress ?? plain;
    const { crown: skull = [0, 9, 0, 0, 0], joints } = shapes[p.shape];
    dye.setXYZW(n, ...(tint ?? none));
    coat!.setXYZW(n, ...(over ?? none));
    build!.setXYZW(n, joints[0][1], round, 0, warm ? 1 + (quilted ? 2 : 0) + (tights ? 4 : 0) : 0);
    mane!.setXYZW(n, ...(hair ?? none));
    legs!.setXYZW(n, ...(cloth ?? ([0, 0, 0] as const)), Number(Boolean(cloth)));
    crown!.setXYZW(n, skull[0], skull[1], skull[2], covered ? skull[4] * 0.98 : 0);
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
      for (const { pictures, geometry, mesh } of levels) {
        for (const t of pictures) t.dispose();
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
/** Everyone else in the streets, and what they have with them. */
export async function company(phone: boolean, moves: Moves, signal: AbortSignal) {
  const size = phone ? "-phone" : "";
  const [bodies, hounds, sheet, coat] = await Promise.all([
    unzipped("/people/cast.bin", signal),
    unzipped("/people/dogs.bin", signal),
    ...["cast", "dogs"].map((name) => new Pictures(false).loadAsync(`/people/${name}${size}.webp`)),
  ] as [Promise<ArrayBuffer>, Promise<ArrayBuffer>, Promise<T.Texture>, Promise<T.Texture>]);
  signal.throwIfAborted();
  for (const picture of [sheet, coat]) {
    picture.anisotropy = phone ? 2 : 4;
    picture.colorSpace = T.SRGBColorSpace;
  }
  const shapes = castFrom(bodies);
  const pack = castFrom(hounds);
  const crowd = folk(shapes, sheet, moves.count, 130, phone ? [7, 26, 140] : [14, 48, 220], [8, Math.ceil(shapes.length / 8)]);
  const has = belongings(24),
    moved = bearing(moves, shapes),
    dogs = folk(pack, coat, moves.count, 10, phone ? [5, 16, 70] : [9, 26, 110], [2, 1]),
    trot = kennel(pack),
    seated = drivers(moves, shapes),
    group = new T.Group().add(crowd, dogs, has);
  return Object.assign(group, {
    shapes,
    lies: moved.lies,
    /** Moves everyone on, and draws those who are in sight in the light of the sun. */
    draw(all: readonly Passing[], leashed: Iterable<Dog>, driven: Iterable<Driven>, dt: number, eye: T.Vector3, sight: Pick<Sight, "sees">, sun: T.Vector3, level?: Underfoot) {
      const seen = all.filter(({ x, y, z }) => sight.sees(x, y + 1, z, 4));
      const drawn = moved.advance(seen, dt, eye, level);
      const trotting = trot.advance(leashed, dt);
      dogs.draw(trotting.map(({ person }) => person), eye, sight, sun);
      crowd.draw([...drawn.map(({ person }) => person), ...seated.advance(driven, dt)], eye, sight, sun);
      has.draw(drawn, moved, shapes, eye, phone ? 45 : 90, trotting);
    },
    dispose() {
      crowd.dispose();
      dogs.dispose();
      has.dispose();
    },
  });
}
export type Company = Awaited<ReturnType<typeof company>>;
export type Hero = Awaited<ReturnType<typeof hero>>;
export type Folk = ReturnType<typeof folk>;
