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
  Female_Adult_04: { sex: "f", age: "adult" },
  Male_Child_01: { sex: "m", age: "child", own: true },
  Male_Child_02: { sex: "m", age: "child", bare: true },
  Male_Adult_06: { sex: "m", age: "adult" },
  Male_Adult_09: { sex: "m", age: "teen" },
  Male_Adult_11: { sex: "m", age: "adult" },
  Business_Female_03: { sex: "f", age: "adult", suit: true, bare: true },
  Business_Male_02: { sex: "m", age: "adult", suit: true },
  Business_Male_05: { sex: "m", age: "adult", suit: true },
  Chef_Female_01: { sex: "f", age: "adult", hatted: true, own: true, suit: true },
  Medical_Male_01: { sex: "m", age: "adult", own: true, suit: true },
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
const trousers = ["#14161b", "#1d2a42", "#2c3f5e", "#5d7a9c", "#8b7a5a", "#4d5138", "#54575c", "#4f1f28", "#c8c0ae", "#2b2521"].map(seen);
/** Hair as it grows, and as it comes from a bottle. */
const manes = ["#15110f", "#2c1c12", "#4b2e1a", "#6d4526", "#8a3f1c", "#a87c45", "#cba468"].map(seen),
  bottled = ["#d8d2c4", "#c4477a", "#2f8f94", "#6b3fa0", "#b3202c"].map(seen),
  silver: Colour = [0.36, 0.35, 0.33];
const straws = ["#cdb27a", "#d9c69a", "#a98654", "#ece4d0"].map(seen);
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
  /** What they do for a moment now and then while they stand. */
  habits: readonly string[];
  /** Runs for the sport of it. */
  jogs?: boolean;
  /** How far the back bends forward, in radians. */
  stoop: number;
  dress: Dress;
  hat?: { kind: "tuque" | "turban" | "cap" | "straw" | "bucket"; colour: Colour; /** With its peak at the back. */ back?: boolean };
  /** What they look through. */
  eyes?: "glasses" | "shades";
  headphones?: Colour;
  scarf?: Colour;
  /** The hood of the coat, down at the back. */
  hood?: Colour;
  loads: { kind: Load; colour: Colour }[];
};

/** Ways to walk, with the metres a second at which they were recorded. The usual ones come more than once. */
const gaits: Record<"f" | "m" | "old", readonly (readonly [clip: string, pace: number])[]> = {
  f: [
    ...(["walk f", "walk f2", "walk f4"] as const).flatMap((clip) => [[clip, 1.31], [clip, 1.31]] as const),
    ...([["brisk f", 1.53], ["brisk f", 1.53], ["brisk f2", 1.75], ["proud f", 1.2], ["proud f", 1.2]] as const),
    ...([["walk f3", 1.05], ["swagger f", 0.97], ["silly f", 0.92]] as const),
  ],
  m: [
    ...(["walk", "walk m2", "walk m3"] as const).flatMap((clip) => [[clip, 1.38], [clip, 1.38]] as const),
    ...([["brisk m", 1.5], ["brisk m", 1.5], ["brisk m2", 1.8], ["swagger m2", 1.34], ["swagger m2", 1.34]] as const),
    ...([["swagger m", 1.1], ["silly m", 1.0]] as const),
  ],
  old: [["slow", 0.86], ["slow m2", 0.9], ["slow f", 0.9]],
};
const habits = {
  f: ["look f", "hair", "look f", "leg"],
  m: ["look m", "look m2", "scratch", "face", "leg", "stretch", "yawn"],
};
/** Who had a few too many, late at night. */
export const tipsy = (who: Persona): Persona => ({ ...who, walk: `drunk ${who.sex}`, idle: "sway", pace: 0.84, jogs: false, habits: [] });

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
  const { sex, age, hatted, own, bearded, bare, wrapped, suit, fair, robe } = cast[name];
  const old = age === "elder",
    young = age === "child";
  const dress: Dress = {};
  // What more there is to tell them apart by.
  const flair = dice(seed ^ 0x2f6e2b1),
    pick = <V>(list: readonly V[]) => list[Math.floor(flair() * list.length)];
  if (!own && luck() < 0.72) {
    const cloth = one(suit ? sober : cloths);
    dress.dye = [...(cloth.map((v) => v / Math.max(0.02, light)) as Colour), 0.9];
  }
  if (!young) dress.round = [0, 0, -0.006, 0.012, 0.022, 0.04][Math.floor(luck() * 6)] * (old ? 1.2 : 1);
  if (old && !fair) dress.hair = [...silver, 0.55 + luck() * 0.45];
  else if (!young && !old && !hatted && flair() < 0.45) dress.hair = [...pick(flair() < 0.12 ? bottled : manes), 0.85];
  if (!bare && !robe && !young && !suit && !wrapped && flair() < 0.6) dress.legs = pick(trousers);
  const turban = bearded && luck() < 0.7,
    who: Persona = {
      shape,
      sex,
      age,
      tall: (young ? 0.72 + luck() * 0.24 : 0.94 + luck() * 0.1) * (old ? 0.97 : 1),
      pace: old ? 0.7 + luck() * 0.35 : young ? 1.05 + luck() * 0.2 : 1.1 + luck() * 0.5,
      walk: "walk",
      idle: sex === "f" ? (luck() < 0.6 ? "idle f" : "wait f") : luck() < 0.1 ? "music" : luck() < 0.5 ? "idle" : "wait",
      habits: young ? [] : habits[sex],
      stoop: old ? 0.05 + luck() * 0.16 : 0,
      dress,
      loads: [],
    };
  if (!young) {
    const [walk, usual] = one(old ? gaits.old.filter(([clip]) => clip !== (sex === "f" ? "slow m2" : "slow f")) : gaits[sex]);
    // They go about as fast as it was recorded, so that their steps have their own length.
    Object.assign(who, { walk, pace: usual * (0.9 + luck() * 0.2) });
  }
  if (!old && !young && !suit && !who.stoop && luck() < 0.04) Object.assign(who, { jogs: true, walk: `run slow ${sex}`, pace: 2.25 + luck() * 0.25 });
  if (turban) who.hat = { kind: "turban", colour: one([...cloths, ...knits]) };
  if (!winter && !hatted && !turban) {
    const p = flair();
    if (p < (old ? 0.12 : sex === "m" ? 0.17 : 0.06)) who.hat = { kind: "cap", colour: pick(knits), back: !old && flair() < 0.25 };
    else if (p < (young ? 0.1 : 0.23)) who.hat = { kind: "straw", colour: pick(straws) };
    else if (p < (old ? 0.24 : 0.28)) who.hat = { kind: "bucket", colour: pick([...cloths, ...straws]) };
  }
  if (!wrapped && !young) {
    const p = flair();
    if (p < (old ? 0.5 : 0.17)) who.eyes = "glasses";
    else if (p < (winter || old ? 0.55 : 0.34)) who.eyes = "shades";
  }
  if (!old && !young && !hatted && !who.hat && flair() < 0.09) who.headphones = pick(knits);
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
  if (who.jogs) return who;
  if (old && luck() < 0.35) who.loads.push({ kind: "cane", colour: seen("#4a3018") });
  else if (!young && luck() < 0.24) who.loads.push({ kind: "bag", colour: one([seen("#c9b48c"), seen("#d8d8d4"), seen("#3f6a4a")]) });
  if (!old && luck() < (age === "adult" ? 0.24 : 0.6)) who.loads.push({ kind: "backpack", colour: one([...coats, ...knits]) });
  else if (sex === "f" && !young && luck() < 0.35) who.loads.push({ kind: "tote", colour: one(coats) });
  return who;
}
