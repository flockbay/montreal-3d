import * as T from "three";
import { pavementHeight } from "../slabs.ts";
import { height, type District, type Point } from "../geo.ts";
import { finishes } from "./finishes.ts";
import { Kit } from "./kit.ts";
import { sites } from "./sites.ts";

export type Site = {
  name: string;
  /** The mapped roofs this building stands for. */
  roofs: number[];
  /** Where the building's own zero lies on the map, and how far its front is turned. */
  origin: Point;
  degrees: number;
  /** Metres from the origin to its furthest corner. */
  radius: number;
  build: (kit: Kit) => void;
};

/** From a building's own plan to the map. */
export function placed({ origin, degrees }: Site) {
  const t = (degrees * Math.PI) / 180,
    c = Math.cos(t),
    s = Math.sin(t);
  return (u: number, v: number): Point => [
    origin[0] + u * c - v * s,
    origin[1] + u * s + v * c,
  ];
}

export function carve(site: Site, level: number, heights: number[]) {
  const at = placed(site);
  const base = height(heights, ...site.origin);
  const kit = new Kit(level, (u, v) => pavementHeight(heights, ...at(u, v)) - base);
  site.build(kit);
  return kit;
}

/** Leaves the mapped blocks of these buildings to their own model. */
export function clearSites(data: District) {
  const taken = new Set(sites.flatMap((s) => s.roofs));
  for (const b of data.buildings)
    if (taken.has(b.id)) {
      b.modelled = true;
      b.faces = [];
      b.front = b.front.map(() => -1);
    }
}

/** Churches, public buildings and métro entrances, each modelled after its own photographs. */
export function landmarks(
  data: District,
  render: T.WebGLRenderer,
  phone: boolean,
  snow: { value: number },
) {
  const group = new T.Group();
  const material = finishes(render, phone, snow);
  // Metres from the eye to the nearest wall where a finer model takes over.
  const [close, middle] = phone ? [75, 320] : [130, 520];
  const places = sites.map((site) => {
    const [x, z] = site.origin;
    const spot = new T.Group();
    spot.position.set(x, height(data.heights, x, z), z);
    spot.rotation.y = (-site.degrees * Math.PI) / 180;
    group.add(spot);
    const owner = data.buildings.findIndex((b) => b.id === site.roofs[0]);
    return { site, spot, owner, levels: [] as (T.Mesh | undefined)[], shown: -1 };
  });
  type Placed = (typeof places)[number];
  function level(place: Placed, i: number) {
    const known = place.levels[i];
    if (known) return known;
    const kit = carve(place.site, i, data.heights);
    const mesh = new T.Mesh(kit.geometry(), material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.visible = false;
    mesh.userData.owners = new Array(kit.triangles).fill(place.owner);
    place.levels[i] = mesh;
    place.spot.add(mesh);
    return mesh;
  }
  function show(place: Placed, i: number) {
    if (place.shown === i) return false;
    const next = level(place, i);
    for (const mesh of place.levels) if (mesh) mesh.visible = mesh === next;
    place.shown = i;
    return true;
  }
  for (const place of places) show(place, 2);
  return Object.assign(group, {
    /** Picks the model of each building for this eye. Says whether any changed. */
    view(eye: T.Vector3) {
      let changed = false;
      for (const place of places) {
        const away =
          eye.distanceTo(place.spot.position) - place.site.radius;
        const slack = (i: number) => (place.shown <= i && place.shown >= 0 ? 1.12 : 1);
        const wanted = away < close * slack(0) ? 0 : away < middle * slack(1) ? 1 : 2;
        changed = show(place, wanted) || changed;
      }
      return changed;
    },
  });
}
