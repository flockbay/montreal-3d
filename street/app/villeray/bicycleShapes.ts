import type { Kit, Stuff, Vec } from "./kit.ts";

/** Kinds of bicycle. Whoever rides one finds the saddle, the pedals and the grips at the same places. */
export const builds = ["road", "city", "mountain", "fixie", "hybrid", "share"] as const;
export type Build = (typeof builds)[number];
export type Tyre = "thin" | "usual" | "fat";
export const tyreOf: Record<Build, Tyre> = { road: "thin", fixie: "thin", city: "usual", hybrid: "usual", share: "usual", mountain: "fat" };
const thick: Record<Tyre, number> = { thin: 0.0125, usual: 0.019, fat: 0.029 };

const spoked = 0.335;
/** Where the wheels and the pedals of a bicycle turn. */
export const bicycleHubs = { rear: -0.52, front: 0.53, high: spoked, crank: [-0.08, 0.29] } as const;

/** Takes a place on the bicycle, ahead, above the ground and to the right, to where it stands. */
type At = (x: number, y: number, z?: number) => Vec;
const straight: At = (x, y, z = 0) => [x, y, z];

const steel: Stuff = { colour: "#a4a8ab", rough: 0.3, metal: 0.85 },
  black: Stuff = { colour: "#17181a", rough: 0.55 },
  rubber: Stuff = { colour: "#121212", rough: 0.92 },
  leather: Stuff = { colour: "#6a3d20", rough: 0.6 };

/** A wheel around the origin, or wherever `at` puts it, with its rim, spokes and hub. */
export function bicycleWheel(kit: Kit, tyre: Tyre = "usual", at: At = straight, fine = true) {
  const wide = thick[tyre],
    r = spoked - wide,
    round = fine ? 24 : 16,
    spokes = fine ? 16 : 8;
  const ring = (r: number): Vec[] => Array.from({ length: round + 1 }, (_, k) => at(Math.cos((k / round) * Math.PI * 2) * r, Math.sin((k / round) * Math.PI * 2) * r));
  kit.of(rubber).tube(ring(r), wide, fine ? 6 : 5, false);
  kit.of(steel).tube(ring(r - wide - 0.006), 0.009, 3, false);
  for (let k = 0; k < spokes; k++) {
    // Spokes leave the hub to the side, and cross.
    const a = (k / spokes) * Math.PI * 2,
      side = k % 2 ? 0.028 : -0.028,
      b = a + (k % 4 < 2 ? 0.9 : -0.9);
    kit.tube([at(Math.cos(b) * 0.022, Math.sin(b) * 0.022, side), at(Math.cos(a) * (r - wide), Math.sin(a) * (r - wide))], 0.0013, 3, false);
  }
  kit.tube([at(0, 0, -0.05), at(0, 0, 0.05)], 0.017, 7);
}

/** A strip that follows the wheel around a hub, from one angle to another, against the rain. */
function fender(kit: Kit, at: At, hub: number, from: number, to: number) {
  const path: Vec[] = Array.from({ length: 9 }, (_, k) => {
    const a = from + ((to - from) * k) / 8;
    return at(hub + Math.cos(a) * (spoked + 0.022), spoked + Math.sin(a) * (spoked + 0.022));
  });
  kit.tube(path, 0.021, 4);
}
/** An open box of wires, like a basket or a milk crate. */
function crate(kit: Kit, at: At, [x, y]: [number, number], [long, tall, wide]: [number, number, number]) {
  const c = (u: number, v: number, w: number) => at(x + u * long, y + v * tall, w * wide);
  for (const v of [0, 0.5, 1]) kit.tube([c(-0.5, v, -0.5), c(0.5, v, -0.5), c(0.5, v, 0.5), c(-0.5, v, 0.5), c(-0.5, v, -0.5)], v === 1 ? 0.007 : 0.005, 4, false);
  for (const k of [-0.5, -0.17, 0.17, 0.5]) {
    kit.tube([c(k, 0, -0.5), c(k, 1, -0.5)], 0.0045, 3, false).tube([c(k, 0, 0.5), c(k, 1, 0.5)], 0.0045, 3, false);
    kit.tube([c(-0.5, 0, k), c(-0.5, 1, k)], 0.0045, 3, false).tube([c(0.5, 0, k), c(0.5, 1, k)], 0.0045, 3, false);
    kit.tube([c(k, 0, -0.5), c(k, 0, 0.5)], 0.0045, 3, false);
  }
}

/** Everything of a bicycle but its wheels and what its pedals turn. */
export function bicycleFrame(kit: Kit, build: Build, frame: Stuff, at: At = straight) {
  const { rear, front, high, crank } = bicycleHubs;
  const low = build === "city" || build === "share",
    sporty = build === "road" || build === "fixie",
    bb = at(...crank),
    head = { top: [0.335, 0.86], foot: [0.378, 0.71] } as const,
    seat: [number, number] = build === "mountain" ? [-0.2, 0.62] : low ? [-0.19, 0.6] : [-0.232, 0.76];
  /** Something on the left and on the right. */
  const pair = (draw: (side: 1 | -1) => void) => ([1, -1] as const).forEach(draw);
  const tube = { road: 0.0155, fixie: 0.0145, hybrid: 0.018, city: 0.018, mountain: 0.022, share: 0.032 }[build];

  kit.of(frame);
  kit.tube([bb, at(...seat)], tube * 0.95, 7).tube([at(...head.foot), at(...head.top)], tube * 1.15, 8);
  if (low) {
    // The frame dips, so that one steps through it.
    kit.tube([bb, at(0.06, 0.34), at(0.2, 0.44), at(0.31, 0.6), at(0.372, 0.735)], tube * 1.2, 8);
    if (build === "city") kit.tube([at(-0.13, 0.44), at(0.04, 0.44), at(0.2, 0.55), at(0.345, 0.82)], tube * 0.85, 7);
  } else kit.tube([bb, at(0.375, 0.725)], tube * (build === "mountain" ? 1.35 : 1.15), 8).tube([at(seat[0], seat[1]), at(0.342, 0.835)], tube, 7);
  pair((s) => {
    kit.tube([at(rear, high, s * 0.056), at(-0.2, 0.3, s * 0.035), at(crank[0], crank[1], s * 0.02)], 0.0095, 5);
    kit.tube([at(rear, high, s * 0.056), at(-0.33, seat[1] * 0.78, s * 0.034), at(seat[0], seat[1] - 0.02, s * 0.01)], 0.0085, 5);
  });

  // The fork.
  if (build === "mountain") {
    pair((s) => kit.of(steel).tube([at(0.392, 0.7, s * 0.058), at(0.455, 0.53, s * 0.058)], 0.013, 6).of(black).tube([at(0.45, 0.545, s * 0.058), at(front, high, s * 0.058)], 0.019, 6));
    kit.of(black).tube([at(0.388, 0.7, -0.07), at(0.388, 0.7, 0.07)], 0.019, 6);
  } else {
    if (build === "fixie") kit.of(steel);
    pair((s) => kit.tube([at(0.385, 0.69, s * 0.03), at(0.45, 0.5, s * 0.052), at(front, high, s * 0.052)], 0.0105, 6));
  }

  // The saddle on its post.
  kit.of(steel).tube([at(...seat), at(-0.262, 0.885)], 0.0125, 6);
  kit
    .of(build === "city" || build === "fixie" ? leather : black)
    .tube([at(-0.39, 0.905), at(-0.35, 0.915), at(-0.24, 0.908), at(-0.125, 0.9)], sporty ? [0.035, 0.058, 0.026, 0.012] : [0.05, 0.085, 0.04, 0.016], 8);

  // The bars. Hands lie a quarter of a metre from the middle.
  const grips = build === "city" || build === "share" ? "#5b3a22" : "#141414";
  kit.of(build === "mountain" || build === "road" ? black : steel).tube([at(...head.top), at(0.322, 0.955), at(build === "city" ? 0.33 : 0.35, 1)], 0.0135, 6);
  pair((s) => {
    if (build === "road") {
      kit.of(steel).tube([at(0.35, 1.0, 0), at(0.345, 1.005, s * 0.17), at(0.37, 1.005, s * 0.205)], 0.0125, 5);
      kit.of({ colour: "#e9e7e0", rough: 0.8 }).tube([at(0.345, 1.005, s * 0.13), at(0.355, 1.005, s * 0.2), at(0.42, 0.995, s * 0.212), at(0.445, 0.945, s * 0.214), at(0.41, 0.885, s * 0.216), at(0.31, 0.868, s * 0.218)], 0.0155, 6);
      kit.of(black).tube([at(0.415, 1.0, s * 0.212), at(0.465, 1.045, s * 0.212)], 0.014, 5).tube([at(0.46, 1.02, s * 0.212), at(0.47, 0.92, s * 0.212)], 0.007, 4);
      return;
    }
    const wide = build === "mountain" ? 0.35 : build === "fixie" ? 0.26 : 0.3,
      back = build === "city" ? 0.2 : build === "share" ? 0.25 : 0.3;
    kit.of(steel).tube([at(build === "city" ? 0.33 : 0.35, 1, 0), at(0.34, 1.012, s * 0.1), at((0.34 + back) / 2, 1.012, s * (wide - 0.08))], 0.0115, 5);
    kit.of({ colour: grips, rough: 0.85 }).tube([at((0.34 + back) / 2 + 0.01, 1.012, s * (wide - 0.1)), at(back, 1.01, s * wide)], 0.0165, 6);
    kit.of(black).tube([at(0.34, 1.0, s * (wide - 0.12)), at(back + 0.05, 0.985, s * (wide - 0.01))], 0.006, 4);
    // The cable of a brake.
    if (build !== "fixie") kit.tube([at(0.34, 1.0, s * (wide - 0.13)), at(0.43, 0.96, s * 0.08), at(0.395, 0.76, s * 0.02)], 0.0028, 3, false);
  });

  // Against the rain.
  if (low || build === "hybrid") {
    kit.of(build === "share" ? { colour: "#2b2e31", rough: 0.6 } : build === "city" ? frame : black);
    fender(kit, at, rear, 0.35, 3.3);
    fender(kit, at, front, 0.25, 2.3);
  }
  if (build === "city" || build === "hybrid") {
    kit.of(black);
    pair((s) => {
      kit.tube([at(-0.31, 0.72, s * 0.065), at(-0.72, 0.73, s * 0.065)], 0.0065, 4).tube([at(-0.68, 0.73, s * 0.065), at(rear, high + 0.02, s * 0.062)], 0.0055, 4);
    });
    for (const x of [-0.36, -0.48, -0.6, -0.72]) kit.tube([at(x, 0.725, -0.065), at(x, 0.73, 0.065)], 0.005, 4);
  }
  if (build === "city") {
    kit.of({ colour: "#8a6a42", rough: 0.8 });
    crate(kit, at, [0.53, 0.77], [0.24, 0.2, 0.34]);
    // The case around the chain.
    kit.of(frame).tube([at(crank[0] + 0.06, crank[1] + 0.02, 0.062), at(-0.25, 0.33, 0.064), at(rear - 0.03, high, 0.064)], [0.085, 0.06, 0.045], 6);
  } else if (build === "hybrid") {
    kit.of({ colour: "#c23a1e", rough: 0.7 });
    crate(kit, at, [-0.53, 0.745], [0.3, 0.24, 0.3]);
  }
  if (build === "share") {
    kit.of({ colour: "#2b2e31", rough: 0.6 });
    // The bag of a rental has two arms ahead of the bars.
    kit.tube([at(0.4, 0.8), at(0.53, 0.79), at(0.69, 0.85)], 0.012, 5);
    pair((s) => kit.tube([at(0.45, 0.79, s * 0.03), at(0.55, 0.8, s * 0.14), at(0.66, 0.97, s * 0.16), at(0.43, 0.95, s * 0.09)], 0.011, 5));
    kit.of({ colour: "#c8202f", rough: 0.4, glow: 0.2 }).tube([at(-0.885, 0.47), at(-0.905, 0.42)], 0.02, 6);
  }
  // The chain, below and above, for the sides that show it.
  if (build !== "city") {
    kit.of({ colour: "#3a3c3e", rough: 0.5, metal: 0.6 });
    kit.tube([at(crank[0], crank[1] + 0.088, 0.045), at(rear, high + 0.036, 0.045)], 0.0045, 3, false);
    kit.tube([at(crank[0], crank[1] - 0.088, 0.045), at(rear + 0.02, high - (build === "fixie" ? 0.036 : 0.09), 0.045)], 0.0045, 3, false);
    kit.of(steel).tube([at(rear, high, 0.034), at(rear, high, 0.05)], build === "fixie" ? 0.036 : 0.05, 10);
    if (build !== "fixie" && build !== "share") kit.of(black).tube([at(rear, high - 0.03, 0.05), at(rear + 0.02, high - 0.1, 0.05)], 0.014, 5);
  }
  if (build === "road" || build === "mountain") {
    // Water, in its cage.
    kit.of({ colour: build === "road" ? "#e7e9ea" : "#f0b429", rough: 0.4 }).tube([at(0.06, 0.475), at(0.17, 0.585)], 0.034, 8);
    kit.of(black).tube([at(0.17, 0.585), at(0.19, 0.605)], [0.024, 0.014], 7);
  }
}

/** What the pedals turn, around their axle. At the start the right one is on top. */
export function bicycleCranks(kit: Kit, at: At = straight) {
  const reach = 0.165;
  kit.of({ colour: "#2a2c2e", rough: 0.4, metal: 0.7 });
  kit.tube([at(0, 0, -0.07), at(0, 0, 0.07)], 0.016, 6);
  kit.tube([at(0, 0, 0.041), at(0, 0, 0.049)], 0.09, 18);
  for (const s of [1, -1]) {
    const y = s * reach,
      z = s * 0.075;
    kit.tube([at(0, 0, z), at(0, y, z + s * 0.012)], 0.011, 5);
    kit.tube([at(-0.045, y, z + s * 0.06), at(0.045, y, z + s * 0.06)], [0.028, 0.028], 4);
  }
}

/** A whole bicycle that leans on its stand, along local x. */
export function bicycle(kit: Kit, build: Build, frame: Stuff, lean = 0.1, fine = true) {
  const at: At = (x, y, z = 0) => [x, y * Math.cos(lean), z + y * Math.sin(lean)];
  for (const x of [bicycleHubs.rear, bicycleHubs.front]) bicycleWheel(kit, tyreOf[build], (u, v, z) => at(x + u, spoked + v, z), fine);
  bicycleFrame(kit, build, frame, at);
  bicycleCranks(kit, (x, y, z) => at(bicycleHubs.crank[0] + x, bicycleHubs.crank[1] + y, z));
  kit.of(black).tube([at(-0.16, 0.29, -0.03), [-0.24, 0.01, lean > 0 ? -0.12 : 0.12]], 0.008, 4);
}

/** Colours that bicycles of a kind are painted in. */
export const paints: Record<Build, readonly string[]> = {
  road: ["#b3141c", "#111315", "#e9ebec", "#0c4fa0", "#d9e021", "#1fa0a3"],
  city: ["#22402f", "#14202e", "#8c2a2a", "#b9d3c5", "#e7dcc3", "#151515"],
  mountain: ["#2a2d30", "#d4501c", "#3a5a2c", "#8f969b", "#1b3f73"],
  fixie: ["#f2f2ee", "#ff5b3a", "#69c0b2", "#111315", "#f2c230", "#9a86c8"],
  hybrid: ["#23486e", "#5c5f62", "#7c1a1c", "#c9ccca", "#2f4f42", "#c9721b"],
  share: ["#8d9396", "#8d9396", "#2a6fc4"],
};
/** How often each kind is met in the streets, where a number from 0 to 1 stands for a bicycle. */
export function bicycleFor(luck: number, rented = true): { build: Build; colour: string } {
  const shares: [Build, number][] = [["hybrid", 0.27], ["city", 0.18], ["mountain", 0.17], ["road", 0.14], ["fixie", 0.1], ["share", rented ? 0.22 : 0]];
  let left = luck * shares.reduce((sum, [, share]) => sum + share, 0);
  const [build] = shares.find(([, share]) => (left -= share) < 0) ?? shares[0];
  const list = paints[build];
  return { build, colour: list[Math.floor(((luck * 7919) % 1) * list.length)] };
}
