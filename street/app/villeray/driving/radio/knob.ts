/** What hands do to the radio, whichever device they hold. */
export type Turn =
  | "hold"
  | "letGo"
  | "previous"
  | "next"
  | "flip"
  | "show"
  | "close";

/** What the rest of the car knows of the radio. */
export const radio = {
  /** The row of stations is open, and takes the buttons that move through it. */
  open: false,
  /** A station is heard. */
  heard: false,
  /** How much it crackles after a crash, from 0 to 1. */
  rough: 0,
  /** How many cars were taken so far. Each has its radio on another station. */
  cars: 0,
};
const place = "radio";
let hand: ((turn: Turn) => void) | undefined,
  caller: (() => void) | undefined;
const early: Turn[] = [];

/** Turns the knob. The first turn fetches the radio itself, and it is carried out as soon as that is there. */
export function turnRadio(turn: Turn) {
  if (hand) return hand(turn);
  if (turn === "close") early.length = 0;
  // Nothing has to be let go of that was never held.
  if (early.length || turn === "hold" || turn === "show") {
    early.push(turn);
    caller?.();
  }
}
let grated: (() => void) | undefined;
/** The radio took a knock, or is whole again. */
export function roughen(much: number) {
  if (much === radio.rough) return;
  radio.rough = much;
  grated?.();
}
/** The radio listens to the knob. Gives back how it stops. */
export function heedKnob(to: (turn: Turn) => void, worse?: () => void) {
  hand = to;
  grated = worse;
  early.splice(0).forEach(to);
  return () => {
    hand = grated = undefined;
    radio.open = radio.heard = false;
  };
}
/** Tells when the radio is wanted for the first time. */
export function onRadio(call: () => void) {
  caller = call;
  return () => (caller = undefined);
}

export type Kept = { on: boolean; station: string };
/** What the driver left it on, from one visit to the next. */
export function keptRadio(): Kept | undefined {
  try {
    const kept = JSON.parse(localStorage.getItem(place) ?? "");
    if (typeof kept?.station === "string") return { on: kept.on === true, station: kept.station };
  } catch {
    // Nothing kept, or nothing that can be read.
  }
}
export function keepRadio(kept: Kept) {
  try {
    localStorage.setItem(place, JSON.stringify(kept));
  } catch {
    // Some browsers keep nothing. The choice then holds for this visit.
  }
}

/** Turns a stick that is pushed aside into single steps. */
export function notches() {
  let pushed = false;
  return (aside: number): Turn | undefined => {
    const far = Math.abs(aside);
    if (pushed ? far > 0.35 : far < 0.65) return;
    pushed = !pushed;
    return pushed ? (aside > 0 ? "next" : "previous") : undefined;
  };
}
