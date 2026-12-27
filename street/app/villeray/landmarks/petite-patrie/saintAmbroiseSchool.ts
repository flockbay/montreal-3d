import { facade, run, strip } from "../frontage.ts";
import type { Site } from "../index.ts";
import { arch, between, circle, facing, reach, rect, type Finish, type Frame, type Kit, type Opening, type P2 } from "../kit.ts";
import { box, flatRoof, handrail, steps } from "../parts.ts";

const brick: Finish = ["brick", "#574a41"];
const shade: Finish = ["brick", "#382d28"];
const stone: Finish = ["limestone", "#c9bda9"];
const base: Finish = ["limestone", "#948879"];
const tile: Finish = ["paint", "#692522"];
const red: Finish = ["paint", "#602a2c"];
const iron: Finish = ["metal", "#282525"];
const glass: Finish = ["glass", "#32424d"];
const roof: Finish = ["gravel", "#797575"];

// Clockwise from the front left, with the projections of both ends and the chimney on the yard.
const plan: P2[] = [
  [-25.55, -0.44], [-17.22, -0.44], [-17.22, 0], [17.22, 0], [17.22, -0.13], [29.95, -0.13],
  [29.95, -5.45], [31.4, -5.45], [31.4, -14.7], [29.95, -14.7], [29.95, -19.78],
  [27.87, -19.78], [27.87, -19.15], [-10.4, -19.15], [-10.4, -20.43], [-11.9, -20.43],
  [-11.9, -19.36], [-23.28, -19.36], [-23.28, -19.69], [-25.65, -19.69],
  [-25.65, -14.67], [-27.28, -14.67], [-27.28, -5.4], [-25.55, -5.4],
];

function entrance(kit: Kit, wall: Frame, u: number, reach: number) {
  const y = 0.96;
  const top = wall.move(u, 0);
  const ground = kit.ground(u, reach);
  const count = Math.max(2, Math.round((y - ground) / 0.16));
  const run = reach - 0.66;
  box(kit, [u, -1, 0.33], [3.1, 1 + y, 0.66], base);
  steps(kit, top.move(0, 0, 0.66), -1.55, 1.55, y, count, (y - ground) / count, run / count, base);
  for (const side of [-1, 1]) {
    const x = side * 1.23;
    strip(kit, top, x - 0.23, 0.9, x + 0.23, 5.05, 0.3, stone);
    if (!kit.far) {
      strip(kit, top, x - 0.32, 4.8, x + 0.32, 5.07, 0.4, stone);
      strip(kit, top, x - 0.32, 0.92, x + 0.32, 1.8, 0.35, base);
      handrail(kit, [top.at(x, y, 0.5), top.at(x, ground, reach)], 0.85, iron);
      kit.panel(top, rect(side * 0.46 - 0.3, 2, side * 0.46 + 0.3, 3.08), glass, -0.12);
      if (kit.fine) for (let i = 0; i < 5; i++)
        strip(kit, top, x - 0.23, 1.85 + i * 0.59, x + 0.23, 2.36 + i * 0.59, 0.34, stone, 0.29);
    }
  }
  strip(kit, top, -1.65, 4.63, 1.65, 5.17, 0.36, stone);
  kit.slab(top, [[-1.9, 5.17], [1.9, 5.17], [0, 5.9]], 0, 0.48, stone);
  if (!kit.far) kit.panel(top, [[-1.36, 5.26], [1.36, 5.26], [0, 5.72]], base, 0.5);
}

function street(kit: Kit, wall: Frame, width: number, center: boolean) {
  const openings: Opening[] = [];
  const windows = center ? [-9.1, 0, 9.1] : [0];
  const height = center ? 15.48 : 14.02;
  const light = (x: number, y: number, w: number, h: number) => {
    openings.push({ loop: rect(x - w / 2, y, x + w / 2, y + h), glass, frame: red, rows: 3, columns: 2, depth: 0.2 });
    if (!kit.far) kit.panel(wall, rect(x - w / 2 + 0.05, y + h * 0.68, x + w / 2 - 0.05, y + h - 0.05), red, -0.125);
  };
  for (const x of windows) {
    for (const y of [6.06, 9.95]) {
      for (const a of run(x - 2.25, 1.5, 4)) light(a, y, 1.11, 2.47);
      if (!kit.far) strip(kit, wall, x - 3, y - 0.12, x + 3, y, 0.11, stone);
    }
    if (center) {
      const loop = arch(x, 1.55, 5.8, 3.88, "segment", kit.fine ? 14 : 6);
      openings.push({ loop, frame: red, glass, depth: 0.22, columns: 4, rows: 2, bar: 0.17 });
      if (!kit.far) {
        kit.band(wall, loop.slice(1, -1), 0, 0.3, 0, 0.09, shade, { bevel: 0 });
        kit.panel(wall, arch(x, 3.56, 5.57, 1.74, "segment", 10), red, -0.13);
      }
    }
    if (kit.fine) {
      for (const a of run(x - 2.25, 1.5, 4)) {
        const loop: P2[] = x === 0 ? circle(a, 9.2, 0.43, 8) : [[a - 0.5, 9.2], [a, 8.8], [a + 0.5, 9.2], [a, 9.6]];
        kit.band(wall, loop, 0, 0.07, 0, 0.06, shade, { closed: true, bevel: 0 });
      }
    }
  }
  if (center) {
    for (const x of [-15.58, 15.65]) {
      openings.push({ loop: rect(x - 1, 0.93, x + 1, 4.7), glass: red, frame: shade, columns: 2, depth: 0.2 });
      for (const y of [6.06, 9.95]) light(x, y, 1.24, 2.47);
    }
    if (kit.fine) for (const x of run(-16.8, 2.4, 15)) {
      kit.slab(wall, circle(x, 15.5, 0.19, 12), 0.4, 0.46, tile);
      kit.panel(wall, circle(x, 15.5, 0.08, 8), shade, 0.47);
    }
    if (!kit.far) for (const x of run(-16.45, 1.43, 24)) {
      const loop = arch(x, 13.38, 1.41, 0.66, "segment", 6);
      kit.band(wall, loop.slice(1, -1), 0, 0.14, 0, 0.15, brick, { bevel: 0 });
      strip(kit, wall, x - 0.8, 13.43, x - 0.61, 13.84, 0.18, shade);
    }
  } else {
    for (const side of [-1, 1]) {
      light(side * 2.27, 1.55, 1.23, 2.68);
      openings.push({ loop: rect(side * 0.39 - 0.18, 2.35, side * 0.39 + 0.18, 3.65), glass, frame: red });
    }
  }
  facade(kit, wall, rect(-width / 2, -1.6, width / 2, height), brick, openings);
  strip(kit, wall, -width / 2, height - 0.38, width / 2, height - 0.13, 0.36, stone);
  strip(kit, wall, -width / 2, height - 0.13, width / 2, height + 0.08, 0.42, tile);
  const spans = center ? [[-13.93, -12], [-6.2, -2.9], [2.9, 6.2], [12, 14]] :
    [[-width / 2, -2.9], [-1.65, 1.65], [2.9, width / 2]];
  for (const [a, b] of spans) {
    strip(kit, wall, a, 3.98, b, 4.25, 0.11, stone);
    if (kit.fine) for (const y of [1.93, 2.39, 2.85, 3.31, 3.77])
      if (center || Math.abs(a + b) > 1) kit.panel(wall, rect(a, y, b, y + 0.06), shade, 0.017);
  }
}

export const saintAmbroiseSchool: Site = {
  name: "École Saint-Ambroise",
  roofs: [482],
  origin: [-288.41, -117.24],
  degrees: 32.11,
  radius: 37,
  build(kit) {
    for (const [i, a] of plan.entries()) {
      const b = plan[(i + 1) % plan.length];
      const width = reach(a, b);
      const wall = between(a, b).move(width / 2, 0);
      if (i === 2 || i === 0 || i === 4) street(kit, wall, width, i === 2);
      else {
        kit.panel(wall, rect(-width / 2, -1.6, width / 2, 14.02), brick);
        if (width > 4 && !kit.far) {
          const n = Math.floor(width / 1.95);
          for (let k = 0; k < n; k++) {
            const x = width * ((k + 0.5) / n - 0.5);
            for (const y of [1.8, 6.06, 9.95]) {
              kit.panel(wall, rect(x - 0.62, y, x + 0.62, y + 2.47), red, 0.025);
              kit.panel(wall, rect(x - 0.55, y + 0.08, x + 0.55, y + 1.88), glass, 0.05);
            }
          }
        }
      }
      if (i === 2) for (const [l, r] of [[-17.22, -16.58], [-14.58, 14.65], [16.65, 17.22]])
        strip(kit, facing(0, 0), l, -1.55, r, 1.53, 0.07, base);
      else strip(kit, wall, -width / 2, -1.55, width / 2, 1.53, 0.07, base);
    }
    flatRoof(kit, plan, 14.02, roof, tile, { parapet: 0.32, out: 0.05, h: 0.09 });
    box(kit, [0, 13.72, -0.28], [34.44, 1.76, 0.55], brick, { bevel: 0, top: tile });
    entrance(kit, facing(0, 0), -15.58, 2.16);
    entrance(kit, facing(0, 0), 15.65, 2.68);
  },
};
