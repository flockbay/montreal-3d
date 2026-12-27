import test from "node:test";
import assert from "node:assert/strict";
import {
  curved,
  makeOf,
  motorsOf,
  pads,
  rumble,
  shakeOf,
  stick,
  strolled,
} from "./app/villeray/driving/pad.ts";

const names = {
  chrome:
    "DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)",
  safari: "DualSense Wireless Controller Extended Gamepad",
  firefox: "054c-0ce6-DualSense Wireless Controller",
  xbox: "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)",
};
const pad = (id, { mapping = "standard", index = 0, down = {}, axes } = {}) => ({
  id,
  index,
  mapping,
  connected: true,
  axes: axes ?? [0, 0, 0, 0],
  buttons: Array.from({ length: 18 }, (_, n) => {
    const value = Number(down[n] ?? 0);
    return { value, pressed: value > 0.1, touched: value > 0 };
  }),
});

test("each browser's name tells which signs the buttons carry", () => {
  for (const id of [names.chrome, names.safari, names.firefox])
    assert.equal(makeOf(id), "playstation", id);
  assert.equal(makeOf(names.xbox), "xbox");
  assert.equal(makeOf("Xbox 360 Controller (XInput STANDARD GAMEPAD)"), "xbox");
});

test("a stick has slack in the middle, reaches its end and steers finely", () => {
  assert.deepEqual(stick(0.08, -0.07), [0, 0]);
  assert.ok(Math.abs(stick(1, 0)[0] - 1) < 1e-9);
  assert.ok(Math.abs(Math.hypot(...stick(0.75, 0.75)) - 1) < 1e-9);
  assert.ok(stick(0.14, 0)[0] < 0.02, "no jump beyond the slack");
  assert.ok(curved(0.3) < 0.2 && curved(-0.3) > -0.2);
  assert.equal(curved(-1), -1);
});

test("triggers are analog, buttons do what they should", () => {
  const now = pad(names.chrome, { down: { 7: 0.5, 6: 0.2, 1: 1, 10: 1 } });
  const hands = pads(() => [null, now]).read();
  assert.ok(Math.abs(hands.gas - 0.5) < 0.05);
  assert.ok(hands.brake > 0.1 && hands.brake < 0.25);
  assert.ok(hands.handbrake && hands.horn && !hands.behind);
});

test("a press counts once, and again after the button was let go", () => {
  let down = { 3: 1 };
  const it = pads(() => [pad(names.xbox, { down })]);
  assert.deepEqual(it.read().presses, ["door"]);
  assert.deepEqual(it.read().presses, []);
  down = {};
  it.read();
  down = { 3: 1, 5: 1 };
  assert.deepEqual(it.read().presses, ["door", "view"]);
  down = { 14: 1 };
  assert.deepEqual(it.read().presses, ["less"]);
});

test("the cross of arrows walks and holds the radio, but does not steer", () => {
  const now = pad(names.xbox, { down: { 14: 1, 4: 1 } });
  const hands = pads(() => [now]).read();
  assert.deepEqual(hands.left, [0, 0]);
  assert.deepEqual(hands.cross, [-1, 0]);
  assert.deepEqual(strolled(hands), [-1, 0]);
  assert.deepEqual(hands.presses, ["back", "less"]);
  assert.deepEqual(strolled({ left: [0.5, 0], cross: [-1, 0] }), [0.5, 0]);
});

test("the button in the middle of a bare DualSense is no arrow", () => {
  const down = { 12: 1 };
  const it = pads(() => [pad(names.firefox, { mapping: "", down })]);
  assert.deepEqual(it.read().presses, []);
});

test("the touchpad opens the map, however the browser counts it, and so does the view button of an Xbox", () => {
  const read = (id, button, mapping) => pads(() => [pad(id, { mapping, down: { [button]: 1 } })]).read().presses;
  assert.deepEqual(read(names.chrome ?? "DualSense", 17), ["map"]);
  assert.deepEqual(read(names.firefox, 13, ""), ["map"]);
  assert.deepEqual(read("Xbox Wireless Controller", 8), ["map"]);
});

test("a DualSense without a standard layout is read the way its cable tells it", () => {
  const axes = [0, 0, 0.9, 0, 0, -0.8, 0, 0, 0, 1.28];
  let down = {};
  const it = pads(() => [pad(names.firefox, { mapping: "", down, axes })]);
  assert.equal(it.read().gas, 0, "a trigger that never moved is not half pulled");
  down = { 7: 1, 1: 1 };
  axes[4] = 1;
  const hands = it.read();
  assert.equal(hands.gas, 1);
  assert.equal(hands.brake, 0);
  assert.ok(hands.handbrake, "cross is its second button");
  assert.ok(hands.right[0] > 0.5 && hands.right[1] < -0.5);
  assert.ok(hands.presses.includes("cross"));
});

test("the controller touched last is the one that drives, and leaving is clean", () => {
  let list = [pad(names.xbox), pad(names.safari, { index: 1, down: { 7: 1 } })];
  const it = pads(() => list);
  assert.equal(it.read().make, "playstation");
  list = [pad(names.xbox), null];
  assert.equal(it.read().gas, 0);
  assert.equal(it.chosen, 0);
  list = [null, null];
  assert.equal(it.read(), undefined);
  assert.equal(it.chosen, undefined);
});

const calm = {
  turns: 850,
  pace: 0,
  slip: { front: 0, rear: 0 },
  surface: "road",
  knock: 0,
  kerb: 0,
};
test("hands feel slides, kerbs and crashes, not an idling engine or a smooth road", () => {
  assert.equal(shakeOf(calm), undefined);
  assert.equal(shakeOf({ ...calm, pace: 25, turns: 5000 }), undefined);
  const slide = shakeOf({ ...calm, slip: { front: 0, rear: 6 } });
  const crash = shakeOf({ ...calm, knock: 12 });
  assert.ok(slide.weak > 0.1 && slide.weak < crash.weak);
  assert.ok(crash.strong > 0.8);
  assert.ok(shakeOf({ ...calm, kerb: 0.8 }).weak > 0.2);
});

test("a crash is not cut short by the slide that follows", () => {
  let time = 0;
  const played = [];
  const it = rumble(
    () => ({
      playEffect: (kind, how) => {
        played.push([kind, how.strongMagnitude]);
        return Promise.reject(new Error("hidden"));
      },
    }),
    () => time,
  );
  it.shake({ strong: 1, weak: 0.7, length: 300 });
  time = 50;
  it.shake({ strong: 0.1, weak: 0.3, length: 130 });
  assert.equal(played.length, 1);
  time = 310;
  it.shake({ strong: 0.1, weak: 0.3, length: 130 });
  time = 340;
  it.shake({ strong: 0.1, weak: 0.3, length: 130 });
  assert.equal(played.length, 2);
  assert.equal(played[0][0], "dual-rumble");
});

test("motors go by another name in Firefox, and are missing on an iPhone", () => {
  const pulses = [];
  const old = { hapticActuators: [{ pulse: async (...a) => pulses.push(a) }] };
  rumble(() => motorsOf(old)).shake({ strong: 0.2, weak: 0.6, length: 100 });
  assert.deepEqual(pulses, [[0.6, 100]]);
  const none = rumble(() => motorsOf({}));
  none.shake({ strong: 1, weak: 1, length: 10 });
  none.stop();
});

test("on foot square jumps once and cross sprints for as long as it is held", () => {
  let now = pad(names.chrome, { down: { 0: 1, 2: 1 } });
  const all = pads(() => [now]);
  const first = all.read();
  assert.ok(first.sprint && first.presses.includes("jump"));
  const second = all.read();
  assert.ok(second.sprint && !second.presses.includes("jump"));
  now = pad(names.chrome);
  assert.equal(all.read().sprint, false);
});
