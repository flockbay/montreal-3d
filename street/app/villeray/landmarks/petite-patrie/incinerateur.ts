import { facade, strip } from "../frontage.ts";
import type { Site } from "../index.ts";
import { arch, facing, reach, rect, type Finish, type Frame, type Kit, type Opening, type P2, type P3 } from "../kit.ts";
import { box, chamfered, handrail, plot, row, tiers, vent } from "../parts.ts";

const panel: Finish = ["limestone", "#877e70"];
const ribbed: Finish = ["boards", "#787064"];
const beam: Finish = ["limestone", "#8b8478"];
const cube: Finish = ["limestone", "#8e8472"];
const joint: Finish = ["dark", "#4b4640"];
const shade: Finish = ["dark", "#24221f"];
const plywood: Finish = ["boards", "#614234"];
const roofing: Finish = ["gravel", "#7a7770"];
const flashing: Finish = ["metal", "#3d4644"];
const cladding: Finish = ["metal", "#a9adab"];
const orange: Finish = ["metal", "#b2492b"];
const iron: Finish = ["metal", "#4a433c"];
const glass: Finish = ["glass", "#2b3436"];
const deck: Finish = ["gravel", "#7f7a70"];

const mixed = (a: string, b: string, t: number) =>
  "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");

/** Thin lines between the slabs of a wall: at the heights and at the places given. */
function joints(kit: Kit, wall: Frame, [a0, b0, a1, b1]: number[], across: number[], up: number[], d = 0.012, w = 0.05) {
  if (kit.far) return;
  for (const y of across) kit.panel(wall, rect(a0, y - w / 2, a1, y + w / 2), joint, d);
  for (const a of up) kit.panel(wall, rect(a - w / 2, b0, a + w / 2, b1), joint, d + 0.004);
}
const every = (from: number, to: number, step: number) => {
  const n = Math.round((to - from) / step);
  return Array.from({ length: n - 1 }, (_, i) => from + ((to - from) * (i + 1)) / n);
};
const flat = (kit: Kit, u0: number, v0: number, u1: number, v1: number, y: number, f: Finish) =>
  kit.face(plot(u0, v0, u1, v1).map(([u, v]): P3 => [u, y, v]), f);
const under = (kit: Kit, u0: number, v0: number, u1: number, v1: number, y: number, f: Finish) =>
  kit.face(plot(u0, v0, u1, v1).reverse().map(([u, v]): P3 => [u, y, v]), f);

// The hall where the trucks tipped their load: its front, its two ends, its foot and its roof.
const [L, R, F, M] = [-34.3, 28.1, 40, 15.6];
const foot = -2.2,
  street = 1.05,
  hall = 19.3;
/** How far the lower wall of the hall stands back under the storey above. */
const back = 2.2;

function tippingHall(kit: Kit) {
  const front = facing(0, F),
    low = facing(0, F - back);
  const y = (h: number) => street + h;
  // The blind storey of tall slabs hangs in front of the wall below.
  const [sill, head] = [y(9.2), y(16.7)];
  kit.panel(front, rect(L, sill, R, head), panel);
  joints(kit, front, [L, sill, R, head], [], every(L, R, 2.97), 0.012, 0.06);
  under(kit, L, F - back, R, F, sill, joint);
  // The recess below the roof, with the ends of its beams.
  const deep = facing(0, F - 0.9);
  kit.panel(deep, rect(L, head, R, hall - 0.28), joint);
  flat(kit, L, F - 0.9, R, F, head, panel);
  if (!kit.far) row(L, R, 1.485, (a) => kit.block(deep, a, 0.26, head, hall - 0.28, 0, 1.15, beam, 0), true);
  kit.slab(front, rect(L - 0.2, hall - 0.28, R + 0.2, hall), -1, 0.35, flashing, { bevel: 0, back: true });
  // The lower wall: a plinth, a slit, ribbed slabs between posts and a row of boarded windows.
  kit.panel(low, rect(L, foot, R, y(0.9)), beam);
  kit.panel(low, rect(L, y(0.9), R, y(1.4)), plywood, -0.12);
  kit.panel(low, rect(L, y(1.4), R, y(6.9)), ribbed);
  kit.panel(low, rect(L, y(6.9), R, y(8.6)), plywood, -0.12);
  kit.panel(low, rect(L, y(8.6), R, sill), beam);
  if (kit.far) return;
  const bay = (R - L - 0.7) / 10;
  for (let i = 0; i <= 10; i++) {
    const a = L + 0.35 + i * bay;
    kit.block(low, a, 0.6, foot, y(7.6), -0.15, 0.32, beam, 0.02);
    // The cantilevered beam that carries the storey above.
    kit.slab(low, rect(a - 0.36, y(7.5), a + 0.36, sill), -0.15, back + 0.25, beam, { bevel: 0.02 });
    under(kit, a - 0.36, F - back - 0.15, a + 0.36, F + 0.25, y(7.5), beam);
    if (i < 10 && kit.fine) joints(kit, low, [a + 0.3, y(6.9), a + bay - 0.3, y(8.6)], [], [a + bay / 3, a + (bay * 2) / 3], -0.1, 0.05);
  }
}

/** Six upright blades of concrete on the lawn, held together by steel tubes. Two of them reach the ground. */
function blades(kit: Kit) {
  const wall = facing(14.4, F + 3.4);
  [-3.1, -2.05, -1, 1, 2.05, 3.1].forEach((a, i) => {
    const tall = i === 1 || i === 4;
    kit.slab(wall, rect(a - 0.17, tall ? foot : street + 6.6, a + 0.17, street + 11.4), -0.75, 0.75, beam, { bevel: 0.02, back: true });
    if (!tall) under(kit, 14.4 + a - 0.17, F + 2.65, 14.4 + a + 0.17, F + 4.15, street + 6.6, beam);
    flat(kit, 14.4 + a - 0.17, F + 2.65, 14.4 + a + 0.17, F + 4.15, street + 11.4, beam);
  });
  for (const h of [7.4, 9.6, 10.7]) kit.tube([wall.at(-3.3, street + h), wall.at(3.3, street + h)], 0.07, cladding, 8);
}

function hallEnds(kit: Kit) {
  // The end towards the yard, with its gate at the head of the ramp.
  const north = facing(L, 0, 270),
    south = facing(R, 0, 90);
  const slats = (wall: Frame, a: number, w: number, y0: number, h: number, n: number) => {
    if (!kit.far) row(a - w / 2, a + w / 2, w / n, (x) => kit.block(wall, x, 0.28, y0, y0 + h, -0.1, 0.55, beam, 0.02));
  };
  const plain = (a: number, y: number, w: number, h: number, f: Finish, depth = 0.5): Opening => ({ loop: rect(a - w / 2, y, a + w / 2, y + h), glass: f, frame: f, depth, frameWidth: 0.02 });
  // Above the lower storey the wall is as deep as the hall, below it stops at the wall that stands back.
  const outline = (s: number): P2[] => [[s * M, foot], [s * (F - back), foot], [s * (F - back), street + 9.2], [s * F, street + 9.2], [s * F, hall - 0.28], [s * M, hall - 0.28]];
  facade(kit, north, outline(1), ribbed, [
    plain(32.4, ramp, 9.4, 5, orange, 0.9),
    plain(21.5, street - 0.2, 3.2, 8, shade, 1.4),
    plain(25.6, street - 0.2, 2.6, 8, shade, 1.4),
    plain(18, street - 0.2, 3.6, 2.7, plywood, 0.25),
  ]);
  slats(north, 38.2, 2, ramp + 1.2, 3.4, 4);
  facade(kit, south, outline(-1), ribbed, [
    plain(-25.8, 12.2, 2.4, 2.2, shade, 0.4),
    plain(-31.4, foot + 1.9, 8.2, 4.3, shade, 0.7),
    plain(-24.8, street + 3.6, 0.6, 5.6, shade, 0.5),
  ]);
  slats(south, -18.6, 3, street + 1.4, 3.6, 4);
  if (!kit.far) {
    // The hood of the control window that sticks out of the wall.
    for (const [a, w, b, h] of [[-25.8, 3, 14.4, 0.35], [-25.8, 3, 11.85, 0.35], [-27.15, 0.3, 12.2, 2.2], [-24.45, 0.3, 12.2, 2.2]]) {
      kit.block(south, a, w, b, b + h, 0, 0.7, beam, 0.02);
      if (w > 1) flat(kit, R, -a - w / 2, R + 0.7, -a + w / 2, b + h, beam);
    }
    for (let i = 1; i < 6; i++) strip(kit, south, -27, 12.2 + i * 0.37, -24.6, 12.28 + i * 0.37, -0.1, iron, -0.2);
    // The leaves of the gate.
    for (let i = 1; i < 7; i++) strip(kit, north, 27.7, ramp + i * 0.7, 37.1, ramp + 0.08 + i * 0.7, -0.8, iron, -0.9);
  }
  for (const [wall, s] of [[north, 1], [south, -1]] as const) {
    const [a0, a1] = [Math.min(s * M, s * F), Math.max(s * M, s * F)];
    strip(kit, wall, a0, hall - 0.95, a1, hall - 0.28, 0.12, beam);
    kit.slab(wall, rect(a0, hall - 0.28, a1, hall), -1, 0.2, flashing, { bevel: 0 });
  }
  flat(kit, L - 0.2, M, R + 0.2, F + 0.35, hall, roofing);
}

// The blind box over the pit where the cranes ran.
const [cl, cr, cb, cf] = [-37.2, 35.2, -2.7, M];
const crown = 27.8;
function pitBox(kit: Kit) {
  const plan = plot(cl, cb, cr, cf);
  // Both ends hang over the yard. Below them the wall stands back.
  const south = facing(cr, 0, 90),
    north = facing(cl, 0, 270),
    front = facing(0, cf),
    rear = facing(0, cb, 180);
  const [lowSouth, lowNorth] = [9.6, 8.4];
  const inSouth = R,
    inNorth = -33.7;
  facade(kit, south, rect(-cf, lowSouth, -cb, crown), cube);
  facade(kit, north, rect(cb, lowNorth, cf, crown), cube);
  kit.panel(front, [[cl, lowNorth], [L, lowNorth], [L, hall - 0.4], [R, hall - 0.4], [R, lowSouth], [cr, lowSouth], [cr, crown], [cl, crown]], cube);
  kit.panel(rear, [[-cr, lowSouth], [-inSouth, lowSouth], [-inSouth, foot], [-inNorth, foot], [-inNorth, lowNorth], [-cl, lowNorth], [-cl, crown], [-cr, crown]], cube);
  under(kit, inSouth, cb, cr, cf, lowSouth, joint);
  under(kit, cl, cb, inNorth, cf, lowNorth, joint);
  const fins = (wall: Frame, a: number, w: number, y: number, h: number, n: number) => {
    if (kit.far) return;
    kit.panel(wall, rect(a - w / 2, y, a + w / 2, y + h), shade, 0.01);
    row(a - w / 2, a + w / 2, w / n, (x) => kit.block(wall, x, 0.3, y - 0.2, y + h + 0.2, 0, 0.5, beam, 0.02));
  };
  const lower = [facing(inSouth, 0, 90), facing(inNorth, 0, 270)];
  kit.panel(lower[0], rect(-cf, foot, -cb, lowSouth), ribbed);
  kit.panel(lower[1], rect(cb, foot, cf, lowNorth), ribbed);
  fins(lower[1], 3.4, 10.4, street + 0.8, 5, 8);
  for (const v of [cb + 1, cf - 1.2]) if (!kit.far) box(kit, [cr - 1, foot, v], [0.8, lowSouth - foot, 0.8], beam);
  if (kit.fine) {
    // Courses of long slabs, each half a slab further than the last.
    const courses = (wall: Frame, a0: number, a1: number, y0: number, y1: number) => {
      const n = Math.round((y1 - y0) / 1.42);
      for (let i = 0; i < n; i++) {
        const [b, t] = [y0 + ((y1 - y0) * i) / n, y0 + ((y1 - y0) * (i + 1)) / n];
        if (i) kit.panel(wall, rect(a0, b - 0.03, a1, b + 0.03), joint, 0.012);
        for (let a = a0 + (i % 2 ? 1.5 : 3); a < a1 - 0.5; a += 3) kit.panel(wall, rect(a - 0.012, b + 0.03, a + 0.012, t - 0.03), joint, 0.012);
      }
    };
    courses(south, -cf, -cb, lowSouth, crown);
    courses(north, cb, cf, lowNorth, crown);
    courses(front, cl, cr, hall + 0.05, crown);
    courses(rear, -cr, -R - 0.1, lowSouth, crown);
    courses(rear, 23.6, -cl, lowNorth, crown);
  } else
    joints(kit, south, [-cf, lowSouth, -cb, crown], every(lowSouth, crown, 2.8), []);
  kit.course(plan, crown, [[0, 0], [0.04, 0], [0.04, 0.12], [-0.4, 0.12], [-0.4, -0.35]], flashing, { closed: true });
  flat(kit, cl + 0.4, cb + 0.4, cr - 0.4, cf - 0.4, crown - 0.35, roofing);
  // Four rows of panes over the pit.
  for (const u of [-21.5, -8.8, 3.9, 16.6]) {
    box(kit, [u, crown - 0.4, 7.2], [2.4, 0.9, 12.4], flashing, { bevel: 0, top: glass });
    if (kit.fine) row(1.2, 13.2, 1.03, (v) => kit.block(facing(u, v), 0, 2.4, crown + 0.5, crown + 0.56, -0.05, 0.05, cladding, 0), true);
  }
  for (const u of [28.6, 30, 31.4]) if (!kit.far) kit.tube([[u, crown - 0.4, 14], [u, crown + 6, 14]], 0.05, cladding, 6);
}

// The boiler house, in two widths, with the house of the machines above its front.
const boiler = 27.6;
const house: P2[] = [[-23.5, cb], [29.7, cb], [29.7, -31.4], [27.6, -31.4], [27.6, -42], [-21.4, -42], [-21.4, -31.4], [-23.5, -31.4]];
function boilerHouse(kit: Kit) {
  const pane = (a: number, y: number, w: number, h: number, f: Finish = shade, depth = 0.35): Opening => ({ loop: rect(a - w / 2, y, a + w / 2, y + h), glass: f, frame: f, frameWidth: 0.02, depth });
  const gallery = 4.2;
  const tier = [10.6, 19.2];
  const walls: [Frame, number, number, Opening[], number[]][] = [
    [facing(29.7, 0, 90), -cb, 31.4, [], every(-cb, 31.4, 4.8)],
    [facing(0, -31.4, 180), -29.7, -27.6, [], []],
    [facing(27.6, 0, 90), 31.4, 42, [pane(39.2, 3.2, 1.2, 2.2)], [34.9, 38.4]],
    [
      facing(0, -42, 180),
      -27.6,
      21.4,
      [
        ...[-25.6, -23.4, -17.6, -4.6, -1.6, 1.6, 12.4, 14.8, 18.4].map((a) => pane(a, 7.2, 1, 2.2)),
        ...[-22.2, -11.2, -0.2, 14].map((a, i) => pane(a, foot + 0.4, i === 3 ? 13 : 9.6, gallery - foot - 0.4, shade, 2.4)),
      ],
      every(-27.6, 21.4, 3.5),
    ],
    [facing(-21.4, 0, 270), -42, -31.4, [pane(-36.5, 13.6, 2.6, 9)], [-39, -34]],
    [facing(0, -31.4, 180), 21.4, 23.5, [], []],
    [facing(-23.5, 0, 270), -31.4, cb, [pane(-28, 13.6, 2.6, 9), pane(-21.4, 13.6, 2.6, 9), pane(-14.6, 13.6, 2.6, 9), pane(-25, foot + 1, 5, 5.4, shade, 1)], every(-31.4, cb, 4.8)],
  ];
  // The frames at the right give their places from the front to the rear.
  for (const [wall, a0, a1, openings, ups] of walls) {
    facade(kit, wall, rect(a0, foot, a1, boiler), panel, openings);
    if (a1 - a0 > 3) joints(kit, wall, [a0, gallery, a1, boiler], [gallery + 0.6, ...tier, 24.6], ups.filter((a) => !openings.some(({ loop }) => loop[1][0] < a && loop[2][0] > a && loop[2][1] > 12)), 0.014, 0.07);
  }
  // The front of the wide part shows below the box that hangs over the yard.
  kit.panel(facing(0, cb), rect(R, foot, 29.7, 9.6), panel);
  // A dark slot from top to bottom where the wide part ends, and pale edges at the rear corners.
  if (!kit.far) {
    strip(kit, facing(29.7, 0, 90), 30.7, foot, 31.4, boiler - 0.5, 0.03, shade);
    for (const u of [-21.4, 27.6]) box(kit, [u, foot, -42], [0.5, boiler - foot, 0.5], beam);
    strip(kit, facing(0, -42, 180), -27.4, gallery - 0.1, 21.2, gallery + 0.6, 0.25, beam);
  }
  kit.course(house, boiler, [[0, 0], [0.05, 0], [0.05, 0.15], [-0.4, 0.15], [-0.4, -0.3]], beam, { closed: true });
  kit.face(house.map(([u, v]): P3 => [u, boiler - 0.05, v]), roofing);
  if (!kit.far) handrail(kit, [[27.2, boiler + 0.1, -13], [27.2, boiler + 0.1, -41.6], [-21, boiler + 0.1, -41.6], [-21, boiler + 0.1, -13]], 1, cladding, { every: 2.4, r: 0.03, bars: 0 });
}

function roofHouse(kit: Kit) {
  const [u0, v0, u1, v1, top] = [-22.6, -12.4, 28.8, -3.1, 32.2];
  tiers(kit, [{ y: boiler - 0.1, plan: plot(u0, v0, u1, v1) }, { y: top, plan: plot(u0, v0, u1, v1) }], cube, { lid: false });
  kit.course(plot(u0, v0, u1, v1), top, [[0, 0], [0.05, 0], [0.05, 0.14], [-0.35, 0.14], [-0.35, -0.25]], flashing, { closed: true });
  flat(kit, u0 + 0.35, v0 + 0.35, u1 - 0.35, v1 - 0.35, top - 0.25, roofing);
  for (const u of [-17, -4, 9, 21]) vent(kit, u, top - 0.3, -8, iron, 1.6, 0.35);
  // A screen of metal sheets that leans in at the top hides the fans behind it.
  const [mu, mv, mw, md] = [3.1, -26.6, 45.6, 27.6];
  const ring = chamfered(mu, mv, mw, md, 3.2);
  const y = boiler + 0.1,
    [side, rise, lean] = [2.5, 4.9, 1.9];
  kit.course(ring, y, [[0, 0], [0, side], [-lean, rise], [-lean - 1.6, rise], [-lean - 1.6, 0]], cladding, { closed: true });
  if (!kit.far)
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length],
        l = reach(p, q),
        n = Math.max(1, Math.round(l / 1.25));
      const [x, z] = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
      for (let k = i % 2 ? 0 : 1; k < n; k++) {
        const at = (h: number, inward: number): P3 => {
          const s = (l * k) / n;
          return [p[0] + x * s + z * -1 * (0.02 - inward), y + h, p[1] + z * s + x * (0.02 - inward)];
        };
        // Every seventh seam is a gap between two screens.
        const r = k % 7 === 3 ? 0.11 : 0.03;
        if (kit.fine || r > 0.1) kit.tube([at(0, 0), at(side, 0), at(rise, lean)], r, r > 0.1 ? iron : cladding, 4);
      }
    });
  for (const [u, v, w, d, h, f] of [
    [-10, -22, 8, 3.4, 3.4, iron], [7, -20.6, 9, 3, 3.8, cladding], [-4, -30, 3.4, 8, 3, cladding], [12.6, -31, 3.4, 7, 3.6, iron], [18.4, -24, 4, 6, 2.6, cladding], [-13, -32, 4, 4, 2.8, cladding],
  ] as [number, number, number, number, number, Finish][]) {
    box(kit, [u, boiler - 0.1, v], [w, h, d], f, { bevel: 0.03 });
    if (kit.fine) row(-w / 2 + 0.3, w / 2 - 0.3, 0.7, (a) => kit.block(facing(u + a, v), 0, 0.12, boiler + h - 0.1, boiler + h + 0.02, -d / 2 + 0.2, d / 2 - 0.2, cladding, 0));
  }
}

/** Two flues of poured concrete, eighty metres from the ground to the rim. The smoke has stained their upper third. */
const rim = 78.8,
  thick = (y: number) => 3.35 - (1.25 * (y - foot)) / (rim - foot);
function chimney(kit: Kit, u: number, v: number, ladder: number, seed: number) {
  const n = kit.sides(kit.fine ? 44 : 32);
  const pour = kit.fine ? 1.9 : kit.far ? 8 : 5.4;
  const count = Math.round((rim - foot) / pour);
  for (let i = 0; i < count; i++) {
    const [a, b] = [foot + ((rim - foot) * i) / count, foot + ((rim - foot) * (i + 1)) / count];
    const h = (a + b) / 2,
      stain = Math.max(0, Math.min(1, (h - 34) / 44)),
      wave = 0.5 + 0.5 * Math.sin(i * 2.4 + seed);
    const dye = mixed(mixed("#aba595", "#7a5a3a", stain), "#5f3c22", stain * 0.3 + (h > 75 ? 0.4 : 0) + (kit.far ? 0 : 0.1 * wave));
    kit.lathe([u, 0, v], [[thick(a), a], [thick(b), b]], n, ["limestone", dye]);
    if (kit.fine && i) kit.lathe([u, 0, v], [[thick(a) + 0.012, a - 0.025], [thick(a) + 0.012, a + 0.025]], n, ["limestone", mixed(dye, "#4a4036", 0.35)]);
  }
  const top = thick(rim);
  kit.lathe([u, rim, v], [[top, 0], [top - 0.3, 0], [top - 0.3, -2.5]], n, iron);
  kit.lathe([u, rim - 2.5, v], [[top - 0.3, 0], [0, 0.02]], n, shade);
  const at = (degrees: number, r: number, y: number): P3 => {
    const t = (degrees * Math.PI) / 180;
    return [u + r * Math.sin(t), y, v + r * Math.cos(t)];
  };
  // The two walkways around the flue.
  for (const y of [43.4, 75.9]) {
    const r = thick(y);
    kit.lathe([u, y, v], [[r - 0.05, -0.5], [r + 0.75, -0.16], [r + 0.8, 0], [r - 0.05, 0]], n, iron, { soft: false });
    if (kit.far) continue;
    const posts = kit.fine ? 20 : 10;
    for (const h of kit.fine ? [0.55, 1.1] : [1.1]) kit.tube(Array.from({ length: posts * 2 + 1 }, (_, i) => at((180 * i) / posts, r + 0.74, y + h)), 0.035, iron, 5);
    for (let i = 0; i < posts; i++) kit.tube([at((360 * i) / posts, r + 0.74, y), at((360 * i) / posts, r + 0.74, y + 1.1)], 0.03, iron, 4);
  }
  if (kit.far) return;
  // The caged ladder and its landings.
  const side = (way: number, y: number, out: number): P3 => {
    const p = at(ladder, thick(y) + out, y),
      t = (ladder * Math.PI) / 180;
    return [p[0] + Math.cos(t) * way, y, p[2] - Math.sin(t) * way];
  };
  for (const s of [-0.25, 0.25]) kit.tube([side(s, 3, 0.25), side(s, 77.6, 0.25)], 0.035, iron, 4);
  if (kit.fine) {
    for (let y = 3.4; y < 77; y += 0.45) kit.tube([side(-0.25, y, 0.25), side(0.25, y, 0.25)], 0.018, iron, 3);
    for (let y = 5; y < 77; y += 1.6) kit.tube([side(-0.32, y, 0.1), side(-0.4, y, 0.6), side(0, y, 0.95), side(0.4, y, 0.6), side(0.32, y, 0.1)], 0.025, iron, 4);
    for (const s of [-0.38, 0, 0.38]) kit.tube([side(s, 5, s ? 0.62 : 0.95), side(s, 76, s ? 0.62 : 0.95)], 0.022, iron, 4);
  }
  for (const y of [14, 24, 34, 54, 64]) {
    const wall = facing(...([side(0.75, y, 0)[0], side(0.75, y, 0)[2]] as P2), ladder);
    kit.slab(wall, rect(-0.45, y - 0.12, 0.45, y), -0.5, 1, iron, { bevel: 0 });
    kit.face([wall.at(-0.45, y, 1), wall.at(0.45, y, 1), wall.at(0.45, y, -0.5), wall.at(-0.45, y, -0.5)], iron);
    kit.tube([wall.at(-0.45, y, 0.98), wall.at(-0.45, y + 1, 0.98), wall.at(0.45, y + 1, 0.98), wall.at(0.45, y, 0.98)], 0.03, iron, 4);
  }
  for (const t of [40, 160, 280]) kit.tube([at(t, top - 0.1, rim - 0.5), at(t, top - 0.1, rim + 1.6)], 0.03, iron, 4);
}

/** The height of the floor behind the gate of the hall, where the ramp arrives. */
const ramp = 10;
// The middle of the ramp from the gate, once around the yard and down.
const loop: P2[] = [[-34.3, 32.4], [-46, 29.6], [-56, 26.6], [-64, 24.6], [-72, 21.8], [-80, 17.6], [-87, 12], [-92.6, 5], [-96.6, -3], [-98.4, -11], [-97.6, -19], [-94, -26], [-88.6, -31.4], [-82, -34.5], [-75, -34.9], [-68.6, -32.6], [-63.4, -27.8], [-60, -21], [-57.8, -13], [-56.8, -4], [-56.4, 5]];
function truckRamp(kit: Kit) {
  // A smooth line through the points, one point about every so many metres.
  const line: P2[] = [];
  const parts = kit.fine ? 5 : kit.far ? 1 : 2;
  loop.slice(1).forEach((q, i) => {
    const p = loop[i],
      o = loop[Math.max(0, i - 1)],
      s = loop[Math.min(loop.length - 1, i + 2)];
    for (let k = i ? 1 : 0; k <= parts; k++) {
      const t = k / parts;
      line.push([0, 1].map((x) => 0.5 * (2 * p[x] + (q[x] - o[x]) * t + (2 * o[x] - 5 * p[x] + 4 * q[x] - s[x]) * t * t + (3 * p[x] - o[x] - 3 * q[x] + s[x]) * t * t * t)) as P2);
    }
  });
  const run = [0];
  line.slice(1).forEach((q, i) => run.push(run[i] + reach(line[i], q)));
  const whole = run[run.length - 1];
  const end = kit.ground(...line[line.length - 1]) + 0.1;
  const high = (i: number) => {
    const t = run[i] / whole;
    return ramp + (end - ramp) * (t < 0.06 ? 0 : (t - 0.06) / 0.94);
  };
  const half = 4.5;
  const across = (i: number, side: number, y: number): P3 => {
    const a = line[Math.max(0, i - 1)],
      b = line[Math.min(line.length - 1, i + 1)],
      l = reach(a, b);
    return [line[i][0] + ((b[1] - a[1]) / l) * side, high(i) + y, line[i][1] - ((b[0] - a[0]) / l) * side];
  };
  /** One lengthwise face between two points of the cross-section. */
  const skin = (p: P2, q: P2, f: Finish) => {
    for (let i = 0; i + 1 < line.length; i++) kit.face([across(i, ...p), across(i, ...q), across(i + 1, ...q), across(i + 1, ...p)], f);
  };
  skin([-half, 0], [half, 0], deck);
  const body: P2[] = [[-half, 0], [-half, -0.55], [-half + 1.6, -1.2], [half - 1.6, -1.2], [half, -0.55], [half, 0]];
  body.slice(1).forEach((q, i) => skin(q, body[i], beam));
  // On either side a curb, and a beam above it on short posts.
  for (const s of [-1, 1]) {
    const bar = (y0: number, y1: number) => {
      const ring: P2[] = [[half, y0], [half, y1], [half - 0.3, y1], [half - 0.3, y0]];
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % 4];
        if (s > 0) skin([q[0], q[1]], [p[0], p[1]], beam);
        else skin([-p[0], p[1]], [-q[0], q[1]], beam);
      });
    };
    if (kit.far) {
      bar(0.02, 0.95);
      continue;
    }
    bar(0.02, 0.3);
    bar(0.62, 0.98);
    let next = 0;
    line.forEach((_, i) => {
      if (run[i] < next || i + 1 === line.length) return;
      next = run[i] + 2.6;
      const p = across(i, s * (half - 0.15), 0.3),
        q = across(i + 1, s * (half - 0.15), 0.3);
      box(kit, p, [0.24, 0.32, 0.4], beam, { turn: (Math.atan2(q[0] - p[0], q[2] - p[2]) * 180) / Math.PI, bevel: 0 });
    });
  }
  // Pillars with a head that spreads under the deck, as long as there is room below it.
  let next = 13;
  line.forEach((p, i) => {
    if (run[i] < next || i + 1 === line.length) return;
    next = run[i] + 17;
    const top = high(i) - 1.15,
      ground = kit.ground(...p);
    if (top - ground < 1.2) return;
    const q = line[i + 1];
    const wall = facing(p[0], p[1], (Math.atan2(q[0] - p[0], q[1] - p[1]) * 180) / Math.PI);
    const head: P2[] = [[-1.1, ground - 1], [1.1, ground - 1], [1.1, top - 1.1], [3, top - 0.35], [3, top], [-3, top], [-3, top - 0.35], [-1.1, top - 1.1]];
    kit.slab(wall, head, -0.55, 0.55, beam, { bevel: 0.03, back: true });
  });
  // Walls hold the earth where the ramp meets the yard.
  const from = line.findIndex((p, i) => high(i) - 1.2 < kit.ground(...p) + 1.3);
  for (const s of [-1, 1])
    for (let i = from; i + 1 < line.length; i++) {
      const low = (k: number): P3 => [across(k, s * (half - 0.05), 0)[0], kit.ground(...line[k]) - 1, across(k, s * (half - 0.05), 0)[2]];
      const face = [low(i), low(i + 1), across(i + 1, s * (half - 0.05), -0.1), across(i, s * (half - 0.05), -0.1)];
      kit.face(s > 0 ? face : face.reverse(), panel);
    }
  const closing = [across(from, -half, -0.3), across(from, half, -0.3)].map(([u, , v]): P2 => [u, v]);
  const lift = high(from) - 0.4;
  kit.face([[closing[1][0], kit.ground(...closing[1]) - 1, closing[1][1]], [closing[0][0], kit.ground(...closing[0]) - 1, closing[0][1]], [closing[0][0], lift, closing[0][1]], [closing[1][0], lift, closing[1][1]]], panel);
}

/** The low store behind the ramp under a metal roof, and the link to the boiler house. */
function store(kit: Kit) {
  const [u0, v0, u1, v1] = [-52.9, -20.8, -40, -9.7];
  const [eave, ridge] = [7.8, 11.6];
  const m = (v0 + v1) / 2;
  const north = facing(u0, 0, 270),
    south = facing(u1, 0, 90);
  kit.panel(north, [[v0, foot], [v1, foot], [v1, eave], [m, ridge], [v0, eave]], ribbed);
  kit.panel(south, [[-v1, foot], [-v0, foot], [-v0, eave], [-m, ridge], [-v1, eave]], ribbed);
  kit.panel(facing(0, v1), rect(u0, foot, u1, eave), ribbed);
  kit.panel(facing(0, v0, 180), rect(-u1, foot, -u0, eave), ribbed);
  const [l, r, y] = [u0 - 0.3, u1 + 0.3, eave - 0.2];
  for (const lift of [0, -0.14]) {
    const near: P3[] = [[l, y + lift, v1 + 0.35], [r, y + lift, v1 + 0.35], [r, ridge + 0.1 + lift, m], [l, ridge + 0.1 + lift, m]];
    const far: P3[] = [[r, y + lift, v0 - 0.35], [l, y + lift, v0 - 0.35], [l, ridge + 0.1 + lift, m], [r, ridge + 0.1 + lift, m]];
    for (const side of [near, far]) kit.face(lift ? side.reverse() : side, flashing);
  }
  for (const [u, turn] of [[l, 270], [r, 90]]) {
    const wall = facing(u, m, turn),
      w = (v1 - v0) / 2 + 0.35;
    for (const s of [-1, 1]) {
      const edge: P2[] = [[0, ridge - 0.04], [0, ridge + 0.1], [s * w, y], [s * w, y - 0.14]];
      kit.panel(wall, edge, flashing);
    }
  }
  tiers(kit, [{ y: foot, plan: plot(-46.8, -9.65, -33.75, -3.2) }, { y: 5.4, plan: plot(-46.8, -9.65, -33.75, -3.2) }], ribbed);
  tiers(kit, [{ y: foot, plan: plot(-39.95, -20.8, -23.55, -9.7) }, { y: 5, plan: plot(-39.95, -20.8, -23.55, -9.7) }], ribbed);
  if (!kit.far) facade(kit, facing(-40, -3.18), rect(-1.4, foot, 1.4, 3), ribbed, [{ loop: arch(0, street - 1.2, 1.6, 2.4, "flat"), glass: plywood, frame: iron, depth: 0.02 }]);
}

export const incinerateur: Site = {
  name: "Incinérateur des Carrières",
  roofs: [28, 1637],
  origin: [521, 386],
  degrees: 129.4,
  radius: 108,
  build(kit) {
    tippingHall(kit);
    blades(kit);
    hallEnds(kit);
    pitBox(kit);
    boilerHouse(kit);
    roofHouse(kit);
    store(kit);
    chimney(kit, -9.05, -45.6, 200, 0);
    chimney(kit, 15.45, -45.6, 160, 2);
    truckRamp(kit);
  },
};
