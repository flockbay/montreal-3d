import { heightOf, moonAt, openingHour, sunAt } from "./hours.ts";
import type { Season } from "./seasons.ts";

type Colour = [number, number, number];
const clamp = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v));
export const smooth = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};

// How the sky looks for each height of the sun in degrees. Brightness is in units of the mean sky by
// day. The night is kept far brighter than it is, as a camera would. While the sun is low the streets
// lie in the shade, so there the light of the sky counts for more and the lens is open wider.
const looks: {
  height: number;
  /** The light of the whole sky, and its tint. */
  fill: number;
  tint: Colour;
  exposure: number;
  zenith: Colour;
  horizon: Colour;
  /** The glow low above the place where the sun is or went down. */
  glow: Colour;
  /** Clouds where light reaches them, and in their own shade. */
  cloud: Colour;
  shade: Colour;
}[] = [
  { height: -18, fill: 0.055, tint: [0.72, 0.86, 1.24], exposure: 1.42, zenith: [0.0026, 0.0056, 0.0145], horizon: [0.0085, 0.0125, 0.0215], glow: [0, 0, 0], cloud: [0.03, 0.026, 0.026], shade: [0.012, 0.0118, 0.0145] },
  { height: -12, fill: 0.062, tint: [0.68, 0.86, 1.28], exposure: 1.42, zenith: [0.0036, 0.0092, 0.027], horizon: [0.0125, 0.021, 0.041], glow: [0.012, 0.008, 0.007], cloud: [0.032, 0.029, 0.032], shade: [0.014, 0.0148, 0.02] },
  { height: -8, fill: 0.12, tint: [0.66, 0.86, 1.3], exposure: 1.45, zenith: [0.01, 0.03, 0.092], horizon: [0.036, 0.062, 0.122], glow: [0.12, 0.05, 0.026], cloud: [0.07, 0.066, 0.095], shade: [0.03, 0.036, 0.06] },
  { height: -4, fill: 0.34, tint: [0.72, 0.88, 1.24], exposure: 1.55, zenith: [0.029, 0.071, 0.191], horizon: [0.106, 0.14, 0.234], glow: [0.527, 0.187, 0.072], cloud: [0.357, 0.17, 0.17], shade: [0.085, 0.093, 0.145] },
  { height: 0, fill: 0.95, tint: [0.86, 0.93, 1.12], exposure: 1.55, zenith: [0.088, 0.152, 0.336], horizon: [0.368, 0.312, 0.344], glow: [1.16, 0.44, 0.136], cloud: [1.0, 0.48, 0.288], shade: [0.192, 0.184, 0.248] },
  { height: 5, fill: 1.5, tint: [0.96, 0.97, 1.05], exposure: 1.44, zenith: [0.136, 0.24, 0.496], horizon: [0.624, 0.544, 0.504], glow: [1.08, 0.576, 0.24], cloud: [1.2, 0.816, 0.528], shade: [0.304, 0.304, 0.36] },
  { height: 12, fill: 1.6, tint: [1, 1, 1], exposure: 1.32, zenith: [0.176, 0.312, 0.656], horizon: [0.688, 0.704, 0.72], glow: [0.576, 0.4, 0.224], cloud: [1.2, 1.024, 0.816], shade: [0.384, 0.4, 0.456] },
  { height: 23, fill: 1.45, tint: [1, 1, 1], exposure: 1.16, zenith: [0.224, 0.387, 0.834], horizon: [0.757, 0.834, 0.98], glow: [0.215, 0.172, 0.112], cloud: [1.29, 1.238, 1.135], shade: [0.447, 0.482, 0.568] },
  { height: 34, fill: 1.22, tint: [1, 1, 1], exposure: 1.07, zenith: [0.26, 0.45, 0.97], horizon: [0.84, 0.94, 1.1], glow: [0.14, 0.12, 0.08], cloud: [1.45, 1.42, 1.35], shade: [0.51, 0.55, 0.65] },
  { height: 48, fill: 1, tint: [1, 1, 1], exposure: 1, zenith: [0.28, 0.48, 1.03], horizon: [0.88, 1, 1.17], glow: [0.05, 0.05, 0.04], cloud: [1.5, 1.5, 1.45], shade: [0.55, 0.59, 0.68] },
  { height: 70, fill: 1.04, tint: [1, 1, 1], exposure: 0.98, zenith: [0.29, 0.5, 1.06], horizon: [0.9, 1.02, 1.18], glow: [0, 0, 0], cloud: [1.5, 1.5, 1.47], shade: [0.56, 0.6, 0.69] },
];
type Look = (typeof looks)[number];
const between = (a: number, b: number, t: number) => a + (b - a) * t;
function lookAt(height: number): Look {
  const last = looks.length - 1;
  if (height <= looks[0].height) return looks[0];
  if (height >= looks[last].height) return looks[last];
  const i = looks.findIndex((l) => l.height > height) - 1;
  const [a, b] = [looks[i], looks[i + 1]],
    t = (height - a.height) / (b.height - a.height);
  const colour = (k: "tint" | "zenith" | "horizon" | "glow" | "cloud" | "shade") =>
    a[k].map((v, c) => between(v, b[k][c], t)) as Colour;
  return {
    height,
    // Brightness is seen in ratios, not in steps.
    fill: a.fill * (b.fill / a.fill) ** t,
    exposure: between(a.exposure, b.exposure, t),
    tint: colour("tint"),
    zenith: colour("zenith"),
    horizon: colour("horizon"),
    glow: colour("glow"),
    cloud: colour("cloud"),
    shade: colour("shade"),
  };
}

/** The air that light crosses to get here from so many degrees up, straight down being 1. */
const airOf = (height: number) =>
  1 / (Math.sin((Math.max(height, -1) * Math.PI) / 180) + 0.50572 * (Math.max(height, -1) + 6.07995) ** -1.6364);
// What the air takes out of red, green and blue on the way.
const thinned = [0.032, 0.06, 0.115];
export type Evening = ReturnType<typeof evening>;

/** Everything the hour does to the light. Shares of what a visit opens with are 1 at that hour. */
export function evening(season: Season, hour: number) {
  const way = sunAt(season, hour),
    height = heightOf(way),
    first = openingHour(season),
    usual = heightOf(sunAt(season, first));
  const look = lookAt(height),
    normal = lookAt(usual);
  // A sun that stands higher than at the start leaves no street in the dark.
  const opened = (share: number) => (height > usual ? Math.max(1, share) : share);
  const up = smooth(-0.9, 5, height);
  const sun = thinned.map((k) => up * Math.exp(-k * (airOf(height) - airOf(usual)))) as Colour;
  const moonWay = moonAt(season, hour),
    moonHeight = heightOf(moonWay),
    moonlit = height < -3.4;
  const dark = 1 - smooth(-9, -1, height);
  // The part of the photographed sky that gives way to one worked out for the hour.
  const early = first - (hour < first - 12 ? hour + 24 : hour);
  const apart = Math.min(Math.abs(early), 24 - Math.abs(early)) * 15;
  return {
    /** The direction of the sun, and of the moon. */
    way,
    moonWay,
    height,
    /** Whether the moon casts the shadows. */
    moonlit,
    sun,
    moon: moonlit ? smooth(-4, -9, height) * smooth(2, 14, moonHeight) : 0,
    fill: opened(look.fill / normal.fill),
    tint: look.tint.map((v, i) => v / normal.tint[i]) as Colour,
    // Lamps on snow would outshine the day.
    exposure: opened(look.exposure / normal.exposure) * (season === "winter" ? 1 - 0.35 * smooth(-0.5, -6, height) : 1),
    /** How far the lens follows what it sees. At night a moon in the picture must not darken the street. */
    adapt: between(0.3, 0.85, smooth(-4, usual * 0.8, height)),
    /** How far the street lamps are up, and how dark it is indoors without a lamp. */
    lamps: smooth(1.2, -2.2, height),
    dark: smooth(9, -4, height),
    stars: smooth(-6, -13, height),
    night: dark,
    /** How much of the sky is worked out, and how far the photographed sun is out of place. */
    own: smooth(usual * 0.93, usual * 0.5, height),
    astray: smooth(7, 20, apart),
    zenith: look.zenith,
    horizon: look.horizon,
    glow: look.glow,
    cloud: look.cloud,
    shade: look.shade,
  };
}
