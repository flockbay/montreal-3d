"use client";
import { useEffect, useRef, useState } from "react";
import type { Walk } from "../scene";
import route from "../route-data.json";

const paths = {
  walk: "M8 21l3-6 1-4m-7 2 2-4 4-2 3 1 2 4 4 1M11 15l5 2 1 5M14 3a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0",
  fly: "M3 10l18-7-7 18-3-8zM11 13 21 3",
  turn: "M4 12a8 8 0 0 1 13.7-5.7L20 9m0-5v5h-5m5 3a8 8 0 0 1-13.7 5.7L4 15m0 5v-5h5",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.3",
  close: "m6 6 12 12M6 18 18 6",
  car: "M4 10l2-5h12l2 5M3 11l1-1h16l1 1v6H3zM5 17v2m14-2v2M6 13h2m8 0h2",
  share: "M12 15V2m-4 4 4-4 4 4M7 10H4v11h16V10h-3",
  pause: "M8 5v14m8-14v14",
  play: "M7 4l13 8-13 8Z",
};
function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="21"
      height="21"
      fill={name === "play" ? "currentColor" : "none"}
      aria-hidden="true"
      stroke="currentColor"
      strokeWidth={name === "pause" ? 4 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
const hours = Object.keys(route.hours);
export default function Page() {
  const ref = useRef<HTMLCanvasElement>(null),
    view = useRef<Walk | null>(null);
  const [x, setX] = useState(109),
    [time, setTime] = useState(hours.indexOf("14:00")),
    [playing, setPlaying] = useState(false),
    [even, setEven] = useState(false),
    [cars, setCars] = useState(false),
    [fly, setFly] = useState(false),
    [panel, setPanel] = useState(""),
    [progress, setProgress] = useState("Loading street walk…"),
    [copied, setCopied] = useState(false);
  useEffect(() => {
    let live = true;
    const url = new URL(location.href);
    const pos = Math.max(
      10,
      Math.min(237, Number(url.searchParams.get("m")) || 109),
    );
    const facing = url.searchParams.get("side") === "even";
    setX(pos);
    setEven(facing);
    import("../scene")
      .then(({ start }) => {
        if (!live || !ref.current) return;
        view.current = start(
          ref.current,
          pos,
          facing,
          setProgress,
          setX,
          setPlaying,
        );
      })
      .catch(() => setProgress("3D unavailable. Check WebGL and reload."));
    return () => {
      live = false;
      view.current?.dispose();
    };
  }, []);
  const toggle = (key: string) => setPanel(panel === key ? "" : key);
  async function share() {
    const url = new URL(location.href);
    url.searchParams.set("m", String(Math.round(x)));
    url.searchParams.set("side", even ? "even" : "odd");
    try {
      if (navigator.share)
        await navigator.share({
          title: "Montréal 3D · Street walk",
          url: String(url),
        });
      else {
        await navigator.clipboard.writeText(String(url));
        setCopied(true);
        setTimeout(() => setCopied(false), 1900);
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError")
        window.prompt("Share this view", String(url));
    }
  }
  return (
    <main>
      <canvas
        ref={ref}
        aria-label="Interactive 3D street walk"
        onPointerDown={() => setPanel("")}
      />
      <header>
        <a className="name glass" href="/" aria-label="Back to map">
          <svg
            width="32"
            height="36"
            viewBox="0 0 32 36"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <path d="M2 33V4h28v29M0 4h32M0 1h32M5 33h23M12 33v-9h6v9M6 10h3v6H6zm8 0h4v6h-4zm9 0h3v6h-3zM6 23h3v5H6zm17 0h3v5h-3zM11 17h10v3H11zm1 3L2 33m14-13L6 33" />
          </svg>
          <div>
            <h1>Montréal 3D</h1>
            <small>Street walk</small>
          </div>
        </a>
        <div className="tools glass">
          <button
            aria-label="Time of day"
            aria-expanded={panel === "sun"}
            onClick={() => toggle("sun")}
          >
            <Icon name="sun" />
            <span>{hours[time]}</span>
          </button>
          <button onClick={share} aria-label="Share this view">
            <Icon name="share" />
          </button>
          <button
            aria-label="About this street"
            aria-expanded={panel === "info"}
            onClick={() => toggle("info")}
          >
            <Icon name="info" />
          </button>
        </div>
      </header>
      {copied && (
        <div role="status" className="copied glass">
          Link copied
        </div>
      )}
      {panel && (
        <section className="glass">
          <button
            aria-label="Close"
            className="close"
            onClick={() => setPanel("")}
          >
            <Icon name="close" />
          </button>
          {panel === "sun" ? (
            <>
              <h2>Time of day</h2>
              <p>September 21 · {hours[time]}</p>
              <input
                aria-label="Montréal time"
                type="range"
                max={hours.length - 1}
                value={time}
                onChange={(e) => {
                  setTime(+e.target.value);
                  view.current?.light(+e.target.value);
                }}
              />
            </>
          ) : (
            <>
              <h2>One block in Villeray</h2>
              <p>
                Drag to look around, pinch to zoom, or use the arrow keys to
                walk. Turn around to see the opposite side of the street.
              </p>
              <p>
                We reconstructed the street from iPhone photos and Montréal’s
                public maps. Some details are estimates, especially on the even
                side.
              </p>
              <p className="credit">
                Municipal geometry ©{" "}
                <a
                  href="https://donnees.montreal.ca/"
                  target="_blank"
                  rel="noreferrer"
                >
                  Ville de Montréal
                </a>{" "}
                and CMM, adapted under{" "}
                <a
                  href="https://creativecommons.org/licenses/by/4.0/"
                  target="_blank"
                  rel="noreferrer"
                >
                  CC BY 4.0
                </a>
                .
              </p>
            </>
          )}
        </section>
      )}
      {progress && (
        <div className="loading glass" role="status">
          {progress}
          {progress.includes("reload") && (
            <button onClick={() => location.reload()}>Retry</button>
          )}
        </div>
      )}
      <footer className="glass" inert={!!progress}>
        <button
          className="play"
          aria-label={playing ? "Pause walk" : "Play walk"}
          onClick={() => view.current?.play(!playing)}
        >
          <Icon name={playing ? "pause" : "play"} />
        </button>
        <label className="route">
          <span>
            <b>Faillon</b>
            <b>De Castelnau</b>
          </span>
          <input
            aria-label="Street position"
            type="range"
            min={10}
            max={237}
            step={0.05}
            value={x}
            onChange={(e) => view.current?.move(+e.target.value)}
            style={{
              background:
                "linear-gradient(to right,#206552 " +
                (x - 10) / 2.27 +
                "%,#cbd4cc 0)",
            }}
          />
        </label>
        <div className="options">
          <button
            onClick={() => {
              setEven(!even);
              view.current?.turn();
            }}
            aria-label="Turn around"
            title="Turn around"
          >
            <Icon name="turn" />
            <span>Turn</span>
          </button>
          <button
            onClick={() => {
              setFly(!fly);
              view.current?.aerial(!fly);
            }}
            aria-label="Aerial view"
            aria-pressed={fly}
            title="Aerial view"
          >
            <Icon name="fly" />
            <span>Aerial</span>
          </button>
          <button
            onClick={() => {
              setCars(!cars);
              view.current?.traffic(!cars);
            }}
            aria-label="Show cars"
            aria-pressed={cars}
            title="Show cars"
          >
            <Icon name="car" />
            <span>Cars</span>
          </button>
        </div>
      </footer>
    </main>
  );
}
