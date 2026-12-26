import { walkingOnly, walkingSignals, type Signal } from "./bustle/lights.ts";
import type { Kit, Stuff, Vec } from "./kit";

// Real sizes in metres. Every object stands at the origin of the kit and faces +x.

const bronze: Stuff = { colour: "#3a3430", rough: 0.55, metal: 0.3 },
  zinc: Stuff = { colour: "#8b9092", rough: 0.5, metal: 0.55 },
  black: Stuff = { colour: "#191a1b", rough: 0.55 },
  wood: Stuff[] = [
    { colour: "#786a58", rough: 0.95 },
    { colour: "#6a5745", rough: 0.95 },
    { colour: "#857c6e", rough: 0.95 },
  ],
  splinter: Stuff = { colour: "#c3a375", rough: 0.9 },
  porcelain: Stuff = { colour: "#7d8a92", rough: 0.35 },
  can: Stuff = { colour: "#a3aaae", rough: 0.5, metal: 0.2 },
  red: Stuff = { colour: "#a5121a", rough: 0.42 },
  lens: Stuff = { colour: "#d9dcd6", rough: 0.25, glow: 0.12 };

/** What stays in the ground of something tall that broke off: a plate with its bolts and wires, or splintered wood. */
export function stump(kit: Kit, kind: "metal" | "wood", luck: number) {
  if (kind === "wood") {
    kit.of(wood[Math.floor(luck * 2.99)]).tube([[0, -0.1, 0], [0, 0.42, 0]], [0.165, 0.16], 10);
    for (let k = 0; k < 9; k++) {
      const a = k * 0.698 + luck,
        r = 0.05 + 0.085 * ((k * 0.37 + luck) % 1),
        [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      kit.of(splinter).tube([[x, 0.4, z], [x * 1.15, 0.55 + 0.4 * ((k * 0.61 + luck) % 1), z * 1.15]], [0.034, 0.004], 4);
    }
    return;
  }
  kit.of(zinc).turned([[0.2, 0], [0.2, 0.04], [0, 0.04]], 10);
  for (let k = 0; k < 4; k++) {
    const a = k * (Math.PI / 2) + 0.7;
    kit.turned([[0.016, 0.03], [0.016, 0.1], [0, 0.1]], 5, Math.cos(a) * 0.15, Math.sin(a) * 0.15);
  }
  // The mains that fed it stick out of the pipe.
  ["#1b1b1d", "#8e1f1b", "#d8d6cf"].forEach((colour, k) => {
    const a = k * 2.1 + luck * 6;
    const [x, z] = [Math.cos(a), Math.sin(a)];
    kit.of({ colour, rough: 0.6 }).tube([[x * 0.02, 0.03, z * 0.02], [x * 0.05, 0.2, z * 0.05], [x * 0.17, 0.24 + k * 0.04, z * 0.17]], 0.011, 5);
  });
}

/** A street lamp with its arm over the road: an LED slab or the older cobra head. */
export function lamp(kit: Kit, tall: boolean, led: boolean, fine: boolean, lit = true) {
  const glass = lit ? lens : { ...lens, glow: 0 };
  const h = tall ? 9 : 7.4,
    reach = tall ? 2.6 : 2.1;
  const n = fine ? 9 : 4;
  const metal = led ? bronze : zinc;
  kit.of(metal);
  if (fine) {
    kit.turned(
      [
        [0.2, 0],
        [0.2, 0.04],
        [0.13, 0.07],
        [0.13, 0.52],
        [0.1, 0.58],
      ],
      10,
    );
    kit.of(black).box([0.128, 0.36, 0], [0.012, 0.2, 0.09]).of(metal);
  }
  const arm: Vec[] = [];
  const steps = fine ? 9 : 3;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    // Leaves the pole upright and arrives almost level.
    arm.push([
      reach * (1 - (1 - t) ** 1.8) * (0.3 + 0.7 * t),
      h - 1.3 + 1.5 * (1 - (1 - t) ** 2.1),
      0,
    ]);
  }
  kit.tube(
    [
      [0, 0.02, 0],
      [0, h * 0.5, 0],
      [0, h - 1.3, 0],
    ],
    [0.095, 0.078, 0.06],
    n,
  );
  kit.tube(
    arm,
    arm.map((_, i) => 0.05 - 0.018 * (i / steps)),
    fine ? 7 : 3,
  );
  const [x, y] = arm[arm.length - 1];
  if (led) {
    kit.box([x + 0.28, y + 0.02, 0], [0.62, 0.065, 0.26]);
    if (fine) {
      kit.box([x + 0.12, y + 0.07, 0], [0.24, 0.05, 0.14]);
      kit.of(glass).box([x + 0.33, y - 0.016, 0], [0.4, 0.012, 0.2]);
    }
  } else {
    kit.tube(
      [
        [x - 0.08, y, 0],
        [x + 0.05, y + 0.015, 0],
        [x + 0.24, y + 0.02, 0],
        [x + 0.5, y, 0],
        [x + 0.64, y - 0.02, 0],
      ],
      [0.05, 0.095, 0.135, 0.12, 0.03],
      fine ? 8 : 4,
    );
    if (fine)
      kit.of(glass).tube(
        [
          [x + 0.18, y - 0.06, 0],
          [x + 0.33, y - 0.085, 0],
          [x + 0.5, y - 0.06, 0],
        ],
        [0.07, 0.11, 0.05],
        8,
      );
  }
}

export const poleTop = 10.6;
/** Heights and offsets of the cables that a wooden pole carries. */
export const cables: { y: number; out: number; thick: number; sag: number }[] =
  [
    { y: 10.72, out: 0, thick: 0.012, sag: 0.35 },
    { y: 8.5, out: 0.17, thick: 0.013, sag: 0.45 },
    { y: 8.28, out: 0.17, thick: 0.013, sag: 0.47 },
    { y: 8.06, out: 0.17, thick: 0.013, sag: 0.49 },
    { y: 6.7, out: 0.2, thick: 0.028, sag: 0.6 },
    { y: 6.35, out: 0.2, thick: 0.02, sag: 0.62 },
  ];
/** Metres between the most a pole leans one way and the other, at its top. */
export const poleLean = 0.8;
/** A wooden pole of the electricity network, sometimes with a transformer. */
export function hydroPole(
  kit: Kit,
  transformer: boolean,
  luck: number,
  fine: boolean,
) {
  const lean = (luck - 0.5) * poleLean;
  kit.of(wood[Math.floor(luck * 2.99)]);
  kit.tube(
    [
      [0, -0.1, 0],
      [lean * 0.4, 4.5, 0],
      [lean, poleTop, 0],
    ],
    [0.165, 0.14, 0.105],
    fine ? 10 : 5,
  );
  if (!fine) {
    if (transformer)
      kit.of(can).tube(
        [
          [0.36, 8.75, 0],
          [0.36, 9.7, 0],
        ],
        0.24,
        6,
      );
    return;
  }
  kit.of(porcelain).turned(
    [
      [0.02, 10.6],
      [0.05, 10.63],
      [0.035, 10.66],
      [0.05, 10.69],
      [0.02, 10.74],
    ],
    8,
    lean,
  );
  // Racks for the house current, and a grey conduit down one side.
  kit.of(zinc).box([0.15 + lean, 8.28, 0], [0.04, 0.62, 0.05]);
  for (const y of [8.06, 8.28, 8.5])
    kit.of(porcelain).tube(
      [
        [0.18 + lean, y - 0.035, 0],
        [0.18 + lean, y + 0.035, 0],
      ],
      0.035,
      7,
    );
  kit.of(zinc).box([0.15, 6.52, 0], [0.09, 0.5, 0.06]);
  if (luck > 0.55)
    kit.of({ colour: "#8d9090", rough: 0.7 }).tube(
      [
        [-0.02, 0, 0.17],
        [-0.02, 5.8, 0.15],
      ],
      0.032,
      6,
    );
  if (luck < 0.35) {
    kit.of(wood[1]).box([lean, 9.75, 0.02], [0.1, 0.12, 2.1]);
    for (const z of [-0.95, 0.95])
      kit.of(porcelain).turned(
        [
          [0.02, 9.81],
          [0.05, 9.84],
          [0.03, 9.88],
          [0.05, 9.91],
          [0.02, 9.96],
        ],
        7,
        lean,
        z,
      );
  }
  if (transformer) {
    const drum = (x: number, z: number) => {
      kit.of(can).turned(
        [
          [0.01, 8.74],
          [0.2, 8.74],
          [0.235, 8.78],
          [0.235, 9.62],
          [0.25, 9.63],
          [0.25, 9.68],
          [0.1, 9.75],
          [0.01, 9.75],
        ],
        14,
        x,
        z,
      );
      kit.of(porcelain).turned(
        [
          [0.045, 9.72],
          [0.06, 9.78],
          [0.035, 9.82],
          [0.055, 9.87],
          [0.03, 9.92],
          [0.015, 10.0],
        ],
        8,
        x + 0.06,
        z,
      );
      kit.of(black).tube(
        [
          [x + 0.06, 9.98, z],
          [x * 0.7, 10.35, z * 0.7],
          [lean, 10.68, 0],
        ],
        0.008,
        4,
      );
      kit
        .of(zinc)
        .box([x * 0.45, 9.4, z * 0.45], [0.2, 0.06, 0.06])
        .box([x * 0.45, 8.95, z * 0.45], [0.2, 0.06, 0.06]);
    };
    drum(0.4, 0);
    if (luck > 0.7) {
      drum(-0.1, 0.42);
      drum(-0.1, -0.42);
    }
    kit.of(black).tube(
      [
        [0.4, 8.76, 0.12],
        [0.3, 8.55, 0.14],
        [0.18, 8.5, 0],
      ],
      0.014,
      5,
    );
  }
}

export const signalLights = [
  { colour: "#c8160f", glow: 5 },
  { colour: "#d08a10", glow: 4 },
  { colour: "#13b06a", glow: 4 },
];
const housing: Stuff = { colour: "#17181a", rough: 0.5 };
/** Metres from the middle of a pole to the lights that hang on its side. */
const hung = 0.3;
/** How tall the post of a traffic light stands, and one with nothing but a walking signal. */
export const signalTop = 4.9,
  walkingTop = 3.3;
/** The black post that signals hang on. */
function signalPost(kit: Kit, top: number, fine: boolean) {
  kit.of(housing);
  if (fine)
    kit.turned(
      [
        [0.19, 0],
        [0.19, 0.05],
        [0.13, 0.12],
        [0.1, 0.9],
        [0.075, 1],
      ],
      10,
    );
  kit.tube(
    [
      [0, 0, 0],
      [0, top, 0],
    ],
    [0.075, 0.062],
    fine ? 9 : 5,
  );
  if (fine)
    kit
      .of({ colour: "#c7a51f", rough: 0.5 })
      .box([0.08, 1.08, 0], [0.05, 0.16, 0.1]);
}
/** Lights that face the traffic. Without a colour they are out. */
function trafficLight(kit: Kit, go: boolean | undefined, fine: boolean) {
  const lit = go === undefined ? -1 : go ? 2 : 0;
  const z = hung;
  for (const y of [3.32, 4.42])
    kit.of(housing).box([0, y, z / 2], [0.05, 0.05, z]);
  kit.box([0.02, 3.9, z], [0.2, 1.06, 0.34]);
  signalLights.forEach(({ colour, glow }, i) => {
    const y = 4.23 - i * 0.33;
    const on = i === lit;
    kit.of({
      colour: on ? colour : ["#2a0b0a", "#2c2008", "#08261a"][i],
      rough: 0.3,
      glow: on ? glow : 0,
    });
    kit.tube(
      [
        [0.118, y, z],
        [0.135, y, z],
      ],
      0.125,
      fine ? 16 : 8,
    );
    if (fine) {
      // The hood keeps the sun off the glass.
      const rim = Array.from(
        { length: 11 },
        (_, k) => (-0.17 + 0.134 * k) * Math.PI,
      );
      kit
        .of(housing)
        .sheet(
          [0, 1].map((out) =>
            rim.map((a): Vec => [
              0.115 + out * (0.12 + 0.11 * Math.max(0, Math.sin(a))),
              y + Math.sin(a) * 0.145,
              z + Math.cos(a) * 0.145,
            ]),
          ),
        );
    }
  });
}
/** A walking signal with its counter. */
function walkingSignal(kit: Kit, go: boolean | undefined) {
  const z = hung;
  for (const y of [2.6, 3.14])
    kit.of(housing).box([0, y, z / 2], [0.05, 0.05, z]);
  kit.box([0.02, 2.87, z], [0.2, 0.66, 0.34]);
  kit.of(
    go === undefined
      ? { colour: "#0b0b0c", rough: 0.4 }
      : go
      ? { colour: "#e9efe9", rough: 0.4, glow: 1.6 }
      : { colour: "#d8480f", rough: 0.4, glow: 3 },
  );
  kit
    .box([0.125, 3.03, z], [0.012, 0.17, 0.09])
    .box([0.125, 2.7, z], [0.012, 0.14, 0.1]);
}
/** The signals on one pole at the corner. `stand` turns the kit to face a way; `out` has all of them dark. */
export function signalPole(stand: (heading: number) => Kit, signal: Signal, fine: boolean, out = false) {
  const kit = stand(signal[2]),
    alone = walkingOnly(signal);
  signalPost(kit, alone ? walkingTop : signalTop, fine);
  if (!alone) trafficLight(kit, out ? undefined : signal[4] > 0, fine);
  for (const [heading, group] of walkingSignals(signal)) walkingSignal(stand(heading), out ? undefined : group > 0);
}

export function hydrant(kit: Kit) {
  kit.of(red);
  kit.turned(
    [
      [0.16, 0],
      [0.16, 0.05],
      [0.115, 0.07],
      [0.105, 0.44],
      [0.135, 0.46],
      [0.135, 0.5],
      [0.11, 0.52],
      [0.105, 0.68],
      [0.14, 0.7],
      [0.14, 0.735],
      [0.115, 0.77],
      [0.06, 0.86],
      [0.035, 0.87],
      [0.035, 0.92],
      [0.001, 0.925],
    ],
    14,
  );
  kit.tube(
    [
      [0, 0.6, -0.2],
      [0, 0.6, 0.2],
    ],
    0.052,
    10,
  );
  for (const s of [1, -1])
    kit.tube(
      [
        [0, 0.6, s * 0.18],
        [0, 0.6, s * 0.225],
      ],
      0.068,
      6,
    );
  kit
    .tube(
      [
        [0.08, 0.58, 0],
        [0.18, 0.58, 0],
      ],
      0.075,
      10,
    )
    .tube(
      [
        [0.17, 0.58, 0],
        [0.215, 0.58, 0],
      ],
      0.092,
      8,
    );
  kit.of({ colour: "#c9a227", rough: 0.5 }).turned(
    [
      [0.036, 0.872],
      [0.036, 0.922],
      [0.001, 0.926],
    ],
    6,
  );
}

const binColours = ["#1e4a30", "#202123", "#5c3a24", "#1d4a80"];
/** A wheeled bin: green for recycling, black for waste, the small brown one for food. */
export function bin(kit: Kit, kind: number, luck: number) {
  const small = kind === 2;
  const [l, w, h] = small ? [0.44, 0.4, 0.62] : [0.68, 0.6, 1.0];
  const stuff = {
    colour: binColours[kind === 1 && luck < 0.25 ? 3 : kind],
    rough: 0.62,
  };
  kit.of(stuff).box([0, h / 2 + 0.03, 0], [l, h - 0.06, w], 0.8);
  // Its lid slopes to the front, with a handle at the back.
  kit.box([0.01, h + 0.015, 0], [l + 0.05, 0.05, w + 0.04]);
  kit.box([-0.06, h + 0.05, 0], [l * 0.62, 0.035, w * 0.8]);
  kit.tube(
    [
      [-l / 2 - 0.06, h - 0.03, -w * 0.38],
      [-l / 2 - 0.06, h - 0.03, w * 0.38],
    ],
    0.017,
    6,
  );
  for (const z of [w * 0.4, -w * 0.4])
    kit.of(black).tube(
      [
        [-l * 0.36, small ? 0.08 : 0.13, z - 0.03],
        [-l * 0.36, small ? 0.08 : 0.13, z + 0.03],
      ],
      small ? 0.08 : 0.13,
      10,
    );
}

export function mailbox(kit: Kit) {
  const post: Stuff = { colour: "#8f1219", rough: 0.4 };
  for (const [x, z] of [
    [-0.2, -0.2],
    [0.2, -0.2],
    [-0.2, 0.2],
    [0.2, 0.2],
  ])
    kit.of(black).box([x, 0.07, z], [0.05, 0.14, 0.05]);
  kit
    .of(post)
    .box([0, 0.57, 0], [0.56, 0.86, 0.56])
    .tube(
      [
        [0, 1, -0.28],
        [0, 1, 0.28],
      ],
      0.28,
      20,
    );
  kit
    .of({ colour: "#e8e8e4", rough: 0.5 })
    .box([0.283, 0.62, 0], [0.006, 0.34, 0.4]);
  kit
    .of({ colour: "#24375f", rough: 0.5 })
    .box([0.284, 0.94, 0], [0.008, 0.08, 0.42]);
}

/** The frame of a shelter; its panes are drawn apart, as glass. */
export function shelter(kit: Kit): [Vec, Vec, Vec, Vec][] {
  const frame: Stuff = { colour: "#2e3133", rough: 0.4, metal: 0.4 };
  const [l, d, h] = [3.6, 1.45, 2.45];
  kit.of(frame);
  for (const z of [-l / 2, -l / 6, l / 6, l / 2])
    kit.box([-d, h / 2, z], [0.06, h, 0.06]);
  for (const z of [-l / 2, l / 2])
    kit
      .box([0, h / 2, z], [0.07, h, 0.07])
      .box([-d / 2, 0.18, z], [d, 0.05, 0.05]);
  kit.box([-d, 0.18, 0], [0.05, 0.05, l]);
  kit.box([-d / 2 + 0.1, h + 0.05, 0], [d + 0.5, 0.1, l + 0.24]);
  kit
    .of({ colour: "#c9ced0", rough: 0.35, metal: 0.4 })
    .box([-d / 2 + 0.36 + d / 2, h + 0.05, 0], [0.02, 0.06, l + 0.2]);
  kit
    .of({ colour: "#8a7354", rough: 0.7 })
    .box([-d + 0.32, 0.47, -0.3], [0.36, 0.05, 2.1]);
  kit
    .of(frame)
    .box([-d + 0.3, 0.23, -1.1], [0.05, 0.44, 0.05])
    .box([-d + 0.3, 0.23, 0.5], [0.05, 0.44, 0.05]);
  // Lit poster at one end.
  kit.box([-d / 2, 1.2, l / 2 + 0.02], [1.24, 1.9, 0.14]);
  const panes: [Vec, Vec, Vec, Vec][] = [];
  for (let i = 0; i < 3; i++) {
    const a = -l / 2 + (i * l) / 3 + 0.04,
      b = a + l / 3 - 0.08;
    panes.push([
      [-d, 0.22, a],
      [-d, 0.22, b],
      [-d, h, b],
      [-d, h, a],
    ]);
  }
  panes.push([
    [-d, 0.22, -l / 2],
    [0, 0.22, -l / 2],
    [0, h, -l / 2],
    [-d, h, -l / 2],
  ]);
  return panes.map((q) => q.map((p) => kit.world(p)) as [Vec, Vec, Vec, Vec]);
}

const steel: Stuff = { colour: "#8d9194", rough: 0.35, metal: 0.8 };
const spoked = 0.335;
/** A wheel around the origin, or wherever `at` puts it. */
export function bicycleWheel(
  kit: Kit,
  thick: number,
  at: (x: number, y: number, z?: number) => Vec = (x, y, z = 0) => [x, y, z],
) {
  const r = spoked;
  const rubber: Stuff = { colour: "#141414", rough: 0.9 };
  const rim: Vec[] = [];
  for (let k = 0; k <= 18; k++) {
    const a = (k / 18) * Math.PI * 2;
    rim.push(at(Math.cos(a) * r, 0.01 + Math.sin(a) * r));
  }
  kit.of(rubber).tube(rim, thick, 5, false);
  kit.of(steel);
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI;
    kit.tube(
      [
        at(Math.cos(a) * r, Math.sin(a) * r),
        at(-Math.cos(a) * r, -Math.sin(a) * r),
      ],
      0.0016,
      3,
      false,
    );
  }
  kit.tube([at(0, 0, -0.05), at(0, 0, 0.05)], 0.02, 6);
}
/** Where the wheels and the pedals of a bicycle turn. */
export const bicycleHubs = { rear: -0.52, front: 0.53, high: spoked, crank: [-0.08, 0.29] } as const;
/** A bicycle leaning on its stand, along local x. */
export function bicycle(kit: Kit, frame: Stuff, step: boolean, lean = 0.1) {
  const at = (x: number, y: number, z = 0): Vec => [
    x,
    y * Math.cos(lean),
    z + y * Math.sin(lean),
  ];
  for (const x of [bicycleHubs.rear, bicycleHubs.front])
    bicycleWheel(kit, step ? 0.026 : 0.018, (u, v, z) =>
      at(x + u, spoked + v, z),
    );
  bicycleFrame(kit, frame, step, at);
}
/** Everything of a bicycle but its wheels. */
export function bicycleFrame(
  kit: Kit,
  frame: Stuff,
  step: boolean,
  at: (x: number, y: number, z?: number) => Vec = (x, y, z = 0) => [x, y, z],
) {
  const r = spoked;
  const crank = at(-0.08, 0.29),
    saddle = at(-0.26, 0.82),
    head = at(0.36, step ? 0.78 : 0.84);
  kit.of(frame);
  kit
    .tube([crank, saddle], 0.016, 6)
    .tube([crank, at(0.38, 0.66)], step ? 0.03 : 0.019, 6);
  if (!step) kit.tube([at(-0.21, 0.7), at(0.355, 0.8)], 0.016, 6);
  kit
    .tube([at(-0.52, r), at(-0.21, 0.7)], 0.01, 5)
    .tube([at(-0.52, r), crank], 0.011, 5);
  kit.tube([head, at(0.4, 0.62), at(0.53, r)], 0.014, 6);
  kit
    .of(black)
    .tube([at(-0.27, 0.86), at(-0.27, 0.9)], [0.05, 0.075], 8)
    .tube([at(-0.36, 0.905), at(-0.12, 0.9)], [0.065, 0.02], 6);
  kit.of(steel).tube([head, at(0.33, 0.98)], 0.013, 5);
  kit
    .of(black)
    .tube(
      [
        at(0.3, 0.99, -0.28),
        at(0.36, 1, -0.1),
        at(0.36, 1, 0.1),
        at(0.3, 0.99, 0.28),
      ],
      0.013,
      5,
    );
  kit.of(steel).tube([at(-0.08, 0.29, 0.03), at(-0.08, 0.29, 0.05)], 0.09, 10);
  if (step)
    kit
      .of(frame)
      .tube(
        [at(-0.88, 0.5), at(-0.7, 0.67), at(-0.52, 0.71), at(-0.32, 0.65)],
        0.035,
        5,
      );
}

/** The ring that Montréal screws on its old parking meter posts. */
export function rack(kit: Kit) {
  kit.of(black).tube(
    [
      [0, 0, 0],
      [0, 1.05, 0],
    ],
    0.03,
    8,
  );
  const ring: Vec[] = [];
  for (let k = 0; k <= 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    ring.push([Math.cos(a) * 0.17, 0.74 + Math.sin(a) * 0.17, 0]);
  }
  kit.tube(ring, 0.016, 5, false);
}

/** Posts that keep cars off a cycle path: blue or green ones that bend, and black ones cast into a kerb. */
export function bollard(kit: Kit, kind: number, fine: boolean) {
  const sides = fine ? 10 : 5;
  if (kind === 2) {
    kit.of(black).tube(
      [
        [0, 0, 0],
        [0, 0.98, 0],
      ],
      0.055,
      sides,
    );
    if (fine)
      kit.turned(
        [
          [0.085, 0],
          [0.085, 0.05],
          [0.056, 0.09],
        ],
        sides,
      );
    return;
  }
  const colour = kind ? "#1f7a4b" : "#1c62a8";
  const bands: [number, number, string][] = fine
    ? [
        [0.04, 0.6, colour],
        [0.6, 0.7, "#dfe2df"],
        [0.7, 0.78, colour],
        [0.78, 0.88, "#dfe2df"],
        [0.88, 1, colour],
      ]
    : [[0.04, 1, colour]];
  if (fine)
    kit.of(black).turned(
      [
        [0.11, 0],
        [0.1, 0.035],
        [0.045, 0.06],
      ],
      sides,
    );
  for (const [from, to, tint] of bands)
    kit.of({ colour: tint, rough: 0.5 }).tube(
      [
        [0, from, 0],
        [0, to, 0],
      ],
      0.042,
      sides,
    );
}

const painted: Stuff = { colour: "#2b2d2e", rough: 0.6 };
export function post(kit: Kit, height: number, thick = 0.03, stuff = painted) {
  kit.of(stuff).tube(
    [
      [0, 0, 0],
      [0, height, 0],
    ],
    thick,
    7,
  );
}
