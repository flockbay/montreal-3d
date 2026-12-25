/** What a driver hears, made on the spot: the engine, the tyres, knocks and the horn. */
export function carSound() {
  const at = new AudioContext();
  const all = at.createGain();
  all.gain.value = 0.55;
  all.connect(at.destination);
  const gain = (value: number, to: AudioNode = all) => {
    const g = at.createGain();
    g.gain.value = value;
    g.connect(to);
    return g;
  };
  const filter = (
    type: BiquadFilterType,
    frequency: number,
    to: AudioNode,
    q = 1,
  ) => {
    const f = at.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.Q.value = q;
    f.connect(to);
    return f;
  };
  const tone = (type: OscillatorType, frequency: number, to: AudioNode) => {
    const o = at.createOscillator();
    o.type = type;
    o.frequency.value = frequency;
    o.connect(to);
    o.start();
    return o;
  };
  const noise = at.createBuffer(1, at.sampleRate, at.sampleRate);
  const grains = noise.getChannelData(0);
  for (let i = 0; i < grains.length; i++) grains[i] = Math.random() * 2 - 1;
  const hiss = (to: AudioNode) => {
    const s = at.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    s.connect(to);
    s.start();
  };

  const motor = gain(0),
    muffler = filter("lowpass", 300, motor, 0.8);
  const firing = [
    tone("sawtooth", 40, gain(0.5, muffler)),
    tone("square", 20, gain(0.3, muffler)),
    tone("triangle", 80, gain(0.35, muffler)),
  ];
  const road = gain(0);
  hiss(filter("lowpass", 420, road));
  const squeal = gain(0);
  hiss(filter("bandpass", 1150, squeal, 5));
  const horn = gain(0),
    bell = filter("lowpass", 1900, horn);
  for (const f of [415, 523]) tone("sawtooth", f, gain(0.4, bell));
  const set = (p: AudioParam, value: number, slow = 0.06) =>
    p.setTargetAtTime(value, at.currentTime, slow);

  const hidden = () =>
    void (document.visibilityState === "hidden" ? at.suspend() : at.resume());
  document.addEventListener("visibilitychange", hidden);
  void at.resume();
  return {
    /** Follows the car: speed in metres per second, throttle from 0 to 1, slide of the tyres. */
    follow(
      pace: number,
      throttle: number,
      slide: number,
      honking: boolean,
      soft: boolean,
    ) {
      const speed = Math.abs(pace);
      // Each gear takes the engine up again.
      const gears = [0, 6, 12, 19, 27, 60];
      const gear = gears.findIndex((top, i) => i && speed < top);
      const share = (speed - gears[gear - 1]) / (gears[gear] - gears[gear - 1]);
      const turns = 26 + (gear > 1 ? 24 : 0) + share * (gear > 1 ? 50 : 74);
      set(firing[0].frequency, turns);
      set(firing[1].frequency, turns / 2);
      set(firing[2].frequency, turns * 2.01);
      set(muffler.frequency, 170 + turns * 3 + throttle * 420);
      set(motor.gain, 0.1 + throttle * 0.16 + Math.min(0.06, speed * 0.003));
      set(road.gain, Math.min(0.2, speed * 0.006));
      set(
        squeal.gain,
        soft ? 0 : Math.min(0.22, Math.max(0, slide - 1.6) * 0.05),
      );
      set(horn.gain, honking ? 0.2 : 0, 0.015);
    },
    /** Someone else leans on the horn, so many metres away. */
    honk(away: number) {
      const loud = 0.16 / (1 + away / 9);
      const now = at.currentTime,
        long = 0.25 + Math.random() * 0.7;
      const theirs = gain(0);
      theirs.gain.setTargetAtTime(loud, now, 0.012);
      theirs.gain.setTargetAtTime(0, now + long, 0.03);
      const mouth = filter("lowpass", 1500, theirs);
      const low = 340 + Math.random() * 130;
      for (const f of [low, low * 1.26]) {
        const o = tone("sawtooth", f, gain(0.4, mouth));
        o.stop(now + long + 0.3);
      }
    },
    /** Two things met at this many metres per second. */
    knock(speed: number) {
      if (speed < 0.8) return;
      const loud = Math.min(1, speed / 11),
        now = at.currentTime;
      const s = at.createBufferSource();
      s.buffer = noise;
      const thud = gain(0),
        body = filter("lowpass", 260 + loud * 2300, thud);
      s.connect(body);
      thud.gain.setValueAtTime(loud * 0.9, now);
      thud.gain.exponentialRampToValueAtTime(0.001, now + 0.12 + loud * 0.4);
      s.start(now, Math.random() * 0.5, 0.6);
      const dent = at.createOscillator(),
        ring = gain(0);
      dent.type = "triangle";
      dent.frequency.setValueAtTime(130 + loud * 60, now);
      dent.frequency.exponentialRampToValueAtTime(45, now + 0.18);
      ring.gain.setValueAtTime(loud * 0.7, now);
      ring.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      dent.connect(ring);
      dent.start(now);
      dent.stop(now + 0.3);
    },
    /** Phones only let a sound start as the finger leaves the glass. */
    wake() {
      if (at.state === "suspended" && document.visibilityState !== "hidden") void at.resume();
    },
    stop() {
      document.removeEventListener("visibilitychange", hidden);
      set(all.gain, 0, 0.05);
      setTimeout(() => void at.close(), 300);
    },
  };
}
export type CarSound = ReturnType<typeof carSound>;
/** The same car before anyone has touched the page: browsers keep it silent until then. */
export const noSound = (): CarSound => ({ follow() {}, honk() {}, knock() {}, wake() {}, stop() {} });
