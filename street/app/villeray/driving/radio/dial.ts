/** Runs something after so many milliseconds. Gives back how to call it off. */
export type Later = (what: () => void, wait: number) => () => void;

// How long the button is held before the row of stations opens.
const held = 170,
  // Two taps this close together switch the radio.
  twice = 380,
  // A station that is rested on this long is heard already.
  rested = 650;

/** The knob of the radio: which station is looked at, which one plays, and whether the row is open. */
export function dial({
  count,
  start,
  tune,
  changed,
  now,
  later,
}: {
  count: number;
  start: { at: number; on: boolean };
  /** Asks for a station by its number, or for silence. */
  tune: (station: number | undefined) => void;
  changed: () => void;
  now: () => number;
  later: Later;
}) {
  // Counts on past the last station, so that the row goes on in the same direction.
  let place = start.at,
    set = start.at,
    on = start.on,
    open = false,
    // Opened by a finger: it stays without being held.
    stays = false,
    moved = false,
    // Another station was tuned to since the row opened.
    turned = false,
    told = false,
    lastTap = -Infinity,
    // How to call off what each waits for.
    opening: (() => void) | undefined,
    resting: (() => void) | undefined,
    closing: (() => void) | undefined,
    hiding: (() => void) | undefined;
  const around = (n: number) => ((n % count) + count) % count;

  function tell(long = 3600) {
    hiding?.();
    told = true;
    hiding = later(() => {
      told = false;
      changed();
    }, long);
  }
  function commit() {
    resting?.();
    resting = undefined;
    if (!moved) return;
    moved = false;
    const same = on && around(set) === around(place);
    set = place;
    on = true;
    if (same) return;
    turned = true;
    tune(around(place));
  }
  function shut() {
    opening?.();
    closing?.();
    resting?.();
    opening = closing = resting = undefined;
    open = stays = moved = turned = false;
  }
  /** Settles on the station in the middle, and names it when it is another one. */
  function finish() {
    commit();
    if (turned) tell();
    shut();
  }
  function flip() {
    resting?.();
    moved = false;
    set = place;
    on = !on;
    tune(on ? around(place) : undefined);
    tell();
  }
  /** Closes a row that nobody touches any more. */
  function linger(wait: number) {
    closing?.();
    if (stays)
      closing = later(() => {
        finish();
        changed();
      }, wait);
  }
  function move(to: number) {
    place = to;
    moved = true;
    resting?.();
  }
  const act =
    <A extends unknown[]>(what: (...a: A) => void) =>
    (...a: A) => {
      what(...a);
      changed();
    };
  return {
    get open() {
      return open;
    },
    /** The station in the middle of the row. */
    get at() {
      return around(place);
    },
    /** Where the row stands, counting on past its ends. */
    get place() {
      return place;
    },
    get on() {
      return on;
    },
    /** Whether the name is to be shown for a moment. */
    get told() {
      return told;
    },
    hold: act(() => {
      if (stays) return;
      if (now() - lastTap < twice) {
        lastTap = -Infinity;
        return flip();
      }
      opening?.();
      opening = later(() => {
        opening = undefined;
        open = true;
        changed();
      }, held);
    }),
    letGo: act(() => {
      if (opening) {
        shut();
        lastTap = now();
        return tell();
      }
      if (!open || stays) return;
      finish();
    }),
    /** Opens the row for a finger, or closes it. */
    show: act(() => {
      if (open) return finish();
      open = stays = true;
      linger(9000);
    }),
    step: act((by: number) => {
      if (!open) return;
      move(place + by);
      resting = later(() => {
        commit();
        changed();
      }, rested);
      linger(6000);
    }),
    choose: act((station: number) => {
      if (!open) return;
      const by = around(station - place);
      move(place + (by > count / 2 ? by - count : by));
      commit();
      linger(2600);
    }),
    /** Someone else left it on this station, which plays if the radio is on. */
    leftOn: act((station: number) => {
      shut();
      place = set = station;
      if (!on) return;
      tune(station);
      tell();
    }),
    flip: act(() => {
      flip();
      linger(2600);
    }),
    /** Closes the row and leaves the radio as it was. */
    close: act(() => {
      if (moved) place = set;
      shut();
    }),
    /** Shows for a moment what plays. */
    tell: act(() => tell()),
    /** Forgets everything it waits for. */
    end() {
      shut();
      hiding?.();
    },
  };
}
export type Dial = ReturnType<typeof dial>;
