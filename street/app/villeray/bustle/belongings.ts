import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { handle, type Bearing, type Drawn } from "./bearing.ts";
import type { Shape } from "./folk.ts";

type Row = [number, number, number];
/** A shape in shades of the colour that whoever has it chose. Above 1 it is a colour of its own. */
function tinted(shape: T.BufferGeometry, shade: (x: number, y: number, z: number) => number | Row) {
  const at = shape.attributes.position,
    colours = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    const s = shade(at.getX(i), at.getY(i), at.getZ(i));
    colours.set(typeof s === "number" ? [s, s, s] : s, i * 3);
  }
  shape.setAttribute("color", new T.BufferAttribute(colours, 3));
  shape.deleteAttribute("uv");
  return shape.index ? shape.toNonIndexed() : shape;
}
const lathe = (profile: [number, number][], around: number) =>
  new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), around);
const pipe = (points: Row[], radius: number, around = 6, closed = false) =>
  new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)), closed), points.length * 4, radius, around, closed);
/** A box whose edges are round. */
function cushion([w, h, d]: Row, [x, y, z]: Row, round = 0.35) {
  const g = new T.SphereGeometry(1, 14, 10);
  const p = g.attributes.position;
  const push = (v: number) => Math.sign(v) * Math.abs(v) ** round;
  for (let i = 0; i < p.count; i++)
    p.setXYZ(i, x + (push(p.getX(i)) * w) / 2, y + (push(p.getY(i)) * h) / 2, z + (push(p.getZ(i)) * d) / 2);
  g.computeVertexNormals();
  return g;
}
const joined = (...parts: T.BufferGeometry[]) => {
  const all = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  return all;
};

/** Two glasses in their frame, with an arm to each ear. */
function rims(frame: () => Row, dark: boolean) {
  const parts: T.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const round = Array.from({ length: 12 }, (_, i): Row => {
      const a = (i / 12) * Math.PI * 2,
        square = (v: number) => Math.sign(v) * Math.abs(v) ** 0.7;
      return [1.1 - 0.05 * Math.abs(square(Math.cos(a)) * 0.29 + 0.44), square(Math.sin(a)) * 0.019 * 9, s * 0.44 + square(Math.cos(a)) * 0.31];
    });
    // The arms and rims are drawn nine times as high, so that they stay round on a small skull.
    parts.push(tinted(new T.TubeGeometry(new T.CatmullRomCurve3(round.map((p) => new T.Vector3(...p)), true), 24, 0.022, 4, true).scale(1, 1 / 9, 1), frame));
    if (dark) parts.push(tinted(new T.CircleGeometry(1, 16).rotateY(Math.PI / 2).scale(1, 0.0185, 0.3).translate(1.09, 0, s * 0.44), () => [0.012, 0.013, 0.016]));
    parts.push(tinted(new T.BoxGeometry(1.15, 0.0035, 0.035).translate(0.5, 0.006, s * 1.04), frame));
    parts.push(tinted(new T.BoxGeometry(0.035, 0.0035, 0.32).translate(1.06, 0.006, s * 0.9), frame));
  }
  parts.push(tinted(new T.BoxGeometry(0.03, 0.0035, 0.28).translate(1.12, 0.007, 0), frame));
  return joined(...parts);
}

// Hats are drawn for a skull with a radius of 1, whose top is at a height of 0.
const shapes: Record<string, () => T.BufferGeometry> = {
  tuque: () =>
    joined(
      tinted(lathe([[1, -0.098], [1.13, -0.1], [1.16, -0.078], [1.15, -0.05], [1.05, -0.044]], 40), (x, _, z) =>
        Math.round((Math.atan2(z, x) / Math.PI) * 20) % 2 ? 0.72 : 1,
      ),
      tinted(lathe([[1.07, -0.05], [1.06, -0.015], [0.93, 0.02], [0.66, 0.046], [0.3, 0.061], [0, 0.064]], 24), (_, y) =>
        0.84 + 0.16 * Math.sin(y * 420),
      ),
      tinted(new T.IcosahedronGeometry(1, 2).scale(0.38, 0.032, 0.44).translate(0, 0.082, 0), (x, y, z) =>
        1.05 + 0.25 * Math.sin(x * 50 + y * 300 + z * 70),
      ),
    ),
  turban: () => {
    const g = lathe([[1.02, -0.118], [1.1, -0.12], [1.22, -0.09], [1.27, -0.05], [1.21, -0.008], [0.97, 0.024], [0.55, 0.038], [0, 0.04]], 48);
    const p = g.attributes.position;
    // The cloth is wound from both sides, and meets above the brow.
    const wound = (x: number, y: number, z: number) => {
      const side = Math.abs(Math.atan2(z, x));
      return Math.sin((y + 0.1) * 95 - side * 2.1);
    };
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const out = 1 + 0.028 * wound(x, y, z),
        front = Math.max(0, x) * 0.022;
      p.setXYZ(i, x * out, y + front, z * out);
    }
    g.computeVertexNormals();
    return tinted(g, (x, y, z) => 0.84 + 0.2 * wound(x, y, z));
  },
  cap: () => {
    const peak = new T.BufferGeometry(),
      [across, deep] = [14, 4],
      spots: number[] = [],
      faces: number[] = [];
    for (let i = 0; i <= across; i++)
      for (let j = 0; j <= deep; j++) {
        const a = (i / across - 0.5) * 2.1,
          far = 1.03 + (j / deep) * 0.78 * Math.cos(a * 1.3) ** 0.6;
        spots.push(Math.cos(a) * far, -0.078 - (j / deep) * 0.012 - 0.022 * Math.sin(a) ** 2 * (0.4 + j / deep), Math.sin(a) * far);
        if (i < across && j < deep) {
          const k = i * (deep + 1) + j;
          faces.push(k, k + 1, k + deep + 1, k + 1, k + deep + 2, k + deep + 1);
        }
      }
    peak.setAttribute("position", new T.Float32BufferAttribute(spots, 3)).setIndex(faces).computeVertexNormals();
    return joined(
      tinted(lathe([[1.03, -0.084], [1.075, -0.07], [1.06, -0.035], [0.95, 0.002], [0.72, 0.022], [0.4, 0.033], [0, 0.036]], 28), (x, _, z) =>
        Math.abs(Math.sin(Math.atan2(z, x) * 3)) < 0.12 ? 0.8 : 1,
      ),
      tinted(peak, () => 0.86),
      tinted(new T.SphereGeometry(1, 8, 5).scale(0.09, 0.007, 0.11).translate(0, 0.037, 0), () => 0.8),
    );
  },
  straw: () =>
    joined(
      tinted(lathe([[1.06, -0.072], [1.05, -0.03], [0.97, 0.026], [0.74, 0.042], [0, 0.044]], 28), (_, y) => 0.86 + 0.14 * Math.sin(y * 900)),
      tinted(lathe([[1.04, -0.07], [1.45, -0.079], [1.85, -0.088], [1.88, -0.084], [1.45, -0.074], [1.04, -0.066]], 28), (x, _, z) => 0.86 + 0.14 * Math.sin(Math.hypot(x, z) * 45)),
      tinted(lathe([[1.075, -0.066], [1.07, -0.036]], 28), () => 0.12),
    ),
  bucket: () =>
    joined(
      tinted(lathe([[1.06, -0.06], [1.0, 0.012], [0.9, 0.03], [0, 0.034]], 24), () => 1),
      tinted(lathe([[1.05, -0.056], [1.22, -0.08], [1.42, -0.108], [1.4, -0.111], [1.05, -0.064]], 24), (x, _, z) => 0.86 + 0.06 * Math.sin(Math.hypot(x, z) * 60)),
    ),
  // Before the eyes, whose height is 0, with lenses 1.09 ahead of the ears.
  glasses: () => rims(() => [0.03, 0.028, 0.028], false),
  shades: () => rims(() => [0.02, 0.02, 0.022], true),
  headphones: () => {
    const over = Array.from({ length: 11 }, (_, i): Row => {
      const a = (i / 10) * Math.PI;
      return [-0.1, 0.012 + 0.122 * (Math.sin(a) ** 0.6 - 1), Math.cos(a) * 1.13];
    });
    return joined(
      tinted(new T.TubeGeometry(new T.CatmullRomCurve3(over.map((p) => new T.Vector3(p[0], p[1] * 9, p[2]))), 24, 0.075, 6).scale(1, 1 / 9, 1), () => 0.35),
      ...[-1, 1].map((s) => tinted(new T.CylinderGeometry(1, 0.9, 1, 14).rotateX((s * Math.PI) / 2).scale(0.32, 0.036, 0.3).translate(-0.08, -0.118, s * 1.16), () => 1)),
    );
  },
  // Around the neck, whose foot is the middle.
  scarf: () => {
    const ring = pipe(
      Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return [Math.cos(a) * 0.082 + 0.012, 0.045 - Math.cos(a) * 0.03, Math.sin(a) * 0.086] as Row;
      }),
      0.036,
      8,
      true,
    );
    const end = cushion([0.026, 0.27, 0.085], [0.128, -0.12, 0.035], 0.5);
    const weave = (x: number, y: number, z: number) => 0.86 + 0.14 * Math.sin(y * 260 + x * 60 + z * 60);
    return joined(tinted(ring, weave), tinted(end, weave));
  },
  hood: () => tinted(cushion([0.12, 0.085, 0.215], [-0.075, 0.035, 0], 0.7), (_, y) => 0.75 + y * 4),
  // Against the back, whose surface is at 0.
  backpack: () =>
    joined(
      tinted(cushion([0.15, 0.42, 0.29], [-0.08, 0, 0]), () => 1),
      tinted(cushion([0.07, 0.2, 0.22], [-0.165, -0.08, 0]), () => 0.8),
      tinted(new T.BoxGeometry(0.012, 0.012, 0.18).translate(-0.198, 0.0, 0), () => 0.25),
      ...[-1, 1].map((s) =>
        tinted(
          pipe([[-0.02, 0.15, s * 0.085], [0.05, 0.205, s * 0.095], [0.13, 0.2, s * 0.1], [0.2, 0.1, s * 0.108], [0.19, -0.04, s * 0.13], [0.09, -0.12, s * 0.16], [-0.02, -0.14, s * 0.12]], 0.014, 5),
          () => 0.45,
        ),
      ),
    ),
  // Hangs from a hand.
  bag: () =>
    joined(
      tinted(cushion([0.3, 0.3, 0.14], [0, -0.33, 0], 0.14), (x, y) => (y > -0.2 ? 0.8 : 0.96) + 0.05 * Math.sin(x * 70)),
      ...[-1, 1].map((s) =>
        tinted(pipe([[-0.08, -0.19, s * 0.055], [-0.03, -0.05, s * 0.02], [0.03, -0.05, s * 0.02], [0.08, -0.19, s * 0.055]], 0.007, 5), () => 0.7),
      ),
      // What was bought looks out of it.
      tinted(cushion([0.05, 0.16, 0.05], [0.06, -0.14, 0.02], 0.6), () => [1.1, 0.62, 0.24]),
      tinted(new T.IcosahedronGeometry(0.055, 1).translate(-0.05, -0.17, -0.01), () => [0.22, 0.5, 0.12]),
    ),
  // At the hip, with its strap over the other shoulder.
  tote: () =>
    joined(
      tinted(cushion([0.27, 0.22, 0.09], [0, 0, 0], 0.3), () => 1),
      tinted(new T.BoxGeometry(0.03, 0.03, 0.012).translate(0, 0.02, 0.05), () => [1.4, 1.1, 0.5]),
    ),
  // From one end to the other, a metre upwards.
  stick: () => tinted(new T.CylinderGeometry(1, 1, 1, 6, 1).translate(0, 0.5, 0), () => 1),
  crook: () => tinted(pipe([[-0.055, 0, 0], [0, 0.012, 0], [0.05, 0.004, 0]], 0.013, 6), () => 1),
  phone: () => tinted(new T.BoxGeometry(0.009, 0.125, 0.062), (x) => (x < 0 ? [0.9, 1.1, 1.3] : 0.05)),
  stroller: () => {
    const dark = () => [0.03, 0.03, 0.035] as Row,
      steel = () => [0.35, 0.36, 0.38] as Row;
    const wheel = (x: number, z: number, r: number) =>
      joined(
        tinted(new T.TorusGeometry(r - 0.02, 0.021, 6, 18).translate(x, r, z), dark),
        tinted(new T.CylinderGeometry(r * 0.5, r * 0.5, 0.025, 10).rotateX(Math.PI / 2).translate(x, r, z), steel),
      );
    const hood = new T.SphereGeometry(0.24, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1, 0.95, 0.8);
    hood.rotateZ(0.5).translate(0.1, 0.72, 0);
    return joined(
      ...[-1, 1].flatMap((s) => [
        wheel(0.12, s * 0.24, 0.135),
        wheel(0.72, s * 0.2, 0.1),
        tinted(pipe([[-0.0, 1.02, s * 0.2], [0.14, 0.72, s * 0.225], [0.44, 0.38, s * 0.215], [0.72, 0.12, s * 0.17]], 0.013, 5), steel),
        tinted(pipe([[0.12, 0.14, s * 0.21], [0.3, 0.36, s * 0.215], [0.5, 0.56, s * 0.215]], 0.012, 5), steel),
      ]),
      tinted(new T.CylinderGeometry(0.017, 0.017, 0.42, 8).rotateX(Math.PI / 2).translate(0, 1.02, 0), dark),
      tinted(cushion([0.66, 0.24, 0.36], [0.36, 0.54, 0], 0.45), () => 0.85),
      tinted(cushion([0.4, 0.09, 0.33], [0.46, 0.665, 0], 0.5), () => [0.75, 0.72, 0.66]),
      tinted(hood, () => 1),
      tinted(cushion([0.4, 0.13, 0.34], [0.38, 0.24, 0], 0.35), dark),
    );
  },
};
export type Thing = keyof typeof shapes;

/** From the ears to the front of a face, and from there to the glass before it, in metres. */
const ears = 0.1,
  clear = 0.009;
/** How wide a face is at the eyes, as a share of the skull above the brow. */
const narrow = 0.83;

/** What people wear on their heads and carry about, each kind drawn at once. */
export function belongings(limit: number) {
  const group = new T.Group();
  const material = new T.MeshStandardMaterial({ roughness: 0.88, vertexColors: true, side: T.DoubleSide });
  const meshes = new Map(
    Object.entries(shapes).map(([kind, shape]) => {
      const mesh = new T.InstancedMesh(shape(), material, limit);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.setColorAt(0, new T.Color());
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.name = kind;
      group.add(mesh);
      return [kind, mesh];
    }),
  );
  const at = new T.Matrix4(),
    own = new T.Matrix4(),
    colour = new T.Color(),
    turn = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    around = new T.Matrix4().makeRotationY(Math.PI);
  function put(kind: Thing, where: T.Matrix4, [r, g, b]: readonly [number, number, number]) {
    const mesh = meshes.get(kind)!;
    if (mesh.count === limit) return;
    mesh.setMatrixAt(mesh.count, where);
    mesh.setColorAt(mesh.count++, colour.setRGB(r, g, b, T.LinearSRGBColorSpace));
  }
  /** A thin line from one place to another. */
  function line(from: readonly number[], to: readonly number[], radius: number, tint: [number, number, number]) {
    const way = new T.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]),
      long = way.length();
    if (long < 1e-3) return;
    at.compose(new T.Vector3(from[0], from[1], from[2]), turn.setFromUnitVectors(up, way.divideScalar(long)), new T.Vector3(radius, long, radius));
    put("stick", at, tint);
  }
  return Object.assign(group, {
    /** Gives everyone who is near what is theirs. */
    draw(
      all: readonly Drawn[],
      { worn, hand, standing }: Bearing,
      people: readonly Shape[],
      eye: { x: number; z: number },
      reach: number,
      leashes: readonly { from: number; to: readonly [number, number, number] }[],
    ) {
      for (const m of meshes.values()) m.count = 0;
      const hands = new Map<number, Drawn["person"]>();
      for (const { of, person } of all) {
        hands.set(of.slot, person);
        if (Math.hypot(of.x - eye.x, of.z - eye.z) > reach) continue;
        const { who, move } = of,
          { crown: [cx, top, cz, long, wide] = [0, 1.7, 0, 0.1, 0.08], face: [bridge, eyes] = [cx + long, top - 0.124], joints } = people[who.shape];
        const thick = who.dress.coat?.[3] ?? 0;
        if (who.hat) {
          worn(person, "Head", at);
          own.makeRotationZ(who.hat.kind === "cap" ? 0.04 : 0.13).setPosition(cx - 0.004, top - 0.014, cz).scale(up.set(long + 0.004, 1, wide + 0.006));
          up.set(0, 1, 0);
          if (who.hat.back) own.multiply(around);
          put(who.hat.kind, at.multiply(own), who.hat.colour);
        }
        if (who.eyes) {
          worn(person, "Head", at).multiply(own.makeTranslation(bridge + clear - 1.09 * ears, eyes, cz).scale(up.set(ears, 1, wide * narrow)));
          up.set(0, 1, 0);
          put(who.eyes, at, [1, 1, 1]);
        } else if (who.headphones) {
          worn(person, "Head", at).multiply(own.makeTranslation(cx, top, cz).scale(up.set(long, 1, wide)));
          up.set(0, 1, 0);
          put("headphones", at, who.headphones);
        }
        if (who.scarf || who.hood) {
          const [x, y, z] = joints[4];
          worn(person, "Neck", at).multiply(own.makeTranslation(x + 0.012, y - 0.01, z));
          put(who.scarf ? "scarf" : "hood", at, (who.scarf ?? who.hood)!);
        }
        const calls = move === "phone" || move === "call" || move === "film";
        const seated = move === "sit" || move === "ride";
        for (const { kind, colour } of who.loads) {
          if (kind === "backpack" && move !== "sit") {
            const [x, y, z] = joints[3];
            worn(person, "Spine2", at).multiply(own.makeTranslation(x - 0.115 - thick, y - 0.03, z));
            put(kind, at, colour);
          } else if (kind === "tote" && !seated) {
            const [x, y, z] = joints[0];
            worn(person, "Spine", at).multiply(own.makeTranslation(x + 0.02, y + 0.03, z + 0.215 + thick));
            put(kind, at, colour);
          } else if (kind === "bag" && !seated && !of.dropped && of.with !== "stroller" && move !== "talk" && move !== "dance" && !calls) {
            const [x, y, z] = hand(person, of.with === "dog" ? 0 : 1);
            at.copy(standing(person)).setPosition(x, y - 0.05, z);
            put(kind, at, colour);
          } else if (kind === "cane" && move !== "dance" && !seated && !of.dropped && !of.with && !calls) {
            const [x, y, z] = hand(person, 1),
              [u, , v] = [Math.cos(person.heading), 0, -Math.sin(person.heading)];
            line([x + u * 0.09, person.y + 0.01, z + v * 0.09], [x, y - 0.06, z], 0.011, colour);
            at.copy(standing(person)).setPosition(x, y - 0.06, z);
            put("crook", at, colour);
          }
        }
        if (of.with === "stroller") put("stroller", at.copy(standing(person)).multiply(own.makeTranslation(handle.ahead, 0, 0).scale(up.setScalar(1 / person.tall))), who.scarf ?? who.dress.coat?.slice(0, 3) as Row ?? [0.05, 0.07, 0.1]);
        up.set(0, 1, 0);
        if (calls && !of.fall) {
          const [x, y, z] = joints[17];
          worn(person, "R Hand", at).multiply(own.makeRotationZ(-0.3).setPosition(x + 0.055, y - 0.085, z - 0.01));
          put("phone", at, [1, 1, 1]);
        }
      }
      for (const { from, to } of leashes) {
        const person = hands.get(from);
        if (person) line(hand(person, 1), to, 0.006, [0.2, 0.02, 0.02]);
      }
      for (const m of meshes.values()) {
        m.visible = m.count > 0;
        if (!m.count) continue;
        for (const a of [m.instanceMatrix, m.instanceColor!]) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, m.count * a.itemSize);
          a.needsUpdate = true;
        }
      }
    },
    dispose() {
      material.dispose();
      for (const m of meshes.values()) {
        m.geometry.dispose();
        m.dispose();
      }
    },
  });
}
export type Belongings = ReturnType<typeof belongings>;
