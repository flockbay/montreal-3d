// Makes room between the things that the map places by itself: poles, trees, fences, cars, bins and
// what lies about in the lanes. The homes and what the city's own lists put on the streets stay
// where they are. Each thing keeps its place if it stands clear, else it takes the nearest one that
// does, and only what finds none is left out. Asking again changes nothing.
import { allowed, isLine } from "./audit.mjs";
import { doubled, Space } from "./solids.mjs";
import { drawPlaced, front, furniture, isHedge, landmarks, rears, shapes, stationsOfFuel, street, turned, walls } from "./things.mjs";
import { across, code } from "./world.mjs";

const cm = (v) => Math.round(v * 100) / 100;

/** Places around the first, the nearest first: so far ahead and so far aside, in metres. */
export function* around(ahead, aside, step) {
  const spots = [];
  for (let u = 0; u <= ahead + 1e-9; u += step)
    for (let v = 0; v <= aside + 1e-9; v += step)
      for (const a of u ? [-u, u] : [0]) for (const b of v ? [-v, v] : [0]) if (a || b) spots.push([a, b]);
  yield* spots.sort((p, q) => Math.hypot(...p) - Math.hypot(...q));
}

/** The stretches between 0 and `long` that no hole takes, of at least `least` metres. */
export function kept(long, holes, least) {
  let from = 0;
  const runs = [];
  for (const [a, b] of [...holes, [long, long]].sort((p, q) => p[0] - q[0])) {
    if (a - from >= least) runs.push([from, a]);
    from = Math.max(from, b);
  }
  return runs;
}

export function room(map, lists) {
  const { data, life } = map;
  const space = new Space(),
    draw = shapes(map),
    inside = walls(map);
  space.put((solids) => {
    map.shown.forEach((d, i) => front(solids, d, `home ${i}`, map));
    map.lent.forEach((d, i) => front(solids, d, `lent ${i}`, map));
    street(solids, map);
    // The neighbours see to what stands across the edge. Here it only takes its place.
    if (across) {
      furniture(solids, across, map, "across ");
      drawPlaced(solids, { life: { ...across, wires: [] }, lanes: { fences: [], things: [] }, yardTrees: [], beds: [] }, map, "across ");
    }
    stationsOfFuel(solids, map);
    landmarks(solids, map);
    rears(solids, map);
  });
  const onRoad = code.covers([...data.road, ...data.junction]),
    onWalk = code.covers(data.walk),
    onLane = code.covers(life.alleys.map((a) => [a[3]]));
  const surface = (x, z) => (onWalk(x, z) ? 3 : onRoad(x, z) ? 2 : onLane(x, z) ? 1 : 0);
  const told = {};
  const tell = (what) => (told[what] = (told[what] ?? 0) + 1);

  /** Whether something of a kind stands in anything, or with `clear` whether it as much as touches it. */
  function met(kind, shape, clear = false) {
    const { solids } = space;
    const found = space.met(shape, (other) => {
      const most = allowed(kind, other, false);
      return most === undefined || isLine(kind) && isLine(other) ? undefined : clear ? 0 : most;
    });
    if (found.length) return true;
    const from = solids.count;
    shape(solids);
    let walled = false;
    for (let i = from; i < solids.count && !walled; i++) for (const p of solids.samples(i, 0.6)) if (inside(p).deep > (clear ? 0 : 0.05)) walled = true;
    solids.drop(from);
    return walled;
  }
  /**
   * Settles each row where it is or close by. `spots` gives its other places, `fits` says whether one
   * lies on ground of the right kind, and `stands` whether it may stay where it is if nothing is in it.
   */
  function settle(kind, rows, shape, spots, fits, must = false, stands = () => true) {
    return rows.flatMap((row, i) => {
      const owner = `${kind} ${i}`;
      let found = !stands(row) || met(kind, (s) => shape(s, row, owner)) ? undefined : row;
      if (!found)
        for (const spot of spots(row))
          if (fits(spot, row) && !met(kind, (s) => shape(s, spot, owner), true)) {
            found = spot;
            tell(`${kind} moved`);
            break;
          }
      if (!found) tell(`${kind} ${must ? "stuck" : "left out"}`);
      if (!found && !must) return [];
      space.put((s) => shape(s, found ?? row, owner));
      return [found ?? row];
    });
  }
  /** Moves a row along its heading and square to it. */
  const beside = (ahead, aside, step) =>
    function* ([x, z, heading, ...rest]) {
      const c = Math.cos(heading),
        s = Math.sin(heading);
      for (const [u, v] of around(ahead, aside, step)) yield [cm(x + c * u + s * v), cm(z - s * u + c * v), heading, ...rest];
    };
  const same = ([x, z], [a, b]) => surface(x, z) === surface(a, b);

  // A shelter stands ahead of the post of its stop, or as near to that as it finds room on the sidewalk.
  const usual = 3.4;
  const floorOf = ([x, z, h, along]) => [-2, -0.5].flatMap((u) => [-1.7, 0, 1.7].map((v) => surface(...turned(x, z, h, u, along + v))));
  const onWalkOnly = (stop) => floorOf(stop).every((ground) => ground === 3);
  const shelters = settle(
    "shelter",
    lists.life.buses.filter((stop) => stop[3]).map((stop) => stop.with(3, usual)),
    draw.shelter,
    function* (stop) {
      const spots = [];
      for (let along = 2.2; along < 9; along += 0.4) spots.push(cm(along), cm(-along));
      const all = [usual, ...spots.sort((p, q) => Math.abs(p - usual) - Math.abs(q - usual))].map((along) => stop.with(3, along));
      // Where the whole of it stands on the sidewalk first.
      yield* all.filter(onWalkOnly);
      yield* all.filter((spot) => !onWalkOnly(spot));
    },
    // All of it stands on the sidewalk, or no more of it beside than usual.
    (spot, stop) => {
      const allowed = floorOf(stop);
      return onWalkOnly(spot) || floorOf(spot).every((ground) => allowed.includes(ground));
    },
    true,
    (stop) => floorOf(stop).every((ground) => ground !== 2),
  );
  const sheltered = new Map(shelters.map((stop) => [stop.slice(0, 2).join(), stop]));
  const buses = lists.life.buses.map((stop) => (stop[3] && sheltered.get(stop.slice(0, 2).join())) || stop);
  const bollards = [...new Map(lists.life.bollards.map((row) => [row.slice(0, 2).join(), row])).values()];

  // The poles first: their heading looks across the lane, so they slide along it.
  const before = life.poles.map((p) => p.slice(0, 2).join());
  const poles = settle("pole", lists.life.poles, draw.pole, beside(0.3, 4.2, 0.3), same, true);
  const moved = new Map(before.map((key, i) => [key, poles[i]]));
  const drops = lists.lanes.drops.map((row) => [...(moved.get(row.slice(0, 2).join()) ?? row).slice(0, 2), ...row.slice(2)]);
  const wires = lists.life.wires.filter(([a, b, high]) => {
    if (high !== undefined) return true;
    const from = space.solids.count;
    draw.wire(space.solids, poles[a], poles[b], "wire");
    const through = [...space.solids.samples(from, 0.4)].some((p) => inside(p).deep > 0.05);
    space.solids.drop(from);
    if (through) tell("wire left out");
    return !through;
  });

  const yardTrees = settle(
    "yard tree",
    lists.yardTrees,
    draw.yardTree,
    function* ([x, z, ...rest]) {
      for (const [u, v] of around(1.6, 1.6, 0.2)) yield [Math.round(x + 10 * u), Math.round(z + 10 * v), ...rest];
    },
    ([x, z], [a, b]) => surface(x / 10, z / 10) === surface(a / 10, b / 10),
  );

  // A fence stops where something stands in its line, and goes on behind it.
  const fences = lists.lanes.fences.flatMap((row, i) => {
    const [ax, az, bx, bz, kind, tall, tone, gate] = row,
      name = isHedge(kind) ? "lane hedge" : "lane fence",
      long = Math.hypot(bx - ax, bz - az),
      at = (t) => [ax + ((bx - ax) * t) / long, az + ((bz - az) * t) / long];
    const piece = (from, to) => [...at(from), ...at(to), kind, tall, tone, gate].map(cm);
    const shape = (r) => (s) => draw.fence(s, r, `lane fence ${i}`);
    const twice = () => {
      const { solids } = space,
        from = solids.count;
      shape(row)(solids);
      const near = space.near(from);
      const holes = near.flatMap((j) => (isLine(solids.kinds[j]) && doubled(solids, from, j) && space.sunk(from, j) > 0.02 ? [solids.shared(from, j)] : []));
      solids.drop(from);
      return holes;
    };
    const holes = twice();
    if (met(name, shape(row)))
      for (let t = 0; t < long; t += 0.1) if (met(name, shape(piece(t, Math.min(long, t + 0.1))), true)) holes.push([t - 0.03, t + 0.13]);
    if (!holes.length) {
      space.put(shape(row));
      return [row];
    }
    // Of a gate nothing is left once a part of it is gone.
    const runs = gate ? [] : kept(long, holes, 0.5);
    tell(runs.length ? `${name} cut` : `${name} left out`);
    return runs.map(([from, to]) => {
      const part = piece(from, to);
      space.put(shape(part));
      return part;
    });
  });

  const things = settle("lane thing", lists.lanes.things, draw.laneThing, beside(1.2, 1.2, 0.2), same);
  // Someone at the wheel is not moved, and what stands at the kerb only slides along it.
  const kerbed = ([x, z]) => [-2.2, 2.2].some((u) => [-2.2, 2.2].some((v) => onRoad(x + u, z + v)));
  const corners = ([x, z, h]) => [-2.2, 0, 2.2].flatMap((u) => [-0.8, 0.8].map((v) => surface(x + Math.cos(h) * u + Math.sin(h) * v, z - Math.sin(h) * u + Math.cos(h) * v)));
  const cars = settle(
    "car",
    lists.life.cars,
    draw.car,
    (row) => (row[5] ? [] : kerbed(row) ? beside(2, 0, 0.2)(row) : beside(1.8, 1.6, 0.2)(row)),
    (spot, row) => {
      const [now, then] = [corners(spot), corners(row)];
      return now.every((v) => then.includes(v));
    },
  );
  const bins = settle("bin", lists.life.bins, draw.bin, beside(1, 1.6, 0.1), ([x, z], row) => surface(x, z) === surface(...row));

  // A bed keeps the longest stretch where nothing stands in it, and one without any stays empty.
  const beds = lists.beds.map((row, i) => {
    const [x, z, angle, w] = row;
    const part = (from, to) => {
      const u = (from + to) / 2 - w / 2;
      return [cm(x + Math.cos(angle) * u), cm(z + Math.sin(angle) * u), angle, cm(to - from)];
    };
    const shape = (r) => (s) => draw.bed(s, r, `bed ${i}`);
    if (!(w > 0) || !met("bed", shape(row))) return row;
    const holes = [];
    for (let t = 0; t < w; t += 0.1) if (met("bed", shape(part(t, Math.min(w, t + 0.1))), true)) holes.push([t - 0.05, t + 0.15]);
    const [best] = kept(w, holes, 0.5).sort((p, q) => q[1] - q[0] - (p[1] - p[0]));
    tell(best ? "bed cut" : "bed left out");
    return best ? part(...best) : [x, z, angle, 0];
  });
  return { lists: { life: { ...lists.life, buses, bollards, poles, wires, cars, bins }, lanes: { ...lists.lanes, fences, things, drops }, yardTrees, beds }, told };
}
