import type { Gauges } from "./ride.ts";

/** Whose signs the buttons of a controller carry. */
export type Make = "playstation" | "xbox";
/** What a press asks for, once each time. */
export type Press =
  | "door"
  | "view"
  | "back"
  | "pause"
  | "map"
  | "jump"
  | "cross"
  | "circle"
  | "up"
  | "down"
  | "less"
  | "more";
type Stick = [x: number, y: number];
export type Hands = {
  make: Make;
  /** Both sticks: 1 is to the right and towards the player, as the browser tells them. */
  left: Stick;
  right: Stick;
  /** The cross of arrows, told the same way, where the layout is known. */
  cross: Stick;
  /** From 0 to 1. */
  gas: number;
  brake: number;
  handbrake: boolean;
  horn: boolean;
  behind: boolean;
  /** Runs as fast as someone on foot can. */
  sprint: boolean;
  presses: Press[];
  /** Whether anything is held or pushed. */
  busy: boolean;
};

const sony = /playstation|dualsense|dualshock|\b0?54c\b|sony/i;
/** Without a word on its layout, a controller of Sony counts its buttons as its cable tells them. */
const raw = {
  buttons: [1, 2, 0, 3, 4, 5, 6, 7, 8, 9, 10, 11] as readonly number[],
  touchpad: 13,
  sticks: [0, 1, 2, 5],
  triggers: { 6: 3, 7: 4 } as Record<number, number>,
};
export const makeOf = (id: string): Make =>
  sony.test(id) ? "playstation" : "xbox";

/** Takes the slack out of the middle of a stick, evenly all round. */
export function stick(x: number, y: number, slack = 0.13): Stick {
  const far = Math.hypot(x, y);
  if (!(far > slack)) return [0, 0];
  const share = Math.min(1, (far - slack) / (0.95 - slack)) / far;
  return [x * share, y * share];
}
/** Small pushes steer finely, and a full one all the way. */
export const curved = (v: number) => Math.sign(v) * Math.abs(v) ** 1.55;
/** Turns a camera slowly for a small push, whichever way it goes. */
export function gazed([x, y]: Stick): Stick {
  const share = Math.hypot(x, y) ** 0.7;
  return [x * share, y * share];
}
/** Where the hands go on foot and above the map: the stick, or the cross of arrows. */
export const strolled = ({ left, cross }: Pick<Hands, "left" | "cross">): Stick =>
  left[0] || left[1] ? left : cross;
const trigger = (v: number) => Math.max(0, Math.min(1, (v - 0.04) / 0.92));

type Pad = Pick<Gamepad, "id" | "index" | "mapping" | "buttons" | "axes" | "connected">;
/** The large button in the middle of a controller of Sony, which others do not have. */
const touchpad = 17;
const wants: [button: number, press: Press][] = [
  [0, "cross"],
  [1, "circle"],
  [2, "jump"],
  [3, "door"],
  [4, "back"],
  [5, "view"],
  [8, "map"],
  [9, "pause"],
  [12, "up"],
  [13, "down"],
  [14, "less"],
  [15, "more"],
  [touchpad, "map"],
];

/** Reads whichever controller was touched last. */
export function pads(all: () => readonly (Pad | null)[]) {
  let chosen: number | undefined;
  const before = new Map<number, boolean[]>();
  function read(pad: Pad): Hands {
    const plain = pad.mapping !== "standard" && sony.test(pad.id);
    const button = (n: number) =>
      pad.buttons[!plain ? n : n === touchpad ? raw.touchpad : (raw.buttons[n] ?? n)];
    const down = (n: number) => {
      const b = button(n);
      return Boolean(b) && (b.pressed || b.value > 0.5);
    };
    // A bare trigger tells how far it is pulled on an axis, which reads half until it first moves.
    const pulled = (n: number) =>
      plain && pad.axes.length > 5
        ? down(n)
          ? trigger((pad.axes[raw.triggers[n]] + 1) / 2)
          : 0
        : trigger(button(n)?.value ?? 0);
    const [lx = 0, ly = 0, rx = 0, ry = 0] = plain
      ? raw.sticks.map((n) => pad.axes[n])
      : pad.axes;
    const held = Array.from({ length: Math.max(pad.buttons.length, touchpad + 1) }, (_, n) => down(n));
    const last = before.get(pad.index) ?? [];
    before.set(pad.index, held);
    const left = stick(lx, ly),
      right = stick(rx, ry);
    const cross: Stick = plain
      ? [0, 0]
      : [Number(down(15)) - Number(down(14)), Number(down(13)) - Number(down(12))];
    const gas = pulled(7),
      brake = pulled(6);
    return {
      make: makeOf(pad.id),
      left,
      right,
      cross,
      gas,
      brake,
      handbrake: down(0) || down(1),
      horn: down(10),
      behind: down(11),
      sprint: down(0),
      presses: wants.flatMap(([n, press]) =>
        held[n] && !last[n] && !(plain && n > 11 && n !== touchpad) ? [press] : [],
      ),
      busy:
        held.some(Boolean) ||
        [...left, ...right, gas, brake].some((v) => v !== 0),
    };
  }
  return {
    /** The number of the controller in use. */
    get chosen() {
      return chosen;
    },
    /** What the hands on the controller do now, or nothing without one. */
    read(): Hands | undefined {
      let found: Hands | undefined, first: [number, Hands] | undefined;
      const there = new Set<number>();
      for (const pad of all()) {
        if (!pad?.connected) continue;
        there.add(pad.index);
        const hands = read(pad);
        first ??= [pad.index, hands];
        if (hands.busy && (!found?.busy || pad.index === chosen)) {
          found = hands;
          chosen = pad.index;
        } else if (pad.index === chosen && !found) found = hands;
      }
      for (const n of before.keys()) if (!there.has(n)) before.delete(n);
      if (chosen !== undefined && !there.has(chosen)) chosen = undefined;
      if (found || !first) return found;
      [chosen, found] = first;
      return found;
    },
  };
}

/** How the two motors shake, and for how long in milliseconds. */
export type Shake = { strong: number; weak: number; length: number };
/** What a driver feels in the hands right now. An engine that idles is not felt. */
export function shakeOf(g: Gauges, winter = false): Shake | undefined {
  if (g.knock > 1.2) {
    const hard = Math.min(1, g.knock / 13);
    return { strong: 0.25 + 0.75 * hard, weak: 0.2 + 0.5 * hard, length: 110 + 260 * hard };
  }
  if (g.scrape > 2) {
    const rough = Math.min(1, g.scrape / 14);
    return { strong: 0.1 + 0.25 * rough, weak: 0.3 + 0.4 * rough, length: 120 };
  }
  if (g.kerb)
    return { strong: 0.42 * g.kerb, weak: 0.5 * g.kerb, length: 90 };
  if (g.ails?.thump) return { strong: 0.32, weak: 0.12, length: 70 };
  if (g.ails?.cue === "pop" || g.ails?.cue === "cough") return { strong: 0.3, weak: 0.35, length: 110 };
  const pace = Math.abs(g.pace);
  const sliding = Math.max(g.slip.front * 0.6, g.slip.rear) - 1.3;
  const slide = Math.min(1, Math.max(0, sliding) / 7) * (winter ? 0.45 : 1);
  const rough =
    g.surface === "grass" ? Math.min(0.22, pace * 0.018) : 0;
  if (slide < 0.04 && rough < 0.04) return;
  return { strong: slide * 0.22, weak: Math.max(slide * 0.5, rough), length: 130 };
}

type Motors = {
  playEffect?: (kind: "dual-rumble", how: object) => Promise<unknown>;
  pulse?: (strength: number, length: number) => Promise<unknown>;
  reset?: () => Promise<unknown>;
};
/** Shakes a controller where the browser can. A weaker shake waits for a stronger one to end. */
export function rumble(
  motors: () => Motors | undefined,
  now: () => number = () => performance.now(),
) {
  let until = 0,
    again = 0,
    strength = 0;
  // Browsers refuse while the page is hidden, or for controllers without motors.
  const quiet = (made?: Promise<unknown>) => void made?.catch?.(() => {});
  return {
    shake({ strong, weak, length }: Shake) {
      const time = now(),
        hard = Math.max(strong, weak);
      if (time < until && hard <= strength * 1.05 && time < again) return;
      if (time < until && hard < strength * 0.6) return;
      const m = motors();
      if (!m) return;
      try {
        if (m.playEffect)
          quiet(
            m.playEffect("dual-rumble", {
              startDelay: 0,
              duration: length,
              strongMagnitude: Math.min(1, strong),
              weakMagnitude: Math.min(1, weak),
            }),
          );
        else quiet(m.pulse?.(Math.min(1, hard), length));
      } catch {}
      strength = hard;
      until = time + length;
      again = time + length * 0.7;
    },
    stop() {
      until = again = strength = 0;
      try {
        const m = motors();
        if (m?.reset) quiet(m.reset());
        else quiet(m?.pulse?.(0, 1));
      } catch {}
    },
  };
}
/** The motors of a controller, under the name each browser gives them. */
export const motorsOf = (pad: Gamepad | null | undefined) =>
  pad
    ? ((pad.vibrationActuator ??
        (pad as Gamepad & { hapticActuators?: Motors[] })
          .hapticActuators?.[0]) as Motors | undefined)
    : undefined;
