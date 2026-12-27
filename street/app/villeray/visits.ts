import { inject, pageview, track } from "@vercel/analytics";

export function publicPage(address: string) {
  const { origin, pathname } = new URL(address);
  if (origin === "https://montreal3d.org") return origin + pathname;
}

/** Report only the seconds since the last sample. Keep fractions across tab switches. */
export function visibleTime(start: number, visible: boolean) {
  let elapsed = 0, reported = 0;
  return (now: number, showing: boolean) => {
    if (visible) elapsed += now - start;
    start = now;
    visible = showing;
    const total = Math.floor(elapsed / 1000);
    const seconds = total - reported;
    if (!seconds || (showing && seconds < 300)) return;
    reported = total;
    const duration = seconds < 10 ? "Under 10 s" : seconds < 60 ? "10 to 59 s" :
      seconds < 300 ? "1 to 5 min" : "5 min or more";
    return { seconds, duration };
  };
}

export function measureVisit() {
  const url = publicPage(location.href);
  if (!url) return;
  // Moving the camera changes the address without opening a page.
  inject({ disableAutoTrack: true, beforeSend: (event) => ({ ...event, url }) });
  pageview({ path: location.pathname });

  const tick = visibleTime(performance.now(), !document.hidden);
  const sample = (event?: Event) => {
    const data = tick(performance.now(), event?.type !== "pagehide" && !document.hidden);
    if (data) track("Visible time", data);
  };
  const minute = window.setInterval(sample, 60_000);
  document.addEventListener("visibilitychange", sample);
  window.addEventListener("pagehide", sample);
  window.addEventListener("pageshow", sample);
  return () => {
    window.clearInterval(minute);
    document.removeEventListener("visibilitychange", sample);
    window.removeEventListener("pagehide", sample);
    window.removeEventListener("pageshow", sample);
  };
}

export function gameStarted(mode: "drive" | "walk" | "fly") {
  if (publicPage(location.href)) track("Game start", { mode });
}
