import * as T from "three";
import { signalLights } from "../furniture.ts";
import { blind, colourOf, figureOf, type Signal, type Turn } from "./lights.ts";

const order = ["red", "yellow", "green"] as const;
const dark = ["#2a0b0a", "#2c2008", "#08261a"].map((c) => new T.Color(c));
const lit = signalLights.map(({ colour, glow }) =>
  new T.Color(colour).multiplyScalar(glow),
);
const walk = new T.Color("#e9efe9").multiplyScalar(1.6),
  hand = new T.Color("#d8480f").multiplyScalar(3),
  out = new T.Color("#0b0b0c");

/** The lamps of the traffic lights near the viewer, as they change. */
export function signalLamps(
  turns: Iterable<Turn>,
  ground: (x: number, z: number) => number,
  limit: number,
) {
  const all: [Turn, Signal][] = [];
  for (const turn of turns) for (const s of turn.signals) all.push([turn, s]);
  const material = new T.MeshBasicMaterial({
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
  });
  const make = (shape: T.BufferGeometry, count: number, name: string) => {
    const mesh = new T.InstancedMesh(shape.rotateY(Math.PI / 2), material, count);
    mesh.setColorAt(0, out);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.name = name;
    return mesh;
  };
  const lamps = make(new T.CircleGeometry(0.127, 14), limit * 3, "signal lamps"),
    figures = make(new T.PlaneGeometry(0.102, 0.17), limit * 2, "walking signals");
  const group = new T.Group();
  group.add(lamps, figures);
  let near: [Turn, Signal][] = [],
    was = "";
  const centre = { x: Infinity, z: Infinity };
  const place = new T.Matrix4(),
    spot = new T.Vector3();
  return Object.assign(group, {
    /** Shows them at this moment, up to `reach` metres from a place. */
    show(x: number, z: number, reach: number, clock: number) {
      if (Math.hypot(x - centre.x, z - centre.z) > 8) {
        Object.assign(centre, { x, z });
        near = all
          .filter(([turn, s]) => !turn.dark?.has(s) && Math.hypot(s[0] - x, s[1] - z) < reach + 8)
          .slice(0, limit);
        near.forEach(([, [u, v, heading]], i) => {
          const y = ground(u, v);
          const at = (mesh: T.InstancedMesh, n: number, out: number, up: number) => {
            place.makeRotationY(heading);
            spot.set(out, up, 0.3).applyMatrix4(place);
            mesh.setMatrixAt(n, place.setPosition(u + spot.x, y + spot.y, v + spot.z));
          };
          order.forEach((_, k) => at(lamps, i * 3 + k, 0.1375, 4.23 - k * 0.33));
          at(figures, i * 2, 0.1335, 3.03);
          at(figures, i * 2 + 1, 0.1335, 2.7);
        });
        lamps.count = near.length * 3;
        figures.count = near.length * 2;
        lamps.instanceMatrix.needsUpdate = figures.instanceMatrix.needsUpdate = true;
        was = "";
      }
      const flash = clock % 1 < 0.5;
      const state = near.map(([turn, s]) => {
        // Where one lies on the ground, the others blink red.
        if (blind(turn)) return [flash ? 0 : -1, 0];
        const figure = figureOf(turn, s[4], clock);
        return [
          order.indexOf(colourOf(turn, s[4], clock)),
          figure === "walk" ? 2 : figure === "blinking" && !flash ? 0 : 1,
        ];
      });
      const now = state.join();
      if (now === was) return;
      was = now;
      state.forEach(([on, foot], i) => {
        order.forEach((_, k) =>
          lamps.setColorAt(i * 3 + k, k === on ? lit[k] : dark[k]),
        );
        const colour = [out, hand, walk][foot];
        figures.setColorAt(i * 2, colour);
        figures.setColorAt(i * 2 + 1, colour);
      });
      if (lamps.instanceColor) lamps.instanceColor.needsUpdate = true;
      if (figures.instanceColor) figures.instanceColor.needsUpdate = true;
    },
    /** Some were knocked over, or stand again. */
    renew() {
      centre.x = Infinity;
    },
    dispose() {
      for (const m of [lamps, figures]) {
        m.geometry.dispose();
        m.dispose();
      }
      material.dispose();
    },
  });
}
