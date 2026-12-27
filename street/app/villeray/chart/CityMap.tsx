import { useEffect, useRef, useState, type ReactNode } from "react";
import { useText } from "../language";
import type { Hands } from "../driving/pad";
import { closer, fetched, moved, onArrival, type Chart, type View } from "./chart";
import s from "./chart.module.css";

/** How far a stick pans in a second, in pixels, and how many times closer a trigger comes. */
const pan = 760,
  pull = 5;

/** The simplified map of the city over the still streets, to move about in with a controller, a mouse or fingers. */
export default function CityMap({
  whereabouts,
  hands,
  held,
  close,
  sign,
}: {
  /** Where the player is, and which way they look. */
  whereabouts: () => { x: number; z: number; heading: number; boundary: () => Path2D | undefined };
  hands: () => Hands | undefined;
  held: boolean;
  close: () => void;
  sign: (name: string) => ReactNode;
}) {
  const t = useText();
  const canvas = useRef<HTMLCanvasElement>(null);
  const steps = useRef({ closer: (_: number) => {}, home: () => {} });
  const [me] = useState(whereabouts);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    const sheet = canvas.current!,
      ctx = sheet.getContext("2d")!,
      gone = new AbortController(),
      { signal } = gone;
    let map: Chart | undefined,
      outline: Path2D | undefined,
      view: View = { x: me.x, z: me.z, scale: onArrival },
      wanted = view.scale,
      about: readonly [number, number] = [0, 0],
      before = performance.now(),
      stale = true,
      next = 0;
    fetched().then(
      (found) => {
        map = found;
        stale = true;
      },
      () => !signal.aborted && setMissing(true),
    );
    const measured = new ResizeObserver(() => {
      const dense = Math.min(2, devicePixelRatio);
      [sheet.width, sheet.height] = [Math.round(sheet.clientWidth * dense), Math.round(sheet.clientHeight * dense)];
      ctx.setTransform(dense, 0, 0, dense, 0, 0);
      stale = true;
    });
    measured.observe(sheet);
    const zoom = (times: number, at: readonly [number, number] = [0, 0]) => {
      if (!map) return;
      wanted = closer({ ...view, scale: wanted }, times, map.box).scale;
      about = at;
    };
    steps.current = {
      closer: (times) => zoom(times),
      home: () => {
        view = { ...view, x: me.x, z: me.z };
        stale = true;
      },
    };
    function draw(now: number) {
      next = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (now - before) / 1000);
      before = now;
      if (!map) return;
      const h = hands();
      if (h) {
        const [u, v] = [h.left[0] + h.right[0], h.left[1] + h.right[1]];
        if (u || v) {
          view = moved(view, u * pan * dt, v * pan * dt, map.box);
          stale = true;
        }
        if (h.gas || h.brake) zoom(pull ** ((h.gas - h.brake) * dt));
      }
      if (Math.abs(Math.log(wanted / view.scale)) > 0.002) {
        view = closer(view, (wanted / view.scale) ** (1 - Math.exp(-14 * dt)), map.box, about);
        stale = true;
      }
      const boundary = me.boundary();
      if (!stale && boundary === outline) return;
      outline = boundary;
      stale = false;
      map.draw(ctx, view, { wide: sheet.clientWidth, tall: sheet.clientHeight }, me, outline);
    }
    next = requestAnimationFrame(draw);

    const fingers = new Map<number, [number, number]>();
    const fromMiddle = (x: number, y: number) => {
      const { left, top, width, height } = sheet.getBoundingClientRect();
      return [x - left - width / 2, y - top - height / 2] as const;
    };
    sheet.addEventListener(
      "pointerdown",
      (e) => {
        sheet.setPointerCapture(e.pointerId);
        fingers.set(e.pointerId, [e.clientX, e.clientY]);
      },
      { signal },
    );
    sheet.addEventListener(
      "pointermove",
      (e) => {
        const last = fingers.get(e.pointerId);
        if (!last || !map) return;
        const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
        const share = 1 / fingers.size;
        view = moved(view, (last[0] - e.clientX) * share, (last[1] - e.clientY) * share, map.box);
        if (other) {
          // Two fingers pull the map apart around the place between them.
          const far = (x: number, y: number) => Math.hypot(x - other[0], y - other[1]) || 1;
          view = closer(view, far(e.clientX, e.clientY) / far(...last), map.box, fromMiddle((e.clientX + other[0]) / 2, (e.clientY + other[1]) / 2));
          wanted = view.scale;
        }
        fingers.set(e.pointerId, [e.clientX, e.clientY]);
        stale = true;
      },
      { signal },
    );
    for (const end of ["pointerup", "pointercancel", "lostpointercapture"] as const)
      sheet.addEventListener(end, (e) => fingers.delete(e.pointerId), { signal });
    sheet.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022)), fromMiddle(e.clientX, e.clientY));
      },
      { passive: false, signal },
    );
    window.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "+" || e.key === "=") zoom(1.6);
        else if (e.key === "-") zoom(1 / 1.6);
        else if (map && e.key.startsWith("Arrow")) {
          e.preventDefault();
          view = moved(view, 90 * (Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft")), 90 * (Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp")), map.box);
          stale = true;
        }
      },
      { signal },
    );
    return () => {
      gone.abort();
      measured.disconnect();
      cancelAnimationFrame(next);
    };
  }, [me, hands]);
  return (
    <div className={s.sheet} role="dialog" aria-label={t("Carte de la ville", "City map")}>
      <canvas
        ref={canvas}
        role="img"
        aria-label={t("Carte simplifiée de Montréal avec votre position", "Simplified map of Montréal, with where you are")}
      />
      {missing && <p role="status">{t("Impossible de charger la carte.", "The map could not be loaded.")}</p>}
      <div className={s.tools}>
        <button aria-label={t("Zoom avant", "Closer")} onClick={() => steps.current.closer(1.8)}>
          +
        </button>
        <button aria-label={t("Zoom arrière", "Further")} onClick={() => steps.current.closer(1 / 1.8)}>
          −
        </button>
        <button aria-label={t("Recentrer sur ma position", "Where I am")} onClick={() => steps.current.home()}>
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
            <path fill="currentColor" d="M10 2L16 17 10 13.6 4 17Z" />
          </svg>
        </button>
      </div>
      <button className={s.close} autoFocus onClick={close}>
        {held ? sign("leave") : <kbd>M</kbd>} {t("Fermer la carte", "Close the map")}
      </button>
      {held && (
        <p className={s.hint}>
          <span>
            {sign("brake")} {sign("gas")} zoom
          </span>
          <span>{t("Levier gauche pour se déplacer", "Left stick to move")}</span>
        </p>
      )}
    </div>
  );
}
