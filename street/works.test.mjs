import assert from "node:assert/strict";
import test from "node:test";
import { activeOn, permitsFrom, placed, tradeOf } from "./app/villeray/works/records.ts";
import { axisPoint } from "./app/villeray/axes.ts";
import { clears, heavy, inSite, layout, wallsOf } from "./app/villeray/works/layout.ts";
import { leftOver, offOf, plainName, shuts, sitesOf } from "./app/villeray/works/places.ts";

const PROJ = [
  [-73.62285621176679, 45.5502100208634, -92.706, -595.886],
  [-73.61465652545563, 45.5437170666133, 546.501, 126.632],
  [-73.6, 45.56, 1693.28, -1681.383],
];
const permit = {
  id: "a1",
  permit_permit_id: "OCC-1",
  duration_start_date: "2026-12-20T19:00:00Z",
  duration_end_date: "2026-12-24T18:59:59Z",
  reason_category: "Autre",
  organizationname: "Telecon ",
  longitude: "-73.62285621176679",
  latitude: "45.5502100208634",
};
const impact = {
  id_request: "a1",
  name: "rue Chambord ",
  fromname: "rue Jarry Est ",
  toname: "boulevard Crémazie Est ",
  streetimpactwidth: "6-9 mètres",
  streetimpacttype: "Rue barrée",
  sidewalk_blockedtype: "Barré",
  backsidewalk_blockedtype: "Obstrué (un passage piéton de 1,5 m est conservé)",
  bikepath_blockedtype: "Aucun impact / non applicable",
};

test("a place in degrees lands where the city's own grid has it", () => {
  // Worked out with PROJ, from EPSG:4617 to EPSG:2950, less 295300 east and from 5045000 north.
  for (const [lon, lat, x, z] of PROJ) {
    const [u, v] = placed(lon, lat);
    assert.ok(Math.hypot(u - x, v - z) < 0.02, `${u} ${v} for ${x} ${z}`);
  }
});

test("a permit and what it takes of the street become one record", () => {
  const [p] = permitsFrom([permit], [impact, { ...impact, id_request: "other" }]);
  assert.equal(p.id, "OCC-1");
  assert.equal(p.by, "Telecon");
  assert.deepEqual(p.impacts, [
    {
      street: "rue Chambord",
      from: "rue Jarry Est",
      to: "boulevard Crémazie Est",
      width: 9,
      lane: "closed",
      walk: "closed",
      far: "narrowed",
      bike: false,
    },
  ]);
});

test("the first and last days are those of Montréal, in winter and in summer", () => {
  const [p] = permitsFrom([permit], []);
  assert.deepEqual([p.start, p.end], ["2026-12-21", "2026-12-24"]);
  const [s] = permitsFrom(
    [{ ...permit, duration_start_date: "2025-08-04T20:00:00Z", duration_end_date: "2025-08-08T19:59:59Z" }],
    [],
  );
  assert.deepEqual([s.start, s.end], ["2025-08-05", "2025-08-08"]);
  assert.ok(activeOn(s, "2025-08-05") && activeOn(s, "2025-08-08"));
  assert.ok(!activeOn(s, "2025-08-04") && !activeOn(s, "2025-08-09"));
});

test("a record without a place or dates is left out", () => {
  assert.deepEqual(permitsFrom([{ ...permit, longitude: null }, { ...permit, duration_end_date: "" }], []), []);
});

test("the kind of work comes from the city's words, and only then from the firm's name", () => {
  const of = (reason, by = "") => tradeOf({ reason, by });
  assert.deepEqual(of("Égouts et aqueducs - Excavation"), { trade: "sewer", guessed: false });
  assert.deepEqual(of("Égouts et aqueducs - Inspection et nettoyage"), { trade: "inspection", guessed: false });
  assert.deepEqual(of("Construction/rénovation sans excavation", "Les Pavages X"), { trade: "building", guessed: false });
  assert.deepEqual(of("Autre", "Les Pavages Céka"), { trade: "paving", guessed: true });
  assert.deepEqual(of("Autre", "Artelia Canada"), { trade: "other", guessed: false });
  assert.equal(of("S-2 Infrastructure souterraine mineure ou équipement hors-sol - Réseaux de gaz").trade, "gas");
});

const plan = [
  // A street of 100 m to the east, 10 m wide, and its next block, between two streets to the south.
  [[[0, 0], [100, 0]], 5, 5, undefined, undefined, 0, 1, undefined, undefined],
  [[[100, 0], [200, 0]], 5, 5, undefined, undefined, 0, 0, undefined, undefined],
  [[[0, 0], [0, 90]], 5, 5, undefined, undefined, 0, 1, undefined, undefined],
  [[[100, 0], [100, 90]], 5, 5, undefined, undefined, 0, 1, undefined, undefined],
  [[[200, 0], [200, 90]], 5, 5, undefined, undefined, 0, 1, undefined, undefined],
];
const names = [
  { name: "Rue Première Est", lines: [[[0, 0], [200, 0]]] },
  { name: "Av. des Ormes", lines: [[[0, 0], [0, 90]]] },
  { name: "Rue D'Iberville", lines: [[[100, 0], [100, 90]]] },
  { name: "Boul. Crémazie Est", lines: [[[200, 0], [200, 90]]] },
];
const usual = {
  street: "rue Première Est",
  from: "avenue des Ormes",
  to: "rue D'Iberville",
  width: 3,
  lane: "parking",
  walk: "narrowed",
  far: "",
  bike: false,
};
const listed = (...permits) => ({
  date: "2025-08-08",
  permits: permits.map((p, i) => ({
    id: "p" + i,
    start: "2025-08-01",
    end: "2025-08-30",
    reason: "Toiture - Rénovation",
    by: "",
    x: 50,
    z: 4,
    ...p,
    impacts: (p.impacts ?? [{}]).map((o) => ({ ...usual, ...o })),
  })),
});
const put = (...permits) => sitesOf(listed(...permits), plan, names, () => true);

test("names of streets agree however they are written", () => {
  for (const [a, b] of [
    ["Av. De Chateaubriand", "avenue De Chateaubriand"],
    ["Boul. Crémazie Ouest", "boulevard Crémazie Est"],
    ["Rue De La Roche", "De La Roche"],
    ["Rue L.-O.-David", "rue L.-O.-David"],
  ])
    assert.equal(plainName(a), plainName(b));
  assert.notEqual(plainName("Rue Saint-André"), plainName("Rue Saint-Denis"));
});

test("a site stands on the side of the street where the record has its point", () => {
  const [[right], [left]] = [put({}), put({ z: -4 })].map((r) => r.sites);
  assert.deepEqual([right.axis, right.side, left.side], [0, 1, -1]);
  assert.ok(Math.abs((right.from + right.to) / 2 - 50) < 0.1);
  assert.equal(right.inner, 0);
  assert.ok(right.outer > 2 && right.outer <= 3);
  assert.equal(right.walk, "narrowed");
});

test("works that leave the street open leave room for a car", () => {
  const [s] = put({ impacts: [{ width: 12, lane: "both" }] }).sites;
  assert.ok(leftOver(s) >= 3.29);
  assert.ok(!shuts(s, 1));
});

test("on a street for both ways, narrow works turn away those on their own side", () => {
  const [s] = put({ x: 150, impacts: [{ from: "rue D'Iberville", to: "boulevard Crémazie Est", width: 6, lane: "both" }] }).sites;
  assert.equal(s.axis, 1);
  assert.deepEqual([shuts(s, 1), shuts(s, -1)], [true, false]);
});

test("a closed street is closed from the first to the last crossing that is named", () => {
  const one = put({ impacts: [{ lane: "closed", width: 9 }] }).sites[0];
  assert.deepEqual(one.blocks, [0]);
  const two = put({ impacts: [{ lane: "closed", width: 9, to: "boulevard Crémazie Est" }] }).sites[0];
  assert.deepEqual(two.blocks, [0, 1]);
  assert.ok(shuts(two, 1) && shuts(two, -1));
});

test("other streets of a permit get the middle of their own block", () => {
  const { sites } = put({
    impacts: [{}, { street: "rue D'Iberville", from: "rue Première", to: "rue Nulle Part" }, { street: "rue Inconnue" }],
  });
  assert.equal(sites.length, 1);
});

test("permits that would stand on each other share one site", () => {
  const { sites } = put({}, { x: 52 }, { x: 48 }, { x: 51 }, { x: 50, end: "2025-08-07" });
  assert.equal(sites.reduce((n, s) => n + s.permits.length, 0), 4);
  for (const a of sites) for (const b of sites) if (a !== b) assert.ok(a.to < b.from || b.to < a.from);
});

test("a record without a street stays out, and says why", () => {
  assert.equal(put({ impacts: [] }).left[0].why, "alley");
  assert.equal(put({ impacts: [{ street: "autoroute 40" }], z: 300 }).left[0].why, "no block");
});

const at = (s, u, d) => axisPoint(s.points, s.from + u, offOf(s, d));
test("cones lead around the works, and everything stays on the part that is taken", () => {
  for (const reason of ["Égouts et aqueducs - Excavation", "Trottoirs - Construction", "Toiture - Rénovation", "Forage", "Réseaux routier", "Autre", "Égouts et aqueducs - Inspection"])
    for (const width of [3, 6]) {
      const [s] = put({ reason, impacts: [{ width, lane: "both", walk: "" }] }).sites;
      const w = layout(s, plan);
      assert.ok(w.things.filter((t) => t.kind === "cones").length >= 6);
      for (const t of [...w.things.filter((t) => !t.raised), ...w.cars, ...w.crew]) {
        const { fromKerb } = inSite(s, t.x, t.z);
        assert.ok(fromKerb > 0 && fromKerb < s.outer, `${reason} ${t.kind ?? t.model ?? t.job} ${fromKerb}`);
      }
      // Machines fit with their whole width.
      for (const [a, b, c, d] of wallsOf(w))
        for (const p of [[a, b], [c, d]]) assert.ok(inSite(s, ...p).fromKerb < s.outer + 0.05, `${reason} ${width}`);
    }
});

test("nothing stands in anything else", () => {
  for (const reason of ["Égouts et aqueducs - Excavation", "Trottoirs - Construction", "Toiture - Rénovation", "Forage", "Gaz", "Puits", "Construction avec excavation", "Réseaux routier", "Autre", "Égouts et aqueducs - Inspection"])
    for (const width of [3, 6]) {
      const [s] = put({ reason, impacts: [{ width, lane: "both" }] }).sites;
      const w = layout(s, plan);
      const long = { pickup: 2.9, van: 2.9 };
      const solid = [
        ...w.things.filter((t) => t.kind in heavy && t.kind !== "fence").map((t) => ({ ...t, half: heavy[t.kind] })),
        ...w.things.filter((t) => t.kind === "pits").map((t) => ({ ...t, half: [t.size[0] / 2, t.size[1] / 2] })),
        ...w.cars.map((t) => ({ ...t, kind: t.model, half: [long[t.model], 1] })),
      ].map((t) => {
        const turned = Math.abs(Math.sin(t.heading)) > 0.7;
        return { ...t, half: turned ? [t.half[1], t.half[0]] : t.half };
      });
      for (const a of solid)
        for (const b of solid)
          if (a !== b)
            assert.ok(
              Math.abs(a.x - b.x) > a.half[0] + b.half[0] - 0.1 || Math.abs(a.z - b.z) > a.half[1] + b.half[1] - 0.1,
              `${reason} ${width}: ${a.kind} in ${b.kind}`,
            );
    }
});

test("parked cars make way for the works and for the traffic beside them", () => {
  const [s] = put({ impacts: [{ width: 6, lane: "both" }] }).sites;
  const u = (s.to - s.from) / 2;
  assert.ok(clears(s, ...at(s, u, 1.1)) && clears(s, ...at(s, u, 9)));
  assert.ok(!clears(s, ...at(s, u + 40, 1.1)));
  const [narrow] = put({}).sites;
  assert.ok(!clears(narrow, ...at(narrow, u, 9)));
});

test("a closed street has barricades at both ends of every block", () => {
  const [s] = put({ impacts: [{ lane: "closed", width: 9, to: "boulevard Crémazie Est" }] }).sites;
  const { things } = layout(s, plan);
  const near = (x) => things.filter((t) => t.kind === "barricades" && Math.abs(t.x - x) < 1);
  for (const x of [12, 88, 112, 188]) assert.ok(near(x).length >= 2);
  assert.equal(things.filter((t) => t.board === "closed").length, 4);
});
