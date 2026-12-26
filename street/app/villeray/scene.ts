import { tourFrames } from "./trial";
import { addressOf, forget, keep, live, type Resumed, type Stance } from "./keepsake";
import { seasonFrom, type Season } from "./seasons";
import { treeInfo, pickTree, type Forest } from "./forest";
import { daylight } from "./light";
import { skyDome } from "./sky";
import { daytime } from "./daytime";
import { clockFace, hourFrom } from "./hours";
import type { Told } from "./TimeOfDay";
import { Sight } from "./sight";
import { castHidden, fixtures, screenOff } from "./screened";
import { breath } from "./breath";
import { chores, type Chore } from "./chores";
import { cornersOf } from "./corners";
import { crossings } from "./crossings";
import { trimmed } from "./lean";
import { lighten } from "./uploads";
import { cadence, speck } from "./cadence";
import { countsDown, facing as counting, leaning, turns } from "./depths";
import { film } from "./film";
import { fineness, hideUnseen, knowingIn } from "./pieces";
import { around as cityAround, type CityBeyond } from "./around";
import { border, zone } from "./zone";
import { zoneWall, type ZoneWall } from "./zoneWall";
import { models } from "./landmarks/index";
import { areaOf, factsOf, type Area } from "./place";
import { bring, bringAhead, fileOf, filesIn, kitOf, letGo } from "./files";
import { heldMeanwhile, motionOf, type Arrival, type Departure } from "./arrival";
import { entered, goesOn, nearest as nearestOf, neighboursOf, type Neighbour } from "./neighbours";
import { gestures, glide } from "./navigation";
import { watchOver } from "./survival";
import {
  shopRange,
  signTarget,
  visibleStores,
  frontKey,
} from "./shops";
import { shopStreet } from "./storefront";
import { network, signs, signSheet, pickPole } from "./streetFurniture";
import type { Park } from "./park";
import type { Outskirts } from "./outskirts";
import { streetLife } from "./streetLife";
import { tell } from "./works/tell";
import { backLanes } from "./lanes";
import type { Breakables, Breaker } from "./driving/breaking";
import { wreckage } from "./driving/wreckage";
import { body } from "./driving/car";
import { scars, type Scars } from "./driving/scars";
import type { Broken } from "./driving/strength";
import {
  pickRoute,
  routeCenter,
  nearestPole,
  type Streets,
  type Pole,
} from "./curb";
import { pavementHeight, sidewalkRise, type Approach, type Yard } from "./slabs";
import { middleOf, onForecourt } from "./fuelPlan";
import { trunkOf, trunks } from "./driving/posts";
import { fallout } from "./driving/fallout";
import { lumber, type Lumber } from "./driving/lumber";
import { knockedOver, lightThings } from "./driving/loose";
import { pileup, type Pile } from "./driving/pile";
import { carToTake, ride, roofAt, type Ride } from "./driving/ride";
import { notches, radio, roughen, turnRadio } from "./driving/radio/knob";
import { carSound, noSound, type CarSound } from "./driving/sound";
import { views, type Bulk, type Shot } from "./driving/follower";
import { turnBetween } from "./driving/springs";
import type { Knock } from "./bustle/mishaps";
import { benches, stoops } from "./bustle/seats";
import { floors } from "./onfoot/floors";
import { flow, sights } from "./onfoot/over";
import { player, type Player } from "./onfoot/player";
import { takes } from "./onfoot/seat";
import type { Box, Ways, Wish } from "./onfoot/stroll";
import { beside, gazedAt, gazeNow, setGaze, type Gaze } from "./driving/gaze";
import {
  curved,
  gazed,
  motorsOf,
  pads,
  strolled,
  rumble,
  shakeOf,
  type Hands,
  type Make,
} from "./driving/pad";
import { whirl } from "./driving/whirl";
import { aftermath, type Aftermath } from "./driving/aftermath";
import { sparks, type Sparks } from "./driving/sparks";
import { drivenTown, type DrivenTown } from "./driving/town";
import { pavement } from "./pavement";
import * as T from "three";
import { hangPictures, Pictures, sharpen } from "./pictures.ts";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { perhaps, unpacked } from "./unpacked";
import {
  atStreet,
  entranceView,
  distance,
  facades,
  height,
  inside,
  places,
  search,
  type Place,
  type Point,
  type Roof,
  frontHeight,
} from "./geo";
import {
  cutDriveways,
  bindDrawings,
  frontageFrame,
  frontages,
  type Sign,
} from "./facades";
import { show } from "./homes";
import { mason } from "./mason";
import { touched } from "./touch";
import { settleTown } from "./town";
import { labelAnchors, placeLabels, type Label } from "./streetNames";
import { buildings, frontsUpTo } from "./blocks";
import { terrain, detailing, observedFronts } from "./model";
import { gardens, raise } from "./gardens";
import { wallSurfaces } from "./surfaces";
import { lettering as signLettering } from "./lettering";
import {
  mainFace,
  observations,
  streetEye,
  framing,
  type Observation,
} from "./observations";
/** What the hands are on, and what the driver sees of it. */
export type Helmed = {
  device: Make | "keys";
  paused: boolean;
  /** The browser plays no sound before a key, a click or a tap. */
  silent: boolean;
  /** The game is paused, and the car has been in a crash. */
  hurt: boolean;
  /** The hurt parts of the car as one number, and whether it will never run again. */
  sign: number;
  dead: boolean;
  gaze: Gaze;
  /** The player goes on foot, and whether there is a car to get into. */
  afoot: boolean;
  offered: boolean;
};
/** Names of an area that its map does not have, and those to suggest. */
export type Spots = { explore: Place[]; also: Place[]; about: string[] };
/** The dials of the car: speed in metres per second, the gear and the share of the red line. */
export type Dials = { pace: number; gear: number; revs: number };
/** Shows an area of the city, until the signal. */
export async function start(
  area: Area,
  canvas: HTMLCanvasElement,
  lettering: HTMLCanvasElement,
  select: (p: Place | null) => void,
  /** Hears about each new view. Whoever drives also has dials. */
  position: (angle: number, flat: boolean, street: boolean, dials?: Dials) => void,
  signal: AbortSignal,
  records: Observation[] = [],
  municipalOn = true,
  /** Hears that the graphics chip was lost, and where someone was driving. */
  lost: (at?: Point) => void = () => {},
  resumed?: Resumed,
  /** Where to wait at the wheel of a parked car, for whoever asks for nothing else. */
  seat?: Point,
  /** Who comes from the area beside this one, instead of either. */
  arrival?: Arrival,
) {
  if (arrival) resumed = arrival;
  if (arrival && !arrival.stance) seat = arrival.spot;
  // What nobody misses in the first picture then comes after it.
  const hasty = Boolean(seat ?? arrival);
  // What someone holds down on the way counts as soon as the streets are there.
  const settled = new AbortController();
  const keys = arrival?.keys ?? new Set<string>();
  if (arrival) heldMeanwhile(keys, window, AbortSignal.any([signal, settled.signal]));
  const phone = Math.min(screen.width, screen.height) < 600;
  // Some people get sick from a picture that shakes.
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const { frail, falter } = watchOver(sessionStorage, document, window, signal);
  live(sessionStorage, window, signal);
  raise();
  filesIn(area.base);
  // A phone shows no more than a quarter of the full photograph's pixels.
  // Asked for at once, so that nothing waits for something it does not need.
  const packed = (path: string) =>
    bring(fileOf(path), { signal }).then((file) => {
      if (!file.ok) throw Error("Missing " + path);
      return file.arrayBuffer();
    });
  const noted = async (path: string) => {
    const file = await bring(path, { signal });
    return file.ok ? file.json() : undefined;
  };
  const facts = factsOf(area, noted),
    spots: Promise<Partial<Spots> | undefined> = noted(fileOf("/place/spots.json")).catch(() => undefined);
  const spare = (path: string) => packed(path).catch(() => undefined);
  const drawn = (name: string) =>
    records.length ? undefined : spare(`/district/${name}.bin`);
  const district = packed("/district/district.bin"),
    stores = spare("/district/shops.bin"),
    grounds = spare("/district/grounds.bin"),
    homes = drawn("homes");
  const crew = mason(
    { facts, district: district.catch(() => undefined), shops: stores, grounds, homes },
    records,
    phone,
    signal,
    location.origin + area.base,
  );
  const [
    town,
    texture,
    streetFile,
    forestFile,
    bark,
    yardRecords,
    facing,
    yardTrees,
  ] = await Promise.all([
    settleTown({ facts, district, shops: stores, grounds, homes }),
    new Pictures().loadAsync(fileOf("/district/ground-first.webp")).then((map) => {
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 8;
      return map;
    }),
    bring(fileOf("/district/streets.bin"), { signal }),
    bring(fileOf("/greenery/forest.bin"), { signal }),
    new Pictures().loadAsync("/greenery/bark.webp").then((map) => {
      map.wrapS = map.wrapT = T.RepeatWrapping;
      map.repeat.set(1, 3);
      return map;
    }),
    perhaps("/greenery/yards.bin", signal),
    wallSurfaces().catch(() => undefined),
    perhaps("/greenery/yard-trees.bin", signal).catch(() => undefined),
  ]);
  const { data, fields, shops, edges } = town;
  const { homes: faces, lent, plans, hedges, walks } = town.town;
  const forest: Forest = await unpacked(forestFile);
  if (forest.records.length !== data.trees.length)
    throw Error("Tree inventory does not match the map");
  // The inventory leaves some trees at the middle of their park, on artificial turf.
  const turf = fields?.outlines.turf ?? [];
  forest.records.forEach((record, i) => {
    const [x, z] = data.trees[i];
    if (turf.some((rings) => inside([x, z], rings)) || onForecourt(x, z))
      record[4] = record[5] = 0.01;
    data.trees[i][2] = record[4];
  });
  const streets: Streets = await unpacked(streetFile);
  signal.throwIfAborted();
  let retail = true;
  const world = new T.Scene();
  world.matrixWorldAutoUpdate = world.matrixAutoUpdate = false;
  const render = new T.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: "high-performance",
    reversedDepthBuffer: true,
  });
  const downward = countsDown(render);
  const upright = leaning(render.getContext() as WebGL2RenderingContext, downward);
  // The first to hear of the end, while the materials still know what they are drawn with.
  signal.addEventListener("abort", () => {
    // Work that is still under way draws nothing any more.
    render.render = render.compile = () => new Set<T.Material>();
    // three.js keeps a table for the whole page, as some parts of the city do with their patterns.
    // Each of those refers to every chip that has a copy, and through it to all that was drawn.
    const pictures = new Set<T.Texture>();
    world.traverse((m) => {
      if (!(m instanceof T.Mesh)) return;
      for (const material of [m.material, m.customDepthMaterial ?? []].flat()) {
        const { uniforms = {} } = render.properties.get(material) as { uniforms?: Record<string, T.IUniform> };
        for (const { value } of Object.values(uniforms)) for (const one of [value].flat()) if (one instanceof T.Texture) pictures.add(one);
      }
    });
    for (const picture of pictures) picture.dispose();
  });
  const order = turns(downward);
  if (order) {
    render.setOpaqueSort(order.opaque);
    render.setTransparentSort(order.clear);
  }
  // A shader's `flat` values come from the last corner of a triangle, where Apple's chips take the
  // first. Unless told that either will do, the browser writes the triangles of every such drawing
  // anew in each frame, and holds on to a gigabyte of them.
  const corner = render.getContext().getExtension("WEBGL_provoking_vertex");
  corner?.provokingVertexWEBGL(corner.FIRST_VERTEX_CONVENTION_WEBGL);
  render.setPixelRatio(Math.min(devicePixelRatio, frail ? 1.2 : phone ? 1.65 : 2));
  // The shapes live on the graphics chip alone, so a lost chip means starting over.
  canvas.addEventListener(
    "webglcontextlost",
    () => {
      falter();
      const at = me();
      lost(at ? [at.x, at.z] : opening ? seat : undefined);
    },
    { signal },
  );
  // Asking about each program's log makes the page wait for the graphics chip.
  render.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
  const hanging = hangPictures(render);
  render.shadowMap.enabled = true;
  render.shadowMap.type = T.PCFShadowMap;
  render.shadowMap.autoUpdate = false;
  const sight = new Sight();
  const camera = counting(new T.PerspectiveCamera(48, 1, 0.2, 9500), downward);
  // Whether the last frame moved. What is built in the background then makes way.
  const motion = { moving: false };
  let ready = false,
    // Whether something came or changed since the last picture.
    changed = true,
    // The reflection needs the shadows of a first full picture.
    lit = false,
    // Whether everything around the first view stands.
    whole = false,
    // Whether the first picture is still being put together.
    opening = true,
    frames = 0;
  const light = daylight(frail ? 1024 : phone ? 2048 : 4096, downward);
  castHidden(render, light.cast);
  const lens = film(render, phone);
  const poised = (part: T.Object3D) => {
    part.traverse((o) => {
      if (o instanceof T.Mesh && !o.userData.poles) trimmed(o.geometry);
    });
    return lens.prepare(part, camera, world);
  };
  world.add(light.group);
  // The lot of a fuel station has no lawns, gardens or trees of a home.
  const yards = ((yardRecords ?? []) as Yard[]).filter(([, , , , , rings]) => !onForecourt(...middleOf(rings[0])));
  const surface = terrain(data, texture),
    elevations = observations(data.buildings, records),
    paths = pavement(
      data,
      surface.material,
      streets,
      yards,
      refresh,
      fields,
      phone,
    ),
    blocks = buildings(
      crew,
      paths.snow,
      facing?.userData.tiles,
      phone,
      motion,
      () => {
        light.renew();
        refresh();
      },
      poised,
      sight.skyline,
      signal,
    ),
    observed = observedFronts(data, elevations);
  const step = (x: number, z: number) =>
    pavementHeight(data.heights, x, z) + sidewalkRise;
  // Fine ironwork is thinner than a phone's pixel well before a desktop's.
  const [near, middle] = frail ? [40, 100] : phone ? [60, 160] : [90, 240];
  models.openGround?.(surface.material);
  const work = chores(),
    takeovers = crossings();
  let uncover!: () => void;
  const shown = hasty ? new Promise<void>((done) => (uncover = done)) : Promise.resolve();
  const sharpened = shown.then(() => {
    const { ground, cover } = paths.ground,
      size = phone ? "-phone" : "";
    return Promise.all([
      sharpen(ground.value, fileOf(`/district/ground${size}.webp`), signal).then(refresh),
      sharpen(cover.value, fileOf(`/district/cover${size}.webp`), signal).then(refresh),
    ]);
  });
  sharpened.catch((error) => {
    if (!signal.aborted) console.warn("The ground stays coarse", error);
  });
  const lanes = backLanes(
    shown,
    (x, z) => pavementHeight(data.heights, x, z),
    paths.snow,
    phone,
    () => {
      light.renew();
      refresh();
    },
    poised,
    work,
    signal,
  );
  world.add(lanes);
  const dome = skyDome(phone, refresh);
  world.add(dome);
  // What lies away from the homes. At the wheel it comes after the first picture.
  let far: Outskirts | undefined;
  async function furnishFar() {
    const [{ outskirts }, grounds] = await Promise.all([
      import("./outskirts"),
      fields &&
        (perhaps("/district/parks.bin", signal) as Promise<Park | undefined>),
    ]);
    signal.throwIfAborted();
    const made = await outskirts(
      { data, fields: grounds, render, paths, sky: dome.uniforms, light, phone, work },
      crew.monument,
      refresh,
      () => new Promise((next) => setTimeout(next, hasty ? 60 : 0)),
    );
    signal.throwIfAborted();
    made.setWinter(current === "winter");
    if (!opening)
      for (const part of made.parts) {
        await poised(part);
        signal.throwIfAborted();
      }
    world.add(...made.parts);
    solids.push(...made.parts.filter((part) => part !== made.water));
    far = made;
    light.renew();
    refresh();
    await made.monuments.first;
  }
  // The plain city beyond the map and the light around the zone built in detail, once they are there.
  let city: CityBeyond | undefined,
    wall: ZoneWall | undefined;
  const offMap = (x: number, z: number) => Math.abs(x) > 2048 || Math.abs(z) > 1792;
  const y = (x: number, z: number) =>
    city && offMap(x, z) ? city.ground(x, z) : height(data.heights, x, z);
  /** How far one can go from the middle of the map, or the reach known without the city around it. */
  const within = (x: number, z: number, [u, v]: Point) => {
    const [a, b] = city ? city.reach : [u, v];
    return Math.abs(x) < a && Math.abs(z) < b;
  };
  const bikeRoutes = network(streets.routes, y);
  const hits = data.buildings.map((b) => {
    let r = 0;
    for (const a of b.rings[0])
      r = Math.max(r, Math.hypot(a[0] - b.center[0], a[1] - b.center[1]));
    return { b, r };
  });
  const standing = hits.map(({ b, r }) => ({
    center: b.center,
    reach: r,
    base: y(...b.center),
    parts: b.homes ?? [{ h: b.h, rings: b.rings }],
  }));
  const cell = 32;
  const around = new Map<string, typeof hits>();
  for (const hit of hits) {
    const [x, z] = hit.b.center;
    for (let i = Math.floor((x - hit.r) / cell); i * cell <= x + hit.r; i++)
      for (let j = Math.floor((z - hit.r) / cell); j * cell <= z + hit.r; j++) {
        const key = i + "," + j;
        around.set(key, [...(around.get(key) ?? []), hit]);
      }
  }
  const names = labelAnchors(streets.names);
  const poisedEarly = [lens.develop(camera), poised(world)];
  const drawings = bindDrawings(data.buildings, faces);
  const fitted = [...new Set(drawings.values())];
  const byName = tourFrames(fitted.filter((d) => !d.side));
  const activeShops = visibleStores(shops, fitted);
  const { explore = [], also = [], about = [] } = (await spots) ?? {};
  const rows = [...shops, ...places(data, drawings, also)];
  const cuts = town.town.cuts.map(({ axis, span }) => ({
    axis: new T.Vector4(...axis),
    span: new T.Vector4(...span),
  }));
  const { regions } = await crew.opened;
  signal.throwIfAborted();
  const architecture = Object.assign(
    frontages(new T.Group(), crew.join, walks, facing, undefined, paths.snow, refresh, regions, poised, takeovers),
    { cuts, hedges },
  );
  const words = signLettering(
    fitted.flatMap((d) => {
      if (!d.signs?.length) return [];
      const frame = frontageFrame(
        d,
        step((d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2),
      );
      return d.signs.map((sign): [T.Matrix4, Sign] => [frame, sign]);
    }),
  );
  if (words) architecture.add(words);
  // The walls that borrow the drawing of a similar home.
  const borrowers = new Set(plans.map(([i, k]) => data.buildings[i].faces[k]));
  /** Asks for what the photos show around a spot. */
  function approach(x: number, z: number) {
    crew
      .approach(x, z, opening ? near : middle + 110)
      .then(({ shops, seen }) => {
        if (signal.aborted) return;
        for (const [i, more] of seen) show(faces[i], more);
        if (seen.length || Object.keys(shops).length) fronts.portray(shops);
      })
      .catch(() => {
        if (!signal.aborted) console.warn("Façade detail unavailable");
      });
  }
  /** Asks for the fronts around a spot. The first picture waits only for the nearest. */
  function surround(x: number, z: number) {
    approach(x, z);
    architecture.focus(x, z, near, opening ? near : middle);
  }
  const showDrives = { value: municipalOn };
  for (const material of [surface.material, paths.courts.material])
    cutDriveways(material, architecture.cuts, showDrives);
  const trees = gardens(
    data,
    forest,
    bark,
    [...fitted.flatMap((d) => d.hedges ?? []), ...architecture.hedges],
    architecture.canPlant,
    {
      render,
      phone,
      signal,
      changed() {
        light.renew();
        refresh();
      },
      poised,
    },
    ((yardTrees ?? []) as number[][]).filter(([x, z]) => !onForecourt(x / 10, z / 10)),
  );
  architecture.grow(trees.shrub.shape, trees.shrub.leaves);
  function showMunicipal(on: boolean) {
    municipalOn = observed.visible = on;
  }
  showMunicipal(municipalOn);
  const solid = [paths.sidewalk, paths.courts, surface.group, blocks, blocks.outfit, observed, architecture];
  world.add(...solid);
  for (const part of solid)
    part.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.castShadow = o.parent !== surface.group;
        o.receiveShadow = true;
        // The ground leaves holes for water and driveways, so the chip works out all of it that
        // is not known to be hidden. After the rest, what stands before it spares that.
        if (o.parent === surface.group && !(o.material as T.Material).transparent) o.renderOrder = 50;
      }
    });
  // A kerb is too low for the shadow map, which would draw it as teeth.
  paths.sidewalk.castShadow = false;
  world.add(trees, paths.grass);
  const life = streetLife(
    area,
    render,
    data.heights,
    paths.snow,
    architecture.cuts,
    paths.scans,
    (islands, gaps) => paths.extend(islands, gaps),
    phone,
    (shadows) => {
      if (shadows) light.renew();
      refresh();
    },
    poised,
    work,
    takeovers,
    signal,
    seat,
    streets.names,
    light.direction,
    data.trees,
    arrival?.car && { ...arrival.car.look, x: arrival.car.motion.x, z: arrival.car.motion.z, heading: arrival.car.motion.heading },
  );
  world.add(life);
  const fronts = shopStreet(
    data,
    [...fitted, ...lent],
    (all) => (all ? shops : activeShops),
    step,
    streets.poles,
    dome.uniforms,
    words,
    phone,
    work,
    takeovers,
    () => {
      light.renew();
      refresh();
    },
    life.spill,
  );
  world.add(fronts);
  life.bikes.then((places) => {
    if (places && !signal.aborted) fronts.avoid(places);
  });
  const orbit = new OrbitControls(camera, canvas);
  orbit.disconnect();
  orbit.minDistance = 4;
  orbit.maxDistance = 12500;
  orbit.maxPolarAngle = Math.PI * 0.477;

  let walking = false,
    yaw = 0,
    pitch = 0,
    lensAngle = 0,
    dirty = true,
    last = 0,
    frame = 0,
    forward = 0;
  // Someone at the wheel. They count as walking, with their eye behind the car.
  let wheel: { at: Ride; sound: CarSound; mute: boolean } | undefined,
    // Where the player stands or runs. They count as walking too, with their eye behind the shoulder.
    foot: Player | undefined,
    // The driver brakes to get out.
    stopping = 0,
    // Where the last picture of the game was taken from, and the way from there into the next car.
    lastShot: Shot | undefined,
    joining: ReturnType<typeof flow> | undefined,
    // How far the camera still has to come round behind that car.
    astern = 0,
    // The car that is offered to someone on foot, and when that was last looked at.
    offer: number | undefined,
    offered = 0,
    // What a thumb on the glass asks for on foot: aside, ahead and whether to sprint.
    stride: { aside: number; ahead: number; sprint: boolean } = { aside: 0, ahead: 0, sprint: false },
    // What is heard in the streets, from the first drive until the game ends.
    heard = arrival?.sound,
    // A thumb on the wheel, from -1 to the right to 1 to the left.
    thumb = 0,
    paused = false,
    lookingBack = false,
    trail: ReturnType<typeof whirl> | undefined,
    // What a car does to trees and shrubs.
    timber: Lumber | undefined,
    air: ReturnType<typeof fallout> | undefined,
    roads: DrivenTown | undefined,
    pile: Pile | undefined,
    // What crashes throw about.
    embers: Sparks | undefined,
    debris: Aftermath | undefined,
    wreck: ReturnType<typeof wreckage> | undefined,
    wounds: Scars | undefined,
    things: ReturnType<typeof lightThings> | undefined;
  /** Where the player is, at the wheel or on foot. */
  const me = () => wheel?.at.me ?? foot?.me;
  // A controller is only known by asking it, over and over.
  const inHand = () =>
    [...(navigator.getGamepads?.() ?? [])] as (Gamepad | null)[];
  const controller = pads(inHand);
  const motors = rumble(() =>
    controller.chosen === undefined
      ? undefined
      : motorsOf(inHand().find((p) => p?.index === controller.chosen)),
  );
  // Whether a button holds the radio open, and how slowly time runs meanwhile.
  let tuning = false,
    lull = 1;
  const leaned = notches(),
    pedalled = notches();
  /** The radio follows the hands: the arrow to the left holds it open, as in Grand Theft Auto. */
  function tuneBy(now: Hands | undefined) {
    const held = Boolean(wheel && !paused && now && now.cross[0] < 0);
    if (held !== tuning) turnRadio((tuning = held) ? "hold" : "letGo");
    const turned = leaned(radio.open && now ? now.right[0] : 0);
    if (turned) turnRadio(turned);
  }
  let hands: Hands | undefined,
    listening = 0,
    told = "";
  const helmed: Helmed = {
    device: "keys",
    paused: false,
    silent: false,
    hurt: false,
    sign: 0,
    dead: false,
    gaze: gazeNow(),
    afoot: false,
    offered: false,
  };
  /** Tells the page which signs to show, when that changes. */
  function tellHelm(device = helmed.device) {
    helmed.device = device;
    helmed.paused = paused;
    helmed.hurt = paused && Boolean(wheel && life.street()?.fleet.marks?.harm(wheel.at.car));
    helmed.sign = wheel?.at.sign ?? 0;
    helmed.dead = wheel?.at.dead ?? false;
    helmed.gaze = gazeNow();
    helmed.afoot = Boolean(foot);
    helmed.offered = Boolean(foot && !foot.doing) && offer !== undefined;
    helmed.silent =
      device !== "keys" && navigator.userActivation?.hasBeenActive === false;
    const now = JSON.stringify(helmed);
    if (now === told) return;
    told = now;
    canvas.dispatchEvent(new CustomEvent<Helmed>("helm", { detail: { ...helmed } }));
  }
  /** Changes how the camera turns in the hand. */
  function gaze(to: Partial<Gaze>) {
    setGaze(to);
    tellHelm();
  }
  /** Asks the controller what the hands do, and acts on what was pressed. */
  function attend() {
    // Behind another window the browser may go on telling what was held last.
    if (!document.hasFocus()) {
      hands = undefined;
      return;
    }
    const had = hands;
    hands = controller.read();
    if (!hands) {
      if (!had) return;
      motors.stop();
      tuneBy(undefined);
      if (me() && helmed.device !== "keys") pause(true);
      tellHelm("keys");
      turn();
      return;
    }
    if (hands.busy) tellHelm(hands.make);
    tuneBy(hands);
    for (const press of hands.presses)
      if (press === "door") {
        if (paused) pause(false);
        else if (me()) door();
        else void drive(walking ? 6 : 60);
      } else if (!me()) continue;
      else if (press === "pause") pause(!paused);
      else if (radio.open) {
        if (press === "back") turnRadio("previous");
        else if (press === "view") turnRadio("next");
        else if (press === "cross") turnRadio("flip");
      }
      else if (press === "view" && !paused) changeView();
      else if (press === "view" && paused) repair();
      else if (press === "jump" && !paused) foot?.jump();
      else if (press === "cross" && paused) pause(false);
      else if (press === "circle" && paused) rise();
      else if (paused && (press === "less" || press === "more"))
        gaze({ speed: beside(gazeNow().speed, press === "less" ? -1 : 1) });
      else if (paused && (press === "up" || press === "down"))
        gaze({ flipped: !gazeNow().flipped });
      else if (paused && press === "back") hour.hold(!day.clock.still);
    // While the streets stand still, the pedals turn the clock.
    const pressed = pedalled(paused ? hands.gas - hands.brake : 0);
    if (pressed) hour.turn(pressed === "next" ? 1 : -1);
    if (hands.busy || had?.busy) turn();
  }
  // While one is there, the page listens to it even when nothing needs drawing.
  function listen() {
    listening = 0;
    if (signal.aborted || document.visibilityState === "hidden") return;
    if (ready) attend();
    if (inHand().some(Boolean)) listening = requestAnimationFrame(listen);
  }
  const beginListening = () => {
    listening ||= requestAnimationFrame(listen);
  };
  for (const event of ["gamepadconnected", "gamepaddisconnected"])
    window.addEventListener(event, beginListening, { signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.visibilityState === "hidden") motors.stop();
      else if (inHand().some(Boolean)) beginListening();
    },
    { signal },
  );
  if (inHand().some(Boolean)) beginListening();
  // Whether the view changed since a picture of it was kept.
  let unkept = true;
  const params = new URLSearchParams(location.search);
  const day = daytime(light, dome, lens.look, arrival?.hour ?? hourFrom(params.get("hour")) ?? resumed?.hour);
  day.clock.still = arrival?.still ?? params.get("clock") === "off";
  let minute = "";
  /** Tells the page the time in the streets, each minute of it. */
  function tellHour() {
    life.keepHours(day.clock.hour);
    const now = clockFace(day.clock.hour) + day.clock.still;
    if (now === minute) return;
    minute = now;
    canvas.dispatchEvent(new CustomEvent<Told>("hour", { detail: hour.now() }));
  }
  const hour = {
    now: (): Told => ({ hour: day.clock.hour, still: day.clock.still }),
    choose(to: number) {
      day.choose(to);
      light.renew();
      tellHour();
      refresh();
    },
    /** Goes some hours on or back, to a full one. */
    turn(by: number) {
      const at = day.clock.hour;
      this.choose(by > 0 ? Math.floor(at + 1e-6) + by : Math.ceil(at - 1e-6) + by);
    },
    /** Stops the clock or lets it run. */
    hold(still: boolean) {
      day.clock.still = still;
      tellHour();
    },
  };
  let current: Season = "summer";
  function setSeason(season: Season) {
    current = season;
    day.set(season);
    tellHour();
    center = [Infinity, Infinity];
    trees.setSeason(season);
    paths.snow.value = season === "winter" ? 1 : 0;
    architecture.setWinter(season === "winter");
    fronts.setWinter(season === "winter");
    far?.setWinter(season === "winter");
    life.setSeason(season, day.sky);
    const turf = paths.grassTint.value;
    if (season === "autumn") turf.setRGB(1.16, 0.96, 0.82);
    else if (season === "spring") turf.setRGB(0.97, 1.08, 0.95);
    else turf.setRGB(1, 1, 1);
    light.renew();
    refresh();
  }
  paths.bikes = params.get("bikes") === "1";
  world.add(bikeRoutes);
  let poles: T.Group | undefined,
    showSigns = true;
  const outside = (x: number, z: number) =>
    !inside([x, z], data.jarry.pond) &&
    !far?.solid(x, z) &&
    !city?.near(x, z).some(({ rings }) => inside([x, z], rings)) &&
    !hits.some(
      ({ b, r }) =>
        Math.abs(b.center[0] - x) <= r &&
        Math.abs(b.center[1] - z) <= r &&
        inside([x, z], b.rings),
    );
  // A roof well above the line of sight covers this point of the road.
  function covered(x: number, z: number) {
    const dx = camera.position.x - x,
      dz = camera.position.z - z,
      range = Math.hypot(dx, dz),
      rise = (camera.position.y - y(x, z)) / range;
    for (let d = 3; d < Math.min(range, 160) && d * rise < 22; d += 2) {
      const p: Point = [x + (dx / range) * d, z + (dz / range) * d];
      const near = around.get(
        Math.floor(p[0] / cell) + "," + Math.floor(p[1] / cell),
      );
      if (near?.some(({ b }) => b.h + 1.2 > d * rise && inside(p, b.rings)))
        return true;
    }
    return false;
  }
  const pen = lettering.getContext("2d")!;
  const lettersFont = getComputedStyle(canvas).fontFamily;
  // Each name is drawn once, then stamped along its street on every frame.
  const stamps = new Map<string, { image: HTMLCanvasElement; width: number }>();
  const lettersRatio = Math.min(devicePixelRatio, 2);
  function stamp(name: string, rank: number) {
    const known = stamps.get(name);
    if (known) return known;
    const image = document.createElement("canvas"),
      ink = image.getContext("2d")!;
    const font = `${rank ? 620 : 540} ${rank ? 13 : 12}px ${lettersFont}`;
    ink.font = font;
    const width = ink.measureText(name).width;
    image.width = Math.ceil((width + 8) * lettersRatio);
    image.height = Math.ceil(24 * lettersRatio);
    ink.scale(lettersRatio, lettersRatio);
    ink.font = font;
    ink.textBaseline = "middle";
    ink.lineJoin = "round";
    ink.lineWidth = 2.5;
    ink.strokeStyle = "#3b403e99";
    ink.fillStyle = "#d3d6d1";
    ink.strokeText(name, 4, 12);
    ink.fillText(name, 4, 12);
    const made = { image, width };
    stamps.set(name, made);
    return made;
  }
  let labels: Label[] = [];
  // Metres from the camera where a street name starts to fade, then disappears.
  const nameFade = 170,
    nameLimit = 250;
  function letter() {
    const width = canvas.clientWidth,
      height = canvas.clientHeight,
      ratio = lettersRatio;
    if (
      lettering.width !== Math.round(width * ratio) ||
      lettering.height !== Math.round(height * ratio)
    ) {
      lettering.width = Math.round(width * ratio);
      lettering.height = Math.round(height * ratio);
    }
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, width, height);
    if (walking) {
      labels = [];
      return;
    }
    const v = new T.Vector3();
    labels = placeLabels(
      names,
      {
        width,
        height,
        project: (x, z) => {
          v.set(x, y(x, z), z);
          if (v.distanceTo(camera.position) > nameLimit) return;
          v.project(camera);
          if (v.z < 0 || v.z > 1) return;
          return [((v.x + 1) * width) / 2, ((1 - v.y) * height) / 2];
        },
        measure: (name, rank) => stamp(name, rank).width,
        hidden: covered,
      },
      labels,
    );
    for (const label of labels) {
      pen.save();
      pen.translate(label.x, label.y);
      pen.rotate(label.angle);
      const { image } = stamp(label.name, label.rank);
      const [px, pz] = label.at;
      const away = v.set(px, y(px, pz), pz).distanceTo(camera.position);
      pen.globalAlpha = T.MathUtils.clamp(
        (nameLimit - away) / (nameLimit - nameFade),
        0,
        1,
      );
      const w = image.width / ratio,
        h = image.height / ratio;
      pen.drawImage(image, -w / 2, -h / 2, w, h);
      pen.restore();
    }
  }
  const target = () => (walking ? camera.position : orbit.target);
  const outline = border(zone);
  const beyondZone = (x: number, z: number) => zone.away(x, z) > 0;
  const notice = (words: string) =>
    canvas.dispatchEvent(new CustomEvent<string>("notice", { detail: words }));
  let atTheEnd = false;
  // The areas beside this one that are built too, and the one that someone is on the way into.
  let neighbours: Neighbour[] = [],
    bound: Neighbour | undefined,
    gone = false;
  const packing = new Set<Area>();
  let furthest = 0;
  /** Fetches what the next area needs while someone comes closer to it, and drops it if they turn away. */
  function packAhead(x: number, z: number) {
    const next = nearestOf(neighbours, x, z);
    if (!next) return;
    const { area: other } = next.neighbour;
    furthest = Math.max(furthest, next.away);
    // Whoever only just came from there has no need of it.
    if (next.away < Math.min(300, furthest - 25) && !packing.has(other)) {
      packing.add(other);
      void bringAhead(kitOf(other.base, phone));
    } else if (next.away > 700 && packing.size) {
      packing.clear();
      letGo();
    }
  }
  /** Leaves for the area beside this one, from the picture that was just drawn. */
  function depart({ area: other, shift }: Neighbour) {
    gone = true;
    const [u, v] = shift,
      from = me() ?? target();
    const going: Arrival = {
      spot: [from.x + u, from.z + v],
      hour: day.clock.hour,
      still: day.clock.still,
      season: current,
      keys: new Set(keys),
      sound: wheel?.mute ? undefined : heard,
    };
    if (wheel) {
      const { car, me, camera } = wheel.at,
        { fleet } = life.street()!,
        [, , , , shape, paint] = fleet.row(car);
      going.car = { look: { shape, paint, worn: fleet.marks?.worn(car) }, motion: motionOf(me, shift), camera: camera.hung };
    } else if (foot) going.foot = { heading: foot.me.heading, camera: foot.camera.hung };
    else if (walking) going.stance = { eye: [from.x + u, camera.position.y, from.z + v], yaw, pitch };
    // The sound goes along, and waits.
    heard = undefined;
    going.sound?.pause(true);
    motors.stop();
    canvas.dispatchEvent(new CustomEvent<Departure>("depart", { detail: { area: other, arrival: going } }));
  }
  /** Lights the wall around the zone where someone goes through it, and tells them what lies there. */
  function watchBorder() {
    const at = me() ?? (walking ? camera.position : undefined);
    if (at && !opening && neighbours.length) {
      packAhead(at.x, at.z);
      // Nobody is taken along halfway through a door.
      if (!foot?.doing && !stopping && !paused) bound ??= entered(zone, neighbours, at.x, at.z);
    }
    if (!city) return;
    const crossed = outline.follow(at?.x, at?.z);
    if (!at) return;
    wall?.part(at.x, y(at.x, at.z) + 0.7, at.z);
    if (crossed && !goesOn(neighbours, at.x, at.z)) {
      wall?.pulse(at.x, y(at.x, at.z) + 1, at.z);
      heard?.pass(crossed.out);
      if (crossed.tell)
        notice(
          crossed.out
            ? `Beyond ${zone.name}: buildings here are generic for now`
            : zone.name,
        );
    }
    const [u, v] = city.reach,
      left = Math.min(u - Math.abs(at.x), v - Math.abs(at.z));
    if (left < 6 && !atTheEnd) notice("The map ends here for now");
    if (left < 6 || left > 60) atTheEnd = left < 6;
  }
  type Seen = Parameters<typeof tell>[0];
  const toldPlace = (works: Seen) => ({ x: works.site.x, z: works.site.z, name: works.site.site.permits[0].impact.street, works: tell(works) });
  let close: (T.InstancedMesh & { approaches: Approach[] }) | undefined,
    center: Point = [Infinity, Infinity];
  const plateSheet = signSheet();
  // What comes and goes with the view keeps its materials: a new one would need its program made again.
  const trim = new T.MeshLambertMaterial();
  function discard() {
    if (!close) return;
    if (poles) {
      world.remove(poles);
      for (const m of poles.children)
        if (m instanceof T.Mesh) {
          m.geometry.dispose();
          if (m instanceof T.InstancedMesh) m.dispose();
        }
      poles = undefined;
    }
    world.remove(close);
    close.geometry.dispose();
    close.dispose();
    close = undefined;
  }
  /** What stands around a place, seen from the street. */
  function* dressing(x: number, z: number): Chore {
    const made = yield* detailing(
      data,
      x,
      z,
      retail ? edges : new Set(),
      municipalOn ? elevations : undefined,
      municipalOn ? drawings : undefined,
      municipalOn ? borrowers : undefined,
      trim,
    );
    made.castShadow = made.receiveShadow = true;
    const plates = yield* signs(plateSheet, streets.poles, y, x, z);
    yield;
    discard();
    [close, poles] = [made, plates];
    world.add(close, poles);
    work.give("ground", paths.move(x, z, made.approaches));
  }
  /** Moves everything that is only there close by to a new place, a little in each frame. */
  function dress(x: number, z: number) {
    work.give("place", dressing(x, z));
    furnish(x, z);
  }
  /** Rooms behind shop windows only show from close by, so more of them are furnished ahead. */
  function furnish(x: number, z: number) {
    const ahead = Math.min(20, Math.max(0, lead));
    if (retail) fronts.focus(x - Math.sin(yaw) * ahead, z - Math.cos(yaw) * ahead, municipalOn);
    else fronts.clear();
    furnished = [x, z];
  }
  /**
   * The first way down to the street would wait for every program it draws with. While the view
   * rests high above, what stands there is put up out of sight, so that its programs are ready.
   */
  async function rehearse() {
    const t = target().clone();
    const high = () => !signal.aborted && !Number.isFinite(center[0]);
    for (const step of [
      () => dress(t.x, t.z),
      () => life.follow(camera, sight, t.x, t.z, 100),
      () => lanes.follow(t.x, t.z, 100),
      () => void lens.prepare(world, camera),
    ]) {
      do await new Promise((next) => setTimeout(next, 120));
      while (high() && performance.now() - last < 400);
      if (!high()) return;
      step();
      while (work.waiting() && !signal.aborted) {
        work.advance(6);
        await new Promise((next) => setTimeout(next));
      }
      if (close) close.visible = false;
      if (poles) poles.visible = false;
      changed = true;
    }
  }
  function proceed() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  /** Something in the world changed, or came. */
  function refresh() {
    changed = true;
    turn();
  }
  /** The view of it changed. */
  function turn() {
    if (!ready || signal.aborted) return;
    dirty = true;
    proceed();
  }
  // Keeps a moved map inside the district and level with its ground.
  function settle() {
    const t = orbit.target;
    const [u, v] = city?.reach ?? [2010, 1750];
    const x = T.MathUtils.clamp(t.x, -u, u),
      z = T.MathUtils.clamp(t.z, -v, v);
    const h = y(x, z) + Math.min(4, orbit.getDistance() * 0.08);
    camera.position.add(new T.Vector3(x - t.x, h - t.y, z - t.z));
    t.set(x, h, z);
    orbit.update();
    camera.updateMatrixWorld();
    turn();
  }
  const navigation = gestures(
    canvas,
    camera,
    orbit.target,
    () => !walking,
    settle,
    signal,
    () => {
      const { x, z } = target();
      orbitAt(x, z, 65, yaw, 1);
    },
  );
  const walkingAngle = () => (camera.aspect < 0.8 ? 94 : 71);
  // Whether the last frame drew a shadow map.
  let cast = false;
  let knowing = knowingIn(world);
  // What stays in place and may be hidden by the houses.
  const solids: T.Object3D[] = [lanes, blocks, architecture, fronts, paths.sidewalk, paths.courts, surface.group];
  let fixed = fixtures(solids);
  // Whether that has to be asked again.
  let unscreened = true,
    overdue = false;
  // How far ahead of the viewer the fronts are drawn in full, and around which place.
  let lead = 0,
    aimed: Point = [Infinity, Infinity],
    furnished: Point = [Infinity, Infinity];
  // For how many frames something that came has not been looked through, and how long the chores have paused.
  let untidy = 0,
    idled = 0;
  const stood = new T.Vector3(),
    faced = new T.Quaternion();
  // How long the page worked on the last frame, in milliseconds.
  let busy = 0;
  const beat = cadence();
  const stir = speck(canvas, signal);
  function draw(time: number) {
    const began = performance.now();
    frame = 0;
    if (gone) return;
    if (!beat.due(time, Boolean(me()) && !paused && !opening, lens.softest || busy > 10)) {
      stir();
      return proceed();
    }
    const real = Math.min(0.075, (time - last) / 1000);
    last = time;
    takeovers.step(time);
    // Whoever looks for a station keeps some of their eyes on the road.
    lull += ((wheel && radio.open ? 0.4 : 1) - lull) * Math.min(1, real * 9);
    // Time stands almost still for someone who arrives, until they see where they are.
    const dt = arrival && opening ? 1e-4 : real * lull;
    const key = (s: string) => Number(keys.has(s));
    if (wheel) {
      if (!paused) driveOn(wheel, dt);
    } else if (foot) {
      if (!paused) walkOn(foot, dt);
    } else if (walking) {
      const [across, down] = hands ? strolled(hands) : [0, 0],
        [around, over] = gazedAt(...gazed(hands?.right ?? [0, 0]));
      const travel =
        T.MathUtils.clamp(
          forward + key("w") + key("arrowup") - key("s") - key("arrowdown") - down,
          -1,
          1,
        ) *
        dt *
        4.4;
      const side =
        T.MathUtils.clamp(key("d") - key("a") + across, -1, 1) * dt * 4.4;
      yaw +=
        dt *
        (1.5 * (key("arrowleft") - key("arrowright")) - 2.6 * around);
      pitch = T.MathUtils.clamp(pitch - dt * 1.7 * over, -1.25, 1.25);
      const p = camera.position;
      const x = p.x - travel * Math.sin(yaw) + side * Math.cos(yaw),
        z = p.z - travel * Math.cos(yaw) - side * Math.sin(yaw);
      if (
        (travel || side) &&
        within(x, z, [2047, 1791]) &&
        outside(x, z)
      )
        p.set(x, y(x, z) + 1.67, z);
      // Setting off from a framed front opens the lens to the walking view.
      if (lensAngle && (travel || side)) {
        const usual = walkingAngle();
        lensAngle += (usual - lensAngle) * Math.min(1, dt * 2.5);
        if (usual - lensAngle < 0.3) lensAngle = 0;
      }
      camera.rotation.set(pitch, yaw, 0, "YXZ");
      if (forward || keys.size || hands?.busy) turn();
    } else {
      const [across, down] = hands ? strolled(hands) : [0, 0];
      const ahead = key("w") - key("s") - curved(down),
        right = key("d") - key("a") + curved(across);
      if (ahead || right) {
        // As fast on the screen from any height.
        const step = dt * orbit.getDistance() * 0.8;
        glide(camera, orbit.target, ahead * step, right * step);
        settle();
      }
    }
    if (life.playing() && !paused) bustle(dt);
    watchBorder();
    const t = target(),
      r = walking ? 0 : orbit.getDistance();
    // Whether the viewer reached a new place, which is then dressed a little in each frame.
    let arrived = false,
      mirroring = false;
    if (r < 165 && Math.hypot(t.x - center[0], t.z - center[1]) > 32) {
      dress(t.x, t.z);
      arrived = true;
      center = [t.x, t.z];
      light.renew();
    } else if (walking && !wheel && Math.hypot(t.x - furnished[0], t.z - furnished[1]) > 14) furnish(t.x, t.z);
    // Fronts take a moment to make, and nobody in a car looks back at them: most of those drawn in
    // full lie ahead. While the car waits they stay where they are.
    const pace = wheel ? wheel.at.pace : 0;
    if (!wheel) lead = 0;
    else if (Math.abs(pace) > 4) lead = near * (pace > 0 ? 0.4 : -0.3);
    const aim: Point = [t.x - Math.sin(yaw) * lead, t.z - Math.cos(yaw) * lead];
    if (arrived || (r < 165 && Math.hypot(aim[0] - aimed[0], aim[1] - aimed[1]) > 32)) {
      surround(...aim);
      aimed = aim;
    }
    architecture.visible = municipalOn && r < frontsUpTo;
    // From the street the homes further off hide behind those nearby.
    if (architecture.visible) architecture.horizon(t.x, t.z, r < 165 ? 520 : 420 + r * 4);
    const building = !arrived && architecture.advance();
    if (building && !architecture.waiting()) light.renew();
    blocks.show(municipalOn, r >= frontsUpTo);
    blocks.approach(t.x, t.z, r);
    if (blocks.outfit.focus(t.x, t.z, walking ? 60 : r, architecture))
      light.renew();
    if (far?.park?.setRange(r, t.x, t.z)) {
      light.renew();
      unscreened = true;
    }
    far?.arena?.follow(camera.position);
    far?.water?.setRange(r);
    showDrives.value = architecture.visible;
    if (trees.frontage)
      trees.frontage.visible = architecture.visible && !paths.snow.value;
    paths.courts.visible = paths.sidewalk.visible = r < 165;
    if (close) close.visible = r < 165;
    fronts.visible = r < 165;
    if (poles) poles.visible = showSigns && r < 165;
    bikeRoutes.visible = paths.bikes && r >= 115;
    bikeRoutes.material.linewidth = r > 1800 ? 2.8 : 4.5;
    bikeRoutes.material.depthTest = r < 430;
    camera.updateMatrixWorld();
    if (far?.monuments.view(camera.position)) light.renew();
    light.follow(t.x, t.y, t.z, walking ? 20 : r);
    camera.fov = me()
      ? gameLens
      : walking
        ? lensAngle || walkingAngle()
        : 48;
    lens.look.haze(r + 900, r * 2.6 + 7000);
    lens.look.corners = T.MathUtils.clamp(r * 0.022, 1.1, 14);
    camera.near = walking ? 0.07 : Math.max(0.35, r / 100);
    camera.far = Math.max(4000, r * 3 + 3000);
    camera.updateProjectionMatrix();
    paths.grass.follow(camera, y(camera.position.x, camera.position.z));
    wall?.view(camera, walking, r, render.domElement.height / render.getPixelRatio());
    const turned = sight.update(camera, walking && municipalOn);
    unscreened ||= turned;
    motion.moving =
      !camera.position.equals(stood) || !camera.quaternion.equals(faced);
    stood.copy(camera.position);
    faced.copy(camera.quaternion);
    blocks.outfit.look(sight, architecture);
    // A view that comes to rest gets back the parts a moving one can spare.
    const share = dirty ? 0.5 : 0.2,
      settled = share !== fineness.share;
    fineness.share = share;
    if (architecture.visible && (turned || changed || arrived || building || settled))
      architecture.look(
        sight,
        (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2))) /
          render.domElement.height,
      );
    if (trees.visible) trees.look(sight, dirty);
    // The light of the lamps has its own small share of a frame, as it leaves no shadow to renew.
    if (life.lightUp(t.x, t.z, opening ? 6 : day.light.lamps > 0 ? 1.2 : 0.5)) lens.reset();
    if (dirty) {
      // The fronts and the street are dressed in turns, each within a frame.
      if (!arrived) {
        life.follow(camera, sight, t.x, t.z, r);
        lanes.follow(t.x, t.z, r);
        // What stands on the street is built in the time a frame can spare.
        // A frame that sorts the view anew has none, unless that goes on for long.
        idled = motion.moving && !opening && turned && idled < 3 ? idled + 1 : 0;
        if (!idled && work.advance(opening ? 24 : motion.moving ? 4 : 9)) {
          light.renew();
          changed = true;
        }
      }
      // Nothing in the world moves by itself, so only what came needs its place worked out.
      if (changed || arrived || building) {
        world.updateMatrixWorld();
        untidy ||= 1;
        changed = false;
      } else if (untidy && (!turned || ++untidy > 6)) {
        // The rest of what goes with it can wait for a quieter frame.
        lighten(world);
        knowing = knowingIn(world);
        fixed = fixtures(solids);
        unscreened = true;
        untidy = 0;
      }
      // Nobody sees the frames under the cover, so they only gather what the first picture shows.
      if (opening) return proceed();
      // The margin of the view lasts until the frame after it was sorted anew.
      if (unscreened && (!turned || sight.abrupt || !motion.moving || overdue)) {
        screenOff(fixed, sight);
        unscreened = overdue = false;
      } else overdue = unscreened;
      lens.reset();
      mirroring = lit && Boolean(far?.water?.reflect(render, world, camera, [
        paths.grass,
        bikeRoutes,
        ...(wall ? [wall] : []),
      ], walking));
    }
    lit = true;
    const casting = light.refresh(render, work.waiting(), motion.moving || (life.playing() && !paused));
    if (casting) lens.reset();
    if (dirty || casting || cast) hideUnseen(knowing, camera, casting);
    cast = casting;
    const shining = wall?.flow(dt, time, dirty && !paused, walking ? outline.away : undefined) ?? false,
      flowing = (far?.water?.flow(camera, time, dirty) ?? false) || shining;
    far?.water?.frame(lens.taken);
    const improving = lens.take(world, camera, light.frame, flowing, dirty, busy, beat.span);
    if (bound) return depart(bound);
    if (dirty) unkept = true;
    // Copying the picture waits for the chip, so it is left until there is nothing more to draw.
    else if (unkept && whole && (!improving || (flowing && lens.taken > 12))) {
      unkept = false;
      keep(sessionStorage, canvas, {
        address: addressOf(location),
        season: current,
        hour: day.clock.hour,
        stance: stance(),
      });
    }
    if (improving) {
      if (flowing) setTimeout(proceed, far?.water?.beat ?? 1000 / 30);
      else proceed();
    }
    canvas.dataset.frames = String(lens.taken);
    const waiting =
      architecture.waiting() ||
      blocks.waiting(90) ||
      work.waiting();
    // Something missing right beside the viewer is worth telling apart.
    const bare = waiting && (!architecture.settled(30) || blocks.waiting(30));
    canvas.dataset.waiting = bare ? "beside" : waiting ? "yes" : "no";
    frames++;
    // The streets around a car never come to rest.
    if (!whole && (hasty ? frames > 1 : !waiting && lens.taken > 1)) {
      whole = true;
      canvas.dispatchEvent(new Event("whole"));
      if (!Number.isFinite(center[0])) rehearse();
    }
    if (dirty) {
      canvas.dataset.range = r.toFixed(2);
      const heading = walking ? yaw : orbit.getAzimuthalAngle();
      canvas.dataset.center = [t.x, t.z, heading]
        .map((n) => n.toFixed(3))
        .join();
      letter();
      lettering.dataset.names = labels.map((l) => l.name).join("|");
      position(
        heading,
        !walking && orbit.getPolarAngle() < 0.05,
        walking,
        wheel && {
          pace: wheel.at.pace,
          gear: wheel.at.gauges.gear,
          revs: wheel.at.gauges.turns / wheel.at.gauges.redline,
        },
      );
      dirty = false;
    }
    if (architecture.eager() || arrived || turned || untidy || unscreened || mirroring || work.waiting() || takeovers.busy) turn();
    busy = performance.now() - began;
  }
  /** The parts of the scene that were not asked yet for what gives way in them. */
  const unasked = new Set<(breaker: Breaker) => Breakables | undefined>([
    lanes.breakables,
    (breaker) => far?.park?.breakables(breaker),
    () => far?.monuments.fences.breakables(),
    life.breakables,
    life.rentals,
    life.fuel,
    life.worksites,
    (breaker) => fronts.breakables(breaker, architecture.sample().material, (post) => roads!.solid.post(post)),
  ]);
  /** Puts what gives way in the path of the cars as soon as each part of the scene knows its own. */
  function gatherBreakables() {
    for (const part of unasked) {
      const found = part(wreck!.breaker);
      if (!found) continue;
      unasked.delete(part);
      roads!.fence(found.walls ?? []);
      for (const post of found.posts ?? []) roads!.solid.post(post);
      if (found.near) roads!.ask(found.near);
      wreck!.expect(found.samples);
      void poised(wreck!);
    }
  }
  /** What cars that ran into a house since the last frame took off it. They leave a scar on its wall. */
  function runInto() {
    const taken: Broken[] = [];
    for (let i = 0; i < pile!.clashing; i++) {
      const { x, z, nx, nz, vx, vz, hard, a, b } = pile!.clashes[i];
      if (b >= 0 || hard < 2.5) continue;
      const out: Point = [nx, nz],
        floor = roads!.level(x, z);
      const mass = wheel?.at.car === a ? wheel.at.me.mass : 1.5;
      const by = { ...body(x + nx * 1.5, z + nz * 1.5, 0, 2, 1, 1.4, mass), vx, vz };
      const blow = { at: [x, z] as Point, floor, out, hard, by };
      for (const part of [architecture.trims, fronts]) taken.push(...part.smash(blow, wreck!.breaker));
      if (hard < 5 || roads!.solid.house([x + nx * 0.4, z + nz * 0.4], [x - nx * 0.6, z - nz * 0.6]) === 1) continue;
      const [u, w] = architecture.trims.front([x, z], out) ?? [x, z];
      wounds!.leave([u + nx * 0.02, floor + 0.62, w + nz * 0.02], out, hard);
      wreck!.crumbs([u, floor + 0.7, w], out, hard);
      for (let k = 0; k < (phone ? 3 : 6); k++)
        trail!.puff({ kind: "dust", at: [u + nx * 0.3, floor + 0.3 + k * 0.2, w + nz * 0.3], way: [nx * 1.2 + (k % 3) - 1, 0.7, nz * 1.2 + (k % 2) - 0.5], strength: Math.min(1, hard * 0.07) });
    }
    return taken;
  }
  /** What was broken flies about and comes to rest. */
  function crumble(dt: number) {
    if (unasked.size) gatherBreakables();
    if (wheel) architecture.trims.follow(wheel.at.me.x, wheel.at.me.z, 80, crew.trims);
    const blow = wreck!.strike([...roads!.solid.broken(), ...runInto()], paths.snow.value > 0.5);
    if (blow) {
      heard?.breaks(blow.stuff, blow.hard);
      if (!calm) wheel?.at.camera.shake(Math.min(9, blow.hard * 0.45));
      changed = true;
    }
    if (wreck!.advance(dt)) light.renew();
    for (const at of life.torn()) embers!.fly(phone ? 18 : 40, at, [0, 0.6, 0], 2.4, roads!.level(at[0], at[2]));
  }
  /** Someone was hit: it is heard, and felt by whoever did it or was hit. */
  function feel(knock: Knock) {
    const { what, vx, vz, speed, car } = knock;
    if (what === "player") {
      if (!foot || foot.doing === "fall") return;
      foot.fall({ vx, vz, high: 0.55 });
    }
    heard?.struck(knock);
    if (what === "shoulder") foot?.bump();
    else if (what !== "player" && car !== wheel?.at.me) return;
    if (!calm) wheel?.at.camera.shake(Math.min(5, speed * 0.4));
    const hard = Math.min(1, speed / 13);
    if (helmed.device !== "keys") motors.shake({ strong: 0.2 + 0.6 * hard, weak: 0.3 + 0.4 * hard, length: 110 + 160 * hard });
  }
  /** The traffic and the people go on for a moment. */
  function bustle(dt: number) {
    const { x, z } = me() ?? camera.position;
    // A car that someone jumped out of rolls on.
    if (!wheel) {
      if (pile!.advance(dt).length) light.renew();
      trail!.drift(dt);
    }
    embers!.drift(dt);
    debris!.advance(dt, x, z, wheel?.at);
    crumble(dt);
    for (let i = 0; i < pile!.clashing; i++) {
      const clash = pile!.clashes[i];
      if (clash.a !== wheel?.at.car && clash.b !== wheel?.at.car) heard?.clash(clash, clash.hard);
    }
    if (!wheel && timber?.advance(dt)) light.renew();
    const honks = life.advance(dt, wheel?.at, x, z, sight, light, pile!, here(), wreck!.breaker.lying());
    for (const by of honks) heard?.honk(by);
    for (const knock of life.knocks()) feel(knock);
    heard?.around(dt, { x: camera.position.x, z: camera.position.z, yaw }, {
      passers: life.passers(),
      season: current,
      night: day.light.night,
      crossing: life.crossing(x, z),
      foot: wheel || foot?.doing === "enter" ? undefined : roads!.under(x, z),
      steps: foot?.footfalls,
    });
    if (day.advance(dt)) tellHour();
    turn();
  }
  let gameLens = 54;
  const carMiddle = new T.Vector3();
  /** Looks at the player from somewhere. */
  function take(shot: Shot) {
    lastShot = shot;
    const { eye, at, lens: angle, lean } = shot;
    gameLens = angle;
    camera.position.fromArray(eye);
    const [dx, dy, dz] = at.map((v, i) => v - eye[i]);
    yaw = Math.atan2(-dx, -dz);
    pitch = Math.atan2(dy, Math.hypot(dx, dz));
    camera.rotation.set(pitch, yaw, lean, "YXZ");
  }
  /** The player as others see them, once their shape is there. */
  function here() {
    if (foot) return foot.person;
    if (!wheel || !walker) return;
    const at = walker.drive(wheel.at.car, wheel.at.me.steer);
    at.unseen = wheel.at.camera.view === "bonnet" && !joining;
    return at;
  }
  // Stairs, porches and balconies come by the square of the yards they stand in.
  const treads = floors((x, z) => roads!.level(x, z)),
    trodden = new Set<string>();
  /** Benches, and the steps of stairs that are there so far. */
  const sat = benches(data.jarry.items?.BNC ?? []);
  const seats = (x: number, z: number, room: number) =>
    sat.filter((s) => Math.abs(s.x - x) < room && Math.abs(s.z - z) < room);
  function climb(x: number, z: number) {
    for (const dx of [-30, 30])
      for (const dz of [-30, 30]) {
        const [i, j] = [Math.floor((x + dx) / 80), Math.floor((z + dz) / 80)],
          key = i + "," + j;
        if (trodden.has(key)) continue;
        trodden.add(key);
        crew.floors(i, j).then(
          (found) => {
            treads.lay(found);
            sat.push(...stoops(found, treads.under));
          },
          () => trodden.delete(key),
        );
      }
  }
  let walker: Player | undefined;
  /** Readies the one who walks. Says no until their shape has come. */
  function rouse() {
    const star = life.star(),
      street = life.street();
    if (walker || !star || !street) return walker;
    const { fleet } = street;
    const ways: Ways = {
      hold: roads!.solid.hold,
      shut: (x, z) => roads!.closed(x, z) || roads!.roofed(x, z),
      floor: treads.under,
      blocked: treads.blocked,
      cars: (x, z) =>
        fleet.nearby(x, z, 4).map((n): Box => {
          const [u, , v, heading, model] = fleet.row(n);
          return [u, v, heading, ...fleet.halves[Math.floor(model)]];
        }),
    };
    return (walker = player(
      star.moves,
      star.shape,
      ways,
      { clear: roads!.solid.hold, sight: (from, to) => roads!.solid.sight(from, to, true), open: treads.open },
      {
        fleet,
        cabin: life.cabin,
        open: life.open,
        speed: (car) => {
          const slid = pile?.awake.get(car);
          return slid ? [slid.vx, slid.vz] : (life.speedOf(car) ?? [0, 0]);
        },
      },
      (x, z) => roads!.level(x, z),
    ));
  }
  /** What the hands ask of someone on foot. */
  function wished(way: number): Wish {
    const key = (...names: string[]) => Number(names.some((name) => keys.has(name)));
    const [across, down] = hands ? strolled(hands) : [0, 0];
    const ahead = key("w", "arrowup") - key("s", "arrowdown") - down + stride.ahead,
      right = key("d", "arrowright") - key("a", "arrowleft") + across + stride.aside;
    return {
      way: way + Math.atan2(-right, ahead),
      push: Math.min(1, Math.hypot(ahead, right)),
      sprint: keys.has("shift") || Boolean(hands?.sprint) || stride.sprint,
    };
  }
  /** One frame on foot. */
  function walkOn(who: Player, dt: number) {
    const { fleet } = life.street()!;
    const { x, z } = who.me;
    roads!.approach(x, z);
    climb(x, z);
    const [around, over] = gazed(hands?.right ?? [0, 0]);
    who.camera.lean(...gazedAt(-around, over));
    if (down) who.camera.look(0, 0);
    const before = who.doing;
    const { shot, seated } = who.advance(dt, wished(who.camera.way), camera.aspect < 0.8, () => {
      const { x, z } = who.me;
      return fleet.nearby(x, z, 9).map((n): Bulk => {
        const [u, , v, heading, model] = fleet.row(n),
          m = Math.floor(model);
        return [u, v, heading, ...fleet.halves[m], fleet.heights![m]];
      });
    });
    take(shot);
    lens.look.follow(carMiddle.set(who.me.x, who.me.y + 1, who.me.z));
    if (before === "walk" && who.doing === "enter" && offer !== undefined) {
      // Whoever sat there gets out behind the open door.
      const [u, , v, heading] = fleet.row(offer),
        { x, z } = who.me;
      life.oust(offer, [x - Math.cos(heading) * 1.1, z + Math.sin(heading) * 1.1]);
      heard?.open();
      if (Math.hypot(u - x, v - z) < 9) light.renew();
    }
    if (seated !== undefined) {
      sit(seated, heard ?? noSound(), !heard);
      joining = flow(shot, 1.1);
      const { camera, me } = wheel!.at;
      astern = turnBetween(who.camera.way, me.heading);
      camera.look(-astern, 0);
    } else {
      if (!who.doing && (offered += dt) > 0.15) {
        offered = 0;
        offer = who.near();
      }
      if (helmed.offered !== (offer !== undefined && !who.doing)) tellHelm();
    }
    turn();
  }
  /** What someone at a door does: gets out of the car, or into the one at hand. */
  function door() {
    if (paused) return;
    if (wheel) return getOut();
    if (!foot || foot.doing) return;
    // Without one at hand it is the nearest a few steps away.
    if (offer === undefined || (life.street()?.fleet.marks?.harm(offer)?.faults.engine ?? 0) >= 1) offer = foot.near(5);
    if (offer !== undefined && foot.enter(offer)) life.halt(offer);
  }
  /** One frame at the wheel. */
  function driveOn({ at, sound }: NonNullable<typeof wheel>, dt: number) {
    const held = (...names: string[]) =>
      Number(names.some((name) => keys.has(name)));
    const typed = held("a", "arrowleft") - held("d", "arrowright");
    const stick = hands ? -curved(hands.left[0]) : 0;
    const controls = {
      pedal: T.MathUtils.clamp(
        held("w", "arrowup") -
          held("s", "arrowdown") +
          (hands ? hands.gas - hands.brake : 0),
        -1,
        1,
      ),
      wheel: thumb || typed || stick,
      handbrake: keys.has(" ") || Boolean(hands?.handbrake && !radio.open),
      direct: Boolean(thumb || (!typed && stick)),
      press: hands?.gas ? ("trigger" as const) : phone ? ("thumb" as const) : ("key" as const),
    };
    if (stopping) {
      Object.assign(controls, { pedal: at.pace > 0.6 ? -1 : 0, handbrake: true, wheel: 0 });
      if ((stopping += dt) > 5 || (Math.hypot(at.me.vx, at.me.vz) < 0.25 && !at.pushed.has(at.car))) return stepOut();
    }
    climb(at.me.x, at.me.z);
    const { knock, rested } = at.advance(dt, controls);
    if (at.sign !== helmed.sign || at.dead !== helmed.dead) tellHelm();
    roughen(Math.round((life.street()?.fleet.marks?.harm(at.car)?.faults.radio ?? 0) * 4) / 4);
    const { gauges } = at,
      winter = paths.snow.value > 0.5;
    let hit = knock;
    for (const [kind, row] of [...things!.struck(at.me), ...life.struck(at.me)]) {
      life.knockOver(kind, row, at.me);
      sound.fell(kind, at.pace);
      hit = Math.max(hit, knockedOver(kind, at.me));
      changed = true;
    }
    const felt = timber!.hit(roads!.solid.struck(), at.me);
    if (felt.broke) sound.snap(felt.broke, at.pace);
    else if (felt.rustle) sound.rustle(felt.rustle);
    hit = Math.max(hit, felt.jolt);
    const fallen = life.tumble(dt),
      felled = timber!.advance(dt);
    if (rested.length || fallen || felled) light.renew();
    sound.follow(gauges, {
      honking: keys.has("h") || Boolean(hands?.horn),
      build: at.build,
    });
    sound.knock(knock);
    if (hit > knock && !calm) at.camera.shake(hit * 0.7);
    if (helmed.device !== "keys") {
      const shake = shakeOf({ ...gauges, knock: hit }, winter);
      if (shake) motors.shake(shake);
    }
    trail?.follow(dt, at, winter);
    const [around, over] = gazed((!radio.open && hands?.right) || [0, 0]);
    at.camera.lean(...gazedAt(-around, over));
    // It waits for as long as the picture is held.
    if (down) at.camera.look(0, 0);
    at.camera.behind(lookingBack || Boolean(hands?.behind));
    const from = camera.position.clone();
    if (astern) {
      const by = Math.abs(astern) < 0.01 ? astern : astern * (1 - Math.exp(-3.2 * dt));
      at.camera.look(by, 0);
      astern -= by;
    }
    let shot = at.chase(dt, camera.aspect < 0.8);
    if (joining) {
      shot = joining.to(shot, dt);
      if (joining.done) joining = undefined;
    }
    lens.look.follow(carMiddle.set(at.me.x, at.height + 0.6, at.me.z));
    take(shot);
    if (
      at.moving ||
      joining ||
      stopping ||
      keys.size ||
      thumb ||
      hands?.busy ||
      fallen !== undefined ||
      felled !== undefined ||
      from.distanceTo(camera.position) > 0.001
    )
      turn();
  }
  /** Stops the world while someone plays, or lets it go on. */
  function pause(on: boolean) {
    if (!me() || paused === on) return;
    paused = on;
    turnRadio("close");
    keys.clear();
    motors.stop();
    stride = { aside: 0, ahead: 0, sprint: false };
    (wheel?.sound ?? heard)?.pause(on);
    tellHelm();
    turn();
  }
  /** Makes the car at hand whole, and drives on. */
  function repair() {
    if (!wheel) return;
    pile!.mend(wheel.at.car);
    pause(false);
  }
  /** Leaves the game for the map above. */
  function rise() {
    const { x, z } = target();
    orbitAt(x, z, 365, yaw, 0.91);
  }
  /** Goes on to the next place to watch from. */
  function changeView() {
    if (foot) {
      const { camera } = foot;
      camera.view = sights[(sights.indexOf(camera.view) + 1) % sights.length];
      return turn();
    }
    if (!wheel) return;
    const { camera } = wheel.at;
    camera.view = views[(views.indexOf(camera.view) + 1) % views.length];
    turn();
  }
  /** Browsers play nothing before the first touch, so a car that waits at the start is heard from then on. */
  function speak() {
    if (!wheel) return;
    if (wheel.mute) Object.assign(wheel, { sound: (heard ??= carSound()), mute: false });
    else wheel.sound.wake();
  }
  for (const act of ["pointerdown", "pointerup", "keydown"])
    window.addEventListener(act, speak, { capture: true, passive: true, signal });
  let equipped: Promise<void> | undefined;
  /** Readies what a car can meet and break, a little at a time. */
  async function equip(roads: DrivenTown, street: NonNullable<ReturnType<typeof life.street>>) {
    const turn = breath();
    await turn.take();
    roads.ask((i, j) =>
      far?.monuments && crew.solids(i, j).then(({ walls, yards, posts, low, fences }) => {
        const rails = architecture.trims.low(low, wreck!.breaker);
        return { posts: [...posts, ...rails.posts], walls: [...walls, ...architecture.fences(yards, wreck!.breaker), ...rails.walls, ...far!.monuments.fences.walls(fences, wreck!.breaker)] };
      }),
    );
    roads.ask((i, j) => city && Promise.resolve({ posts: city.posts(i, j, 80) }));
    roads.ask((i, j) => {
      const park = far?.park;
      if (!park) return;
      return new Promise((done) => {
        work.give(`playground ${i} ${j}`, (function* () {
          done(yield* park.structures(i, j));
        })());
      });
    });
    // The photograph from above shows crowns, and one that hangs over the road has its trunk elsewhere.
    for (const { x, z, height, index, girth } of trees.yards) {
      if (turn.due()) await turn.take();
      if (height > 1.5 && roads.under(x, z) !== "road" && !street.fleet.nearby(x, z, 3.2).length)
        roads.solid.post([x, z, trunkOf(height), { index, girth }]);
    }
    air = fallout(phone);
    timber = lumber(trees, air, roads.level, architecture.shrubs);
    await poised(air);
    world.add(air);
    wreck = wreckage(phone, roads.level, air, () => embers, {
      level: (x, z) => roads.level(x, z) + roofAt(street.fleet, x, z),
      wall: ([x, z], [u, v], reach) => roads.solid.house([x, z], [x + u * reach, z + v * reach]) * reach,
    });
    wounds = scars(phone);
    await poised(wounds);
    world.add(wounds);
    life.wired(lanes);
    gatherBreakables();
    wreck.expect([architecture.sample()]);
    await poised(wreck);
    world.add(wreck);
    changed = true;
  }
  /** Gets into the nearest parked car. Says whether there was one. */
  async function drive(reach = 60, mute = false) {
    if (me()) return true;
    // Phones only play what was started by the tap itself.
    const sound = mute ? noSound() : (heard ??= carSound());
    sound.wake();
    if (!opening) {
      const { x, z } = target();
      // The car is taken on the map where the streets around it are.
      if ((bound = entered(zone, neighbours, x, z))) {
        turn();
        return true;
      }
    }
    /** Nobody drives after all. */
    const silence = () => {
      if (life.playing()) return;
      sound.stop();
      heard = undefined;
    };
    await life.bikes;
    // Starting the sound takes the browser a while, so the streets wait for the next turn.
    await breath().take();
    const street = life.street(),
      { x, z } = target();
    if (!street || signal.aborted || wheel) {
      silence();
      return Boolean(wheel);
    }
    await enliven(street);
    const onRoad = (x: number, z: number) => roads!.under(x, z) === "road";
    const car =
      life.guest() ??
      carToTake(street.fleet, x, z, reach, onRoad) ??
      (reach < 60
        ? undefined
        : carToTake(street.fleet, x, z, 500, onRoad));
    if (car === undefined) {
      silence();
      return false;
    }
    // The first car of a visit is looked at the longest.
    if (opening && !arrival) street.fleet.spruce?.(car);
    const [u, , v] = street.fleet.row(car);
    await life.wake(roads!, u, v, car, seats);
    if (signal.aborted || wheel) {
      silence();
      return Boolean(wheel);
    }
    sit(car, sound, mute);
    return true;
  }
  /** Readies the streets for someone who plays. */
  async function enliven(street: NonNullable<ReturnType<typeof life.street>>) {
    roads ??= drivenTown(
      { ...data, unwalked: street.things.unwalked },
      (x, z) => [
        ...(around.get(Math.floor(x / cell) + "," + Math.floor(z / cell)) ?? []).map(({ b }) => b),
        ...(city?.near(x, z) ?? []),
      ],
      [
        ...trunks(data.trees, forest.records.map(([, girth]) => girth)),
      ],
      undefined,
      (x, z) =>
        inside([x, z], data.jarry.pond) ||
        Boolean(far?.solid(x, z)),
      () => city && { ground: city.ground, reach: city.reach, holds: beyondZone },
    );
    await (equipped ??= equip(roads, street));
    things ??= lightThings(street.things);
    if (!trail) {
      trail = whirl(phone);
      trail.add((embers = sparks(phone)));
      await poised(trail);
      world.add(trail);
      changed = true;
    }
  }
  // Snow and ice take half of the grip.
  const hold = () => (paths.snow.value > 0.5 ? 0.5 : 1);
  /** What crashes do from now on. */
  function brace({ fleet }: NonNullable<ReturnType<typeof life.street>>) {
    pile ??= pileup(fleet, roads!, hold, life.speedOf);
    debris ??= aftermath(fleet, pile, air!, embers!, roads!.level, trail!.puff);
  }
  /** Goes on with the car, or on foot, as someone was in the other area. */
  async function goOn({ car, foot: walked, spot, sound, stance }: Arrival) {
    if (stance) return sound?.pause(false);
    if (walked) {
      await life.bikes;
      const street = life.street();
      if (!street || signal.aborted) return;
      await enliven(street);
      await life.wake(roads!, ...spot, -1, seats);
      signal.throwIfAborted();
      brace(street);
      // Their shape comes with the people, a moment later.
      for (const until = performance.now() + 15_000; !life.star() && performance.now() < until; signal.throwIfAborted())
        await new Promise((next) => setTimeout(next, 30));
      const who = rouse();
      if (!who) return;
      foot = who;
      who.land(spot, walked.heading);
      who.camera.hung = walked.camera;
      tellHelm();
    } else {
      await drive(60, !sound);
      if (!car || !wheel) return;
      Object.assign(wheel.at.me, structuredClone(car.motion));
      wheel.at.camera.hung = car.camera;
    }
    sound?.pause(false);
    refresh();
  }
  /** Someone is at the wheel of a car from now on. */
  function sit(car: number, sound: CarSound, mute: boolean) {
    const street = life.street()!;
    foot = offer = undefined;
    stopping = 0;
    navigation.cancel();
    // At the start of a visit someone may already hold a key.
    if (!opening) keys.clear();
    forward = thumb = 0;
    paused = false;
    trail!.lift();
    brace(street);
    walking = true;
    orbit.enabled = false;
    wheel = {
      at: ride(street.fleet, car, roads!, hold, life.speedOf, pile),
      sound,
      mute,
    };
    wheel.at.camera.calm = calm;
    forget(sessionStorage);
    select(null);
    light.renew();
    tellHelm();
    refresh();
  }
  /** Leaves the car where it is, whose door falls shut after so many seconds. */
  function leaveCar(shut?: number) {
    if (!wheel) return;
    turnRadio("close");
    wheel.sound.park(shut);
    wheel.at.leave();
    motors.stop();
    lens.look.follow(undefined);
    wheel = undefined;
    thumb = 0;
    paused = lookingBack = false;
    stopping = 0;
    joining = undefined;
    astern = 0;
    tellHelm();
    keys.clear();
    // Nothing stays in the air.
    while (life.tumble(0.05) !== undefined);
    light.renew();
  }
  /** Ends the game: the streets are as quiet as before. */
  function goHome() {
    leaveCar();
    if (foot) {
      foot = offer = undefined;
      paused = false;
      lens.look.follow(undefined);
      life.open(-1, 0);
      tellHelm();
    }
    heard?.stop();
    heard = undefined;
    roads?.solid.stand();
    wreck?.mend();
    wounds?.clear();
    if (timber?.stand()) light.renew();
    if (!life.playing()) return;
    pile?.end();
    life.hush();
    trail?.clear();
    embers?.clear();
    light.renew();
  }
  /** Stops the car to get out of it. */
  function getOut() {
    if (wheel && !stopping) {
      stopping = 1e-3;
      pause(false);
      turn();
    }
  }
  /** Gets out of the car that stands, and goes on beside it. */
  function stepOut() {
    if (!wheel) return;
    const { at } = wheel,
      { car, me } = at,
      from = lastShot!,
      way = yaw + Math.PI / 2;
    const free = (x: number, z: number) => outside(x, z) && Math.hypot(...roads!.solid.hold(x, z, 0.3).map((v, i) => v - [x, z][i])) < 0.05;
    const spot = at.door(free),
      who = rouse();
    // It stands on its wheels again, however it leaned as it stopped.
    life.street()!.fleet.row(car).set(at.footing);
    leaveCar(takes.leave * 0.9);
    if (who) {
      foot = who;
      if (!who.leave(car, from, way)) who.land(spot, me.heading, from);
      tellHelm();
    } else {
      yaw = me.heading - Math.PI / 2;
      pitch = lensAngle = 0;
      camera.position.set(spot[0], y(...spot) + 1.67, spot[1]);
    }
    refresh();
  }
  function orbitAt(
    x: number,
    z: number,
    r: number,
    angle = -0.38,
    tilt = 0.75,
  ) {
    navigation.cancel();
    goHome();
    walking = false;
    orbit.enabled = true;
    keys.clear();
    forward = 0;
    orbit.target.set(x, y(x, z) + Math.min(4, r * 0.08), z);
    camera.position.setFromSphericalCoords(r, tilt, angle).add(orbit.target);
    orbit.update();
    turn();
  }
  const stance = (): Stance =>
    foot
      ? { eye: [foot.me.x, foot.me.y + 1.67, foot.me.z], yaw, pitch: 0 }
      : walking
      ? { eye: camera.position.toArray(), yaw, pitch }
      : { eye: camera.position.toArray(), target: orbit.target.toArray() };
  function resume(to: Stance) {
    const [x, , z] = to.eye;
    if ("yaw" in to) {
      orbitAt(x, z, 20, to.yaw);
      walk();
      life.land([x, z]);
      ({ yaw, pitch } = to);
    } else {
      orbitAt(x, z, 20);
      orbit.target.fromArray(to.target);
    }
    camera.position.fromArray(to.eye);
    if (!walking) orbit.update();
    turn();
  }
  function nearest(roof: Roof, x: number, z: number) {
    return facades(roof).sort(
      (a, b) => distance(a, x, z) - distance(b, x, z),
    )[0];
  }
  function inspect(p: Pole) {
    select({ x: p.x, z: p.z, name: "Pole " + p.id, pole: p });
  }
  function focusPole(p: Pole) {
    orbit.minDistance = 4;
    orbitAt(p.x, p.z, 6.7, Math.atan2(p.normal[0], p.normal[1]), 1.46);
    orbit.target.y = y(p.x, p.z) + 2.32;
    camera.position.y = orbit.target.y + 0.38;
    orbit.update();
    inspect(p);
  }
  function publicTree(index: number): Place {
    const [x, z] = data.trees[index],
      tree = treeInfo(forest, index);
    return {
      x,
      z,
      tree,
      name: tree.name,
      scale: Math.max(16, tree.height * (camera.aspect < 0.8 ? 2.85 : 2.15)),
    };
  }
  function go(row: Place) {
    if (row.tree) {
      orbitAt(row.x, row.z, row.scale!, -0.38, 0.24);
      return;
    }
    if (row.route) {
      orbitAt(row.x, row.z, 83, -0.74, 0.65);
      select(row);
      return;
    }
    if (row.pole) {
      focusPole(row.pole);
      return;
    }
    const f = row.face;
    if (f) {
      const [x, z] = atStreet(f.a, f.b, 0),
        [u, v] = atStreet(f.a, f.b, 1);
      if (row.shop) {
        const w = Math.hypot(f.a[0] - f.b[0], f.a[1] - f.b[1]);
        orbit.minDistance = 4;
        const range = shopRange(w, camera.aspect);
        const [sx, sz] = signTarget(row.shop, camera.aspect);
        orbitAt(
          sx,
          sz,
          range,
          Math.atan2(u - x, v - z) +
            (row.shop.style === "projecting" ? -0.72 : 0.08),
          1.41,
        );
        orbit.target.y = y(sx, sz) + 2.07;
        camera.position.y = orbit.target.y + 1.0;
        orbit.update();
        select(row);
        return;
      }
      orbitAt(
        x,
        z,
        Math.max(26, (row.roof?.h ?? 8) * 2.7),
        Math.atan2(u - x, v - z),
        1.02,
      );
    } else orbitAt(row.x, row.z, row.scale ?? 55);
    select(row.roof ? row : null);
  }
  function walk(place?: Place | null) {
    const t = target(),
      px = t.x,
      pz = t.z;
    if (place?.roof && inspectFront(place)) return;
    let x = px,
      z = pz;
    const b =
      place?.roof ||
      hits.find(
        ({ b, r }) =>
          Math.hypot(px - b.center[0], pz - b.center[1]) < r &&
          inside([px, pz], b.rings),
      )?.b;
    let f = place?.face ?? (b && nearest(b, x, z));
    if (!place && !f) {
      const faces = hits
        .filter(
          ({ b, r }) => Math.hypot(b.center[0] - x, b.center[1] - z) < r + 14,
        )
        .flatMap(({ b }) => facades(b));
      const best = faces.sort(
        (a, b) => distance(a, x, z) - distance(b, x, z),
      )[0];
      if (best && distance(best, x, z) < 12) f = best;
    }
    lensAngle = 0;
    yaw = orbit.getAzimuthalAngle();
    pitch = 0.08;
    if (f) {
      const [a, c] = atStreet(f.a, f.b, 0);
      [x, z] = atStreet(f.a, f.b, f.setback + 1);
      yaw = Math.atan2(x - a, z - c) + (place?.face ? 0.19 : 1.09);
      pitch = place?.face ? 0.29 : 0.04;
    }
    if (!outside(x, z)) {
      const atPond = inside([x, z], data.jarry.pond);
      outer: for (let r = 1; r < 90; r++)
        for (let a = 0; a < 6.28; a += 0.32) {
          const u = x + r * Math.cos(a),
            v = z + r * Math.sin(a);
          if (outside(u, v)) {
            if (atPond) {
              yaw = Math.atan2(u - x, v - z);
              pitch = -0.09;
            }
            x = u;
            z = v;
            break outer;
          }
        }
    }
    navigation.cancel();
    goHome();
    walking = true;
    orbit.enabled = false;
    camera.position.set(x, y(x, z) + 1.67, z);
    life.land([x, z], place && f ? [f.a, f.b] : undefined);
    select(null);
    refresh();
  }
  function inspectFront(row: Place) {
    const roof = row.roof;
    if (!roof) return false;
    // A shop is looked at by itself, not with the whole wall it is part of.
    const face =
      (!row.shop && mainFace(roof, row.name)) ||
      row.face ||
      nearest(roof, row.x, row.z);
    if (!face) return false;
    const fit = row.shop ? undefined : byName.get(row.name);
    const f = fit ? { ...face, a: fit.a, b: fit.b } : face;
    const h = row.shop ? 4.6 : (fit?.height ?? frontHeight(roof, face));
    const eye = streetEye(
      f,
      h,
      camera.aspect,
      data.trees,
      streets.poles,
      outside,
    );
    if (!eye) return false;
    navigation.cancel();
    goHome();
    walking = true;
    orbit.enabled = false;
    keys.clear();
    forward = 0;
    const base = fit ? y(...atStreet(f.a, f.b, 0)) : y(...roof.center),
      level = y(eye.x, eye.z) + 1.7;
    yaw = eye.yaw;
    const top = Math.atan2(base + h - level, eye.range),
      foot = Math.atan2(base - level, eye.range);
    pitch = (top + foot) / 2;
    lensAngle = framing(
      top,
      -foot,
      Math.hypot(f.a[0] - f.b[0], f.a[1] - f.b[1]),
      eye.range,
      camera.aspect,
      walkingAngle(),
    );
    camera.position.set(eye.x, level, eye.z);
    life.land([eye.x, eye.z], [f.a, f.b]);
    select(null);
    refresh();
    return true;
  }
  function overview() {
    orbitAt(
      -30,
      0,
      Math.max(3820, Math.min(12500, 4380 / camera.aspect)),
      0,
      0.025,
    );
    select(null);
  }
  const resize = () => {
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    render.setSize(canvas.clientWidth, canvas.clientHeight, false);
    refresh();
  };
  const options = { signal };
  window.addEventListener("resize", resize, options);
  orbit.addEventListener("change", turn);
  const ray = new T.Raycaster();
  let tapped: { x: number; y: number; time: number } | undefined;
  let down:
    { x: number; y: number; dx: number; dy: number; id: number } | undefined;
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (down || e.button !== 0) {
        down = undefined;
        return;
      }
      down = {
        x: e.clientX,
        y: e.clientY,
        dx: e.clientX,
        dy: e.clientY,
        id: e.pointerId,
      };
      if (walking) canvas.setPointerCapture(e.pointerId);
    },
    options,
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (!walking || down?.id !== e.pointerId) return;
      const hung = wheel?.at.camera ?? foot?.camera;
      if (hung) {
        hung.look(
          ...gazedAt((down.dx - e.clientX) * 0.005, (e.clientY - down.dy) * 0.004),
        );
        down.dx = e.clientX;
        down.dy = e.clientY;
        turn();
        return;
      }
      yaw -= (e.clientX - down.dx) * 0.005;
      pitch = T.MathUtils.clamp(
        pitch - (e.clientY - down.dy) * 0.005,
        -1.25,
        1.25,
      );
      down.dx = e.clientX;
      down.dy = e.clientY;
      turn();
    },
    options,
  );
  canvas.addEventListener(
    "pointercancel",
    () => {
      down = undefined;
    },
    options,
  );
  canvas.addEventListener(
    "pointerup",
    (e) => {
      const p = down;
      down = undefined;
      if (
        me() ||
        p?.id !== e.pointerId ||
        Math.hypot(e.clientX - p.x, e.clientY - p.y) > 6
      )
        return;
      if (!walking) {
        const time = performance.now();
        if (
          tapped &&
          time - tapped.time < 340 &&
          Math.hypot(p.x - tapped.x, p.y - tapped.y) < 22
        ) {
          tapped = undefined;
          select(null);
          navigation.doubleTap([p.x, p.y]);
          return;
        }
        tapped = { x: p.x, y: p.y, time };
      }
      ray.setFromCamera(
        new T.Vector2(
          (p.x / canvas.clientWidth) * 2 - 1,
          1 - (p.y / canvas.clientHeight) * 2,
        ),
        camera,
      );
      const hit = touched(ray.ray, standing);
      if (poles?.visible) {
        const pole = pickPole(
          ray,
          poles,
          camera,
          canvas.clientWidth,
          canvas.clientHeight,
          hit?.distance ?? Infinity,
        );
        if (pole) {
          inspect(pole);
          return;
        }
      }
      const works = life.works(ray.ray, hit?.distance ?? Infinity);
      if (works) {
        select(toldPlace(works));
        return;
      }
      const station = life.rented(ray.ray, hit?.distance ?? Infinity);
      if (station) {
        select({ x: station.x, z: station.z, name: station.name, station });
        return;
      }
      if (fronts.visible && hit) {
        const { x, y, z } = hit;
        const shop = fronts.at(x, y, z);
        if (shop) {
          select(shop);
          return;
        }
      }
      if (trees.visible && (walking || orbit.getDistance() < 155)) {
        const index = pickTree(
          data.trees,
          forest,
          ray.ray,
          y,
          hit?.distance ?? Infinity,
        );
        if (index !== undefined) {
          select(publicTree(index));
          return;
        }
      }
      if (paths.bikes) {
        const result = pickRoute([p.x, p.y], streets.routes, ([x, z]) => {
          const pos = new T.Vector3(x, y(x, z) + 0.16, z).project(camera);
          if (pos.z < 0 || pos.z > 1) return;
          return [
            ((pos.x + 1) * canvas.clientWidth) / 2,
            ((1 - pos.y) * canvas.clientHeight) / 2,
          ];
        });
        if (result) {
          select(result);
          return;
        }
      }
      if (!hit) {
        select(null);
        return;
      }
      const roof = data.buildings[hit.which],
        { x, z } = hit;
      const face = nearest(roof, x, z);
      const name = face?.address || roof.addresses[0] || "Roof " + roof.id;
      select({ x, z, name, face, roof });
    },
    options,
  );
  // A finger only counts as a touch of the page once it is lifted.
  for (const event of ["pointerdown", "pointerup"])
    window.addEventListener(
      event,
      () => {
        wheel?.sound.wake();
        tellHelm();
      },
      options,
    );
  window.addEventListener(
    "keydown",
    (e) => {
      // A Mac never tells that a key was let go while Command is down.
      if (e.metaKey) keys.clear();
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.metaKey ||
        e.ctrlKey
      )
        return;
      const key = e.key.toLowerCase();
      tellHelm("keys");
      wheel?.sound.wake();
      if (key === "e" && !e.repeat && walking) {
        if (me()) door();
        else void drive(6);
        return;
      }
      if (me() && (key === "p" || key === "escape")) {
        if (!e.repeat) pause(!paused);
        return;
      }
      if (key === "t") return hour.turn(e.shiftKey ? -1 : 1);
      if (paused) return;
      if (me() && key === "v") {
        if (!e.repeat) changeView();
        return;
      }
      if (wheel && key === "q") {
        if (!e.repeat) turnRadio("hold");
        return;
      }
      if (radio.open && ["arrowleft", "arrowright", "enter"].includes(key)) {
        e.preventDefault();
        if (key !== "enter") turnRadio(key === "arrowleft" ? "previous" : "next");
        else if (!e.repeat) turnRadio("flip");
        return;
      }
      if (key === "c") lookingBack = true;
      // The space bar is the handbrake, never a press on the last button.
      if (me() && key === " ") e.preventDefault();
      if (foot && key === " ") {
        if (!e.repeat) foot.jump();
        return;
      }
      keys.add(key);
      turn();
    },
    options,
  );
  window.addEventListener(
    "keyup",
    (e) => {
      const key = e.key.toLowerCase();
      keys.delete(key);
      if (key === "q") turnRadio("letGo");
      if (key === "c") lookingBack = false;
    },
    options,
  );
  window.addEventListener(
    "blur",
    () => {
      keys.clear();
      forward = thumb = 0;
      stride = { aside: 0, ahead: 0, sprint: false };
      lookingBack = tuning = false;
      turnRadio("close");
      motors.stop();
    },
    options,
  );
  resize();
  const query = new URLSearchParams(location.search).get("q");
  // Not every number of a street is on the map.
  const result = query ? [query, query.replace(/^\s*\d+\S*\s+/, "")].flatMap((words) => [...cornersOf(streets.names, words), ...search(rows, words)])[0] : undefined;
  const specific = streets.poles.find(
    (p) => p.id === Number(params.get("pole")),
  );
  const crossing = streets.crossings.find(
    (m) => String(m.id) === params.get("crossing"),
  );
  const route = streets.routes.find(
    (r) => r.id === Number(params.get("route")),
  );
  const destination = shops.find((s) => s.shop.key === params.get("shop"));
  const locationKey = params.get("tree");
  const treeIndex = locationKey
    ? data.trees.findIndex(([x, z]) => x + "," + z === locationKey)
    : -1;
  // A shared view: x, z, distance, direction and tilt, or an eye at street level.
  const stand = (params: URLSearchParams) => {
    const view = params.get("at")?.split(",").map(Number);
    if (!view || view.length < 3 || !view.every(Number.isFinite)) return false;
    const [x, z, range, angle = -0.38, tilt = 0.75] = view;
    if (params.get("view") === "street") {
      orbitAt(x, z, 20, angle);
      walk();
      // Nobody is set down in a building: they stay in front of it.
      if (outside(x, z)) {
        camera.position.set(x, y(x, z) + 1.67, z);
        life.land([x, z]);
        yaw = angle;
      }
    } else orbitAt(x, z, range, angle, tilt);
    return true;
  };
  // Back and forward return to the view of each address.
  window.addEventListener("popstate", () => areaOf(location.search) === area && stand(new URLSearchParams(location.search)), { signal });
  if (seat) {
    const [x, z] = seat;
    orbitAt(x, z, 20);
    walking = true;
    orbit.enabled = false;
    camera.position.set(x, y(x, z) + 1.67, z);
  } else if (resumed?.stance) resume(resumed.stance);
  else if (stand(params)) refresh();
  else if (treeIndex >= 0) {
    const tree = publicTree(treeIndex);
    go(tree);
    select(tree);
  } else if (destination) go(destination);
  else if (route) {
    paths.bikes = true;
    const [x, z] = routeCenter(route);
    go({ name: route.name, x, z, route });
  } else if (specific) focusPole(specific);
  else if (crossing)
    orbitAt(crossing.lines[0][0], crossing.lines[0][1], 44, -0.45, 0.51);
  else if (result) {
    go(result);
    if (params.get("view") === "street") {
      walk(result);
      if (walking && result.face && params.get("look") === "entrance") {
        const {
          eye: [x, z],
          target: [u, v],
        } = entranceView(result.face);
        if (outside(x, z)) {
          camera.position.set(x, pavementHeight(data.heights, x, z) + 1.72, z);
          life.land([x, z], [result.face.a, result.face.b]);
          yaw = Math.atan2(x - u, z - v);
          pitch = -0.19;
          lensAngle = 0;
        }
      }
    }
  } else if (location.hash === "#overview") overview();
  else orbitAt(...area.start, 365, -0.7, 0.91);
  signal.addEventListener("abort", () => {
    heard?.stop();
    motors.stop();
    cancelAnimationFrame(listening);
    cancelAnimationFrame(frame);
    orbit.dispose();
    texture.dispose();
    plateSheet.texture.dispose();
    paths.dispose();
    far?.water?.drain();
    trees.dispose();
    fronts.dispose();
    world.traverse((m) => {
      if (m instanceof T.Mesh) {
        m.geometry.dispose();
        m.material.map?.dispose();
        m.material.dispose();
        if (m instanceof T.InstancedMesh) m.dispose();
      }
    });
    lens.dispose();
    hanging.dispose();
    render.dispose();
    // A browser may keep the canvas that was last touched, and with it all that this refers to.
    upright();
    // The chip gives back what it holds at once, not when the page tidies up some day.
    render.forceContextLoss();
  });
  setSeason(resumed?.season ?? seasonFrom(params.get("season")));
  // Every shader is asked for before the first picture, which then need not wait for any.
  const prepared = Promise.all([...poisedEarly, poised(world)]);
  if (hasty) {
    ready = true;
    draw(performance.now());
    await Promise.all([arrival ? goOn(arrival) : drive(60, true), prepared]);
    // The street close by has to stand before anyone sees it.
    while (
      !architecture.settled(near) ||
      blocks.waiting(60) ||
      work.waiting()
    ) {
      await new Promise((next) => setTimeout(next, 16));
      signal.throwIfAborted();
    }
  } else {
    blocks.approach(target().x, target().z, walking ? 0 : orbit.getDistance());
    await Promise.all([blocks.first(), furnishFar(), sharpened, prepared]);
  }
  signal.throwIfAborted();
  await lens.prepare(world, camera);
  signal.throwIfAborted();
  opening = false;
  ready = true;
  settled.abort();
  if (hasty) {
    uncover();
    surround(target().x, target().z);
  }
  document.fonts.ready.then(() => {
    stamps.clear();
    refresh();
  });
  changed = dirty = true;
  if (!frame) draw(performance.now());
  life.bikes.then(() => {
    solids.push(...life.markings());
    refresh();
  });
  // The rest of the city follows the first picture.
  const beyond = async () => {
    if (hasty) {
      await new Promise((next) => setTimeout(next, 400));
      await furnishFar();
    }
    neighbours = await neighboursOf(area, noted);
    return cityAround(
      phone,
      paths.snow,
      signal,
      (x, z) => pavementHeight(data.heights, x, z),
      trees.crowns,
    );
  };
  beyond()
    .then(async (beyond) => {
      const glow = zoneWall(zone, (x, z) => pavementHeight(data.heights, x, z), phone, (x, z) => !goesOn(neighbours, x, z));
      await poised(beyond);
      await poised(glow);
      signal.throwIfAborted();
      city = beyond;
      wall = glow;
      world.add(city, wall);
      paths.outside(beyond.streets, beyond.level);
      life.beyond(beyond.level);
      solids.push(city);
      canvas.dataset.city = "";
      light.renew();
      refresh();
    })
    .catch((error) => {
      if (!signal.aborted) console.warn("City beyond unavailable", error);
    })
    .then(() => letGo(kitOf(area.base, phone)))
    // Then come the models of cars that are rare enough to wait.
    .then(() => life.complete())
    .then(refresh, (error) => {
      if (!signal.aborted) console.warn("Some cars unavailable", error);
    });
  return {
    setSeason,
    rows,
    /** The street corners that some words ask for. */
    corners: (words: string) => cornersOf(streets.names, words),
    /** Places worth a look, for whoever searches for nothing yet. */
    explore,
    /** Where the drawing of particular places comes from. */
    about,
    /** Metres of bike routes. */
    bikeLength: streets.routes.reduce((sum, r) => sum + r.length, 0),
    drawings: [...byName.keys()],
    go,
    startedWalking: walking,
    inspect: inspectFront,
    inferred: (row: Place) => {
      const wall = (row.roof && mainFace(row.roof, row.name)) ?? row.face;
      return (
        (wall &&
          elevations.get(wall)?.openings.filter((p) => p.inferred).length) ??
        0
      );
    },
    municipal: (on: boolean) => {
      showMunicipal(on);
      center = [Infinity, Infinity];
      refresh();
    },
    stats: data.stats,
    samples: shops.filter((s) => s.shop.style !== "inferred"),
    shopCount: shops.length,
    nearestShop: () => {
      const { x, z } = target();
      const nearest = shops
        .slice()
        .sort(
          (a, b) => Math.hypot(x - a.x, z - a.z) - Math.hypot(x - b.x, z - b.z),
        )[0];
      if (nearest) go(nearest);
    },
    toggleShops: (on: boolean) => {
      retail = on;
      center = [Infinity, Infinity];
      refresh();
    },
    bikeView: paths.bikes,
    date: streets.date,
    crossingCount: streets.crossings.length,
    toggleBikes: (on: boolean) => {
      paths.bikes = on;
      if (close) paths.update(...center);
      refresh();
    },
    toggleSigns: (on: boolean) => {
      showSigns = on;
      light.renew();
      refresh();
    },
    toggleMarkings: (on: boolean) => {
      life.setPaint(on);
      refresh();
    },
    nearest: () => {
      const p = nearestPole(streets.poles, target().x, target().z);
      if (p) focusPole(p);
    },
    drive,
    door,
    /** What a thumb on the glass asks for on foot, from -1 to 1 aside and ahead. */
    stride: (to: Partial<typeof stride>) => {
      Object.assign(stride, to);
      turn();
    },
    jump: () => foot?.jump(),
    pause,
    repair,
    gaze,
    hour,
    rise,
    changeView,
    /** Holds a control of the car or lets it go, named after its key. */
    hold: (key: "w" | "s" | " " | "h", on: boolean) => {
      if (on) keys.add(key);
      else keys.delete(key);
      turn();
    },
    /** Turns the wheel, from -1 to the right to 1 to the left. */
    steer: (to: number) => {
      thumb = to;
      turn();
    },
    move: (d: number) => {
      forward = d;
      turn();
    },
    resetNorth: () =>
      orbitAt(
        orbit.target.x,
        orbit.target.z,
        orbit.getDistance(),
        0,
        orbit.getPolarAngle(),
      ),
    toggleTilt: () =>
      orbitAt(
        orbit.target.x,
        orbit.target.z,
        orbit.getDistance(),
        orbit.getAzimuthalAngle(),
        orbit.getPolarAngle() < 0.05 ? 0.88 : 0.001,
      ),
    nearestTree() {
      const { x, z } = target();
      let index = 0,
        distance = Infinity;
      data.trees.forEach(([u, v], i) => {
        const d = Math.hypot(u - x, v - z);
        if (d < distance) {
          index = i;
          distance = d;
        }
      });
      const tree = publicTree(index);
      go(tree);
      select(tree);
    },
    canopy: (on: boolean) => {
      trees.visible = on;
      light.renew();
      refresh();
    },
  };
}
export type Scene = Awaited<ReturnType<typeof start>>;
