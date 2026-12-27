import * as T from "three";
import { unpack } from "./freight.ts";
import type { Mason } from "./mason";
import { block } from "./geo.ts";
import { outfit, type Chunk } from "./outfit.ts";
import { openingMaterial, plainWalls } from "./panels.ts";
import { grain, roofMaterial } from "./roofSurface.ts";
import type { Cover, Skyline } from "./skyline.ts";

// Beyond this many metres the drawn fronts are replaced by their openings alone.
export const frontsUpTo = 500;

const discard = (group: T.Group) =>
  group.traverse((o) => (o as Partial<T.Mesh>).geometry?.dispose());
type Block = {
  key: string;
  x: number;
  z: number;
  away: number;
  plain?: T.Group;
  full?: T.Group;
  /** Whether it has been asked for, plainly and in full. */
  laid?: boolean;
  asked?: boolean;
  /** Unavailable on this visit. Moving on gives each one another chance. */
  missing?: Error;
  missingPlain?: boolean;
};

/**
 * Every building as plain walls under its true roof. Parapets, windows, galleries and what stands
 * on the roofs follow around the view, once `approach` asks for them. A mason cuts them all.
 */
export function buildings(
  mason: Mason,
  snow: { value: number },
  tiles: T.DataArrayTexture | undefined,
  phone: boolean,
  motion: { moving: boolean },
  changed: () => void,
  /** Readies the programs of a part before it is shown. */
  poised: (part: T.Object3D) => Promise<void>,
  /** Hears which buildings hide what stands behind them. */
  skyline: Skyline,
  signal: AbortSignal,
  /** The part of the city that these belong to. */
  of = "",
  /** Once the first view is ready, the rest of the skyline can follow. */
  begun?: Promise<void>,
) {
  const noise = grain();
  const materials = {
    walls: plainWalls(tiles, noise),
    roofs: roofMaterial(noise, snow),
    panels: openingMaterial(tiles, noise, snow),
  };
  const group = new T.Group();
  const blocks: Block[] = [];
  let listed = false;
  let read = true,
    beyond = false;
  let municipal: T.Group | undefined;
  function show() {
    if (municipal) municipal.visible = !read;
    for (const { plain, full } of blocks) {
      if (plain) plain.visible = read && !full;
      if (!full) continue;
      full.visible = read;
      const far = full.getObjectByName("far");
      if (far) far.visible = beyond;
    }
  }

  const dressing = outfit(snow);
  let spot: [x: number, z: number, reach: number] | undefined;
  // The queue changes only when the focus moves, even if many blocks arrive in one frame.
  function order() {
    const [x, z] = spot!;
    const gap = (from: number, at: number) =>
      Math.max(0, from * block - at, at - (from + 1) * block);
    for (const p of blocks) {
      p.away = Math.hypot(gap(p.x, x), gap(p.z, z));
      p.missing = undefined;
      p.missingPlain = false;
      retire(p);
    }
    blocks.sort((a, b) => a.away - b.away);
    ask();
    lay();
  }
  let opening = Boolean(begun);
  begun?.then(() => {
    opening = false;
    if (!spot || signal.aborted) return;
    ask();
    lay();
  });
  // While the nearest street takes shape, plain walls fill the view behind it.
  const reach = () => (opening ? 160 : spot![2]);
  const lacking = () =>
    blocks.find((p) => !p.full && !p.asked && !p.missing && p.away < reach());
  // Metres around the spot within which every building stands at least plainly.
  let wide = 0,
    laying = 0;
  // Keep the blocks just left long enough for someone who turns back.
  const distant = (p: Block) => p.away > spot![2] + block;
  const outside = (p: Block) => p.away > wide + block;
  function retire(p: Block) {
    if (p.plain && (outside(p) || (p.full && !distant(p)))) {
      group.remove(p.plain);
      discard(p.plain);
      p.plain = undefined;
      p.laid = false;
    }
    // Inside the skyline a full block stands until its plain walls can take over.
    if (p.full && distant(p) && (p.plain || outside(p))) {
      group.remove(p.full);
      discard(p.full);
      p.full = undefined;
      dressing.keep(p.key, []);
      skyline.keep(p.x, p.z, undefined, of);
      if (p.plain) p.plain.visible = read;
    }
  }
  // Only the map from above needs plain walls while it waits for every block.
  const bare = () =>
    blocks.find(
      (p) =>
        !p.plain && !p.laid && !p.missingPlain && (!p.full || distant(p)) &&
        p.away < (opening ? 500 : wide) && (p.missing || wide === Infinity || p.away >= reach()),
    );
  let awaited: (() => void)[] = [];
  // Metres around the street that has to stand in full before anything further away is made.
  const close = 60;
  function waiting(near: number) {
    if (!listed) return true;
    for (const p of blocks) {
      if (p.away >= near) break;
      if (!p.full && !p.missing) return true;
    }
    return false;
  }
  function check(near: number) {
    for (const p of blocks) if (p.missing && p.away < near) throw p.missing;
    return waiting(near);
  }
  const pressing = () => wide < Infinity && waiting(close);
  /** Has the missing buildings made plainly, a few blocks at a time. */
  function lay() {
    while (spot && laying < 3) {
      const next = bare();
      if (!next || pressing()) break;
      next.laid = true;
      laying++;
      mason
        .plain(next.key)
        .then((load) => {
          if (signal.aborted) return;
          next.plain = unpack(load, materials);
          next.plain.visible = read && !next.full;
          group.add(next.plain);
          retire(next);
        })
        .catch((error) => {
          next.missingPlain = true;
          next.laid = false;
          failed(error);
        })
        .finally(() => {
          laying--;
        })
        .then(() => {
          if (signal.aborted) return;
          lay();
          if (laying > 2) return;
          show();
          changed();
          if (!laying && !pressing()) for (const done of awaited.splice(0)) done();
        })
        .catch(failed);
    }
    if (!laying && listed && !pressing())
      for (const done of awaited.splice(0)) done();
  }
  let made: { place: Block; full: T.Group; chunks: Chunk[]; cover: Cover }[] = [],
    busy = 0;
  // Several blocks appear together, so the picture settles only a few times.
  function place() {
    for (const { place, full, chunks, cover } of made) {
      place.asked = false;
      place.full = full;
      group.add(place.full);
      dressing.keep(place.key, chunks);
      skyline.keep(place.x, place.z, cover, of);
      retire(place);
    }
    made = [];
    show();
    changed();
    ask();
    lay();
  }
  // Asks for two blocks at a time, so that a new view never waits long for its turn.
  function ask() {
    while (busy < 2) {
      const next = lacking();
      if (!next || (busy && next.away > close && pressing())) break;
      next.asked = true;
      busy++;
      mason
        .full(next.key)
        .then(async ({ load, chunks, cover }) => {
          const full = unpack(load, materials);
          await poised(full);
          made.push({ place: next, full, chunks, cover });
        })
        .catch((error) => {
          next.asked = false;
          next.missing = error;
          failed(error);
        })
        .then(() => {
          busy--;
          if (signal.aborted) return;
          // The last block missing from the street itself is not kept back for others.
          const complete =
            pressing() &&
            blocks.every(
              (p) => p.full || p.missing || p.away >= close || made.some(({ place }) => place === p),
            );
          if (made.length >= (wide === Infinity ? 8 : 2) || complete || !(busy || lacking()))
            settled();
          ask();
          if (next.missing) lay();
        })
        .catch(failed);
    }
  }
  // A moving view keeps its rhythm: the blocks wait for a frame.
  const settled = () =>
    motion.moving
      ? requestAnimationFrame(() => !signal.aborted && place())
      : place();
  const failed = (error: unknown) => {
    if (!signal.aborted) console.error("Buildings unavailable", error);
  };
  mason.opened
    .then(({ places }) => {
      for (const key of places) {
        const [x, z] = key.split(" ").map(Number);
        blocks.push({ key, x, z, away: Infinity });
      }
      listed = true;
      if (spot) order();
    })
    .catch(failed);
  return Object.assign(group, {
    outfit: dressing,
    /** Once every building around the last spot stands. */
    first: () =>
      new Promise<void>((done) => {
        awaited.push(done);
        lay();
      }).then(() => { check(close); }),
    /** Checks the first view for missing buildings while the loading screen can offer a retry. */
    check,
    /** Whether the view still lacks buildings in full detail within `near` metres. */
    waiting,
    /** Asks for full detail around a place, seen from `range` metres. */
    approach(x: number, z: number, range: number) {
      // From the street nobody sees further than this, and from above everything.
      const across = range < 165 ? (phone ? 900 : 1100) : Infinity;
      const reach = T.MathUtils.clamp(range * 2 + 220, phone ? 260 : 340, phone ? 950 : 1300);
      if (
        spot &&
        Math.hypot(x - spot[0], z - spot[1]) < 40 &&
        Math.abs(reach - spot[2]) < 60 &&
        across === wide
      )
        return;
      spot = [x, z, reach];
      wide = across;
      order();
    },
    /** What the photographs showed or only the city's records, and fronts as seen from afar. */
    show(photographed: boolean, afar: boolean) {
      if (read === photographed && beyond === afar) return;
      read = photographed;
      beyond = afar;
      if (!read && !municipal) {
        municipal = new T.Group();
        group.add(municipal);
        mason
          .municipal()
          .then((load) => {
            municipal!.add(unpack(load, materials));
            changed();
          })
          .catch(failed);
      }
      show();
    },
    dispose() {
      for (const place of blocks)
        for (const g of [place.plain, place.full]) if (g) discard(g);
      noise.dispose();
    },
  });
}
