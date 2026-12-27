import type { Portrait } from "./shopPortraits";
import { paint } from "./shopInk.ts";

type Bay = Portrait["bays"][number];
type Signs = NonNullable<Portrait["signs"]>;
type Rect = Bay["at"];
/** One of the shops that people name when they speak of a neighbourhood. */
export type Emblem = {
  number: number;
  /** Words of its name in the city's survey, plain and in small letters. */
  name: string;
  /** Metres between the ends of the front as it stands. */
  wide: number;
  /** Its front on a wall `w` metres wide, with nothing above `most`. */
  front: (w: number, most: number) => Portrait;
};

const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, " ").toLowerCase().trim();

/** Large walls of brick look redder under the sun of the map than in a photo: they get some of the grey of its mortar. */
const aged = (brick: string) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(brick.slice(i, i + 2), 16) * 0.7 + 134 * 0.3).toString(16).padStart(2, "0")).join("");

// One part of a front: what it is, where it ends, and the height of its foot and head.
type Part = [kind: Bay["kind"] | "poster", to: number, low?: number, high?: number, more?: Partial<Bay>];
type Look = Omit<Portrait, "seen" | "bays" | "frame"> & { frame: string; thick?: 1 };

/**
 * A front drawn by hand from street photos, in metres from its left end and from the sidewalk.
 * On a longer wall the windows grow and the doors stay as they are.
 */
function emblem(number: number, name: string, foot: number, parts: Part[], { frame, thick, ...look }: Look): Emblem {
  const wide = parts[parts.length - 1][1];
  const front = (w: number, most: number): Portrait => {
    const tall = Math.max(foot, look.fascia?.[1] ?? 0, look.awning?.at[3] ?? 0, ...(look.signs ?? []).map((s) => s.at[3]));
    const up = Math.min(1, most / tall);
    // The walls and doors keep their width while the windows have room for the difference.
    const loose = parts.map(([kind, to], i) => (kind === "window" ? to - (parts[i - 1]?.[1] ?? 0) : 0));
    const glass = loose.reduce((a, b) => a + b, 0);
    const grow = glass ? (glass + w - wide) / glass : 0;
    const each = grow > 0.6 && grow < 2.2;
    const ends = [0];
    parts.forEach(([, to], i) => ends.push(ends[i] + (each ? (to - (parts[i - 1]?.[1] ?? 0)) + loose[i] * (grow - 1) : ((to - (parts[i - 1]?.[1] ?? 0)) * w) / wide)));
    const along = (x: number) => {
      const i = Math.max(0, parts.findIndex(([, to]) => x <= to + 1e-9));
      const from = parts[i - 1]?.[1] ?? 0;
      return ends[i] + ((Math.max(0, Math.min(wide, x)) - from) / (parts[i][1] - from)) * (ends[i + 1] - ends[i]);
    };
    const put = ([l, r, b, t]: Rect): Rect => [along(l), along(r), b * up, t * up];
    return {
      ...look,
      seen: "",
      frame: thick ? [frame, 1] : [frame],
      bays: parts.map(([kind, , low = 0, high = foot, more], i): Bay => ({
        ...more,
        kind: kind === "poster" ? "window" : kind,
        at: [ends[i], ends[i + 1], low * up, high * up],
        ...(more?.rail ? { rail: more.rail * up } : {}),
        ...(kind === "poster" ? { cover: more?.cover ?? ["posters", 1, "#2c2a30"] } : {}),
      })),
      ...(look.cladding ? { cladding: [look.cladding[0], paint(look.cladding[0] === "brick" ? aged(look.cladding[1]) : look.cladding[1])] } : {}),
      ...(look.fascia ? { fascia: [look.fascia[0] * up, look.fascia[1] * up, paint(look.fascia[2]), look.fascia[3]] } : {}),
      ...(look.signs ? { signs: look.signs.map((s) => ({ ...s, ...(s.board ? { board: paint(s.board) } : {}), at: s.type === "blade" ? hung(put(s.at), s.at, w) : put(s.at) })) } : {}),
      ...(look.awning ? { awning: { ...look.awning, color: paint(look.awning.color), at: put(look.awning.at) } } : {}),
      ...(look.lamps ? { lamps: (look.lamps[3] ? [look.lamps[0], look.lamps[1], look.lamps[2], look.lamps[3] * up] : look.lamps) as Portrait["lamps"] } : {}),
      ...(look.outside ? { outside: look.outside.map(([kind, l, r, color]) => [kind, along(l), along(r), color] as [string, number, number, string]) } : {}),
    };
  };
  return { number, name, wide, front };
}
// A sign over the sidewalk keeps its shape.
const hung = ([l, , b, t]: Rect, [l0, r0]: Rect, w: number): Rect => [Math.min(l, w - (r0 - l0)), Math.min(l, w - (r0 - l0)) + r0 - l0, b, t];

type Sign = Signs[number];
/** A sign with a drawing of its own on the sheet that `chains/print.cjs` lays out. */
const drawn = (key: string, type: Sign["type"], at: Rect, text: string, ink: string, board?: string, edge?: string): Sign => ({ type, at, ink, font: `drawn:${key}`, text, ...(board ? { board } : {}), ...(edge ? { edge } : {}) });
const lettered = (type: Sign["type"], at: Rect, text: string, font: string, ink: string, more: Partial<Sign> = {}): Sign => ({ type, at, ink, font, text, ...more });

const black = "#1f2022",
  steel = "#a9adaf",
  white = "#eceae3";
// Read by eye from street photos of 2023 to 2026: see licenses.txt.
export const emblems: Emblem[] = [
  // La Petite-Patrie
  emblem(6896, "milano", 3.2, [["pier", 0.35], ["door", 1.45, 0.1, 3.2, { rail: 2.3 }], ["window", 6.1, 0.75, 3.2, { panes: 3 }], ["pier", 6.3], ["door", 7.3, 0.1, 3.2, { rail: 2.7, leaf: "#8a9399" }], ["pier", 7.7]], {
    frame: black, cladding: ["stone", "#b9b5a9"], fascia: [3.25, 4.45, "#c9673a", "panel"],
    signs: [drawn("milano", "box", [0.05, 7.65, 3.28, 4.42], "Milano", "#d81f34", "#e0682c", white), drawn("milano", "blade", [0.1, 0.9, 3.4, 4.3], "Milano", "#d81f34", white)],
    outside: [["stall", 2.2, 5.6, "#3f6b3a"]],
  }),
  emblem(6840, "cafe italia", 3, [["pier", 0.35], ["door", 1.3, 0.35, 3, { rail: 2.45, leaf: white }], ["pier", 1.6], ["window", 4, 0.75, 3], ["pier", 4.1], ["door", 5, 0.35, 3, { rail: 2.6, leaf: "#e2ded2" }], ["pier", 5.15], ["window", 7.45, 0.75, 3], ["pier", 7.8]], {
    frame: "#dcd8cc", cladding: ["brick", "#d9d5c8"],
    signs: [drawn("caffe-italia", "box", [0.2, 7.6, 3.1, 3.95], "Caffè Italia", "#c3202c", "#f1efe7", "#8d9091")],
    outside: [["bench", 2, 3.6, "#5a4a3a"]],
  }),
  emblem(6631, "vices et versa", 2.75, [["pier", 0.1], ["door", 1, 0.3, 2.75, { leaf: steel }], ["pier", 1.15], ["door", 2.1, 0.3, 2.75, { leaf: steel }], ["pier", 2.25], ["window", 7, 0.5, 2.75, { panes: 3 }], ["pier", 7.5]], {
    frame: "#4a3a2c", cladding: ["wood", "#8a6a48"], fascia: [2.8, 4.2, "#7d5f40", "wood"],
    signs: [drawn("vices-versa", "awning", [3, 6.2, 2.75, 3.1], "Vices & Versa", "#7b7466")],
    awning: { at: [1.6, 7.1, 2.75, 3.8], out: 1.3, shape: "sloped", color: "#e6d6b0" },
    outside: [["planter", 2.4, 3.3, "#8a6a48"], ["planter", 3.7, 4.7, "#8a6a48"], ["planter", 5.2, 6.1, "#8a6a48"], ["board", 1.3, 1.9, "#26352c"]],
  }),
  emblem(6851, "dante", 3.45, [["pier", 0.6], ["window", 1.7, 1.2, 3.35, { rail: 2.3 }], ["pier", 3.3], ["door", 4.3, 0.45, 3.35, { rail: 2.7, leaf: "#1d1d1f" }], ["pier", 4.85], ["door", 5.85, 0.45, 3.35, { rail: 2.7, leaf: "#1d1d1f" }], ["pier", 6.2], ["door", 7.2, 0.45, 3.35, { rail: 2.7, leaf: "#1d1d1f" }], ["pier", 9.1], ["window", 13, 1, 3.45, { panes: 2, base: black, cover: ["film", 0.35, "#e8e6df"] }], ["pier", 13.2]], {
    frame: black, cladding: ["brick", "#b98a6a"],
    signs: [drawn("dante", "board", [9, 13.1, 3.6, 4.35], "Dante", "#f3d72a", "#26272a", "#26272a")],
    outside: [["bench", 0.4, 2.3, "#e2c21c"], ["planter", 2.4, 3.1, "#b3543a"], ["planter", 9.1, 9.9, "#b3543a"], ["planter", 10.4, 12.6, "#2e2f31"]],
  }),
  emblem(2396, "cinema beaubien", 2.7, [["pier", 0.1], ["window", 4, 0.65, 2.7, { panes: 2 }], ["door", 5, 0, 2.7, { rail: 2.25, leaf: "#d8d8d4" }], ["pier", 6], ["double_door", 7.8, 0, 2.7, { leaf: "#4a4038" }], ["pier", 8.6], ["poster", 9.8, 0.7, 2.6], ["pier", 10.2], ["poster", 11.4, 0.7, 2.6], ["pier", 11.9]], {
    frame: "#cfcfc8", cladding: ["stone", "#c6b79a"], fascia: [2.8, 3.3, "#c6b79a", "stone"],
    signs: [lettered("box", [0.6, 9.6, 3.35, 4.2], "CINÉMA BEAUBIEN", "condensed", "#1c2f5e", { board: "#f3f2ec", edge: "#2b3f73" })],
    outside: [["bench", 9, 10.8, "#5b5d5f"]],
  }),
  emblem(6705, "roi du smoked meat", 3.15, [["pier", 0.3], ["window", 5.5, 0.5, 3.15, { panes: 3, base: "#323437", cover: ["posters", 0.3, "#f0ead8"] }], ["pier", 5.65], ["double_door", 7.5, 0.05, 3.1, { rail: 2.5, back: 0.9, leaf: black }], ["pier", 7.8]], {
    frame: "#9f1f22", cladding: ["stone", "#3a3c3f"], fascia: [3.2, 4.2, "#c01a22", "metal"],
    signs: [
      drawn("roi-smoked-meat", "box", [0.35, 7.45, 3.24, 4.16], "Le Roi du Smoked Meat", "#cf1420", "#f7f5ef", "#c01a22"),
      drawn("roi-smoked-meat", "blade", [0.1, 0.95, 2.55, 3.4], "Le Roi du Smoked Meat", "#cf1420", "#f7f5ef"),
      lettered("window", [6, 7.1, 2.55, 2.9], "6705", "sans", "#f1efe8"),
    ],
    outside: [["board", 6.6, 7.3, "#26352c"]],
  }),
  emblem(6230, "montreal plaza", 2.75, [["pier", 0.9], ["door", 1.9, 0.2, 2.75, { rail: 1.6, leaf: "#171718" }], ["pier", 2.3], ["double_door", 3.9, 0.2, 2.75, { rail: 2.1, leaf: "#171718" }], ["pier", 4.4], ["window", 7.1, 0.35, 2.75, { panes: 6, rail: 1.1, base: "#171718" }], ["pier", 7.7], ["window", 10.4, 0.35, 2.75, { panes: 6, rail: 1.1, base: "#171718" }], ["pier", 10.8]], {
    frame: "#171718", cladding: ["brick", "#d6d5cf"], fascia: [2.8, 3.5, "#cfcfca", "brick"],
    signs: [drawn("montreal-plaza", "box", [3.98, 4.34, 1.75, 2.25], "MP", "#ff3b30", "#141416"), lettered("letters", [7.9, 10.2, 2.95, 3.25], "MONTRÉAL PLAZA", "light", "#2a2b2d")],
  }),
  emblem(6956, "chez tousignant", 3, [["pier", 0.4], ["window", 3, 0.9, 3, { panes: 2 }], ["pier", 3.15], ["door", 4.1, 0, 3, { rail: 2.3, leaf: "#d5d3cb" }], ["pier", 4.25], ["window", 7.2, 0.9, 3, { panes: 2 }], ["pier", 7.6]], {
    frame: "#d5d3cb", cladding: ["brick", "#e4e2da"], fascia: [3.05, 3.65, "#e4e2da", "panel"],
    signs: [lettered("letters", [1.4, 6.2, 3.1, 3.6], "Chez Tousignant", "script", "#c8202a"), lettered("window", [0.7, 2.5, 1.9, 2.3], "Casse-croûte", "script", "#f4f2ea")],
    outside: [["tables", 0.6, 2.8, "#c8202a"]],
  }),
  emblem(150, "mon lapin", 3.05, [["pier", 0.2], ["window", 2.6, 0.75, 3.05, { panes: 2, base: "#26272a" }], ["pier", 2.7], ["door", 3.6, 0.1, 3.05, { rail: 2.4, leaf: steel }], ["pier", 3.9], ["door", 4.7, 0.1, 3.05, { rail: 2.4, leaf: steel }], ["pier", 4.8], ["window", 7.4, 0.75, 3.05, { panes: 2, base: "#26272a" }], ["pier", 7.6]], {
    frame: "#8f9496", cladding: ["panel", "#33353a"], fascia: [3.1, 3.65, "#2e3035", "panel"],
    signs: [lettered("window", [1.4, 2.4, 1.05, 1.3], "mon lapin", "light", "#f3f1ea"), lettered("window", [6, 7.1, 1.05, 1.3], "mon lapin", "light", "#f3f1ea")],
    outside: [["planter", 2.9, 4.6, "#4d6a3c"], ["tables", 5, 7.2, "#6b5a44"]],
  }),
  emblem(32, "notre dame des quilles", 3, [["pier", 0.3], ["door", 1, 0.3, 3, { rail: 2.5, leaf: white }], ["pier", 1.4], ["door", 2.1, 0.3, 3, { rail: 2.5, leaf: white }], ["pier", 2.35], ["window", 4, 1.1, 2.8], ["door", 4.8, 0.3, 3, { rail: 2.5, leaf: white }], ["pier", 5.5], ["door", 6.2, 0.3, 3, { rail: 2.4, leaf: white }], ["pier", 6.5], ["window", 8, 1, 3, { panes: 3 }], ["pier", 8.4], ["door", 9.2, 0.3, 3, { rail: 2.4, leaf: white }], ["pier", 9.4], ["window", 11, 1, 3, { panes: 3 }], ["pier", 11.4]], {
    frame: white, cladding: ["brick", "#5d4238"],
    signs: [lettered("window", [2.55, 3.85, 2, 2.4], "NDQ", "heavy", "#f3e9c6"), lettered("board", [2.4, 4.75, 3.08, 3.5], "Notre-Dame-des-Quilles", "script", "#f6efd9", { board: "#7fb79c", edge: "#5f9a80" })],
    outside: [["fence", 0.2, 5, "#b59a68"], ["fence", 5.8, 11.2, "#b59a68"], ["planter", 0.6, 3.6, "#7fb79c"], ["planter", 5, 9.6, "#7fb79c"]],
  }),
  emblem(1039, "isle de garde", 2.4, [["pier", 0.35], ["window", 4.85, 0.5, 2.4, { panes: 6, base: "#232427" }], ["pier", 5], ["double_door", 6.7, 0, 2.4, { back: 0.8, leaf: "#1b1c1e" }], ["pier", 7.2]], {
    frame: "#2a2b2e", thick: 1, cladding: ["wood", "#2b2c30"], fascia: [2.45, 3.7, "#26272b", "wood"],
    signs: [lettered("letters", [2.2, 5, 2.85, 3.3], "ISLE DE GARDE", "serif", "#b9ac8c")],
    lamps: ["gooseneck", 4, "#2b2c2e", 3.75],
  }),
  emblem(6330, "raffin", 3.35, [["pier", 1.3], ["double_door", 2.85, 0, 3.35, { rail: 1.9, leaf: "#8c9093" }], ["window", 5.2, 0.1, 3.35, { panes: 2, rail: 2.6, cover: ["posters", 0.3, "#c9b48c"] }], ["pier", 5.5], ["poster", 6.55, 0.1, 3.35, { cover: ["film", 1, "#7f8a92"] }], ["pier", 6.9]], {
    frame: "#8c9093", cladding: ["metal", "#a4a9ab"], fascia: [3.4, 3.7, "#a4a9ab", "metal"],
    signs: [drawn("raffin", "letters", [0.05, 1.28, 2.6, 3.25], "Raffin", "#8f1f25"), lettered("window", [3, 4, 0.35, 0.65], "Raffin", "serif", "#1d1d1f"), lettered("window", [4.15, 5.1, 0.35, 0.65], "Raffin", "serif", "#1d1d1f")],
  }),
  emblem(48, "impasto", 3.3, [["pier", 0.25], ["window", 1.9, 0.5, 3.3, { panes: 2, rail: 2.7 }], ["pier", 2.5], ["door", 3.4, 0, 3.3, { rail: 2.4, leaf: "#26332f" }], ["pier", 3.8], ["window", 5.5, 0.5, 3.3, { panes: 2 }], ["pier", 5.8], ["door", 6.7, 0, 3.3, { rail: 2.4, leaf: "#26332f" }], ["pier", 7.1]], {
    frame: "#26332f", cladding: ["panel", "#2c3a37"], fascia: [3.35, 4.1, "#2a3835", "panel"],
    signs: [lettered("letters", [0.4, 1.8, 3.58, 3.85], "IMPASTO", "sans", "#e9e7de"), lettered("letters", [4.9, 6.4, 3.58, 3.85], "IMPASTO", "sans", "#e9e7de")],
    outside: [["planter", 0, 0.7, "#8a4a36"], ["tables", 3.9, 5.6, "#4a4d4f"]],
  }),
  emblem(220, "hamel", 3.2, [["pier", 0.2], ["window", 3.2, 0.7, 3.2, { panes: 2, cover: ["posters", 0.3, "#e6c65a"] }], ["double_door", 4.9, 0, 3.2, { rail: 2.4, leaf: "#3a3f3a" }], ["window", 7.2, 0.7, 3.2, { panes: 2, cover: ["posters", 0.3, "#e6c65a"] }], ["pier", 7.5]], {
    frame: "#3a3f3a", cladding: ["panel", "#5b5a50"], fascia: [3.4, 3.95, "#6a6d66", "panel"],
    signs: [drawn("hamel", "letters", [1.8, 6.8, 3.44, 3.92], "La fromagerie Hamel", "#efe9d2")],
    awning: { at: [0.2, 7.2, 2.6, 3.35], out: 1.2, shape: "sloped", color: "#c9353b" },
    outside: [["stall", 0.4, 3, "#d9c7a0"], ["stall", 5.1, 7, "#d9c7a0"]],
  }),
  // Villeray
  emblem(7331, "berto", 3.2, [["pier", 0.5], ["door", 1.45, 0.25, 3.2, { leaf: "#1d2320" }], ["pier", 2], ["window", 2.9, 1.25, 3.1], ["pier", 3.8], ["door", 4.75, 0.25, 3.2, { leaf: "#1d2320" }], ["pier", 5.8], ["window", 6.6, 2.25, 3.1], ["pier", 7.7], ["window", 9.7, 0.8, 3.1, { panes: 2 }], ["pier", 10]], {
    frame: "#1d2320", thick: 1, cladding: ["brick", "#a64a30"],
    signs: [lettered("window", [7.95, 9.45, 1.7, 2.15], "Berto", "script", "#f1ead6")],
    lamps: ["spot", 2, "#2b2c2e", 3.5],
  }),
  emblem(350, "casavant", 2.85, [["pier", 0.05], ["door", 0.75, 0.3, 2.85, { rail: 2.2, leaf: "#b8382f" }], ["pier", 1.05], ["window", 5.55, 0.8, 2.85, { panes: 4 }], ["door", 6.6, 0.35, 2.75, { rail: 2.2, leaf: black }], ["pier", 7.1]], {
    frame: black, thick: 1, cladding: ["brick", "#dddcd4"], fascia: [2.95, 3.35, "#e6e4db", "panel"],
    signs: [lettered("window", [2.7, 4.2, 2.05, 2.4], "Casavant", "light", "#f3efe2"), lettered("letters", [6.7, 7.05, 2.1, 2.3], "350", "light", "#6d7072")],
    outside: [["tables", 1.4, 4, "#8f3a30"]],
  }),
  emblem(62, "oui mais non", 2.7, [["pier", 0.55], ["window", 3.35, 0.4, 2.65, { panes: 3 }], ["pier", 3.65], ["door", 4.5, 0.05, 2.7, { leaf: black }], ["pier", 6.9], ["door", 7.8, 0.05, 2.7, { leaf: "#7d8081" }], ["pier", 8.2], ["window", 10.7, 0.4, 2.65, { panes: 3 }], ["pier", 11.2]], {
    frame: white, thick: 1, cladding: ["stone", "#8b8a84"], fascia: [2.8, 3.3, "#97968f", "stone"],
    signs: [lettered("letters", [3.9, 7.6, 2.87, 3.22], "OUI MAIS NON", "condensed", "#26282a"), lettered("window", [0.9, 3, 1.95, 2.3], "Café · Microtorréfacteur", "light", "#f4f2ea")],
    outside: [["bench", 8.3, 9.8, "#7a5c3c"], ["tables", 0.8, 3, "#6b6d6f"]],
  }),
  emblem(8497, "trattoria", 3, [["pier", 0.3], ["door", 1.75, 0.35, 2.6, { leaf: "#4a4d50" }], ["pier", 2.9], ["window", 4.7, 0.7, 2.7, { rail: 1.8, cover: ["curtain", 0.7, "#c9c5ba"] }], ["pier", 6.4], ["door", 7.3, 0.3, 2.6, { leaf: white }], ["pier", 8.2]], {
    frame: "#3a3d40", cladding: ["brick", "#84473a"],
    signs: [drawn("paolino", "board", [0.15, 1.9, 2.75, 3.55], "Paolino", "#f2f0ea", "#2b2d30", "#2b2d30"), drawn("paolino", "board", [2.9, 4.7, 2.85, 3.55], "Paolino", "#f2f0ea", "#2b2d30", "#2b2d30")],
  }),
  // Parc-Extension
  emblem(1001, "bombay mahal", 3.2, [["pier", 0.8], ["door", 2.1, 0.7, 3.2, { rail: 2.6, leaf: "#6d7376" }], ["pier", 2.6], ["window", 6.1, 1.35, 3.2, { panes: 3, cover: ["posters", 0.25, "#d9d2bd"] }], ["pier", 6.4]], {
    frame: "#2b2d30", cladding: ["stone", "#d5d6d4"],
    signs: [drawn("bombay-mahal", "box", [2.5, 6.2, 3.3, 4.2], "Bombay Mahal", "#7d1733", "#f1cc18", "#8d9091")],
    outside: [["platform", 0.7, 2.4, "#c9c7c0"]],
  }),
  emblem(920, "punjab palace", 3.5, [["pier", 0.55], ["door", 1.55, 0.1, 3, { leaf: "#17181a", back: 0.5 }], ["pier", 2.2], ["window", 6.6, 0.95, 3.5, { panes: 3, base: "#d8cdac", cover: ["posters", 0.3, "#2a2422"] }], ["pier", 6.8]], {
    frame: "#26211f", cladding: ["panel", "#2c2624"], fascia: [3.5, 4.5, "#2c2624", "panel"],
    signs: [drawn("punjab-palace", "letters", [0.3, 6.1, 3.52, 4.48], "PUNJAB PALACE", "#ead9b0"), lettered("letters", [0.85, 1.35, 3.12, 3.35], "920", "light", "#d9cdb0")],
  }),
  emblem(989, "chand palace", 3.4, [["pier", 0.5], ["window", 4.4, 1.2, 3.4, { panes: 2, cover: ["film", 0.75, "#c3d2d2"] }], ["door", 5.7, 0.3, 3.4, { rail: 2.4, leaf: black }], ["pier", 6.1]], {
    frame: "#d3d4d0", cladding: ["brick", "#7c4438"],
    signs: [drawn("chand-palace", "board", [0.6, 4.1, 3.5, 4.3], "Chand Palace", "#8f1c2a", "#e9e6df", "#8a8c8d")],
    lamps: ["gooseneck", 4, "#2b2c2e", 4.35],
  }),
  emblem(766, "pakwan express", 2.95, [["pier", 0.1], ["door", 0.8, 0, 2.8, { leaf: "#3b3c3e" }], ["pier", 0.9], ["window", 3.2, 0.3, 2.95, { panes: 2, rail: 2.7, cover: ["posters", 0.4, "#b98d5a"] }], ["door", 4.1, 0, 2.95, { rail: 2.7, leaf: "#b9d3e6" }], ["pier", 4.4]], {
    frame: "#b9d3e6", cladding: ["brick", "#9a5a3c"],
    signs: [drawn("pakwan-express", "box", [0.1, 4.3, 3.05, 3.75], "PAKWAN EXPRESS", "#f0eee8", "#1d1e21", "#1d1e21")],
  }),
  emblem(386, "denise", 3.05, [["pier", 0.1], ["door", 0.95, 0.1, 3.05, { rail: 2.25, leaf: "#aeb4b8" }], ["pier", 1.4], ["window", 3.3, 1.1, 3.05, { panes: 2, rail: 2.3, base: "#cfc3a5" }], ["pier", 3.6]], {
    frame: "#8d9295", cladding: ["brick", "#a5a49d"],
    signs: [lettered("box", [1.35, 3.35, 3.15, 3.75], "Denise", "serif", "#4a1f1a", { board: "#f2dfcc", edge: "#e58a6d" })],
    outside: [["planter", 1.5, 3.2, "#c4623a"]],
  }),
  emblem(655, "sana", 2.75, [["pier", 0.2], ["door", 0.95, 0.15, 2.75, { rail: 2.05, leaf: "#6b4a40" }], ["window", 3.7, 0.2, 2.75, { panes: 2, rail: 2.05, cover: ["film", 0.6, "#a9b0b8"] }], ["pier", 4.5], ["flat_door", 5.4, 0.1, 2.2, { leaf: "#4c2f28" }], ["pier", 6]], {
    frame: "#7c5a4c", cladding: ["brick", "#8b5546"], fascia: [2.8, 3.05, "#9a9488", "stone"],
    signs: [drawn("sana", "box", [0.1, 3.7, 3.1, 3.95], "Sana", "#f0b73c", "#1c1e20", "#1c1e20")],
  }),
  emblem(805, "rossy", 3.3, [["window", 3.7, 0.5, 3.1, { panes: 2, cover: ["posters", 0.5, "#dfe3e6"] }], ["pier", 4.6], ["window", 6.2, 0.1, 3.3], ["double_door", 8.2, 0, 3.3, { rail: 2.4, leaf: "#3a3d40" }], ["window", 9.8, 0.1, 3.3], ["pier", 10.6]], {
    frame: "#3a3d40", cladding: ["tile", "#a98e78"], fascia: [3.35, 4.55, "#5b4d42", "tile"],
    signs: [drawn("rossy", "letters", [4.4, 10, 3.42, 4.48], "ROSSY", "#d8212f")],
  }),
  emblem(762, "salateen", 3.05, [["pier", 0.3], ["door", 1.1, 0.1, 2.7, { leaf: "#b7373c" }], ["pier", 1.2], ["window", 5.3, 0.6, 3.05, { panes: 2, rail: 2.5, cover: ["posters", 0.45, "#4aa6bd"] }], ["pier", 5.9]], {
    frame: black, cladding: ["brick", "#a02a30"],
    signs: [drawn("salateen", "box", [1.2, 5.2, 3.12, 3.85], "Salateen", "#f6ecd4", "#b2262b", "#d9d4c8")],
  }),
  emblem(654, "souvlaki village", 2.75, [["pier", 0.1], ["window", 3.1, 0.6, 2.75, { panes: 2, base: "#6b4a3a" }], ["pier", 3.3], ["door", 4.2, 0.1, 2.75, { rail: 2.2, leaf: "#3a3330" }], ["pier", 4.4], ["window", 7.4, 0.6, 2.75, { panes: 2, base: "#6b4a3a" }], ["pier", 7.7]], {
    frame: "#d6d3ca", cladding: ["brick", "#5e4636"],
    signs: [lettered("box", [0.3, 7.4, 2.95, 3.6], "SOUVLAKI VILLAGE GREC", "slab", "#b04a12", { board: "#f0b81e", edge: "#dcd8cc" }), lettered("window", [0.4, 1.4, 0.75, 1.05], "Souvlaki", "heavy", "#f2f0ea"), lettered("window", [1.8, 2.8, 0.75, 1.05], "Souvlaki", "heavy", "#f2f0ea")],
  }),
  emblem(958, "pizza desi", 2.9, [["pier", 0.15], ["window", 2, 1.2, 2.85, { panes: 3, rail: 2.4 }], ["pier", 2.25], ["door", 3.05, 0.55, 2.75, { leaf: "#d5d6d3" }], ["pier", 3.4], ["window", 5.2, 1.2, 2.85, { panes: 2, rail: 2.4 }], ["pier", 6]], {
    frame: black, cladding: ["stone", "#8f8376"],
    signs: [drawn("pizza-desi", "box", [1.7, 3.7, 3, 3.65], "PIZZA DESI", "#f4f2ea", "#c9232c", "#1d1e20"), lettered("window", [0.6, 1.6, 2, 2.25], "PIZZA", "condensed", "#e6b43a")],
  }),
  emblem(996, "indian curry", 3.45, [["pier", 0.1], ["door", 1.35, 0.1, 3.45, { rail: 2.6, leaf: "#191a1c", back: 0.5 }], ["pier", 1.5], ["window", 6, 1.2, 3.45, { panes: 3, rail: 2.65, base: "#d6d6d2" }], ["pier", 6.6]], {
    frame: "#232427", cladding: ["brick", "#a33a34"],
    signs: [drawn("maison", "board", [0.1, 2.4, 3.55, 4.55], "Restaurant MAISON", "#f4f2ea", "#1d1f20"), drawn("indian-curry", "board", [2.5, 6.4, 3.6, 4.5], "Indian CURRY", "#4a3320", "#ead8bd", "#d5c3a6")],
    outside: [["fence", 2, 6.4, "#26272a"]],
  }),
  emblem(435, "riviera", 3.25, [["pier", 0.2], ["door", 1.2, 0, 2.8, { leaf: "#8fb3ad" }], ["pier", 1.4], ["door", 2.4, 0, 2.8, { leaf: "#2a2320" }], ["pier", 2.55], ["window", 6.8, 0.5, 3.25, { panes: 2, base: black }], ["pier", 7]], {
    frame: "#d3d4d1", cladding: ["stone", "#8d8068"],
    signs: [drawn("riviera", "board", [1.3, 3.9, 3.75, 4.65], "Riviera", "#f6f3ea", "#c8242f"), drawn("riviera", "board", [4.1, 6.7, 3.75, 4.65], "Riviera", "#f6f3ea", "#c8242f"), drawn("riviera", "window", [2.9, 4.5, 1.6, 2.6], "Riviera", "#f6f3ea")],
  }),
  emblem(631, "omonia", 3, [["pier", 0.3], ["flat_door", 1.35, 0.05, 2.95, { rail: 2.2, leaf: "#dfe4ea" }], ["pier", 1.8], ["window", 5.2, 0.4, 3, { panes: 2 }], ["door", 6.25, 0.1, 3, { rail: 2.35, leaf: "#d5d6d6" }], ["pier", 6.8]], {
    frame: "#d5d6d6", cladding: ["brick", "#c5a56c"],
    signs: [drawn("omonia", "box", [1.3, 6.7, 3.2, 4.2], "OMONIA", "#c0242e", "#eceff3", "#aeb1b3")],
  }),
  // Rosemont
  emblem(3833, "varsovie", 2.75, [["pier", 0.7], ["door", 1.6, 0.2, 2.75, { rail: 2.3, leaf: black }], ["window", 5, 0.7, 2.75, { panes: 3 }], ["pier", 5.25], ["flat_door", 6, 0.2, 2.65, { leaf: "#232427" }], ["pier", 6.3]], {
    frame: black, cladding: ["stone", "#c9d1d4"],
    signs: [drawn("varsovie", "board", [0.7, 5.1, 2.85, 3.65], "Charcuterie Varsovie", "#7e1c26", "#f2ead6", "#7e4a3a"), lettered("blade", [0.2, 0.7, 2.7, 3.4], "V", "serif", "#7e1c26", { board: "#f2ead6" })],
  }),
  emblem(3001, "premiere moisson", 2.9, [["pier", 0.3], ["window", 3, 0.3, 2.85, { panes: 2, rail: 2.1, base: "#2c2e32" }], ["pier", 4], ["double_door", 6.4, 0.1, 2.9, { rail: 2.1, leaf: "#2c2e32" }], ["pier", 7.4], ["window", 10, 0.5, 2.85, { panes: 1, rail: 2.1, cover: ["posters", 0.35, "#c98a3a"] }], ["pier", 10.7], ["window", 13, 0.5, 2.85, { panes: 1, rail: 2.1 }], ["pier", 13.4]], {
    frame: "#2c2e32", cladding: ["stone", "#bfb39c"], fascia: [2.95, 4.15, "#26282c", "metal"],
    signs: [
      drawn("premiere-moisson", "letters", [0.2, 3.6, 3.3, 3.8], "PREMIÈRE MOISSON", "#f0ece0"),
      drawn("moisson-p", "box", [3.9, 6.6, 3, 4.12], "P", "#f0ece0", "#1c1e21", "#1c1e21"),
      drawn("boulangerie", "letters", [7.2, 12.6, 3.3, 3.8], "BOULANGERIE", "#f0ece0"),
      lettered("window", [0.7, 2.6, 2.25, 2.65], "Charcuterie", "serif", "#dfe3dc"), lettered("window", [7.8, 9.6, 2.25, 2.65], "Viennoiserie", "serif", "#dfe3dc"), lettered("window", [11, 12.8, 2.25, 2.65], "Sandwicherie", "serif", "#dfe3dc"),
    ],
    lamps: ["gooseneck", 8, "#2b2c2e", 4.2],
  }),
  emblem(3119, "cafe lezard", 3.1, [["pier", 0.75], ["window", 2.1, 0.55, 3.1, { panes: 3, rail: 2.25 }], ["door", 3.9, 0, 3.1, { rail: 2, back: 0.9, leaf: "#8f9496" }], ["window", 5.7, 0.55, 3.1, { panes: 3, rail: 2.25 }], ["pier", 5.9], ["flat_door", 6.75, 0.1, 2.55, { rail: 2, leaf: "#8b8d8c" }], ["pier", 7.3]], {
    frame: "#8b8d8c", cladding: ["wood", "#a06d43"], fascia: [3.15, 4.2, "#9c6a42", "wood"],
    signs: [lettered("letters", [2, 5, 3.35, 3.95], "café lézard", "light", "#f1e9d8"), lettered("window", [0.9, 1.9, 1.5, 1.75], "LÉZARD", "condensed", "#e9e7df"), lettered("window", [4.2, 5.4, 1.5, 1.75], "LÉZARD", "condensed", "#e9e7df")],
    outside: [["board", 1.2, 1.9, "#26352c"], ["bench", 4, 5.5, "#7a5c3c"]],
  }),
  emblem(3141, "pot masson", 2.6, [["pier", 0.4], ["flat_door", 1.25, 0.4, 2.5, { leaf: "#24386b" }], ["pier", 1.7], ["door", 2.65, 0, 2.45, { back: 0.4, leaf: black }], ["pier", 2.9], ["window", 6.7, 0.9, 2.45, { panes: 3, rail: 1.8 }], ["pier", 7]], {
    frame: "#3d4144", thick: 1, cladding: ["stone", "#44484b"],
    signs: [lettered("letters", [1.7, 4.8, 2.6, 2.85], "POT MASSON", "sans", "#6b3b2c")],
    awning: { at: [0.1, 6, 2.75, 3.1], out: 0.6, shape: "folded", color: "#4c5053" },
    outside: [["planter", 1.3, 1.65, "#a35a38"], ["fence", 3, 6.2, "#9a6a3c"], ["planter", 3, 6.2, "#9a6a3c"], ["board", 3.1, 3.7, "#26352c"]],
  }),
  emblem(3251, "monaco", 2.7, [["pier", 0.4], ["double_door", 1.4, 0, 2.7, { rail: 2.3, leaf: "#2a2320" }], ["pier", 1.9], ["window", 5.4, 0.6, 2.6, { panes: 2, base: "#a4a7a6" }], ["pier", 5.7]], {
    frame: steel, cladding: ["brick", "#8a5f4b"],
    signs: [drawn("monaco", "letters", [1.5, 5.6, 3.35, 4.1], "MONACO", "#f2e6b8"), lettered("window", [2.3, 5, 1, 1.5], "Café Internet", "script", "#ffd84a"), lettered("window", [3.9, 5.1, 1.7, 2.1], "OUVERT", "condensed", "#ff4a3d")],
    awning: { at: [1.6, 5.5, 2.45, 3.25], out: 0.9, shape: "sloped", color: "#c22336" },
  }),
  emblem(2801, "corvette", 3, [["pier", 0.35], ["door", 1.3, 0.2, 2.7, { rail: 2.2, leaf: "#6a5a45" }], ["pier", 1.65], ["window", 7, 0.3, 2.9, { panes: 3, rail: 2.45, cover: ["posters", 0.25, "#8f2a26"] }], ["pier", 7.4]], {
    frame: "#5a4a3a", cladding: ["brick", "#a5845f"], fascia: [3, 3.35, "#cfcabb", "metal"],
    signs: [drawn("corvette", "letters", [1.2, 6.8, 2.95, 3.6], "La CORVETTE", "#cf1d28"), lettered("window", [3.4, 5, 1.8, 2.2], "SPAGHETTI", "condensed", "#e0402e", { small: "VIANDE FUMÉE" }), lettered("window", [5.3, 6.8, 1.8, 2.2], "DÉJEUNER", "condensed", "#e0402e")],
    awning: { at: [1.7, 7, 2.4, 2.9], out: 0.12, shape: "sloped", color: "#2f7a4a", stripe: "#f0ede2" },
  }),
  emblem(3397, "au coq", 2.95, [["pier", 0.1], ["flat_door", 1, 0.1, 2.9, { rail: 2.3, leaf: "#4c1a1c" }], ["pier", 1.6], ["window", 4.8, 0.4, 2.9, { panes: 2, base: "#8a7a5c", cover: ["posters", 0.35, "#d4833a"] }], ["pier", 5.4], ["double_door", 7.3, 0.2, 2.9, { rail: 2.4, leaf: "#4c1a1c" }], ["pier", 7.8]], {
    frame: "#4c1a1c", cladding: ["stone", "#b8a172"], fascia: [2.95, 4.4, "#c2303a", "panel"],
    signs: [drawn("au-coq", "letters", [5.2, 7.5, 3, 4.36], "AU COQ", "#f7f4ea"), drawn("au-coq", "blade", [7, 7.8, 3.1, 4.2], "AU COQ", "#f7f4ea", "#c2202c")],
  }),
  emblem(2660, "mitch deli", 2.9, [["pier", 0.3], ["window", 1.9, 1.9, 2.5, { base: "#2466a8" }], ["pier", 2.4], ["door", 3.4, 0.4, 2.9, { rail: 2.3, leaf: black }], ["window", 5.4, 0.9, 2.9, { panes: 2, rail: 2.4 }], ["pier", 5.7]], {
    frame: black, cladding: ["stucco", "#8f8f8d"], fascia: [3, 3.55, "#55585b", "metal"],
    signs: [lettered("letters", [2.5, 5.4, 3.06, 3.5], "MITCH DELI", "heavy", "#f1eee2"), lettered("window", [3.6, 5.2, 1.7, 2.1], "Sandwichs", "script", "#9fe0d0")],
    lamps: ["spot", 5, "#d9d9d4", 3.6],
    outside: [["fence", 0.2, 2.2, "#2466a8"], ["tables", 3.4, 5.2, "#7a5c3c"]],
  }),
  emblem(4023, "beaubien deli", 2.5, [["pier", 0.7], ["window", 7.9, 0.65, 2.45, { panes: 4 }], ["pier", 8.3], ["door", 9.3, 0.1, 2.45, { leaf: "#2a2320" }], ["pier", 9.6]], {
    frame: "#2a2320", cladding: ["stucco", "#dfddd5"],
    signs: [drawn("beaubien-deli", "board", [1.5, 7.3, 2.72, 3.5], "Beaubien Déli", "#f6f0e2", "#b5202f", "#b5202f")],
    awning: { at: [0.3, 9.4, 2.4, 2.75], out: 0.9, shape: "sloped", color: "#b5202f" },
  }),
  emblem(2522, "brassee", 2.85, [["pier", 0.1], ["window", 3.2, 0.45, 2.8, { panes: 2, base: "#b98b6b" }], ["door", 4.2, 0.15, 2.75, { rail: 2.3, leaf: "#3a302a" }], ["window", 5.8, 0.45, 2.8, { base: "#b98b6b", cover: ["posters", 0.35, "#d6c48e"] }], ["pier", 6], ["door", 6.8, 0.15, 2.75, { rail: 2.1, leaf: white }], ["pier", 7.2]], {
    frame: "#3a302a", cladding: ["stone", "#a29d94"], fascia: [2.85, 3.4, "#b8875a", "wood"],
    signs: [lettered("letters", [2.7, 4.6, 2.93, 3.3], "LA BRASSÉE", "condensed", "#2b2320"), lettered("window", [0.2, 3.1, 0.55, 0.95], "CAFÉ BISTROT · CONCERTS", "condensed", "#f2efe4"), lettered("blade", [6.4, 6.9, 2.4, 3.6], "LA BRASSÉE", "condensed", "#2b2320", { board: "#b8875a" })],
    lamps: ["gooseneck", 4, "#2b2c2e", 3.55],
    outside: [["board", 0.6, 1.2, "#26352c"], ["board", 6.3, 6.9, "#26352c"]],
  }),
  emblem(3014, "chez baptiste", 3, [["pier", 0.1], ["flat_door", 1, 0.1, 2.9, { rail: 2.3, leaf: "#2b2624" }], ["pier", 1.6], ["window", 5.4, 0.95, 2.9, { panes: 4, base: "#2f3134" }], ["pier", 6], ["door", 7.1, 0, 2.95, { back: 0.7, leaf: black }], ["pier", 7.5]], {
    frame: black, cladding: ["brick", "#75757a"],
    signs: [drawn("baptiste", "board", [1.1, 7.2, 3.45, 4.3], "Chez Baptiste", "#f3f1ea", "#1f2124", "#dcdcd8"), lettered("blade", [6.9, 7.4, 3, 4.3], "Baptiste", "script", "#f3f1ea", { board: "#1f2124" })],
  }),
  emblem(3140, "dairy queen", 2.3, [["pier", 0.5], ["window", 1.7, 0.2, 2.1], ["pier", 2.6], ["window", 4.4, 0.75, 2.1, { base: "#8a4a3a", cover: ["posters", 0.35, "#d8262e"] }], ["pier", 5.3], ["door", 6.4, 0.2, 2.1, { leaf: "#d9d9d4" }], ["pier", 7]], {
    frame: "#dcdcd6", cladding: ["stucco", "#e9e8e2"],
    signs: [drawn("dairy-queen", "board", [2.2, 4.8, 2.95, 3.85], "DAIRY QUEEN", "#f7f4ea", "#c8242c", "#c8242c")],
    awning: { at: [0, 7, 2.2, 2.95], out: 1, shape: "sloped", color: "#c8242c" },
    outside: [["tables", 0.4, 2.2, "#c8242c"], ["tables", 4.8, 6.8, "#c8242c"]],
  }),
  emblem(2894, "patisserie rosemont", 2.6, [["pier", 0.15], ["door", 0.75, 0.15, 2.45, { rail: 2.2, leaf: black }], ["pier", 1.3], ["window", 3.2, 0.75, 2.5, { rail: 2, cover: ["posters", 0.9, "#d9b88a"] }], ["pier", 4.6], ["flat_door", 5.5, 0.1, 2.4, { rail: 2.05, leaf: "#26272a" }], ["pier", 6.8]], {
    frame: "#4a3a30", cladding: ["brick", "#84392e"],
    signs: [drawn("patisserie-rosemont", "board", [1, 3.4, 2.65, 3.25], "Pâtisserie Rosemont", "#b5241f", "#ecd28c", "#8a8578")],
  }),
  emblem(3224, "poulet a 3 pattes", 2.8, [["pier", 0.2], ["door", 0.9, 0.4, 2.6, { leaf: black }], ["pier", 1.4], ["window", 4, 0.9, 2.7, { panes: 2 }], ["pier", 4.6], ["window", 7, 0.9, 2.7, { panes: 2 }], ["pier", 7.3]], {
    frame: "#26272a", cladding: ["stone", "#8f8f8c"], fascia: [2.8, 3.6, "#8f8f8c", "stone"],
    signs: [lettered("board", [1.4, 5.9, 2.95, 3.5], "Le Poulet à 3 pattes", "script", "#f6efd9", { board: "#a8302a", edge: "#f0c14a" })],
    outside: [["fence", 0.9, 7.1, "#26272a"], ["tables", 1.6, 6.8, "#7a5c3c"]],
  }),
  // Saint-Michel
  emblem(3654, "mario maciocia", 2.75, [["pier", 0.3], ["flat_door", 1.1, 0.35, 2.7, { rail: 2.35, leaf: "#dfe3e8" }], ["pier", 1.5], ["window", 5.7, 0.75, 2.7, { panes: 2 }], ["door", 6.6, 0.4, 2.7, { rail: 2.35, leaf: "#d5d6d6" }], ["pier", 7.3]], {
    frame: "#d5d6d6", cladding: ["stone", "#c9bda6"],
    signs: [drawn("maciocia", "window", [1.7, 3.5, 1.5, 2.5], "Boucherie Mario Maciocia", "#d8323a"), lettered("window", [1.7, 3.5, 0.85, 1.15], "721-8833", "heavy", "#e5444a")],
    awning: { at: [2, 5.4, 2.75, 2.95], out: 0.3, shape: "folded", color: "#dcdcd6" },
    outside: [["platform", 5.6, 6.9, "#a5a39c"]],
  }),
  emblem(3583, "cafe sidi bou", 3.1, [["pier", 0.5], ["window", 2, 0.5, 3], ["pier", 2.1], ["double_door", 4.2, 0.35, 3, { rail: 2.5, leaf: "#e6e8ea" }], ["pier", 4.3], ["window", 8.2, 0.5, 3, { panes: 2 }], ["pier", 8.7]], {
    frame: "#e6e8ea", cladding: ["brick", "#d9dad6"],
    signs: [lettered("box", [2, 6.7, 3.3, 3.9], "Café Sidi Bou", "script", "#f4f5f2", { board: "#1f6fb0", edge: "#e6e8ea" })],
    awning: { at: [0.4, 8.4, 2.65, 3.2], out: 1.5, shape: "sloped", color: "#c5c9cb" },
    outside: [["fence", 0.5, 2, "#e6e8ea"], ["fence", 4.4, 8.2, "#e6e8ea"], ["tables", 4.6, 8, "#1f6fb0"]],
  }),
  emblem(3413, "cafe safir", 2.4, [["pier", 0.05], ["door", 0.95, 0, 2.35, { rail: 1.95, leaf: "#d0b98a" }], ["window", 4.1, 0.3, 2.35, { panes: 2, cover: ["film", 0.3, "#8a5a38"] }], ["pier", 4.5]], {
    frame: "#d0b98a", cladding: ["tile", "#2f7a7c"],
    signs: [drawn("safir", "box", [1.5, 4.3, 2.45, 3], "Café Safir", "#ffffff", "#1c50a8", "#c5c9cb")],
    outside: [["fence", 0.1, 4.4, "#6b4a30"], ["tables", 0.4, 4.2, "#6b4a30"]],
  }),
  emblem(3343, "le fennec", 2.6, [["pier", 0.1], ["door", 1, 0.1, 2.5, { rail: 2.1, leaf: "#5a4030" }], ["pier", 1.2], ["window", 2.8, 0.6, 2.4, { cover: ["blinds", 0.9, "#d9d8d0"] }], ["pier", 3.05]], {
    frame: "#a9a59a", cladding: ["brick", "#8e8c84"],
    signs: [drawn("fennec", "board", [0.05, 2.7, 2.85, 3.5], "Café-Resto Le Fennec", "#e08a3a", "#241c1a", "#241c1a")],
    awning: { at: [0.1, 2.9, 2.3, 2.8], out: 0.5, shape: "sloped", color: "#b8323a", stripe: "#e0b04a" },
  }),
  emblem(3562, "dore mie", 3.1, [["pier", 0.6], ["window", 2.4, 1.1, 3.1, { cover: ["film", 0.15, "#c9ced0"] }], ["pier", 3.1], ["door", 4.1, 0.85, 3.1, { rail: 2.9, leaf: "#dfe3e4" }], ["pier", 4.8], ["window", 6.8, 1.1, 3.1, { cover: ["posters", 0.3, "#a8332e"] }], ["pier", 8]], {
    frame: "#dfe3e4", cladding: ["stone", "#b0a59a"],
    signs: [drawn("dore-mie", "board", [1.2, 5.8, 3.35, 4.25], "DORÉ-MIE", "#f1ead6", "#26272a"), lettered("window", [1.1, 1.9, 2.5, 2.8], "OUVERT", "condensed", "#ff4a5a")],
    outside: [["platform", 1.2, 6.9, "#b5b3ac"]],
  }),
  emblem(7735, "mediterraneenne", 2.9, [["pier", 0.2], ["window", 1.9, 0.9, 2.7, { cover: ["posters", 0.4, "#2f7fb8"] }], ["pier", 2.1], ["door", 3.1, 0.2, 2.7, { rail: 2.2, leaf: "#dcdcd6" }], ["pier", 3.4]], {
    frame: "#dcdcd6", cladding: ["brick", "#8f6f5c"], fascia: [2.95, 3.6, "#b22a38", "metal"],
    signs: [lettered("letters", [0.2, 3.2, 3.02, 3.5], "Poissonnerie Méditerranéenne", "condensed", "#f6f3ea")],
  }),
  emblem(2605, "ho guom", 2.75, [["pier", 0.2], ["window", 5.4, 0.7, 2.7, { panes: 3 }], ["door", 6.4, 0.1, 2.7, { rail: 2.25, leaf: "#3a3330" }], ["pier", 6.8]], {
    frame: "#3a3330", cladding: ["brick", "#a3492f"],
    signs: [lettered("box", [1.5, 5.2, 3.15, 3.9], "HO GUOM", "serif", "#b5242c", { board: "#efece4", small: "CUISINE VIETNAMIENNE AUTHENTIQUE", edge: "#c9c6bd" }), lettered("window", [0.5, 1.9, 1.6, 2.2], "OUVERT", "sans", "#ff5a4a")],
    awning: { at: [0.1, 6.7, 2.5, 3.05], out: 1.4, shape: "dome", color: "#3c4a4c" },
    outside: [["tables", 0.5, 5.2, "#6b5a44"]],
  }),
  emblem(3550, "walima", 2.8, [["pier", 0.55], ["window", 4.3, 0.7, 2.75, { panes: 2, base: "#8e2a30", cover: ["posters", 0.35, "#c9602f"] }], ["pier", 4.95], ["door", 5.95, 0.1, 2.75, { rail: 2.2, leaf: "#c9b27a" }], ["pier", 6.2], ["door", 7.1, 0.1, 2.75, { rail: 2.2, leaf: "#c9b27a" }], ["pier", 7.5]], {
    frame: "#c9b27a", cladding: ["brick", "#8e2a30"], fascia: [2.85, 3, "#5a5654", "metal"],
    signs: [drawn("walima", "box", [0.1, 7.4, 3, 4.35], "Boucherie Walima", "#fff6e2", "#c4202c", "#8f1a24")],
  }),
  emblem(4025, "parisienne", 2.85, [["pier", 0.15], ["window", 2.7, 0.6, 2.8, { panes: 2, cover: ["film", 0.45, "#22252a"] }], ["door", 3.5, 0.1, 2.8, { rail: 2.25, leaf: "#eceff0" }], ["pier", 4.2], ["door", 5.4, 0.1, 2.8, { rail: 2.35, leaf: "#eceff0" }], ["pier", 5.6]], {
    frame: "#eceff0", cladding: ["panel", "#e2e4e3"], fascia: [2.9, 4, "#dcdedd", "metal"],
    signs: [drawn("parisienne", "board", [0.1, 4.6, 3, 3.85], "La Parisienne", "#f7f3e8", "#c4202c", "#c4202c"), lettered("window", [0.4, 1.3, 1.85, 2.15], "La Parisienne", "slab", "#f3f1ea")],
    outside: [["planter", 3.6, 4.2, "#3c5a34"], ["board", 1.6, 2.1, "#26352c"]],
  }),
  emblem(3726, "cafe europa", 2.45, [["pier", 0.35], ["window", 4.7, 0.95, 2.4, { panes: 3, base: "#4a3a34" }], ["pier", 4.9], ["door", 5.9, 0.1, 2.4, { leaf: "#2b2624" }], ["pier", 6.1], ["door", 6.95, 0.1, 2.4, { leaf: "#2b2624" }], ["pier", 7.4]], {
    frame: "#3a3330", cladding: ["brick", "#b59d74"],
    signs: [lettered("awning", [1.5, 3, 2.35, 2.65], "europa", "script", "#f1efe8"), lettered("board", [0, 2.3, 3.45, 3.9], "Europa Bar", "light", "#8d9091", { board: "#e9e8e2", edge: "#5a5d60" }), lettered("board", [5.3, 7.3, 3.45, 3.9], "Europa Bar", "light", "#8d9091", { board: "#e9e8e2", edge: "#5a5d60" })],
    awning: { at: [0, 7.4, 2.35, 3.1], out: 1.3, shape: "sloped", color: "#22407a" },
    outside: [["fence", 0.1, 5, "#5c4a3e"]],
  }),
  emblem(9070, "brandy", 2.9, [["pier", 0.4], ["door", 1.35, 0.05, 2.75, { rail: 2.1, leaf: "#e9eae8" }], ["pier", 2.75], ["window", 5.4, 0.05, 2.65, { panes: 3 }], ["pier", 6.9], ["door", 8.2, 0.05, 2.75, { rail: 2.1, leaf: "#e9eae8" }], ["pier", 8.7]], {
    frame: "#e9eae8", thick: 1, cladding: ["brick", "#8e4236"], fascia: [2.95, 3.1, "#55514e", "metal"],
    signs: [lettered("letters", [3, 5.7, 3.4, 4.3], "CAFÉ BRANDY", "heavy", "#eceae4")],
    lamps: ["spot", 5, "#e3e3df", 3.25],
  }),
  emblem(4120, "casa mia", 3, [["pier", 0.4], ["double_door", 2, 0.1, 2.95, { rail: 2.5, leaf: "#3a3d40" }], ["pier", 2.6], ["window", 4.2, 0.9, 2.95], ["pier", 5.9], ["window", 9.8, 0.9, 2.95, { panes: 2 }], ["pier", 10.2]], {
    frame: "#2b2d4a", cladding: ["brick", "#a7a298"], fascia: [3, 3.35, "#3a2e2c", "metal"],
    signs: [lettered("box", [3.8, 8.2, 3.6, 4.4], "Casa Mia", "script", "#cfa0e8", { board: "#1d1a22", small: "CAFÉ", edge: "#1d1a22" }), lettered("window", [6.3, 7.4, 1.9, 2.2], "OUVERT", "condensed", "#ff4a5a")],
  }),
];

const byNumber = new Map<number, Emblem[]>();
for (const e of emblems) byNumber.set(e.number, [...(byNumber.get(e.number) ?? []), e]);

/** The front of a well-known shop, for the wall and the height that it has here. */
export function emblemOf(name: string, address: string, w: number, most: number): Portrait | undefined {
  const words = ` ${plain(name)}`;
  return byNumber.get(parseInt(address))?.find((e) => words.includes(` ${e.name}`))?.front(w, most);
}
