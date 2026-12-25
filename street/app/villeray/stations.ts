import * as T from "three";
import * as shapes from "./stationShapes.ts";
import { back, front, halfOf, layout, stations, within, type Station } from "./stationPlan.ts";
import { sidewalkRise } from "./slabs.ts";
import { weathered } from "./weathered.ts";
import type { Reflections } from "./reflections";

/** The BIXI stations of the season, with every dock, drawn around the viewer. */
export function bikeShare(
  ground: (x: number, z: number) => number,
  snow: { value: number },
  mirror: Pick<Reflections, "use">,
  phone: boolean,
) {
  const group = new T.Group();
  const map = shapes.stationSheet();
  const material = weathered(
    mirror.use(new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, map })),
    snow,
  );
  material.shadowSide = T.DoubleSide;
  const near = phone ? 26 : 42,
    far = phone ? 230 : 380;
  const white = new T.Color("#fff"),
    blue = new T.Color("#2a7cc9"),
    grey = new T.Color("#b0b5b7");
  const kinds = {
    docks: shapes.dock(),
    kiosks: shapes.kiosk(),
    billboards: shapes.billboard(),
    grey: shapes.bicycle(false),
    electric: shapes.bicycle(true),
    farDocks: shapes.farDock(),
    farBicycles: shapes.farBicycle(),
  };
  type Kind = keyof typeof kinds;
  const all = stations.map((s) => {
    const rise = s.raised ? sidewalkRise : 0;
    const spot = (x: number, z: number) =>
      new T.Matrix4().makeRotationY(s.heading).setPosition(x, ground(x, z) + rise, z);
    const { docks, kiosk, panel } = layout(s);
    return {
      station: s,
      y: ground(s.x, s.z) + rise,
      docks: docks.map(([x, z, bike]) => ({ at: spot(x, z), bike })),
      kiosk: spot(...kiosk),
      panel: spot(...panel),
    };
  });
  const here = (s: Station) => (snow.value > 0.5 ? s.winter : s.summer);
  const most = { kiosks: stations.length, billboards: stations.length } as Partial<Record<Kind, number>>;
  const docks = stations.reduce((n, s) => n + s.docks, 0);
  const meshes = Object.fromEntries(
    Object.entries(kinds).map(([name, shape]) => {
      const mesh = new T.InstancedMesh(shape, material, most[name as Kind] ?? docks);
      // One program for all: the distant bicycles are painted one by one.
      for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, white);
      mesh.count = 0;
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.name = `bixi ${name}`;
      group.add(mesh);
      return [name, mesh];
    }),
  ) as unknown as Record<Kind, T.InstancedMesh>;
  const eye = new T.Vector3(Infinity, 0, 0);
  let wintry: boolean | undefined;

  const put = (kind: Kind, at: T.Matrix4) => {
    const mesh = meshes[kind];
    mesh.setMatrixAt(mesh.count, at);
    return mesh.count++;
  };
  return Object.assign(group, {
    /** Draws what is near a viewer who moved on. */
    follow(to: T.Vector3) {
      const now = snow.value > 0.5;
      if (now === wintry && eye.distanceTo(to) < 4) return;
      wintry = now;
      eye.copy(to);
      for (const m of Object.values(meshes)) m.count = 0;
      for (const { station: s, y, docks, kiosk, panel } of all) {
        const away = Math.hypot(s.x - eye.x, y - eye.y, s.z - eye.z);
        if (away > far + 20 || !here(s)) continue;
        put("kiosks", kiosk);
        put("billboards", panel);
        for (const { at, bike } of docks) {
          const e = at.elements;
          const close = Math.hypot(e[12] - eye.x, e[13] - eye.y, e[14] - eye.z) < near;
          put(close ? "docks" : "farDocks", at);
          if (!bike) continue;
          if (close) put(bike, at);
          else meshes.farBicycles.setColorAt(put("farBicycles", at), bike === "grey" ? grey : blue);
        }
      }
      for (const m of Object.values(meshes)) {
        m.visible = m.count > 0;
        m.instanceMatrix.needsUpdate = true;
      }
      meshes.farBicycles.instanceColor!.needsUpdate = true;
    },
    /** The station that a look meets before anything else does. */
    pick(ray: T.Ray, limit: number): Station | undefined {
      const { origin: o, direction: d } = ray;
      const box = new T.Box3(),
        own = new T.Ray(),
        hit = new T.Vector3();
      let best: Station | undefined;
      let least = Math.min(limit + 0.3, 160);
      for (const { station: s, y } of all) {
        if (!here(s)) continue;
        const [u, v] = within(s, o.x, o.z),
          [a, b] = within(s, s.x + d.x, s.z + d.z);
        own.origin.set(u, o.y - y, v);
        own.direction.set(a, d.y, b);
        const half = halfOf(s);
        box.min.set(-back, 0, -half);
        box.max.set(front, 1.15, half);
        if (!own.intersectBox(box, hit)) continue;
        const away = hit.distanceTo(own.origin);
        if (away < least) [least, best] = [away, s];
      }
      return best;
    },
    dispose() {
      for (const m of Object.values(meshes)) {
        m.geometry.dispose();
        m.dispose();
      }
      material.dispose();
      map.dispose();
    },
  });
}
