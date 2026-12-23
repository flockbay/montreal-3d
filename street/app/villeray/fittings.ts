import * as T from "three";
import { furniture, playthings, plot } from "./playthings";
import { Solids, solidMaterial } from "./solids";

type Items = Record<string, number[][]>;

function standing([x, z, angle]: number[], level: number) {
  return new T.Matrix4().makeRotationY(angle ?? 0).setPosition(x, level, z);
}

/** Benches, tables, lamps, garden beds and play equipment of every park. */
export function fittings(
  items: Items,
  y: (x: number, z: number) => number,
  snow: { value: number },
  phone: boolean,
) {
  const group = new T.Group();
  const material = solidMaterial(snow);
  function repeated(shape: Solids, sites: number[][], reach: number) {
    const mesh = new T.InstancedMesh(shape.geometry(), material, sites.length);
    sites.forEach((site, i) =>
      mesh.setMatrixAt(i, standing(site, y(site[0], site[1]))),
    );
    mesh.computeBoundingSphere();
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.reach = reach;
    group.add(mesh);
  }
  for (const [kind, draw] of Object.entries(furniture)) {
    const sites = items[kind] ?? [];
    if (!sites.length) continue;
    const shape = new Solids();
    draw(shape);
    repeated(shape, sites, kind === "lamp" ? 900 : 420);
  }
  for (const crop of [0, 1, 2]) {
    const sites = (items.plot ?? []).filter((p) => p[5] % 3 === crop);
    if (!sites.length) continue;
    const shape = new Solids();
    plot(shape, crop, phone);
    repeated(shape, sites, phone ? 300 : 520);
  }
  const played = new Solids();
  for (const [kind, draw] of Object.entries(playthings))
    for (const item of items[kind] ?? []) {
      played.place = standing(item, y(item[0], item[1]));
      draw(played, item);
    }
  if (played.position.length) {
    const mesh = new T.Mesh(played.geometry(), material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.reach = 1500;
    group.add(mesh);
  }
  return Object.assign(group, {
    /** Leaves out what would be smaller than a pixel. */
    setRange(range: number) {
      for (const m of group.children) m.visible = range < m.userData.reach;
    },
  });
}
