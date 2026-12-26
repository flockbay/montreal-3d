import type { Noise } from "./receiver.ts";

/** The hiss and whistle between two stations, made on the spot. */
export function tuningNoise(): Noise & { under(loud: number): void } {
  let at: AudioContext | undefined,
    out: GainNode | undefined,
    playing = false,
    below = 0;
  function make() {
    at = new AudioContext();
    const long = 3 * at.sampleRate,
      buffer = at.createBuffer(1, long, at.sampleRate),
      data = buffer.getChannelData(0);
    let slow = 0;
    for (let i = 0; i < long; i++) {
      const t = i / at.sampleRate;
      // Turns whole times in the three seconds, so that no seam is heard.
      const swell = 0.6 + 0.4 * Math.sin((t * 2 * Math.PI) / 1.5);
      slow += (Math.random() * 2 - 1 - slow) * 0.32;
      const whistle = Math.sin(1700 * t + 500 * Math.sin((t * 2 * Math.PI) / 3));
      const crackle = Math.random() < 0.0007 ? Math.random() - 0.5 : 0;
      data[i] = slow * 0.75 * swell + whistle * 0.035 * swell + crackle;
    }
    const source = at.createBufferSource(),
      tone = at.createBiquadFilter();
    source.buffer = buffer;
    source.loop = true;
    tone.type = "bandpass";
    tone.frequency.value = 1700;
    tone.Q.value = 0.5;
    out = at.createGain();
    out.gain.value = 0;
    source.connect(tone).connect(out).connect(at.destination);
    source.start();
  }
  const to = (loud: number, slow: number) =>
    at && out?.gain.setTargetAtTime(loud, at.currentTime, slow);
  return {
    start() {
      if (!at) make();
      playing = true;
      void at!.resume().catch(() => {});
      to(0.16, 0.02);
      // A station that takes its time is waited for more quietly.
      out!.gain.setTargetAtTime(0.05, at!.currentTime + 0.7, 0.4);
    },
    /** Lies under a station for as long as the radio is broken. */
    under(loud) {
      if (loud === below) return;
      below = loud;
      if (loud && !at) make();
      if (playing) return;
      if (loud) void at!.resume().catch(() => {});
      to(loud, 0.2);
      if (!loud) setTimeout(() => !playing && !below && void at?.suspend().catch(() => {}), 700);
    },
    stop() {
      if (!playing) return;
      playing = false;
      out?.gain.cancelScheduledValues(at!.currentTime);
      to(below, 0.09);
      setTimeout(() => !playing && !below && void at?.suspend().catch(() => {}), 700);
    },
    wake() {
      if (playing || below) void at?.resume().catch(() => {});
    },
    end() {
      playing = false;
      void at?.close().catch(() => {});
      at = out = undefined;
    },
  };
}
