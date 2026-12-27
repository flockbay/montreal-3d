import type { Portrait } from "./shopPortraits";
import type { Kind } from "./shopKinds.ts";
import { inkOn, paint } from "./shopInk.ts";

type Bay = Portrait["bays"][number];
/** A shop that looks the same all over town. */
export type Chain = {
  key: string;
  kind: Kind;
  // The names it goes by, plain and in small letters, from their first letter.
  name: RegExp;
  // The name says it anywhere: on a sign by itself it can mean nothing else.
  sure: boolean;
  /** The board over the windows, and the bars around the glass. */
  band: string;
  frame: string;
  /** The board of the sign over the sidewalk. A chain without one hangs none. */
  hung?: string;
  /** What covers the low part of the windows, and its colour. */
  film?: ["film" | "posters" | "blinds", number, string];
  /** The wall under the glass and at the ends of the front. */
  wall?: [material: "brick" | "stone" | "tile" | "metal" | "wood" | "panel", color: string];
  /** A coloured column beside the door that rises over the board. */
  tower?: string;
};

const dark = "#2a2c2e",
  steel = "#a9adaf";
const chain = (key: string, kind: Kind, name: string, band: string, frame: string, more: Partial<Chain> = {}): Chain => ({ key, kind, name: new RegExp(`^(?:${name})(?![a-z])`), sure: true, band, frame, ...more });

// Colours and layouts follow photos of their shops: see licenses.txt.
export const chains: Chain[] = [
  chain("couche-tard", "grocery", "(depanneur )?couche[ -]?tard", "#1263ad", steel, { hung: "#1263ad", film: ["posters", 0.45, "#e41b12"], wall: ["metal", "#e4e4df"] }),
  chain("subway", "restaurant", "(restaurant )?subway", "#0b5a35", dark, { hung: "#0b5a35", film: ["posters", 0.3, "#ffc20e"], wall: ["brick", "#7a3b30"] }),
  chain("jean-coutu", "pharmacy", "(pharmacie )?(jean[ -]coutu|pjc)", "#f0c419", steel, { hung: "#ffffff", film: ["film", 0.35, "#dfeaf0"], wall: ["stone", "#c9c1b2"] }),
  chain("tim-hortons", "cafe", "(cafe |restaurant )?tim ?hortons?", "#d6c7ac", "#4a3a30", { hung: "#c8102e", film: ["posters", 0.3, "#c8102e"], wall: ["stone", "#8a7a68"] }),
  chain("dollarama", "hardware", "dollarama", "#008350", steel, { film: ["film", 0.5, "#f4df3a"], wall: ["panel", "#e8e6dd"] }),
  chain("desjardins", "office", "(caisse )?(populaire )?desjardins", "#00874e", dark, { hung: "#00874e", film: ["film", 0.3, "#cfe6d9"], wall: ["stone", "#bdb9ae"] }),
  chain("saq", "grocery", "saq|societe des alcools", "#6f0a3b", dark, { hung: "#6f0a3b", film: ["posters", 0.35, "#6f0a3b"], wall: ["wood", "#8a6a4a"] }),
  chain("pharmaprix", "pharmacy", "(pharmacie )?pharmaprix", "#c4161c", steel, { hung: "#ffffff", film: ["film", 0.35, "#eef2f4"], wall: ["brick", "#8d4a38"] }),
  chain("banque-nationale", "office", "banque nationale", "#33383c", dark, { hung: "#33383c", film: ["film", 0.3, "#e3e5e6"], wall: ["stone", "#b9b6ae"] }),
  chain("mcdonalds", "restaurant", "(restaurant )?mc ?donald'?s?", "#34373a", dark, { hung: "#c0141b", film: ["posters", 0.3, "#f2b400"], wall: ["panel", "#5b5e60"], tower: "#c0141b" }),
  chain("td", "office", "(banque )?td( canada trust)?$|banque toronto", "#1c4a2e", dark, { sure: false, hung: "#54b948", film: ["film", 0.35, "#cfe9ca"], wall: ["stone", "#b9b4a6"] }),
  chain("uniprix", "pharmacy", "(pharmacie )?uniprix", "#f3f2ec", steel, { hung: "#f3f2ec", film: ["film", 0.35, "#dbe6f2"], wall: ["brick", "#a0694c"] }),
  chain("rbc", "office", "rbc( banque royale)?|banque royale", "#0b51a1", dark, { hung: "#0b51a1", film: ["film", 0.3, "#d5e2f0"], wall: ["stone", "#b9b6ae"] }),
  chain("bmo", "office", "bmo( banque de montreal)?|banque de montreal", "#0075be", dark, { hung: "#0075be", film: ["film", 0.3, "#d5e6f2"], wall: ["stone", "#c0bbaf"] }),
  chain("aw", "restaurant", "(restaurant )?a ?(&|et) ?w", "#dc471c", dark, { hung: "#dc471c", film: ["posters", 0.3, "#f0762c"], wall: ["brick", "#5a4a42"] }),
  chain("proxim", "pharmacy", "(pharmacie )?proxim", "#1ea84f", steel, { sure: false, hung: "#1ea84f", film: ["film", 0.35, "#dcefe0"] }),
  chain("renaissance", "clothes", "(friperie |fripe-prix )?renaissance$", "#ffffff", dark, { sure: false, hung: "#ffffff", film: ["posters", 0.3, "#fbd70f"] }),
  chain("thai-express", "restaurant", "(restaurant )?thai express", "#1b1c1b", dark, { hung: "#1b1c1b", film: ["posters", 0.25, "#9ccd66"] }),
  chain("sushi-shop", "restaurant", "sushi shop", "#17191b", dark, { hung: "#17191b", film: ["film", 0.3, "#a1d1f0"] }),
  chain("familiprix", "pharmacy", "(pharmacie )?familiprix", "#f4f3ee", steel, { hung: "#f4f3ee", film: ["film", 0.35, "#d9ecd6"] }),
  chain("starbucks", "cafe", "(cafe )?starbucks", "#1f2826", dark, { hung: "#1f2826", wall: ["wood", "#5a4334"] }),
  chain("scotia", "office", "(banque )?scotia( ?bank)?", "#d9121a", dark, { hung: "#d9121a", film: ["film", 0.3, "#f2d9d9"], wall: ["stone", "#b9b6ae"] }),
  chain("iga", "grocery", "(marche |supermarche )?iga", "#e0121b", steel, { hung: "#e0121b", film: ["posters", 0.45, "#f4f1e8"], wall: ["brick", "#9a5a44"] }),
  chain("dominos", "restaurant", "domino'?s?( pizza)?", "#0b5f8c", dark, { hung: "#ffffff", film: ["posters", 0.35, "#e2182c"] }),
  chain("boustan", "restaurant", "(restaurant )?boustan", "#a3161b", dark, { hung: "#a3161b", film: ["posters", 0.3, "#f2ead8"] }),
  chain("pizza-pizza", "restaurant", "pizza pizza", "#ee5a00", dark, { hung: "#ee5a00", film: ["posters", 0.35, "#ffffff"] }),
  chain("postes-canada", "office", "postes? canada|canada post|bureau de poste", "#1b458f", steel, { hung: "#1b458f", film: ["film", 0.35, "#dbe2ee"] }),
  chain("cibc", "office", "(banque )?cibc", "#8f1d3c", dark, { hung: "#8f1d3c", film: ["film", 0.3, "#ecd8dd"], wall: ["stone", "#b9b6ae"] }),
  chain("videotron", "electronics", "videotron", "#101010", dark, { hung: "#f4ca2a", film: ["posters", 0.3, "#f4ca2a"] }),
  chain("pizza-hut", "restaurant", "pizza hut", "#c8181f", dark, { hung: "#c8181f", film: ["posters", 0.3, "#f2ead8"] }),
  chain("maxi", "grocery", "maxi( (&|et) cie)?$", "#003da5", steel, { sure: false, film: ["posters", 0.5, "#fff200"], wall: ["panel", "#e8e6dd"] }),
  chain("metro", "grocery", "(marche |epicerie )?metro( plus)?$", "#f5f4ef", steel, { sure: false, hung: "#f5f4ef", film: ["posters", 0.45, "#e01f22"], wall: ["brick", "#8d4a38"] }),
  chain("sqdc", "neutral", "sqdc|societe quebecoise du cannabis", "#eceee9", dark, { hung: "#eceee9", film: ["film", 1, "#dfe3dd"] }),
  chain("rona", "hardware", "(quincaillerie )?rona", "#0c2c5c", steel, { sure: false, hung: "#0c2c5c", film: ["posters", 0.4, "#f4f1e8"] }),
  chain("belle-province", "restaurant", "(restaurant )?(la )?belle[ -]province", "#f5cd45", dark, { hung: "#f5cd45", film: ["posters", 0.35, "#c4122e"], wall: ["tile", "#e9e4d6"] }),
  chain("mondou", "neutral", "(animalerie )?mondou", "#f7f6f2", dark, { hung: "#f7f6f2", film: ["posters", 0.35, "#0b3675"] }),
  chain("canadian-tire", "hardware", "canadian tire( auto)?", "#d8d0be", steel, { hung: "#f2efe6", film: ["posters", 0.4, "#d5211e"], wall: ["stone", "#9a8a74"] }),
  chain("super-c", "grocery", "super c", "#ee3124", steel, { film: ["posters", 0.5, "#fbd716"], wall: ["panel", "#e8e6dd"] }),
  chain("kfc", "restaurant", "(restaurant )?(pfk|kfc)", "#b5121b", dark, { hung: "#b5121b", film: ["posters", 0.3, "#f2efe6"] }),
  chain("provigo", "grocery", "provigo", "#f3f1ea", steel, { hung: "#f3f1ea", film: ["posters", 0.45, "#f28900"], wall: ["brick", "#8d4a38"] }),
];

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2018\u2019]/g, "'")
    .toLowerCase()
    // The number of a branch and the city's extra words say nothing about the chain.
    .replace(/\s*(#|no\.?|n°)?\s*\d[\d\s-]*$/, "")
    .replace(/\s+/g, " ")
    .trim();

/** The chain that a shop's own name says it belongs to. */
export const chainOf = (name: string) => {
  const words = plain(name);
  return chains.find((c) => c.name.test(words));
};
/** The chain that a sign shows: the one of its shop, or one whose name can mean nothing else. */
export function signedChain(text: string, shop: string) {
  const own = chainOf(shop),
    read = chainOf(text);
  return read && (read === own || read.sure) ? read : undefined;
}

/** A front in the ways of its chain, for a shop that no photo shows: `w` metres wide and `h` high, with room for a board up to `most`. */
export function chainFront(c: Chain, name: string, w: number, h: number, most: number, seed: number): Portrait {
  const foot = Math.max(2.35, Math.min(h - 0.5, 2.9));
  const top = Math.max(foot + 0.45, Math.min(most, foot + (w > 9 ? 1.25 : 1.05)));
  const glass = foot - 0.04;
  const [material, own] = c.wall ?? ["panel", c.band],
    shade = paint(own);
  const end = Math.min(0.35, w * 0.05);
  const sill = c.key === "starbucks" ? 0.25 : [0.35, 0.5][seed % 2];
  // The way in stands at one end of a small shop and further in on a long one.
  const doors: Bay["kind"] = w > 6.5 ? "double_door" : "door";
  const gate = doors === "door" ? 1.05 : 1.9;
  const column = c.tower && w > 6 ? 0.9 : 0;
  const room = w - 2 * end - gate - column;
  const share = w > 9 ? [0.3, 0.7, 0.5][seed % 3] : [0, 1][seed % 2];
  // A window too narrow for a pane goes to the other side of the door.
  const before = room * share < 0.9 ? 0 : room * (1 - share) < 0.9 ? room : room * share;
  const bays: Bay[] = [];
  let at = 0;
  const add = (kind: Bay["kind"], wide: number, more: Partial<Bay> = {}) => {
    if (wide > 0.02) bays.push({ kind, at: [at, at + wide, 0, foot], ...more });
    at += wide;
  };
  const windows = (wide: number) => {
    const n = Math.max(1, Math.round(wide / 5));
    for (let i = 0; i < n; i++) {
      const own = wide / n - (i ? 0.25 : 0);
      if (i) add("pier", 0.25);
      add("window", own, { at: [at, at + own, sill, glass], panes: Math.max(1, Math.round(own / 1.7)), base: shade, ...(c.film ? { cover: c.film } : {}) });
    }
  };
  add("pier", end);
  windows(before);
  add(doors, gate, { at: [at, at + gate, 0.02, glass], rail: 2.2, leaf: c.frame });
  const tower = at;
  add("pier", column);
  windows(room - before);
  add("pier", end);

  const tall = top - foot;
  // For the plain letters that stand there until the drawings arrive.
  const ink = inkOn(c.band, 1);
  const signs: NonNullable<Portrait["signs"]> = [];
  // The sign takes the middle of the board that the column leaves.
  const [l, r] = column ? (tower > w - tower - column ? [0, tower] : [tower + column, w]) : [0, w];
  // A sign over the sidewalk hangs before one end of the board.
  const size = w < 5 ? 0.7 : 0.85;
  const wide = Math.max(0.6, Math.min(r - l - (c.hung ? size + 0.7 : 0.4), tall * 5.2, 7.5));
  signs.push({ type: "letters", at: [(l + r - wide) / 2, (l + r + wide) / 2, foot + 0.08, top - 0.1], ink: ink, font: "chain", text: name });
  if (c.hung) {
    // It hangs at the end away from the door, over the heads of those who pass.
    const side = before > room / 2 ? 0.15 : w - 0.15 - size;
    signs.push({ type: "blade", at: [side, side + size, foot + 0.05, foot + 0.05 + size], ink, font: "chain", text: name, board: c.hung });
  }
  if (column) signs.push({ type: "box", at: [tower + 0.08, tower + column - 0.08, foot + 0.2, foot + 0.2 + column - 0.16], ink, font: "chain", text: name, board: c.tower });
  return {
    seen: "", frame: [c.frame], bays, cladding: [material, shade],
    fascia: [foot, top, paint(c.band), "panel"],
    signs,
    ...(c.key === "pharmaprix" || c.key === "saq" ? { lamps: ["gooseneck", Math.max(2, Math.round(w / 3)), "#2b2d2f"] as Portrait["lamps"] } : {}),
  };
}

type Place = [x: number, y: number, w: number, h: number];
/** Where the drawings of each shop lie on their sheet, from its top left corner in its own pixels: `chains/print.cjs` draws them. */
export type SignSheet = { image: CanvasImageSource; scale: number; logos: Record<string, { sign: Place; mark?: Place }> };
/** The signs that chains have all over town, or those that one shop alone has. */
export async function loadSigns(sheet: "chains" | "emblems", phone: boolean, signal?: AbortSignal): Promise<SignSheet> {
  const [list, picture] = await Promise.all([
    fetch(`/signs/${sheet}.json`, { signal }).then((file): Promise<{ wide: number; logos: SignSheet["logos"] }> => file.json()),
    fetch(`/signs/${sheet}${phone ? "-phone" : ""}.webp`, { signal }).then((file) => file.blob()),
  ]);
  const image = await createImageBitmap(picture);
  return { image, scale: image.width / list.wide, logos: list.logos };
}

/** The drawing that suits a board of this shape, as large as it goes with a margin around it. */
export function drawnPrint(ink: CanvasRenderingContext2D, w: number, h: number, key: string, sheet: SignSheet, board: string | undefined) {
  const { sign, mark } = sheet.logos[key];
  const fit = ([, , a, b]: number[]) => Math.min((w * 0.94) / a, (h * 0.86) / b);
  // Whichever covers more of the board.
  const area = (r: number[]) => r[2] * r[3] * fit(r) ** 2;
  const from = !mark || area(sign) >= area(mark) ? sign : mark;
  if (board) {
    ink.fillStyle = board;
    ink.fillRect(0, 0, w, h);
  }
  const s = fit(from),
    [x, y, a, b] = from.map((v) => v * sheet.scale);
  ink.imageSmoothingQuality = "high";
  ink.drawImage(sheet.image, x, y, a, b, (w - from[2] * s) / 2, (h - from[3] * s) / 2, from[2] * s, from[3] * s);
}
