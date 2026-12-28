import type { Solids } from "./solids";

type P3 = [number, number, number];
const steel = "#9aa1a3",
  chain = "#6d7476",
  rubber = "#232628",
  cedar = "#8d6d4e";
// Post, roof, slide and panel of each maker's set.
const palettes = [
  ["#3a5f8c", "#c8402f", "#e3b32e", "#4f9a52"],
  ["#5b6468", "#5a9e3e", "#e07a26", "#3e8fb0"],
  ["#7a5236", "#2f7a57", "#2f7a57", "#d9b25a"],
  ["#8a2f3a", "#e3b32e", "#3a74ad", "#d9d6cb"],
];
const ring = (r: number, y: number, n = 20): P3[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    return [Math.cos(t) * r, y, Math.sin(t) * r];
  });

/** A plastic trough that runs down along +z from `top` and levels out at its foot. */
function chute(s: Solids, x: number, z: number, top: number, color: string) {
  const run = top * 1.45,
    rows: P3[][] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12,
      drop = t < 0.08 ? 0 : (1 - Math.cos(((t - 0.08) / 0.92) * Math.PI)) / 2;
    const y = top + (0.24 - top) * drop,
      v = z + t * (run + 0.4);
    rows.push(
      [
        [-0.3, 0.24],
        [-0.27, 0.05],
        [-0.12, 0],
        [0.12, 0],
        [0.27, 0.05],
        [0.3, 0.24],
      ].map(([u, h]) => [x + u, y + h, v] as P3),
    );
  }
  s.skin(rows, color);
  s.tube(
    rows.map((r) => r[0]),
    0.025,
    color,
  );
  s.tube(
    rows.map((r) => r[5]),
    0.025,
    color,
  );
}
function spiral(s: Solids, x: number, z: number, top: number, color: string) {
  const rows: P3[][] = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26,
      a = t * Math.PI * 1.9,
      y = top + (0.24 - top) * t;
    rows.push(
      [
        [0.35, 0.3],
        [0.4, 0.05],
        [0.65, 0],
        [0.9, 0.08],
        [0.97, 0.38],
      ].map(
        ([r, h]) =>
          [x + Math.sin(a) * r, y + h, z + 0.65 - Math.cos(a) * r] as P3,
      ),
    );
  }
  s.skin(rows, color);
  s.tube(
    rows.map((r) => r[4]),
    0.03,
    color,
  );
  s.tube(
    [
      [x, 0, z + 0.65],
      [x, top + 0.3, z + 0.65],
    ],
    0.06,
    steel,
  );
}

export const playthings: Record<string, (s: Solids, item: number[]) => void> = {
  /** Decks on posts, joined by bridges, with slides, a ladder and a net. */
  tower(s, [x, z, , size, style]) {
    const [post, roof, slide, panel] =
      palettes[(style ?? Math.abs(Math.round(x + z))) % 4];
    const decks = size > 1 ? [-3.3, 0, 3.3] : [-1.5, 1.5];
    const level = (i: number) => (i % 2 ? 1.75 : 1.2);
    decks.forEach((u, i) => {
      const h = level(i),
        a = 0.62;
      for (const p of [-a, a])
        for (const q of [-a, a]) {
          s.tube(
            [
              [u + p, 0, q],
              [u + p, 3.15, q],
            ],
            0.055,
            post,
          );
          s.ball([u + p, 3.17, q], [0.07, 0.05, 0.07], post);
        }
      s.box([u, h, 0], [1.24, 0.07, 1.24], "#4c5356");
      // The back is closed by a panel, the ends by rails.
      s.box([u, h + 0.45, -a], [1.12, 0.72, 0.035], panel);
      for (const r of [0.35, 0.62, 0.9])
        if (i === 0 || i === decks.length - 1)
          s.tube(
            [
              [u + (i ? a : -a), h + r, -a],
              [u + (i ? a : -a), h + r, a],
            ],
            0.02,
            post,
          );
      if (i !== 1 || size <= 1) {
        const eave = 0.86;
        const curve = (t: number) => 3.05 + 0.75 * Math.sin(Math.PI * t);
        const rows: P3[][] = Array.from({ length: 9 }, (_, k) => {
          const t = k / 8;
          return [-eave, eave].map(
            (w) => [u - eave + 2 * eave * t, curve(t), w] as P3,
          );
        });
        s.skin(rows, roof);
        s.tube(
          rows.map((r) => r[0]),
          0.022,
          roof,
        );
        s.tube(
          rows.map((r) => r[1]),
          0.022,
          roof,
        );
      }
      if (i % 2 === 0) chute(s, u, a, h, slide);
      else spiral(s, u, a, h, slide);
      if (i) {
        const from = decks[i - 1] + a,
          to = u - a,
          low = level(i - 1);
        for (let k = 0; k < 6; k++) {
          const t = (k + 0.5) / 6;
          s.box(
            [from + (to - from) * t, low + (h - low) * t, 0],
            [((to - from) / 6) * 0.86, 0.05, 0.9],
            "#4c5356",
          );
        }
        for (const v of [-0.5, 0.5])
          for (const r of [0.45, 0.85])
            s.tube(
              [
                [from, low + r, v],
                [to, h + r, v],
              ],
              0.02,
              post,
            );
      }
    });
    const end = decks[0] - 0.62,
      h = level(0);
    for (const v of [-0.45, 0, 0.45])
      s.tube(
        [
          [end - 0.75, 0, v],
          [end, h, v],
        ],
        0.018,
        "#b0302a",
      );
    for (const t of [0.2, 0.4, 0.6, 0.8])
      s.tube(
        [
          [end - 0.75 * (1 - t), h * t, -0.5],
          [end - 0.75 * (1 - t), h * t, 0.5],
        ],
        0.018,
        "#b0302a",
      );
    const last = decks[decks.length - 1] + 0.62,
      high = level(decks.length - 1);
    for (const v of [-0.28, 0.28])
      s.tube(
        [
          [last + 0.5, 0, v],
          [last, high + 0.8, v],
        ],
        0.025,
        post,
      );
    for (let k = 1; k < 6; k++)
      s.tube(
        [
          [last + 0.5 - k * 0.09, (k * high) / 5.4, -0.28],
          [last + 0.5 - k * 0.09, (k * high) / 5.4, 0.28],
        ],
        0.02,
        post,
      );
  },
  swings(s, [x, z, , w]) {
    const color = palettes[Math.abs(Math.round(x + z)) % 4][0],
      bays = Math.max(1, Math.round(w / 3.4)),
      top = 2.4;
    s.tube(
      [
        [-w / 2, top, 0],
        [w / 2, top, 0],
      ],
      0.05,
      color,
    );
    for (let i = 0; i <= bays; i++) {
      const u = -w / 2 + (i * w) / bays;
      for (const v of [-1, 1])
        s.tube(
          [
            [u, 0, v * 1.1],
            [u, top, 0],
          ],
          0.045,
          color,
        );
      if (i === bays) break;
      for (const k of [0.3, 0.7]) {
        const seat = u + (w / bays) * k,
          drift = Math.sin(seat * 3.1 + x) * 0.12;
        for (const e of [-0.22, 0.22])
          s.tube(
            [
              [seat + e, top, 0],
              [seat + e, 0.48, drift],
            ],
            0.008,
            chain,
          );
        if (i % 2) {
          s.box([seat, 0.52, drift], [0.36, 0.06, 0.28], rubber);
          s.box([seat, 0.68, drift - 0.14], [0.36, 0.3, 0.04], rubber);
          s.box([seat, 0.72, drift + 0.14], [0.36, 0.1, 0.04], rubber);
        } else s.box([seat, 0.47, drift], [0.46, 0.035, 0.16], rubber);
      }
    }
  },
  /** A climbing net stretched over bent tubes. */
  dome(s, [x, z]) {
    const color = palettes[Math.abs(Math.round(x - z)) % 4][1],
      r = 2,
      h = 1.75;
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3;
      s.tube(
        Array.from({ length: 11 }, (_, i) => {
          const t = (i / 10) * Math.PI;
          return [
            Math.cos(t) * r * Math.cos(a),
            Math.sin(t) * h,
            Math.cos(t) * r * Math.sin(a),
          ] as P3;
        }),
        0.035,
        color,
      );
    }
    for (const t of [0.22, 0.45, 0.68, 0.88])
      s.tube(ring(r * Math.sqrt(1 - t * t), h * t, 12), 0.014, "#2a2d2f");
    for (let k = 0; k < 6; k++) {
      const a = ((k + 0.5) * Math.PI) / 3;
      s.tube(
        [0, 0.4, 0.8, 1.2, 1.5].map(
          (t) =>
            [
              Math.cos(a) * r * Math.cos(t) * 0.94,
              Math.sin(t) * h * 0.97,
              Math.sin(a) * r * Math.cos(t) * 0.94,
            ] as P3,
        ),
        0.014,
        "#2a2d2f",
      );
    }
  },
  climber(s, item) {
    playthings.dome(s, item);
  },
  slide(s, [x]) {
    const [post, , slide] = palettes[Math.abs(Math.round(x)) % 4];
    chute(s, 0, -0.9, 1.5, slide);
    for (const u of [-0.3, 0.3]) {
      s.tube(
        [
          [u, 0, -1.75],
          [u, 1.5, -1.05],
          [u, 2.2, -1],
          [u, 2.05, -0.7],
        ],
        0.026,
        post,
      );
      s.tube(
        [
          [u, 0, -0.55],
          [u, 1.4, -0.75],
        ],
        0.03,
        post,
      );
    }
    for (let k = 1; k < 6; k++)
      s.box([0, k * 0.26, -1.75 + k * 0.125], [0.58, 0.035, 0.13], "#4c5356");
  },
  carousel(s, [x]) {
    const color = palettes[Math.abs(Math.round(x)) % 4][3];
    s.drum([0, 0.16, 0], 1.1, 0.06, "#565e61");
    s.drum([0, 0, 0], 0.12, 1, steel);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2,
        c = Math.cos(a),
        d = Math.sin(a);
      s.tube(
        [
          [c * 1.02, 0.2, d * 1.02],
          [c * 1.02, 0.95, d * 1.02],
          [c * 0.8, 1.02, d * 0.8],
          [0, 1.02, 0],
        ],
        0.025,
        color,
      );
    }
    s.tube(ring(1.1, 0.2, 24), 0.03, color);
  },
  seesaw(s, [x]) {
    const [post, roof] = palettes[Math.abs(Math.round(x)) % 4];
    s.tube(
      [
        [0, 0, -0.25],
        [0, 0.62, 0],
        [0, 0, 0.25],
      ],
      0.05,
      post,
    );
    const slope = 0.17,
      at = (u: number, h: number): P3 => [u, 0.64 + u * slope + h, 0];
    s.tube([at(-1.6, 0), at(1.6, 0)], 0.05, roof);
    for (const e of [-1, 1]) {
      s.box(at(e * 1.5, 0.08), [0.42, 0.05, 0.24], rubber, 0, slope);
      s.tube([at(e * 1.15, 0), at(e * 1.15, 0.34)], 0.018, steel);
      s.tube(
        [
          [e * 1.15, 0.98 + e * 1.15 * slope, -0.18],
          [e * 1.15, 0.98 + e * 1.15 * slope, 0.18],
        ],
        0.018,
        steel,
      );
    }
  },
  /** A small animal on a coil. */
  spring(s, [x, z]) {
    const color =
      palettes[Math.abs(Math.round(x * 3 + z)) % 4][
        (Math.abs(Math.round(z)) % 3) + 1
      ];
    s.tube(
      Array.from({ length: 25 }, (_, i) => {
        const a = (i / 24) * Math.PI * 8;
        return [Math.cos(a) * 0.1, (i / 24) * 0.38, Math.sin(a) * 0.1] as P3;
      }),
      0.013,
      "#2a2d2f",
    );
    s.drum([0, 0.38, 0], 0.13, 0.03, steel);
    for (const v of [-0.1, 0.1]) {
      s.box([0, 0.6, v], [0.62, 0.32, 0.025], color);
      s.box([0.34, 0.85, v], [0.26, 0.34, 0.025], color, 0, -0.35);
      s.ball([-0.34, 0.68, v], [0.1, 0.15, 0.015], color);
    }
    s.box([-0.06, 0.74, 0], [0.32, 0.04, 0.22], rubber);
    s.tube(
      [
        [0.24, 0.88, -0.24],
        [0.24, 0.88, 0.24],
      ],
      0.016,
      steel,
    );
  },
  panel(s, [x]) {
    const [post, roof, , panel] = palettes[Math.abs(Math.round(x)) % 4];
    for (const u of [-0.7, 0.7])
      s.tube(
        [
          [u, 0, 0],
          [u, 1.45, 0],
        ],
        0.05,
        post,
      );
    s.box([0, 0.82, 0], [1.3, 0.82, 0.04], panel);
    s.box([-0.32, 0.9, 0], [0.34, 0.34, 0.09], roof);
    for (const h of [0.65, 0.85, 1.05])
      s.drum([0.3, h, 0.03], 0.07, 0.08, roof);
  },
  /** Stumps and a beam to balance on. */
  log(s) {
    s.tube(
      [
        [-1.4, 0.32, 0],
        [1, 0.36, 0.2],
      ],
      0.13,
      cedar,
    );
    for (const [u, v] of [
      [-1.1, 0.02],
      [0.75, 0.18],
    ])
      s.box([u, 0.12, v], [0.14, 0.26, 0.34], "#7d5a3a");
    for (const [u, v, h] of [
      [1.35, 0.5, 0.3],
      [1.5, 0.95, 0.42],
      [1.1, 1.3, 0.24],
    ])
      s.drum([u, 0, v], 0.17, h, cedar);
  },
  geyser(s) {
    s.drum([0, 0, 0], 0.14, 0.025, steel);
  },
  arch(s, [x]) {
    const color = palettes[Math.abs(Math.round(x)) % 4][1];
    s.tube(
      Array.from({ length: 15 }, (_, i) => {
        const t = (i / 14) * Math.PI;
        return [0, 2.5 * Math.sin(t), 1.35 * Math.cos(t)] as P3;
      }),
      0.06,
      color,
    );
  },
  jet(s) {
    s.tube(
      [
        [0, 0, 0],
        [0, 2.4, 0],
        [0.12, 2.65, 0],
        [0.4, 2.7, 0],
        [0.62, 2.55, 0],
      ],
      0.055,
      "#2f86a8",
    );
    s.drum([0.62, 2.4, 0], 0.11, 0.12, "#e3b32e");
  },
  /** A football goal on a single bent post, whose bar stands over the goal line. */
  uprights(s) {
    const yellow = "#d9b51f",
      half = 2.82;
    s.tube(
      [
        [-1.9, 0, 0],
        [-1.9, 2.2, 0],
        [-1.6, 2.8, 0],
        [-1, 3.05, 0],
        [0, 3.05, 0],
      ],
      0.085,
      yellow,
    );
    s.tube(
      [
        [0, 3.05, -half],
        [0, 3.05, half],
      ],
      0.07,
      yellow,
    );
    for (const v of [-half, half])
      s.tube(
        [
          [0, 3.05, v],
          [0, 9.1, v],
        ],
        0.05,
        yellow,
      );
    s.box([-1.9, 0.9, 0], [0.42, 1.8, 0.42], "#27466f");
  },
};

const green = "#2f4438",
  black = "#222729",
  slat = "#8c6e52";
/** What stands in every park, each drawn once and repeated. Benches look along +z. */
export const furniture: Record<string, (s: Solids) => void> = {
  stoneBench(s) {
    for (const x of [-0.68, 0.68]) s.box([x, 0.15, 0], [0.22, 0.45, 0.44], "#999286");
    s.box([0, 0.395, 0], [1.86, 0.13, 0.52], "#c3bcad");
  },
  bollard(s) {
    s.drum([0, -0.08, 0], 0.08, 0.98, black);
    s.drum([0, 0.75, 0], 0.083, 0.055, "#e1d9b4");
    s.ball([0, 0.9, 0], [0.081, 0.032, 0.081], black);
  },
  feeder(s) {
    s.drum([0, -0.06, 0], 0.04, 1.75, black);
    s.box([0, 1.65, 0], [0.54, 0.045, 0.4], cedar);
    s.box([0, 1.83, 0], [0.29, 0.32, 0.24], "#a98b59");
    for (const side of [-1, 1]) s.box([0, 2.04, side * 0.12], [0.57, 0.045, 0.29], green, side * 0.48);
  },
  BNC(s) {
    for (let i = 0; i < 5; i++)
      s.box(
        [0, 0.44 - Math.abs(i - 2) * 0.004, -0.17 + i * 0.095],
        [1.83, 0.035, 0.08],
        slat,
      );
    for (let i = 0; i < 4; i++)
      s.box(
        [0, 0.56 + i * 0.1, -0.245 - i * 0.028],
        [1.83, 0.082, 0.032],
        slat,
        -0.27,
      );
    for (const u of [-0.74, 0, 0.74]) {
      s.tube(
        [
          [u, 0, 0.2],
          [u, 0.2, 0.14],
          [u, 0.41, 0.2],
          [u, 0.41, -0.2],
          [u, 0.62, -0.28],
          [u, 0.92, -0.37],
        ],
        0.022,
        black,
      );
      s.tube(
        [
          [u, 0, -0.34],
          [u, 0.2, -0.2],
          [u, 0.41, -0.2],
        ],
        0.022,
        black,
      );
      if (u)
        s.tube(
          [
            [u, 0.41, 0.2],
            [u, 0.64, 0.2],
            [u, 0.66, -0.28],
          ],
          0.02,
          black,
        );
    }
  },
  seat(s) {
    for (const v of [-0.13, 0, 0.13])
      s.box([0, 0.44, v], [1.8, 0.045, 0.115], slat);
    for (const u of [-0.65, 0.65])
      s.tube(
        [
          [u, 0, -0.17],
          [u, 0.41, -0.15],
          [u, 0.41, 0.15],
          [u, 0, 0.17],
        ],
        0.024,
        black,
      );
  },
  TPN(s) {
    for (let i = 0; i < 5; i++)
      s.box([0, 0.75, -0.31 + i * 0.155], [1.83, 0.04, 0.142], slat);
    for (const e of [-1, 1]) {
      for (const v of [0.6, 0.75])
        s.box([0, 0.44, e * v], [1.83, 0.04, 0.14], slat);
      s.tube(
        [
          [e * 0.62, 0.41, -0.8],
          [e * 0.62, 0.41, 0.8],
        ],
        0.026,
        green,
      );
      for (const v of [-1, 1])
        s.tube(
          [
            [e * 0.62, 0, v * 0.72],
            [e * 0.62, 0.72, v * 0.26],
          ],
          0.028,
          green,
        );
      s.tube(
        [
          [e * 0.62, 0.72, -0.34],
          [e * 0.62, 0.72, 0.34],
        ],
        0.024,
        green,
      );
    }
  },
  FAB(s) {
    s.drum([0, 0, 0], 0.15, 0.86, green);
    s.drum([0, 0.86, 0], 0.21, 0.07, "#b4bcbd");
    s.box([0, 0.8, 0.26], [0.3, 0.1, 0.3], "#b4bcbd");
    s.box([0, 0.38, 0.17], [0.16, 0.6, 0.05], "#27372f");
    s.tube(
      [
        [0, 0.92, -0.06],
        [0, 1.02, -0.04],
        [0, 1.02, 0.03],
      ],
      0.014,
      steel,
    );
  },
  SUV(s) {
    for (const u of [-1, -0.5, 0, 0.5, 1])
      s.tube(
        [
          [u, 0, -0.36],
          [u, 0.68, -0.36],
          [u, 0.8, -0.24],
          [u, 0.8, 0.24],
          [u, 0.68, 0.36],
          [u, 0, 0.36],
        ],
        0.024,
        steel,
      );
    for (const v of [-0.36, 0.36])
      s.tube(
        [
          [-1, 0.04, v],
          [1, 0.04, v],
        ],
        0.02,
        steel,
      );
  },
  POU(s) {
    s.drum([0, 0.06, 0], 0.27, 0.8, green);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      s.tube(
        [
          [Math.cos(a) * 0.285, 0.05, Math.sin(a) * 0.285],
          [Math.cos(a) * 0.285, 0.88, Math.sin(a) * 0.285],
        ],
        0.013,
        black,
      );
    }
    s.drum([0, 0.88, 0], 0.3, 0.05, black);
    s.drum([0, 0.93, 0], 0.13, 0.012, "#0c0e0f");
  },
  // A round concrete tub of flowers.
  planter(s) {
    s.drum([0, 0, 0], 0.62, 0.55, "#b9b7af");
    s.drum([0, 0.5, 0], 0.68, 0.09, "#a9a79f");
    s.drum([0, 0.58, 0], 0.58, 0.02, "#3a3029");
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4,
        r = 0.17 * Math.sqrt(i),
        h = 0.72 + 0.3 * Math.abs(Math.sin(i * 5.1)) * (1 - r);
      const at: P3 = [Math.cos(a) * r, h - 0.08, Math.sin(a) * r];
      s.ball(at, [0.2, 0.17, 0.2], ["#34491f", "#3f5726"][i % 2]);
      if (i % 3)
        s.box(
          [at[0], h + 0.07, at[2]],
          [0.09, 0.05, 0.09],
          ["#d9702a", "#8a3f8f", "#e0a92e"][i % 3],
          0.3,
          0.2,
          a,
        );
    }
  },
  // The board with a map that stands where paths enter.
  sign(s) {
    for (const u of [-0.62, 0.62])
      s.box([u, 1.02, 0], [0.08, 2.04, 0.08], black);
    s.box([0, 1.35, 0], [1.2, 1.15, 0.05], "#e4e5df");
    s.box([0, 1.82, 0.028], [1.2, 0.22, 0.012], "#2f6b4a");
    s.box([-0.12, 1.3, 0.028], [0.78, 0.68, 0.012], "#8fae7c");
    s.box([0.44, 1.3, 0.028], [0.22, 0.68, 0.012], "#b9bdb4");
  },
  lamp(s) {
    s.drum([0, 0, 0], 0.13, 0.5, black);
    s.tube(
      [
        [0, 0.5, 0],
        [0, 4.25, 0],
      ],
      0.052,
      black,
    );
    s.drum([0, 4.25, 0], 0.09, 0.1, black);
    for (const a of [0, 2.09, 4.19])
      s.tube(
        [
          [Math.cos(a) * 0.08, 4.3, Math.sin(a) * 0.08],
          [Math.cos(a) * 0.23, 4.62, Math.sin(a) * 0.23],
        ],
        0.013,
        black,
      );
    s.drum([0, 4.35, 0], 0.12, 0.26, "#dcdccb");
    s.drum([0, 4.62, 0], 0.32, 0.06, black);
    s.drum([0, 4.68, 0], 0.13, 0.05, black);
  },
  pingpong(s) {
    s.box([0, 0.73, 0], [2.74, 0.07, 1.525], "#41705c");
    s.box([0, 0.768, 0], [2.74, 0.004, 0.02], "#e2e4de");
    for (const v of [-0.75, 0.75])
      s.box([0, 0.768, v], [2.74, 0.004, 0.025], "#e2e4de");
    for (const u of [-1.36, 1.36])
      s.box([u, 0.768, 0], [0.025, 0.004, 1.525], "#e2e4de");
    s.box([0, 0.84, 0], [0.02, 0.15, 1.7], steel);
    for (const u of [-0.8, 0.8])
      s.box([u, 0.35, 0], [0.22, 0.7, 0.9], "#a5a6a0");
  },
};

/** The same things as they look from far away, where slats and rods run together. */
export const distant: Record<string, (s: Solids) => void> = {
  BNC(s) {
    s.box([0, 0.44, 0.02], [1.83, 0.035, 0.46], slat);
    s.box([0, 0.71, -0.29], [1.83, 0.38, 0.032], slat, -0.27);
    for (const u of [-0.74, 0.74])
      for (const v of [-0.25, 0.18])
        s.box([u, 0.21, v], [0.05, 0.42, 0.05], black);
  },
  planter(s) {
    s.drum([0, 0, 0], 0.65, 0.58, "#b9b7af");
    s.ball([0, 0.62, 0], [0.6, 0.35, 0.6], "#4d5a2a");
  },
  POU(s) {
    s.tube(
      [
        [0, 0.05, 0],
        [0, 0.9, 0],
      ],
      0.29,
      "#28332f",
    );
    s.drum([0, 0.88, 0], 0.3, 0.05, black);
  },
  lamp(s) {
    s.tube(
      [
        [0, 0, 0],
        [0, 0.5, 0],
      ],
      0.13,
      black,
    );
    s.tube(
      [
        [0, 0.5, 0],
        [0, 4.35, 0],
      ],
      0.052,
      black,
    );
    s.tube(
      [
        [0, 4.35, 0],
        [0, 4.61, 0],
      ],
      0.12,
      "#dcdccb",
    );
    s.drum([0, 4.62, 0], 0.32, 0.08, black);
  },
};

/** A raised bed and what grows in it: tomatoes on stakes, rows of greens or flowers. */
export function plot(s: Solids, crop: number, phone: boolean, far = false) {
  const [w, d] = [3.2, 1.24],
    wood = ["#7d6750", "#8a7a66", "#6e6054"][crop];
  if (far) {
    s.box([0, 0.13, 0], [w, 0.28, d], wood);
    // Soil and the lowest leaves in one colour.
    const mixed = ["#3f3f28", "#46552a", "#424b2a"][crop];
    s.box([0, 0.2, 0], [w - 0.1, 0.16, d - 0.1], mixed);
  } else {
    for (const v of [-d / 2, d / 2]) s.box([0, 0.13, v], [w, 0.28, 0.05], wood);
    for (const u of [-w / 2, w / 2]) s.box([u, 0.13, 0], [0.05, 0.28, d], wood);
    s.box([0, 0.2, 0], [w - 0.06, 0.02, d - 0.06], "#3a3029");
  }
  const rows = crop === 0 ? 2 : 3,
    each = crop === 0 ? 5 : phone ? 5 : 8;
  let seed = crop * 77 + 3;
  const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < each; i++)
    for (let j = 0; j < rows; j++) {
      const u = ((i + 0.5) / each - 0.5) * (w - 0.3) + (dice() - 0.5) * 0.1,
        v = ((j + 0.5) / rows - 0.5) * (d - 0.2),
        tall =
          (crop === 0 ? 0.95 : crop === 1 ? 0.24 : 0.42) *
          (0.75 + dice() * 0.5),
        wide = (crop === 0 ? 0.2 : 0.17) * (far ? 1.55 : 1);
      const leaf = ["#4c6a2b", "#6d8f3a", "#55762f"][crop];
      if (crop === 0 && !far)
        s.tube(
          [
            [u, 0.2, v],
            [u, 1.35, v],
          ],
          0.012,
          "#b09468",
        );
      const leaves = far ? 2 : phone ? 4 : 6;
      for (let k = 0; k < leaves; k++) {
        const a = k * 2.4 + dice(),
          c = Math.cos(a),
          q = Math.sin(a),
          h =
            0.2 +
            tall * (crop === 0 ? (k + 0.6) / leaves : 0.35 + dice() * 0.4);
        const r = wide * (0.7 + dice() * 0.6);
        s.skin(
          [
            [
              [u, h, v],
              [u, h, v],
            ],
            [
              [
                u + (c - q * 0.55) * r * 0.6,
                h + r * 0.55,
                v + (q + c * 0.55) * r * 0.6,
              ],
              [
                u + (c + q * 0.55) * r * 0.6,
                h + r * 0.55,
                v + (q - c * 0.55) * r * 0.6,
              ],
            ],
            [
              [u + c * r * 1.25, h + r * 0.25, v + q * r * 1.25],
              [u + c * r * 1.25, h + r * 0.25, v + q * r * 1.25],
            ],
          ],
          leaf,
        );
      }
      if (crop === 2 && j !== 1) {
        const petal = ["#c9476a", "#e0a92e", "#ded9cf"][(i + j) % 3],
          top = 0.2 + tall * 1.15;
        if (far)
          s.skin(
            [-0.06, 0.06].map((a) => [
              [u + a, top, v - 0.06],
              [u + a, top, v + 0.06],
            ]),
            petal,
          );
        else s.box([u, top, v], [0.1, 0.07, 0.1], petal);
      }
      if (crop === 0 && i % 2 && !far)
        s.box(
          [u + 0.1, 0.55, v + 0.08],
          [0.07, 0.07, 0.07],
          "#b83a26",
          0.6,
          0.6,
        );
    }
}
