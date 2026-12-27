"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useText } from "../../language";
import { isQuiet, onQuiet } from "../quiet";
import { dial, type Dial } from "./dial";
import { heedKnob, keepRadio, keptRadio, radio, type Turn } from "./knob";
import { tuningNoise } from "./noise";
import { receiver } from "./receiver";
import { songOn, type Song } from "./song";
import { anotherStation, frequencyOf, stations } from "./stations";
import s from "./radio.module.css";

const later = (what: () => void, wait: number) => {
  const timer = setTimeout(what, wait);
  return () => clearTimeout(timer);
};
/** Where the row stands for someone who never chose. */
const usual = stations.findIndex(({ id }) => id === "ckoi");
// How many logos lie on each side of the one in the middle.
const beside = 5;

function start(changed: () => void) {
  const kept = keptRadio(),
    before = stations.findIndex(({ id }) => id === kept?.station);
  const noise = tuningNoise();
  const set = receiver({
    element: new Audio(),
    noise,
    active: () => navigator.userActivation?.hasBeenActive !== false,
    changed: () => {
      radio.heard = set.state === "playing";
      changed();
    },
    later,
  });
  const knob = dial({
    count: stations.length,
    // Whoever comes back sits in another car than last time.
    start: { at: before < 0 ? usual : anotherStation(before), on: Boolean(kept?.on && before >= 0) },
    tune(n) {
      set.tune(n === undefined ? undefined : stations[n]);
      keepRadio({ on: n !== undefined, station: stations[knob.at].id });
    },
    changed: () => {
      radio.open = knob.open;
      changed();
    },
    now: () => performance.now(),
    later,
  });
  return { set, knob, noise };
}
const turns: Record<Turn, (knob: Dial) => void> = {
  hold: (k) => k.hold(),
  letGo: (k) => k.letGo(),
  previous: (k) => k.step(-1),
  next: (k) => k.step(1),
  flip: (k) => k.flip(),
  show: (k) => k.show(),
  close: (k) => k.close(),
};

/** The radio of the car: a row of stations along the top, and what comes out of it. */
export default function Radio({
  driving,
  held,
  sign,
}: {
  /** Someone sits in the car, and the game is not paused. */
  driving: boolean;
  /** A controller is in the hands. */
  held: boolean;
  /** Draws a button of that controller. */
  sign: (name: "back" | "view" | "go") => ReactNode;
}) {
  const t = useText();
  const [, redraw] = useState(0);
  const parts = useRef<ReturnType<typeof start>>(undefined);
  const car = useRef(radio.cars);
  const [song, sing] = useState<Song>();

  useEffect(() => {
    let left = false;
    const { set, knob } = (parts.current = start(() => !left && redraw((n) => n + 1)));
    const forget = heedKnob((turn) => {
      set.wake();
      turns[turn](knob);
    }, () => !left && redraw((n) => n + 1));
    const wake = () => set.wake();
    const touches = ["pointerup", "touchend", "keydown"];
    for (const act of touches)
      window.addEventListener(act, wake, { capture: true, passive: true });
    redraw((n) => n + 1);
    return () => {
      left = true;
      for (const act of touches) window.removeEventListener(act, wake, { capture: true });
      forget();
      knob.end();
      set.end();
      parts.current = undefined;
    };
  }, []);

  // It plays for whoever sits in the car and can hear it.
  useEffect(() => {
    const { set, knob } = parts.current!;
    const listen = () =>
      set.rest(!driving || isQuiet() || document.visibilityState === "hidden");
    if (!driving) {
      knob.close();
      radio.heard = false;
    }
    if (driving && car.current !== radio.cars) {
      car.current = radio.cars;
      knob.leftOn(anotherStation(knob.at));
    }
    listen();
    if (driving && knob.on) {
      if (set.state === "off") set.tune(stations[knob.at]);
      knob.tell();
    }
    if (driving) radio.heard = set.state === "playing";
    const forget = onQuiet(listen);
    document.addEventListener("visibilitychange", listen);
    return () => {
      forget();
      document.removeEventListener("visibilitychange", listen);
    };
  }, [driving]);

  const { set, knob } = parts.current ?? {};
  const station = stations[knob?.at ?? usual],
    open = Boolean(driving && knob?.open),
    playing = set?.state === "playing";
  // A radio that was knocked about crackles under the music.
  const grit = driving && playing ? radio.rough * 0.09 : 0;
  useEffect(() => parts.current?.noise.under(grit), [grit]);
  const mount = open || playing ? station.mount : undefined;
  useEffect(() => {
    sing(undefined);
    if (!mount || !driving) return;
    const gone = new AbortController();
    const ask = () =>
      songOn(mount, gone.signal)
        .then((now) => !gone.signal.aborted && sing(now))
        // Without the title the music is as good.
        .catch(() => {});
    // Stations that are only passed on the way are not asked.
    const soon = later(ask, 350),
      again = setInterval(ask, 20000);
    return () => {
      gone.abort();
      soon();
      clearInterval(again);
    };
  }, [mount, driving]);
  const title = song && [song.artist, song.title].filter(Boolean).join(" · ");
  const told = useRef<string>(undefined);
  useEffect(() => {
    // A new song is announced, as is a station that begins to play.
    if (title && title !== told.current && playing && driving) knob?.tell();
    told.current = title;
  }, [title, playing]);

  // The wheel of a mouse turns the knob while the row is open.
  useEffect(() => {
    if (!open) return;
    let last = 0;
    const roll = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.timeStamp - last < 90) return;
      last = e.timeStamp;
      parts.current?.knob.step((e.deltaY || e.deltaX) > 0 ? 1 : -1);
    };
    window.addEventListener("wheel", roll, { capture: true, passive: false });
    return () => window.removeEventListener("wheel", roll, { capture: true });
  }, [open]);

  const swipe = useRef<{ x: number; moved: boolean }>(undefined);
  if (!knob || !set || !driving) return null;
  const { place, on } = knob;
  const says = !on
    ? t("Radio éteinte", "Radio off")
    : set.state === "silent"
      ? t("Aucun signal", "No signal")
      : set.state === "tuning"
        ? t("Recherche…", "Tuning…")
        : title || station.kind;
  const tile = (n: number, away: number) => {
    const at = ((n % stations.length) + stations.length) % stations.length,
      { id, name } = stations[at];
    return (
      <button
        key={n}
        className={s.tile}
        style={{ "--away": away, "--far": Math.abs(away) } as CSSProperties}
        data-middle={away === 0}
        aria-label={`${name}, ${frequencyOf(stations[at])}`}
        aria-pressed={on && away === 0}
        tabIndex={open ? 0 : -1}
        onClick={(e) => {
          e.currentTarget.blur();
          if (!swipe.current?.moved) knob.choose(at);
        }}
      >
        <img src={`/radio/${id}.webp`} alt="" draggable={false} />
      </button>
    );
  };
  return (
    <aside>
      {open && <div className={s.away} aria-hidden />}
      <div
        className={s.radio}
        role="group"
        aria-label="Radio"
        data-open={open}
        data-off={!on}
        inert={!open}
      >
        {open && (
          <>
            <div
              className={s.row}
              onPointerDown={(e) => (swipe.current = { x: e.clientX, moved: false })}
              onPointerMove={(e) => {
                const from = swipe.current;
                if (!from || !e.buttons) return;
                const by = Math.trunc((from.x - e.clientX) / 46);
                if (!by) return;
                from.x = e.clientX;
                from.moved = true;
                knob.step(by);
              }}
            >
              {Array.from({ length: beside * 2 + 1 }, (_, i) => i - beside).map((away) =>
                tile(place + away, away),
              )}
            </div>
            <div className={s.name} role="status">
              <strong lang={station.lang}>{station.name}</strong>
              <em>{frequencyOf(station)}</em>
            </div>
            <p className={s.says} data-state={on ? set.state : "off"}>
              {says}
            </p>
            <div className={s.hands}>
              <button aria-label={t("Station précédente", "Previous station")} onClick={() => knob.step(-1)}>
                {held ? sign("back") : <kbd>←</kbd>}
              </button>
              <i className={s.rail} aria-hidden>
                <b style={{ left: `${(knob.at / (stations.length - 1)) * 100}%` }} />
              </i>
              <button aria-label={t("Station suivante", "Next station")} onClick={() => knob.step(1)}>
                {held ? sign("view") : <kbd>→</kbd>}
              </button>
              <button className={s.power} onClick={() => knob.flip()}>
                {held ? sign("go") : <kbd>{t("Entrée", "Enter")}</kbd>}
                {on ? t("Éteindre", "Turn off") : t("Allumer", "Turn on")}
              </button>
            </div>
          </>
        )}
      </div>
      {!open && knob.told && set.state !== "blocked" && (
        <div className={s.label} role="status" data-off={!on}>
          <img src={`/radio/${station.id}.webp`} alt="" />
          <div>
            <strong lang={station.lang}>{station.name}</strong> <em>{frequencyOf(station)}</em>
            <p>{says}</p>
          </div>
        </div>
      )}
    </aside>
  );
}
