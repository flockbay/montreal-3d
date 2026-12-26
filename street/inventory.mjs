// What is drawn near the ground, kind by kind, and whether a car is stopped by it, breaks it or
// feels it. Goes over the whole zone: `node inventory.mjs`.
import "./here.mjs";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { gunzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";
import * as T from "three";

// Node's TypeScript loader needs the extensions omitted by the web bundler.
const root = new URL("./app/", import.meta.url).href;
const hooks = registerHooks({
  resolve: (path, context, next) =>
    context.parentURL?.startsWith(root) && /^\.\.?\//.test(path) && !/\.\w+$/.test(path)
      ? next(path + ".ts", context)
      : next(path, path.endsWith(".json") ? { ...context, importAttributes: { type: "json" } } : context),
});
const from = (name) => import(`./app/villeray/${name}.ts`);
const { pavementHeight, sidewalkRise } = await from("slabs");
const { height, inside } = await from("geo");
const { Kit } = await from("kit");
const make = await from("furniture");
const lanes = await from("lanes");
const { bindDrawings, frontageFrame, strides } = await from("facades");
const { joinery, yardRuns } = await from("joinery");
const { withShops } = await from("shopFronts");
const { borrowed, readPlans } = await from("typical");
const { settle } = await from("town");
const { Solids } = await from("solids");
const play = await from("playthings");
const { carve, clearDrawings, models, placed } = await from("landmarks/index");
const { sites } = models;
const { stations, layout, stationPosts } = await from("stationPlan");
const { gardens } = await from("gardens");
const { signPlan } = await from("signPosts");
const { sidewalkThings, trunks } = await from("driving/posts");
const { siteSolids } = await from("driving/siteSolids");
const { yardFences } = await from("driving/yardFences");
const { fittingSolids, parkSolids } = await from("driving/parkSolids");
const { traced } = await from("driving/traced");
const { obstacles } = await from("driving/obstacles");
const { frontSolids } = await from("driving/frontSolids");
const { light } = await from("driving/loose");
const { frontShrubs } = await from("driving/frontShrubs");
const { body } = await from("driving/car");
const { outline, touches, trace } = await from("driving/contact");

/** A bumper meets what stands between these heights. */
const low = 0.3,
  high = 1;
const cell = 0.25;

/** The squares of the ground above which upright matter stands at the height of a bumper. */
export function atBumper(positions, index, level, matrix) {
  const found = new Map();
  const p = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  const n = index ? index.length : positions.length / 3;
  for (let t = 0; t < n; t += 3) {
    for (let k = 0; k < 3; k++) {
      p[k].fromArray(positions, (index ? index[t + k] : t + k) * 3);
      if (matrix) p[k].applyMatrix4(matrix);
    }
    const ground = level((p[0].x + p[1].x + p[2].x) / 3, (p[0].z + p[1].z + p[2].z) / 3);
    // The part of the triangle within the band.
    let ring = p.map((v) => [v.x, v.y - ground, v.z]);
    for (const [at, sign] of [[low, 1], [high, -1]]) {
      const kept = [];
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length];
        const da = (a[1] - at) * sign,
          db = (b[1] - at) * sign;
        if (da >= 0) kept.push(a);
        if (da >= 0 !== db >= 0) {
          const s = da / (da - db);
          kept.push([0, 1, 2].map((c) => a[c] + (b[c] - a[c]) * s));
        }
      });
      ring = kept;
      if (!ring.length) break;
    }
    if (ring.length < 2) continue;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        b = ring[(i + 1) % ring.length];
      const steps = Math.ceil(Math.hypot(a[0] - b[0], a[2] - b[2]) / cell) || 1;
      for (let s = 0; s < steps; s++) {
        const x = a[0] + ((b[0] - a[0]) * s) / steps,
          z = a[2] + ((b[2] - a[2]) * s) / steps;
        found.set(Math.round(x / cell) + "," + Math.round(z / cell), [x, z]);
      }
    }
  }
  return [...found.values()];
}

const read = (name) => JSON.parse(gunzipSync(readFileSync(new URL("public/" + name + ".bin", import.meta.url))));
const box = new T.BoxGeometry();
box.deleteAttribute("uv");

/** The map as the viewer puts it together. */
export function town() {
  const stores = read("district/shops"),
    parks = read("district/parks"),
    life = read("district/streetlife"),
    { outlines, replaced, shore } = parks;
  const portraits = JSON.parse(gunzipSync(readFileSync(new URL("shop-portraits.bin", import.meta.url))));
  const homes = read("district/facades").map((d) => withShops(d, stores, portraits.drawn));
  clearDrawings(homes);
  const { data } = settle(read("district/district"), stores, { outlines, replaced, shore });
  const drawn = [...new Set(bindDrawings(data.buildings, homes).values())];
  const step = (x, z) => pavementHeight(data.heights, x, z) + sidewalkRise,
    ground = (x, z) => height(data.heights, x, z);
  const guests = readPlans(data, read("district/homes").plans, homes, new Map(homes.map((d) => [d, d])));
  const lent = borrowed(data, guests, step, ground);
  const forest = read("greenery/forest");
  forest.records.forEach((r, i) => (data.trees[i][2] = r[4]));
  return { data, hedges: read("district/homes").hedges, parks, life, drawn, lent, step, ground, forest, lanes: read("district/lanes") };
}

/** Everything drawn, as things of a kind with the squares they stand on. Fronts are one in every `share`. */
export function* drawnThings(map, share = 1) {
  const { data, life, parks, drawn, lent, step } = map;
  const pave = (x, z) => pavementHeight(data.heights, x, z);
  const kit = (row, rise, draw, turn = row[2] ?? 0) => {
    const k = new Kit();
    const stand = (heading) => k.stand(row[0], pave(row[0], row[1]) + rise, row[1], heading);
    draw(stand(turn), stand);
    return atBumper(k.positions, k.indices, (x, z) => pave(x, z) + rise);
  };
  const plan = signPlan(life, read("signs/wayside"));
  const outfit = [
    ["street lamps", life.lamps, sidewalkRise, (k, r) => make.lamp(k, r[3] > 0, r[4] > 0, true)],
    ["power poles", life.poles, 0, (k, r) => make.hydroPole(k, false, 0.5, true)],
    ["traffic signals", life.signals, sidewalkRise, (k, r, stand) => make.signalPole(stand, r, true)],
    ["stop signs", life.stops, sidewalkRise, (k) => make.post(k, 2.92)],
    ["sign posts", plan.posts.map(([x, z]) => [x, z, 0]), sidewalkRise, (k) => make.post(k, 2.7)],
    ["bollards", life.bollards.map(([x, z, kind]) => [x, z, 0, kind]), 0, (k, r) => make.bollard(k, r[3], true)],
    ["cycle signs", life.bikeSigns, sidewalkRise, (k) => make.post(k, 2.75)],
    ["hydrants", life.hydrants, sidewalkRise, (k) => make.hydrant(k)],
    ["bus stop posts", life.buses, sidewalkRise, (k) => make.post(k, 3)],
    [
      "bus shelters",
      life.buses.filter((b) => b[3]),
      sidewalkRise,
      (k, r) => {
        k.stand(...k.world([-0.55, 0, r[3]]), r[2]);
        for (const q of make.shelter(k)) for (const i of [0, 1, 2, 0, 2, 3]) k.indices.push(k.positions.push(...q[i]) / 3 - 1);
      },
    ],
    ["bicycle racks", life.racks, sidewalkRise, (k) => make.rack(k)],
    ["mailboxes", life.post, sidewalkRise, (k) => make.mailbox(k)],
    ["bins", life.bins, 0.02, (k, r) => make.bin(k, r[3], 0.5)],
  ];
  for (const [kind, rows, rise, draw] of outfit)
    for (const row of rows) yield { kind, row, cells: kit(row, rise, (k, stand) => draw(k, row, stand)) };

  for (const s of stations.filter((s) => s.summer)) {
    const cells = layout(s).docks.flatMap(([x, z, bike]) => {
      const at = (u) => [x + Math.cos(s.heading) * u, z - Math.sin(s.heading) * u];
      return bike ? [at(0), at(0.6), at(1.1)] : [at(0)];
    });
    yield { kind: "bicycle docks", cells };
  }

  for (const f of map.lanes.fences) {
    const { shape } = lanes.fenceGeometry([f], pave);
    yield { kind: "lane " + (f[7] ? "gates" : lanes.fenceKinds[f[4]]), row: f, cells: atBumper(shape.attributes.position.array, shape.index.array, pave) };
    shape.dispose();
  }
  for (const t of map.lanes.things) {
    const name = lanes.yardThings[t[3]];
    const loose = name === "clothesline" || name === "hoop" ? 0 : (t[4] - 0.5) * 1.4;
    yield { kind: "yard " + name, row: t, cells: kit(t, 0, (k) => lanes.place(k, name, t[4], false), t[2] + loose) };
  }

  const items = { ...parks.items };
  for (const [kind, rows] of Object.entries(data.jarry.items)) items[kind] = [...(items[kind] ?? []), ...rows];
  const shapes = { ...play.playthings, ...play.furniture, plot: (s, r) => play.plot(s, r[5] % 3, false) };
  const names = {
    BNC: "park benches", seat: "park benches", TPN: "picnic tables", FAB: "fountains and barbecues", SUV: "park bicycle racks",
    POU: "park bins", planter: "planters", sign: "park signs", lamp: "park lamps", pingpong: "ping-pong tables", plot: "garden beds",
  };
  for (const [kind, draw] of Object.entries(shapes))
    for (const row of items[kind] ?? []) {
      const s = new Solids();
      s.place = new T.Matrix4().makeRotationY(row[2] ?? 0).setPosition(row[0], pave(row[0], row[1]), row[1]);
      draw(s, row);
      yield { kind: names[kind] ?? "playgrounds", row, cells: atBumper(s.position, undefined, pave) };
    }
  for (const [kind, , line] of parks.fences.filter((f) => f[0] !== "kerb" && f[1] >= low)) {
    const cells = [];
    for (let i = 2; i < line.length; i += 2) {
      const [ax, az, bx, bz] = line.slice(i - 2, i + 2),
        n = Math.ceil(Math.hypot(bx - ax, bz - az) / cell);
      for (let k = 0; k < n; k++) cells.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
    }
    yield { kind: { mesh: "school and park wire fences", picket: "playground picket fences" }[kind] ?? "park " + kind, cells };
  }
  const sport = { goal: 1, net: 1, hoop: 1, mast: 1, stand: 1, bench: 1, pole: 1, quarter: 1, pyramid: 1, box: 1 };
  for (const kind of Object.keys(sport))
    for (const row of items[kind] ?? []) {
      const [x, z, angle = 0, w = 0.1, d = 0.1] = row;
      const at = (u, v) => [x + u * Math.cos(angle) + v * Math.sin(angle), z - u * Math.sin(angle) + v * Math.cos(angle)];
      const line = (a, b) => {
        const many = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / cell) || 1;
        return Array.from({ length: many + 1 }, (_, i) => at(a[0] + ((b[0] - a[0]) * i) / many, a[1] + ((b[1] - a[1]) * i) / many));
      };
      const deep = w > 6 ? 2 : 1.1;
      const cells =
        kind === "goal" ? [...line([-deep, -w / 2], [-deep, w / 2]), ...line([0, w / 2], [-deep, w / 2]), ...line([0, -w / 2], [-deep, -w / 2])]
        : kind === "net" ? line([0, -w / 2], [0, w / 2])
        : kind === "bench" ? line([-w / 2, 0], [w / 2, 0])
        : kind === "hoop" ? [at(-1.3, 0)]
        : kind === "mast" || kind === "pole" ? [at(0, 0)]
        : [...line([-w / 2, -d / 2], [w / 2, -d / 2]), ...line([w / 2, -d / 2], [w / 2, d / 2])];
      yield { kind: { goal: "goals", net: "sports nets", bench: "park benches", hoop: "basketball hoops", mast: "floodlight masts", pole: "foul poles" }[kind] ?? "stands and skate ramps", row, cells };
    }
  for (const [, , , ring] of parks.shelters) {
    const [cx, cz] = [0, 1].map((k) => ring.reduce((n, p) => n + p[k], 0) / ring.length);
    yield { kind: "park shelters", cells: ring.map(([a, b]) => [cx + (a - cx) * 0.94, cz + (b - cz) * 0.94]) };
  }

  for (const site of sites) {
    const cut = carve(site, 1, data.heights).geometry().attributes.position.array,
      base = height(data.heights, ...site.origin),
      place = new T.Matrix4().makeRotationY((-site.degrees * Math.PI) / 180).setPosition(site.origin[0], base, site.origin[1]);
    yield { kind: "landmarks, with their stairs and fences", row: site, cells: atBumper(cut, undefined, pave, place) };
  }

  for (const [x, z, tall] of data.trees) if (tall > 1.5) yield { kind: "street and park trees", cells: [[x, z]] };

  // The fronts of homes: every piece as it is drawn close by, by squares of 80 m.
  const join = joinery(drawn, step, data, lent);
  const squares = new Map();
  for (const d of [...drawn]) squares.set([0, 1].map((k) => Math.floor((d.a[k] + d.b[k]) / 160)).join(), true);
  let n = 0;
  for (const key of squares.keys()) {
    if (n++ % share) continue;
    const [i, j] = key.split(",").map(Number);
    const own = [...drawn.filter(({ a, b }) => Math.floor((a[0] + b[0]) / 160) === i && Math.floor((a[1] + b[1]) / 160) === j), ...lent(i, j, 80)];
    const known = [];
    for (const d of own) {
      const frame = frontageFrame(d, step((d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2));
      const spot = ([x, , z]) => {
        const v = new T.Vector3(x, 0, z).applyMatrix4(frame);
        return [v.x, v.z];
      };
      for (const part of d.yard ?? [])
        for (const [a, b] of yardRuns(part, d, frame, data, step)) {
          const [p, q] = [spot(a), spot(b)],
            many = Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / cell);
          const cells = Array.from({ length: many + 1 }, (_, k) => [p[0] + ((q[0] - p[0]) * k) / many, p[1] + ((q[1] - p[1]) * k) / many]);
          known.push(...cells);
          if (part[3] >= low) yield { kind: "front " + part[0].replace("_", " "), cells };
        }
      const steps = strides(d).filter(({ a, b }) => Math.min(a[0][1], b[0][1]) < high && a[0][1] > low);
      if (steps.length) {
        const cells = steps.flatMap(({ a }) => [spot(a[0]), spot(a[1]), spot([(a[0][0] + a[1][0]) / 2, 0, (a[0][2] + a[1][2]) / 2])]);
        known.push(...cells);
        yield { kind: "outside stairs", cells };
      }
    }
    const { full, plants } = join.full(i, j);
    for (const [kind, group] of [["porches, balcony posts and railings", full], ["bushes and flowers before homes", plants]]) {
      const m = new T.Matrix4(),
        cells = [];
      const shrubs = group === plants ? frontShrubs() : undefined;
      group.traverse((o) => {
        if (!o.isInstancedMesh) return;
        if (shrubs) shrubs.watch(o);
        for (let k = 0; k < o.count; k++) {
          o.getMatrixAt(k, m);
          const e = m.elements,
            tall = Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9]),
            floor = step(e[12], e[14]);
          if (e[13] - tall / 2 > floor + high || e[13] + tall / 2 < floor + low) continue;
          cells.push(...atBumper(box.attributes.position.array, box.index.array, step, m));
        }
        if (!shrubs) o.dispose();
      });
      const near = new Set(known.flatMap(([x, z]) => [-1, 0, 1].flatMap((u) => [-1, 0, 1].map((v) => Math.round(x / 0.3) + u + "," + (Math.round(z / 0.3) + v)))));
      yield { kind, cells: cells.filter(([x, z]) => !near.has(Math.round(x / 0.3) + "," + Math.round(z / 0.3))), bends: shrubs && bending(shrubs, step) };
    }
  }
}

/** Tells whether bushes give way at a place. */
function bending(shrubs, ground) {
  const probe = Object.assign(body(0, 0, 0, 0.36, 0.36), { vx: 1 });
  return ([x, z]) => {
    Object.assign(probe, { x, z });
    const bends = shrubs.struck(probe, ground).length > 0;
    if (bends) shrubs.stand();
    return bends;
  };
}

/** What stops or slows a car, as the game puts it together. */
export function standing(map) {
  const { data, life, parks, drawn, lent, step, forest } = map;
  const pave = (x, z) => pavementHeight(data.heights, x, z);
  const plan = signPlan(life, read("signs/wayside"));
  // What stands whatever comes, and what gives way.
  const solid = obstacles(),
    frail = obstacles();
  const add = ({ walls = [], posts = [] }) => {
    for (const w of walls) (w[4] ? frail : solid).wall(w);
    for (const p of posts) (p[5] ? frail : solid).post(p);
  };
  for (const b of data.buildings) for (const ring of b.rings) solid.outline(ring);
  add({ posts: trunks(data.trees, forest.records.map(([, girth]) => girth)) });
  add(sidewalkThings({ ...life, signs: plan.posts }));
  add({ posts: stationPosts(() => false) });
  const any = (stuff, tall) => ({ stuff, tall, fell() {} });
  add(lanes.laneSolids(map.lanes, any, any, () => false));
  // The parks, with what the city maps in them.
  const items = { ...parks.items };
  for (const [kind, rows] of Object.entries(data.jarry.items)) items[kind] = [...(items[kind] ?? []), ...rows];
  const runs = parks.fences.flatMap(([kind, h, line]) =>
    line.flatMap((_, i) => (i % 2 || i < 2 || Math.hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1]) < 0.02
      ? [] : [{ kind, h, a: [line[i - 2], line[i - 1]], b: [line[i], line[i + 1]] }])));
  const spots = Object.entries(parks.items).flatMap(([kind, sites]) => sites.map((site) => ({ kind, site })));
  add(parkSolids({ runs, spots, shelters: parks.shelters.map(([, , , ring]) => ({ ring })) }, {}, {}));
  add(fittingSolids(items, () => {}));
  for (const [kind, draw] of Object.entries(play.playthings))
    for (const row of items[kind] ?? []) {
      const s = new Solids(),
        level = pave(row[0], row[1]);
      s.place = new T.Matrix4().makeRotationY(row[2] ?? 0).setPosition(row[0], level, row[1]);
      draw(s, row);
      add(traced(s.position, undefined, () => level));
    }
  for (let i = -26; i < 26; i++) for (let j = -23; j < 23; j++) {
    const { walls, posts, fences: iron } = siteSolids(i, j, 80, data.heights);
    add({ posts, walls: [...walls, ...iron.map(({ line, tall, stuff }) => [...line, { stuff, tall }])] });
  }
  const fences = yardFences(new T.MeshLambertMaterial());
  const squares = new Set(drawn.map((d) => [0, 1].map((k) => Math.floor((d.a[k] + d.b[k]) / 160)).join()));
  for (const key of squares) {
    const [i, j] = key.split(",").map(Number);
    const own = [...drawn.filter(({ a, b }) => Math.floor((a[0] + b[0]) / 160) === i && Math.floor((a[1] + b[1]) / 160) === j), ...lent(i, j, 80)];
    const { walls, yards } = frontSolids(own, step, data, step);
    add({ walls: [...walls, ...fences.walls(yards, {})] });
  }
  const loose = Object.keys(light).flatMap((kind) => (life[kind] ?? []).map(([x, z]) => [x, z, light[kind].radius]));
  return { solid, frail, loose, low: gardens(data, forest, undefined, [...drawn.flatMap((d) => d.hedges ?? []), ...map.hedges]).low };
}

/** Tells what a small probe meets at a place. */
export function prober({ solid, frail, loose, low }) {
  const squares = new Map();
  const file = (rows, how) => {
    for (const [x, z, r] of rows) {
      const key = Math.floor(x / 4) + "," + Math.floor(z / 4);
      if (!squares.has(key)) squares.set(key, []);
      squares.get(key).push([x, z, r, how]);
    }
  };
  file(loose, "breaks");
  file(low, "soft");
  const probe = body(0, 0, 0, 0.36, 0.36),
    shape = outline(),
    list = touches();
  return ([x, z]) => {
    probe.x = x;
    probe.z = z;
    trace(shape, probe);
    for (const [all, how] of [[solid, "solid"], [frail, "breaks"]]) {
      list.clear();
      all.gather(probe, shape, list);
      if (list.count) return how;
    }
    let found;
    for (const u of [-1, 0, 1])
      for (const v of [-1, 0, 1])
        for (const [p, q, r, how] of squares.get(Math.floor(x / 4) + u + "," + (Math.floor(z / 4) + v)) ?? [])
          if (Math.hypot(p - x, q - z) < r + 0.36 && found !== "breaks") found = how;
    return found;
  };
}

/**
 * Tells what stops a car before it gets to a place that meets nothing itself, like the middle of a table or
 * the steps behind the lowest of a church. The places of one thing share what was found.
 */
function enclosing(probe) {
  const known = new Map();
  return ([x, z]) => {
    const start = [Math.round(x / cell), Math.round(z / cell)];
    if (known.has(start.join())) return known.get(start.join());
    const reached = new Set([start.join()]),
      queue = [start];
    let edge,
      out = false;
    for (const [u, v] of queue) {
      if (Math.hypot(u - start[0], v - start[1]) * cell > 14) {
        out = true;
        break;
      }
      for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const key = u + du + "," + (v + dv);
        if (reached.has(key)) continue;
        reached.add(key);
        const met = probe([(u + du) * cell, (v + dv) * cell]);
        if (!met || met === "soft") queue.push([u + du, v + dv]);
        else edge = met;
      }
    }
    const found = out ? undefined : edge;
    for (const [u, v] of queue) known.set(u + "," + v, found);
    return found;
  };
}

/** Counts, for each kind, the things and the squares of a quarter metre that let a car through. */
export function inventory(map, share = 1, stands = standing(map)) {
  const probe = prober(stands),
    kinds = new Map();
  for (const { kind, cells, bends, row: row_ } of drawnThings(map, share)) {
    if (!cells.length) continue;
    const row = kinds.get(kind) ?? { things: 0, open: 0, cells: 0, through: 0, solid: 0, breaks: 0, soft: 0 };
    kinds.set(kind, row);
    const within = enclosing(probe);
    let through = 0;
    for (const c of cells) {
      const met = probe(c) ?? (bends?.(c) ? "soft" : within(c));
      if (met) row[met]++;
      else through++;
    }
    row.things++;
    row.cells += cells.length;
    row.through += through;
    if (through > cells.length * 0.3) {
      row.open++;
      row.where ??= [];
      if (row.where.length < 4) row.where.push((row_ ? row_.label ?? row_.name ?? "" : "") + cells[0].map(Math.round));
    }
  }
  return kinds;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const share = Number(process.argv[2] ?? 1);
  const kinds = inventory(town(), share);
  console.log("kind | things | things one can drive through | share of their ground: solid | breaks | soft | nothing");
  for (const [kind, r] of kinds) {
    const part = (n) => Math.round((100 * n) / r.cells) + "%";
    console.log([kind, r.things, r.open, part(r.solid), part(r.breaks), part(r.soft), part(r.through), process.env.WHERE ? r.where?.join("; ") : ""].join(" | "));
  }
}
