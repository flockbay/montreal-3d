/** How fast the camera turns in the hand of a driver. */
export const speeds = { slow: 0.6, normal: 1, fast: 1.6 };
export type Gaze = { speed: keyof typeof speeds; flipped: boolean };
const names = Object.keys(speeds) as Gaze["speed"][];
const place = "gaze";
let gaze: Gaze | undefined;

/** How this visitor looks around. Kept from one visit to the next. */
export function gazeNow(): Gaze {
  if (!gaze) {
    let kept: Partial<Gaze> = {};
    try {
      kept = JSON.parse(localStorage.getItem(place) ?? "{}") ?? {};
    } catch {
      // Some browsers keep nothing.
    }
    gaze = {
      speed: names.includes(kept.speed!) ? kept.speed! : "normal",
      flipped: kept.flipped === true,
    };
  }
  return gaze;
}
export function setGaze(to: Partial<Gaze>) {
  gaze = { ...gazeNow(), ...to };
  try {
    localStorage.setItem(place, JSON.stringify(gaze));
  } catch {
    // The choice then holds for this visit.
  }
  return gaze;
}
/** The next slower or faster speed, if there is one. */
export const beside = (speed: Gaze["speed"], step: -1 | 1) =>
  names[names.indexOf(speed) + step] ?? speed;
/** A turn of the camera as this visitor wants it. */
export function gazedAt(aside: number, up: number): [number, number] {
  const { speed, flipped } = gazeNow();
  return [aside * speeds[speed], up * speeds[speed] * (flipped ? -1 : 1)];
}
