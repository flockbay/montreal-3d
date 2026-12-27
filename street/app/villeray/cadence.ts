import { text } from "./locale.ts";

// The longest a frame at the wheel should last, in milliseconds: sixty a second, with some room.
const longest = 16.9;

/**
 * Chooses the refreshes of the screen that get a frame at the wheel. The eye follows a street that
 * comes in even steps, and stumbles over steps that are now short, now long. So of the beats that
 * a screen allows (each refresh of a fast one, about sixty a second, half of that) a drive gets the
 * quickest that the machine holds.
 */
export function cadence() {
  let tick = 0,
    drawn = 0,
    refresh = 1000 / 60,
    // Refreshes for each frame, from the quickest beat to the slowest.
    beats = [1],
    beat = 0,
    // The share of late frames of late.
    late = 0,
    since = 0;
  // How long to wait before each beat is tried again, in milliseconds.
  let rests = [0],
    slower = 0;
  const gaps: number[] = [];
  const span = () => refresh * beats[beat];
  function listen(gap: number) {
    if (gap < 2 || gap > 60) return;
    gaps.push(gap);
    if (gaps.length < 40) return;
    // Late frames stretch most of the gaps, so the shorter ones tell the screen's own beat.
    const own = gaps.splice(0).sort((a, b) => a - b)[8];
    const known = beats.length > 1;
    // A slower beat may just be a busy moment.
    slower = own > refresh * 1.15 ? slower + 1 : 0;
    if (known && own > refresh * 0.85 && slower < 4) return;
    refresh = own;
    const usual = Math.max(1, Math.floor(longest / refresh));
    beats = [1, usual, usual * 2].filter((n, i, all) => n !== all[i - 1] && (n === usual || n * refresh < 36));
    beat = beats.indexOf(usual);
    rests = beats.map((n) => (n * refresh < longest * 0.75 ? 3000 : 20000));
    late = 0;
  }
  return {
    /** How long a frame is meant to last, in milliseconds. */
    get span() {
      return span();
    },
    /**
     * Whether the refresh at this time gets a frame. Away from the wheel each of them does. Only a
     * machine that is `spent`, with no sharpness left to give or a page too busy, falls below sixty.
     */
    due(time: number, driving: boolean, spent = true) {
      listen(time - tick);
      tick = time;
      const took = time - drawn;
      if (!driving) {
        drawn = since = time;
        late = 0;
        return true;
      }
      if (took < span() - refresh / 2) return false;
      drawn = time;
      if (took > 400 || beats.length < 2) return true;
      const quick = span() < longest * 0.75;
      late += (Number(took > span() + refresh / 2 && (quick || spent)) - late) / 60;
      if (beat < beats.length - 1 && late > (quick ? 0.12 : 0.4)) {
        // A beat that did not hold for long is tried less often.
        if (time - since < rests[beat] * 2) rests[beat] = Math.min(320000, rests[beat] * 2);
        beat++;
        late = 0;
        since = time;
      } else if (beat && time - since > rests[beat - 1]) {
        beat--;
        // One that is only tried has to hold at once.
        late = span() < longest * 0.75 ? 0.05 : 0.25;
        since = time;
      }
      return true;
    },
  };
}

/**
 * A speck in a corner of the page, too faint to see, that changes each time it is asked to. Chrome
 * comes late to every third refresh or so after one that brought nothing to show.
 */
export function speck(beside: HTMLElement, signal: AbortSignal) {
  const dot = document.createElement("canvas");
  dot.width = dot.height = 2;
  dot.ariaHidden = "true";
  dot.style.cssText =
    "position:fixed;left:0;top:0;width:2px;height:2px;opacity:.004;pointer-events:none";
  beside.after(dot);
  signal.addEventListener("abort", () => dot.remove(), { once: true });
  const pen = dot.getContext("2d");
  let odd = false;
  return () => {
    if (!pen) return;
    odd = !odd;
    pen.fillStyle = odd ? "#111" : "#222";
    pen.fillRect(0, 0, 2, 2);
  };
}

/** Once a second, report the rate and 95th percentile interval over the last five seconds of play. */
export function frameCounter() {
  const times: number[] = [];
  let report = 0;
  return (time: number | null) => {
    if (time === null) {
      times.length = 0;
      return;
    }
    if (!times.length) report = time + 1000;
    times.push(time);
    if (time < report) return;
    report = time + 1000;
    // Include the interval spanning the start of the window, even during a long stall.
    const first = times.findIndex((t) => t > time - 5000);
    if (first > 1) times.splice(0, first - 1);
    const gaps = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b);
    return { fps: (1000 * gaps.length) / (time - times[0]), p95: gaps[Math.ceil(gaps.length * 0.95) - 1] };
  };
}

export function frameLabel({ fps, p95 }: { fps: number; p95: number }) {
  const rate = fps.toFixed(1);
  return `${text(rate.replace(".", ",") + " ips", rate + " fps")} · p95 ${Math.round(p95)} ms`;
}

/** An opt-in readout of frames drawn during a drive or walk, kept on this device. */
export function frameMeter(canvas: HTMLCanvasElement, signal: AbortSignal) {
  const sample = frameCounter();
  const label = document.createElement("div");
  label.hidden = true;
  label.style.cssText =
    "position:fixed;z-index:10;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top, 0px) + 76px);" +
    "pointer-events:none;white-space:nowrap;background:#092521e6;color:#fffdf2;padding:5px 9px;border-radius:6px;font:12px/1.25 monospace";
  canvas.after(label);
  signal.addEventListener("abort", () => label.remove(), { once: true });
  function reset() {
    sample(null);
    label.hidden = true;
  }
  document.addEventListener("visibilitychange", reset, { signal });
  return (playing: boolean) => {
    if (!playing || document.hidden) return reset();
    const result = sample(performance.now());
    if (!result) return;
    label.textContent = frameLabel(result);
    label.hidden = false;
  };
}
