import test from "node:test";
import assert from "node:assert/strict";
import { body, drive, driven } from "./app/villeray/driving/car.ts";
import { follower } from "./app/villeray/driving/follower.ts";
import { obstacles } from "./app/villeray/driving/obstacles.ts";
import { turnBetween } from "./app/villeray/driving/springs.ts";
import { drivenTown } from "./app/villeray/driving/town.ts";
import { overShoulder } from "./app/villeray/onfoot/over.ts";

const degrees = 180 / Math.PI;
const flat = Array(513 * 449).fill(0);
const frame = 1 / 60;

/** How the view of someone on foot moves against them, along a way that starts at x = 0. */
function walked({ walls = [], posts = [], cars = [], pace = 1.6, seconds = 12, z = 0, stick }) {
  const solid = obstacles();
  walls.forEach((w) => solid.wall(w));
  posts.forEach((p) => solid.post(p));
  const me = { x: 0, y: 0, z, heading: 0, pace };
  const camera = overShoulder(me, solid, () => 0, 0);
  const seen = [];
  for (let t = 0; t < seconds; t += frame) {
    // Whoever holds the stick aside runs to the side of what they see.
    if (stick !== undefined) me.heading = turnBetween(0, camera.way + stick);
    me.x += Math.cos(me.heading) * pace * frame;
    me.z -= Math.sin(me.heading) * pace * frame;
    const { eye } = camera.follow(frame, false, () => cars);
    seen.push({ eye: [eye[0] - me.x, eye[1], eye[2] - me.z], way: camera.way, at: [me.x, me.z] });
  }
  return seen.slice(30);
}
/** The fastest that an eye moves against the one it follows, in metres per second. */
const quickest = (seen) => Math.max(...seen.slice(1).map(({ eye }, k) => Math.hypot(...eye.map((v, j) => v - seen[k].eye[j])) / frame));

/** The same behind a car that drives straight on. */
function chased({ walls = [], posts = [], cars = [], pace = 9, seconds = 10 }) {
  const town = drivenTown({ walk: [], road: [], junction: [], heights: flat }, () => [], posts);
  walls.forEach((w) => town.solid.wall(w));
  const car = driven(body(0, 0, 0, 2.3, 0.9));
  car.vx = pace;
  const camera = follower(car, 1.45, town),
    seen = [];
  for (let t = 0; t < seconds; t += frame) {
    car.x += pace * frame;
    const { eye } = camera.follow(frame, [0, 0, 0], false, () => cars);
    seen.push({ eye: [eye[0] - car.x, eye[1], eye[2] - car.z] });
  }
  return seen.slice(60);
}

test("trunks and signs that the camera passes do not push it about", () => {
  // Right where the eye goes, on a sidewalk with a tree every six metres.
  const posts = [3, 9, 15, 21, 27, 33].map((x) => [x, 0.5, 0.18]);
  assert.ok(quickest(walked({ posts })) < 1.6, `${quickest(walked({ posts }))} m/s on foot`);
  const kerb = [15, 27, 39, 51, 63, 75].map((x) => [x, 0.45, 0.25]);
  assert.ok(quickest(chased({ posts: kerb })) < 1.6, `${quickest(chased({ posts: kerb }))} m/s behind a car`);
});

test("cars beside the way do not lift the camera", () => {
  const cars = [6, 13, 20, 27, 34, 41, 48].map((x) => [x, 1.9, 0, 2.6, 1, 2.4]);
  const high = (seen) => Math.max(...seen.map(({ eye }) => eye[1])) - Math.min(...seen.map(({ eye }) => eye[1]));
  assert.ok(high(walked({ cars })) < 0.1, `${high(walked({ cars }))} m on foot`);
  assert.ok(high(chased({ cars })) < 0.1, `${high(chased({ cars }))} m behind a car`);
});

test("the camera comes closer before a corner is in the way, not all at once", () => {
  // Round the corner of a house: the wall comes between the eye and the one who walks.
  const solid = obstacles();
  solid.outline([[0, 0.8], [20, 0.8], [20, 12], [0, 12]]);
  const me = { x: -3, y: 0, z: 0, heading: 0, pace: 1.6 };
  const camera = overShoulder(me, solid, () => 0, 0);
  const seen = [];
  for (let t = 0; t < 6; t += frame) {
    me.x += 1.6 * frame;
    // The thumb turns the view until it looks along the wall and away from it.
    camera.look(t > 2 && t < 5 ? -0.6 * frame : 0, 0);
    const { eye } = camera.follow(frame, false, () => []);
    seen.push({ eye: [eye[0] - me.x, eye[1], eye[2] - me.z] });
    assert.ok(!(eye[0] > 0.02 && eye[0] < 20 && eye[2] > 0.82), `inside the house at ${eye}`);
  }
  assert.ok(quickest(seen.slice(30)) < 9, `${quickest(seen.slice(30))} m/s`);
});

test("whoever runs to the side goes straight on, while the camera stays where it was turned", () => {
  for (const aside of [Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const seen = walked({ stick: aside, pace: 3.6, seconds: 6 });
    const turned = Math.max(...seen.map(({ way }) => Math.abs(turnBetween(seen[0].way, way)))) * degrees;
    assert.ok(turned < 3, `turned by ${turned} degrees`);
  }
});

test("behind someone who runs half to the side the camera comes round gently", () => {
  const seen = walked({ stick: 0.5, pace: 3.6, seconds: 6 });
  const rates = seen.slice(1).map(({ way }, k) => (Math.abs(turnBetween(seen[k].way, way)) / frame) * degrees);
  assert.ok(Math.max(...rates) > 3 && Math.max(...rates) < 20, `${Math.max(...rates)} degrees a second`);
});

test("the camera falls back once as a car gathers speed, and does not nod with every gear", () => {
  const town = drivenTown({ walk: [], road: [], junction: [], heights: flat }, () => [], []);
  const car = driven(body(0, 0, 0, 2.3, 0.9)),
    camera = follower(car, 1.45, town),
    far = [];
  for (let t = 0; t < 9; t += frame) {
    for (let k = 0; k < 2; k++) drive(car, { pedal: 1, wheel: 0, handbrake: false }, { grip: 1, drag: 0, slope: 0 }, frame / 2);
    far.push(car.x - camera.follow(frame, [0, 0, 0], false, () => []).eye[0]);
  }
  // How far it comes closer again on the way.
  let most = 0,
    nods = 0;
  for (const v of far) {
    most = Math.max(most, v);
    nods = Math.max(nods, most - v);
  }
  assert.ok(nods < 0.08, `${nods} m closer`);
  assert.ok(far.at(-1) > far[0] + 0.5);
});
