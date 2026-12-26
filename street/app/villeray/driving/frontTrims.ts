import * as T from "three";
import type { Loose } from "../facades.ts";
import { surfaces } from "../tiles.ts";
import type { Trim, Trims } from "../trims.ts";
import type { Rows } from "../yardBars.ts";
import { bentBy, type Bends } from "./bends.ts";
import type { Breaker } from "./breaking.ts";
import type { Fronts } from "./frontSolids.ts";
import { merged } from "./merged.ts";
import type { Post, Wall } from "./obstacles.ts";
import { rewrite } from "./patch.ts";
import { shards } from "./shards.ts";
import { breaksAt, strengths, type Broken, type Frail, type Strength, type Stuff } from "./strength.ts";

const stuffOf: Record<Loose, Stuff> = { window: "pane", door: "door", rail: "railing", post: "column", hand: "railing" };
/** How far from the place of a blow each still feels it, in metres. */
const shaken: Record<Loose, number> = { window: 1, door: 0.8, rail: 0.7, post: 0.5, hand: 0.5 };
/** Into how many pieces each falls. */
const pieces: Record<Loose, number> = { window: 4, door: 3, rail: 4, post: 1, hand: 2 };
/** No bumper or bonnet reaches higher than this above the road. */
const reach = 1.5;

/** A square whose homes are known, and its bars as they were made. */
type Square = Trims & { key: string };
/** How the bars of something broken are drawn now. */
type Look = { places: Float32Array; colors: Float32Array; surfaces: Float32Array; bars: number };

/** A blow against a house: where, how high the road is there, the way it bounces off and how hard. */
export type Blow = { at: [x: number, z: number]; floor: number; out: [x: number, z: number]; hard: number; by: Broken["by"] };

/**
 * Windows, doors, railings and posts of the homes, which a car takes with it when it runs into the
 * front. The house itself stands.
 */
export function frontTrims(material: T.Material, stairs?: Bends) {
  const unit = new T.BoxGeometry();
  const meshes = new Map<T.InstancedMesh, Rows>(),
    looks = new Map<string, Look>();
  // The squares around the car. The bars of all homes would fill a phone.
  const most = 4;
  let squares: Square[] = [];
  const asked = new Set<string>();

  /** Draws the bars of something as they are to look now. */
  function draw(mesh: T.InstancedMesh, stretches: number[], { places, colors, surfaces, bars }: Look) {
    const { surface } = mesh.geometry.attributes as Record<string, T.BufferAttribute>;
    // What is drawn with the surface of a wall is the glass.
    let n = surface ? bars : 0;
    for (let i = 0; i < stretches.length; i += 2) {
      const [from, many] = [stretches[i], stretches[i + 1]];
      rewrite(mesh.instanceMatrix, from, places.subarray(n * 16, (n + many) * 16));
      rewrite(mesh.instanceColor!, from, colors.subarray(n * 3, (n + many) * 3));
      if (surface) rewrite(surface, from, surfaces.subarray(n, n + many));
      n += many;
    }
  }
  const show = (key: string, look: Look) => {
    for (const [mesh, rows] of meshes) if (rows[key]) draw(mesh, rows[key], look);
  };
  const whole = ({ from, bars, panes }: Trim, all: Trims): Look => ({
    places: all.places.slice(from * 16, (from + bars + panes) * 16),
    colors: all.colors.slice(from * 3, (from + bars + panes) * 3),
    surfaces: all.surfaces.slice(from, from + bars + panes),
    bars,
  });
  const place = new T.Matrix4(),
    press = new T.Matrix4(),
    tint = new T.Color();
  /** Each of some bars where it stands, with its colour. */
  const barsOf = (look: Look, from: number, to: number) =>
    Array.from({ length: to - from }, (_, i) => [
      new T.Matrix4().fromArray(look.places, (from + i) * 16),
      new T.Color().fromArray(look.colors, (from + i) * 3),
    ] as const);

  /** An opening after its glass or its leaf went: dark, with splinters left along its edge. */
  function opened(look: Look, luck: () => number): Look {
    const { bars } = look,
      left: Look = { ...look, places: new Float32Array(look.places.length), colors: look.colors.slice(), surfaces: look.surfaces.slice() };
    const size = (i: number) => {
      place.fromArray(look.places, i * 16);
      const [u, v] = [0, 4].map((k) => Math.hypot(place.elements[k], place.elements[k + 1], place.elements[k + 2]));
      return u * v;
    };
    const all = look.surfaces.length;
    const darken = (i: number) => {
      left.places.set(look.places.subarray(i * 16, (i + 1) * 16), i * 16);
      tint.set("#0b0c0e").toArray(left.colors, i * 3);
      left.surfaces[i] = surfaces.indexOf("panel");
    };
    let widest = -1;
    for (let i = bars; i < all; i++) {
      darken(i);
      if (widest < 0 || size(i) > size(widest)) widest = i;
    }
    // A leaf without glass leaves the dark of the room behind it too.
    if (widest < 0) {
      for (let i = 0; i < bars; i++) if (widest < 0 || size(i) > size(widest)) widest = i;
      if (widest >= 0) darken(widest);
      return left;
    }
    // Corners of small squares that stand on their point stick out from behind the frame.
    const e = place.fromArray(look.places, widest * 16).elements,
      [w, h] = [Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6])];
    for (let i = 0; i < bars; i++) {
      const s = i / bars + luck() * 0.06,
        side = Math.floor(s * 4) % 4,
        along = ((s * 4) % 1) - 0.5,
        long = 0.1 + luck() * 0.16;
      const [u, v] = side % 2 ? [side > 1 ? -0.5 : 0.5, along] : [along, side ? 0.5 : -0.5];
      press
        .makeTranslation(u * w, v * h, 0.022)
        .multiply(new T.Matrix4().makeRotationZ(Math.PI / 4 + (luck() - 0.5) * 0.5))
        .multiply(new T.Matrix4().makeScale(long, long * (0.5 + luck() * 0.5), 0.004));
      // The same corner of the opening, without its stretch.
      const frame = new T.Matrix4().makeBasis(
        new T.Vector3(e[0], e[1], e[2]).normalize(),
        new T.Vector3(e[4], e[5], e[6]).normalize(),
        new T.Vector3(e[8], e[9], e[10]).normalize(),
      );
      frame.setPosition(e[12], e[13], e[14]).multiply(press).toArray(left.places, i * 16);
      tint.set("#aebfbd").toArray(left.colors, i * 3);
    }
    return left;
  }
  /** A leaf that hangs askew and is pushed in at its foot. */
  function dented(look: Look, trim: Trim, hard: number, luck: () => number): Look {
    const left: Look = { ...look, places: look.places.slice() };
    const [x, y, z] = [(trim.a[0] + trim.b[0]) / 2, trim.foot, (trim.a[1] + trim.b[1]) / 2];
    const e = place.fromArray(look.places, 0).elements;
    const across = new T.Vector3(trim.b[0] - trim.a[0], 0, trim.b[1] - trim.a[1]).normalize(),
      out = new T.Vector3(e[8], 0, e[10]).normalize();
    const lean = Math.min(0.09, 0.02 + hard * 0.007),
      roll = (luck() < 0.5 ? -1 : 1) * lean * 0.5;
    press
      .makeTranslation(x - out.x * 0.03, y, z - out.z * 0.03)
      .multiply(new T.Matrix4().makeRotationAxis(out, roll))
      .multiply(new T.Matrix4().makeRotationAxis(across, Math.sign(out.z * across.x - out.x * across.z) * lean))
      .multiply(new T.Matrix4().makeTranslation(-x, -y, -z));
    for (let i = 0; i < left.surfaces.length; i++) {
      const o = i * 16;
      place.fromArray(look.places, o).premultiply(press);
      place.toArray(left.places, o);
    }
    return left;
  }

  /** How far a place on the ground lies from something. */
  function away({ a, b }: Trim, [x, z]: readonly [number, number]) {
    const [u, w] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * w) / (u * u + w * w || 1)));
    return Math.hypot(x - a[0] - u * t, z - a[1] - w * t);
  }
  const trims = {
    /** Keeps an eye on a mesh with what can be taken off some fronts. What is gone is left out at once. */
    watch(mesh: T.InstancedMesh, rows: Rows) {
      meshes.set(mesh, rows);
      mesh.addEventListener("dispose", () => meshes.delete(mesh));
      for (const [key, look] of looks) if (rows[key]) draw(mesh, rows[key], look);
    },
    /** Has the bars of the homes around a car at hand. `size` is the width of a square. */
    follow(x: number, z: number, size: number, ask: (x: number, z: number) => Promise<Trims>) {
      const near = 25;
      for (const [u, v] of [[0, 0], [near, 0], [-near, 0], [0, near], [0, -near]]) {
        const [i, j] = [Math.floor((x + u) / size), Math.floor((z + v) / size)],
          key = i + "/" + j;
        const at = squares.findIndex((s) => s.key === key);
        if (at >= 0) {
          if (at) squares.unshift(...squares.splice(at, 1));
          continue;
        }
        if (asked.has(key)) continue;
        asked.add(key);
        ask(i, j)
          .then((made) => {
            squares = [{ ...made, key }, ...squares].slice(0, most);
          })
          // The next moment there asks again.
          .catch(() => {})
          .finally(() => asked.delete(key));
      }
    },
    /** Takes off what a blow against a house reaches. Returns what gave way, for the ear and the dust. */
    smash({ at, floor, out, hard, by }: Blow, breaker: Breaker, luck: () => number = Math.random): Broken[] {
      const broken: Broken[] = [];
      const deep = bentBy(hard, by.mass);
      // The railing goes, and what it stood on is pushed in.
      if (stairs && deep && squares.some(({ list }) => list.some((t) => t.kind === "hand" && away(t, at) < 0.9)))
        breaker.bend({}, stairs.push(at[0], floor + 0.45, at[1], [-out[0], -out[1]], deep));
      for (const square of squares)
        for (const trim of square.list) {
          if (trim.foot - floor > reach || trim.top - floor < 0.1) continue;
          if (away(trim, at) > shaken[trim.kind] + (trim.kind === "window" ? hard * 0.05 : 0)) continue;
          const one = trims.strike(trim.key, { at, hard, by, out }, breaker, luck);
          if (one) broken.push(one);
        }
      return broken;
    },
    /** Where the drawn front of a house stands before a place at its foot, if there is one. */
    front([x, z]: Blow["at"], out: Blow["out"]): Blow["at"] | undefined {
      for (const { fronts } of squares)
        for (let i = 0; i < fronts.length; i += 5) {
          const [u, v, p, q, half] = fronts.slice(i, i + 5);
          const [dx, dz] = [x - u, z - v],
            off = dx * p + dz * q;
          if (p * out[0] + q * out[1] > 0.9 && Math.abs(off) < 0.5 && Math.abs(dx * q - dz * p) < half) return [x - p * off, z - q * off];
        }
    },
    /** Low railings and posts beside the stairs, which stand on the ground, as something that a car runs over. */
    low(all: Fronts["low"], breaker: Breaker): { walls: Wall[]; posts: Post[] } {
      const walls: Wall[] = [],
        posts: Post[] = [];
      for (const { key, line, kind, tall } of all) {
        const frail: Frail = {
          stuff: stuffOf[kind],
          tall,
          whole: true,
          standing: () => !breaker.gone(key),
          fell: (one) => void trims.strike(key, one, breaker),
        };
        if (kind === "post") posts.push([line[0], line[1], 0.09, undefined, undefined, frail]);
        else walls.push([...line, frail]);
      }
      return { walls, posts };
    },
    /** Hits one of them, wherever it hangs. */
    strike(
      key: string,
      { at, hard, by, out }: Pick<Blow, "at" | "hard" | "by"> & { out?: Blow["out"] },
      breaker: Breaker,
      luck: () => number = Math.random,
    ): Broken | undefined {
      const square = squares.find((s) => s.list.some((t) => t.key === key)),
        trim = square?.list.find((t) => t.key === key);
      if (!square || !trim || breaker.gone(key)) return;
      const stuff = stuffOf[trim.kind],
        strength: Strength = strengths[stuff];
      const breaks = hard >= breaksAt(strength, by.mass),
        dents = strength.dents !== undefined && hard >= breaksAt({ energy: strength.dents }, by.mass);
      if (!breaks && (!dents || looks.has(key))) return;
      const before = whole(trim, square);
      const one: Broken = {
        frail: { stuff, tall: Math.max(0.4, trim.top - trim.foot), fell() {} },
        from: at,
        to: at,
        at,
        hard,
        by,
        dented: !breaks,
      };
      const turned = Math.atan2(trim.a[1] - trim.b[1], trim.b[0] - trim.a[0]);
      const put = (look?: Look) => {
        if (look) looks.set(key, look);
        else looks.delete(key);
        show(key, look ?? before);
      };
      if (!breaks) {
        put(dented(before, trim, hard, luck));
        breaker.bend(key, () => put());
        return one;
      }
      // Off a wall it comes back at the car.
      const pushed = out
        ? { ...by, vx: by.vx * 0.5 + out[0] * hard * 0.4, vz: by.vz * 0.5 + out[1] * hard * 0.4 }
        : by;
      breaker.fell(
        {
          key,
          heading: turned,
          parts() {
            const shape = merged([[unit, barsOf(before, 0, before.bars)]]);
            return shape ? shards(shape, pieces[trim.kind]).map((shape) => ({ material, shape })) : [];
          },
          show: (on) =>
            put(on ? undefined : trim.kind === "window" || trim.kind === "door" ? opened(before, luck) : { ...before, places: new Float32Array(before.places.length) }),
        },
        { ...one, by: pushed },
      );
      return one;
    },
  };
  return trims;
}
export type FrontTrims = ReturnType<typeof frontTrims>;
