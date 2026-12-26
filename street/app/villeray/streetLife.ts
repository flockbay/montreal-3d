import type { Breakables, Breaker } from "./driving/breaking";
import { sidewalkThings } from "./driving/posts";
import { bikeStands, uprights, type Upright } from "./streetStands";
import * as T from "three";
import { perhaps, unpacked } from "./unpacked";
import { carFleet, type Car } from "./cars";
import { outfit, type Outfit, type Wiring } from "./streetOutfit";
import { signFaces } from "./placards";
import { signPlan, type Wayside } from "./signPosts";
import { roadworks, type Surface } from "./roadworks";
import type { pavingScans } from "../paving";
import { reflections } from "./reflections";
import { pavementHeight, sidewalkRise } from "./slabs";
import type { Season } from "./seasons";
import type { Sky } from "./light";
import type { Sight } from "./sight";
import type { Chores } from "./chores";
import { inCar, clearing } from "./clearing";
import type { Point } from "./geo";
import { contactShadows, type Contact } from "./contacts";
import { winterStreets } from "./winterStreets";
import { carShade } from "./driving/shade";
import type { Pile } from "./driving/pile";
import type { Ride } from "./driving/ride";
import type { Seat } from "./bustle/seats";
import { inTurns } from "./breath";
import { mostFallen } from "./bustle/mishaps";
import { gathered, usual, type Bustle } from "./bustle/bustle";
import { bicycles } from "./bustle/bicycles";
import { blind, walkLeft, type Signal } from "./bustle/lights";
import type { Round } from "./bustle/traffic";
import type { Passer } from "./driving/passing";
import { crowd, type Crowd } from "./bustle/crowd";
import { company, hero, type Company, type Dress, type Hero, type Person } from "./bustle/folk";
import { signalLamps } from "./bustle/lamps";
import { shining } from "./driving/faults";
import { aimBeams, carLights, type Lit } from "./carLights";
import { cityLights } from "./cityLights";
import { cityLamps, stutters, type CityLamps, type Spill } from "./cityLamps";
import { abroad } from "./hours";
import { viewScale, type Crossings } from "./crossings";
import { covers, type DrivenTown } from "./driving/town";
import { light, lightThings, tumble, type Light, type Spot, type StreetThing } from "./driving/loose";
import type { Body } from "./driving/car";
import { bikeShare } from "./stations";
import { crowds, onGround, stations } from "./stationPlan";
import { forecourts } from "./fuel";
import { carsAtPumps, fuelStations, lightsOf, onEntrance, onForecourt } from "./fuelPlan";
import { bring, fileOf } from "./files";
import type { Area } from "./place";
import type { Look } from "./arrival";
import { worksOf, type SeasonWorks } from "./works/season";
import { crews, type Crews } from "./works/crew";
import type { Job } from "./works/setup";
import { worksites, type Worksites } from "./works/worksites";
import { zone } from "./zone";
import type { Named } from "./works/places";

/** What the player puts on when it snows. */
const parka: Dress = { coat: [0.03, 0.045, 0.06, 0.028], quilted: true, warm: true };

export type Life = Outfit &
  Surface & {
    cars: Car[];
    /** Posts that carry nothing but signs. */
    signs?: [x: number, z: number][];
  };
type Cut = { axis: T.Vector4; span: T.Vector4 };

/** Whether a place lies on the ground that the map knows in detail. */
const detailed = (x: number, z: number) => Math.abs(x) < 2030 && Math.abs(z) < 1775;

/** Everything that stands or lies between the house fronts. Loads after the first view. */
export function streetLife(
  area: Area,
  render: T.WebGLRenderer,
  heights: number[],
  snow: { value: number },
  cuts: Cut[],
  scans: ReturnType<typeof pavingScans>,
  pave: (islands: Point[][][], gaps: Point[][][]) => void,
  phone: boolean,
  changed: (shadows: boolean) => void,
  /** Readies the programs of a part before it is shown. */
  poised: (part: T.Object3D) => Promise<void>,
  work: Chores,
  crossings: Crossings,
  signal: AbortSignal,
  /** Where the view starts, which then need not wait for the rest of the district. */
  first?: Point,
  /** What the streets are called, to find those that the city names. */
  names: Named[] = [],
  sun = new T.Vector3(0, 1, 0),
  /** Where the trees of the city grow. */
  trees: readonly (readonly number[])[] = [],
  /** A car that comes from elsewhere. */
  visitor?: Look & { x: number; z: number; heading: number },
) {
  const group = new T.Group();
  const ground = (x: number, z: number) => pavementHeight(heights, x, z);
  const kerb = (x: number, z: number) => ground(x, z) + sidewalkRise;
  const mirror = reflections(render, () => changed(false));
  const eye = new T.Vector3(),
    facing = new T.Vector3();
  /** The height of the plain city around the map, once it is there. */
  let outer = ground;
  let sight: Sight | undefined,
    enlarged = 1;
  let cars: Awaited<ReturnType<typeof carFleet>> | undefined,
    things: ReturnType<typeof outfit> | undefined,
    road: ReturnType<typeof roadworks> | undefined,
    rented: ReturnType<typeof bikeShare> | undefined,
    pumps: ReturnType<typeof forecourts> | undefined,
    painted = true;
  // Where the viewer looks, and from how far; nothing is known before the first view.
  let view: [x: number, z: number, range: number] | undefined;
  const close = 165;
  let dark: Contact[] = [];
  const contacts = contactShadows(phone ? 500 : 1400);
  let winter: ReturnType<typeof winterStreets> | undefined;
  let flying: { shape: T.Mesh; way: ReturnType<typeof tumble> }[] = [];
  const axis = new T.Vector3();
  // The car that someone drives, and what is dark under it and under those it pushes.
  let ridden: Ride | undefined;
  const beneath = contactShadows(160),
    shade = carShade(64);
  // The traffic and the people, who only go about while someone plays.
  let about: Bustle | undefined,
    folk: Company | undefined,
    // The one whom the player moves on foot, and where they are.
    star: Hero | undefined,
    self: Person | undefined,
    lamps: ReturnType<typeof signalLamps> | undefined,
    playing = false;
  const most = usual(phone),
    many = { ...most },
    beams = carLights(80, snow);
  let lit: CityLamps | undefined,
    spilled: Spill[] = [];
  beams.visible = false;
  const bikesAbout = bicycles(most.bicycles + mostFallen);
  bikesAbout.visible = false;
  beneath.visible = shade.visible = false;
  // Where a walker was set down, and what is kept out of that first picture.
  let landed: ReturnType<typeof clearing> | undefined;
  /** A tall car with a slower engine. */
  const isVan = (car: number) =>
    cars!.heights[Math.floor(cars!.fleet.row(car)[4])] > 1.8;
  // Someone on foot never stands inside a car.
  const crowded = (x: number, z: number, heading: number) =>
    // Nor does the player, who walks around it.
    !(self && !self.within) &&
    // The one that is driven stays, even with the eye above its bonnet.
    !(ridden && Math.hypot(x - ridden.me.x, z - ridden.me.z) < 0.5) &&
    inCar(eye, x, z, heading);
  function arrange() {
    const walking = view?.[2] === 0;
    if (landed && (!walking || landed.left(eye.x, eye.z))) landed = undefined;
    if (sight)
      cars?.follow(
        sight,
        eye,
        landed?.car ??
          // A car left behind at speed is out of the way by itself.
          (walking && Math.abs(ridden?.pace ?? 0) < 4 ? crowded : undefined),
        enlarged,
      );
    rented?.follow(eye);
    pumps?.follow(eye);
    yards?.follow(eye);
    gather();
    if (!things || !road || !view) return;
    const [x, z, range] = view;
    road
      .follow([x, z], range)
      ?.then((came) => came && !signal.aborted && changed(false))
      .catch((e) => console.warn("Marks on the streets unavailable", e));
    things.visible = road.details.visible = range < close;
    if (things.visible) road.focus(x, z);
    // Whoever drives gets what lies ahead in time.
    const lead = (ridden?.pace ?? 0) > 4 ? 20 : 0;
    if (things.visible) things.focus(x + facing.x * lead, z + facing.z * lead, landed?.thing);
    if (winter) {
      if (things.visible) winter.focus(x, z);
      else winter.visible = false;
    }
    touch(x, z);
  }
  function underCar(c: Float32Array, strength: number): Contact {
    const [long, wide] = cars!.halves[Math.floor(c[4])];
    return [
      ...c.slice(0, 4),
      long - 0.12,
      wide - 0.06,
      c[6],
      c[7],
      0.86 * strength,
      0.34,
    ];
  }
  let touched = "";
  // Where things meet the ground near the viewer. It reaches far enough to stay for some metres.
  function touch(x: number, z: number) {
    contacts.visible = Boolean(cars) && view![2] < close * 1.6;
    if (!cars || !contacts.visible) return;
    const now = [Math.round(x / 6), Math.round(z / 6), cars.stirs(), snow.value, flying.length, landed ? 1 : 0].join();
    if (now === touched) return;
    touched = now;
    const reach = phone ? 70 : 130;
    const strength = 1 - 0.3 * snow.value;
    contacts.set([
      ...cars.around(x, z, reach).map((c) => underCar(c, strength)),
      ...[...dark, ...under].filter(
        ([u, , v]) =>
          Math.abs(u - x) < reach * 0.6 &&
          Math.abs(v - z) < reach * 0.6 &&
          !landed?.thing(u, v) &&
          !things?.gone(u, v),
      ),
    ]);
  }
  let solid: Life | undefined;
  // The works in the streets, for the snowy and for the green half of the year.
  let yards: Worksites | undefined,
    snowy: boolean | undefined,
    listed: SeasonWorks | undefined,
    loose: ReturnType<typeof lightThings> | undefined,
    around: DrivenTown | undefined,
    sitting: ((x: number, z: number, room: number) => readonly Seat[]) | undefined,
    walled: unknown;
  // Those who work there, fetched when someone first comes near.
  let bodies: Promise<void> | undefined,
    workers: Crowd<Job> | undefined,
    gangs: Crews | undefined;
  /** Draws the crews near the eye, who only move while someone plays. */
  function gather() {
    if (!yards || !sight || !view) return;
    const seen = view[2] < close * 1.6 && yards.around(eye.x, eye.z, workersFar).length > 0;
    if (workers) {
      workers.visible = seen;
      if (seen) workers.draw(gangs!.figures(eye.x, eye.z, workersFar), eye, sight, sun);
      return;
    }
    if (!seen) return;
    bodies ??= crowd<Job>(phone, signal, ["crew", "crew"])
      .then(async (made) => {
        await poised(made);
        signal.throwIfAborted();
        group.add((workers = made));
        gangs = crews(made.models, (x, z, raised) => (raised ? kerb : ground)(x, z));
        gangs.send(yards!.sites());
        gather();
        changed(false);
      })
      .catch((e) => {
        if (!signal.aborted) console.warn("Street crews unavailable", e);
      });
  }
  const workersFar = phone ? 90 : 150;
  const known = new Map<boolean, Promise<SeasonWorks>>();
  const last: { x: number; z: number; car?: number } = { x: 0, z: 0 };
  /** Shows the works of the season, once the streets are there. */
  async function dress(winter: boolean) {
    snowy = winter;
    if (!solid || !cars) return;
    if (!known.has(winter)) {
      const raised = covers(solid.islands.map(([kerb]) => [kerb]));
      known.set(winter, worksOf(winter, solid.axes, names, raised, area, zone, signal, [...uprights(solid), ...trees.map(([x, z]): Upright => [x, z, 0.3])]));
    }
    const now = await known.get(winter)!;
    if (!yards) {
      const made = await worksites(ground, snow, mirror, phone);
      if (signal.aborted) return made.dispose();
      await poised(made);
      if (yards) made.dispose();
      else group.add((yards = made));
    }
    if (signal.aborted || snowy !== winter || listed === now) return;
    listed = now;
    // Those on their way stop, and set out again around the works.
    about?.rest();
    yards.show(now.sites);
    gangs?.send(now.sites);
    const { fleet } = cars;
    // Those that made way for the other season's works stand in their places again first.
    cars.makeWay([], []);
    const taken = new Set(now.sites.flatMap((w) => fleet.nearby(w.x, w.z, w.reach + 14)));
    cars.makeWay(
      [...taken].filter((n) => {
        const [x, , z] = fleet.row(n);
        return n !== ridden?.car && n !== guest && yards!.clears(x, z);
      }),
      now.sites.flatMap((w) => w.cars),
    );
    loose = lightThings(yards.light());
    under = yards.contacts();
    touched = "";
    if (about || laying) {
      about = undefined;
      live().then(() => playing && about!.start(last.x, last.z, last.car), aside);
    }
    arrange();
    changed(true);
  }
  let under: Contact[] = [],
    guest: number | undefined;
  const aside = (e: unknown) => {
    if (!signal.aborted) console.warn("The streets stay empty", e);
  };
  /** The streets that are being worked out. */
  let laying: Promise<void> | undefined;
  /** Sets everyone on the streets as they are now, while the page goes on drawing. */
  function live() {
    const mine = lay(() => mine === laying);
    return (laying = mine);
  }
  async function lay(latest: () => boolean) {
    const town = around!;
    if (yards && walled !== yards.sites()) {
      walled = yards.sites();
      town.fence(yards.walls());
    }
    const made = await inTurns(
      gathered(
        solid!,
        cars!.fleet,
        cars!.restless,
        town,
        many,
        () => snow.value > 0.5,
        Math.random,
        onGround,
        sitting,
        yards?.passing(),
      ),
      signal,
    );
    await inTurns(made.settle(last.x, last.z), signal);
    // What stands in the streets changed meanwhile, so they are being worked out again.
    if (!latest()) return laying;
    if (folk) made.populateWith(folk.shapes, folk.lies);
    made.darken(signalsOut);
    about = made;
    laying = undefined;
  }
  async function load() {
    const [file, faces, sights] = await Promise.all([
      bring(fileOf("/district/streetlife.bin"), { signal }),
      signFaces(phone, signal),
      perhaps("/signs/wayside.bin", signal).then((found): Wayside => found ?? { signs: [], boards: [], lines: [] }),
    ]);
    if (!file.ok) return;
    const life: Life = await unpacked(file);
    signal.throwIfAborted();
    // A car never blocks the driveway of a drawn home.
    // Nor does one stand on the bank beside a sunken road.
    const steep = (x: number, z: number) =>
      Math.hypot(
        ground(x + 2, z) - ground(x - 2, z),
        ground(x, z + 2) - ground(x, z - 2),
      ) > 0.56;
    const free = life.cars.filter(
      ([x, z, h]) =>
        !steep(x, z) &&
        !crowds(x, z, h) &&
        !onForecourt(x, z, 1) &&
        // Whoever comes from elsewhere finds the road free.
        !(visitor && Math.hypot(x - visitor.x, z - visitor.z) < 6) &&
        !cuts.some(({ axis, span }) => {
          const u = (x - axis.x) * axis.z + (z - axis.y) * axis.w,
            v = (z - axis.y) * axis.z - (x - axis.x) * axis.w;
          return (
            Math.abs(u) < span.x + 2.3 &&
            v > 0 &&
            v < Math.max(span.z, span.w) + 3
          );
        }),
    );
    free.push(...carsAtPumps().filter(([x, z]) => detailed(x, z)));
    const own: Car[] = visitor ? [[visitor.x, visitor.z, visitor.heading, 0, 0, 0]] : [];
    cars = await carFleet([...free, ...own], ground, snow, mirror, phone, crossings, signal);
    if (visitor) {
      guest = free.length;
      cars.fleet.row(guest).set([visitor.shape, visitor.paint], 4);
      if (visitor.worn) cars.fleet.marks?.wear(guest, visitor.worn);
    }
    const plan = signPlan(life, sights);
    things = outfit(life, { faces, plan }, ground, snow, mirror, phone, work, crossings);
    rented = bikeShare(stations, ground, snow, mirror, phone);
    pumps = forecourts(fuelStations, (x, z) => (detailed(x, z) ? ground : outer)(x, z), detailed, snow, mirror, phone, work);
    const base = (
      rows: number[][],
      long: number,
      wide: number,
      strength: number,
      reach: number,
      rise = sidewalkRise,
    ) =>
      rows.map(([x, z, h = 0]) => [
        x,
        ground(x, z) + rise,
        z,
        h,
        long,
        wide,
        0,
        0,
        strength,
        reach,
      ]);
    dark = [
      ...base(life.lamps, 0.13, 0.13, 0.6, 0.2),
      ...base(life.signals, 0.12, 0.12, 0.6, 0.2),
      ...base(life.stops, 0.04, 0.04, 0.55, 0.12),
      ...base(life.poles, 0.16, 0.16, 0.6, 0.24, 0),
      ...base(life.hydrants, 0.13, 0.13, 0.65, 0.2),
      ...base(life.post, 0.26, 0.26, 0.7, 0.22),
      ...base(life.bins, 0.33, 0.27, 0.75, 0.2, 0.02),
    ];
    const cleared = cars;
    winter = winterStreets(
      life,
      ground,
      (x, z) =>
        cleared
          .around(x, z, phone ? 75 : 115)
          .map((c) => [c[0], c[2], c[3], ...cleared.halves[Math.floor(c[4])]]),
      (x, z) =>
        onGround(x, z, 0.3, (s) => s.winter) ||
        onEntrance(x, z) ||
        cuts.some(({ axis, span }) => {
          const u = (x - axis.x) * axis.z + (z - axis.y) * axis.w,
            v = (z - axis.y) * axis.z - (x - axis.x) * axis.w;
          return (
            Math.abs(u) < span.x + 0.5 &&
            v > -0.5 &&
            v < Math.max(span.z, span.w) + 3
          );
        }),
      snow,
      scans,
      phone,
      work,
    );
    road = roadworks(
      life,
      ground,
      () => free.map(([x, z, h]): [number, number, number] => [x, z, h]),
      snow,
      scans,
      phone,
      work,
    );
    // The squares close by first, and the others as soon as someone looks.
    await road.follow(first ?? [0, 0], 0, first ? 120 : Infinity);
    signal.throwIfAborted();
    pave(life.islands, life.gaps);
    road.setPaint(painted);
    lit = cityLamps(life.lamps, ground, sidewalkRise, fuelStations.flatMap(lightsOf));
    lit.spill(spilled);
    await mirror.first;
    const parts = [
      cars,
      things,
      rented,
      pumps,
      road,
      contacts,
      beneath,
      shade,
      winter,
      bikesAbout,
      beams,
      lit,
    ];
    await Promise.all(parts.map(poised));
    signal.throwIfAborted();
    group.add(...parts);
    solid = { ...life, signs: plan.posts };
    arrange();
    changed(true);
    if (snowy !== undefined)
      dress(snowy).catch((e) => {
        if (!signal.aborted) console.warn("Street works unavailable", e);
      });
    return { bikes: bikeStands(life), posts: uprights(life) };
  }
  const bikes = load().catch((e) => {
    if (!signal.aborted) console.warn("Street life unavailable", e);
    return undefined;
  });
  signal.addEventListener("abort", () => {
    cars?.dispose();
    things?.dispose();
    rented?.dispose();
    pumps?.dispose();
    yards?.dispose();
    workers?.dispose();
    road?.dispose();
    mirror.dispose();
    folk?.dispose();
    star?.dispose();
    lamps?.dispose();
    bikesAbout.dispose();
    beams.dispose();
    lit?.dispose();
  });
  /** Fetches the one whom the player moves, and then the people, the first time that someone plays. */
  async function invite() {
    const one = await hero(phone, signal);
    await poised(one);
    signal.throwIfAborted();
    group.add(one);
    one.visible = false;
    star = one;
    const mine = await company(phone, one.moves, signal);
    await poised(mine);
    signal.throwIfAborted();
    group.add(mine);
    mine.visible = playing;
    folk = mine;
    about?.populateWith(mine.shapes, mine.lies);
  }
  const lampsOut = new Set<number>();
  // Those that flicker, and since when.
  const dying = new Map<number, number>();
  function putOut(lamp: number, out: boolean) {
    dying.delete(lamp);
    if (out) {
      lampsOut.add(lamp);
      if (cityLights.nightNow.value[0] > 0) dying.set(lamp, 0);
    } else lampsOut.delete(lamp);
    lit?.darken(lampsOut);
  }
  function flicker(dt: number) {
    for (const [lamp, before] of dying) {
      const age = before + dt;
      dying.set(lamp, age);
      if (age > 1) dying.delete(lamp);
      if (stutters(age)) lampsOut.delete(lamp);
      else lampsOut.add(lamp);
    }
    lit?.darken(lampsOut);
  }
  // The signals that lie on the ground, whose crossings are everyone's turn to stop.
  const signalsOut = new Set<Signal>();
  function darken(signal: Signal, out: boolean) {
    if (out) signalsOut.add(signal);
    else signalsOut.delete(signal);
    about?.darken(signalsOut);
    lamps?.renew();
  }
  return Object.assign(group, {
    /** Where racks and rented bicycles stand. */
    bikes,
    /** What is drawn and set into the pavement, once it is there. */
    markings: () => (road ? [road] : []),
    /** Moves the detail to the viewer. Called before each new view is drawn. */
    follow(
      camera: T.PerspectiveCamera,
      seen: Sight,
      x: number,
      z: number,
      range: number,
    ) {
      eye.copy(camera.position);
      camera.getWorldDirection(facing).setY(0).normalize();
      sight = seen;
      enlarged = viewScale(render.domElement.height / render.getPixelRatio(), camera.fov);
      view = [x, z, range];
      arrange();
    },
    /** Keeps the sight clear from where a walker is set down to the front they came for. */
    land(at: Point, front?: [Point, Point]) {
      landed = clearing(at, front, eye);
    },
    /** The cars, and the records of what stands on the sidewalks, once they are there. */
    street() {
      return cars && solid && { fleet: cars.fleet, things: solid };
    },
    /** The number of the car that came from elsewhere, once it is there. */
    guest: () => guest,
    /** What a car can knock over on the sidewalks, once it is there. */
    breakables(breaker: Breaker): Breakables | undefined {
      const outfit = things;
      if (!solid || !outfit) return;
      const { lamps } = solid;
      return {
        ...sidewalkThings(solid, (kind, row, one) => {
          const key = kind + row.join();
          if (kind !== "lamps" && kind !== "poles" && kind !== "signals")
            return breaker.fell({ key, heading: row[2] ?? 0, ...outfit.knock(kind, row) }, one);
          const { show, moved, ...rest } = outfit.upright(kind, row);
          breaker.topple(
            {
              ...rest,
              key,
              show(on) {
                show(on);
                if (kind === "lamps") putOut(lamps.indexOf(row as Life["lamps"][number]), !on);
                else if (kind === "signals") darken(row, !on);
              },
              moved,
            },
            one,
          );
        }),
        samples: outfit.samples(),
      };
    },
    /** What a car can knock over at the stations of rented bicycles, once they are there. */
    rentals: (breaker: Breaker) => rented?.breakables(breaker),
    /** What a car can knock over at the fuel stations, once they are there. */
    fuel: (breaker: Breaker) => pumps?.breakables(breaker),
    /** Tells how high the ground is beyond the map. */
    beyond(height: (x: number, z: number) => number) {
      outer = height;
      pumps?.settle();
    },
    /** The fences around the works in the streets. */
    worksites: (breaker: Breaker) => yards?.breakables(breaker),
    /** Lets the wires that others hang on the poles move along with them. */
    wired: (others: Wiring) => things?.wired(others),
    /** Where cables tore since this was last asked. */
    torn: () => things?.torn() ?? [],
    /** The street lamps that lie on the ground, by their number in the list. */
    lampsOut,
    /** The station of rented bicycles that a look meets first. */
    rented: (ray: T.Ray, limit: number) => rented?.pick(ray, limit),
    /** The street works that a look meets first. */
    works: (ray: T.Ray, limit: number) => {
      const site = yards?.pick(ray, limit);
      return site && { site, date: listed!.date, live: listed!.live };
    },
    /** Takes what a car touches of the street works out of its way. */
    struck: (by: Body) => loose?.struck(by) ?? [],
    /** Sends something light flying before a car. */
    knockOver(kind: Light, row: Spot, by: Body) {
      if (!things) return;
      const shape = yards?.holds(kind) ? yards.loosen(kind, row) : things.loosen(kind as StreetThing, row);
      group.add(shape);
      flying.push({
        shape,
        way: tumble(by, row[0], row[1], light[kind].thick),
      });
    },
    /** Moves on what flies. Says how many things came to rest, or nothing without any. */
    tumble(dt: number) {
      const before = flying.length;
      if (!before) return;
      flying = flying.filter(({ shape, way }) => {
        const moving = way.advance(dt);
        axis.set(Math.sin(way.way), 0, Math.cos(way.way));
        shape.position.set(
          way.x,
          ground(way.x, way.z) + 0.02 + way.lift,
          way.z,
        );
        shape.quaternion.setFromAxisAngle(axis, -way.tilt);
        shape.updateMatrixWorld(true);
        return moving;
      });
      return before - flying.length;
    },
    /** Fetches what the streets could begin without. */
    async complete() {
      await cars?.complete();
    },
    /** Fills the streets around a place with traffic and people, who then go about by themselves. */
    async wake(
      town: DrivenTown,
      x: number,
      z: number,
      car: number,
      /** Where people can sit within so many metres. */
      seats: (x: number, z: number, room: number) => readonly Seat[],
    ) {
      if (!cars || !solid || playing) return;
      around = town;
      sitting = seats;
      Object.assign(last, { x, z, car });
      if (!about) await (laying ?? live());
      if (!lamps) {
        const signals = signalLamps(about!.turns.values(), kerb, phone ? 40 : 60);
        signals.visible = false;
        lamps = signals;
        await poised(signals);
        signal.throwIfAborted();
        group.add(signals);
        invite().catch((e) => {
          if (!signal.aborted) console.warn("People unavailable", e);
        });
      }
      playing = true;
      about!.start(x, z, car);
      lamps!.visible = bikesAbout.visible = beams.visible = true;
      if (folk) folk.visible = true;
    },
    /** The recordings and the shape of the one whom the player moves, once they are there. */
    star: () => star,
    /** What the shape of a car says about its seats, and its doors. */
    cabin: (car: number) => cars!.cabin(car),
    open: (...to: Parameters<NonNullable<typeof cars>["open"]>) => cars!.open(...to),
    /** A car in the traffic waits for the player, and is theirs once they open its door. */
    halt: (car: number) => about?.halt(car),
    oust: (car: number, spot: Point) => about?.oust(car, spot),
    /** Whether the streets are alive. */
    playing: () => playing,
    /** The cars on their way, for the ear. */
    passers(): Passer[] {
      if (!about || !cars || !playing) return [];
      return [...about.movers].flatMap(({ kind, slot, x, z, heading, pace }) =>
        kind === "car"
          ? {
              id: slot,
              x,
              z,
              vx: Math.cos(heading) * pace,
              vz: -Math.sin(heading) * pace,
              van: isVan(slot),
            }
          : [],
      );
    },
    isVan,
    /** The nearest signals with a green light for people on foot. */
    crossing(x: number, z: number) {
      if (!about || !playing) return;
      let least = 45,
        best: { x: number; z: number } | undefined;
      for (const turn of about.turns.values())
        for (const [u, v, , , group] of turn.signals) {
          const away = Math.hypot(u - x, v - z);
          if (away > least || blind(turn) || walkLeft(turn, group, about.clock()) < 6) continue;
          least = away;
          best = { x: u, z: v };
        }
      return best;
    },
    /** Who was hit since the last question. */
    knocks: () => about?.knocks() ?? [],
    /** How fast a car goes that someone else drives. */
    speedOf: (car: number) => about?.speedOf(car),
    /** Sends everyone home. */
    hush() {
      if (!playing) return;
      playing = false;
      about?.rest();
      cars!.steer(-1, []);
      beneath.visible = shade.visible = bikesAbout.visible = beams.visible = false;
      aimBeams();
      lamps!.visible = false;
      cars!.open(-1, 0);
      self = undefined;
      if (star) star.visible = false;
      if (folk) folk.visible = false;
    },
    /**
     * Moves everyone on around the viewer, with the car that they drive if they do. Says who honks
     * or rings.
     */
    advance(
      dt: number,
      ride: Ride | undefined,
      x: number,
      z: number,
      seen: Sight,
      { direction: sun, share }: { direction: T.Vector3; share: number },
      /** The cars that were hit and slide. */
      pile: Pile,
      /** The player, on foot or at the wheel. */
      who?: Person,
      /** What fell over and lies about. */
      lying: readonly Round[] = [],
    ) {
      if (dying.size) flicker(dt);
      if (!cars || !about || !playing) return [];
      ridden = ride;
      Object.assign(last, { x, z, car: ride?.car });
      self = who;
      if (ride || who) landed = undefined;
      const honks = about.advance(dt, x, z, ride, (...at) => seen.sees(...at), pile, lying);
      const going = [
        ...new Set([
          ...(ride ? [ride.car] : []),
          ...pile.awake.keys(),
          ...about.moving(),
        ]),
      ];
      cars.steer(ride?.car ?? -1, going, ride?.helm);
      const { fleet, halves, heights, lampHeights } = cars;
      const near = going
        .map((n) => (ride && n === ride.car ? ride.footing : (pile.awake.get(n)?.footing ?? fleet.row(n))))
        .filter((row) => Math.hypot(row[0] - x, row[2] - z) < (phone ? 70 : 130));
      shade.lay(
        near.map((row) => {
          const model = Math.floor(row[4]);
          return [row, halves[model], heights[model]];
        }),
        sun,
        share,
      );
      const strength = 1 - 0.3 * snow.value;
      const figures = about.figures();
      const riders = folk ? about.bicycles() : [];
      beneath.set([
        ...near.map((row) => underCar(row, strength)),
        ...figures.map(({ x, y, z, heading, move }) =>
          move === "ride"
            ? [x, y, z, heading, 0.8, 0.02, 0, 0, 0.45 * strength, 0.16]
            : [x, y, z, heading, 0.17, 0.13, 0, 0, 0.6 * strength, 0.2],
        ),
        // Bicycles that lie in the street.
        ...riders
          .filter(({ roll = 0 }) => Math.abs(roll) > 1)
          .map(({ x, y, z, heading, roll = 0 }): Contact => {
            const aside = Math.sign(roll) * 0.4;
            return [x + Math.sin(heading) * aside, y, z + Math.cos(heading) * aside, heading, 0.75, 0.3, 0, 0, 0.4 * strength, 0.25];
          }),
        ...(who && !who.within && !who.unseen
          ? [[who.x, who.y, who.z, who.heading, 0.17, 0.13, 0, 0, 0.6 * strength, 0.2] as Contact]
          : []),
      ]);
      folk?.draw(figures, about.dogs(), dt, eye, seen, sun);
      gangs?.advance(dt, ride?.me);
      gather();
      if (star) {
        star.visible = Boolean(who);
        if (who) {
          who.dress = snow.value > 0.5 ? parka : undefined;
          star.draw([who], eye, seen, sun);
        }
      }
      bikesAbout.draw(riders);
      const own = ride?.footing;
      const now = about.clock();
      const carLit = (row: Float32Array, car: number): Lit => {
        const lamps = fleet.marks?.harm(car)?.faults.lamps;
        const model = Math.floor(row[4]),
          [long, wide] = halves[model];
        const braking = row === own ? Boolean(ride!.helm.braking) : Math.floor(row[5] / 32) === 1;
        return { x: row[0], y: row[1], z: row[2], heading: row[3], slope: row[6], long, wide, tall: lampHeights[model], braking, own: row === own, shine: lamps?.map((f) => shining(f, now)) };
      };
      beams.draw([
        ...going.map((n) => carLit(ride && n === ride.car ? ride.footing : (pile.awake.get(n)?.footing ?? fleet.row(n)), n)),
        ...riders.map(({ x, y, z, heading, slope }): Lit => ({ x, y, z, heading, slope, long: 0.62, wide: 0, tall: 1.7, braking: false })),
      ]);
      aimBeams(own && carLit(own, ride!.car));
      lamps!.show(x, z, phone ? 85 : 125, about.clock());
      return honks.map(({ kind, slot, x, z }) => ({ id: slot, x, z, bell: kind === "bicycle" }));
    },
    /** The light that shop windows throw on the sidewalk. */
    spill(rows: Spill[]) {
      spilled = rows;
      lit?.spill(rows);
    },
    /** Rolls out the light of the street lamps around the viewer. Says whether more of it shows. */
    lightUp: (x: number, z: number, most: number) => lit?.follow(x, z, most) ?? false,
    /** Fewer people and cars are about late at night. */
    keepHours(hour: number) {
      const share = abroad(hour);
      many.cars = Math.round(most.cars * share.cars);
      many.people = Math.round(most.people * share.people);
      many.bicycles = Math.round(most.bicycles * share.bicycles);
    },
    setPaint(on: boolean) {
      painted = on;
      road?.setPaint(on);
    },
    setSeason(season: Season, sky: Sky) {
      mirror
        .show(sky, season === "winter" ? 1 : 0)
        .catch(() => console.warn("Reflections unavailable"));
      rented?.follow(eye);
      const winter = season === "winter";
      if (winter !== snowy)
        dress(winter).catch((e) => {
          if (!signal.aborted) console.warn("Street works unavailable", e);
        });
    },
  });
}
