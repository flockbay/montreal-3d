import type { Season } from "./seasons.ts";

const { sin, cos, asin, acos, PI } = Math;
const radians = (degrees: number) => (degrees * PI) / 180;
const latitude = radians(45.55);

/**
 * A day of each season: how far north the sun stands, the time on the clock when it is highest, and
 * how high it stands when a visit opens. These are 25 April, 7 August, 10 October and 13 February.
 */
const days: Record<Season, { north: number; noon: number; opening: number }> = {
  spring: { north: 13.2, noon: 12.87, opening: 44 },
  summer: { north: 16.3, noon: 13.0, opening: 48 },
  autumn: { north: -6.7, noon: 12.69, opening: 29 },
  winter: { north: -13.4, noon: 12.14, opening: 23 },
};

/** Where something in the sky stands, seen from here: x to the east, y up, z to the south. */
function seen(north: number, turned: number): [number, number, number] {
  return [
    -cos(north) * sin(turned),
    sin(latitude) * sin(north) + cos(latitude) * cos(north) * cos(turned),
    -(cos(latitude) * sin(north) - sin(latitude) * cos(north) * cos(turned)),
  ];
}
/** How long after noon something stands so high, in hours. */
const hoursTo = (north: number, height: number) =>
  acos((sin(height) - sin(latitude) * sin(north)) / (cos(latitude) * cos(north))) / (PI / 12);

/** The direction of the sun over Montréal at an hour of the clock. */
export function sunAt(season: Season, hour: number) {
  const { north, noon } = days[season];
  return seen(radians(north), ((hour - noon) * PI) / 12);
}
/** The direction of a moon that is almost full: across from the sun, a little behind. */
export function moonAt(season: Season, hour: number) {
  const { north, noon } = days[season];
  return seen(radians(-north), ((hour - noon - 10.4) * PI) / 12);
}
/** When the sun comes up, stands highest and is gone. */
export function sunTimes(season: Season) {
  const { north, noon } = days[season],
    half = hoursTo(radians(north), radians(-0.83));
  return { rise: noon - half, noon, set: noon + half };
}
/** The hour in the afternoon at which a visit opens. */
export function openingHour(season: Season) {
  const { north, noon, opening } = days[season];
  return noon + hoursTo(radians(north), radians(opening));
}
export const heightOf = ([, y]: readonly number[]) => (asin(Math.max(-1, Math.min(1, y))) * 180) / PI;

const round = (hour: number) => ((hour % 24) + 24) % 24;
/** The clock of the streets. While it runs, a minute is an hour. */
export function gameClock(hour: number, start = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "numeric", day: "numeric" }).formatToParts(start);
  const local = Object.fromEntries(parts.map(({ type, value }) => [type, Number(value)]));
  let day = Date.UTC(local.year, local.month - 1, local.day) / 86400000;
  let now = round(hour);
  return {
    /** Stands still, whoever plays. */
    still: false,
    get day() {
      return day;
    },
    get hour() {
      return now;
    },
    set hour(to: number) {
      day += Math.floor(to / 24);
      now = round(to);
    },
    advance(seconds: number) {
      if (this.still) return;
      const next = now + seconds / 60;
      day += Math.floor(next / 24);
      now = round(next);
    },
  };
}

const crowds: [hour: number, cars: number, people: number, bicycles: number][] = [
  [0, 0.3, 0.2, 0.15],
  [1, 0.18, 0.1, 0.1],
  [3, 0.1, 0.04, 0.03],
  [5, 0.2, 0.08, 0.06],
  [7, 0.85, 0.6, 0.7],
  [9, 1, 0.9, 1],
  [16, 1, 1, 1],
  [19, 0.95, 1, 0.9],
  [21, 0.65, 0.7, 0.55],
  [23, 0.42, 0.35, 0.3],
  [24, 0.3, 0.2, 0.15],
];
/** The share of the daytime's traffic, walkers and riders who are about at an hour. */
export function abroad(hour: number) {
  const now = round(hour),
    next = Math.max(1, crowds.findIndex(([h]) => h > now));
  const [a, b] = [crowds[next - 1], crowds[next]],
    t = (now - a[0]) / (b[0] - a[0]);
  const [, cars, people, bicycles] = a.map((v, i) => v + (b[i] - v) * t);
  return { cars, people, bicycles };
}

/** Whether someone of a street crew is at work. Not all of them come and leave at the same minute. */
export const atWork = (hour: number, luck: number) => round(hour) >= 6.75 + luck * 0.5 && round(hour) < 16.75 + luck;

/** Reads « 21:30 », « 21.5 » or « 21 ». */
export function hourFrom(text: string | null) {
  const found = /^(\d{1,2})(?::([0-5]\d)|(\.\d+))?$/.exec(text ?? "");
  if (!found) return;
  const hour = Number(found[1]) + Number(found[2] ?? 0) / 60 + Number(found[3] ?? 0);
  return hour < 24 ? hour : undefined;
}
export function clockFace(hour: number) {
  const minutes = Math.floor(round(hour) * 60 + 1e-6);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}
