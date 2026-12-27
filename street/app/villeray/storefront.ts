import type { SkyUniforms } from "./sky.ts";
import type { Spill } from "./lampField.ts";
import * as T from "three";
import type { Upright } from "./streetStands";
import { frontHeight, height, inside, type District, type Place } from "./geo";
import { frontageFrame, type Drawing, type Drawings, type Sign } from "./facades";
import { tone } from "./craft";
import { evenLight } from "./surfaces";
import { alongside, frontKey, type ShopPlace } from "./shops";
import type { Breakables, Breaker } from "./driving/breaking";
import type { Blow } from "./driving/frontTrims";
import { merged } from "./driving/merged";
import type { Post } from "./driving/obstacles";
import { rewrite } from "./driving/patch";
import { shards } from "./driving/shards";
import { postsIn, shopThings, type Laid, type ShopThing } from "./driving/shopThings";
import { breaksAt, strengths, type Broken, type Frail } from "./driving/strength";
import type { Crossing, Crossings } from "./crossings";
import { glassDepth, plainFront, type ShopFront } from "./shopFronts";
import { dice, finishes, furnish, shapes, type Put, type Shape } from "./shopRooms";
import { ownSign, blade, bladeWidth, prints } from "./shopNotices";
import type { Portrait } from "./shopPortraits";
import { shapeOf } from "./shopShapes";
import { glassMaterial, mostRooms, roomMaterial, roomTable } from "./shopWindows";
import type { Chore, Chores } from "./chores.ts";
import { easel } from "./pictures.ts";
import type { Face } from "./geo";
import { emblemOf } from "./emblems.ts";
import { chainOf, loadSigns, type SignSheet } from "./chains.ts";
import { loadLetters, printMaterial, printMesh, type Print } from "./shopPrint";
import { doorSteps, setOut } from "./terraces";
import { keepShape } from "./uploads";

type Shopfront = {
  front: ShopFront;
  frame: T.Matrix4;
  signs: Sign[];
  at: T.Vector3;
  // A front that only the survey knows, with the parts that draw it.
  boxes?: Drawing["boxes"];
  awning?: { color: string; y: number };
  place?: Place;
};

const settings = (phone: boolean) =>
  phone
    ? { inside: 38, signs: 70, rooms: 12, triangles: 110_000, sheet: [1024, 2048] }
    : { inside: 62, signs: 98, rooms: 30, triangles: 300_000, sheet: [2048, 3072] };

// What a tile of the wall sheet looks like on the plain parts, which carry no picture.
const claddings: Record<number, "bricks" | "stones" | "ribs" | "planks"> = { 0: "bricks", 5: "stones", 8: "ribs", 11: "planks" };

/** Lit like the walls, so a board matches the drawing it hangs on. */
function evenly(material: T.MeshLambertMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = "attribute vec3 trait;\nflat varying float laid;\nvarying vec3 spot;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      laid=trait.y;
      spot=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));`,
    );
    shader.fragmentShader = "flat varying float laid;\nvarying vec3 spot;\n" + shader.fragmentShader
      .replace("#include <aomap_fragment>", evenLight)
      .replace("#include <color_fragment>", `#include <color_fragment>
      if (laid>9.5) {
        // Courses of brick, blocks of stone, upright ribs or planks, fading where they are finer than a pixel.
        vec2 at=vec2(spot.x+spot.z,spot.y);
        vec2 size=laid<10.5?vec2(.21,.075):laid<11.5?vec2(.6,.3):laid<12.5?vec2(.12,9.):vec2(.14,9.);
        float row=floor(at.y/size.y);
        vec2 cell=vec2(at.x/size.x+(laid<11.5?.5*mod(row,2.):0.),at.y/size.y);
        vec2 wide=fwidth(at);
        float fine=1.-smoothstep(.12,.5,max(wide.x/size.x,laid<11.5?wide.y/size.y:0.));
        vec2 q=fract(cell), joint=vec2(.012)/size;
        float line_=max(step(q.x,joint.x),laid<11.5?step(q.y,joint.y):0.);
        float pick=fract(sin(dot(floor(cell),vec2(12.99,78.23)))*43758.5);
        diffuseColor.rgb*=1.+fine*((pick-.5)*(laid<10.5?.26:.1)-line_*(laid<11.5?.18:.4));
      }`);
  };
  return material;
}

/** A part as it is drawn: the how manieth of its shape, where and in what colour. */
type Held = { shape: Shape; n: number; at: T.Matrix4; color: T.Color };
/** Something on the sidewalk that a car can take along. */
type Outside = { key: string; frame: T.Matrix4; thing: ShopThing; held: Held[] };

/** Collects parts of a few shapes and draws each shape once. */
class Parts {
  list = new Map<Shape, { at: T.Matrix4; color: T.Color; trait: [number, number, number] }[]>();
  triangles = 0;
  constructor(private shape: (s: Shape) => T.BufferGeometry) {}
  into(frame: T.Matrix4, depth: number, row = 0, rise: (u: number, z: number) => number = () => 0): Put {
    return (shape, u, v, z, w, h, d, color, { yaw = 0, pitch = 0, finish = "plain", glow = 0 } = {}) => {
      const at = new T.Matrix4().makeScale(w, h, d);
      if (pitch) at.premultiply(new T.Matrix4().makeRotationX(pitch));
      if (yaw) at.premultiply(new T.Matrix4().makeRotationY(yaw));
      at.setPosition(u, v + rise(u, z), z + depth).premultiply(frame);
      if (!this.list.has(shape)) this.list.set(shape, []);
      this.list.get(shape)!.push({ at, color: new T.Color(color), trait: [row, finishes[finish], glow] });
      this.triangles += this.shape(shape).attributes.position.count / 3;
    };
  }
  /** The last part that came in. */
  latest(shape: Shape): Held {
    const rows = this.list.get(shape)!;
    return { shape, n: rows.length - 1, ...rows[rows.length - 1] };
  }
  meshes(material: T.Material) {
    return [...this.list].map(([shape, rows]) => {
      const base = this.shape(shape);
      const g = new T.BufferGeometry();
      for (const name of ["position", "normal"]) g.setAttribute(name, base.attributes[name]);
      g.setAttribute("trait", new T.InstancedBufferAttribute(new Float32Array(rows.flatMap((r) => r.trait)), 3));
      const mesh = new T.InstancedMesh(g, material, rows.length);
      rows.forEach((r, i) => {
        mesh.setMatrixAt(i, r.at);
        mesh.setColorAt(i, r.color);
      });
      return mesh;
    });
  }
}

/** The shops of the streets around the viewer: windows, rooms, signs and what stands before them. */
export function shopStreet(
  data: District,
  drawings: Drawing[],
  places: (all: boolean) => ShopPlace[],
  /** Walls that have the drawing of a similar one. */
  borrowed: Set<Face>,
  step: (x: number, z: number) => number,
  poles: { x: number; z: number }[],
  sky: SkyUniforms,
  words: { hide(signs: Set<Sign>): void } | undefined,
  phone: boolean,
  work: Chores,
  crossings: Crossings,
  changed: () => void,
  /** Hears where the light of shop windows falls on the sidewalk. */
  lighten: (rows: Spill[]) => void,
) {
  const limits = settings(phone);
  const group = new T.Group();
  const shared = { warm: { value: 0 } };
  const shapeCache = new Map<Shape, T.BufferGeometry>();
  const shape = (s: Shape) => {
    if (!shapeCache.has(s)) shapeCache.set(s, keepShape(shapeOf(s)));
    return shapeCache.get(s)!;
  };
  shapes.forEach(shape);
  const rooms = roomTable();
  const map = new T.CanvasTexture(document.createElement("canvas")),
    paint = easel(map);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const materials = {
    room: roomMaterial(rooms.table, shared, glassDepth + 0.004),
    glass: glassMaterial(shared, sky),
    print: printMaterial(map),
    solid: evenly(new T.MeshLambertMaterial({ side: T.DoubleSide })),
  };
  let last: [number, number, boolean] | undefined;
  let waiting = 0;
  // What photos show of the shops on walls that have no drawing.
  const portraits: Record<string, Portrait> = {};
  loadLetters().then(
    () => {
      if (last) focus(...last);
      changed();
    },
    () => console.warn("Sign letters unavailable"),
  );

  // The drawn signs of chains and of well-known shops, fetched when one of them comes near.
  const sheets: { chains?: SignSheet; emblems?: SignSheet } = {};
  const fetched = new Set<keyof typeof sheets>();
  function bring(name: keyof typeof sheets) {
    if (fetched.has(name)) return;
    fetched.add(name);
    loadSigns(name, phone).then(
      (sheet) => {
        sheets[name] = sheet;
        if (last) focus(...last);
        changed();
      },
      () => console.warn("Drawn signs unavailable"),
    );
  }

  const known: Shopfront[] = [];
  for (const d of drawings) {
    if (!d.fronts?.length && !d.signs?.length) continue;
    const frame = frontageFrame(d, step((d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2));
    const left = new Set(d.signs ?? []);
    for (const front of d.fronts ?? []) {
      const [l, r] = front.opening;
      const signs = [...left].filter((s) => (s[0] + s[1]) / 2 > l - 0.6 && (s[0] + s[1]) / 2 < r + 0.6);
      for (const s of signs) left.delete(s);
      known.push({ front, frame, signs, at: new T.Vector3((l + r) / 2, 1.5, 0).applyMatrix4(frame) });
    }
    if (left.size) {
      // Signs away from any shop window still get sharp letters.
      const signs = [...left];
      const front: ShopFront = { kind: "neutral", name: "", civic: "", known: true, seed: signs[0][6].length * 7, opening: [0, 0, 0, 0], panes: [], frame: "#222222", signed: true, busy: [] };
      known.push({ front, frame, signs, at: new T.Vector3((signs[0][0] + signs[0][1]) / 2, signs[0][2], 0).applyMatrix4(frame) });
    }
  }
  // Where the street already has bicycles.
  let stands: { bikes: number[][]; posts: Upright[] } = { bikes: [], posts: [] };
  const plain = new Map<string, Shopfront | undefined>();
  function surveyed(place: ShopPlace): Shopfront | undefined {
    const { roof, shop: s, x, z } = place;
    if (plain.has(s.key)) return plain.get(s.key);
    const w = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) - 0.1;
    const base = height(data.heights, ...roof.center);
    const y = s.setback < 1.5 ? step(x, z) : height(data.heights, x, z);
    const home = roof.faces.find((f) => frontKey(f.a, f.b) === s.edge);
    const front = frontHeight(roof, home),
      floors = (home?.h && home.floors) || roof.stories;
    const h = Math.min(Math.max(base + front / floors - y, 2.8), 3.9, base + front - y - 0.08);
    let made: Shopfront | undefined;
    if (!roof.modelled && !roof.replaced?.([x, z]) && h >= 2.35 && w > 2) {
      const frame = frontageFrame({ a: s.a, b: s.b } as Drawing, y);
      // A photographed sign can hang over the shop, up to the windows above it.
      const most = Math.min(h + 1.1, base + front - y - 0.08);
      made = { ...plainFront(s.name, w, h, s.address, portraits[s.key], most), frame, place, at: new T.Vector3(x, y + 1.5, z) };
      const own = emblemOf(s.name, s.address, w, most);
      // A drawn wall stands out before the city's own: the glass of the shop goes before its bricks.
      const wall = roof.faces.some((f) => borrowed.has(f) && alongside(s, f)) ? 0.3 : own && s.plaque ? 0.17 : 0;
      if (wall) frame.multiply(new T.Matrix4().makeTranslation(0, 0, wall));
      if (s.plaque && !own) {
        // The wall itself is drawn from photos: only the board is missing there.
        const [u, v, pw, ph] = s.plaque;
        const [board] = made.signs;
        made.boxes = [[u, v + 0.1, 0.06, pw + 0.06, ph + 0.06, 0.12, board[7]!]];
        made.signs = [[u - pw / 2, u + pw / 2, v + 0.1 - ph / 2, v + 0.1 + ph / 2, 0.13, board[5], board[6], board[7]]];
        made.front = { ...made.front, panes: [], door: undefined };
        made.awning = undefined;
      }
    }
    plain.set(s.key, made);
    return made;
  }

  function sidewalk(shop: Shopfront) {
    const point = (u: number, z: number) => new T.Vector3(u, 0, z).applyMatrix4(shop.frame);
    const middle = (shop.front.opening[0] + shop.front.opening[1]) / 2;
    const road = data.road.filter((rings) => {
      const p = shop.at;
      return rings[0].some(([x, z]) => Math.abs(x - p.x) < 60 && Math.abs(z - p.z) < 60);
    });
    let width = 0.5;
    for (; width < 9; width += 0.25) {
      const p = point(middle, width);
      if (road.some((rings) => inside([p.x, p.z], rings))) break;
    }
    const near = (list: Iterable<[number, number]>) => [...list].filter(([x, z]) => Math.hypot(x - shop.at.x, z - shop.at.z) < 14);
    const things = [
      ...near(data.trees.map(([x, z]): [number, number] => [x, z])),
      ...near(poles.map((p): [number, number] => [p.x, p.z])),
    ];
    const bikes = near(stands.bikes.map(([x, z]): [number, number] => [x, z]));
    const posts = stands.posts.filter(([x, z]) => Math.hypot(x - shop.at.x, z - shop.at.z) < 14);
    return {
      width: width >= 9 ? 0 : width,
      taken: (u: number, z: number, radius: number) => {
        const p = point(u, z);
        return (
          things.some(([x, y]) => Math.hypot(x - p.x, y - p.z) < radius + 0.45) ||
          posts.some(([x, y, foot]) => Math.hypot(x - p.x, y - p.z) < radius + foot + 0.15) ||
          bikes.some(([x, y]) => Math.hypot(x - p.x, y - p.z) < radius + 1.1)
        );
      },
    };
  }


  /** The hanging signs and lamps that a photo shows. */
  function hangings({ blades, lamps }: NonNullable<ShopFront["closer"]>, { signs, front }: Shopfront, put: Put) {
    for (const { at: [l, r, b, t], board } of blades) {
      const w = bladeWidth(r - l, t - b), u = (l + r) / 2;
      put("box", u, b, 0.22 + w / 2, 0.08, t - b, w, board);
      put("box", u, t - 0.06, 0.12, 0.03, 0.03, 0.24, "#26282a");
      put("box", u, b + 0.06, 0.12, 0.03, 0.03, 0.24, "#26282a");
    }
    if (!lamps) return;
    const [kind, count, color, height] = lamps;
    const over = signs.filter((s) => s[4] > 0 && s[4] < 0.5).sort((p, q) => q[1] - q[0] - (p[1] - p[0]))[0];
    const [l, r] = over ?? front.opening;
    const top = Math.max(height ?? 0, over ? over[3] : front.opening[3] + 0.3);
    const out = over ? over[4] : 0.08;
    for (let i = 0; i < count; i++) {
      const u = l + ((i + 0.5) * (r - l)) / count;
      if (kind === "gooseneck") {
        put("cylinder", u, top, out - 0.03, 0.024, 0.32, 0.024, color);
        put("cylinder", u, top + 0.3, out - 0.03, 0.024, 0.5, 0.024, color, { pitch: 1.72 });
        put("shade", u, top + 0.1, out + 0.42, 0.24, 0.17, 0.24, color, { pitch: 0.3 });
      } else if (kind === "spot") {
        put("box", u, top + 0.05, 0.2, 0.03, 0.03, 0.4, color);
        put("cylinder", u, top + 0.03, 0.42, 0.1, 0.16, 0.1, color, { pitch: 0.7 });
      } else if (kind === "lantern") {
        // One on each side of the front.
        const x = count === 1 ? front.opening[1] + 0.12 : front.opening[0] - 0.12 + (i * (front.opening[1] - front.opening[0] + 0.24)) / (count - 1);
        const v = Math.min(height ?? 2.1, 2.6);
        put("box", x, v + 0.12, 0.1, 0.04, 0.04, 0.16, color);
        put("box", x, v - 0.12, 0.19, 0.13, 0.24, 0.13, "#f4e6c4");
        put("shade", x, v + 0.11, 0.19, 0.2, 0.09, 0.2, color);
      }
    }
    if (kind === "strip") put("box", (l + r) / 2, top + 0.02, out + 0.1, r - l, 0.05, 0.09, color);
  }

  // Edges and bars thinner than this do not show on the farther shops.
  const slight = 0.062;
  /** Handles, lamps, frames and brackets that a drawing leaves out. */
  function fittings(shop: Shopfront, put: Put, near: boolean) {
    const { front: f } = shop;
    const bar = (l: number, r: number, b: number, t: number, z: number, d: number, color: string) =>
      put("box", (l + r) / 2, b, z, r - l, t - b, d, color);
    for (const [x, y, z, w, h, d, color, tilt, , surface] of shop.boxes ?? [])
      if (!glassLike(color) && (near || Math.min(w, h) > slight)) put("box", x, y - h / 2, z, w, h, d, color, { pitch: -(tilt ?? 0), finish: claddings[surface ?? -1] });
    if (f.closer) hangings(near ? f.closer : { ...f.closer, lamps: undefined }, shop, put);
    if (shop.awning) {
      const { color, y } = shop.awning;
      const [l, r] = [f.opening[0] - 0.15, f.opening[1] + 0.15];
      const mid = (l + r) / 2, rise = 0.5, run = 1.0;
      put("box", mid, y + rise / 2 - 0.01, 0.12 + run / 2, r - l, 0.02, Math.hypot(run, rise), color, { pitch: Math.atan2(rise, run) });
      bar(l, r, y - 0.2, y + 0.01, 0.12 + run, 0.015, color);
      for (const u of [l + 0.05, r - 0.05]) put("cylinder", u, y + 0.02, 0.62, 0.025, 1.0, 0.025, "#55585a", { pitch: Math.PI / 2 - 0.1 });
      const n = Math.round((r - l) / 0.3);
      for (let i = 0; i < n; i++) if (i % 2) bar(l + (i * (r - l)) / n, l + ((i + 1) * (r - l)) / n, y - 0.2, y - 0.17, 0.129 + run, 0.004, tone(color, 1.6));
    }
    const set = f.door && f.closer?.recesses.some(({ at }) => f.door![0] > at[0] - 0.01 && f.door![1] < at[1] + 0.01);
    if (f.door && !set) {
      const [l, r, b, t] = f.door;
      const s = f.seed % 2 ? 1 : -1;
      const u = s > 0 ? r - 0.1 : l + 0.1;
      const steel = f.seed % 3 ? "#c9ccce" : "#a8874a";
      put("cylinder", u, b + 0.72, 0.055, 0.028, 0.5, 0.028, steel);
      for (const v of [0.78, 1.16]) put("box", u, b + v, 0.02, 0.025, 0.025, 0.08, steel);
      bar(l - 0.02, r + 0.02, b, b + 0.17, 0.006, 0.012, "#a3a7a8");
      bar(l - 0.06, r + 0.06, Math.max(0.005, f.opening[2] - 0.02), f.opening[2] + 0.02, 0.02, 0.22, "#8b8d8a");
      put("box", s > 0 ? l + 0.16 : r - 0.16, t + 0.005, 0.03, 0.26, 0.06, 0.05, "#5d6163");
      for (const [front, top] of doorSteps(f)) put("box", (l + r) / 2, -0.12, front / 2, r - l + 0.3, top + 0.12, front, "#a5a39c");
      // A mat before the door.
      if (!f.closer && f.seed % 5 === 0 && f.opening[2] < 0.2) bar(l, r, 0.004, 0.016, 0.45, 0.55, "#2b2a29");
    }
    const board = shop.signs.find((s) => s[7] && s[1] - s[0] > 1.6 && s[4] < 0.4);
    if (board && f.panes.length && f.seed % 5 < 2 && !f.closer) {
      const [l, r, , t, out] = board;
      // Lamps on bent arms over the board, or a slim strip of light.
      if (f.seed % 3 === 0) {
        const n = Math.max(2, Math.round((r - l) / 1.3));
        for (let i = 0; i < n; i++) {
          const u = l + ((i + 0.5) * (r - l)) / n;
          put("cylinder", u, t, out - 0.05, 0.024, 0.3, 0.024, "#1f2123");
          put("cylinder", u, t + 0.29, out - 0.05, 0.024, 0.5, 0.024, "#1f2123", { pitch: 1.72 });
          put("shade", u, t + 0.09, out + 0.4, 0.24, 0.17, 0.24, "#1f2123", { pitch: 0.3 });
        }
      } else if (f.seed % 3 === 1) bar(l, r, t + 0.02, t + 0.07, out + 0.1, 0.09, "#4a4d50");
    }
    if (f.seed % 10 === 3 && f.signed && f.panes.length && !f.closer) {
      const u = f.opening[f.seed % 2] + (f.seed % 2 ? -0.1 : 0.1), v = f.opening[3] + 0.42;
      put("box", u, v - 0.27, 0.68, 0.07, 0.54, 0.78, tone(blade(f), 0.7));
      put("box", u, v + 0.3, 0.55, 0.03, 0.03, 1.05, "#26282a");
    }
  }
  const glassLike = (color: string) => color === "#59646a" || color === "#2b2a28";

  /** What stands before the shops now, by its key, and the meshes that draw it. */
  let standing: { things: Map<string, Outside>; meshes: Map<Shape, T.InstancedMesh> } | undefined;
  // What cars took along, and who hears of what is set out once a car drives.
  const taken = new Set<string>();
  let guard: (() => void) | undefined;
  const outsideKey = ({ elements: e }: T.Matrix4, { stuff, room: [l, r, n, f] }: ShopThing, winter: boolean) =>
    [stuff, winter, ...[e[12], e[14], (l + r) / 2, (n + f) / 2].map((v) => Math.round(v * 10))].join();
  /** What a car does to one of them. */
  function outsideFrail({ key, frame, thing: { stuff, tall } }: Outside, breaker: Breaker, material: T.Material): Frail {
    const show = (on: boolean) => {
      const own = standing?.things.get(key);
      if (on) taken.delete(key);
      else {
        taken.add(key);
        for (const { shape, n } of own?.held ?? []) rewrite(standing!.meshes.get(shape)!.instanceMatrix, n, new Float32Array(16));
      }
      // The words on a board go with it.
      if (last && (on || stuff === "sign")) focus(...last);
      changed();
    };
    const parts = () => {
      const { held } = standing!.things.get(key)!;
      // Of a heap of small things a few are enough to see it scatter.
      const small = held.filter(({ shape: s }) => s === "fruit" || s === "bottle");
      const some = held.filter((one) => !small.includes(one) || small.indexOf(one) % Math.ceil(small.length / 24) === 0);
      const whole = merged(some.map(({ shape: s, at, color }) => [shape(s), [[at, color]]] as const));
      return whole ? shards(whole, stuff === "stall" ? 8 : stuff === "bistro" ? 3 : stuff === "pots" ? 2 : 1).map((shape) => ({ material, shape })) : [];
    };
    return {
      stuff,
      tall,
      whole: true,
      standing: () => !taken.has(key) && !!standing?.things.has(key),
      fell: (one) => breaker.fell({ key, heading: Math.atan2(-frame.elements[2], frame.elements[0]), parts, show }, one),
    };
  }

  function release(parts: T.Object3D[]) {
    for (const o of parts as T.Mesh[]) {
      o.geometry.dispose();
      if (o instanceof T.InstancedMesh) o.dispose();
      group.remove(o);
    }
  }
  function clear() {
    passing?.finish();
    glazed = standing = undefined;
    release([...group.children]);
  }
  // The drawing that takes over from the last one, and which half of the table its rooms are in.
  let passing: Crossing | undefined,
    half = 0;
  /** Dresses the fronts around a place, a little in each frame. They stay as they were until all is there. */
  function focus(x: number, z: number, photographed: boolean) {
    last = [x, z, photographed];
    work.give("fronts", dress(x, z, photographed));
  }
  function* dress(x: number, z: number, photographed: boolean): Chore {
    const winter = shared.warm.value > 0.5;
    const drawn = places(!photographed)
      .filter((p) => Math.hypot(p.x - x, p.z - z) < limits.signs)
      .map(surveyed)
      .filter((s): s is Shopfront => Boolean(s));
    // A surveyed front stands before the borrowed one of its wall.
    const hidden = (s: Shopfront) => !s.front.known && drawn.some((o) => o.front.panes.length && Math.hypot(o.at.x - s.at.x, o.at.z - s.at.z) < 3);
    const list = [...(photographed ? known.filter((s) => !hidden(s)) : []), ...drawn]
      .map((shop) => ({ shop, away: Math.hypot(shop.at.x - x, shop.at.z - z) }))
      .filter(({ away }) => away < limits.signs)
      .sort((p, q) => p.away - q.away);
    const furniture = new Parts(shape),
      solid = new Parts(shape);
    const all: Print[] = [];
    const panes: [ShopFront, T.Matrix4][] = [];
    const out: Outside[] = [];
    const near = new Set<Sign>();
    // Half of the table is still read by the rooms that are drawn now.
    const first = half ? 0 : mostRooms;
    let row = 0;
    const furnished: Parameters<typeof rooms.set>[] = [];
    for (const { shop, away } of list) {
      yield;
      const { front, frame } = shop;
      const base = frame.elements[13];
      const p = new T.Vector3();
      const rise = (u: number, d: number) => {
        if (d < 0.2) return 0;
        p.set(u, 0, d).applyMatrix4(frame);
        return step(p.x, p.z) - base;
      };
      const close = away < limits.inside && row < Math.min(mostRooms, limits.rooms) && furniture.triangles + solid.triangles < limits.triangles;
      const glazed = front.panes.length || front.closer?.recesses.length;
      let boards: ReturnType<typeof setOut> = [];
      if (close && glazed) {
        const room = furnish(front, furniture.into(frame, glassDepth, first + row));
        furnished.push([first + row++, frame, [front.opening[0] - 0.02, front.opening[1] + 0.02, front.opening[2], front.opening[3] + 0.02], [room.left, room.right, room.floor, room.top - room.floor]]);
        const outside = solid.into(frame, 0, 0, rise);
        const laid: (Laid & { put: () => void })[] = [];
        const lay: Put = (...part) => {
          const [shape, u, v, z, w, h, d] = part;
          laid.push({ shape, u, v, z, w, h, d, put: () => outside(...part) });
        };
        boards = setOut(front, { ...sidewalk(shop), winter }, lay);
        const things = shopThings(laid);
        boards = boards.filter((board) => {
          const { u, z: d, yaw } = board,
            [c, s] = [Math.abs(Math.cos(yaw)), Math.abs(Math.sin(yaw))],
            [x, y] = [0.3 * c + 0.15 * s, 0.3 * s + 0.15 * c];
          const thing: ShopThing = { stuff: "sign", parts: [laid.length, laid.length + 1], room: [u - x, u + x, d - y, d + y], tall: 1 };
          for (const s of [-1, 1])
            lay("box", u + s * 0.13 * Math.sin(yaw), 0.03, d + s * 0.13 * Math.cos(yaw), 0.6, 1.0, 0.03, "#4a3a2c", { yaw, pitch: -s * 0.17 });
          things.push(thing);
          return !taken.has(outsideKey(frame, thing, winter));
        });
        for (const thing of things) {
          const key = outsideKey(frame, thing, winter);
          if (taken.has(key)) continue;
          const held = thing.parts.map((n) => {
            laid[n].put();
            return solid.latest(laid[n].shape);
          });
          out.push({ key, frame, thing, held });
        }
      }
      if (close || shop.boxes) {
        if (front.panes.length) panes.push([front, frame]);
        fittings(close ? shop : { ...shop, signs: [], front: { ...front, door: undefined, signed: false } }, solid.into(frame, 0), close);
      }
      all.push(...prints(shop, away, close, boards, rise, sheets.chains, sheets.emblems));
      if (shop.signs.some((s) => ownSign(s[8]?.[0]))) bring("emblems");
      else if (chainOf(front.name)) bring("chains");
      for (const s of shop.signs) near.add(s);
    }
    const letters = all.length ? yield* printMesh(all, paint.begin(limits.sheet[0], limits.sheet[1]), materials.print) : undefined;
    yield;
    const [inside, outside] = [furniture.meshes(materials.room), solid.meshes(materials.solid)];
    yield;
    // They were sent away in the meantime.
    if (!last) return;
    passing?.finish();
    half = first;
    // Every drawing has its letters on the same sheet, so those change at once.
    const former = [...group.children] as T.Mesh[];
    release(former.filter((o) => o.material === materials.print));
    const leaving = former.filter((o) => o.material !== materials.print);
    glazed = standing = undefined;
    words?.hide(near);
    for (const room of furnished) rooms.set(...room);
    const add = (mesh: T.Mesh, order: number, shadow: boolean) => {
      mesh.renderOrder = order;
      mesh.castShadow = mesh.receiveShadow = shadow;
      group.add(mesh);
    };
    for (const m of inside) {
      m.frustumCulled = false;
      add(m, 0, false);
    }
    for (const m of outside) add(m, 0, true);
    standing = { things: new Map(out.map((one) => [one.key, one])), meshes: new Map([...solid.list.keys()].map((shape, i) => [shape, outside[i]])) };
    guard?.();
    if (letters) {
      paint.hang();
      add(letters, 1, false);
      letters.receiveShadow = true;
    }
    if (panes.length) {
      glazed = { rows: panes, mesh: glazing(panes) };
      add(glazed.mesh, 2, false);
    }
    const coming = group.children.filter((o) => !leaving.includes(o as T.Mesh) && o !== letters);
    passing = crossings.start(leaving, coming, () => release(leaving));
    lighten(
      list
        .filter(({ shop }) => shop.front.panes.length)
        .map(({ shop: { front, frame, at } }): Spill => {
          const wide = Math.min(1, (front.opening[1] - front.opening[0]) / 5);
          return [at.x, at.z, Math.atan2(-frame.elements[10], frame.elements[8]), 0.35 + 0.3 * wide];
        }),
    );
  }
  /** The glass of the shops that are dressed now. */
  let glazed: { rows: [ShopFront, T.Matrix4][]; mesh: T.Mesh } | undefined;
  const smashed = new Set<string>();
  const paneKey = ({ elements: e }: T.Matrix4, [l, , b]: readonly number[]) => ["pane", e[12] * 10, e[14] * 10, l * 100, b * 100].map((v) => (typeof v === "number" ? Math.round(v) : v)).join();
  /** Splinters that stick in the frame of a broken pane, each as three corners. */
  function* splinters([l, r, b, t]: readonly number[]) {
    const [w, h] = [r - l, t - b],
      many = Math.max(8, Math.round((2 * (w + h)) / 0.22));
    const edge = (s: number): [number, number] => {
      const at = (((s % 1) + 1) % 1) * 2 * (w + h);
      return at < w ? [l + at, b] : at < w + h ? [r, b + at - w] : at < 2 * w + h ? [r - (at - w - h), t] : [l, t - (at - 2 * w - h)];
    };
    for (let i = 0; i < many; i++) {
      const luck = Math.abs(Math.sin((l + b * 7 + i) * 91.7));
      if (luck < 0.25) continue;
      const [p, q] = [edge(i / many), edge((i + 0.9) / many)],
        deep = 0.05 + 0.3 * luck * luck;
      const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
        c = [(l + r) / 2, (b + t) / 2],
        away = Math.hypot(c[0] - m[0], c[1] - m[1]) || 1;
      yield [p, q, [m[0] + ((c[0] - m[0]) * deep) / away, m[1] + ((c[1] - m[1]) * deep) / away]];
    }
  }
  /** Draws the glass again after a pane broke or came back. */
  function reglaze() {
    if (!glazed) return;
    const { rows, mesh } = glazed,
      { geometry } = glazing(rows);
    mesh.geometry.dispose();
    mesh.geometry = geometry;
  }
  function glazing(rows: [ShopFront, T.Matrix4][]) {
    const position: number[] = [], normal: number[] = [], uv: number[] = [], ground: number[] = [], index: number[] = [];
    const p = new T.Vector3();
    for (const [f, frame] of rows) {
      const e = frame.elements;
      for (const pane of f.panes) {
        const [l, r, b, t] = pane,
          first = position.length / 3,
          broken = smashed.has(paneKey(frame, pane));
        const corners = broken
          ? [...splinters(pane)].flat().map(([u, v]) => [u, v, (u - l) / (r - l), (v - b) / (t - b)])
          : [[l, b, 0, 0], [r, b, 1, 0], [r, t, 1, 1], [l, t, 0, 1]];
        for (const [u, v, s, q] of corners) {
          p.set(u, v, glassDepth + 0.008).applyMatrix4(frame);
          position.push(p.x, p.y, p.z);
          normal.push(e[8], e[9], e[10]);
          uv.push(s, q);
          ground.push(e[13] - 0.1);
        }
        if (broken) for (let i = 0; i < corners.length; i++) index.push(first + i);
        else index.push(first, first + 1, first + 2, first, first + 2, first + 3);
      }
    }
    const g = new T.BufferGeometry().setIndex(index);
    g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.setAttribute("ground", new T.Float32BufferAttribute(ground, 1));
    return new T.Mesh(g, materials.glass);
  }
  return Object.assign(group, {
    focus,
    clear() {
      clear();
      last = undefined;
      words?.hide(new Set());
    },
    /** Keeps the sidewalk things clear of the bicycles of the street, once they are known. */
    avoid(places: typeof stands) {
      stands = places;
      if (!last || !(places.bikes.length || places.posts.length)) return;
      focus(...last);
      changed();
    },
    /** What stands on the sidewalk gives way. `post` puts it in the path of cars, as shops are dressed. */
    breakables(breaker: Breaker, material: T.Material, post: (post: Post) => void): Breakables {
      const known = new Set<string>(),
        p = new T.Vector3();
      guard = () => {
        for (const one of standing?.things.values() ?? []) {
          if (known.has(one.key)) continue;
          known.add(one.key);
          const frail = outsideFrail(one, breaker, material);
          for (const [u, z, radius] of postsIn(one.thing.room)) {
            p.set(u, 0, z).applyMatrix4(one.frame);
            post([p.x, p.z, radius, undefined, undefined, frail]);
          }
        }
      };
      guard();
      return { samples: [] };
    },
    /** Breaks the shop windows that a blow against a house reaches. */
    smash({ at: [x, z], floor, hard, by }: Blow, breaker: Breaker): Broken[] {
      const broken: Broken[] = [];
      if (!glazed || hard < breaksAt(strengths.pane, by.mass)) return broken;
      const p = new T.Vector3();
      for (const [f, frame] of glazed.rows) {
        const e = frame.elements;
        if (Math.hypot(e[12] - x, e[14] - z) > 25) continue;
        for (const pane of f.panes) {
          const [l, r, b, t] = pane,
            key = paneKey(frame, pane);
          if (smashed.has(key) || e[13] + b - floor > 1.5) continue;
          // The nearest place of its foot to the blow.
          const along = Math.max(l, Math.min(r, (x - e[12]) * e[0] + (z - e[14]) * e[2]));
          p.set(along, b, 0).applyMatrix4(frame);
          if (Math.hypot(p.x - x, p.z - z) > 1 + hard * 0.05) continue;
          smashed.add(key);
          breaker.bend(key, () => {
            smashed.delete(key);
            reglaze();
          });
          const at: Broken["at"] = [p.x + e[8] * 0.2, p.z + e[10] * 0.2];
          broken.push({ frail: { stuff: "pane", tall: Math.min(2.2, t - b), fell() {} }, from: at, to: at, at, hard, by });
        }
      }
      if (broken.length) reglaze();
      return broken;
    },
    setWinter(on: boolean) {
      shared.warm.value = on ? 1 : 0;
    },
    /** The surveyed shop at a place on a wall. */
    at(x: number, y: number, z: number) {
      const p = new T.Vector3(x, y, z);
      let best: Place | undefined, near = 5;
      for (const s of plain.values())
        if (s?.place && s.at.distanceTo(p) < near) (near = s.at.distanceTo(p)), (best = s.place);
      return best;
    },
    /** Draws the shops again once what their photos show has arrived. */
    portray(found: Record<string, Portrait>) {
      Object.assign(portraits, found);
      for (const key in found) plain.delete(key);
      // Files arrive a few at a time: one drawing serves them all.
      clearTimeout(waiting);
      waiting = window.setTimeout(() => {
        if (!last) return;
        focus(...last);
        changed();
      }, 120);
    },
    dispose() {
      clearTimeout(waiting);
      clear();
      for (const g of shapeCache.values()) g.dispose();
      for (const m of Object.values(materials)) m.dispose();
      map.dispose();
      rooms.table.dispose();
    },
  });
}
