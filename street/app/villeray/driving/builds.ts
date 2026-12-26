import type { Motor } from "./engineLoops.ts";

/** Which recordings an engine plays, or none for an electric one, at which pitch, and how loud. */
export type Voice = { motor: Motor | "electric"; pitch: number; loud: number };
/**
 * How each class of car is built: the one table that driving, crashes, springs and sound read.
 * Typical figures of real cars with a driver on board.
 */
export type Build = {
  /** Tonnes, and kilowatts of the engine. */
  mass: number;
  power: number;
  /** How much of the push goes to the front wheels: 1 front-drive, 0 rear-drive. */
  front: number;
  /** How far behind the front axle the weight sits, as a share of the wheelbase. */
  nose: number;
  /** How high above the road it sits, in metres. */
  high: number;
  /** What the tyres hold, against those of an ordinary car, in g. */
  grip: number;
  /** What the brakes can do, in metres per second squared. */
  brakes: number;
  /** Kilometres per hour: at most, at the red line of the first gear, and backwards. */
  top: number;
  first: number;
  back: number;
  /** One gear is an electric car. */
  gears: number;
  /** Seconds without a push while the gear changes. */
  shift: number;
  /** How far a wheel moves in its arch, in metres, and how softly the body leans: 1 is ordinary. */
  travel: number;
  soft: number;
  /** How fast the steering wheel goes round: 1 is ordinary. */
  quick: number;
  voice: Voice;
  /** Warns with a beep when it backs up. */
  beeps?: boolean;
};

const small = (pitch = 1, loud = 1) => ({ motor: "small" as const, pitch, loud });
const diesel = (pitch = 1, loud = 1) => ({ motor: "van" as const, pitch, loud });

export const builds = {
  city:      { mass: 1.1,  power: 85,  front: 1,    nose: 0.37, high: 0.53, grip: 1.05, brakes: 9.4,  top: 175, first: 46, back: 46, gears: 5, shift: 0.2,  travel: 0.075, soft: 0.95, quick: 1.15, voice: small(1.08) },
  compact:   { mass: 1.45, power: 125, front: 1,    nose: 0.39, high: 0.54, grip: 1.07, brakes: 9.8,  top: 195, first: 50, back: 50, gears: 6, shift: 0.16, travel: 0.085, soft: 1,    quick: 1.05, voice: small() },
  sedan:     { mass: 1.6,  power: 145, front: 1,    nose: 0.4,  high: 0.55, grip: 1.05, brakes: 9.6,  top: 200, first: 52, back: 50, gears: 6, shift: 0.18, travel: 0.09,  soft: 1.1,  quick: 1,    voice: small(0.94) },
  taxi:      { mass: 1.75, power: 155, front: 1,    nose: 0.41, high: 0.56, grip: 1,    brakes: 9.2,  top: 180, first: 54, back: 50, gears: 6, shift: 0.16, travel: 0.095, soft: 1.35, quick: 0.95, voice: small(0.9, 0.9) },
  electric:  { mass: 1.85, power: 208, front: 0,    nose: 0.52, high: 0.45, grip: 1.08, brakes: 9.8,  top: 200, first: 60, back: 50, gears: 1, shift: 0,    travel: 0.08,  soft: 0.75, quick: 1.1,  voice: { motor: "electric", pitch: 1, loud: 1 } },
  family:    { mass: 2.1,  power: 190, front: 1,    nose: 0.43, high: 0.68, grip: 0.98, brakes: 9.1,  top: 185, first: 54, back: 48, gears: 6, shift: 0.2,  travel: 0.1,   soft: 1.2,  quick: 0.9,  voice: small(0.86) },
  crossover: { mass: 1.75, power: 187, front: 0.3,  nose: 0.42, high: 0.64, grip: 1,    brakes: 9.4,  top: 190, first: 50, back: 50, gears: 6, shift: 0.18, travel: 0.105, soft: 1.15, quick: 0.97, voice: small(0.95) },
  suv:       { mass: 2.75, power: 205, front: 0.42, nose: 0.48, high: 0.78, grip: 0.94, brakes: 8.8,  top: 190, first: 52, back: 48, gears: 6, shift: 0.22, travel: 0.13,  soft: 1.3,  quick: 0.85, voice: small(0.72, 1.1) },
  pickup:    { mass: 2.6,  power: 290, front: 0,    nose: 0.42, high: 0.8,  grip: 0.93, brakes: 8.6,  top: 175, first: 54, back: 48, gears: 8, shift: 0.14, travel: 0.15,  soft: 1.35, quick: 0.85, voice: small(0.68, 1.2) },
  van:       { mass: 2.5,  power: 115, front: 1,    nose: 0.44, high: 0.92, grip: 0.9,  brakes: 8.4,  top: 155, first: 40, back: 42, gears: 6, shift: 0.3,  travel: 0.11,  soft: 1.25, quick: 0.8,  voice: diesel() },
  truck:     { mass: 6.5,  power: 170, front: 0,    nose: 0.56, high: 1.25, grip: 0.78, brakes: 6.9,  top: 115, first: 30, back: 32, gears: 6, shift: 0.45, travel: 0.13,  soft: 1.05, quick: 0.65, voice: diesel(0.8, 1.15), beeps: true },
  heavy:     { mass: 14,   power: 250, front: 0,    nose: 0.62, high: 1.35, grip: 0.74, brakes: 6.2,  top: 95,  first: 26, back: 25, gears: 6, shift: 0.45, travel: 0.14,  soft: 0.95, quick: 0.55, voice: diesel(0.66, 1.25), beeps: true },
  ambulance: { mass: 4.6,  power: 240, front: 0,    nose: 0.55, high: 1.05, grip: 0.86, brakes: 8,    top: 155, first: 42, back: 42, gears: 6, shift: 0.22, travel: 0.12,  soft: 1.15, quick: 0.8,  voice: diesel(0.92, 1.1) },
  police:    { mass: 2.1,  power: 235, front: 0.35, nose: 0.46, high: 0.62, grip: 1.08, brakes: 10,   top: 215, first: 58, back: 55, gears: 8, shift: 0.1,  travel: 0.1,   soft: 0.85, quick: 1.05, voice: small(0.78, 1.15) },
  classic:   { mass: 1.65, power: 190, front: 0,    nose: 0.45, high: 0.56, grip: 0.86, brakes: 7.6,  top: 185, first: 68, back: 50, gears: 4, shift: 0.32, travel: 0.11,  soft: 1.7,  quick: 0.85, voice: small(0.62, 1.3) },
  sports:    { mass: 1.5,  power: 290, front: 0,    nose: 0.5,  high: 0.46, grip: 1.14, brakes: 10.6, top: 215, first: 62, back: 55, gears: 7, shift: 0.07, travel: 0.065, soft: 0.5,  quick: 1.25, voice: small(0.98, 1.25) },
  supercar:  { mass: 1.55, power: 450, front: 0,    nose: 0.58, high: 0.43, grip: 1.24, brakes: 11.4, top: 220, first: 72, back: 55, gears: 7, shift: 0.05, travel: 0.05,  soft: 0.36, quick: 1.35, voice: small(1.16, 1.4) },
} satisfies Record<string, Build>;
export type Class = keyof typeof builds;

/** The class of each model of the street. */
const classes: Record<string, Class> = {
  hatch: "compact",
  sedan: "sedan",
  crossover: "crossover",
  suv: "suv",
  minivan: "family",
  pickup: "pickup",
  van: "van",
  citycar: "city",
  camry: "sedan",
  tesla: "electric",
  escape: "crossover",
  tucson: "crossover",
  micra: "compact",
  civic: "sedan",
  "coupe-suv": "crossover",
  offroad: "suv",
  cargo: "van",
  police: "police",
  bus: "heavy",
  boxtruck: "truck",
  garbage: "heavy",
  dump: "heavy",
  firetruck: "heavy",
  ambulance: "ambulance",
  schoolbus: "heavy",
  oldpickup: "pickup",
  executive: "sedan",
  coupe: "sports",
  fastback: "classic",
  beetle: "city",
  supercar: "supercar",
};
/** What a model is like to drive. A cab is a car of its kind that spends its day on soft springs. */
export const classOf = (model: string, cab = false): Class =>
  cab ? "taxi" : (classes[model] ?? "sedan");
export const buildOf = (model: string, cab = false): Build => builds[classOf(model, cab)];
