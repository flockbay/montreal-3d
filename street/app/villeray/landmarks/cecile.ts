import type { Site } from "./index.ts";
import {
  arch,
  around,
  between,
  circle,
  facing,
  rect,
  type Finish,
  type Frame,
  type Kit,
  type Opening,
  type P2,
  type P3,
} from "./kit.ts";
import {
  buttress,
  column,
  corbels,
  cross,
  door,
  figure,
  flatRoof,
  handrail,
  letters,
  louvres,
  margins,
  mouldings,
  pave,
  plot,
  rose,
  saddle,
  shell,
  steps,
  windows,
} from "./parts.ts";

const rock: Finish = ["rockface", "#969290"];
const base: Finish = ["ashlar", "#918e8a"];
const dressed: Finish = ["limestone", "#a6a39d"];
// Rain has carried copper down the buttresses.
const washed: Finish = ["rockface", "#92948c"];
const stained: Finish = ["limestone", "#8c9d95"];
const sheet: Finish = ["copper", "#74998f"];
const trim: Finish = ["patina", "#6a9087"];
const slats: Finish = ["patina", "#4d6e67"];
const cap: Finish = ["patina", "#3f524c"];
const roofing: Finish = ["metal", "#8d8f8b"];
const flashing: Finish = ["paint", "#bdbdb8"];
const white: Finish = ["paint", "#c9ccc8"];
const pane: Finish = ["leaded", "#3c4850"];
const clear: Finish = ["glass", "#20282c"];
const oak: Finish = ["boards", "#3a3029"];
const iron: Finish = ["metal", "#1c1d1e"];
const gold: Finish = ["paint", "#7d6440"];
const grey: Finish = ["paint", "#5f676c"];
const felt: Finish = ["gravel", "#8f918d"];

const front = 45.1;
const eighth = Math.tan(Math.PI / 8);

/** Eight sides about an axis, each with its wall and half its width. */
const eight = (
  u: number,
  v: number,
  r: number,
  each: (wall: Frame, half: number, i: number) => void,
) => {
  for (let i = 0; i < 8; i++)
    each(facing(u, v, i * 45).move(0, 0, r), r * eighth, i);
};
const octagon = (kit: Kit, u: number, v: number, profile: P2[], f: Finish) =>
  kit.lathe(
    [u, 0, v],
    profile.map(([r, y]): P2 => [r / Math.cos(Math.PI / 8), y]),
    8,
    f,
    { flat: true, phase: 22.5, soft: false },
  );

/** An arched window in stone, with voussoirs and a sill. */
const light = (
  a: number,
  y: number,
  w: number,
  h: number,
  segments: number,
  more: Partial<Opening> = {},
): Opening => ({
  loop: arch(a, y, w, h, "round", segments),
  depth: 0.42,
  reveal: dressed,
  frame: white,
  glass: pane,
  frameWidth: 0.08,
  sill: { finish: dressed },
  ...more,
});
const voussoirs = (kit: Kit, wall: Frame, o: Opening, wide = 0.42) =>
  kit.band(wall, o.loop.slice(1, -1), 0, wide, 0, 0.07, dressed);

function tower(kit: Kit, side: number) {
  const u = side * 9.95,
    v = 41.8,
    half = 3.75,
    top = 22.8;
  for (const { wall, turn } of around(u, v, half * 2, half * 2)) {
    const outward = turn === (side > 0 ? 90 : 270);
    const seen = turn === 0 || outward;
    const lights: Opening[] = [];
    if (turn !== 180 && turn !== (side > 0 ? 270 : 90)) {
      lights.push(
        light(0, 13.8, 1.05, 4, kit.sides(14), { columns: 2, rows: 4 }),
      );
      lights.push(
        light(0, 3.4, 1.35, 3.8, kit.sides(16), {
          columns: 3,
          rows: 4,
          depth: 0.6,
        }),
      );
      if (turn === 0)
        lights.push({
          loop: arch(0, -0.1, 1.35, 2.25, "flat"),
          depth: 0.5,
          open: true,
          reveal: dressed,
        });
    }
    kit.wall(wall, rect(-half, -1.5, half, top), rock, lights);
    if (turn === 0)
      door(kit, wall, 0, -0.1, 1.35, 2.25, -0.45, {
        leaves: 2,
        wood: oak,
        lights: 0.25,
        panels: 2,
      });
    if (seen) {
      voussoirs(kit, wall, lights[0], 0.34);
      kit.band(wall, lights[1].loop.slice(1, -1), 0.18, 0.62, 0, 0.1, dressed);
      const breaks =
        turn === 0
          ? [
              [-half, -0.72],
              [0.72, half],
            ]
          : [[-half, half]];
      for (const [l, r] of breaks)
        kit.slab(wall, rect(l, 1.55, r, 1.8), 0, 0.09, dressed);
    }
    for (const s of [-1, 1]) {
      // A stepped buttress ends in a gabled stone, a flat pier carries on above it.
      const a = s * (half - 0.62);
      kit.slab(wall, rect(a - 0.6, -1.5, a + 0.6, 21.6), 0, 0.32, washed, {
        bevel: 0.03,
      });
      buttress(
        kit,
        wall,
        s * (half - 0.78),
        1.3,
        -1.5,
        [
          [2.3, 1.15],
          [16.6, 0.82],
        ],
        washed,
        stained,
        0.1,
      );
      if (!kit.far) {
        const p = wall.move(s * (half - 0.78), 16.0);
        kit.slab(
          p,
          [
            [-0.66, 0],
            [0.66, 0],
            [0.66, 1.15],
            [0, 2.15],
            [-0.66, 1.15],
          ],
          0,
          0.92,
          washed,
          { bevel: 0.03 },
        );
        kit.band(
          p,
          [
            [-0.76, 1.05],
            [0, 2.2],
            [0.76, 1.05],
          ],
          0,
          0.14,
          0,
          1.02,
          stained,
          { bevel: 0.02 },
        );
        kit.face(
          [
            p.at(-0.6, 21.6 - 16, 0.32),
            p.at(0.6, 21.6 - 16, 0.32),
            p.at(0.6, 22 - 16, 0),
            p.at(-0.6, 22 - 16, 0),
          ],
          stained,
        );
      }
    }
    corbels(
      kit,
      wall,
      -half + 1.35,
      half - 1.35,
      20.95,
      0.42,
      [0.2, 0.34, 0.2],
      dressed,
    );
    kit.slab(
      wall,
      rect(-half + 1.2, 20.95, half - 1.2, 21.15),
      0,
      0.24,
      dressed,
    );
    if (!kit.far) {
      kit.slab(wall, circle(0, 21.9, 0.42, kit.sides(24)), 0, 0.06, dressed);
      kit.band(
        wall,
        circle(0, 21.9, 0.42, kit.sides(24)),
        0,
        0.1,
        0,
        0.1,
        dressed,
        { closed: true },
      );
    }
  }
  const square = (h: number) => plot(u - h, v - h, u + h, v + h);
  kit.course(
    square(half),
    top - 0.2,
    [
      [0, 0],
      [0.3, 0.05],
      [0.42, 0.14],
      [0.42, 0.3],
      [-0.6, 0.52],
    ],
    trim,
    { closed: true },
  );
  kit.face(
    square(half).map(([a, b]): P3 => [a, top + 0.2, b]),
    sheet,
  );
  belfry(kit, u, v);
  spire(kit, u, v);
  for (const s of [-1, 1])
    for (const t of [-1, 1]) pinnacle(kit, u + s * 3.42, v + t * 3.42);
}

/** Lapped copper under eight tall louvred arches, each with its gablet. */
function belfry(kit: Kit, u: number, v: number) {
  const foot = 25.5,
    r = 3.12;
  const laps: P2[] = [];
  const count = kit.far ? 2 : 7;
  for (let i = 0; i < count; i++) {
    const y = 22.9 + ((foot - 22.9) * i) / count,
      w = 3.5 - (0.3 * i) / count;
    laps.push([w + 0.05, y], [w + 0.05, y + 0.08], [w - 0.03, y + 0.09]);
  }
  laps.push(
    [3.3, foot - 0.05],
    [3.42, foot],
    [3.42, foot + 0.14],
    [r, foot + 0.24],
  );
  octagon(kit, u, v, laps, trim);
  if (!kit.far)
    eight(u, v, 3.36, (wall) => {
      for (const a of [-0.28, 0.28]) {
        kit.slab(
          wall,
          arch(a, 23.5, 0.46, 1.6, "round", kit.sides(10)),
          -0.2,
          0.16,
          trim,
        );
        kit.panel(
          wall,
          arch(a, 23.6, 0.26, 1.35, "round", kit.sides(10)),
          slats,
          0.165,
        );
      }
    });
  const head = 30.3,
    w = 1.32;
  eight(u, v, r, (wall, half) => {
    const loop = arch(
      0,
      foot + 0.3,
      w,
      head - foot - 0.3,
      "round",
      kit.sides(20),
    );
    const eave = 31,
      peak = 32.45;
    kit.panel(
      wall,
      [
        [-half, foot],
        [half, foot],
        [half, eave],
        [0, peak],
        [-half, eave],
      ],
      sheet,
      0,
      [loop],
    );
    kit.rim(wall, loop, -0.4, 0, trim, { inward: true });
    louvres(
      kit,
      wall,
      0,
      foot + 0.3,
      w,
      head - foot - 0.3,
      "round",
      -0.4,
      slats,
      0.3,
    );
    kit.band(wall, loop.slice(1, -1), 0, 0.14, 0, 0.1, trim);
    kit.band(
      wall,
      [
        [-half - 0.08, eave - 0.05],
        [0, peak],
        [half + 0.08, eave - 0.05],
      ],
      0,
      0.17,
      -0.3,
      0.26,
      trim,
      { bevel: 0.02 },
    );
    if (kit.far) return;
    kit.band(wall, loop.slice(1, -1), 0.17, 0.27, 0, 0.16, trim);
    kit.band(
      wall,
      circle(0, 31.2, 0.34, kit.sides(18)),
      0,
      0.09,
      0,
      0.12,
      trim,
      { closed: true },
    );
    for (let i = 0; i < 3 && kit.fine; i++) {
      const t = Math.PI / 2 + (i * 2 * Math.PI) / 3;
      kit.slab(
        wall,
        circle(0.14 * Math.cos(t), 31.2 + 0.14 * Math.sin(t), 0.11, 10),
        0,
        0.05,
        slats,
      );
    }
    for (const s of [-1, 1]) {
      column(
        kit,
        wall.at(s * (w / 2 + 0.16), foot + 0.24, 0.1),
        head - w / 2 - foot - 0.1,
        0.085,
        trim,
        { plain: true },
      );
      column(kit, wall.at(s * (half - 0.14), foot + 0.24, 0.1), 5, 0.1, trim, {
        plain: true,
      });
    }
  });
  // Spouts reach out from every edge at two heights.
  if (!kit.far)
    for (let i = 0; i < 8; i++) {
      const out = facing(u, v, i * 45 + 22.5).move(
        0,
        0,
        r / Math.cos(Math.PI / 8),
      );
      kit.slab(out, rect(-0.12, 30.85, 0.12, 31.1), -0.3, 0.62, trim);
      kit.slab(out, rect(-0.09, 29.75, 0.09, 29.95), -0.3, 0.42, trim);
    }
}

function spire(kit: Kit, u: number, v: number) {
  const y0 = 31,
    y1 = 50.4,
    r0 = 2.98,
    r1 = 0.9;
  const reach = (y: number) => r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  octagon(
    kit,
    u,
    v,
    [
      [r0, y0],
      [r1, y1],
    ],
    sheet,
  );
  if (!kit.far)
    for (let i = 0; i < 8; i++) {
      const out = facing(u, v, i * 45 + 22.5),
        k = 1 / Math.cos(Math.PI / 8);
      kit.tube(
        [out.at(0, y0, reach(y0) * k), out.at(0, y1, reach(y1) * k)],
        0.075,
        trim,
        6,
      );
    }
  // Little gabled lights on every other side.
  for (const i of [0, 2, 4, 6]) {
    const wall = facing(u, v, i * 45 + 45).move(0, 0, reach(34.6) + 0.14);
    kit.slab(
      wall,
      [
        [-0.48, 34.4],
        [0.48, 34.4],
        [0.48, 36.5],
        [0, 37.4],
        [-0.48, 36.5],
      ],
      -0.75,
      0,
      trim,
    );
    if (kit.far) continue;
    kit.band(
      wall,
      [
        [-0.6, 36.35],
        [0, 37.42],
        [0.6, 36.35],
      ],
      0,
      0.1,
      -0.7,
      0.12,
      trim,
      { bevel: 0.01 },
    );
    for (const a of [-0.17, 0.17])
      kit.panel(
        wall,
        arch(a, 34.75, 0.24, 1.6, "round", kit.sides(8)),
        ["dark", "#1c2a26"],
        0.01,
      );
  }
  octagon(
    kit,
    u,
    v,
    [
      [0.86, 50.1],
      [1.02, 50.2],
      [1.02, 50.4],
      [0.9, 50.5],
      [0.88, 50.85],
      [1.06, 51],
      [1.06, 51.15],
      [0.76, 51.3],
    ],
    trim,
  );
  octagon(
    kit,
    u,
    v,
    [
      [0.76, 51.25],
      [0.27, 56.4],
      [0.36, 56.5],
      [0.36, 56.65],
      [0.16, 56.8],
    ],
    cap,
  );
  kit.lathe(
    [u, 56.7, v],
    [
      [0.14, 0],
      [0.4, 0.35],
      [0.44, 0.6],
      [0.36, 0.85],
      [0.14, 1.05],
      [0.1, 1.5],
    ],
    kit.sides(14),
    cap,
  );
  cross(kit, facing(u, v, 0, 58.1), 3.1, gold, {
    t: 0.12,
    span: 1.9,
    flare: 0.5,
  });
}

/** Open colonnettes under a sharp cap, on each corner of a tower. */
function pinnacle(kit: Kit, u: number, v: number) {
  const y = 22.95,
    shaft = 2.5;
  const turn = 0;
  if (kit.far)
    kit.lathe(
      [u, y, v],
      [
        [0.3, 0],
        [0.3, shaft],
      ],
      4,
      trim,
      { flat: true, phase: 45 },
    );
  else {
    for (const s of [-1, 1])
      for (const t of [-1, 1])
        column(kit, [u + s * 0.36, y, v + t * 0.36], shaft - 0.2, 0.075, trim, {
          plain: true,
        });
    kit.lathe(
      [u, y, v],
      [
        [0.09, 0],
        [0.09, shaft],
      ],
      6,
      slats,
    );
    for (const { wall } of around(u, v, 0.94, 0.94, y)) {
      const gable: P2[] = [
        [-0.47, 1.55],
        [0.47, 1.55],
        [0.47, shaft],
        [0, shaft + 0.55],
        [-0.47, shaft],
      ];
      kit.panel(wall, gable, trim, 0, [
        arch(0, 1.56, 0.5, 0.7, "round", kit.sides(10)),
      ]);
      kit.band(
        wall,
        [
          [-0.55, shaft - 0.05],
          [0, shaft + 0.55],
          [0.55, shaft - 0.05],
        ],
        0,
        0.08,
        -0.3,
        0.08,
        trim,
        { bevel: 0.01 },
      );
    }
  }
  const rings: P2[] = [];
  const n = kit.far ? 1 : 6;
  for (let i = 0; i < n; i++) {
    const w = 0.6 * (1 - i / n) + 0.05,
      h = shaft + 0.1 + (2.8 * i) / n;
    rings.push([w, h], [w - 0.03, h + 0.05]);
  }
  rings.push(
    [0.05, shaft + 2.9],
    [0.13, shaft + 3.02],
    [0.04, shaft + 3.15],
    [0.03, shaft + 3.3],
  );
  kit.lathe([u, y, v], rings, 8, trim, {
    flat: true,
    phase: 22.5 + turn,
    soft: false,
  });
  if (kit.fine)
    cross(kit, facing(u, v, 0, y + shaft + 3.15), 0.5, trim, {
      t: 0.05,
      span: 0.36,
    });
}

function greatRose(kit: Kit, wall: Frame, y: number): Opening {
  const r = 2.42;
  kit.band(wall, circle(0, y, r, kit.sides(56)), 0.55, 0.98, 0, 0.16, dressed, {
    closed: true,
  });
  kit.band(wall, circle(0, y, r, kit.sides(56)), 0, 0.55, 0, 0.06, dressed, {
    closed: true,
  });
  rose(kit, wall, y, r - 0.02, -0.62, white);
  return {
    loop: circle(0, y, r, kit.sides(56)),
    depth: 0.7,
    reveal: dressed,
    frame: white,
    frameWidth: 0.05,
    glass: kit.far ? ["leaded", "#7d868a"] : pane,
  };
}

function centre(kit: Kit) {
  const F = facing(0, front),
    half = 6.2,
    floor = 1.6;
  const doorway = arch(0, floor, 2.9, 5.75, "round", kit.sides(32));
  const slits = [-3.95, 3.95].map((a) =>
    light(a, 13.1, 0.5, 2.55, kit.sides(10), {
      rows: 4,
      sill: { finish: dressed, wide: 0.2 },
    }),
  );
  const low = [-3.55, 3.55].map((a) =>
    light(a, 3.2, 0.62, 2.5, kit.sides(10), { rows: 4 }),
  );
  const top = light(0, 20.4, 0.5, 2.4, kit.sides(10), { rows: 3 });
  kit.wall(
    F,
    [
      [-half, -1.5],
      [half, -1.5],
      [half, 21],
      [4.75, 21],
      [0, 25.75],
      [-4.75, 21],
      [-half, 21],
    ],
    rock,
    [
      greatRose(kit, F, 14.55),
      ...slits,
      ...low,
      top,
      { loop: doorway, depth: 0.9, open: true, reveal: dressed },
    ],
  );
  for (const o of [...slits, ...low, top]) voussoirs(kit, F, o, 0.3);
  // The doorway steps back in two stone orders to a fanlight over panelled doors.
  kit.band(F, doorway, 0.02, 0.32, -0.3, 0.05, dressed);
  kit.band(F, doorway.slice(1, -1), 0.36, 1.05, 0, 0.14, dressed);
  const spring = floor + 5.75 - 1.45;
  door(kit, F, 0, floor, 2.9, 3.05, -0.85, {
    leaves: 2,
    wood: oak,
    lights: 0,
    panels: 3,
  });
  kit.slab(F, rect(-1.45, floor + 3.05, 1.45, spring), -0.85, -0.76, oak);
  if (kit.fine)
    for (const a of [-0.72, 0.72])
      kit.band(F, circle(a, floor + 3.7, 0.3, 24), 0, 0.08, -0.78, -0.72, oak, {
        closed: true,
      });
  kit.panel(
    F,
    arch(0, spring, 2.9, 1.45, "round", kit.sides(32)),
    clear,
    -0.84,
  );
  if (!kit.far) {
    kit.band(
      F,
      arch(0, spring, 2.9, 1.45, "round", kit.sides(32)),
      -0.12,
      0,
      -0.84,
      -0.72,
      oak,
    );
    kit.band(
      F,
      arch(0, spring, 0.7, 0.35, "round", kit.sides(12)),
      0,
      0.09,
      -0.84,
      -0.74,
      oak,
    );
    for (let i = 1; i < 8; i++) {
      const t = (Math.PI * i) / 8;
      kit.tube(
        [
          F.at(0.4 * Math.cos(t), spring + 0.4 * Math.sin(t), -0.8),
          F.at(1.38 * Math.cos(t), spring + 1.38 * Math.sin(t), -0.8),
        ],
        0.035,
        oak,
        5,
      );
    }
    for (const s of [-1, 1]) {
      column(kit, F.at(s * 1.72, floor, 0.12), spring - floor, 0.13, dressed);
      kit.slab(
        F,
        rect(s > 0 ? 2.5 : -half, 4.95, s > 0 ? half : -2.5, 5.15),
        0,
        0.06,
        dressed,
      );
    }
    // The cross let into the wall over the door, and the notice case beside it.
    kit.slab(F, rect(-0.2, 9.05, 0.2, 10.95), 0, 0.05, dressed);
    kit.slab(F, rect(-0.6, 10.15, 0.6, 10.6), 0, 0.055, dressed);
    kit.slab(F, rect(2.15, 3.35, 2.75, 4.45), 0, 0.1, iron);
    kit.panel(F, rect(2.22, 3.42, 2.68, 4.38), ["paint", "#8fb0bd"], 0.105);
  }
  kit.slab(F, rect(-half, 1.45, half, 1.75), 0, 0.09, dressed);
  const line: P2[] = [
    [-half, 20.95],
    [-4.78, 20.95],
    [0, 25.72],
    [4.78, 20.95],
    [half, 20.95],
  ];
  kit.band(F, line, -0.45, -0.1, -0.1, 0.12, dressed);
  kit.band(F, line, -0.02, 0.22, -0.75, 0.24, dressed);
  kit.band(F, line, 0.2, 0.26, -0.75, 0.26, trim);
  shell(kit, plot(-0.35, front - 0.75, 0.35, front - 0.05), 25, 26.9, dressed);
  kit.face(
    plot(-0.35, front - 0.75, 0.35, front - 0.05).map(([a, b]): P3 => [
      a,
      26.9,
      b,
    ]),
    dressed,
  );
  // Low roofs behind the shoulders of the gable.
  for (const s of [-1, 1]) {
    const p = [
      F.at(s * 4.5, 20.9, -0.5),
      F.at(s * 6.3, 20.9, -0.5),
      F.at(s * 6.3, 19.2, -7.6),
      F.at(s * 5.4, 19.2, -7.6),
    ];
    kit.face(s > 0 ? p : p.reverse(), roofing);
  }
}

function parvis(kit: Kit) {
  const F = facing(0, front),
    floor = 1.6,
    landing = 1.5,
    ground = kit.ground(0, 51) + 0.04,
    count = 9,
    rise = (floor - ground) / count,
    tread = 0.36;
  const stone: Finish = ["limestone", "#85817a"];
  kit.slab(F, rect(-5.9, -1.5, 5.9, floor), -0.3, landing, stone);
  kit.face(
    [
      F.at(-5.9, floor, landing),
      F.at(5.9, floor, landing),
      F.at(5.9, floor, -0.9),
      F.at(-5.9, floor, -0.9),
    ],
    stone,
  );
  steps(
    kit,
    F.move(0, 0, landing),
    -5.9,
    5.9,
    floor,
    count,
    rise,
    tread,
    stone,
    0.3,
  );
  for (const a of [-1.95, 1.95, -5.2, 5.2])
    handrail(
      kit,
      [
        F.at(a, floor, landing - 0.3),
        F.at(a, floor, landing),
        F.at(a, ground, landing + count * tread),
      ],
      0.92,
      iron,
      { every: 1.7, r: 0.028 },
    );
  pave(kit, [-14.5, 45.6, 17.5, 57], ["limestone", "#8d8a84"], [1.6, 1.9], {
    lift: 0.14,
  });
  // The Sacred Heart on its tall pedestal.
  const at = facing(15.4, 48.6, 0, kit.ground(15.4, 48.6));
  const pale: Finish = ["limestone", "#a7a195"];
  for (const [w, y0, y1] of [
    [2, -0.5, 0.22],
    [1.55, 0.22, 0.6],
    [1.12, 0.6, 2.05],
    [1.4, 2.05, 2.35],
  ] as const) {
    shell(
      kit,
      plot(at.o[0] - w / 2, at.o[2] - w / 2, at.o[0] + w / 2, at.o[2] + w / 2),
      at.o[1] + y0,
      at.o[1] + y1,
      pale,
    );
    kit.face(
      plot(
        at.o[0] - w / 2,
        at.o[2] - w / 2,
        at.o[0] + w / 2,
        at.o[2] + w / 2,
      ).map(([a, b]): P3 => [a, at.o[1] + y1, b]),
      pale,
    );
  }
  figure(kit, at.move(0, 2.35), 1.95, pale, { arms: "raised" });
}

const eave = 12;
const wide = 12.55;
/** Triangular lights stand in the slopes over the windows. */
function dormer(kit: Kit, side: number, v: number) {
  const F = facing(side * 10.3, v, side * 90);
  const y = 14.35,
    h = 2.5,
    w = 1.55;
  const tip: P2[] = [
    [-w, y],
    [w, y],
    [0, y + h],
  ];
  kit.panel(F, tip, white);
  if (kit.far)
    kit.panel(
      F,
      [
        [-0.9, y + 0.25],
        [0.9, y + 0.25],
        [0, y + 1.8],
      ],
      pane,
      0.02,
    );
  else {
    kit.panel(
      F,
      [
        [-1, y + 0.22],
        [1, y + 0.22],
        [0, y + 1.85],
      ],
      pane,
      0.02,
    );
    for (const a of [-0.45, 0, 0.45])
      kit.block(
        F,
        a,
        0.07,
        y + 0.22,
        y + 1.85 - Math.abs(a) * 1.6,
        0.02,
        0.06,
        white,
        0,
      );
    kit.band(
      F,
      [
        [-w - 0.12, y],
        [0, y + h + 0.05],
        [w + 0.12, y],
      ],
      0,
      0.1,
      -0.2,
      0.22,
      white,
      { bevel: 0.01 },
    );
  }
  // The roof of the dormer runs back until it meets the slope.
  const back = (height: number) => -(height - y) * 1.03;
  const peak = F.at(0, y + h + 0.06, 0.2),
    far = F.at(0, y + h + 0.06, back(y + h));
  for (const s of [-1, 1]) {
    const foot = F.at(s * (w + 0.12), y, 0.2);
    kit.face(s > 0 ? [foot, far, peak] : [foot, peak, far], roofing);
  }
}

function flank(kit: Kit, side: number, v0: number, v1: number, bays: number[]) {
  const u = side * wide;
  const wall = side < 0 ? between([u, v0], [u, v1]) : between([u, v1], [u, v0]);
  const along = (v: number) => (side < 0 ? v - v0 : v1 - v);
  const l = v1 - v0,
    each = l / bays.length;
  const tall = bays.map((v) =>
    light(along(v), 4.5, 1.5, 5.5, kit.sides(18), { rows: 5, depth: 0.5 }),
  );
  const cellar = bays.map((v): Opening => ({
    loop: arch(along(v), 0.35, 1.3, 1.45, "flat"),
    depth: 0.4,
    reveal: dressed,
    frame: white,
    columns: 2,
    sill: { finish: dressed },
  }));
  kit.wall(wall, rect(0, 2.4, l, eave), rock, tall);
  kit.wall(wall, rect(0, -1.5, l, 2.4), base, cellar);
  kit.slab(wall, rect(0, 2.3, l, 2.55), 0, 0.12, dressed);
  for (const o of tall) {
    voussoirs(kit, wall, o, 0.45);
    margins(kit, wall, o.loop, -0.5, white);
  }
  const edges = bays.slice(1).map((v, i) => (along(v) + along(bays[i])) / 2);
  for (const a of [0.55, l - 0.55, ...edges]) {
    buttress(
      kit,
      wall,
      a,
      1.15,
      -1.5,
      [
        [2.7, 0.62],
        [11.05, 0.42],
      ],
      rock,
      dressed,
    );
  }
  kit.slab(wall, rect(0, 11.05, l, 11.4), 0, 0.42, dressed);
  kit.course(
    side < 0
      ? [
          [u, v0],
          [u, v1],
        ]
      : [
          [u, v1],
          [u, v0],
        ],
    11.45,
    mouldings.eave(0.6, 0.55),
    flashing,
  );
  // A snow guard of thin rails follows the eave.
  if (kit.fine)
    handrail(
      kit,
      [wall.at(0.2, 12.55, -0.6), wall.at(l - 0.2, 12.55, -0.6)],
      0.5,
      ["metal", "#8a8a86"],
      { every: each / 3, r: 0.014, bars: 0 },
    );
  for (const v of bays) dormer(kit, side, v);
}

function nave(kit: Kit) {
  const ridge = 24.7;
  saddle(kit, facing(0, 0), wide, eave, ridge, -11.8, 38.2, roofing, {
    over: 0.4,
    edge: flashing,
    seams: 0.62,
  });
  // Between the towers the roof runs on to the gable.
  for (const s of [-1, 1]) {
    const y = ridge - ((ridge - eave) / wide) * 6.2;
    const p: P3[] = [
      [s * 6.2, y, front - 0.5],
      [s * 6.2, y, 38],
      [0, ridge, 38],
      [0, ridge, front - 0.5],
    ];
    kit.face(s > 0 ? p : p.reverse(), roofing);
  }
  for (const s of [-1, 1]) {
    flank(kit, s, 14.6, 38.1, [17.6, 23.4, 29.3, 35.1]);
    flank(kit, s, -11.8, 1, [-8, -2.3]);
  }
  kit.wall(
    facing(0, -11.8, 180),
    [
      [-wide, -1.5],
      [wide, -1.5],
      [wide, eave],
      [0, ridge],
      [-wide, eave],
    ],
    rock,
  );
  if (!kit.far)
    for (const v of [-2, 27]) {
      kit.lathe(
        [0, 24.6, v],
        [
          [0.16, 0],
          [0.16, 0.5],
          [0.34, 0.6],
          [0.4, 0.85],
          [0.3, 1.1],
          [0, 1.2],
        ],
        kit.sides(14),
        flashing,
      );
    }
}

function transept(kit: Kit) {
  const v = 7.8,
    half = 6.8,
    ridge = 24.6,
    low = 18;
  for (const s of [-1, 1]) {
    const out = s > 0 ? 15.5 : 13.45;
    const wall = facing(s * out, v, s * 90);
    const shoulder = 20.4;
    const group = [-2.1, -1.05, 0, 1.05, 2.1].map((a) =>
      light(a, 4.9, 0.62, 2.3, kit.sides(10), { rows: 3 }),
    );
    const slit = light(0, 20.4, 0.5, 2.2, kit.sides(10), { rows: 3 });
    const cellar = [-4.4, 4.4].map((a): Opening => ({
      loop: arch(a, 0.35, 1.3, 1.45, "flat"),
      depth: 0.4,
      reveal: dressed,
      frame: white,
      columns: 2,
    }));
    kit.wall(
      wall,
      [
        [-half, 2.4],
        [half, 2.4],
        [half, shoulder],
        [half - 1.7, shoulder],
        [0, 25.3],
        [1.7 - half, shoulder],
        [-half, shoulder],
      ],
      rock,
      [greatRose(kit, wall, 14.55), ...group, slit],
    );
    kit.wall(wall, rect(-half, -1.5, half, 2.4), base, cellar);
    for (const o of [...group, slit]) voussoirs(kit, wall, o, 0.24);
    kit.slab(wall, rect(-half, 2.3, half, 2.55), 0, 0.12, dressed);
    const line: P2[] = [
      [-half, shoulder],
      [1.7 - half, shoulder],
      [0, 25.3],
      [half - 1.7, shoulder],
      [half, shoulder],
    ];
    kit.band(wall, line, -0.02, 0.2, -0.65, 0.14, flashing, { bevel: 0.02 });
    kit.block(wall, 0, 0.5, 25.3, 25.9, -0.5, 0.05, flashing);
    const top = wall.move(0, 25.85, -0.22);
    cross(kit, top, 2.3, gold, { t: 0.13, span: 1.5, flare: 0.25 });
    if (kit.fine)
      kit.slab(
        top,
        [
          [0, 1.12],
          [0.32, 1.52],
          [0, 1.92],
          [-0.32, 1.52],
        ],
        0,
        0.16,
        ["gilt", "#b98a35"],
      );
    for (const t of [-1, 1]) {
      kit.slab(
        wall,
        rect(t * (half - 0.6) - 0.6, -1.5, t * (half - 0.6) + 0.6, 19.6),
        0,
        0.22,
        rock,
      );
      const side = facing(s * wide, v + t * half, t > 0 ? 0 : 180);
      const run = s * t * (out - wide);
      const inward = -s * t * 8;
      kit.wall(side, rect(Math.min(0, run), -1.5, Math.max(0, run), low), rock);
      kit.wall(
        side,
        rect(Math.min(0, inward), eave - 0.5, Math.max(0, inward), low),
        rock,
      );
      kit.slab(
        side,
        rect(Math.min(run, inward), low - 0.45, Math.max(run, inward), low),
        0,
        0.35,
        flashing,
      );
    }
    // The parapet stands clear of the roof behind it.
    kit.panel(
      wall.move(0, 0, -0.65).turn(180),
      [
        [-half, low - 1],
        [half, low - 1],
        [half, shoulder],
        [half - 1.7, shoulder],
        [0, 25.3],
        [1.7 - half, shoulder],
        [-half, shoulder],
      ],
      rock,
    );
    for (const t of [-1, 1])
      kit.panel(
        wall.move(t * half, 0, -0.325).turn(t * 90),
        rect(-0.325, low - 1, 0.325, shoulder),
        rock,
      );
    saddle(kit, facing(0, v, s * 90), half, low, ridge, 0, out - 0.6, roofing, {
      over: 0.4,
      edge: flashing,
      seams: 0.62,
    });
  }
  // The square flue beside the gable on the garden side.
  const flue = plot(-13.9, 0.1, -12.3, 1.5);
  shell(kit, flue, -1.5, 25.6, rock);
  kit.course(
    flue,
    25.2,
    [
      [0, 0],
      [0.12, 0.05],
      [0.12, 0.3],
      [0.22, 0.4],
      [0.22, 0.75],
      [-0.3, 0.8],
    ],
    dressed,
    { closed: true },
  );
  kit.face(
    flue.map(([a, b]): P3 => [a, 25.9, b]),
    ["dark", "#1a1a1a"],
  );
  if (!kit.far)
    kit.lathe(
      [0, 24.5, v],
      [
        [0.3, 0],
        [0.3, 1],
        [0.55, 1.2],
        [0.6, 1.7],
        [0.2, 2.3],
        [0, 2.4],
      ],
      kit.sides(16),
      flashing,
    );
}

function apse(kit: Kit) {
  const v = -11.8,
    r = 7.3,
    n = kit.sides(40);
  const arc = { from: 90, to: 270 };
  kit.lathe(
    [0, 7, v],
    [
      [r, 0],
      [r, 10.7],
    ],
    n,
    rock,
    arc,
  );
  kit.lathe(
    [0, 17.1, v],
    [
      [r, 0],
      [r + 0.16, 0.05],
      [r + 0.16, 0.4],
      [r + 0.5, 0.5],
      [r + 0.55, 0.85],
      [r + 0.4, 0.95],
    ],
    n,
    flashing,
    { ...arc, soft: false },
  );
  kit.lathe(
    [0, 17.95, v],
    [
      [r + 0.45, 0],
      [0, 6.75],
    ],
    n,
    roofing,
    arc,
  );
  if (kit.fine)
    for (let i = 0; i <= 36; i++) {
      const f = facing(0, v, 90 + i * 5);
      kit.tube([f.at(0, 18, r + 0.4), f.at(0, 24.7, 0.02)], 0.022, roofing, 4);
    }
  if (!kit.far) {
    for (let i = 0; i <= 6; i++)
      kit.slab(
        facing(0, v, 90 + i * 30).move(0, 0, r - 0.06),
        rect(-0.55, 7, 0.55, 17),
        0,
        0.22,
        rock,
      );
    kit.lathe(
      [0, 16.55, v],
      [
        [r + 0.05, 0],
        [r + 0.2, 0],
        [r + 0.2, 0.5],
      ],
      n,
      dressed,
      arc,
    );
    for (let i = 0; i < 6; i++) {
      const f = facing(0, v, 105 + i * 30).move(0, 0, r - 0.1);
      const w = 1.55,
        o = arch(0, 9.4, w, 5, "round", kit.sides(16));
      kit.slab(
        f,
        arch(0, 9.3, w + 0.8, 5.5, "round", kit.sides(16)),
        -0.2,
        0.09,
        dressed,
      );
      const blind = i === 2 || i === 3;
      if (blind) kit.panel(f, o, flashing, 0.095);
      else {
        kit.glazing(f, o, 0.095, {
          glass: pane,
          frame: white,
          rows: 5,
          frameWidth: 0.09,
        });
        margins(kit, f, o, 0.095, white);
      }
    }
  }
  // A low passage curves around the foot of the apse.
  kit.lathe(
    [0, -1.5, v],
    [
      [8.7, 0],
      [8.7, 10],
    ],
    n,
    rock,
    arc,
  );
  kit.lathe(
    [0, 8.5, v],
    [
      [8.7, -0.35],
      [8.9, -0.3],
      [8.9, 0],
      [r, 0.25],
    ],
    n,
    flashing,
    { ...arc, soft: false },
  );
}

/** The sacristy behind the apse, with the rectory door on the side street. */
function rear(kit: Kit) {
  const [u0, u1, v0, v1] = [-8.1, 8.3, -26.4, -17.6];
  const top = 9.9;
  const plan = plot(u0, v0, u1, v1);
  shell(
    kit,
    plan,
    2.6,
    top,
    rock,
    (i, l) => {
      if (i === 2)
        return [2.6, 3.7, l - 3.7, l - 2.6].map((a) =>
          light(a, 4, 0.72, 3.2, kit.sides(10), { rows: 3 }),
        );
      return [-1.15, 0, 1.15].map((a) =>
        light(l / 2 + a, 4, 0.72, 3.2, kit.sides(10), { rows: 3 }),
      );
    },
    [0],
  );
  shell(
    kit,
    plan,
    -1.5,
    2.6,
    base,
    (i, l) =>
      i === 2
        ? windows(1, l - 1, 4, 0.4, 1.1, 1.4, "flat", {
            depth: 0.35,
            frame: white,
            reveal: dressed,
            columns: 2,
          })
        : [],
    [0],
  );
  kit.face(
    plan.map(([a, b]): P3 => [a, top - 0.1, b]),
    felt,
  );
  for (const i of [1, 2, 3]) {
    const p = plan[i],
      q = plan[(i + 1) % 4],
      wall = between(p, q),
      l = i === 2 ? u1 - u0 : v1 - v0;
    for (const a of [-1.15, 0, 1.15])
      if (i !== 2)
        kit.band(
          wall,
          arch(l / 2 + a, 4, 0.72, 3.2, "round", kit.sides(10)).slice(1, -1),
          0,
          0.3,
          0,
          0.07,
          dressed,
        );
    if (i === 2)
      for (const a of [2.6, 3.7, l - 3.7, l - 2.6])
        kit.band(
          wall,
          arch(a, 4, 0.72, 3.2, "round", kit.sides(10)).slice(1, -1),
          0,
          0.28,
          0,
          0.07,
          dressed,
        );
    kit.slab(wall, rect(0, 2.5, l, 2.75), 0, 0.1, dressed);
    // The parapet rises to a low point in the middle.
    const m = i === 2 ? 2.6 : l / 2 - 1.3;
    const crest: P2[] =
      i === 2
        ? [
            [0, top],
            [l / 2 - m, top],
            [l / 2, top + 1.35],
            [l / 2 + m, top],
            [l, top],
          ]
        : [
            [0, top],
            [1.2, top],
            [1.2, top + 0.35],
            [l / 2, top + 1.1],
            [l - 1.2, top + 0.35],
            [l - 1.2, top],
            [l, top],
          ];
    kit.slab(
      wall,
      [[0, top - 0.6], [l, top - 0.6], ...[...crest].reverse()],
      -0.3,
      0.004,
      rock,
      { back: true, bevel: 0 },
    );
    kit.band(wall, crest, 0, 0.2, -0.38, 0.1, flashing, { bevel: 0.02 });
    for (const a of [0.6, l - 0.6])
      buttress(
        kit,
        wall,
        a,
        1.05,
        -1.5,
        [
          [2.8, 0.5],
          [6.8, 0.34],
          [8.4, 0.2],
        ],
        rock,
        dressed,
      );
    if (i === 2) {
      kit.slab(wall, circle(l / 2, 9, 0.62, kit.sides(24)), 0, 0.08, dressed);
      kit.slab(
        wall,
        rect(l / 2 - 2.5, -1.5, l / 2 + 2.5, top - 0.5),
        0,
        0.3,
        rock,
      );
      if (!kit.far)
        kit.slab(
          wall,
          circle(l / 2, 8.6, 0.75, kit.sides(28)),
          0.3,
          0.38,
          dressed,
        );
    } else if (!kit.far) {
      kit.slab(
        wall,
        rect(l / 2 - 0.18, 8.1, l / 2 + 0.18, 10.1),
        0,
        0.05,
        dressed,
      );
      kit.slab(
        wall,
        rect(l / 2 - 0.55, 9.2, l / 2 + 0.55, 9.55),
        0,
        0.055,
        dressed,
      );
    }
  }
  const porch = plot(8.3, -23.5, 11.9, -20.4);
  shell(kit, porch, -0.5, 2.75, grey, undefined, [3]);
  const F = facing(11.9, -21.95, 90);
  kit.slab(
    F,
    [
      [-1.6, 2.7],
      [1.6, 2.7],
      [1.6, 2.95],
      [0, 3.65],
      [-1.6, 2.95],
    ],
    -0.1,
    0.08,
    white,
  );
  if (!kit.far) {
    door(kit, F, 0, 0.12, 1.85, 2.15, 0.02, {
      leaves: 2,
      wood: ["paint", "#d4d6d4"],
      lights: 0.48,
      panels: 1,
    });
    kit.block(F, 0, 2, -0.4, 0.12, 0, 0.5, ["paint", "#8296a0"]);
    letters(kit, F, "PRESBYTÈRE STE-CÉCILE", 0, 2.76, 0.16, 0.08, iron, {
      width: 0.8,
      weight: 0.13,
    });
    letters(kit, F, "7390", 0, 3.1, 0.15, 0.08, iron, {
      width: 0.8,
      weight: 0.13,
    });
  }
  saddle(kit, F.move(0, 0, -3.6), 1.6, 2.95, 3.65, 0, 3.75, roofing, {
    over: 0.14,
    edge: ["paint", "#dfe0dd"],
    thick: 0.1,
  });
  const shed = plot(8.9, -17.3, 15.4, -11.7);
  shell(kit, shed, -1, 3.1, grey);
  flatRoof(kit, shed, 3.2, felt, flashing, { parapet: 0.2, thick: 0.15 });
  door(kit, between(shed[1], shed[2]), 2.8, 0, 1, 2.1, 0.02, {
    leaves: 1,
    wood: ["paint", "#c8cbc9"],
    lights: 0,
    panels: 2,
  });
}

export const cecile: Site = {
  name: "Église Sainte-Cécile",
  roofs: [217],
  origin: [208.13, 773.982],
  degrees: -68.014,
  radius: 60,
  build(kit) {
    centre(kit);
    tower(kit, -1);
    tower(kit, 1);
    parvis(kit);
    nave(kit);
    transept(kit);
    apse(kit);
    rear(kit);
  },
};
