import type { Dress, Shape } from "./folk.ts";

/** What is known of someone from their picture. */
type Kind = {
  sex: "f" | "m";
  age: "child" | "teen" | "adult" | "elder";
  /** Wears a scarf, a cap or a hood already, which nothing goes over. */
  hatted?: boolean;
  /** The cloth is never dyed, because it is part of a print or of an outfit. */
  own?: boolean;
  /** The same cloth from the shoulders down, which only comes in sober colours. */
  suit?: boolean;
  /** Bare legs, which get tights in winter. */
  bare?: boolean;
  /** A shawl or a long coat over the shoulders, so that no other coat goes over it. */
  wrapped?: boolean;
  /** Fair or white hair already, which is not made grey. */
  fair?: boolean;
  /** A robe to below the knees, which does not fold over a seat. */
  robe?: boolean;
  /** Has a beard, and may wear a turban. */
  bearded?: boolean;
};
export const cast: Record<string, Kind> = {
  Female_Adult_01: { sex: "f", age: "adult" },
  Female_Adult_02: { sex: "f", age: "adult", bare: true },
  Female_Adult_03: { sex: "f", age: "adult" },
  Female_Adult_05: { sex: "f", age: "adult" },
  Female_Adult_06: { sex: "f", age: "adult", hatted: true, wrapped: true, robe: true },
  Female_Adult_07: { sex: "f", age: "adult", suit: true },
  Female_Adult_08: { sex: "f", age: "adult" },
  Female_Adult_09: { sex: "f", age: "adult", suit: true },
  Female_Adult_11: { sex: "f", age: "adult", bare: true, suit: true },
  Female_Adult_12: { sex: "f", age: "teen", own: true, bare: true },
  Female_Adult_13: { sex: "f", age: "elder", fair: true, suit: true },
  Female_Adult_14: { sex: "f", age: "adult" },
  Female_Adult_15: { sex: "f", age: "adult", bare: true },
  Female_Adult_17: { sex: "f", age: "teen" },
  Female_Party_02: { sex: "f", age: "adult", bare: true },
  Business_Female_01: { sex: "f", age: "adult", suit: true },
  Business_Female_02: { sex: "f", age: "elder", fair: true, suit: true },
  Sports_Female_02: { sex: "f", age: "adult" },
  Male_Adult_01: { sex: "m", age: "teen", bare: true },
  Male_Adult_02: { sex: "m", age: "adult" },
  Male_Adult_03: { sex: "m", age: "elder", suit: true },
  Male_Adult_04: { sex: "m", age: "adult", suit: true },
  Male_Adult_05: { sex: "m", age: "elder", own: true },
  Male_Adult_07: { sex: "m", age: "adult", suit: true },
  Male_Adult_08: { sex: "m", age: "adult" },
  Male_Adult_10: { sex: "m", age: "teen" },
  Male_Adult_12: { sex: "m", age: "adult", suit: true },
  Male_Adult_13: { sex: "m", age: "elder", own: true },
  Male_Adult_14: { sex: "m", age: "elder", suit: true },
  Male_Adult_15: { sex: "m", age: "adult", hatted: true, own: true },
  Male_Adult_16: { sex: "m", age: "teen" },
  Male_Adult_17: { sex: "m", age: "adult", bearded: true, own: true, robe: true },
  Male_Adult_18: { sex: "m", age: "teen", hatted: true, suit: true },
  Business_Male_04: { sex: "m", age: "elder", suit: true },
  Business_Male_07: { sex: "m", age: "elder" },
  Delivery_Male_01: { sex: "m", age: "adult", hatted: true },
  Female_Child_01: { sex: "f", age: "child", own: true },
  Female_Child_02: { sex: "f", age: "child", hatted: true, wrapped: true },
  Male_Child_01: { sex: "m", age: "child", own: true },
  Male_Child_02: { sex: "m", age: "child", bare: true },
};

type Colour = [r: number, g: number, b: number];
/** Colours as they are written in a stylesheet, as the light sees them. */
const seen = (hex: string): Colour =>
  [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92;
  }) as Colour;
const cloths = [
  ...["#26324a", "#3a3d42", "#5d2430", "#2f4a3a", "#8a6a2c", "#cfc6b4", "#41597a", "#7d3d28"],
  ...["#2d5a5e", "#77797c", "#4c3350", "#59603a", "#a34a4a", "#b98d6a", "#6f8fae", "#d9d6cf"],
].map(seen);
const sober = ["#26324a", "#3a3d42", "#4a2a30", "#2f4038", "#5b5d60", "#41506a", "#54483c", "#8a857b"].map(seen);
const coats = [
  ...["#1b1d21", "#1f2a3d", "#30343a", "#4a1f26", "#2b3d2f", "#6b5a43", "#8a8378", "#20232a"],
  ...["#7a2b22", "#39506b", "#b7ada0", "#4b4f3a", "#8c5a2b", "#171a1f", "#59364d", "#2d6266"],
].map(seen);
const knits = ["#8a2430", "#20293c", "#c9c2b2", "#39513e", "#b8862f", "#3f4246", "#6a3f56", "#d2d4d6"].map(seen);

/** What someone has with them. */
export type Load = "backpack" | "bag" | "tote" | "cane";
export type Persona = {
  /** Their number among the shapes. */
  shape: number;
  sex: "f" | "m";
  age: Kind["age"];
  /** As a share of the usual height, and metres per second. */
  tall: number;
  pace: number;
  /** Which recordings they walk and stand by. */
  walk: string;
  idle: string;
  /** How far the back bends forward, in radians. */
  stoop: number;
  dress: Dress;
  hat?: { kind: "tuque" | "turban"; colour: Colour };
  scarf?: Colour;
  /** The hood of the coat, down at the back. */
  hood?: Colour;
  loads: { kind: Load; colour: Colour }[];
};

/** Numbers that follow from a first one, always the same way. */
export function dice(seed: number) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Who may be met, to sit or to walk, by their numbers among the shapes. */
export const outdoors = (shapes: readonly Pick<Shape, "name">[], ages: readonly Kind["age"][], sits = false) =>
  shapes.flatMap(({ name }, n) => (ages.includes(cast[name].age) && !(sits && cast[name].robe) ? [n] : []));

/** Someone with a look, a gait and belongings of their own, which follow from a number. */
export function persona(
  shapes: readonly Pick<Shape, "name" | "light">[],
  shape: number,
  seed: number,
  winter: boolean,
): Persona {
  const luck = dice(seed);
  const one = <V>(list: readonly V[]) => list[Math.floor(luck() * list.length)];
  const { name, light = 0.1 } = shapes[shape];
  const { sex, age, hatted, own, bearded, bare, wrapped, suit, fair } = cast[name];
  const old = age === "elder",
    young = age === "child";
  const dress: Dress = {};
  if (!own && luck() < 0.72) {
    const cloth = one(suit ? sober : cloths);
    dress.dye = [...(cloth.map((v) => v / Math.max(0.02, light)) as Colour), 0.9];
  }
  if (!young) dress.round = [0, 0, -0.006, 0.012, 0.022, 0.04][Math.floor(luck() * 6)] * (old ? 1.2 : 1);
  if (old && !fair) dress.grey = 0.55 + luck() * 0.45;
  const turban = bearded && luck() < 0.7,
    who: Persona = {
      shape,
      sex,
      age,
      tall: (young ? 0.72 + luck() * 0.24 : 0.94 + luck() * 0.1) * (old ? 0.97 : 1),
      pace: old ? 0.7 + luck() * 0.35 : young ? 1.05 + luck() * 0.2 : 1.1 + luck() * 0.5,
      walk: "walk",
      idle: sex === "f" ? "idle f" : luck() < 0.5 ? "idle" : "wait",
      stoop: old ? 0.05 + luck() * 0.16 : 0,
      dress,
      loads: [],
    };
  who.walk = old
    ? "slow"
    : who.pace < 1.22
      ? sex === "f" ? "stroll f" : "stroll m"
      : sex === "f" ? one(["walk f", "walk f2"]) : one(["walk", "walk m2"]);
  if (turban) who.hat = { kind: "turban", colour: one([...cloths, ...knits]) };
  if (winter) {
    const colour = young ? one([...knits, ...coats.slice(8)]) : one(coats),
      quilted = young || luck() < 0.62;
    if (!wrapped) dress.coat = [...colour, quilted ? 0.03 : 0.017];
    dress.quilted = quilted;
    dress.warm = true;
    dress.tights = bare;
    if (!hatted && !turban && luck() < (young ? 1 : 0.7)) who.hat = { kind: "tuque", colour: one(knits) };
    if (wrapped) who.scarf = undefined;
    else if (luck() < 0.6) who.scarf = one(knits);
    else if (quilted) who.hood = colour.map((v) => v * 0.85) as Colour;
  }
  if (who.hat) dress.covered = true;
  if (old && luck() < 0.35) who.loads.push({ kind: "cane", colour: seen("#4a3018") });
  else if (!young && luck() < 0.24) who.loads.push({ kind: "bag", colour: one([seen("#c9b48c"), seen("#d8d8d4"), seen("#3f6a4a")]) });
  if (!old && luck() < (age === "adult" ? 0.24 : 0.6)) who.loads.push({ kind: "backpack", colour: one([...coats, ...knits]) });
  else if (sex === "f" && !young && luck() < 0.35) who.loads.push({ kind: "tote", colour: one(coats) });
  return who;
}
