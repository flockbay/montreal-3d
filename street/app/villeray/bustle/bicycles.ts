import * as T from "three";
import { bicycleFrame, bicycleHubs, bicycleWheel } from "../furniture.ts";
import { Kit } from "../kit.ts";

const frames = ["#1d4f8f", "#b3261e", "#222427", "#d9d9d2", "#2f6b46", "#c9721b", "#5d6166"];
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
};

function cranks(kit: Kit) {
  const reach = 0.165;
  kit.of({ colour: "#2a2c2e", rough: 0.4, metal: 0.7 });
  kit.tube([[0, 0, -0.07], [0, 0, 0.07]], 0.016, 6);
  for (const s of [1, -1]) {
    // At the start the right pedal is on top.
    const y = s * reach,
      z = s * 0.075;
    kit.tube([[0, 0, z], [0, y, z + s * 0.012]], 0.011, 5);
    kit.box([0, y, z + s * 0.06], [0.09, 0.022, 0.09]);
  }
}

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
  const frame = part("frames", limit, (kit) =>
      bicycleFrame(kit, { colour: "#ffffff", rough: 0.35, metal: 0.2 }, false),
    ),
    wheel = part("wheels", limit * 2, (kit) => bicycleWheel(kit, 0.018)),
    crank = part("cranks", limit, cranks);
  const place = new T.Matrix4(),
    own = new T.Matrix4(),
    all = new T.Matrix4(),
    buckle = new T.Matrix4(),
    turn = new T.Euler(0, 0, 0, "YXZ"),
    paint = new T.Color();
  return Object.assign(group, {
    draw(rows: Ridden[]) {
      const count = Math.min(limit, rows.length);
      for (let i = 0; i < count; i++) {
        const { slot, x, y, z, heading, slope, rolled, roll = 0, bent = 0 } = rows[i];
        turn.set(roll, heading, Math.atan(slope));
        place.makeRotationFromEuler(turn).setPosition(x, y, z);
        frame.setMatrixAt(i, place);
        frame.setColorAt(i, paint.set(frames[slot % frames.length]));
        const { rear, front, high, crank: axle } = bicycleHubs;
        [rear, front].forEach((at, k) => {
          own.makeRotationZ(-(rolled / high) % (2 * Math.PI)).setPosition(at, high, 0);
          if (k && bent) {
            // To the side that lies on top.
            const by = bent * 0.7 * (roll < 0 ? -1 : 1);
            own.premultiply(buckle.makeRotationY(by).setPosition(at - Math.cos(by) * at, 0, Math.sin(by) * at));
          }
          wheel.setMatrixAt(i * 2 + k, all.multiplyMatrices(place, own));
        });
        own
          .makeRotationZ((-(rolled / gear) % 1) * 2 * Math.PI)
          .setPosition(axle[0], axle[1], 0);
        crank.setMatrixAt(i, all.multiplyMatrices(place, own));
      }
      frame.count = crank.count = count;
      wheel.count = count * 2;
      for (const m of [frame, wheel, crank]) {
        m.visible = count > 0;
        m.instanceMatrix.needsUpdate = true;
      }
      frame.instanceColor!.needsUpdate = true;
    },
    dispose() {
      for (const m of [frame, wheel, crank]) {
        m.geometry.dispose();
        m.dispose();
      }
      material.dispose();
    },
  });
}
