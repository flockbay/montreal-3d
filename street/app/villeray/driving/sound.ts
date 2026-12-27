import type { Knock } from "../bustle/mishaps.ts";
import { voiceSheet } from "../bustle/voiceSheet.ts";
import type { Season } from "../seasons.ts";
import { engineLoops, turnsOf, type Motor } from "./engineLoops.ts";
import type { Build } from "./builds.ts";
import type { Ails } from "./faults.ts";
import type { Gauges } from "./ride.ts";
import type { Light } from "./loose.ts";
import { nature } from "./nature.ts";
import { heardFrom, nearestVoices, type Ear, type Passer } from "./passing.ts";
import { isQuiet, onQuiet } from "./quiet.ts";
import { radio } from "./radio/knob.ts";
import { cricketRound, crickets, sounds, type SoundName, type Sounds } from "./sounds.ts";
import { strengths, type Strength, type Stuff } from "./strength.ts";
import type { Ground } from "./town.ts";

/** What else is heard at the wheel. */
export type Hands = { honking: boolean; build: Build };
/** What goes on around someone in the street. */
export type Around = {
  passers: readonly Passer[];
  season: Season;
  /** From day (0) to night (1). */
  night: number;
  /** The nearest crossing whose light lets people walk. */
  crossing?: { x: number; z: number };
  /** What someone on foot walks on. Nothing while they drive. */
  foot?: Ground;
  /** How many steps they have made, where that is known. */
  steps?: number;
};
type Place = { x: number; z: number };
type Cry = keyof typeof voiceSheet.places;
type How = { rate?: number; pan?: number; to?: AudioNode; dull?: number; wait?: number };
type Loop = { source: AudioBufferSourceNode; gain: GainNode };

const clamp = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v));
const between = (v: number, low: number, high: number) => clamp((v - low) / (high - low));
const volume = 0.66;
const horns = ["horn-a", "horn-b", "horn-c"] as const;
const falls: Record<Light, SoundName> = {
  bins: "bin",
  stops: "post",
  bollards: "plastic",
  bikeSigns: "pole",
  cones: "plastic",
  drums: "bin",
  barricades: "post",
  boards: "pole",
};

/** What one hears of each kind that gives way: how loud, how fast it plays and after how long. */
const collapse: Record<Strength["sound"], [name: SoundName, loud: number, rate: number, wait?: number][]> = {
  wood: [
    ["crack", 0.7, 1.35],
    ["knock", 0.4, 1.2, 0.09],
    ["tap", 0.35, 0.8, 0.45],
  ],
  wire: [
    ["post", 0.65, 1.25],
    ["bin", 0.3, 1.5, 0.05],
    ["pole", 0.35, 1.1, 0.3],
  ],
  iron: [
    ["post", 0.8, 0.82],
    ["crash", 0.35, 1.25],
    ["pole", 0.4, 0.8, 0.4],
  ],
  glass: [
    ["glass", 0.95, 0.92],
    ["glass", 0.6, 1.2, 0.12],
    ["crash", 0.4, 1.1],
    ["post", 0.4, 0.75, 0.3],
  ],
  stone: [
    ["thud", 0.95, 0.8],
    ["knock", 0.6, 0.65, 0.04],
    ["tap", 0.5, 0.6, 0.28],
    ["knock", 0.3, 0.9, 0.42],
  ],
  hollow: [
    ["bin", 0.6, 1.05],
    ["plastic", 0.5, 0.8],
  ],
  leaves: [
    ["rustle", 0.8, 1],
    ["crack", 0.25, 1.6, 0.05],
  ],
};

/** Everything someone hears who drives or walks in the streets. Begins inside the tap that starts it. */
export function carSound(
  at: BaseAudioContext = new AudioContext(),
  luck: () => number = Math.random,
) {
  const live = at instanceof AudioContext ? at : undefined,
    begun = performance.now();
  const phone = matchMedia("(pointer: coarse)").matches;
  // With its switch on silent a phone stays silent, and someone's own music plays on.
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (live && session) session.type = "ambient";

  const gain = (value: number, to: AudioNode) => {
    const g = at.createGain();
    g.gain.value = value;
    g.connect(to);
    return g;
  };
  const filter = (type: BiquadFilterType, frequency: number, to: AudioNode, q = 0.6) => {
    const f = at.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.Q.value = q;
    f.connect(to);
    return f;
  };
  const squeeze = (
    [threshold, knee, ratio, attack, release]: number[],
    to: AudioNode,
  ) => {
    const c = at.createDynamicsCompressor();
    c.threshold.value = threshold;
    c.knee.value = knee;
    c.ratio.value = ratio;
    c.attack.value = attack;
    c.release.value = release;
    c.connect(to);
    return c;
  };
  const set = (p: AudioParam, value: number, slow = 0.05) =>
    p.setTargetAtTime(value, at.currentTime, slow);

  const told = new WeakMap<AudioParam, number>();
  /** As `set`, for what is told anew with every frame: changes nobody hears are left out. */
  const glide = (p: AudioParam, value: number, slow?: number) => {
    const before = told.get(p);
    if (before !== undefined && Math.abs(value - before) <= Math.abs(before) * 0.004) return;
    told.set(p, value);
    set(p, value, slow);
  };

  const out = gain(0, at.destination);
  const limit = squeeze([-4, 0, 20, 0.002, 0.09], out);
  const mix = gain(0.62, squeeze([-20, 14, 2.6, 0.012, 0.24], limit));
  const car = gain(1, mix),
    street = gain(1, mix);
  const muffler = filter("lowpass", 2500, car);
  const motorbox = gain(0, muffler);
  const tyres = filter("lowpass", 1200, car),
    air = gain(1, car),
    metal = filter("highpass", 420, car);

  let all: Sounds | undefined,
    voicesOf: Sounds<Cry> | undefined,
    paused = false,
    over = false;
  const loop = (name: SoundName, to: AudioNode, start = 0): Loop => {
    const [from, long] = all!.at(name);
    const source = at.createBufferSource(),
      g = gain(0, to);
    source.buffer = all!.buffer;
    source.loop = true;
    source.loopStart = from;
    source.loopEnd = from + long;
    source.connect(g);
    source.start(at.currentTime, from + start * long);
    return { source, gain: g };
  };
  const end = ({ source, gain }: Loop, slow = 0.05) => {
    set(gain.gain, 0, slow);
    source.stop(at.currentTime + slow * 8);
    source.onended = () => gain.disconnect();
  };
  /** Plays a sound once. */
  const shot = (
    name: SoundName,
    loud: number,
    how?: How,
  ) => all && play(all.buffer, all.at(name), loud, how);
  /** What people and bicycles sound like when something runs into them. */
  const cry = (name: Cry, loud: number, how?: How) =>
    voicesOf && play(voicesOf.buffer, voicesOf.at(name), loud, how);
  function play(
    buffer: AudioBuffer,
    [from, long]: readonly [number, number],
    loud: number,
    { rate = 1, pan = 0, to = mix, dull = 0, wait = 0 }: How = {},
  ) {
    if (loud < 0.004 || (live && live.state !== "running")) return;
    const s = at.createBufferSource();
    s.buffer = buffer;
    s.playbackRate.value = rate;
    const ends: AudioNode[] = [s];
    let last = to;
    if (pan) {
      const p = at.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      p.connect(last);
      ends.push(p);
      last = p;
    }
    if (dull) ends.push((last = filter("lowpass", dull, last)));
    const g = gain(loud, last);
    ends.push(g);
    s.connect(g);
    s.start(at.currentTime + wait, from, long);
    s.onended = () => ends.forEach((n) => n.disconnect());
  }
  const vary = (by: number) => 1 + (luck() * 2 - 1) * by;

  // The car at hand.
  let motor: Build["voice"]["motor"] | undefined,
    engine: { loops: Loop[]; voices: ReturnType<typeof engineLoops> } | undefined,
    whine: { notes: OscillatorNode[]; gain: GainNode } | undefined,
    beeper: { notes: OscillatorNode[]; gain: GainNode } | undefined,
    seat: Build | undefined,
    ready = 0,
    gear = 1,
    revs = 0,
    lastKnock = 0,
    lastRustle = 0,
    lastThump = 0,
    lastClash = 0,
    lastHard = 0;
  let road: Record<"road" | "loose" | "snow" | "wind" | "squeal" | "grind" | "shriek", Loop> | undefined,
    horn: Loop | undefined,
    leak: Loop | undefined,
    quietened = 1;

  /** Plain notes, for what hums or beeps. */
  function tones(to: AudioNode, ...kinds: OscillatorType[]) {
    const g = gain(0, to);
    const notes = kinds.map((type) => {
      const note = at.createOscillator();
      note.type = type;
      note.connect(g);
      note.start();
      return note;
    });
    return { notes, gain: g };
  }
  const still = (tone: { notes: OscillatorNode[]; gain: GainNode }) => {
    set(tone.gain.gain, 0, 0.05);
    tone.notes.forEach((n) => n.stop(at.currentTime + 0.4));
    tone.notes[0].onended = () => tone.gain.disconnect();
  };
  function sitIn({ voice, beeps }: Build) {
    const kind = voice.motor;
    motor = kind;
    engine?.loops.forEach((l) => end(l));
    if (whine) still(whine);
    if (beeper) still(beeper);
    engine = whine = undefined;
    if (kind === "electric") whine = tones(car, "sine", "triangle", "sine");
    else {
      const voices = engineLoops(kind);
      // They all begin with the same stroke of the engine, so that they stay in step.
      engine = { voices, loops: voices.names.map((n) => loop(n, motorbox)) };
    }
    beeper = beeps ? tones(filter("lowpass", 3000, car), "square") : undefined;
    horn && end(horn);
    horn = loop(kind === "van" ? "horn-c" : "horn-a", mix);
    horn.source.playbackRate.value = kind === "van" ? 0.86 : 1.03;
    road ??= {
      road: loop("road", tyres),
      loose: loop("loose", tyres),
      snow: loop("snow", tyres),
      wind: loop("wind", air),
      squeal: loop("squeal", car),
      // Metal along a wall: grit played fast, and a slow squeal under it.
      grind: loop("loose", metal),
      shriek: loop("squeal", metal),
    };
    shot("door-close", 0.5);
    if (kind !== "electric") shot(`start-${kind}`, 0.5, { wait: 0.32, dull: 4200, rate: 0.5 + voice.pitch / 2 });
    ready = at.currentTime + (kind === "van" ? 1.15 : 1.3);
    told.delete(motorbox.gain);
    motorbox.gain.cancelScheduledValues(at.currentTime);
    motorbox.gain.setTargetAtTime(0, at.currentTime, 0.02);
    motorbox.gain.setTargetAtTime(0.45, ready, 0.16);
  }

  /** What a broken car lets hear: a boiling radiator, a folded tyre, an engine that misses, dies or will not start. */
  function ail({ hiss, thump, cue }: Ails, pace: number, kind: Build["voice"]["motor"]) {
    if (hiss) {
      leak ??= loop("wind", car);
      glide(leak.source.playbackRate, 2.4, 0.1);
    }
    if (leak) glide(leak.gain.gain, hiss * 0.3, 0.3);
    const now = at.currentTime;
    if (thump && now - lastThump > 0.085) {
      lastThump = now;
      shot("thud", 0.12 + 0.22 * between(pace, 1, 14), { rate: vary(0.05) * 1.35, dull: 900 });
    }
    if (!cue) return;
    const quiet = kind === "electric",
      bang = (loud: number, wait = 0) =>
        shot(quiet ? "tap" : "knock", loud, { rate: vary(0.12) * (quiet ? 1.5 : 0.62), dull: quiet ? 5000 : 1100, wait });
    const starter = (loud: number, rate: number, dull: number) =>
      quiet ? bang(0.3) : shot(kind === "van" ? "start-van" : "start-small", loud, { rate, dull });
    if (cue === "pop") bang(0.32);
    else if (cue === "cough") [0, 0.24, 0.41, 0.8, 1.15].forEach((wait, n) => bang(0.5 - n * 0.05, wait));
    else if (cue === "stall") bang(0.4);
    else if (cue === "die") shot("thud", 0.3, { rate: 0.6, dull: 700 });
    else if (cue === "start") starter(0.45, 1, 4200);
    // Only the starter turns, slower than it should.
    else starter(0.34, 0.74, 1500);
  }

  // The street around.
  const voices = nearestVoices(phone ? 3 : 6);
  type Voice = {
    id?: number;
    engine: Record<Motor, Loop>;
    roll: Loop;
    tone: BiquadFilterNode;
    pan: StereoPannerNode;
    loud: GainNode;
    since: number;
    pitch: number;
  };
  let others: Voice[] | undefined;
  let beds: Record<"birds" | "hush", Loop[]> | undefined,
    singers: GainNode | undefined,
    chirp = 4,
    tick = 0,
    walked = 0,
    stepped: number | undefined,
    foot = 0;
  const heard: Ear = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 };
  let placed = -1;

  function fillStreet() {
    others = Array.from({ length: phone ? 3 : 6 }, (_, i) => {
      const loud = gain(0, street);
      const pan = at.createStereoPanner();
      pan.connect(loud);
      const tone = filter("lowpass", 1500, pan);
      return {
        engine: {
          small: loop("small-on-2000", tone, (i * 0.37) % 1),
          van: loop("van-on-1299", tone, (i * 0.61) % 1),
        },
        roll: loop("road", tone, (i * 0.23) % 1),
        tone,
        pan,
        loud,
        since: 0,
        pitch: 1,
      };
    });
    // The same recording from two of its places at once is wide, and takes the room of one.
    const wide = (name: "birds" | "hush") =>
      [-0.85, 0.85].map((side, i) => {
        const pan = at.createStereoPanner();
        pan.pan.value = side;
        pan.connect(street);
        return loop(name, pan, i / 2 + 0.03);
      });
    beds = { birds: wide("birds"), hush: wide("hush") };
  }

  /** Crickets on both sides. They stay silent when their recording cannot be had. */
  function callCrickets() {
    const choir = (singers = gain(0, street));
    crickets(at)
      .then((buffer) => {
        if (over) return;
        [-0.7, 0.7].forEach((side, i) => {
          const pan = at.createStereoPanner();
          pan.pan.value = side;
          pan.connect(choir);
          const source = at.createBufferSource(),
            [from, long] = cricketRound;
          source.buffer = buffer;
          source.loop = true;
          source.loopStart = from;
          source.loopEnd = from + long;
          source.connect(pan);
          source.start(at.currentTime, from + i * long * 0.43);
        });
      })
      .catch((e) => console.warn("Crickets unavailable", e));
  }

  const loudness = () => (isQuiet() || over ? 0 : volume);
  function listen() {
    if (!live || over) return;
    if (document.visibilityState === "hidden" || isQuiet() || paused) return;
    void live.resume().catch(() => {});
    out.gain.cancelScheduledValues(at.currentTime);
    set(out.gain, loudness(), 0.12);
  }
  const hidden = () => {
    if (document.visibilityState === "hidden") void live?.suspend();
    else listen();
  };
  const forget = onQuiet((quiet) => {
    if (!quiet) return listen();
    set(out.gain, 0, 0.03);
    // A silent page needs no sound card.
    setTimeout(() => isQuiet() && !over && void live?.suspend(), 250);
  });
  const touches = ["pointerup", "touchend", "click", "keydown"];
  // A phone may stop the sound for a call, and only starts it again at a touch.
  const touched = () => live && live.state !== "running" && listen();
  if (live) {
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", hidden);
    for (const act of touches)
      window.addEventListener(act, touched, { capture: true, passive: true });
    listen();
  } else out.gain.value = volume;
  const loaded = sounds(at, phone ? 24000 : 32000)
    .then((ones) => {
      if (!over) all = ones;
    })
    .catch((e) => console.warn("Sounds unavailable", e));
  // Those who are hit can only be hit once the street is there.
  loaded
    .then(() => sounds(at, phone ? 24000 : 32000, "/sounds/people", voiceSheet))
    .then((ones) => (voicesOf = ones))
    .catch((e) => console.warn("Voices unavailable", e));

  return {
    /** Done when the sounds are there. */
    loaded,
    /** Follows the car at hand, frame by frame. */
    follow(now: Gauges, { honking, build }: Hands) {
      if (!all || over) return;
      const { voice } = build,
        kind = voice.motor;
      if (seat !== build) sitIn((seat = build));
      const { turns, idling, redline, load, surface, slip, grip } = now;
      const pace = Math.abs(now.pace);
      revs = clamp((turns - idling) / (redline - idling), 0, 1.02);
      const t = at.currentTime;
      // An engine never idles quite evenly.
      const hunt = 1 + 0.012 * (1 - revs) * (Math.sin(t * 2.1) + Math.sin(t * 5.3) * 0.6);
      if (kind !== "electric") engine!.voices.at(turnsOf(kind, revs) * hunt * voice.pitch, load).forEach(({ gain, rate }, i) => {
        const { source, gain: g } = engine!.loops[i];
        glide(source.playbackRate, rate, 0.025);
        glide(g.gain, gain, 0.035);
      });
      glide(muffler.frequency, 1500 + 2600 * revs + 7000 * load * (0.35 + revs), 0.06);
      // Louder with the throttle and with the speed of the engine, and hushed at rest.
      const effort = 0.3 + 0.34 * revs + (0.2 + 0.36 * revs) * load;
      const { ails } = now;
      const beats = !ails ? 1 : !ails.running ? 0 : ails.cut ? 0.12 : 1;
      if (t > ready + 0.4) glide(motorbox.gain, effort * 1.5 * voice.loud * beats, now.shifting || ails?.cut ? 0.03 : 0.07);
      if (ails) ail(ails, pace, kind);
      else if (leak) glide(leak.gain.gain, 0);
      if (whine) {
        // The hum of the motor climbs with the speed, with the song of its gears above it.
        const spin = pace + now.wheelspin;
        [70 + spin * 26, 210 + spin * 78, 330 + spin * 171].forEach((pitch, i) =>
          glide(whine!.notes[i].frequency, pitch, 0.03),
        );
        glide(whine.gain.gain, between(spin, 0.2, 6) * (0.012 + 0.03 * load + (now.braking ? 0.014 : 0)) * beats, 0.05);
      }
      if (beeper) {
        beeper.notes[0].frequency.value = 1250;
        const on = now.gear < 0 && now.pace < -0.2 && (t * 1.15) % 1 < 0.48;
        glide(beeper.gain.gain, on ? 0.05 : 0, 0.006);
      }
      if (now.gear !== gear) {
        if (pace > 1 && now.gear > 0 && gear > 0 && kind !== "electric")
          shot(luck() < 0.5 ? "shift-1" : "shift-2", 0.1 + revs * 0.05, { rate: vary(0.06) });
        gear = now.gear;
      }

      const snowy = grip < 0.75 && surface !== "grass" ? 1 : 0,
        loose = surface === "grass" ? 1 : 0;
      const roll = Math.min(1.1, (pace / 15) ** 1.25),
        crawl = Math.min(1, pace / 5) * (0.45 + Math.min(0.55, pace / 25));
      const slide = Math.max(slip.front, slip.rear);
      const r = road!;
      glide(r.road.gain.gain, roll * (loose || snowy ? 0.18 : 0.5));
      glide(r.road.source.playbackRate, 0.72 + Math.min(0.6, pace * 0.02), 0.1);
      glide(r.loose.gain.gain, loose * (crawl * 0.75 + Math.min(0.4, slide * 0.08)), 0.09);
      glide(r.loose.source.playbackRate, 0.7 + Math.min(0.5, pace * 0.03), 0.1);
      glide(r.snow.gain.gain, snowy * (crawl * 0.5 + Math.min(0.5, slide * 0.07)), 0.09);
      glide(r.snow.source.playbackRate, 0.8 + Math.min(0.5, pace * 0.025), 0.1);
      glide(tyres.frequency, 700 + pace * 260 + slide * 300, 0.08);
      glide(r.wind.gain.gain, Math.min(0.5, (pace / 32) ** 2), 0.15);
      glide(r.wind.source.playbackRate, 0.85 + Math.min(0.5, pace * 0.012), 0.2);
      const cry = snowy || loose ? 0 : between(slide, 1, 5.5);
      glide(r.squeal.gain.gain, cry * 0.62, cry ? 0.045 : 0.07);
      // The front tyres cry higher than the rear ones, and faster slides higher too.
      glide(
        r.squeal.source.playbackRate,
        (slip.front > slip.rear ? 1.02 : 0.88) + Math.min(0.16, slide * 0.014),
        0.09,
      );
      // A bare rim grinds along the road.
      const rim = ails?.flat && !snowy && !loose ? 0.4 * between(pace, 5, 20) : 0;
      const scraping = Math.max(between(now.scrape, 1, 10), rim);
      glide(r.grind.gain.gain, scraping ? 0.35 + scraping * 0.75 : 0, scraping ? 0.02 : 0.07);
      glide(r.grind.source.playbackRate, 1.5 + scraping * 0.9, 0.05);
      glide(r.shriek.gain.gain, scraping * 0.3, scraping ? 0.03 : 0.08);
      glide(r.shriek.source.playbackRate, 0.42 + scraping * 0.2, 0.05);
      if (now.kerb) {
        const loud = 0.25 + now.kerb * 0.55;
        shot("kerb", loud, { rate: vary(0.1) });
        shot("kerb", loud * 0.8, { rate: vary(0.1) * 1.08, wait: clamp(2.5 / Math.max(3, pace), 0.06, 0.5) });
      }
      const blare = ails?.horn ?? 1;
      glide(horn!.gain.gain, honking ? 0.75 * blare : 0, honking ? 0.006 : 0.02);
      glide(horn!.source.playbackRate, (kind === "van" ? 0.86 : 1.03) * (0.72 + 0.28 * blare), 0.05);
      // At rest the street is heard better than at speed.
      quietened = 1 - 0.55 * between(pace, 2, 16) - 0.15 * load;
      // The radio is heard above the car, and most above a car that idles.
      glide(car.gain, radio.heard ? 0.56 : 1, 0.35);
      glide(street.gain, quietened * (radio.heard ? 0.7 : 1), 0.25);
    },
    /** What passes and stands around, for an ear at a place. */
    around(dt: number, { x, z, yaw }: Place & { yaw: number }, on: Around) {
      if (!all || over) return;
      if (!others) fillStreet();
      const far = Math.hypot(x - heard.x, z - heard.z);
      const moved = placed >= 0 && far < 3 && dt > 0;
      const soft = 1 - Math.exp(-dt * 8);
      heard.vx += ((moved ? (x - heard.x) / dt : 0) - heard.vx) * soft;
      heard.vz += ((moved ? (z - heard.z) / dt : 0) - heard.vz) * soft;
      Object.assign(heard, { x, z, yaw });
      const now = at.currentTime,
        winter = on.season === "winter";
      if (on.foot) {
        glide(street.gain, 1, 0.3);
        walked = moved ? walked + far : 0;
        const falls = on.steps === undefined ? walked > (far / dt > 3 ? 1.15 : 0.74) : stepped !== undefined && on.steps > stepped;
        stepped = on.steps;
        if (falls) {
          walked = 0;
          foot = (foot + 1 + Math.floor(luck() * 2)) % 4;
          const step = foot + 1;
          if (winter) shot(`snowstep-${step}` as SoundName, 0.3 * vary(0.2), { rate: vary(0.08) });
          else
            shot(`step-${step}` as SoundName, 0.2 * vary(0.2), {
              rate: vary(0.07),
              dull: on.foot === "grass" ? 700 : 5000,
            });
        }
      }
      if (now - placed < 0.045) return;
      const passed = placed < 0 ? 0.05 : now - placed;
      placed = now;
      voices(heard, on.passers).forEach((p, i) => {
        const v = others![i];
        v.since += passed;
        if (p?.id !== v.id) {
          // It falls silent before it becomes another car.
          glide(v.loud.gain, 0, 0.04);
          if (v.since > 0.2) {
            v.id = p?.id;
            v.since = 0;
          }
          return;
        }
        if (!p) return;
        const { gain, pan, doppler, away } = heardFrom(heard, p);
        const pace = Math.hypot(p.vx, p.vz);
        const fresh = v.since < 0.06 ? 0.005 : 0.07;
        const cog = [0, 5, 9.5, 15, 60].findIndex((top) => pace < top);
        const low = [0, 0, 3, 5.5, 9][cog];
        v.pitch = 0.5 + Math.min(0.75, (pace - low) * 0.1 + (cog > 1 ? 0.16 : 0));
        const mine = p.van ? "van" : "small",
          size = 0.92 + ((p.id * 0.37) % 1) * 0.16;
        for (const m of ["small", "van"] as const) {
          glide(v.engine[m].gain.gain, m === mine ? 0.42 + Math.min(0.2, pace * 0.02) : 0, fresh);
          glide(v.engine[m].source.playbackRate, v.pitch * size * doppler * (m === "van" ? 1.1 : 1), fresh);
        }
        glide(v.roll.gain.gain, Math.min(1, (pace / 11) ** 1.2) * 0.95, fresh);
        glide(v.roll.source.playbackRate, (0.75 + pace * 0.02) * size * doppler, fresh);
        glide(v.tone.frequency, 500 + 5200 * gain, fresh);
        glide(v.pan.pan, clamp(pan, -1, 1), fresh);
        glide(v.loud.gain, gain * 1.25, 0.09);
      });
      const alive = nature(on.season, on.night);
      for (const b of beds!.birds) glide(b.gain.gain, alive.birds, 0.6);
      for (const b of beds!.hush) glide(b.gain.gain, alive.hush, 0.6);
      if (alive.crickets && !singers) callCrickets();
      if (singers) glide(singers.gain, alive.crickets * 0.16, 0.8);
      chirp -= passed;
      if (chirp < 0) {
        chirp = 3 + luck() * 11;
        if (luck() < alive.chirps)
          shot(luck() < 0.5 ? "chirp-1" : "chirp-2", 0.02 + luck() * 0.06, {
            rate: 0.9 + luck() * 0.3,
            pan: luck() * 1.8 - 0.9,
            to: street,
          });
      }
      tick -= passed;
      if (tick < 0) {
        tick = 1.25;
        if (on.crossing) {
          const { gain, pan, away } = heardFrom(heard, on.crossing);
          if (away < 45) shot("cuckoo", gain * 0.16, { pan, to: street, dull: 2600 });
        }
      }
    },
    /** Someone else leans on the horn, or rings a bell. */
    honk(by: Place & { id: number; bell?: boolean }) {
      if (!all || over || (live && live.state !== "running")) return;
      const { gain: near, pan } = heardFrom(heard, by);
      if (by.bell) return shot("bell", 0.35 * near, { pan, rate: 0.94 + ((by.id * 0.31) % 1) * 0.12, to: street });
      const side = at.createStereoPanner();
      side.pan.value = pan;
      side.connect(street);
      const theirs = loop(horns[by.id % 3], filter("lowpass", 700 + 4500 * near, side));
      theirs.source.playbackRate.value = 0.9 + ((by.id * 0.43) % 1) * 0.2;
      const now = at.currentTime,
        loud = Math.min(0.55, near * 0.8);
      const { gain } = theirs.gain;
      // Short and annoyed, or twice.
      const blows = luck() < 0.4 ? [0.13, 0.32] : [0.25 + luck() * 0.6];
      let when = now;
      for (const long of blows) {
        gain.setTargetAtTime(loud, when, 0.008);
        gain.setTargetAtTime(0, when + long, 0.025);
        when += long + 0.12;
      }
      theirs.source.stop(when + 0.25);
      theirs.source.onended = () => side.disconnect();
    },
    /** Two things met at this many metres per second. */
    knock(speed: number) {
      const now = at.currentTime;
      if (speed < 0.8) return;
      // Something that scrapes along is one long touch, not a drum.
      if (now - lastKnock < 0.16 && speed < lastHard * 1.4) return;
      lastKnock = now;
      lastHard = speed;
      const hard = clamp((speed - 0.6) / 11) ** 0.7,
        rate = vary(0.08);
      shot("thud", 0.35 + hard * 0.75, { rate: rate * (1.1 - hard * 0.3) });
      if (speed < 4) shot("tap", 0.12 + hard * 0.45, { rate: rate * 0.92, dull: 1800 + hard * 7000 });
      else shot("knock", 0.3 + hard * 0.5, { rate, dull: 3000 + hard * 9000 });
      if (speed > 6) shot("crash", 0.35 + hard * 0.55, { rate: rate * 0.96 });
      if (speed > 7.5) shot("glass", 0.3 + hard * 0.2, { rate, wait: 0.03 });
    },
    /** Two others ran into each other somewhere, at this many metres per second. */
    clash(by: Place, speed: number) {
      const now = at.currentTime;
      if (!all || over || speed < 1.5 || now - lastClash < 0.07) return;
      lastClash = now;
      const { gain: near, pan } = heardFrom(heard, { ...by, vx: 0, vz: 0 }),
        hard = clamp((speed - 0.6) / 11) ** 0.7,
        how = { pan, to: street, rate: vary(0.1), dull: 1200 + near * 9000 };
      shot("thud", (0.3 + hard * 0.6) * near, how);
      shot(speed > 5 ? "crash" : "knock", (0.25 + hard * 0.6) * near, how);
      if (speed > 8) shot("glass", 0.35 * near, { ...how, wait: 0.03 });
    },
    /** The car knocks a light thing over. */
    fell(kind: Light, speed: number) {
      const hard = clamp(Math.abs(speed) / 12) ** 0.6;
      shot(falls[kind], 0.25 + hard * 0.6, { rate: vary(0.08) });
      shot("thud", 0.1 + hard * 0.3, { rate: 1.25 });
    },
    /** Something ran into someone, who cries out. */
    struck({ what, x, z, speed, woman, slot }: Knock) {
      if (!all || over) return;
      const { gain: near, pan } = heardFrom(heard, { x, z }),
        hard = clamp(speed / 12) ** 0.6;
      const how = { pan, to: street, dull: 1500 + near * 12000 },
        any = (count: number) => 1 + Math.floor(luck() * count);
      // Everyone keeps a voice of their own.
      const voice = { ...how, rate: 0.95 + ((slot * 0.37) % 1) * 0.12 };
      if (what === "shoulder") {
        cry("body-1", 0.12 * near, { ...how, rate: vary(0.1), dull: 900 });
        if (luck() < 0.7) cry(woman ? "gasp" : `hey-${any(2) as 1 | 2}`, 0.5 * near, { ...voice, wait: 0.12 });
        return;
      }
      cry(`body-${any(2) as 1 | 2}`, (0.4 + hard * 0.6) * near, { ...how, rate: vary(0.08) });
      shot("thud", (0.2 + hard * 0.5) * near, { ...how, rate: 1.15 * vary(0.08) });
      if (what === "bicycle") cry(`bicycle-${any(2) as 1 | 2}`, (0.45 + hard * 0.4) * near, { ...how, rate: vary(0.08), wait: 0.03 });
      cry(`${woman ? "woman" : "man"}-${any(3) as 1 | 2 | 3}`, (0.55 + hard * 0.3) * near, { ...voice, wait: 0.07 });
      // And then they come down on the ground.
      if (speed > 4) cry("body-1", 0.4 * hard * near, { ...how, rate: 0.85 * vary(0.08), wait: 0.4 + hard * 0.35 });
    },
    /** Something gives way at this speed. */
    breaks(stuff: Stuff, speed: number) {
      const hard = clamp(Math.abs(speed) / 14) ** 0.6;
      if (strengths[stuff].energy > 3) shot("thud", 0.2 + hard * 0.4, { rate: vary(0.1) });
      for (const [name, loud, rate, wait = 0] of collapse[strengths[stuff].sound])
        shot(name, loud * (0.45 + hard * 0.55), { rate: rate * vary(0.12), wait });
    },
    /** A trunk of so many centimetres breaks, and its crown comes down. */
    snap(girth: number, speed: number) {
      const thick = clamp(girth / 20),
        hard = clamp(Math.abs(speed) / 14);
      shot("crack", 0.45 + 0.35 * thick + 0.15 * hard, { rate: vary(0.08) * (1.25 - 0.4 * thick) });
      shot("rustle", 0.4 + 0.3 * hard, { rate: vary(0.1), wait: 0.05 });
      shot("rustle", 0.35 + 0.3 * thick, { rate: vary(0.1) * 0.8, wait: 0.45 + 0.03 * girth });
    },
    /** Leaves brush along the car or shake above it. */
    rustle(hard: number) {
      const now = at.currentTime;
      if (now - lastRustle < 0.12) return;
      lastRustle = now;
      shot("rustle", 0.2 + 0.4 * clamp(hard), { rate: vary(0.15) });
    },
    /** Someone goes through the light around the zone: a soft swell, up on the way out and down on the way in. */
    pass(out: boolean) {
      if (over || (live && live.state !== "running")) return;
      const now = at.currentTime,
        g = gain(0, filter("lowpass", 1800, mix));
      g.gain.setTargetAtTime(0.055, now, 0.09);
      g.gain.setTargetAtTime(0, now + 0.32, 0.28);
      for (const tone of [220, 330, 495]) {
        const o = at.createOscillator();
        o.frequency.setValueAtTime(tone * (out ? 1 : 1.335), now);
        o.frequency.exponentialRampToValueAtTime(tone * (out ? 1.335 : 1), now + 0.6);
        o.connect(g);
        o.start(now);
        o.stop(now + 1.9);
        if (tone === 495) o.onended = () => g.disconnect();
      }
    },
    /** Someone opens a door of a car. */
    open: () => shot("door-open", 0.4),
    /** The engine goes off and the driver gets out, who shuts the door after so many seconds. The street goes on. */
    park(shut = 0.95) {
      if (!motor || over) return;
      const now = at.currentTime,
        loops = engine?.loops ?? [];
      for (const { source } of loops)
        source.playbackRate.setTargetAtTime(0.35, now, 0.25);
      motorbox.gain.cancelScheduledValues(now);
      set(motorbox.gain, 0, 0.13);
      for (const l of [...loops, ...Object.values(road!), horn!, ...(leak ? [leak] : [])]) end(l, 0.12);
      if (whine) still(whine);
      if (beeper) still(beeper);
      engine = road = horn = leak = motor = seat = whine = beeper = undefined;
      shot("door-open", 0.4, { wait: Math.min(0.3, shut * 0.1) });
      shot("door-close", 0.45, { wait: shut });
    },
    /** Holds everything still, or goes on. */
    pause(on: boolean) {
      paused = on;
      if (!on) return listen();
      set(out.gain, 0, 0.03);
      setTimeout(() => paused && !over && void live?.suspend(), 200);
    },
    /** Goes on after a key, a click or a tap, when the browser waited for one. */
    wake: listen,
    /** Whether the browser keeps it silent until the page is touched again. */
    get held() {
      return Boolean(live && !over && !paused && !isQuiet() && live.state !== "running" && performance.now() - begun > 700);
    },
    /** Ends everything and gives the sound card back. */
    stop() {
      if (over) return;
      over = true;
      forget();
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", hidden);
      for (const act of touches)
        window.removeEventListener(act, touched, { capture: true });
      set(out.gain, 0, 0.05);
      if (live) setTimeout(() => void live.close(), 300);
    },
  };
}
export type CarSound = ReturnType<typeof carSound>;
/** The same car before anyone has touched the page: browsers keep it silent until then. */
export const noSound = (): CarSound => ({
  loaded: Promise.resolve(),
  follow() {},
  around() {},
  honk() {},
  knock() {},
  clash() {},
  fell() {},
  struck() {},
  breaks() {},
  snap() {},
  rustle() {},
  pass() {},
  open() {},
  park() {},
  pause() {},
  wake() {},
  held: false,
  stop() {},
});
