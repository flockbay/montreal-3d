import { useEffect, useState } from "react";
import type { Scene } from "./scene";
import Credits, { Contribute, Project } from "./Credits";
import LanguageSwitch from "./LanguageSwitch";
import { useText } from "./language";
import s from "./start.module.css";

const views = [
  ["cecile", "Église Sainte-Cécile", "Villeray"],
  ["stadium", "Stade IGA", "Parc Jarry"],
  ["market", "Marché Jean-Talon", "La Petite-Patrie"],
  ["pond", "Étang du parc Jarry", "Villeray"],
];

const paths = {
  drive: "M4 17v3m16-3v3M2 17h20v-4l-2-3-2-5H6l-2 5-2 3zM4 10h16M5 14h2m10 0h2",
  walk: "M15 4a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0M6 13l1-4 5-2 3 5 4 1M12 8l-2 6 5 3 1 5M10 14l-2 5-4 2",
  fly: "m2 10 20-8-8 20-3-9-9-3ZM11 13 22 2",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  pause: "M9 6v12m6-12v12",
  play: "M7 5v14l11-7Z",
};
function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={paths[name]} />
    </svg>
  );
}

type Mode = Parameters<Scene["depart"]>[0];
export default function StartScreen({ area, step, failed, enter }: {
  area: string;
  step: number;
  failed: boolean;
  enter?: (mode: Mode) => void;
}) {
  const t = useText();
  const stages = t([
    "Ouverture de Montréal",
    "Chargement du quartier",
    "Construction des rues",
    "Mise en place des voitures et des panneaux",
    "Préparation des routes",
    "Début de la circulation",
    "Dessin des bâtiments à proximité",
    "Éclairage des rues",
  ], [
    "Opening Montréal",
    "Loading the neighbourhood",
    "Building the streets",
    "Placing cars and signs",
    "Preparing the roads",
    "Starting traffic",
    "Drawing nearby buildings",
    "Lighting the scene",
  ]);
  const [view, select] = useState(0);
  const [rotating, rotate] = useState(false);
  const [seen, show] = useState(0);
  const [previous, hold] = useState<number>();
  useEffect(() => {
    if (previous === undefined) return;
    const timer = setTimeout(() => hold(undefined), 850);
    return () => clearTimeout(timer);
  }, [previous]);
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const follow = () => rotate(!motion.matches && document.documentElement.dataset.opening !== "kept");
    follow();
    motion.addEventListener("change", follow);
    return () => motion.removeEventListener("change", follow);
  }, []);
  useEffect(() => {
    if (!rotating || view !== seen) return;
    const timer = setTimeout(() => {
      if (!document.hidden) select((view + 1) % views.length);
      else rotate(false);
    }, 8000);
    return () => clearTimeout(timer);
  }, [rotating, view, seen]);
  useEffect(() => {
    if (!enter) return;
    const choose = (e: KeyboardEvent) => {
      if (e.key === "Enter" && !e.repeat && e.target === document.body) enter("drive");
    };
    window.addEventListener("keydown", choose);
    return () => window.removeEventListener("keydown", choose);
  }, [enter]);

  function change(by: number) {
    rotate(false);
    const next = (view + by + views.length) % views.length;
    if (next === previous) {
      hold(seen);
      show(next);
    }
    select(next);
  }

  return (
    <div className={s.menu} role="dialog" aria-modal="true" aria-labelledby="game-title">
      {views.map(([image], i) => (i === view || i === seen || i === previous) && (
        <picture key={image} data-shown={i === seen} data-previous={i === previous && i !== seen}>
          <source media="(max-aspect-ratio: 4/5)" srcSet={`/opening/${image}-phone.webp`} />
          <img src={`/opening/${image}.webp`} alt="" fetchPriority={i ? "low" : "high"}
            onLoad={() => {
              if (view === i && i !== seen) {
                hold(seen);
                show(i);
              }
            }}
            onError={() => { rotate(false); select(seen); }} />
        </picture>
      ))}
      <div className={s.shade} />
      <div className={s.tools}><Credits /><LanguageSwitch /></div>
      <div className={s.intro}>
        <div className={s.place}>
          <svg width="34" height="32" viewBox="0 0 39 36" fill="currentColor" aria-hidden>
            <path d="M1 15 17 5v8L1 23zm20-5 10-6 7 4-17 11zM1 26l16-10v9L1 35zm20-4 17-11v9L21 31z" />
          </svg>
          {enter ? t(`Départ · ${area}`, `Start in ${area}`) : area}
        </div>
        <h1 id="game-title">Montréal <i>3D</i></h1>
        <div className={s.action}>
          {failed ? (
            <div role="alert">{t("Impossible de charger la rue.", "The street couldn’t load.")}<button onClick={() => location.reload()}>{t("Réessayer", "Retry")}</button></div>
          ) : enter ? (
            <div className={s.modes}>
              <button data-start="drive" onClick={() => enter("drive")}><Icon name="drive" />{t("Conduire", "Drive")}</button>
              <button onClick={() => enter("walk")}><Icon name="walk" />{t("À pied", "On foot")}</button>
              <button onClick={() => enter("fly")}><Icon name="fly" />{t("Survoler", "Fly over")}</button>
            </div>
          ) : (
            <div className={s.load} role="status">
              <div>{stages[step] ?? stages.at(-1)}…</div>
              <div className={s.track} role="progressbar" aria-label={t("Chargement de Montréal", "Loading Montréal")} aria-valuenow={step} aria-valuemax={stages.length}>
                <div style={{ transform: `scaleX(${step / stages.length})` }} />
              </div>
            </div>
          )}
        </div>
        <div className={s.project}>
          <div><Project /></div>
          <div>{t("Code source libre", "Open source")} · <Contribute /></div>
        </div>
      </div>
      <div className={s.slide}>
        <div className={s.caption} lang="fr">
          <small>{views[seen][2]}</small>
          {views[seen][1]}
        </div>
        <div className={s.controls}>
          <button aria-label={t("Lieu précédent", "Previous landmark")} onClick={() => change(-1)}><Icon name="arrow" /></button>
          <button aria-label={rotating ? t("Suspendre le diaporama", "Pause slideshow") : t("Lancer le diaporama", "Play slideshow")} onClick={() => rotate(!rotating)}><Icon name={rotating ? "pause" : "play"} /></button>
          <button aria-label={t("Lieu suivant", "Next landmark")} onClick={() => change(1)}><Icon name="arrow" /></button>
        </div>
      </div>
    </div>
  );
}
