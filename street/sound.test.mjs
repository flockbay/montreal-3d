import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import test from "node:test";
import { engineLoops, turnsOf } from "./app/villeray/driving/engineLoops.ts";
import { heardFrom, nearestVoices } from "./app/villeray/driving/passing.ts";
import { nature } from "./app/villeray/driving/nature.ts";
import { sheet } from "./app/villeray/driving/soundSheet.ts";
import { voiceSheet } from "./app/villeray/bustle/voiceSheet.ts";
import { cricketRound, shiftOf } from "./app/villeray/driving/sounds.ts";

test("an engine keeps its pitch and its loudness from one recording to the next", () => {
  for (const motor of ["small", "van"]) {
    const { names, at } = engineLoops(motor);
    const turnsAt = names.map((n) => sheet.places[n][2]);
    for (let share = 0; share <= 1; share += 0.01)
      for (const load of [0, 0.2, 1]) {
        const turns = turnsOf(motor, share);
        const heard = at(turns, load);
        const power = heard.reduce((sum, { gain }) => sum + gain ** 2, 0);
        assert.ok(Math.abs(power - 1) < 1e-6, `${motor} ${turns} is as loud as one recording`);
        heard.forEach(({ gain, rate }, i) => {
          assert.ok(Math.abs(rate * turnsAt[i] - turns) < 1e-6);
          if (gain > 0.7) assert.ok(rate > 0.5 && rate < 1.8, `${names[i]} is not bent by ${rate}`);
        });
      }
  }
});

test("a pulling engine plays other recordings than one that is pushed", () => {
  const { names, at } = engineLoops("small");
  const heard = (load) =>
    at(4000, load).flatMap(({ gain }, i) => (gain > 0.01 ? [names[i].split("-")[1]] : []));
  assert.deepEqual([...new Set(heard(1))], ["on"]);
  assert.deepEqual([...new Set(heard(0))], ["off"]);
});

test("the sounds lie one after another and stay small", () => {
  let end = sheet.mark;
  for (const [name, [from, long]] of Object.entries(sheet.places)) {
    assert.ok(from > end + 0.05, `${name} keeps its distance`);
    end = from + long;
  }
  const size = ["webm", "m4a"].map((kind) => statSync(`public/sounds/street.${kind}`).size);
  for (const bytes of size) assert.ok(bytes < 900e3, `${bytes} bytes`);
  // Every one that the code asks for is there.
  const code = readFileSync("app/villeray/driving/sound.ts", "utf8");
  for (const [, name] of code.matchAll(/(?:loop|shot)\("([\w-]+)"/g))
    assert.ok(name in sheet.places, name);
  for (const motor of ["small", "van"]) assert.ok(`start-${motor}` in sheet.places);
  for (const step of [1, 2, 3, 4])
    for (const kind of ["step", "snowstep"]) assert.ok(`${kind}-${step}` in sheet.places);
});

test("the voices of those who are hit lie one after another and stay small", () => {
  let end = voiceSheet.mark;
  for (const [name, [from, long]] of Object.entries(voiceSheet.places)) {
    assert.ok(from > end + 0.05, `${name} keeps its distance`);
    end = from + long;
  }
  for (const kind of ["webm", "m4a"]) assert.ok(statSync(`public/sounds/people.${kind}`).size < 100e3);
  for (const [kind, count] of Object.entries({ man: 3, woman: 3, hey: 2, body: 2, bicycle: 2 }))
    for (let n = 1; n <= count; n++) assert.ok(`${kind}-${n}` in voiceSheet.places, `${kind}-${n}`);
});

test("the mark tells how far a decoder moved the sheet", () => {
  const data = new Float32Array(16000);
  data[Math.round((sheet.mark + 0.02) * 32000)] = 0.8;
  assert.ok(Math.abs(shiftOf(data, 32000) - 0.02) < 1e-4);
  assert.equal(shiftOf(new Float32Array(16000), 32000), 0);
});

test("a car to the right is heard on the right, higher when it comes and lower when it goes", () => {
  // Looking towards -z, the right is towards +x.
  const ear = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 };
  assert.ok(heardFrom(ear, { x: 10, z: 0 }).pan > 0.8);
  // Looking towards -x, it is towards -z.
  assert.ok(heardFrom({ ...ear, yaw: Math.PI / 2 }, { x: 0, z: -10 }).pan > 0.8);
  const coming = heardFrom(ear, { x: 20, z: 0, vx: -14, vz: 0 }),
    going = heardFrom(ear, { x: 20, z: 0, vx: 14, vz: 0 });
  assert.ok(coming.doppler > 1.03 && going.doppler < 0.97);
  assert.ok(heardFrom(ear, { x: 5, z: 0 }).gain > 5 * heardFrom(ear, { x: 40, z: 0 }).gain);
  assert.equal(heardFrom(ear, { x: 0, z: 0 }).doppler, 1);
});

test("the nearest cars have the voices, and keep them", () => {
  const assign = nearestVoices(2);
  const ear = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 };
  const car = (id, x) => ({ id, x, z: 0, vx: 0, vz: 0, van: false });
  const ids = (all) => assign(ear, all).map((p) => p?.id);
  assert.deepEqual(ids([car(1, 10), car(2, 20), car(3, 30)]), [1, 2]);
  // A little nearer is not enough to take someone's voice.
  assert.deepEqual(ids([car(1, 10), car(2, 20), car(3, 18)]), [1, 2]);
  assert.deepEqual(ids([car(1, 10), car(2, 20), car(3, 9)]), [1, 3]);
  assert.deepEqual(ids([car(3, 9), car(1, 200)]), [undefined, 3]);
});

test("birds sing by day and crickets on a summer night", () => {
  assert.deepEqual(nature("summer", 0), { birds: 0.5, chirps: 1, hush: 0, crickets: 0 });
  assert.deepEqual(nature("summer", 1), { birds: 0, chirps: 0, hush: 0, crickets: 1 });
  for (const season of ["spring", "autumn", "winter"]) {
    const { birds, chirps, crickets } = nature(season, 1);
    assert.deepEqual([birds, chirps, crickets], [0, 0, 0], season);
  }
  assert.equal(nature("winter", 0).hush, nature("winter", 1).hush);
});

test("the crickets are small and their page is on the list of licences", () => {
  for (const kind of ["webm", "m4a"])
    assert.ok(statSync(`public/sounds/crickets.${kind}`).size < 110e3);
  assert.ok(cricketRound[0] + cricketRound[1] < 12.5, "they end before the file does");
  assert.match(readFileSync("public/licenses.txt", "utf8"), /freesound\.org\/s\/479041\//);
});
