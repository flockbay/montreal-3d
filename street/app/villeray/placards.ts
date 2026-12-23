import * as T from "three";
import type { Vec } from "./kit";
import { drawBicycle, drawDiamond } from "./cycleSigns";

const cells = { columns: 8, width: 256, height: 56 },
  sheet = { width: 2048, height: 1024 };

/** Draws every street name, the stop sign and the bus stop on one sheet. */
export function placardSheet(names: string[]) {
  const canvas = document.createElement("canvas");
  canvas.width = sheet.width;
  canvas.height = sheet.height;
  const pen = canvas.getContext("2d")!;
  pen.textBaseline = "middle";
  const white = "#dcdcd6";
  names.forEach((name, i) => {
    const x = (i % cells.columns) * cells.width,
      y = Math.floor(i / cells.columns) * cells.height;
    pen.fillStyle = white;
    pen.fillRect(x, y, cells.width, cells.height);
    // The rosette of the city's arms.
    pen.fillStyle = "#b3121d";
    for (const [u, v] of [
      [-5, -5],
      [5, -5],
      [-5, 5],
      [5, 5],
    ]) {
      pen.beginPath();
      pen.arc(x + 24 + u, y + 28 + v, 6.6, 0, 7);
      pen.fill();
    }
    const parts = name.match(
      /^(Rue|Avenue|Boulevard|Place|Chemin|Ruelle)\s+(.*?)(\s+(?:Est|Ouest))?$/,
    );
    const [kind, main] = parts
      ? [parts[1].toLowerCase() + (parts[3]?.toLowerCase() ?? ""), parts[2]]
      : ["", name];
    pen.fillStyle = "#121212";
    pen.font = "500 12px Helvetica, Arial, sans-serif";
    pen.fillText(kind, x + 46, y + 11);
    pen.font = "600 29px Helvetica, Arial, sans-serif";
    pen.fillText(main, x + 45, y + 35, cells.width - 54);
  });
  // Stop sign.
  const [sx, sy, s] = [4, 740, 276];
  const octagon = (r: number, colour: string) => {
    pen.fillStyle = colour;
    pen.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = ((k + 0.5) / 8) * Math.PI * 2;
      pen.lineTo(sx + s / 2 + Math.cos(a) * r, sy + s / 2 + Math.sin(a) * r);
    }
    pen.fill();
  };
  octagon(150, "#b01018");
  octagon(149, "#e6e6e2");
  octagon(141, "#b01018");
  pen.fillStyle = "#e9e9e6";
  pen.textAlign = "center";
  pen.font = "700 82px 'Arial Narrow', Helvetica, Arial, sans-serif";
  pen.fillText("ARRÊT", sx + s / 2, sy + s / 2 + 4, 232);
  // Bus stop.
  const [bx, by] = [300, 740];
  pen.fillStyle = "#1a5fa8";
  pen.fillRect(bx, by, 160, 276);
  pen.fillStyle = white;
  pen.fillRect(bx, by + 128, 160, 148);
  pen.beginPath();
  pen.roundRect(bx + 48, by + 22, 64, 74, 9);
  pen.fill();
  pen.fillStyle = "#1a5fa8";
  pen.fillRect(bx + 54, by + 32, 52, 30);
  pen.fillRect(bx + 56, by + 78, 11, 8);
  pen.fillRect(bx + 93, by + 78, 11, 8);
  pen.fillStyle = "#1c1c1c";
  pen.font = "700 40px Helvetica, Arial, sans-serif";
  pen.fillText("ARRÊT", bx + 80, by + 166, 140);
  pen.font = "500 24px Helvetica, Arial, sans-serif";
  pen.fillText("autobus", bx + 80, by + 206);
  // Poster in a shelter.
  const [px, py] = [480, 740];
  const g = pen.createLinearGradient(px, py, px + 180, py + 276);
  g.addColorStop(0, "#e2b23c");
  g.addColorStop(0.6, "#c4572e");
  g.addColorStop(1, "#5a2a4a");
  pen.fillStyle = g;
  pen.fillRect(px, py, 184, 276);
  pen.fillStyle = "#f3ead8";
  pen.font = "800 46px Helvetica, Arial, sans-serif";
  pen.fillText("L'ÉTÉ", px + 92, py + 70);
  pen.fillText("AU PARC", px + 92, py + 120, 164);
  pen.beginPath();
  pen.arc(px + 92, py + 196, 40, 0, 7);
  pen.fill();
  // A lane kept for bicycles, and a street on a cycle route.
  for (const [[x, y, w, h], ground, ink] of [
    [laneArea, white, "#141414"],
    [routeArea, "#0b6b3a", white],
  ] as const) {
    pen.fillStyle = ground;
    pen.fillRect(x, y, w, h);
    pen.strokeStyle = ink;
    if (ground === white) {
      drawDiamond(pen, x + 62, y + 18, 80, 118, 13);
      drawBicycle(pen, x + 24, y + 150, 156, 104, 9);
    } else drawBicycle(pen, x + 18, y + 76, 168, 122, 10);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
type Area = [x: number, y: number, w: number, h: number];
export const stopArea: Area = [4, 740, 276, 276],
  busArea: Area = [300, 740, 160, 276],
  posterArea: Area = [480, 740, 184, 276],
  laneArea: Area = [684, 740, 204, 272],
  routeArea: Area = [892, 740, 204, 272];
export const nameArea = (i: number): Area => [
  (i % cells.columns) * cells.width,
  Math.floor(i / cells.columns) * cells.height,
  cells.width,
  cells.height,
];

/** Flat lettered plates, gathered into one geometry. */
export class Placards {
  positions: number[] = [];
  normals: number[] = [];
  uvs: number[] = [];
  /** A plate centred on `c` that faces the heading `turn`; `corners` cuts an octagon. */
  plate(
    [x, y, z]: Vec,
    turn: number,
    w: number,
    h: number,
    area: Area,
    corners = 0,
  ) {
    const n: Vec = [Math.cos(turn), 0, -Math.sin(turn)],
      right: Vec = [-Math.sin(turn), 0, -Math.cos(turn)];
    const point = (u: number, v: number) => {
      this.positions.push(
        x + right[0] * u * w,
        y + v * h,
        z + right[2] * u * w,
      );
      this.normals.push(...n);
      this.uvs.push(
        (area[0] + (u + 0.5) * area[2]) / sheet.width,
        1 - (area[1] + (0.5 - v) * area[3]) / sheet.height,
      );
    };
    const e = 0.5,
      c = corners ? 0.5 * Math.tan(Math.PI / 8) : 0.5;
    const outline = corners
      ? [
          [c, -e],
          [e, -c],
          [e, c],
          [c, e],
          [-c, e],
          [-e, c],
          [-e, -c],
          [-c, -e],
        ]
      : [
          [-e, -e],
          [e, -e],
          [e, e],
          [-e, e],
        ];
    for (let i = 2; i < outline.length; i++) {
      point(outline[0][0], outline[0][1]);
      point(outline[i - 1][0], outline[i - 1][1]);
      point(outline[i][0], outline[i][1]);
    }
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(this.normals, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(this.uvs, 2));
    return g;
  }
}
