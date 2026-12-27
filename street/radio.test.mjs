import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import test from "node:test";
import { dial } from "./app/villeray/driving/radio/dial.ts";
import { heedKnob, notches, onRadio, radio, turnRadio } from "./app/villeray/driving/radio/knob.ts";
import { receiver } from "./app/villeray/driving/radio/receiver.ts";
import { songOf } from "./app/villeray/driving/radio/song.ts";
import { anotherStation, levelOf, stations } from "./app/villeray/driving/radio/stations.ts";

/** Time that only passes when told to. */
function clock() {
  let now = 0,
    waits = [];
  return {
    now: () => now,
    later(what, wait) {
      const one = { what, at: now + wait };
      waits.push(one);
      return () => void (waits = waits.filter((w) => w !== one));
    },
    async pass(time) {
      const end = now + time;
      for (;;) {
        await new Promise(setImmediate);
        const next = waits.filter((w) => w.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        waits = waits.filter((w) => w !== next);
        now = next.at;
        next.what();
      }
      now = end;
      await new Promise(setImmediate);
    },
  };
}
function hands(start) {
  const time = clock(),
    tuned = [];
  const it = dial({ count: 5, start, tune: (n) => tuned.push(n), changed() {}, ...time });
  return { it, tuned, time };
}

test("holding opens the row, stepping goes round it and letting go tunes", async () => {
  const { it, tuned, time } = hands({ at: 3, on: false });
  it.hold();
  assert.equal(it.open, false, "not before it is held a moment");
  await time.pass(300);
  assert.ok(it.open);
  it.step(1);
  it.step(1);
  assert.equal(it.at, 0, "round the end");
  it.step(-1);
  assert.equal(it.at, 4);
  assert.deepEqual(tuned, []);
  it.letGo();
  assert.ok(!it.open);
  assert.deepEqual(tuned, [4]);
  assert.ok(it.on);
});

test("opening the row only to look changes nothing", async () => {
  for (const on of [true, false]) {
    const { it, tuned, time } = hands({ at: 2, on });
    it.hold();
    await time.pass(2000);
    it.letGo();
    assert.deepEqual(tuned, []);
    assert.equal(it.on, on);
  }
});

test("a station that is rested on is heard before letting go, and once", async () => {
  const { it, tuned, time } = hands({ at: 0, on: true });
  it.hold();
  await time.pass(300);
  it.step(1);
  await time.pass(300);
  it.step(1);
  await time.pass(2000);
  assert.deepEqual(tuned, [2], "none of those passed on the way");
  it.letGo();
  assert.deepEqual(tuned, [2]);
});

test("one tap shows what plays, two switch the radio off and on again", async () => {
  const { it, tuned, time } = hands({ at: 1, on: true });
  const tap = async () => {
    it.hold();
    await time.pass(60);
    it.letGo();
    await time.pass(60);
  };
  await tap();
  assert.deepEqual(tuned, []);
  assert.ok(it.told, "the name is shown");
  await tap();
  assert.deepEqual(tuned, [undefined]);
  assert.ok(!it.on && !it.open);
  await time.pass(1000);
  await tap();
  await tap();
  assert.deepEqual(tuned, [undefined, 1]);
  await time.pass(1000);
  assert.ok(!it.open);
});

test("the switch works while the row is open, and stays as it was put", async () => {
  const { it, tuned, time } = hands({ at: 1, on: true });
  it.hold();
  await time.pass(300);
  it.step(1);
  it.flip();
  assert.deepEqual(tuned, [undefined]);
  await time.pass(2000);
  it.letGo();
  assert.deepEqual(tuned, [undefined], "still off");
  assert.equal(it.at, 2);
});

test("a finger opens the row, which closes after a choice or when left alone", async () => {
  const { it, tuned, time } = hands({ at: 0, on: false });
  it.show();
  assert.ok(it.open);
  it.choose(4);
  assert.deepEqual(tuned, [4]);
  assert.equal(it.place, -1, "the short way round");
  assert.ok(it.open);
  await time.pass(4000);
  assert.ok(!it.open);
  it.show();
  await time.pass(20000);
  assert.ok(!it.open);
  it.show();
  it.show();
  assert.ok(!it.open, "the same button closes it");
  assert.deepEqual(tuned, [4]);
});

test("a choice is named once the row is gone, and only looking is not", async () => {
  const rested = hands({ at: 0, on: true });
  rested.it.hold();
  await rested.time.pass(300);
  rested.it.step(1);
  await rested.time.pass(5000);
  rested.it.letGo();
  assert.ok(rested.it.told, "after a rest on it");
  const chosen = hands({ at: 0, on: true });
  chosen.it.show();
  chosen.it.choose(2);
  await chosen.time.pass(2700);
  assert.ok(!chosen.it.open && chosen.it.told, "after a tap on it");
  const looked = hands({ at: 0, on: true });
  looked.it.hold();
  await looked.time.pass(300);
  looked.it.letGo();
  assert.ok(!looked.it.told);
});

test("closing without a choice forgets the steps", async () => {
  const { it, tuned, time } = hands({ at: 1, on: true });
  it.hold();
  await time.pass(300);
  it.step(1);
  it.close();
  await time.pass(3000);
  it.letGo();
  assert.deepEqual(tuned, []);
  assert.equal(it.at, 1);
});

test("the knob fetches the radio at its first turn, which is not lost", () => {
  let called = 0;
  const heard = [];
  onRadio(() => called++);
  turnRadio("letGo");
  turnRadio("close");
  assert.equal(called, 0, "nothing is fetched for a radio nobody asked for");
  turnRadio("hold");
  turnRadio("letGo");
  assert.ok(called > 0);
  const leave = heedKnob((turn) => heard.push(turn));
  turnRadio("next");
  assert.deepEqual(heard, ["hold", "letGo", "next"]);
  radio.open = true;
  leave();
  assert.ok(!radio.open);
});

test("a stick pushed aside is one step, and the next needs it back", () => {
  const turned = notches();
  assert.deepEqual(
    [0.2, 0.7, 1, 0.5, 0.1, -0.4, -0.9, 0].map(turned),
    [undefined, "next", undefined, undefined, undefined, undefined, "previous", undefined],
  );
});

/** Stands in for an audio element: `behave` says what a stream does. */
function set(behave, { active = true, steady = false } = {}) {
  const time = clock(),
    heard = [],
    asked = [],
    hears = {};
  const element = {
    volume: 1,
    muted: false,
    paused: true,
    src: "",
    addEventListener: (name, tell) => (hears[name] = tell),
    removeAttribute() {
      element.src = "";
    },
    load() {},
    pause() {
      element.paused = true;
    },
    async play() {
      asked.push(element.src);
      element.paused = false;
      const how = behave(element.src, asked.length);
      if (how === "refused") throw Object.assign(new Error(), { name: "NotAllowedError" });
      if (how === "plays") time.later(() => hears.playing(), 200);
      if (how === "fails") time.later(() => hears.error(), 200);
    },
  };
  if (steady) Object.defineProperty(element, "volume", { get: () => 1, set() {} });
  const noise = { on: 0, off: 0 };
  const it = receiver({
    element,
    noise: { start: () => noise.on++, stop: () => noise.off++, wake() {}, end() {} },
    active: () => active,
    changed: () => heard.push(it?.state),
    ...time,
  });
  return { it, element, time, asked, noise, hears, activate: () => (active = true) };
}
const [one, two] = [
  { id: "one", streams: ["a", "b"], loudness: -17 },
  { id: "two", streams: ["c"], loudness: -7 },
];

test("a station fades in after the noise, and as loud as the others", async () => {
  const { it, element, time, noise } = set(() => "plays");
  it.tune(one);
  assert.equal(it.state, "tuning");
  assert.equal(noise.on, 1);
  await time.pass(1500);
  assert.equal(it.state, "playing");
  assert.ok(noise.off >= 1);
  const loud = element.volume;
  it.tune(two);
  await time.pass(1500);
  assert.ok(Math.abs(element.volume / loud - 10 ** -0.5) < 0.01);
  it.tune(undefined);
  await time.pass(1500);
  assert.equal(it.state, "off");
  assert.ok(element.paused && !element.src, "nothing is fetched any more");
});

test("every car has its radio on another station, which plays only if the radio is on", async () => {
  const last = stations.findIndex(({ id }) => id === "ckoi"),
    seen = new Set();
  for (let i = 0; i < 400; i++) seen.add(anotherStation(last, () => i / 400));
  assert.ok(!seen.has(last));
  assert.equal(seen.size, stations.length - 1);
  const heard = hands({ at: 1, on: true });
  heard.it.leftOn(4);
  assert.deepEqual([heard.tuned, heard.it.at, heard.it.told], [[4], 4, true]);
  const off = hands({ at: 1, on: false });
  off.it.leftOn(4);
  assert.deepEqual([off.tuned, off.it.at, off.it.told], [[], 4, false]);
});

test("a stream that fails gives way to the next, and a dead station has no signal", async () => {
  const { it, time, asked } = set((src) => (src === "b" ? "plays" : "fails"));
  it.tune(one);
  await time.pass(2000);
  assert.deepEqual(asked, ["a", "b"]);
  assert.equal(it.state, "playing");
  it.tune(two);
  await time.pass(3000);
  assert.equal(it.state, "silent");
  await time.pass(31000);
  assert.ok(asked.length > 4, "it is tried again later");
});

test("a short rest does not leave the station silent", async () => {
  const { it, element, time } = set(() => "plays");
  it.tune(one);
  await time.pass(1500);
  const loud = element.volume;
  it.rest(true);
  await time.pass(60);
  it.rest(false);
  await time.pass(9000);
  assert.ok(!element.paused && element.src);
  assert.equal(element.volume, loud);
});

test("a rest in the midst of a fade ends in silence", async () => {
  for (let wait = 510; wait < 960; wait += 30) {
    const { it, element, time } = set(() => "plays");
    let volume = element.volume;
    Object.defineProperty(element, "volume", {
      get: () => volume,
      set(to) {
        assert.ok(to >= 0 && to <= 1, `a browser refuses a volume of ${to}`);
        volume = to;
      },
    });
    it.tune(one);
    await time.pass(wait);
    it.rest(true);
    await time.pass(1000);
    assert.ok(element.paused, `after ${wait} ms`);
  }
});

test("a stream that never answers has no signal either", async () => {
  const { it, element, time } = set(() => "hangs");
  it.tune(two);
  await time.pass(25000);
  assert.equal(it.state, "silent");
  assert.ok(!element.src);
});

test("a stream that dries up is fetched anew", async () => {
  const { it, time, asked, hears } = set(() => "plays");
  it.tune(two);
  await time.pass(1000);
  hears.waiting();
  await time.pass(12000);
  assert.equal(asked.length, 2);
  assert.equal(it.state, "playing");
});

test("nothing is asked for before the page was touched", async () => {
  const { it, time, asked, activate } = set(() => "plays", { active: false });
  it.tune(one);
  await time.pass(5000);
  assert.deepEqual(asked, []);
  assert.equal(it.state, "blocked");
  activate();
  it.wake();
  await time.pass(1000);
  assert.equal(it.state, "playing");
});

test("a pause is silent, and a long one fetches nothing", async () => {
  const { it, element, time, asked } = set(() => "plays");
  it.tune(one);
  await time.pass(1000);
  it.rest(true);
  await time.pass(1000);
  assert.ok(element.paused && element.src);
  it.rest(false);
  await time.pass(1000);
  assert.ok(!element.paused && element.volume > 0.1);
  it.rest(true);
  await time.pass(10000);
  assert.ok(!element.src);
  it.tune(two);
  await time.pass(1000);
  assert.ok(!asked.includes("c"), "a station chosen meanwhile waits");
  it.rest(false);
  await time.pass(1000);
  assert.equal(asked.at(-1), "c");
  assert.equal(it.state, "playing");
});

test("a player whose volume cannot be set is silent by its switch", async () => {
  const { it, element, time } = set(() => "plays", { steady: true });
  it.tune(one);
  assert.ok(element.muted);
  await time.pass(1000);
  assert.ok(!element.muted);
});

test("stations lie in the order of the dial, with a logo and safe streams", () => {
  const onDial = stations.map(({ frequency, band }) => (band === "AM" ? 1000 : 0) + frequency);
  assert.deepEqual(onDial, onDial.toSorted((a, b) => a - b));
  assert.equal(new Set(stations.map(({ id }) => id)).size, stations.length);
  const licences = readFileSync("public/licenses.txt", "utf8");
  for (const { id, name, streams, loudness } of stations) {
    const logo = `public/radio/${id}.webp`;
    assert.ok(existsSync(logo) && statSync(logo).size < 16e3, logo);
    assert.ok(streams.length && streams.every((s) => new URL(s).protocol === "https:"), id);
    assert.ok(levelOf({ loudness }) > 0.05 && levelOf({ loudness }) <= 1);
    assert.ok(licences.includes(name), `${name} is credited`);
  }
});

const told = (start, long, title, artist) =>
  `<nowplaying-info-list><nowplaying-info><property name="cue_time_duration"><![CDATA[${long}]]></property>` +
  `<property name="cue_time_start"><![CDATA[${start}]]></property><property name="cue_title"><![CDATA[${title}]]></property>` +
  `<property name="track_artist_name"><![CDATA[${artist}]]></property></nowplaying-info></nowplaying-info-list>`;

test("the song is told while it lasts, whether its length is in seconds or milliseconds", () => {
  const start = 1798237965618;
  for (const long of [236, 236100]) {
    const said = told(start, long, "C'est noël", "Paul &amp; Paul");
    assert.deepEqual(songOf(said, start + 60e3), { title: "C'est noël", artist: "Paul & Paul" });
    assert.equal(songOf(said, start + 400e3), undefined);
  }
  assert.equal(songOf("<nowplaying-info-list></nowplaying-info-list>", start), undefined);
  assert.equal(songOf(told(start, 200, "", ""), start), undefined);
});
