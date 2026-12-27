import { files, pilot } from "./here.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { arrow, nearestPole } from "./app/villeray/curb.ts";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { plateDesign, plateHeight, tallestPlate } from "./app/villeray/parkingSigns.ts";
const rows = (text) => plateDesign(text).lines.map((l) => l.text);
test("street cleaning keeps its season in small print", () => {
  const d = plateDesign("\\P 13h30-15h30 JEUDI 1 AVRIL AU 1 DEC");
  assert.equal(d.rule, "noParking");
  assert.deepEqual(d.lines, [
    { text: "13h30 - 15h30", small: false },
    { text: "JEUDI", small: false },
    { text: "1 AVRIL AU 1 DÉC.", small: true },
  ]);
});
test("no stopping is its own symbol and needs no words at all times", () => {
  const d = plateDesign("\\A EN TOUT TEMPS");
  assert.equal(d.rule, "noStopping");
  assert.deepEqual(d.lines, []);
  assert.deepEqual(rows("\\A 07h-09h30  15h-19h LUN. AU VEN."), [
    "7h - 9h30",
    "15h - 19h",
    "LUN À VEN",
  ]);
});
test("permit and accessible signs use the taller plate", () => {
  const permit = plateDesign("\\P 9h-21h LUN A VEN EXCEPTE S3R");
  assert.equal(permit.permit, true);
  assert.deepEqual(rows("\\P 9h-21h LUN A VEN EXCEPTE S3R"), ["9h - 21h", "LUN À VEN"]);
  assert.equal(plateHeight(permit), 0.6);
  const reserved = plateDesign("\\P EXCEPTE HANDICAPES DEBARCADERE SEULEMENT");
  assert.equal(reserved.symbol, "wheelchair");
  assert.deepEqual(reserved.lines.map((l) => l.text), ["DÉBARCADÈRE", "SEULEMENT"]);
  assert.equal(plateDesign("\\P EXCEPTE PICTOGRAMME VOITURE ELECTRIQUE - EN RECHARGE").symbol, "electric");
  assert.equal(plateHeight(plateDesign("\\P EN TOUT TEMPS")), 0.45);
});
test("time limits, deliveries and school days read as posted", () => {
  assert.deepEqual(rows("P 60 min 09h-18h LUN.AU SAM."), ["60 min", "9h - 18h", "LUN À SAM"]);
  assert.deepEqual(rows("\\P 8h-12h LUN A VEN EXCEPTE LIVRAISON"), [
    "LIVRAISON",
    "SEULEMENT",
    "8h - 12h",
    "LUN À VEN",
  ]);
  assert.deepEqual(rows("\\P RESERVE HANDICAPES  8h - 16h LUN A VEN"), ["8h - 16h", "LUN À VEN"]);
  assert.deepEqual(rows("\\P EXCEPTE PICTOGRAMME VOITURE ELECTRIQUE - EN RECHARGE"), ["EXCEPTÉ", "EN RECHARGE"]);
  assert.deepEqual(rows("\\P 7h30-16h JOURS D'ECOLE"), ["7h30 - 16h", "JOURS", "D'ÉCOLE"]);
});
test("a message with too many rows for its plate has its shortest rows joined, in their order", () => {
  for (const text of [
    "P 2h 8h A 22h LUN, 8h A 22h MAR et 8h A 19h MER",
    "\\A 7h30-9h ET 13h30-16h,  LUN À VEN, SEPT À JUIN EXCEPTE AUTOBUS SCOLAIRE",
    "Stationnement réservé véhicule de promenade, VEN, 8h-12h, 1er AVRIL AU 1ER DÉC REMORQUAGE À VOS FRAIS",
    "RÉGLEMENTATION EN VIGUEUR POUR LE TERRAIN DE STATIONNEMENT 23H-7H SAUF ESPACES RÉSERVÉS ET DÉTENTEURS DE VIGNETTE STATIONNEMENT LUN AU VEN 7H-18H VIGNETTE OBLIGATO",
  ]) {
    const { lines } = plateDesign(text);
    assert.ok(lines.length <= 7, `${lines.length} rows: ${text}`);
    assert.ok(lines.every((l) => l.text.length <= 32), text);
  }
  assert.deepEqual(rows("P 2h 8h A 22h LUN, 8h A 22h MAR et 8h A 19h MER"), ["2 h", "8h - 22h", "LUN", "8h - 22h", "MARDI", "8h - 19h", "MER"]);
});
test("every sign has a design that fits its plate", () => {
  const { poles } = JSON.parse(gunzipSync(readFileSync(new URL("district/streets.bin", files))));
  const texts = new Set(poles.flatMap((p) => p.signs.map((s) => s.text)));
  for (const text of texts) {
    const d = plateDesign(text);
    assert.ok(d.lines.length <= 7, text);
    assert.ok(plateHeight(d) <= tallestPlate, text);
    for (const l of d.lines) assert.ok(l.text.length && l.text.length <= (d.lines.length > 6 ? 32 : 19), text + ": " + l.text);
    if (!d.lines.length) assert.ok(d.symbol || /TOUT TEMPS/.test(text), text);
  }
});
test("every resident permit sign names a sector and no other sign does", () => {
  const { poles } = JSON.parse(gunzipSync(readFileSync(new URL("district/streets.bin", files))));
  const signs = poles.flatMap((p) => p.signs);
  const permits = signs.filter((s) => plateDesign(s.text).permit);
  if (pilot) assert.equal(permits.length, 1340);
  // Some boroughs do not publish the sectors.
  assert.ok(permits.every((s) => s.sector > 0) || (!pilot && permits.every((s) => !s.sector)));
  assert.ok(signs.every((s) => !s.sector || plateDesign(s.text).permit));
});
test("arrow codes stay as recorded", () => {
  assert.deepEqual([0, 2, 3, 8, 9].map(arrow), ["", "←", "→", "↔", "?"]);
});
test("choose the nearest pole in local metres", () => {
  const poles = [
    { x: 9, z: 2 },
    { x: 4, z: 5 },
  ];
  assert.equal(nearestPole(poles, 4, 5), poles[1]);
});
test("route focus follows the rendered line at half its length", async () => {
  const { routeCenter } = await import("./app/villeray/curb.ts");
  assert.deepEqual(
    routeCenter({
      points: [
        [0, 0],
        [100, 0],
      ],
      displayPoints: [
        [0, 2],
        [30, 2],
        [100, 2],
      ],
    }),
    [50, 2],
  );
});
test("select a line segment within the tap tolerance and reject empty space", async () => {
  const { pickRoute } = await import("./app/villeray/curb.ts");
  const r = {
    points: [
      [0, 0],
      [18, 0],
    ],
  };
  const projection = ([x, z]) => [x * 10, z * 10];
  assert.equal(pickRoute([65, 5], [r], projection)?.route, r);
  assert.equal(pickRoute([65, 55], [r], projection), undefined);
});
