// Plates follow the Ville de Montréal sign catalogue: 300 x 450 mm, or 300 x 600 mm
// for resident permits and reserved spaces, and 300 x 750 mm for the longest messages.
import type { Plate } from "./curb";
export type Design = {
  rule: "noParking" | "noStopping" | "parking";
  lines: { text: string; small: boolean }[];
  symbol?: "wheelchair" | "electric";
  permit: boolean;
};
export const plateWidth = 0.3;
export const tallestPlate = 0.75;
/** Rows of words that the tallest plate has room for. */
const mostRows = 7;
// Drawing units across a plate.
export const plateUnits = 192;
const black = "#1c1a1b",
  red = "#e3222b",
  green = "#3bb14a";
const month =
  "(?:JANV?|FEVR?|MARS|AVRIL|MAI|JUIN|JUILLET|AOUT|SEPT|OCT|NOV|DEC)";
const season = new RegExp(
  `(?:\\d+ )?${month} (?:A|AU) (?:\\d+ )?${month}`,
);
const accents: [RegExp, string][] = [
  [/^MAR$/, "MARDI"],
  [/\bEXC?EPTE\b/g, "EXCEPTÉ"],
  [/\bRESERVE\b/g, "RÉSERVÉ"],
  [/\bVEHICULES\b/g, "VÉHICULES"],
  [/\bEMPLOYES\b/g, "EMPLOYÉS"],
  [/\bL'EDIFICE\b/g, "L'ÉDIFICE"],
  [/\bDEBARCADERE\b/g, "DÉBARCADÈRE"],
  [/D'ECOLES?\b/g, "D'ÉCOLE"],
  [/\bCOTES\b/g, "CÔTÉS"],
  [/\bDEC\b/g, "DÉC."],
  [/\bSEPT\b/g, "SEPT."],
  [/ A /g, " À "],
  [/^A /, "À "],
];
function spell(text: string) {
  return accents.reduce((t, [from, to]) => t.replace(from, to), text);
}
function wrap(text: string) {
  const rows: string[] = [];
  for (const word of text.split(" ")) {
    const last = rows.at(-1);
    if (last && last !== "EXCEPTE" && last.length + word.length < 12) rows[rows.length - 1] += " " + word;
    else rows.push(word);
  }
  return rows;
}
export function plateDesign(record: string): Design {
  const rule = record.startsWith("\\A")
    ? "noStopping"
    : record.startsWith("P")
      ? "parking"
      : "noParking";
  let text = record
    .replace(/^\\?[PA]\s*/, "")
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/(\d)H/g, "$1h")
    .replace(/\./g, " ")
    .replace(/(\dh) (\d\d)(?= |$)/g, "$1$2")
    .replace(/\s+/g, " ")
    .trim();
  const take = (pattern: RegExp) => {
    const found = text.match(pattern)?.[0];
    if (found) text = text.replace(pattern, " ").replace(/\s+/g, " ").trim();
    return found;
  };
  const permit = !!take(/EXCEPTE S3R( \(\d SECTEURS\))?/);
  const wheelchair = take(/(EXC?EPTE|RESERVE) HANDICAPES( \(PICTO\))?/);
  const electric = take(/PICTOGRAMME VOITURE ELECTRIQUE( -)?/);
  take(/\(?EN TOUT TEMPS\)?/);
  const lines: Design["lines"] = [];
  const add = (row: string, small = false) =>
    lines.push({ text: spell(row), small });
  const limit = rule === "parking" && take(/^\d+ MIN\b|^\d+h(?= |$)/);
  if (limit) add(limit.replace(/^0/, "").replace("MIN", "min").replace(/h$/, " h"));
  if (take(/EXCEPTE LIVRAISON/)) {
    add("LIVRAISON");
    add("SEULEMENT");
  }
  const dates = take(season);
  const hours = /\d+h\d* ?(?:-|A) ?\d+h?\d*/;
  const days = "(?:LUN|MAR|MER|JEU|VEN|SAM|DIM)[A-Z]*";
  // Anything left before the first hour, such as a loading zone, stays on top.
  const token = new RegExp(
    `${hours.source}|${days} (?:A|AU) ${days}|${days}|JOURS D'ECOLES?`,
    "g",
  );
  let end = 0;
  const words = (part: string) => {
    const rest = part.replace(/\bET\b/g, " ").replace(/\s+/g, " ").replace(/^[ ,;-]+|[ ,;-]+$/g, "");
    if (rest) wrap(rest).forEach((r) => add(r));
  };
  for (const match of text.matchAll(token)) {
    words(text.slice(end, match.index));
    end = match.index + match[0].length;
    if (/^\d/.test(match[0])) {
      const [from, to] = match[0].split(/ ?(?:-|A) ?/);
      const hour = (h: string) =>
        h.replace(/^0(?=\d)/, "") + (h.includes("h") ? "" : "h");
      add(hour(from) + " - " + hour(to));
    } else if (match[0].startsWith("JOURS")) {
      add("JOURS");
      add("D'ECOLE");
    } else {
      const span = match[0].split(/ AU? /);
      add(span.length > 1 ? span.map((d) => d.slice(0, 3)).join(" A ") : span[0]);
    }
  }
  words(text.slice(end));
  if (dates) add(dates, true);
  // Several short days share a line, as on the posted plates.
  for (let i = lines.length - 1; i > 0 && lines.length > 5; i--) {
    const day = /^(LUN|MAR|MER|JEU|VEN|SAM|DIM)( \S+)?$/;
    if (day.test(lines[i].text) && /^\w{3}$/.test(lines[i - 1].text)) {
      lines[i - 1].text += " " + lines[i].text;
      lines.splice(i, 1);
    }
  }
  // The longest messages keep their words in order on fewer and wider rows, with the time limit on its own.
  while (lines.length > mostRows) {
    const wide = (i: number) => lines[i].text.length + lines[i + 1].text.length;
    let at = limit ? 1 : 0;
    for (let i = at; i < lines.length - 1; i++) if (wide(i) < wide(at)) at = i;
    lines.splice(at, 2, { text: `${lines[at].text} ${lines[at + 1].text}`, small: lines[at].small && lines[at + 1].small });
  }
  return {
    rule,
    lines,
    permit,
    symbol: wheelchair ? "wheelchair" : electric ? "electric" : undefined,
  };
}
/** Metres from the top to the bottom of the plate. */
export function plateHeight(d: Design) {
  if (d.lines.length > 6) return 0.75;
  return d.symbol || (d.permit && d.lines.length) || d.lines.length > 4
    ? 0.6
    : 0.45;
}
type Context = CanvasRenderingContext2D;
function lettering(
  c: Context,
  text: string,
  x: number,
  y: number,
  size: number,
  width: number,
) {
  // The plates use a condensed bold, with the linking word in small capitals.
  const parts = text.split(/(?<= )(?=À |AU |ET )|(?<=(?:^| )(?:À|AU|ET)(?= ))/);
  const font = (part: string) =>
    "bold " + size * (/^(À|AU|ET)$/.test(part.trim()) ? 0.66 : 1) + "px Arial, Helvetica, sans-serif";
  const sizes = parts.map((part) => {
    c.font = font(part);
    return c.measureText(part).width;
  });
  const total = sizes.reduce((a, b) => a + b, 0);
  const squeeze = Math.min(0.82, width / total);
  c.save();
  c.translate(x - (total * squeeze) / 2, y + size * 0.36);
  c.scale(squeeze, 1);
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  let at = 0;
  parts.forEach((part, i) => {
    c.font = font(part);
    c.fillText(part, at, 0);
    at += sizes[i];
  });
  c.restore();
}
function letterP(c: Context, x: number, y: number, height: number, weight: number) {
  const bowl = height * 0.56;
  c.lineWidth = weight;
  c.lineJoin = "miter";
  c.strokeStyle = black;
  const left = x - height * 0.27 + weight / 2,
    top = y - height / 2 + weight / 2;
  const radius = (bowl - weight) / 2;
  c.beginPath();
  c.moveTo(left, y + height / 2);
  c.lineTo(left, top);
  c.lineTo(left + height * 0.22, top);
  c.arc(left + height * 0.22, top + radius, radius, -Math.PI / 2, Math.PI / 2);
  c.lineTo(left, top + 2 * radius);
  c.stroke();
}
function ring(c: Context, x: number, y: number, r: number, color: string) {
  c.strokeStyle = color;
  c.lineWidth = r * 0.23;
  c.beginPath();
  c.arc(x, y, r * 0.885, 0, 2 * Math.PI);
  c.stroke();
}
function prohibition(c: Context, x: number, y: number, r: number, stopping: boolean) {
  if (stopping) {
    c.fillStyle = black;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) * Math.PI) / 4;
      c.lineTo(x + Math.cos(a) * r * 0.63, y + Math.sin(a) * r * 0.63);
    }
    c.fill();
  } else letterP(c, x, y, r * 1.02, r * 0.18);
  const reach = r * 0.8 * Math.SQRT1_2;
  for (const [color, width] of [
    ["#ffffff", 0.23],
    [red, 0.155],
  ] as const) {
    c.strokeStyle = color;
    c.lineWidth = r * width;
    c.beginPath();
    c.moveTo(x - reach, y - reach);
    c.lineTo(x + reach, y + reach);
    c.stroke();
  }
  ring(c, x, y, r, red);
}
function wheelchair(c: Context, x: number, y: number, r: number) {
  const k = r / 58;
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  c.fillStyle = c.strokeStyle = black;
  c.beginPath();
  c.arc(-8, -32, 6, 0, 2 * Math.PI);
  c.fill();
  c.lineWidth = 7;
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(-7, -23);
  c.lineTo(-5, 3);
  c.lineTo(15, 3);
  c.lineTo(23, 23);
  c.lineTo(31, 20);
  c.moveTo(-6, -10);
  c.lineTo(11, -10);
  c.stroke();
  c.lineWidth = 5;
  c.beginPath();
  c.arc(-4, 12, 20, -0.05 * Math.PI, 1.32 * Math.PI);
  c.stroke();
  c.restore();
}
function electricCar(c: Context, x: number, y: number, r: number) {
  const k = r / 58;
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  c.fillStyle = green;
  c.beginPath();
  c.roundRect(-33, -7, 66, 22, 7);
  c.fill();
  c.beginPath();
  c.moveTo(-25, -5);
  c.lineTo(-15, -23);
  c.lineTo(15, -23);
  c.lineTo(25, -5);
  c.fill();
  c.fillRect(-29, 12, 13, 12);
  c.fillRect(16, 12, 13, 12);
  c.fillStyle = "#ffffff";
  c.beginPath();
  c.moveTo(4, -19);
  c.lineTo(-9, 1);
  c.lineTo(-1, 1);
  c.lineTo(-4, 13);
  c.lineTo(9, -5);
  c.lineTo(1, -5);
  c.fill();
  c.restore();
}
function permitBlock(c: Context, top: number, sector?: number) {
  c.fillStyle = black;
  ["EXCEPTÉ", "VÉHICULES", "MUNIS D'UN", "PERMIS"].forEach((row, i) =>
    lettering(c, row, 54, top + 8 + i * 15.5, 15, 80),
  );
  c.fillStyle = red;
  c.fillRect(98, top, 77, 62);
  c.strokeStyle = black;
  c.lineWidth = 1.5;
  c.strokeRect(98, top, 77, 62);
  c.fillStyle = "#ffffff";
  lettering(c, "SECTEUR", 136.5, top + (sector ? 14 : 31), sector ? 17 : 20, 67);
  if (sector) lettering(c, String(sector), 136.5, top + 40, 40, 67);
}
function direction(c: Context, code: number, y: number) {
  const left = code === 2 || code === 8,
    right = code === 3 || code === 8;
  c.fillStyle = black;
  c.fillRect(left ? 52 : 36, y - 4, 120 - (left ? 16 : 0) - (right ? 16 : 0), 8);
  for (const k of [left ? -1 : 0, right ? 1 : 0]) {
    if (!k) continue;
    c.beginPath();
    c.moveTo(96 + k * 62, y);
    c.lineTo(96 + k * 36, y - 12);
    c.lineTo(96 + k * 36, y + 12);
    c.fill();
  }
}
/** Paint one plate from the top left corner, leaving its rounded corners clear. */
export function drawSign(c: Context, s: Plate) {
  const d = plateDesign(s.text);
  const bottom = (plateHeight(d) / plateWidth) * plateUnits;
  c.fillStyle = "#fdfdfb";
  c.beginPath();
  c.roundRect(0, 0, plateUnits, bottom, 28);
  c.fill();
  c.strokeStyle = black;
  c.lineWidth = 6;
  c.beginPath();
  c.roundRect(7, 7, plateUnits - 14, bottom - 14, 23);
  c.stroke();
  const crowded = d.lines.length + (s.arrow ? 0.7 : 0) > 3.8;
  let r = d.symbol ? 56 : crowded && bottom < 300 ? 50 : 62;
  let top: number;
  if (d.rule === "parking") {
    const height = crowded ? 66 : 84;
    letterP(c, 98, 20 + height / 2, height, height * 0.17);
    top = 26 + height;
  } else {
    prohibition(c, 96, r + 17, r, d.rule === "noStopping");
    top = 2 * r + 22;
  }
  let lines = d.lines;
  if (d.symbol === "electric") {
    c.fillStyle = black;
    lettering(c, "EXCEPTÉ", 96, top + 18, 30, 158);
    top += 36;
    lines = lines.filter((l) => l.text !== "EXCEPTÉ");
  }
  if (d.symbol) {
    ring(c, 96, top + r + 3, r, green);
    (d.symbol === "wheelchair" ? wheelchair : electricCar)(c, 96, top + r + 3, r);
    top += 2 * r + 8;
  }
  let floor = bottom - 16;
  if (s.arrow) {
    direction(c, s.arrow, bottom - 28);
    floor -= 28;
  }
  if (d.permit) {
    const block = lines.length ? Math.min(floor - 66, bottom - 138) : top + 8;
    permitBlock(c, block, s.sector);
    floor = block - 6;
  }
  const weight = lines.reduce((n, l) => n + (l.small ? 0.7 : 1), 0);
  const unit = Math.min(44, (floor - top) / Math.max(1, weight));
  // Short messages sit under the symbol. The rest of the plate stays blank.
  let y = top + Math.min(10, (floor - top - unit * weight) / 2);
  c.fillStyle = black;
  for (const l of lines) {
    const tall = unit * (l.small ? 0.7 : 1);
    lettering(c, l.text, 96, y + tall / 2, tall * 0.98, 158);
    y += tall;
  }
}
