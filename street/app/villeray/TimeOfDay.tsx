import { useEffect, useState, type ReactNode, type RefObject } from "react";
import { clockFace } from "./hours";
import { useText } from "./language";
import type { Scene } from "./scene";
import s from "./map.module.css";

/** What the streets' clock shows, and whether it stands still. */
export type Told = { hour: number; still: boolean };
type Canvas = RefObject<HTMLCanvasElement | null>;

/** Follows the clock of the streets, which tells every minute of its own. */
function useClock(canvas: Canvas, scene: Scene | undefined) {
  const [told, tell] = useState<Told>();
  useEffect(() => {
    const at = canvas.current;
    if (!at || !scene) return tell(undefined);
    const hear = (e: Event) => tell((e as CustomEvent<Told>).detail);
    tell(scene.hour.now());
    at.addEventListener("hour", hear);
    return () => at.removeEventListener("hour", hear);
  }, [canvas, scene]);
  return told;
}
export function Clock({ canvas, scene }: { canvas: Canvas; scene?: Scene }) {
  const t = useText();
  const told = useClock(canvas, scene);
  return (
    told && (
      <time className={s.clock} aria-label={t("Heure dans le jeu", "Time in the streets")}>
        {clockFace(told.hour)}
      </time>
    )
  );
}
/** Picks an hour, and lets the clock run while someone plays or stops it. */
export function TimeOfDay({ canvas, scene }: { canvas: Canvas; scene: Scene }) {
  const t = useText();
  const told = useClock(canvas, scene);
  if (!told) return null;
  return (
    <div className={s.hours}>
      <label>
        <span>
          {t("Heure", "Time of day")} <b>{clockFace(told.hour)}</b>
        </span>
        <input
          type="range"
          min={0}
          max={23.75}
          step={0.25}
          value={told.hour}
          aria-valuetext={clockFace(told.hour)}
          onChange={(e) => scene.hour.choose(Number(e.currentTarget.value))}
        />
      </label>
      <label>
        <input type="checkbox" checked={!told.still} onChange={() => scene.hour.hold(!told.still)} />
        {t("Le temps passe pendant la partie", "Time passes while you play")}
      </label>
    </div>
  );
}
/** The same in the pause card, for fingers, keys and controllers. */
export function PausedHour({ canvas, scene, sides, middle }: { canvas: Canvas; scene: Scene; sides: ReactNode; middle: ReactNode }) {
  const t = useText();
  const told = useClock(canvas, scene);
  if (!told) return null;
  return (
    <div>
      <dt>{t("Heure", "Time of day")} {sides}</dt>
      <dd className={s.paces} role="group" aria-label={t("Heure", "Time of day")}>
        <button aria-label={t("Une heure plus tôt", "An hour earlier")} onClick={() => scene.hour.turn(-1)}>
          −
        </button>
        <b className={s.now}>{clockFace(told.hour)}</b>
        <button aria-label={t("Une heure plus tard", "An hour later")} onClick={() => scene.hour.turn(1)}>
          +
        </button>
        <button
          role="switch"
          aria-label={t("Faire passer le temps", "Time passes")}
          aria-checked={!told.still}
          onClick={() => scene.hour.hold(!told.still)}
        >
          {middle} {told.still ? t("En pause", "Stopped") : t("En marche", "Runs")}
        </button>
      </dd>
    </div>
  );
}
