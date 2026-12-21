import test from "node:test";
import { existsSync, readFileSync } from "node:fs";

const hasStudy = existsSync(
  new URL("../runs/assemblies/study-hashes.json", import.meta.url),
);
import assert from "node:assert/strict";
import { flightMesh, study } from "./entrance-study.mjs";

test("steps turn toward street, span the open landing and descend to grade", () => {
  for (const side of [-1, 1]) {
    const mesh = flightMesh([side, 3, 4, 1, 1.2, 0.35, 0.8, 4.3]);
    assert.equal(mesh[0][0][1], 4);
    assert.equal(mesh[0][0][0], 3);
    assert.equal(mesh[0][1][0], 3);
    assert.ok(Math.abs(mesh[0][1][2] - mesh[0][0][2] - 1) < 1e-6);
    assert.ok(Math.abs(mesh.at(-1)[1][2] - 4.3) < 1e-6);
    assert.ok(mesh.at(-1)[0][1] === 0);
    assert.ok((mesh.at(-1)[0][0] - 3) * side > 1);
    for (const pair of mesh)
      assert.ok(
        Math.abs(Math.hypot(...pair[0].map((v, i) => v - pair[1][i])) - 1) <
          1e-6,
      );
  }
});
test("rejects inverted inner stringers and incomplete turns", () => {
  assert.throws(() => flightMesh([-1, 3, 4, 1, 0.4, 0.4, 0.8, 4]));
  assert.throws(() => flightMesh([1, 3, 4, 1, 1.2, 0.4, 0.8, 1.5]));
});
test(
  "study preserves the 193 faces and all accepted top joints after layout",
  { skip: !hasStudy },
  () => {
    const data = study();
    assert.equal(data.length, 193);
    const fitted = data.filter((d) => d.models[2].flight);
    assert.ok(fitted.length > 0);
    for (const r of fitted) {
      const m = r.models[2];
      assert.equal(m.joint, true);
      assert.ok(
        m.boxes.every(
          (b) =>
            b.slice(0, 6).every(Number.isFinite) &&
            b.slice(3, 6).every((x) => x > 0),
        ),
      );
    }
  },
);

import { furnish } from "./app/villeray/elevation.ts";
test("landing side facing stairs stays clear while the other end is guarded", () => {
  const boxes = [];
  furnish(
    (...args) => boxes.push(args),
    [
      { kind: "balcony", w: 3, y: 4.5, h: 1, u: 0, accessSide: 1, depth: 1.73 },
      { kind: "door", w: 1, y: 5, h: 2, u: 0 },
    ],
    7,
    8,
    5,
    2,
    () => 0,
  );
  const rail = boxes.filter(([u, y, v, w, h, d]) => y > 4 && y < 5.1 && d > 1);
  assert.equal(rail.length, 2);
  assert.ok(rail.every((b) => b[0] === -1.5));
  assert.ok(boxes.some((b) => b[5] === 1.73));
});
test(
  "offline comparison includes only approved façades and no remote scripts",
  { skip: !hasStudy },
  async () => {
    const { page } = await import("./entrance-study.mjs");
    const markup = page(study());
    assert.ok(!markup.includes("ENTRANCE_ROWS"));
    assert.ok(
      markup.includes("three.js authors") && markup.includes("The MIT License"),
    );
    assert.ok(markup.includes("data:image/jpeg;base64,"));
    assert.ok(!markup.includes("script src="));
    assert.ok(!markup.includes("runs/blocks"));
  },
);

const rails = existsSync(
  new URL("../runs/assemblies/rails/photos.json", import.meta.url),
);
test(
  "whole-block stairs touch the slab, preserve the previous four and exclude marked absences",
  { skip: !rails },
  () => {
    const rows = study(true);
    assert.equal(rows.length, 193);
    const added = rows.filter((r) => r.models[2].flight && !r.models[1].flight);
    assert.ok(added.some((r) => r.models[2].shape === "landing"));
    assert.ok(added.some((r) => r.models[2].shape === "curve"));
    assert.equal(rows.filter((r) => r.models[1].flight).length, 4);
    for (const { models, width } of rows) {
      const m = models[2];
      if (models[1].flight) assert.deepEqual(models[1].flight, m.flight);
      if (!m.flight) continue;
      assert.equal(m.joint, true);
      assert.ok(
        m.flight
          .flat()
          .every(([x, y, z]) => x >= 0 && x <= width && y >= 0 && z >= 0),
      );
      const deck = m.panels.find((p) => p.accessSide);
      assert.ok(deck);
      assert.ok(
        m.panels.some(
          (p) =>
            p.kind === "door" &&
            Math.abs(p.y - p.h / 2 - m.flight[0][0][1]) < 0.001 &&
            Math.abs(deck.u - p.u) + p.w / 2 < deck.w / 2,
        ),
      );
    }
  },
);
test(
  "rail study shows the photographed side, before and after, with a separate overlay",
  { skip: !rails },
  async () => {
    const { page } = await import("./entrance-study.mjs");
    const markup = page(study(true), true);
    for (const name of ["Before", "After", "Next photo", "Trace"])
      assert.ok(markup.includes(name), name);
    assert.ok(!markup.includes("runs/blocks"));
  },
);

test(
  "default framing keeps stair feet inside the mobile viewport",
  { skip: rails === false },
  async () => {
    const { fitDistance } = await import("./entrance-study.mjs");
    for (const r of study(true)) {
      const m = r.models[2];
      if (!m.flight) continue;
      for (const aspect of [0.86, 1.61]) {
        const d = fitDistance(r, aspect, -0.29, 0.09);
        for (const [x, y, z] of m.flight.at(-1)) {
          const horizontal =
            (x - r.width / 2) * Math.sin(-0.29) + (z - 0.75) * Math.cos(-0.29);
          const front =
            horizontal * Math.cos(0.09) +
            (y - r.height * 0.48) * Math.sin(0.09);
          const vertical =
            (y - r.height * 0.48) * Math.cos(0.09) -
            horizontal * Math.sin(0.09);
          assert.ok(
            Math.abs(vertical) <
              0.97 * (d - front) * Math.tan((31 * Math.PI) / 360),
          );
        }
      }
    }
  },
);
const hasLandings = existsSync(
  new URL("../runs/assemblies/landings/model.json", import.meta.url),
);
test(
  "shared entrances keep all their thresholds and untouched street geometry",
  { skip: !hasLandings },
  () => {
    const rows = study(true, true);
    const original = study(true);
    const changed = rows.filter((r) => r.models[2].shared);
    assert.equal(changed.length, 8);
    assert.ok(changed.some((r) => r.models[2].shared.doors.length >= 2));
    for (const [i, r] of rows.entries()) {
      const m = r.models[2];
      assert.deepEqual(r.models[1], original[i].models[2]);
      if (!m.shared) {
        assert.deepEqual(m, r.models[1]);
        continue;
      }
      const [mid, height, size, depth] = m.shared.deck;
      const doors = m.panels.filter(
        (p) =>
          p.kind === "door" &&
          Math.abs(p.y - p.h / 2 - height) < 0.001 &&
          Math.abs(r.width / 2 - p.u - mid) + p.w / 2 < size / 2,
      );
      assert.equal(doors.length, m.shared.doors.length, r.name);
      const decks = m.panels.filter(
        (p) => p.kind === "balcony" && Math.abs(p.y - p.h / 2 - height) < 0.001,
      );
      assert.equal(decks.length, 1);
      assert.equal(decks[0].depth, depth);
      assert.equal(m.joint, !!m.flight);
    }
  },
);
test(
  "landing comparison distinguishes landing checks and rail checks",
  { skip: !hasLandings },
  async () => {
    const { page } = await import("./entrance-study.mjs");
    const markup = page(study(true, true), true, true);
    for (const name of [
      "Shared landing",
      "Landing checks",
      "Rail checks",
      "Stair unresolved",
    ])
      assert.ok(markup.includes(name), name);
  },
);
test("near-level adjacent entrances share one ground stair, separated doors stay independent", async () => {
  const { groupPorches } = await import("./entrance-study.mjs");
  const a = { kind: "door", u: -0.54, w: 0.92, y: 2, h: 2 };
  const b = { ...a, u: 0.54, y: 2.04 };
  const grouped = groupPorches([a, b]);
  const boxes = [];
  furnish(
    (...b) => boxes.push(b),
    grouped,
    8,
    8,
    4,
    5,
    () => 0,
  );
  const top = boxes.filter(
    ([, y, , w, h, d]) => Math.abs(h - 0.122) < 0.001 && d > 0.55 && y > 0.8,
  );
  assert.equal(top.length, 1);
  assert.ok(top[0][3] > 2);
  assert.ok(
    Math.abs(
      grouped[0].y - grouped[0].h / 2 - grouped[1].y + grouped[1].h / 2,
    ) < 0.001,
  );
  assert.equal(a.y, 2);
  for (const other of [
    { ...b, y: 2.6 },
    { ...b, u: 2.1 },
  ]) {
    assert.deepEqual(groupPorches([a, other]), [a, other]);
  }
});

test(
  "paired door study isolates the fit at a fixed landing",
  { skip: !hasLandings },
  () => {
    const houses = study(true, true, true);
    const house = houses.find((r) =>
      r.name.startsWith("7353–7357 avenue De Chateaubriand"),
    );
    const [, before, after] = house.models;
    assert.deepEqual(before.flight, after.flight);
    const top = (m) => m.panels.filter((p) => p.kind === "door" && p.y > 4);
    const [a, b] = top(before),
      [c, d] = top(after);
    assert.ok(Math.abs(a.h - b.h) > 0.2);
    assert.ok(Math.abs(c.h - d.h) < 1e-6 && Math.abs(c.w - d.w) < 1e-6);
    assert.ok(Math.abs(c.y - d.y) < 1e-6 && Math.abs(c.h - 2.2) < 0.06);
    assert.deepEqual(
      houses.filter((r) => r.models[2].shared?.independent).map((r) => r.name),
      [house.name],
    );
  },
);

test(
  "registered windows flank the matched doors and preserve the staircase",
  {
    skip: !existsSync(
      new URL("../runs/assemblies/windows/hashes.json", import.meta.url),
    ),
  },
  () => {
    const houses = study(true, true, false, true);
    const house = houses.find(
      (r) => r.name === "7353–7357 avenue De Chateaubriand",
    );
    const [, before, after] = house.models;
    const order = (m, upper) =>
      m.panels
        .filter((p) => p.kind !== "balcony" && p.y > 4 === upper)
        .sort((a, b) => b.u - a.u)
        .map((p) => p.kind);
    assert.deepEqual(order(after, true), ["window", "door", "door", "window"]);
    assert.deepEqual(order(after, false), ["window", "door", "window"]);
    assert.deepEqual(before.flight, after.flight);
    assert.deepEqual(
      before.panels.filter((p) => p.kind !== "window"),
      after.panels.filter((p) => p.kind !== "window"),
    );
    assert.equal(order(before, true).length, 5);
  },
);

test(
  "reviewed entry sits on one measured platform and leaves upper doors alone",
  { skip: !hasStudy },
  () => {
    const name = "7365–7369 avenue De Chateaubriand";
    const edits = { [name]: { centers: [0.48, 0.63], top: 1.23, width: 0.94 } };
    const [original, fitted] = [undefined, edits].map(
      (spec) =>
        study(true, true, false, true, spec).find((row) => row.name === name)
          .models[2],
    );
    const low = (p) => p.kind === "door" && p.y - p.h / 2 < 2.12;
    const doors = fitted.panels.filter(low);
    assert.equal(doors.length, 2);
    assert.ok(
      doors.every(
        (p) => p.porch === false && Math.abs(p.y - p.h / 2 - 1.23) < 1e-6,
      ),
    );
    const upper = (m) => m.panels.filter((p) => p.y - p.h / 2 >= 2.12);
    assert.deepEqual(upper(fitted), upper(original));
  },
);

test(
  "a raised ground window cannot cover the reviewed doorway",
  { skip: !hasStudy },
  () => {
    const name = "7347–7351 avenue De Chateaubriand";
    const edits = { [name]: { centers: [0.61], top: 1.32, width: 0.94 } };
    const { panels } = study(true, true, false, true, edits).find(
      (row) => row.name === name,
    ).models[2];
    const door = panels.find((p) => p.porch === false);
    assert.ok(
      !panels.some(
        (p) =>
          p.kind === "window" &&
          Math.abs(door.u - p.u) < (door.w + p.w) / 2 &&
          Math.abs(door.y - p.y) < (door.h + p.h) / 2,
      ),
    );
  },
);

test(
  "a recessed pair uses the cutout doors without extra flat front panels",
  { skip: !hasStudy },
  () => {
    const name = "7462–7468 avenue De Chateaubriand";
    const edits = {
      [name]: {
        bays: [
          [0.42, 1.15, 1.08],
          [0.88, 1.02, 0.93],
        ],
      },
    };
    const { panels } = study(true, true, false, true, edits).find(
      (h) => h.name === name,
    ).models[2];
    assert.ok(!panels.some((p) => p.kind === "door" && p.y - p.h / 2 < 2.12));
    assert.ok(
      !panels.some(
        (p) =>
          p.kind === "window" && Math.abs(p.u - 0.08 * 7.62) < 0.6 && p.y < 3.6,
      ),
    );
  },
);

test("architect study embeds both models and the shared offline renderer", async () => {
  const { bundle } = await import("./entrance-study.mjs");
  const markup = bundle(
    [{ name: "7469", models: [{}, {}] }],
    "architect-study.html",
  );
  assert.ok(markup.includes("makePerspective"));
  assert.ok(markup.includes('id="overlay"'));
  assert.ok(markup.includes("new T.InstancedMesh"));
  assert.ok(markup.includes("three.js authors"));
  assert.ok(!markup.includes("ENTRANCE_ROWS"));
});

test("visual comparison includes feature grades apart from the edge diagnostic", () => {
  const page = readFileSync(
    new URL("architect-study.html", import.meta.url),
    "utf8",
  );
  assert.ok(page.includes('id="features"'));
  assert.ok(page.includes("house.review"));
  assert.ok(page.includes("house.views.length"));
  assert.ok(!page.includes("Four camera angles"));
});
