type Pen = CanvasRenderingContext2D;

/** A bicycle seen from its side, in a box of 100 by 70 stretched to `w` by `h`. */
export function drawBicycle(
  pen: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  line: number,
) {
  const u = (v: number) => x + (v * w) / 100,
    v = (t: number) => y + (t * h) / 70;
  pen.lineWidth = line;
  pen.lineCap = pen.lineJoin = "round";
  for (const c of [22, 78]) {
    pen.beginPath();
    pen.ellipse(u(c), v(48), (19 * w) / 100, (19 * h) / 70, 0, 0, 7);
    pen.stroke();
  }
  pen.beginPath();
  for (const [a, b, start] of [
    [22, 48, 1],
    [37, 18, 0],
    [68, 18, 0],
    [48, 47, 0],
    [37, 18, 0],
    [33, 8, 0],
    [48, 47, 1],
    [22, 48, 0],
    [78, 48, 1],
    [65, 7, 0],
    [76, 4, 0],
    [26, 7, 1],
    [41, 7, 0],
  ])
    if (start) pen.moveTo(u(a), v(b));
    else pen.lineTo(u(a), v(b));
  pen.stroke();
}

export function drawDiamond(
  pen: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  line: number,
) {
  pen.lineWidth = line;
  pen.lineJoin = "miter";
  pen.beginPath();
  pen.moveTo(x + w / 2, y);
  pen.lineTo(x + w, y + h / 2);
  pen.lineTo(x + w / 2, y + h);
  pen.lineTo(x, y + h / 2);
  pen.closePath();
  pen.stroke();
}

/** Where each symbol of the pavement stands on the sheet: left edge and width, from 0 to 1. */
export const symbolCells = {
  sharrow: [0, 0.25],
  bicycle: [0.25, 0.25],
  arrow: [0.5, 0.125],
  diamond: [0.625, 0.125],
  turn: [0.75, 0.25],
} as const;

/** The symbols painted for bicycles, white on black, their heads up. */
export function pavementSymbols() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#000";
  pen.fillRect(0, 0, 512, 256);
  pen.strokeStyle = pen.fillStyle = "#fff";
  // Two chevrons ahead of a bicycle.
  pen.lineWidth = 11;
  pen.lineJoin = "miter";
  for (const y of [8, 44]) {
    pen.beginPath();
    pen.moveTo(22, y + 40);
    pen.lineTo(64, y + 8);
    pen.lineTo(106, y + 40);
    pen.stroke();
  }
  drawBicycle(pen, 6, 112, 116, 138, 8);
  drawBicycle(pen, 134, 12, 116, 232, 8);
  // An arrow, long as they are painted for riders who see it from low.
  pen.fillRect(280, 100, 16, 150);
  pen.beginPath();
  pen.moveTo(288, 6);
  pen.lineTo(314, 108);
  pen.lineTo(262, 108);
  pen.fill();
  drawDiamond(pen, 328, 10, 48, 236, 8);
  // An arrow that turns left, for riders who wait to cross.
  pen.lineWidth = 16;
  pen.beginPath();
  pen.moveTo(474, 246);
  pen.lineTo(474, 130);
  pen.quadraticCurveTo(474, 84, 440, 84);
  pen.stroke();
  pen.beginPath();
  pen.moveTo(390, 84);
  pen.lineTo(442, 40);
  pen.lineTo(442, 128);
  pen.fill();
  return canvas;
}
