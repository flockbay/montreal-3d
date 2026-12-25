import type { Later } from "./dial.ts";
import { levelOf, type Station } from "./stations.ts";

/** What comes out: nothing, noise, a station, no signal, or nothing before the page is touched. */
export type State = "off" | "tuning" | "playing" | "silent" | "blocked";
export type Noise = { start(): void; stop(): void; wake(): void; end(): void };

/** The share of the full volume that a station gets beside the engine. */
const share = 0.9;
const patience = 9000;

/** Plays one station at a time, straight from the broadcaster. Nothing is kept. */
export function receiver({
  element,
  noise,
  active,
  changed,
  later,
}: {
  element: HTMLAudioElement;
  noise: Noise;
  /** Whether the browser lets the page make a sound yet. */
  active: () => boolean;
  changed: () => void;
  later: Later;
}) {
  let station: Station | undefined,
    state: State = "off",
    resting = false,
    attempt = 0,
    fading: (() => void) | undefined,
    waiting: (() => void) | undefined;
  // An iPhone leaves the volume to its buttons.
  const before = element.volume;
  element.volume = 0.5;
  const steady = element.volume !== 0.5;
  element.volume = before;

  function become(to: State) {
    if (state === to) return;
    state = to;
    changed();
  }
  function fade(to: number, long: number, then?: () => void) {
    fading?.();
    if (steady) {
      element.muted = to === 0;
      return then?.();
    }
    const from = element.volume,
      steps = Math.max(1, Math.round(long / 30));
    let n = 0;
    const next = () => {
      element.volume = from + ((to - from) * ++n) / steps;
      fading = n < steps ? later(next, 30) : undefined;
      if (!fading) then?.();
    };
    next();
  }
  /** Lets go of the stream, so that nothing more is fetched. */
  function drop() {
    waiting?.();
    waiting = undefined;
    element.pause();
    if (!element.src) return;
    element.removeAttribute("src");
    element.load();
  }
  function begin() {
    if (!station || resting) return;
    waiting?.();
    if (!active()) return become("blocked");
    fading?.();
    if (steady) element.muted = true;
    else element.volume = 0;
    become("tuning");
    noise.start();
    element.src = station.streams[attempt % station.streams.length];
    waiting = later(fail, patience);
    play();
  }
  function play() {
    const asked = element.src;
    element.play().catch((e: Error) => {
      if (element.src !== asked || resting || e.name === "AbortError") return;
      if (e.name !== "NotAllowedError") return fail();
      noise.stop();
      drop();
      become("blocked");
    });
  }
  function fail() {
    if (!station || resting || !element.src) return;
    drop();
    // Every stream has its turn, and one of them a second one.
    if (++attempt <= station.streams.length) return begin();
    attempt = 0;
    noise.stop();
    become("silent");
    waiting = later(begin, 30000);
  }
  element.addEventListener("playing", () => {
    if (!station || resting) return;
    waiting?.();
    waiting = undefined;
    noise.stop();
    fade(levelOf(station) * share, 450);
    become("playing");
  });
  element.addEventListener("error", fail);
  element.addEventListener("ended", fail);
  element.addEventListener("waiting", () => {
    if (state !== "playing" || resting) return;
    waiting?.();
    waiting = later(fail, patience);
  });

  return {
    get state() {
      return state;
    },
    /** Changes to a station, or switches off. */
    tune(to: Station | undefined) {
      station = to;
      attempt = 0;
      if (!to) {
        noise.stop();
        waiting?.();
        fade(0, 200, drop);
        return become("off");
      }
      drop();
      begin();
    },
    /** Falls silent for as long as nobody can hear it. */
    rest(on: boolean) {
      if (on === resting) return;
      resting = on;
      waiting?.();
      waiting = undefined;
      if (on) {
        noise.stop();
        fade(0, 150);
        // A busy page is late with every step of a fade, but only once with this.
        waiting = later(() => {
          element.pause();
          waiting = later(drop, 6000);
        }, 180);
        return;
      }
      if (!station) return;
      attempt = 0;
      if (!element.src || state !== "playing") return begin();
      play();
      fade(levelOf(station) * share, 450);
    },
    /** Tries again after a touch, when the browser waited for one. */
    wake() {
      noise.wake();
      if (state === "blocked") begin();
    },
    end() {
      station = undefined;
      fading?.();
      drop();
      noise.end();
    },
  };
}
