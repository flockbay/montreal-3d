import * as T from "three";
import { shownOnce } from "./pictures.ts";

/** How many different plates there are of each kind. */
export const series = 128;
/** The letters of Québec plates, which never use I, O or U, and the figures. */
export const characters = "0123456789ABCDEFGHJKLMNPQRSTVWXYZ";
const letters = characters.slice(10);

/** What the SAAQ would not hand out, in French, English and among those who hate. */
const refused =
  /ASS|ANS|BCH|BTC|BTE|CCP|CLT|CNT|CRS|CVL|DCK|DMN|DTC|FAG|FCK|FDP|FFS|FGT|FKK|FKR|FKS|FKW|FKY|FTG|GAY|GNG|GSP|HAL|JEW|JZZ|KKK|KYS|LSD|MDR|MRD|NAZ|NEG|NGR|NTM|NZS|PCL|PDS|PKK|PMS|PNS|PSS|PTE|PTN|PTS|PWT|RAC|RAP|SAL|SEX|SHT|SLP|SLT|SLV|SSA|SSS|STD|STR|SXE|TBK|TBR|TTS|VAG|VGN|WAP|WTF|WWW|XXX/;
export const allowed = (serial: string) => !refused.test(serial) && !/666|69|\b88\b|\b00/.test(serial);

/**
 * The numbers of plates, by kind: passenger cars, electric ones, commercial vehicles and
 * electric commercial ones.
 */
export function serials() {
  let state = 5;
  const lot = () => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return ((state >>> 8) & 0xffff) / 65536;
  };
  /** Letters stand for one of a list, # for a figure. */
  const drawn = (form: [string, ...string[]] | string[]) =>
    form.map((from) => (from === "#" ? Math.floor(lot() * 10) : from[Math.floor(lot() * from.length)])).join("");
  const any = letters,
    // A to V end the series of green cars, P those of veterans.
    plain = letters.replace(/[PV]/g, "");
  const kinds = [
    () => {
      const year = lot();
      // Since 2023, from 2009 to 2022, and before.
      if (year < 0.38) return drawn(["AAAB", any, any, " ", "#", "#", any]);
      if (year < 0.42) return drawn(["C", "ABCD", any, " ", "#", "#", any]);
      if (year < 0.9) return drawn(["BDEGHJKMNPQSWXYZ", "#", "#", " ", plain, any, any]);
      return drawn(["#", "#", "#", " ", "HJKLMNRSTWXYZ", any, any]);
    },
    () => drawn([letters.slice(letters.indexOf("E")), "#", "#", " ", "V", "EEEFGHJKLMNPRSTWXY", any]),
    () => drawn(["F", "ABCDEFGHJKLMNPRSTW", plain.replace("Q", ""), "123456789", "#", "#", "#"]),
    () => drawn(["F", "V", "EEFGHJKLM", "123456789", "#", "#", "#"]),
  ];
  const used = new Set<string>();
  return kinds.map((draw) =>
    Array.from({ length: series }, () => {
      let serial: string;
      do serial = draw();
      while (used.has(serial) || !allowed(serial));
      used.add(serial);
      return serial;
    }),
  );
}

// The picture has 16 tiles of 64 by 128 in each of its four rows. The plate itself covers the
// left half of the first two, one character stands in each of the others.
const across = 16,
  tile = [64, 128],
  sheet = [across * tile[0], 4 * tile[1]],
  plate = [512, 256];
export const tileOf = (character: string) => {
  const n = characters.indexOf(character);
  return n < 16 ? 8 + (n % 8) + across * (n >> 3) : across + n;
};

/** Eight numbers for each plate: the tiles of its seven places, and whether it is green. */
export function serialTable(kinds: string[][]) {
  return Uint8Array.from(
    kinds.flatMap((list, kind) =>
      list.flatMap((serial) => [...[...serial].map((c) => (c === " " ? 0 : tileOf(c))), kind % 2]),
    ),
  );
}

/** Which share of a model works for a company, and which share is electric. */
export const permits = (model: string): [commercial: number, electric: number] =>
  ({
    van: [0.96, 0.08],
    pickup: [0.4, 0.03],
    tesla: [0.04, 1],
    camry: [0.04, 0],
    escape: [0.04, 0.12],
    minivan: [0.12, 0.06],
    cargo: [0.96, 0.02],
    boxtruck: [1, 0.02],
    bus: [1, 0.05],
    schoolbus: [1, 0.3],
    garbage: [1, 0],
    dump: [1, 0],
    firetruck: [1, 0],
    ambulance: [1, 0],
    police: [1, 0],
    oldpickup: [0.2, 0],
    coupe: [0, 0],
    fastback: [0, 0],
    beetle: [0, 0],
    supercar: [0, 0],
  })[model] as [number, number] ?? [0.04, 0.06];

// Shades of the one channel: a hole, a bolt, the white sheeting, ink.
const shades = { hole: "#000", bolt: "#4c4c4c", sheeting: "#808080", ink: "#fff" };
/** The first and the next place of a character on the plate, and their top. */
const places = { first: 52, step: 68, top: 65 };
/** One character of the dies: outer size, and how thick its strokes are. */
const die = { wide: 55, tall: 121, stroke: 14.5 };

/** Corners of a stroke along its middle, some of them with a radius. */
type Line = [x: number, y: number, round?: number][];
const stem: Line = [[7.2, -9], [7.2, 130]],
  right: Line = [[48, -9], [48, 130]],
  ring: Line = [[7, 60], [7, 7, 13], [48, 7, 13], [48, 114, 13], [7, 114, 13], [7, 60]],
  bowl: Line = [[0, 7], [48, 7, 13], [48, 66, 13], [0, 66]];
const dies: Record<string, Line[]> = {
  0: [ring],
  1: [[[9, 23], [24, 23, 9], [35, -9]], [[37, -9], [37, 130]]],
  2: [[[7, 33], [7, 7, 13], [48, 7, 13], [48, 44, 22], [8, 90, 16], [8, 114]], [[0.8, 114], [64, 114]]],
  3: [[[7, 33], [7, 7, 13], [48, 7, 13], [48, 60, 10], [21, 60]], [[21, 60], [48, 60, 10], [48, 114, 13], [7, 114, 13], [7, 88]]],
  4: [[[31, -9], [7, 86], [64, 86]], [[40, 48], [40, 130]]],
  5: [[[53, 7], [8, 7], [8, 53], [48, 53, 13], [48, 114, 13], [7, 114, 13], [7, 88]]],
  6: [[[48, 33], [48, 7, 13], [7, 7, 13], [7, 114, 13], [48, 114, 13], [48, 59, 13], [7, 59]]],
  7: [[[-9, 7], [47, 7], [18, 130]]],
  8: [
    [[27, 7], [47, 7, 13], [47, 60, 12], [8, 60, 12], [8, 7, 13], [27, 7]],
    [[27, 60], [48, 60, 12], [48, 114, 13], [7, 114, 13], [7, 60, 12], [27, 60]],
  ],
  9: [[[7, 88], [7, 114, 13], [48, 114, 13], [48, 7, 13], [7, 7, 13], [7, 62, 13], [48, 62]]],
  A: [[[23, -9], [6, 130]], [[32, -9], [49, 130]], [[12, 85], [43, 85]], [[20, 4], [35, 4]]],
  B: [stem, [[0, 7], [46, 7, 13], [46, 60, 9], [7, 60]], [[7, 60], [48, 60, 9], [48, 114, 13], [0, 114]]],
  C: [[[48, 34], [48, 7, 13], [7, 7, 13], [7, 114, 13], [48, 114, 13], [48, 87]]],
  D: [stem, [[0, 7], [48, 7, 15], [48, 114, 15], [0, 114]]],
  E: [stem, [[0, 7], [64, 7]], [[0, 60], [38, 60]], [[0, 114], [64, 114]]],
  F: [stem, [[0, 7], [64, 7]], [[0, 60], [38, 60]]],
  G: [[[48, 34], [48, 7, 13], [7, 7, 13], [7, 114, 13], [48, 114, 13], [48, 64], [27, 64]]],
  H: [stem, right, [[7, 60], [48, 60]]],
  J: [[[48, -9], [48, 114, 13], [7, 114, 13], [7, 85]]],
  K: [stem, [[51, -9], [9, 73]], [[22, 48], [51, 130]]],
  L: [stem, [[0, 114], [64, 114]]],
  M: [stem, right, [[8, -4], [27.5, 56], [47, -4]]],
  N: [stem, right, [[6, -9], [49, 130]]],
  P: [stem, bowl],
  Q: [ring, [[28, 86], [52, 130]]],
  R: [stem, bowl, [[25, 62], [50, 130]]],
  S: [[[48, 34], [48, 7, 13], [7, 7, 13], [7, 59, 13], [48, 59, 13], [48, 114, 13], [7, 114, 13], [7, 87]]],
  T: [[[-9, 7], [64, 7]], [[27.5, 0], [27.5, 130]]],
  V: [[[5.5, -9], [24, 130]], [[49.5, -9], [31, 130]]],
  W: [[[6, -9], [13, 130]], [[49, -9], [42, 130]], [[11, 130], [27.5, 74], [44, 130]]],
  X: [[[5, -9], [50, 130]], [[50, -9], [5, 130]]],
  Y: [[[4, -9], [27.5, 66], [51, -9]], [[27.5, 60], [27.5, 130]]],
  Z: [[[-9, 7], [64, 7]], [[-9, 114], [64, 114]], [[46, 8], [9, 113]]],
};

type Pen = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

function follow(pen: Pen, line: Line) {
  pen.beginPath();
  line.forEach(([x, y, round], i) => {
    const next = line[i + 1];
    if (!i) pen.moveTo(x, y);
    else if (round && next) pen.arcTo(x, y, next[0], next[1], round);
    else pen.lineTo(x, y);
  });
  pen.stroke();
}

/**
 * The rounded letters of the two small lines, inside a box from the top of an x (0) to the
 * line (1). A bend is an ellipse: middle, radii, and from where to where in degrees.
 */
type Bend = [x: number, y: number, rx: number, ry: number, from: number, to: number];
const o: Bend = [0.5, 0.5, 0.5, 0.5, 0, 360];
const small: Record<string, { lines?: Line[]; bends?: Bend[] }> = {
  Q: { bends: [o], lines: [[[0.68, 0.76], [0.97, 1.02]]] },
  u: { lines: [[[0, 0], [0, 0.5]], [[1, 0], [1, 1]]], bends: [[0.5, 0.5, 0.5, 0.5, 180, 0]] },
  e: { lines: [[[0.04, 0.52], [1, 0.52]]], bends: [[0.5, 0.5, 0.5, 0.5, 0, -315]] },
  é: { lines: [[[0.04, 0.52], [1, 0.52]], [[0.56, -0.42], [0.68, -0.56]]], bends: [[0.5, 0.5, 0.5, 0.5, 0, -315]] },
  b: { lines: [[[0, -0.47], [0, 1]]], bends: [o] },
  c: { bends: [[0.52, 0.5, 0.52, 0.5, -48, -312]] },
  J: { lines: [[[1, -0.5], [1, 0.6]]], bends: [[0.5, 0.6, 0.5, 0.4, 0, 165]] },
  m: { lines: [[[0, 0], [0, 1]], [[0.5, 0.4], [0.5, 1]], [[1, 0.4], [1, 1]]], bends: [[0.25, 0.35, 0.25, 0.35, 180, 360], [0.75, 0.35, 0.25, 0.35, 180, 360]] },
  s: { bends: [[0.5, 0.25, 0.46, 0.25, -30, -270], [0.5, 0.75, 0.5, 0.25, -90, 155]] },
  o: { bends: [o] },
  v: { lines: [[[0, 0], [0.5, 1], [1, 0]]] },
  i: { lines: [[[0.5, 0], [0.5, 1]], [[0.5, -0.5], [0.5, -0.46]]] },
  n: { lines: [[[0, 0], [0, 1]], [[1, 0.5], [1, 1]]], bends: [[0.5, 0.5, 0.5, 0.5, 180, 360]] },
};

/** A letter whose outside lies between two places on the line. */
function letter(pen: Pen, name: string, from: number, to: number, top: number, bottom: number, stroke: number) {
  const half = stroke / 2,
    x = (u: number) => from + half + u * (to - from - stroke),
    y = (v: number) => top + half + v * (bottom - top - stroke);
  pen.lineWidth = stroke;
  const { lines = [], bends = [] } = small[name];
  for (const line of lines) follow(pen, line.map(([u, v]) => [x(u), y(v)]));
  for (const [u, v, a, b, start, end] of bends) {
    const turn = Math.PI / 180;
    pen.beginPath();
    pen.ellipse(x(u), y(v), a * (to - from - stroke), b * (bottom - top - stroke), 0, start * turn, end * turn, name === "u" || end < start);
    pen.stroke();
  }
}

/** The lily of the flag, white on its square of ink. */
function crest(pen: Pen, x: number, y: number) {
  pen.fillStyle = shades.ink;
  pen.beginPath();
  pen.roundRect(x, y, 41, 40, 1.5);
  pen.fill();
  pen.save();
  pen.translate(x + 20.5, y);
  pen.fillStyle = pen.strokeStyle = shades.sheeting;
  pen.lineCap = "round";
  pen.beginPath();
  pen.moveTo(0, 4);
  pen.bezierCurveTo(5.5, 11, 5, 16, 1.8, 26);
  pen.lineTo(-1.8, 26);
  pen.bezierCurveTo(-5, 16, -5.5, 11, 0, 4);
  pen.moveTo(-2, 29.5);
  pen.lineTo(2, 29.5);
  pen.lineTo(1.5, 35);
  pen.lineTo(-1.5, 35);
  pen.fill();
  pen.fillRect(-7, 26.8, 14, 2.4);
  for (const side of [-1, 1]) {
    pen.lineWidth = 3.4;
    pen.beginPath();
    pen.moveTo(side * 4, 25);
    pen.bezierCurveTo(side * 4.5, 14, side * 14, 14, side * 12.6, 22.5);
    pen.stroke();
  }
  pen.restore();
}

/** The plate without its number. */
function blank(pen: Pen) {
  const [wide, high] = plate;
  pen.fillStyle = shades.hole;
  pen.fillRect(0, 0, wide, high);
  pen.fillStyle = shades.sheeting;
  pen.beginPath();
  pen.roundRect(0, 0, wide, high, 17);
  pen.fill();
  pen.strokeStyle = shades.ink;
  pen.lineWidth = 4.6;
  pen.beginPath();
  pen.roundRect(7.5, 7.5, wide - 15, high - 15, 11);
  pen.stroke();
  crest(pen, 153, 15);
  pen.strokeStyle = shades.ink;
  pen.lineCap = pen.lineJoin = "round";
  const word = (text: string, spans: number[][], top: number, bottom: number, stroke: number) =>
    [...text].forEach((c, i) => letter(pen, c, spans[i][0], spans[i][1], top, bottom, stroke));
  letter(pen, "Q", 202, 231.7, 23.6, 55.4, 6.3);
  word("uébec", [[237.5, 257.5], [263, 285], [291, 311.3], [316.5, 338], [342.5, 362]], 32.2, 55.4, 6.3);
  word(
    "Jemesouviens",
    [[121, 137.5], [142.5, 162], [175.5, 203], [207, 227], [238.5, 256], [259, 278], [282.5, 299.5], [303.5, 321.5], [325.5, 330.5], [336, 354], [359, 375.5], [380, 396.5]],
    213, 232.8, 5.4,
  );
  for (const [x, y] of [[106.5, 26], [405.5, 26], [105, 230], [409, 230]]) {
    pen.fillStyle = shades.hole;
    pen.beginPath();
    pen.roundRect(x - 10, y - 5.5, 20, 11, 5.5);
    pen.fill();
    // Two bolts hold it at the top.
    if (y > 100) continue;
    pen.beginPath();
    pen.arc(x, y, 9.5, 0, 7);
    pen.fill();
    pen.fillStyle = shades.bolt;
    pen.beginPath();
    pen.arc(x, y, 7.5, 0, 7);
    pen.fill();
  }
}

/** The plate and its dies, as drawn: 0 is a hole, a half the sheeting and one ink. */
export function plateDrawing() {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = sheet;
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  pen.fillStyle = shades.sheeting;
  pen.fillRect(0, 0, canvas.width, canvas.height);
  blank(pen);
  pen.strokeStyle = shades.ink;
  pen.lineCap = "butt";
  pen.lineJoin = "miter";
  pen.lineWidth = die.stroke;
  for (const c of characters) {
    const n = tileOf(c);
    pen.save();
    pen.translate(
      (n % across) * tile[0] + (tile[0] - die.wide) / 2,
      Math.floor(n / across) * tile[1] + (tile[1] - die.tall) / 2,
    );
    pen.beginPath();
    pen.rect(0, 0, die.wide, die.tall);
    pen.clip();
    for (const line of dies[c]) follow(pen, line);
    pen.restore();
  }
  return pen.getImageData(0, 0, canvas.width, canvas.height);
}

/** Québec plates: one picture of the blank and the dies, and the numbers to stamp with them. */
export function licencePlates() {
  const { data, width, height } = plateDrawing();
  const drawn = new T.DataTexture(
    Uint8Array.from({ length: width * height }, (_, i) => data[i * 4]),
    width,
    height,
    T.RedFormat,
  );
  drawn.magFilter = T.LinearFilter;
  drawn.minFilter = T.LinearMipmapLinearFilter;
  drawn.generateMipmaps = true;
  drawn.anisotropy = 8;
  const numbers = new T.DataTexture(serialTable(serials()), 8, series * 4, T.RedIntegerFormat, T.UnsignedByteType);
  numbers.internalFormat = "R8UI";
  drawn.needsUpdate = numbers.needsUpdate = true;
  return { drawn: shownOnce(drawn), numbers: shownOnce(numbers) };
}

/** Picks the plate of a car from its seed, by the shares of its model. A cab is a commercial car. */
export const plateChoice = `
  int plateOf(float seed,vec2 permit,bool cab){
    uint lot=uint(seed*4096.)*2654435761u;
    bool trade=cab||float(lot>>24)<permit.x*256., green=float((lot>>16)&255u)<permit.y*256.;
    return (trade?${2 * series}:0)+(green?${series}:0)+int((lot>>7)%${series}u);
  }
`;

const [sheetWide, sheetHigh] = sheet;
const gap = (tile[1] - die.tall) / 2;
/** Reads a stamped plate. Places on it go from its upper left corner, 512 by 256. */
export const plateReading = `
  uniform sampler2D plates;
  uniform highp usampler2D serials;
  // 0 is a hole, a half the white sheeting, 1 ink.
  float stamped(vec2 at,vec2 dx,vec2 dy,int row){
    const vec2 sheet=vec2(${sheetWide}.,${sheetHigh}.);
    at=clamp(at,vec2(.5),vec2(${plate[0] - 0.5},${plate[1] - 0.5}));
    float ink=textureGrad(plates,at/sheet,dx/sheet,dy/sheet).r;
    float place=clamp(floor((at.x-${places.first - tile[0] / 2}.)/${places.step}.),0.,6.);
    vec2 own=at-vec2(${places.first - tile[0] / 2}.+place*${places.step}.,${(places.top - gap).toFixed(1)});
    if(own.x>.5&&own.y>.5&&own.x<${tile[0]}.-.5&&own.y<${tile[1]}.-.5){
      int die=int(texelFetch(serials,ivec2(int(place),row),0).r);
      if(die>0) ink=max(ink,textureGrad(plates,(vec2(die%${across},die/${across})*vec2(${tile[0]}.,${tile[1]}.)+own)/sheet,dx/sheet,dy/sheet).r);
    }
    return ink;
  }
  vec3 plateColour(float ink,int row){
    vec3 dye=texelFetch(serials,ivec2(7,row),0).r>0u?vec3(.0035,.075,.014):vec3(.0085,.019,.08);
    // Mixed as the eye sees it, or thin dark strokes on white would fade with distance.
    float share=clamp(ink*2.-1.,0.,1.); share*=2.-share;
    return ink>.5?mix(vec3(.76,.775,.77),dye,share):mix(vec3(.012),vec3(.76,.775,.77),ink*2.);
  }
`;
