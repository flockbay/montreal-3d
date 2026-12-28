import * as T from "three";
import { fittings } from "./fittings";
import { gardens } from "./gardens";
import type { Point } from "./geo";
import type { Heights } from "./grid";
import { groveOf, type MountainPark } from "./island/mountainPark";
import { levelAt, plans, type Plan } from "./island/shapes";
import type { Tile } from "./island/tiles";
import { lookoutHeight } from "./island/royal";
import { trailFurniture } from "./island/trails";
import type { Stage } from "./quarter";
import { solidMaterial } from "./solids";
import { trimmed } from "./lean";

/** A near tile borrows the district's plants, portraits, scans and season. Positions are world metres. */
export function mountainGrounds(
  stage: Stage, data: MountainPark, grove: ReturnType<typeof groveOf>, corner: Point, levels: Int16Array, ready: () => void,
) {
  const { phone, work, render, foliage, poised, soil, shown } = stage;
  const [west, north] = corner, group = new T.Group(), controller = new AbortController();
  const plan: Plan = plans.near;
  const level = (x: number, z: number) => levelAt({ heights: levels } as Tile, plan, x - west, z - north);
  const heights: Heights = Array.from({ length: 65 * 65 }, (_, k) =>
    Math.round(100 * level(west + (k % 65) * 8, north + Math.floor(k / 65) * 8)));
  heights.cells = [64, 64];
  heights.middle = [west + 256, north + 256];

  const trees = gardens({ trees: grove.trees, heights, walk: [], road: [] }, grove.forest, foliage, [], undefined,
    { render, phone, signal: controller.signal, changed: ready, poised }, [], shown.season, []);
  const prefix = "mountain " + corner.join() + " ";
  const items = { ...data.items, swings: (data.items.swings ?? []).map((a) => [...a, 3.4]) };
  const placed = fittings(items, (x, z) => lookoutHeight(x, z) ?? level(x, z), soil.snow, phone, { give: (name, job) => work.give(prefix + name, job) });
  group.add(trees, placed);
  let floor: ReturnType<typeof trailFurniture>["floor"] | undefined;
  function* build() {
    yield;
    const s = trailFurniture(data, level);
    if (!s.position.length) return;
    yield;
    const mesh = new T.Mesh(trimmed(s.geometry()), solidMaterial(soil.snow));
    mesh.receiveShadow = mesh.castShadow = true;
    floor = s.floor;
    group.add(mesh);
    stage.changed(true);
  }
  work.give(prefix + "trails", build());
  return {
    group, look: trees.look, setSeason: trees.setSeason, setRange: placed.setRange,
    floor: (x: number, z: number) => lookoutHeight(x, z) ?? floor?.(x, z),
    dispose() {
      controller.abort();
      work.drop(prefix);
      group.removeFromParent();
      trees.dispose();
      const kept = new Set(foliage.kept());
      group.traverse((o) => {
        if (!(o instanceof T.Mesh)) return;
        if (o instanceof T.InstancedMesh) o.dispose();
        o.geometry.dispose();
        if (!kept.has(o.material)) o.material.dispose();
      });
    },
  };
}
