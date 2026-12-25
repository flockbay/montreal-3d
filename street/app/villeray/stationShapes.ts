import * as T from "three";
import { bicycleWheel, bicycleHubs } from "./furniture.ts";
import { Kit, type Stuff, type Vec } from "./kit.ts";
import { pitch, posterRoom } from "./stationPlan.ts";

// Real sizes in metres. Every piece stands on the row of docks and faces the way bicycles back out.

const plate: Stuff = { colour: "#7e8583", rough: 0.62, metal: 0.25 },
  body: Stuff = { colour: "#70777a", rough: 0.48, metal: 0.35 },
  black: Stuff = { colour: "#15171a", rough: 0.4 },
  rubber: Stuff = { colour: "#191a1b", rough: 0.75 },
  steel: Stuff = { colour: "#9a9fa2", rough: 0.35, metal: 0.7 },
  red: Stuff = { colour: "#c0161d", rough: 0.35, glow: 0.12 };

type Area = [x: number, y: number, w: number, h: number];
const sheet = 512;
/** Colour goes past the edges of what is shown, so that nothing white bleeds in from afar. */
const bleed = 7;
const poster: Area = [0, 0, 256, 400],
  map: Area = [256, 0, 256, 400],
  screen: Area = [0, 404, 120, 104],
  dark: Area = [135, 411, 136, 38],
  warm: Area = [135, 467, 136, 38],
  sun: Area = [284, 404, 120, 104],
  blank: Area = [420, 420, 80, 80];

/** The lettering and drawings on a station, all by this project. */
export function stationSheet() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = sheet;
  const pen = canvas.getContext("2d")!;
  const fill = (colour: string, [x, y, w, h]: Area) => {
    pen.fillStyle = colour;
    pen.fillRect(x, y, w, h);
  };
  const write = (text: string, x: number, y: number, size: number, colour: string, slant = "") => {
    pen.fillStyle = colour;
    pen.font = `${slant} 800 ${size}px Helvetica, Arial, sans-serif`;
    pen.fillText(text, x, y);
  };
  fill("#ffffff", [0, 0, sheet, sheet]);
  fill("#c5202a", poster);
  pen.strokeStyle = "#ffd7c9";
  pen.lineWidth = 7;
  pen.beginPath();
  pen.moveTo(-10, 330);
  pen.bezierCurveTo(90, 180, 130, 380, 190, 250);
  pen.bezierCurveTo(215, 195, 235, 240, 270, 190);
  pen.stroke();
  write("Un coup", 22, 62, 42, "#ffffff");
  write("de pédale", 22, 108, 42, "#ffffff");
  write("et hop!", 22, 154, 42, "#ffffff");
  write("bixi", 150, 380, 44, "#ffffff", "italic");
  // The streets around a station, as on every map: a grid that leans.
  fill("#eef0ea", map);
  pen.save();
  pen.beginPath();
  pen.rect(...map);
  pen.clip();
  pen.translate(384, 190);
  pen.rotate(-0.5);
  pen.fillStyle = "#cfe3c4";
  pen.fillRect(-20, -150, 95, 70);
  pen.strokeStyle = "#ffffff";
  for (let i = -6; i <= 6; i++) {
    pen.lineWidth = i % 3 ? 7 : 13;
    pen.beginPath();
    pen.moveTo(i * 34, -300);
    pen.lineTo(i * 34, 300);
    pen.moveTo(-300, i * 52);
    pen.lineTo(300, i * 52);
    pen.stroke();
  }
  pen.fillStyle = "#c5202a";
  for (const [x, y] of [[0, 0], [102, 52], [-68, 104], [34, -104], [-102, -52], [68, 156]]) {
    pen.beginPath();
    pen.arc(x, y, x || y ? 7 : 13, 0, 7);
    pen.fill();
  }
  pen.restore();
  fill("#1b1d20", [256, 0, 256, 48]);
  write("Vous êtes ici", 272, 33, 27, "#ffffff");
  fill("#1b1d20", [256, 352, 256, 48]);
  write("bixi", 272, 386, 32, "#ffffff", "italic");
  fill("#bcd8e6", screen);
  write("Bonjour", 14, 444, 24, "#17303d");
  fill("#c5202a", [14, 462, 92, 28]);
  for (const [area, colour] of [[dark, "#202427"], [warm, "#dd4a27"]] as const) {
    const [x, y, w, h] = area;
    fill(colour, [x - bleed, y - bleed, w + 2 * bleed, h + 2 * bleed]);
    write("bixi", x + 28, y + 31, 38, "#ffffff", "italic");
  }
  fill("#131c2b", sun);
  pen.strokeStyle = "#5d6c80";
  pen.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    pen.strokeRect(sun[0] + i * 30, sun[1], 1, sun[3]);
    pen.strokeRect(sun[0], sun[1] + i * 26, sun[2], 1);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** A kit whose surfaces are plain unless they are drawn on. */
class Drawn extends Kit {
  private drawn = new Map<number, [number, number]>();
  /** A flat picture around a middle, with the ways to its right and to its top. */
  picture([x, y, z]: Vec, right: Vec, up: Vec, area: Area, stuff: Stuff = { colour: "#fff" }) {
    const from = this.positions.length / 3;
    const point = (a: number, b: number): Vec => [
      x + right[0] * a + up[0] * b,
      y + right[1] * a + up[1] * b,
      z + right[2] * a + up[2] * b,
    ];
    this.of(stuff).sheet([-0.5, 0.5].map((b) => [-0.5, 0.5].map((a) => point(a, b))));
    [0, 1].forEach((b) =>
      [0, 1].forEach((a) =>
        this.drawn.set(from + b * 2 + a, [
          (area[0] + 1 + a * (area[2] - 2)) / sheet,
          1 - (area[1] + 1 + (1 - b) * (area[3] - 2)) / sheet,
        ]),
      ),
    );
    return this;
  }
  geometry() {
    const g = super.geometry();
    const plain = [(blank[0] + 40) / sheet, 1 - (blank[1] + 40) / sheet];
    const uv = Array.from({ length: this.positions.length / 3 }, (_, i) => this.drawn.get(i) ?? plain);
    return g.setAttribute("uv", new T.Float32BufferAttribute(uv.flat(), 2));
  }
}
const make = (draw: (kit: Drawn) => void) => {
  const kit = new Drawn();
  draw(kit);
  return kit.geometry();
};
/** A piece of the floor. It goes down into the ground, which is never quite flat. */
const floor = (kit: Kit, wide: number) => kit.of(plate).box([0.25, -0.02, 0], [1.2, 0.14, wide - 0.012]);
const top = 0.05;

export const dock = () =>
  make((kit) => {
    floor(kit, pitch);
    kit.of(body);
    // Two cheeks with the slot for the wheel between them.
    for (const z of [-0.082, 0.082]) kit.box([0, top + 0.37, z], [0.23, 0.74, 0.045], 1.4);
    kit.box([0, top + 0.05, 0], [0.31, 0.1, 0.2]);
    kit.box([0, top + 0.755, 0], [0.24, 0.11, 0.215], 0.96);
    kit.of(black).sheet([
      [[0.125, top + 0.815, 0.1], [0.125, top + 0.815, -0.1]],
      [[-0.125, top + 0.835, 0.1], [-0.125, top + 0.835, -0.1]],
    ]);
    kit.of({ colour: "#39c26b", rough: 0.3, glow: 0.7 }).box([0.06, top + 0.83, 0.05], [0.02, 0.012, 0.02]);
    kit.of(red).box([0.123, top + 0.77, 0], [0.006, 0.02, 0.12]);
  });

export const kiosk = () =>
  make((kit) => {
    floor(kit, pitch);
    kit.of(body).box([0, top + 0.95, 0], [0.24, 1.9, 0.44], 1.12);
    kit.of(black).box([0, top + 1.93, 0], [0.26, 0.07, 0.46]);
    kit.box([0.125, top + 1.2, 0], [0.02, 1.35, 0.36]);
    const across: Vec = [0, 0, -0.25];
    kit.picture([0.137, top + 1.45, 0], across, [0, 0.2, 0], screen, { colour: "#fff", rough: 0.2, glow: 0.35 });
    kit.picture([0.137, top + 1.75, 0], across, [0, 0.085, 0], dark, { colour: "#fff", rough: 0.4 });
    kit.of(steel).box([0.137, top + 1.16, 0.06], [0.01, 0.12, 0.12]);
    kit.of(red).box([0.137, top + 1.16, -0.09], [0.01, 0.06, 0.09]);
    // The mast with what feeds it from the sun.
    kit.of(black).tube([[-0.13, 0, 0.3], [-0.13, 3.05, 0.3]], 0.04, 8);
    kit.box([-0.1, 3.05, 0.3], [0.12, 0.05, 0.12]);
    kit.picture([-0.1, 3.16, 0.3], [0, 0, -0.75], [-0.42, 0.24, 0], sun, { colour: "#fff", rough: 0.15 });
  });

export const billboard = () =>
  make((kit) => {
    floor(kit, posterRoom);
    kit.of(black).box([0.25, top + 0.17, 0], [0.95, 0.34, 0.12]);
    kit.box([0.25, top + 1.17, 0], [1.16, 1.86, 0.15]);
    const lit: Stuff = { colour: "#fff", rough: 0.25, glow: 0.22 };
    kit.picture([0.25, top + 1.17, 0.078], [1.0, 0, 0], [0, 1.6, 0], poster, lit);
    kit.picture([0.25, top + 1.17, -0.078], [-1.0, 0, 0], [0, 1.6, 0], map, lit);
  });

const { rear, front, high } = bicycleHubs;
/** Rounds a hub, from one angle to another, at a distance from it. */
const around = (hub: number, from: number, to: number, steps: number, radius: number, z: number): Vec[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    return [hub + Math.cos(a) * radius, high + Math.sin(a) * radius, z];
  });
/** Its front wheel stands in the slot of the dock. */
const parked = (kit: Kit) => kit.stand(front - 0.02, top, 0, Math.PI);

export const bicycle = (electric: boolean) =>
  make((kit) => {
    parked(kit);
    const frame: Stuff = electric
        ? { colour: "#1767b5", rough: 0.35, metal: 0.15 }
        : { colour: "#a4aaad", rough: 0.38, metal: 0.45 },
      skirt: Stuff = electric ? { colour: "#dd4a27", rough: 0.45 } : { colour: "#202427", rough: 0.5 };
    for (const hub of [rear, front])
      bicycleWheel(kit, 0.023, (u, v, z = 0) => [hub + u, high + v, z]);
    kit.of(frame);
    kit.tube([[0.35, 0.82, 0], [0.3, 0.62, 0], [0.15, 0.4, 0], [-0.08, 0.31, 0]], [0.034, 0.046, 0.052, 0.05], 8);
    kit.tube([[-0.08, 0.31, 0], [-0.21, 0.68, 0]], 0.03, 7);
    kit.tube([[0.36, 0.8, 0], [0.42, 0.68, 0], [front, high, 0.055]], 0.018, 6);
    kit.tube([[0.42, 0.68, 0], [front, high, -0.055]], 0.018, 6);
    kit.tube([[-0.08, 0.31, 0.05], [rear, high, 0.05]], 0.026, 6);
    kit.sheet([around(front, 28, 160, 9, 0.372, -0.038), around(front, 28, 160, 9, 0.372, 0.038)]);
    // The guard over the back wheel comes down on both sides.
    kit.of(skirt).sheet([around(rear, 5, 190, 12, 0.378, -0.05), around(rear, 5, 190, 12, 0.378, 0.05)]);
    for (const z of [-0.05, 0.05])
      kit.sheet([around(rear, 22, 168, 10, 0.378, z), around(rear, 22, 168, 10, 0.17, z)]);
    const mark = electric ? warm : dark;
    kit.picture([rear - 0.03, high + 0.275, 0.053], [0.24, 0, 0], [0, 0.085, 0], mark, { colour: "#fff", rough: 0.45 });
    kit.picture([rear - 0.03, high + 0.275, -0.053], [-0.24, 0, 0], [0, 0.085, 0], mark, { colour: "#fff", rough: 0.45 });
    kit.of(steel).tube([[-0.21, 0.68, 0], [-0.27, 0.9, 0]], 0.015, 6);
    kit.tube([[0.35, 0.82, 0], [0.32, 1.03, 0]], 0.018, 6);
    kit.tube([[-0.08, 0.31, 0.06], [-0.08, 0.31, 0.075]], 0.085, 10);
    kit.of(rubber).box([-0.31, 0.925, 0], [0.2, 0.06, 0.18], 0.7);
    kit.box([-0.17, 0.925, 0], [0.14, 0.05, 0.08], 0.7);
    kit.tube([[0.2, 1.05, -0.31], [0.32, 1.06, -0.14], [0.34, 1.05, 0], [0.32, 1.06, 0.14], [0.2, 1.05, 0.31]], [0.02, 0.014, 0.014, 0.014, 0.02], 6);
    kit.tube([[-0.08, 0.31, -0.13], [-0.08, 0.31, 0.13]], 0.012, 5);
    kit.box([0.02, 0.2, 0.15], [0.1, 0.025, 0.09]).box([-0.18, 0.42, -0.15], [0.1, 0.025, 0.09]);
    // The bag in front of the bars, with a lamp under it.
    kit.of(black).box([0.52, 0.93, 0], [0.22, 0.25, 0.33], 0.82);
    kit.picture([0.625, 0.94, 0], [0, 0, -0.22], [0, 0.08, 0], dark, { colour: "#fff", rough: 0.5 });
    kit.of({ colour: "#e9ede8", rough: 0.2, glow: 0.3 }).box([0.6, 0.77, 0], [0.04, 0.04, 0.07]);
    kit.of(red).box([rear - 0.385, high + 0.1, 0], [0.02, 0.07, 0.06]);
    kit.box([0.3, 0.615, 0], [0.1, 0.035, 0.098]);
  });

/** The same pieces for someone too far away to see how they are made. */
export const farDock = () =>
  make((kit) => {
    floor(kit, pitch);
    kit.of(body).box([0, top + 0.4, 0], [0.24, 0.8, 0.2], 1.3);
    kit.of(black).box([0, top + 0.82, 0], [0.24, 0.02, 0.2]);
  });
/** Painted by its instance. */
export const farBicycle = () =>
  make((kit) => {
    parked(kit);
    for (const hub of [rear, front]) {
      const rim = around(hub, 0, 360, 9, high, 0);
      kit.of(rubber).tube(rim, 0.026, 3, false);
    }
    kit.of({ colour: "#ffffff", rough: 0.4 });
    kit.tube([[0.35, 0.84, 0], [0.18, 0.42, 0], [-0.08, 0.31, 0]], 0.045, 4, false);
    kit.tube([[-0.08, 0.31, 0], [-0.27, 0.9, 0]], 0.025, 3, false);
    kit.tube([[0.35, 0.84, 0], [front, high, 0]], 0.022, 3, false);
    kit.of({ colour: "#5c5450", rough: 0.5 });
    kit.sheet([around(rear, 20, 168, 5, 0.38, 0), around(rear, 20, 168, 5, 0.17, 0)]);
    kit.of(rubber).box([-0.26, 0.93, 0], [0.26, 0.05, 0.15]);
    kit.box([0.3, 1.05, 0], [0.05, 0.03, 0.6]);
    kit.of(black).box([0.52, 0.93, 0], [0.22, 0.25, 0.33]);
  });
