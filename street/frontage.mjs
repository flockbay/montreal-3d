import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import { parse, prepare, packPart, ground } from "./pack.mjs";

import assert from "node:assert/strict";
import { point, local } from "./app/villeray/frontage.ts";
import { inside } from "./app/villeray/geo.ts";

export function register(plan, buildings) {
  const { segment, origin, axis, spans } = plan;
  assert(
    Number.isSafeInteger(segment) && Math.abs(Math.hypot(...axis) - 1) < 1e-5,
  );
  const frame = {
    segment,
    origin: [origin[0] - 295300, 5045000 - origin[1]],
    axis: [axis[0], -axis[1]],
  };
  return [...new Set(spans.map((s) => s.side))].map((side) => {
    assert([1, -1].includes(side));
    const lots = spans
      .filter((s) => s.side === side)
      .sort((a, b) => a.start - b.start);
    const start = lots[0].start,
      end = lots.at(-1).end;
    const matched = new Set();
    for (const [i, s] of lots.entries()) {
      assert(
        s.end > s.start && (!i || Math.abs(s.start - lots[i - 1].end) < 1),
        "Gap in survey",
      );
      const probe = point(frame, (s.start + s.end) / 2, -side * (s.front + 4));
      const roofs = buildings.filter((b) => inside(probe, b.rings));
      assert.equal(roofs.length, 1, "Ambiguous survey span at " + s.start);
      matched.add(roofs[0]);
    }
    for (const roof of matched) {
      const stations = roof.rings[0].map((p) => local(frame, ...p)[0]);
      assert(
        Math.min(...stations) >= start - 2 && Math.max(...stations) <= end + 2,
        "Partial shared roof " + roof.id,
      );
    }
    return { ...frame, side, start, end, roofs: [...matched].map((b) => b.id) };
  });
}

function read(path) {
  return JSON.parse(readFileSync(path));
}

async function buildRow(path, row, spans, grade, work) {
  const [doc, bin] = parse(readFileSync(path));
  assert(!doc.cameras && !doc.animations && !doc.images?.some((i) => i.uri));
  const forward = row.side === 1;
  const lots = spans.filter((s) => s.side === row.side);
  const allowed = forward
    ? /^(House|Roof|Joinery|Stair|Balcony) \d+$|^(Awning|Bakery bench|Paths and iron fences|Front gardens)$/
    : null;
  const selected = doc.nodes.filter((n) =>
    forward ? allowed.test(n.name) : lots.some((s) => s.address === n.name),
  );
  const houses = selected.filter(
    (n) => !forward || n.name.startsWith("House "),
  );
  for (const s of lots)
    assert(
      houses.some((n) => {
        const x = n.translation[0] * row.side;
        return x > s.start && x < s.end;
      }),
      "Missing model for span at " + s.start,
    );
  assert(houses.length >= lots.length);
  const nodes = selected.map(({ mesh, translation, rotation, scale }) => {
    if (forward) return { mesh, translation, rotation, scale };
    assert(!rotation);
    const x = -translation[0];
    return {
      mesh,
      translation: [x, ground(grade, x) + 0.034, -translation[2]],
      rotation: [0, 1, 0, 0],
      scale,
    };
  });
  await prepare(doc, bin, 512);
  return packPart(doc, bin, nodes, "survey", "public/blocks", work, [
    "-vtf",
    "-si",
    "0.40",
    "-se",
    "0.0003",
  ]);
}

async function compile(root, work) {
  const { buildings } = JSON.parse(
    gunzipSync(readFileSync("public/district/district.bin")),
  );
  const registry = [],
    claimed = new Set();
  for (const entry of readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name))) {
    const dir = join(root, entry.name);
    const plan = read(join(dir, "plan.json"));
    const { section, datum } = read(join(dir, "frontage.json"));
    const grade = section.map((s) => [s[0], s[5] - datum]);
    assert(
      Number.isFinite(datum) &&
        grade.length > 1 &&
        grade.every(([x, h]) => Number.isFinite(x + h)),
    );
    const spans = plan.spans.filter((s) =>
      existsSync(join(dir, (s.side === 1 ? "forward" : "reverse") + ".glb")),
    );
    assert(spans.length, "No complete street model found in " + entry.name);
    for (const row of register({ ...plan, spans }, buildings)) {
      const side = row.side === 1 ? "forward" : "reverse";
      const path = join(dir, side + ".glb");

      for (const roof of row.roofs) {
        assert(!claimed.has(roof), "Overlapping surveys for roof " + roof);
        claimed.add(roof);
      }
      const capture = {
        ...row,
        label:
          parseInt(spans.find((s) => s.side === row.side).address, 10) % 2
            ? "Odd side"
            : "Even side",
        base: +(datum - 50).toFixed(4),
        frontage: await buildRow(path, row, plan.spans, grade, work),
      };
      const city = join(dir, side + "-city.glb");
      if (existsSync(city))
        capture.city = await buildRow(city, row, plan.spans, grade, work);
      registry.push(capture);
    }
  }
  assert(registry.length);
  const manifest = "app/villeray/captures.json";
  if (existsSync(manifest))
    for (const row of read(manifest))
      assert(
        registry.some((r) => r.segment === row.segment && r.side === row.side),
        "Missing existing survey " + row.segment,
      );
  writeFileSync(manifest, JSON.stringify(registry, null, 2) + "\n");
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const work = mkdtempSync(join(tmpdir(), "survey-"));
  try {
    const root =
      process.argv[2] ||
      process.env.FRONTAGE_SURVEYS ||
      "../runs/frontage-surveys";
    if (existsSync(root)) await compile(root, work);
    else {
      assert(
        !process.argv[2] && !process.env.FRONTAGE_SURVEYS,
        "Missing survey registry",
      );
      for (const row of read("app/villeray/captures.json")) {
        for (const file of [row.frontage, row.city].filter(Boolean))
          assert(
            existsSync(join("public/blocks", file)),
            "Missing packed row " + file,
          );
      }
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
