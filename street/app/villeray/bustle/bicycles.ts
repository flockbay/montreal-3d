import * as T from "three";
import { bicycleCranks, bicycleFor, bicycleFrame, bicycleHubs, bicycleWheel, builds, tyreOf, type Build, type Tyre } from "../bicycleShapes.ts";
import { Kit } from "../kit.ts";

/** Metres that a bicycle rolls while its pedals go round once. */
export const gear = 4.6;
/** Where a ridden bicycle is, and how far it has rolled. */
export type Ridden = {
  slot: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  /** How the road rises ahead. */
  slope: number;
  rolled: number;
  /** How far it leans to the right, and how far its front wheel is bent, from 0 to 1. */
  roll?: number;
  bent?: number;
  /** What it looks like, where that does not follow from its number. */
  look?: { build: Build; colour: string };
  /** How far it rolled while its pedals went round, for one that also freewheels. */
  pedalled?: number;
  /** How far the front wheel points to the left. */
  steer?: number;
  /** Nobody is on it, and its lamps are out. */
  idle?: boolean;
};

/** What someone rides, always the same. */
export const rides = (slot: number) => bicycleFor((slot * 0.6180339887) % 1);

/** Bicycles on the move, with turning wheels and pedals. */
export function bicycles(limit: number) {
  const group = new T.Group();
  const material = new T.MeshStandardMaterial({ vertexColors: true });
  material.onBeforeCompile = (s) => {
    s.vertexShader =
      "attribute vec3 finish; varying vec3 stuff;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nstuff=finish;",
      );
    s.fragmentShader =
      "varying vec3 stuff;\n" +
      s.fragmentShader
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor=stuff.x;")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor=stuff.y*.5;");
  };
  const part = (name: string, count: number, draw: (kit: Kit) => void) => {
    const kit = new Kit();
    kit.stand(0, 0, 0);
    draw(kit);
    const mesh = new T.InstancedMesh(kit.geometry(), material, count);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.count = 0;
    mesh.name = `ridden ${name}`;
    // The frames are painted, and every part has to share their program.
    for (let i = 0; i < count; i++) mesh.setColorAt(i, new T.Color("#fff"));
    group.add(mesh);
    return mesh;
  };
  const frames = Object.fromEntries(
      builds.map((build) => [build, part(`${build} frames`, limit, (kit) => bicycleFrame(kit, build, { colour: "#ffffff", rough: 0.35, metal: 0.2 }))]),
    ) as unknown as Record<Build, T.InstancedMesh>,
    wheels = Object.fromEntries(
      [...new Set(Object.values(tyreOf))].map((tyre) => [tyre, part(`${tyre} wheels`, limit * 2, (kit) => bicycleWheel(kit, tyre))]),
    ) as unknown as Record<Tyre, T.InstancedMesh>,
    crank = part("cranks", limit, bicycleCranks),
    every = [...Object.values(frames), ...Object.values(wheels), crank];
  const place = new T.Matrix4(),
    own = new T.Matrix4(),
    all = new T.Matrix4(),
    buckle = new T.Matrix4(),
    turn = new T.Euler(0, 0, 0, "YXZ"),
    paint = new T.Color();
  return Object.assign(group, {
    draw(rows: Ridden[]) {
      const count = Math.min(limit, rows.length);
      for (const m of every) m.count = 0;
      for (let i = 0; i < count; i++) {
        const { slot, x, y, z, heading, slope, rolled, roll = 0, bent = 0, look, pedalled = rolled, steer = 0 } = rows[i];
        turn.set(roll, heading, Math.atan(slope));
        place.makeRotationFromEuler(turn).setPosition(x, y, z);
        const { build, colour } = look ?? rides(slot),
          frame = frames[build],
          wheel = wheels[tyreOf[build]];
        frame.setMatrixAt(frame.count, place);
        frame.setColorAt(frame.count++, paint.set(colour));
        const { rear, front, high, crank: axle } = bicycleHubs;
        [rear, front].forEach((at, k) => {
          own.makeRotationZ(-(rolled / high) % (2 * Math.PI)).setPosition(at, high, 0);
          if (k && (bent || steer)) {
            // A bent one points to the side that lies on top.
            const by = steer + bent * 0.7 * (roll < 0 ? -1 : 1);
            own.premultiply(buckle.makeRotationY(by).setPosition(at - Math.cos(by) * at, 0, Math.sin(by) * at));
          }
          wheel.setMatrixAt(wheel.count++, all.multiplyMatrices(place, own));
        });
        own
          .makeRotationZ((-(pedalled / gear) % 1) * 2 * Math.PI)
          .setPosition(axle[0], axle[1], 0);
        crank.setMatrixAt(i, all.multiplyMatrices(place, own));
      }
      crank.count = count;
      for (const m of every) {
        m.visible = m.count > 0;
        m.instanceMatrix.needsUpdate = true;
      }
      for (const m of Object.values(frames)) m.instanceColor!.needsUpdate = true;
    },
    dispose() {
      for (const m of every) {
        m.geometry.dispose();
        m.dispose();
      }
      material.dispose();
    },
  });
}
