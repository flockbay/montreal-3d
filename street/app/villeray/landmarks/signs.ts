import * as T from "three";

export type Sign = {
  kind: "band" | "gate" | "paint" | "score" | "letters" | "name";
  text: string;
};

const width = 2048,
  height = 1024;
type Box = [number, number, number, number];
const sizes: Record<Sign["kind"], [number, number]> = {
  band: [480, 128],
  gate: [360, 112],
  paint: [576, 128],
  score: [512, 296],
  letters: [768, 96],
  name: [800, 142],
};

// Pictures are laid out as they are asked for, then painted once.
const places = new Map<string, { sign: Sign; box: Box }>();
let x = 0,
  y = 0,
  row = 0;

function place(sign: Sign): Box {
  const key = sign.kind + "|" + sign.text;
  let found = places.get(key);
  if (!found) {
    const [w, h] = sizes[sign.kind];
    if (x + w > width) {
      x = 0;
      y += row;
      row = 0;
    }
    if (y + h > height) throw Error("No room left for signs");
    found = { sign, box: [x, y, w, h] };
    places.set(key, found);
    x += w;
    row = Math.max(row, h);
  }
  const [a, b, w, h] = found.box;
  return [
    (a + 1) / width,
    1 - (b + h - 1) / height,
    (a + w - 1) / width,
    1 - (b + 1) / height,
  ];
}

/** Where the pictures lie, for shapes that are made on another thread. */
export type Layout = [key: string, found: { sign: Sign; box: Box }][];
export const layout = (): Layout => [...places];
export function adopt(list: Layout) {
  for (const [key, found] of list) places.set(key, found);
}

const face = (weight: number, size: number) =>
  `${weight} ${size}px "Helvetica Neue", Arial, sans-serif`;

function write(
  c: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  room: number,
  weight: number,
  size: number,
  color: string,
  spacing = 0,
) {
  c.font = face(weight, size);
  c.letterSpacing = spacing + "px";
  const w = c.measureText(text).width;
  if (w > room) c.font = face(weight, (size * room) / w);
  c.fillStyle = color;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(text, cx + spacing / 2, cy);
  c.letterSpacing = "0px";
}

const draw: Record<
  Sign["kind"],
  (c: CanvasRenderingContext2D, text: string, w: number, h: number) => void
> = {
  band(c, text, w, h) {
    // A ball in flight beside the word.
    c.strokeStyle = "#dfe5ee";
    c.lineWidth = 6;
    c.beginPath();
    c.arc(54, h / 2, 26, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(22, h / 2, 34, -0.75, 0.75);
    c.stroke();
    write(c, text, w / 2 + 44, h / 2 + 3, w - 120, 600, 62, "#dfe5ee", 3);
  },
  gate(c, text, w, h) {
    c.fillStyle = "#b1282c";
    c.fillRect(0, 0, w, h);
    write(c, text, w / 2, h / 2 + 4, w - 40, 700, 82, "#f1f1ec", 2);
  },
  paint(c, text, w, h) {
    write(c, text, w / 2, h / 2 + 5, w - 16, 800, 118, "#dcdedb", 4);
  },
  score(c, text, w, h) {
    c.fillStyle = "#0d1220";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#1c3c86";
    c.fillRect(0, 0, w, 58);
    write(
      c,
      text + " · COURT CENTRAL",
      w / 2,
      31,
      w - 40,
      600,
      34,
      "#e7ecf5",
      1,
    );
    [
      ["VILLERAY", "6", "4", "5"],
      ["PARC-EXTENSION", "3", "6", "4"],
    ].forEach(([name, ...sets], i) => {
      const at = 106 + i * 74;
      c.fillStyle = "#18213a";
      c.fillRect(16, at - 32, w - 32, 64);
      c.textAlign = "left";
      c.textBaseline = "middle";
      c.font = face(600, 30);
      c.fillStyle = "#e7ecf5";
      c.fillText(name, 30, at + 2);
      sets.forEach((n, k) =>
        write(
          c,
          n,
          w - 160 + k * 56,
          at + 2,
          50,
          700,
          42,
          k === 2 ? "#f0c546" : "#e7ecf5",
        ),
      );
    });
    write(c, "MONTRÉAL  21°", w / 2, 252, w - 40, 500, 34, "#9fb2d8", 2);
  },
  letters(c, text, w, h) {
    write(c, text, w / 2, h / 2 + 4, w - 10, 700, 84, "#33424c", 5);
  },
  name(c, _text, w, h) {
    c.fillStyle = "#e3e5e2";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#b1282c";
    c.fillRect(0, h - 14, w, 14);
    write(
      c,
      "STADE DU PARC JARRY",
      w / 2,
      h / 2 - 3,
      w - 50,
      700,
      78,
      "#1d2c50",
      3,
    );
  },
};

export const sheet = {
  place,
  texture() {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const c = canvas.getContext("2d")!;
    for (const {
      sign,
      box: [a, b, w, h],
    } of places.values()) {
      c.save();
      c.beginPath();
      c.rect(a, b, w, h);
      c.clip();
      c.translate(a, b);
      draw[sign.kind](c, sign.text, w, h);
      c.restore();
    }
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  },
};
