import type { Chore } from "./chores.ts";
import * as T from "three";
import { dice } from "./shopRooms.ts";
import type { SignLook } from "./facades";
import { evenLight } from "./surfaces.ts";
import { nounOf, offers, type Kind } from "./shopKinds.ts";

type Ink = CanvasRenderingContext2D;
/** One printed thing: its size in metres, where it hangs, and how it is drawn on its piece of the sheet. */
export type Print = {
  w: number;
  h: number;
  at: T.Matrix4;
  // Pixels for each metre.
  sharp: number;
  glow?: number;
  draw(ink: Ink, w: number, h: number): void;
};

export const letters = {
  narrow: "Shop Oswald",
  script: "Shop Pacifico",
  poster: "Shop Bebas",
  heavy: "Shop Archivo",
  slab: "Shop Bitter",
};
const files = { narrow: "oswald", script: "pacifico", poster: "bebas", heavy: "archivo", slab: "bitter" };
export async function loadLetters() {
  await Promise.all(
    (Object.keys(files) as (keyof typeof files)[]).map(async (k) => {
      const face = new FontFace(letters[k], `url(/lettering/${files[k]}.woff2)`, { weight: k === "narrow" || k === "slab" ? "400 700" : "400" });
      document.fonts.add(await face.load());
    }),
  );
}

const phone = /(?:t[ée]l\.?\s*:?\s*)?\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4}|\b\d{3}[\s.-]\d{4}\b|\S+\.(?:com|ca)\b/gi;
/** The name of a shop apart from the small print that a real sign sets below it. */
export function splitWords(text: string): [main: string, small: string] {
  const small = (text.match(phone) ?? []).join("  ");
  let main = text.replace(phone, " ").replace(/\s+/g, " ").replace(/[\s·•-]+$/, "").trim();
  if (!main) return [text, ""];
  const words = main.split(" ");
  // A long name after its trade: the trade goes in the small print.
  if (words.length > 4 && /^(boulangerie|p[âa]tisserie|boucherie|fruiterie|[ée]picerie|restaurant|caf[ée]|pharmacie|clinique|salon)$/i.test(words[0]) && /^(le|la|les|l['’].*|au|aux|du|des|chez)$/i.test(words[1]))
    return [words.slice(1).join(" "), [words[0], small].filter(Boolean).join("  ")];
  if (words.length > 5) {
    const cut = words.findIndex((w, i) => i > 1 && /^[·•-]$|^(ET|DE|LIVRAISON|VIN|BIÈRE)$/.test(w));
    const n = cut > 0 && cut < 5 && !/^(ET|DE)$/.test(words[cut]) ? Math.max(1, cut - 1) : Math.min(3, words.length - 2);
    main = words.slice(0, n).join(" ");
    return [main, [words.slice(n).join(" ").replace(/^[·•\s-]+/, ""), small].filter(Boolean).join("  ")];
  }
  return [main, small];
}
/** Every way to share words between a number of lines, the most even first. */
export function wrap(words: string[], lines: number): string[] {
  if (lines <= 1 || words.length < lines) return [words.join(" ")];
  let best: string[] = [],
    score = Infinity;
  const go = (from: number, left: number, made: string[]) => {
    if (left === 1) {
      const all = [...made, words.slice(from).join(" ")];
      const longest = Math.max(...all.map((l) => l.length));
      if (longest < score) (score = longest), (best = all);
      return;
    }
    for (let i = from + 1; i <= words.length - left + 1; i++) go(i, left - 1, [...made, words.slice(from, i).join(" ")]);
  };
  go(0, lines, []);
  return best;
}

// How the letters of a photographed sign were described, in the faces at hand. The last two
// come with every phone and computer.
const faces: Record<string, string> = {
  sans: "700 $ Arial, Helvetica, sans-serif",
  light: "400 $ Arial, Helvetica, sans-serif",
  serif: "700 $ Georgia, 'Times New Roman', serif",
  condensed: `600 $ "${letters.narrow}", Arial, sans-serif`,
  heavy: `400 $ "${letters.heavy}", Arial, sans-serif`,
  slab: `700 $ "${letters.slab}", Georgia, serif`,
  script: `400 $ "${letters.script}", cursive`,
  hand: `400 $ "${letters.script}", cursive`,
};
/** A sign as a photo shows it: its own words in its own kind of letters, nothing around them. */
export function photographedPrint(ink: Ink, w: number, h: number, text: string, color: string, board: string | undefined, [font, small, edge]: SignLook) {
  if (board) { ink.fillStyle = board; ink.fillRect(0, 0, w, h); }
  if (edge) { ink.strokeStyle = edge; ink.lineWidth = Math.min(w, h) * 0.05; ink.strokeRect(ink.lineWidth / 2, ink.lineWidth / 2, w - ink.lineWidth, h - ink.lineWidth); }
  const face = faces[font] ?? faces.sans;
  const script = font === "script" || font === "hand";
  const set = (size: number) => (ink.font = face.replace("$", size + "px"));
  ink.fillStyle = color;
  ink.textAlign = "center";
  ink.textBaseline = "alphabetic";
  const pad = board ? 0.1 : 0.02;
  const below = small ? 0.26 : 0;
  const room = w * (1 - 2 * Math.min(pad, 0.06)),
    tall = h * (1 - 2 * pad);
  const main = script ? capital(text) : text;
  const words = main.split(" ");
  let best = { size: 0, lines: [main] };
  for (let n = 1; n <= Math.min(5, words.length); n++) {
    const lines = wrap(words, n);
    set(100);
    const wide = Math.max(...lines.map((l) => ink.measureText(l).width));
    const size = Math.min((tall * (1 - below)) / (n * (script ? 1.3 : 0.98) - (script ? 0 : 0.14)), (room / wide) * 100);
    if (size > best.size * 1.04) best = { size, lines };
  }
  const { size, lines } = best;
  const step = size * (script ? 1.22 : 0.98);
  // Capitals reach seven tenths of the size of their letters.
  const block = step * (lines.length - 1) + size * 0.72;
  let y = (h - h * below - block) / 2 + size * 0.72;
  const put = (words: string, y: number) => {
    const real = ink.measureText(words).width;
    ink.save();
    ink.translate(w / 2, y);
    if (real > room) ink.scale(room / real, 1);
    ink.fillText(words, 0, 0);
    ink.restore();
  };
  set(size);
  for (const l of lines) { put(l, y); y += step; }
  if (small) {
    ink.font = faces[script ? "sans" : font === "serif" || font === "slab" ? "serif" : "condensed"].replace("$", Math.min(h * 0.17, size * 0.6) + "px");
    put(small, h * (1 - pad) - h * 0.05);
  }
}

const gentle: Kind[] = ["cafe", "bakery", "flowers", "beauty", "hair", "clothes", "daycare"];
const sober: Kind[] = ["clinic", "office", "pharmacy", "books", "jewels"];
function style(kind: Kind, seed: number): keyof typeof letters {
  const list: (keyof typeof letters)[] = gentle.includes(kind)
    ? ["script", "slab", "narrow", "script", "poster"]
    : sober.includes(kind)
      ? ["narrow", "slab", "heavy", "narrow"]
      : ["heavy", "poster", "narrow", "slab", "heavy", "script"];
  return list[seed % list.length];
}
const capital = (s: string) =>
  s === s.toLocaleUpperCase("fr-CA") && /\p{L}{3}/u.test(s)
    ? s.toLocaleLowerCase("fr-CA").replace(/(^|[\s'’«(-])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase("fr-CA"))
    : s;
const font = (name: keyof typeof letters, size: number, words: string) => {
  // Letters beyond French come whole from one face instead of a mix of two.
  const known = /^[\u0020-\u00ff\u0152\u0153\u0178\u2013\u2018\u2019\u201c\u201d\u2022\u20ac]*$/.test(words);
  const weight = name === "narrow" ? 600 : name === "slab" ? 700 : 400;
  return known ? `${weight} ${size}px "${letters[name]}", Arial, sans-serif` : `700 ${size}px Arial, sans-serif`;
};
const shaped = (name: keyof typeof letters, s: string) =>
  name === "script" ? capital(s) : name === "narrow" || name === "poster" ? s.toLocaleUpperCase("fr-CA") : s;

function line(ink: Ink, words: string, face: keyof typeof letters, x: number, y: number, size: number, wide: number) {
  ink.font = font(face, size, words);
  const real = ink.measureText(words).width;
  ink.save();
  ink.translate(x, y);
  if (real > wide) ink.scale(wide / real, 1);
  ink.fillText(words, 0, 0);
  ink.restore();
  return Math.min(real, wide);
}

/** A few plain pictures of a trade, drawn in a unit circle. */
const pictures: Partial<Record<Kind, (ink: Ink) => void>> = {
  cafe(i) { i.beginPath(); i.moveTo(-0.6, -0.25); i.lineTo(0.4, -0.25); i.quadraticCurveTo(0.35, 0.55, -0.1, 0.6); i.quadraticCurveTo(-0.55, 0.55, -0.6, -0.25); i.fill(); i.lineWidth = 0.12; i.beginPath(); i.arc(0.45, 0.02, 0.22, -1.4, 1.6); i.stroke(); i.fillRect(-0.75, 0.68, 1.3, 0.1); for (const x of [-0.35, -0.1, 0.15]) { i.beginPath(); i.moveTo(x, -0.4); i.quadraticCurveTo(x + 0.15, -0.6, x, -0.85); i.stroke(); } },
  bakery(i) { i.rotate(-0.5); i.beginPath(); i.ellipse(0, 0, 0.92, 0.32, 0, 0, 7); i.fill(); i.globalCompositeOperation = "destination-out"; i.lineWidth = 0.09; for (const x of [-0.45, -0.1, 0.25, 0.6]) { i.beginPath(); i.moveTo(x, -0.2); i.lineTo(x - 0.16, 0.16); i.stroke(); } i.globalCompositeOperation = "source-over"; },
  hair(i) { i.lineWidth = 0.13; for (const s of [-1, 1]) { i.beginPath(); i.arc(s * 0.32, 0.6, 0.22, 0, 7); i.stroke(); i.beginPath(); i.moveTo(s * 0.22, 0.4); i.lineTo(-s * 0.36, -0.9); i.stroke(); } },
  pharmacy(i) { i.fillRect(-0.25, -0.8, 0.5, 1.6); i.fillRect(-0.8, -0.25, 1.6, 0.5); },
  clinic(i) { i.fillRect(-0.2, -0.65, 0.4, 1.3); i.fillRect(-0.65, -0.2, 1.3, 0.4); },
  fruit(i) { i.beginPath(); i.arc(-0.22, 0.15, 0.5, 0, 7); i.arc(0.22, 0.15, 0.5, 0, 7); i.fill(); i.beginPath(); i.ellipse(0.2, -0.6, 0.3, 0.12, -0.6, 0, 7); i.fill(); },
  flowers(i) { for (let k = 0; k < 6; k++) { i.beginPath(); i.ellipse(0.42 * Math.cos(k * 1.047), 0.42 * Math.sin(k * 1.047), 0.33, 0.2, k * 1.047, 0, 7); i.fill(); } },
  cleaner(i) { i.lineWidth = 0.11; i.beginPath(); i.moveTo(0, -0.25); i.lineTo(0.85, 0.4); i.lineTo(-0.85, 0.4); i.closePath(); i.stroke(); i.beginPath(); i.arc(0, -0.48, 0.22, -3.1, 1.6); i.stroke(); },
  books(i) { for (const s of [-1, 1]) { i.beginPath(); i.moveTo(s * 0.06, -0.45); i.quadraticCurveTo(s * 0.5, -0.7, s * 0.9, -0.45); i.lineTo(s * 0.9, 0.5); i.quadraticCurveTo(s * 0.5, 0.25, s * 0.06, 0.55); i.fill(); } },
};

/** The words of a sign on its board, or alone on a wall when it has none. */
export function signPrint(ink: Ink, w: number, h: number, text: string, color: string, board: string | undefined, kind: Kind, seed: number) {
  if (board) { ink.fillStyle = board; ink.fillRect(0, 0, w, h); }
  ink.fillStyle = ink.strokeStyle = color;
  ink.textAlign = "center";
  ink.textBaseline = "alphabetic";
  const face = style(kind, seed);
  const [main, small] = splitWords(text);
  const words = shaped(face, main).split(" ");
  const below = small ? 0.27 : 0;
  const picture = !small && w > h * 4.2 && seed % 3 === 0 ? pictures[kind] : undefined;
  const left = picture ? h * 0.95 : 0;
  const room = (w - left) * 0.93;
  let best = { size: 0, lines: [""] };
  for (let n = 1; n <= Math.min(4, words.length); n++) {
    const lines = wrap(words, n);
    ink.font = font(face, 100, main);
    const wide = Math.max(...lines.map((l) => ink.measureText(l).width));
    const tall = (h * (0.86 - below)) / (n * (face === "script" ? 1.32 : 1.06));
    const size = Math.min(tall, (room / wide) * 100);
    if (size > best.size) best = { size, lines };
  }
  const { size, lines } = best;
  const step = size * (face === "script" ? 1.2 : 1.04);
  const total = step * lines.length + h * below;
  const cap = face === "script" ? 0.3 : face === "narrow" ? 0.4 : 0.36;
  let y = (h - total) / 2 + step * 0.5 + size * cap;
  const x = left / 2 + w / 2;
  if (seed % 4 === 2) { ink.shadowColor = "rgba(0,0,0,.45)"; ink.shadowOffsetX = ink.shadowOffsetY = size * 0.045; }
  for (const l of lines) { line(ink, l, face, x, y, size, room); y += step; }
  ink.shadowColor = "transparent";
  if (small) {
    const s = Math.min(h * below * 0.72, size * 0.6);
    line(ink, small, face === "script" ? "slab" : "narrow", x, (h + total) / 2 - h * below * 0.25, s, room);
  }
  if (picture) {
    ink.save();
    ink.translate(h * 0.62, h / 2);
    ink.scale(h * 0.34, h * 0.34);
    picture(ink);
    ink.restore();
  }
  if (board && seed % 5 === 1) { ink.lineWidth = h * 0.02; ink.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h * 0.9); }
}

/** The name on the glass, over a few words when there are any. */
export function glassPrint(ink: Ink, w: number, h: number, name: string, kind: Kind, seed: number, list: string[]) {
  const face = style(kind, seed + 1);
  const color = ["#fbf6e8", "#f3dfa4", "#ffffff"][seed % 3];
  ink.fillStyle = ink.strokeStyle = color;
  // The film throws a shadow on what stands behind it, which carries it over a light room.
  ink.shadowColor = "rgba(24,22,20,0.7)";
  ink.shadowBlur = h * 0.03;
  ink.shadowOffsetY = h * 0.008;
  ink.textAlign = "center";
  ink.textBaseline = "middle";
  const [main] = splitWords(name);
  const words = shaped(face, main).split(" ");
  const lines = wrap(words, main.length > 14 ? 2 : 1);
  const size = (h * 0.42) / lines.length;
  lines.forEach((l, i) => line(ink, l, face, w / 2, h * (0.24 + (i - (lines.length - 1) / 2) * 0.24), size * 1.2, w * 0.96));
  if (list.length) {
  ink.lineWidth = Math.max(1, h * 0.008);
  ink.beginPath(); ink.moveTo(w * 0.3, h * 0.53); ink.lineTo(w * 0.7, h * 0.53); ink.stroke();
  line(ink, list.slice(0, 2).join("  •  "), "narrow", w / 2, h * 0.66, h * 0.12, w * 0.9);
  line(ink, list.slice(2, 4).join("  •  "), "narrow", w / 2, h * 0.83, h * 0.12, w * 0.9);
  }
  ink.shadowColor = "transparent";
}
export function hoursPrint(ink: Ink, w: number, h: number, seed: number) {
  ink.fillStyle = seed % 2 ? "#f7f4ea" : "#22282c";
  ink.fillRect(0, 0, w, h);
  ink.fillStyle = seed % 2 ? "#23282c" : "#f3efe2";
  ink.textBaseline = "middle";
  ink.textAlign = "center";
  line(ink, "HEURES D'OUVERTURE", "narrow", w / 2, h * 0.1, h * 0.09, w * 0.9);
  const open = 7 + (seed % 4), close = 17 + (seed % 5);
  ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"].forEach((d, i) => {
    const y = h * (0.24 + i * 0.105);
    const late = i === 3 || i === 4 ? 2 : 0;
    const shut = i === 6 && seed % 3 !== 0;
    ink.textAlign = "left"; line(ink, d, "slab", w * 0.08, y, h * 0.068, w * 0.45);
    ink.textAlign = "right"; line(ink, shut ? "Fermé" : `${i > 4 ? open + 1 : open} h – ${Math.min(21, close + late - (i > 4 ? 1 : 0))} h`, "slab", w * 0.92, y, h * 0.068, w * 0.42);
  });
}
/** A lit tube sign. Drawn on black, which the dark room behind it hides. */
export function neonPrint(ink: Ink, w: number, h: number, seed: number) {
  const [a, b] = [["#ff4330", "#3f8cff"], ["#ff5a3c", "#46e08a"], ["#ff3b55", "#ffd23c"]][seed % 3];
  ink.fillStyle = "#0b0c0e"; ink.fillRect(0, 0, w, h);
  ink.lineWidth = h * 0.045; ink.strokeStyle = ink.shadowColor = b; ink.shadowBlur = h * 0.12;
  ink.beginPath(); ink.roundRect(h * 0.1, h * 0.1, w - h * 0.2, h * 0.8, h * 0.25); ink.stroke();
  ink.fillStyle = ink.shadowColor = a; ink.textAlign = "center"; ink.textBaseline = "middle";
  line(ink, "OUVERT", "narrow", w / 2, h * 0.53, h * 0.5, w * 0.74);
  ink.shadowBlur = 0;
}
export function numberPrint(ink: Ink, w: number, h: number, number: string, plate: boolean) {
  if (plate) { ink.fillStyle = "#e9e6da"; ink.fillRect(0, 0, w, h); ink.strokeStyle = "#33383c"; ink.lineWidth = h * 0.05; ink.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h * 0.88); }
  ink.fillStyle = plate ? "#22282c" : "#f4f1e6"; ink.textAlign = "center"; ink.textBaseline = "middle";
  line(ink, number, "slab", w / 2, h * 0.55, h * (plate ? 0.66 : 0.85), w * 0.9);
}
const papers = ["#f6d743", "#f28a30", "#f4f1e8", "#e85a8a", "#8cc6e0", "#d9e8a4", "#f4f1e8"];
/** Notices and posters taped inside the glass. */
export function posterPrint(ink: Ink, w: number, h: number, kind: Kind, seed: number) {
  const random = dice(seed);
  const paper = random.of(papers);
  ink.fillStyle = paper; ink.fillRect(0, 0, w, h);
  ink.textAlign = "center"; ink.textBaseline = "middle";
  const pick = Math.floor(random() * 6);
  const dark = "#20242a";
  if (pick === 0) {
    ink.fillStyle = "#c22a22"; ink.fillRect(0, 0, w, h * 0.34); ink.fillStyle = "#fff";
    line(ink, "ICI", "heavy", w / 2, h * 0.18, h * 0.2, w * 0.86);
    ink.fillStyle = dark; offers[kind].slice(0, 2).forEach((o, i) => line(ink, o, "slab", w / 2, h * (0.54 + i * 0.22), h * 0.13, w * 0.86));
  } else if (pick === 1) {
    ink.fillStyle = dark; ink.fillRect(w * 0.06, h * 0.05, w * 0.88, h * 0.5);
    ink.fillStyle = paper; ink.beginPath(); ink.arc(w / 2, h * 0.3, w * 0.24, 0, 7); ink.fill();
    ink.fillStyle = "#c22a22"; ink.beginPath(); ink.moveTo(w * 0.1, h * 0.55); ink.lineTo(w * 0.45, h * 0.2); ink.lineTo(w * 0.7, h * 0.55); ink.fill();
    ink.fillStyle = dark; line(ink, "CONCERT AU PARC", "poster", w / 2, h * 0.67, h * 0.12, w * 0.88);
    line(ink, "Entrée libre", "script", w / 2, h * 0.83, h * 0.09, w * 0.8);
  } else if (pick === 2) {
    ink.fillStyle = dark; line(ink, "CHAT PERDU", "heavy", w / 2, h * 0.12, h * 0.12, w * 0.9);
    ink.fillStyle = "#9a948a"; ink.fillRect(w * 0.15, h * 0.22, w * 0.7, h * 0.46);
    ink.fillStyle = "#3a322c"; ink.beginPath(); ink.ellipse(w / 2, h * 0.52, w * 0.17, h * 0.13, 0, 0, 7); ink.fill(); ink.beginPath(); ink.arc(w / 2, h * 0.38, w * 0.1, 0, 7); ink.fill();
    ink.beginPath(); ink.moveTo(w * 0.41, h * 0.36); ink.lineTo(w * 0.42, h * 0.27); ink.lineTo(w * 0.49, h * 0.32); ink.moveTo(w * 0.59, h * 0.36); ink.lineTo(w * 0.58, h * 0.27); ink.lineTo(w * 0.51, h * 0.32); ink.fill();
    ink.fillStyle = dark; for (let i = 0; i < 4; i++) ink.fillRect(w * 0.15, h * (0.75 + i * 0.055), w * (0.7 - 0.2 * (i === 3 ? 1 : 0)), h * 0.016);
  } else if (pick === 3) {
    ink.fillStyle = "#c22a22"; line(ink, "BIENVENUE", "heavy", w / 2, h * 0.5, h * 0.26, w * 0.88);
  } else if (pick === 4) {
    // A handwritten notice.
    ink.strokeStyle = "#2a3a78"; ink.lineWidth = Math.max(1, h * 0.012);
    for (let i = 0; i < 7; i++) { ink.beginPath(); for (let k = 0; k <= 24; k++) { const x = w * (0.1 + (0.8 - (i === 6 ? 0.3 : 0)) * (k / 24)), y = h * (0.14 + i * 0.12 + 0.02 * Math.sin(k * 1.9 + i * 3) * (0.4 + random())); if (k) ink.lineTo(x, y); else ink.moveTo(x, y); } ink.stroke(); }
  } else {
    ink.fillStyle = "#2f6a48"; ink.fillRect(0, 0, w, h * 0.22); ink.fillStyle = "#fff"; line(ink, "VENTE DE RUELLE", "narrow", w / 2, h * 0.115, h * 0.1, w * 0.9);
    ink.fillStyle = dark; line(ink, "Samedi 10 h", "slab", w / 2, h * 0.4, h * 0.12, w * 0.85); line(ink, "Bienvenue à tous", "script", w / 2, h * 0.64, h * 0.1, w * 0.85);
    ink.fillStyle = "#d8a63a"; for (let i = 0; i < 7; i++) { ink.beginPath(); ink.moveTo(w * (i / 7), h * 0.82); ink.lineTo(w * ((i + 1) / 7), h * 0.82); ink.lineTo(w * ((i + 0.5) / 7), h * 0.95); ink.fill(); }
  }
}
/** Chalk on black board, for a menu in the window or a stand on the sidewalk. */
export function chalkPrint(ink: Ink, w: number, h: number, title: string, list: string[], seed: number) {
  ink.fillStyle = "#23282a"; ink.fillRect(0, 0, w, h);
  const g = ink.createLinearGradient(0, 0, w, h); g.addColorStop(0, "rgba(255,255,255,.07)"); g.addColorStop(0.6, "rgba(255,255,255,0)"); ink.fillStyle = g; ink.fillRect(0, 0, w, h);
  ink.textAlign = "center"; ink.textBaseline = "middle"; ink.fillStyle = "#f4efe0";
  const words = splitWords(title)[0].split(" "),
    lines = wrap(words, list.length ? 1 : Math.min(3, words.length));
  lines.forEach((l, i) => line(ink, l, "script", w / 2, h * (0.15 + i * 0.16), h * 0.13, w * 0.86));
  ink.fillStyle = ["#f0c75a", "#f2a2a0", "#a8d8c0"][seed % 3];
  line(ink, seed % 2 ? "Bienvenue" : "Entrez", "narrow", w / 2, h * (list.length ? 0.32 : 0.76), h * (list.length ? 0.085 : 0.13), w * 0.8);
  ink.fillStyle = "#f4efe0";
  list.slice(0, 4).forEach((o, i) => line(ink, o, "slab", w / 2, h * (0.48 + i * 0.125), h * 0.08, w * 0.84));
}
/** The card on a door that only says one may come in. */
export function welcomePrint(ink: Ink, w: number, h: number, seed: number) {
  const [paper, letters] = [["#f7f4ea", "#b3261e"], ["#1f4a3c", "#f7f4ea"], ["#22282c", "#f6dc9a"]][seed % 3];
  ink.fillStyle = paper; ink.fillRect(0, 0, w, h);
  ink.strokeStyle = letters; ink.lineWidth = h * 0.03; ink.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h * 0.86);
  ink.fillStyle = letters; ink.textAlign = "center"; ink.textBaseline = "middle";
  line(ink, seed % 2 ? "ENTREZ" : "OUVERT", "narrow", w / 2, h * 0.53, h * 0.5, w * 0.8);
}
/** Which way the door opens, over a row of plain card marks. */
export function stickersPrint(ink: Ink, w: number, h: number, seed: number) {
  const random = dice(seed);
  ink.fillStyle = "#f2f0e8"; ink.fillRect(0, 0, w, h * 0.42);
  ink.fillStyle = "#20242a"; ink.textAlign = "center"; ink.textBaseline = "middle";
  line(ink, seed % 2 ? "POUSSEZ" : "TIREZ", "narrow", w / 2, h * 0.23, h * 0.32, w * 0.86);
  for (let i = 0; i < 3; i++) {
    const x = i * (w / 3), y = h * 0.52;
    ink.fillStyle = random.of(["#1f4a86", "#f2f0e8", "#2f7a4f", "#5a6066"]);
    ink.beginPath(); ink.roundRect(x + 2, y, w / 3 - 5, h * 0.44, h * 0.05); ink.fill();
    ink.fillStyle = "#c9ccd0"; ink.fillRect(x + w * 0.05, y + h * 0.14, w * 0.2, h * 0.08);
  }
}

/** Shares one sheet between prints of many heights, tallest first. */
export function pack(sizes: [number, number][], wide: number) {
  const order = sizes.map((_, i) => i).sort((p, q) => sizes[q][1] - sizes[p][1]);
  const places: [number, number][] = [];
  let x = 0, y = 0, row = 0;
  for (const i of order) {
    const [w, h] = sizes[i];
    if (x + w > wide) { x = 0; y += row; row = 0; }
    places[i] = [x, y];
    x += w;
    row = Math.max(row, h);
  }
  return { places, height: y + row };
}

/** Draws every print on one empty sheet and hangs them all as one mesh. */
export function* printMesh(prints: Print[], canvas: HTMLCanvasElement, material: T.Material): Chore<T.Mesh> {
  const pad = 2;
  let scale = 1, sizes: [number, number][], fit: ReturnType<typeof pack>;
  for (;;) {
    sizes = prints.map((p) => [Math.min(canvas.width, Math.ceil(p.w * p.sharp * scale) + 2 * pad), Math.ceil(p.h * p.sharp * scale) + 2 * pad]);
    fit = pack(sizes, canvas.width);
    if (fit.height <= canvas.height) break;
    scale *= 0.88;
  }
  const ink = canvas.getContext("2d")!;
  const n = prints.length;
  const position = new Float32Array(n * 12), normal = new Float32Array(n * 12), uv = new Float32Array(n * 8), glow = new Float32Array(n * 4);
  const index: number[] = [];
  const p = new T.Vector3();
  for (const [i, print] of prints.entries()) {
    yield;
    const [x, y] = fit.places[i], [w, h] = [sizes[i][0] - 2 * pad, sizes[i][1] - 2 * pad];
    ink.save();
    ink.beginPath(); ink.rect(x, y, w + 2 * pad, h + 2 * pad); ink.clip();
    ink.translate(x + pad, y + pad);
    print.draw(ink, w, h);
    ink.restore();
    const e = print.at.elements;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], k) => {
      p.set((a * print.w) / 2, (b * print.h) / 2, 0).applyMatrix4(print.at).toArray(position, (i * 4 + k) * 3);
      normal.set([e[8], e[9], e[10]], (i * 4 + k) * 3);
      uv.set([(x + pad + (a > 0 ? w : 0)) / canvas.width, 1 - (y + pad + (b > 0 ? 0 : h)) / canvas.height], (i * 4 + k) * 2);
      glow[i * 4 + k] = print.glow ?? 0;
    });
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const g = new T.BufferGeometry().setIndex(index);
  g.setAttribute("position", new T.BufferAttribute(position, 3));
  g.setAttribute("normal", new T.BufferAttribute(normal, 3));
  g.setAttribute("uv", new T.BufferAttribute(uv, 2));
  g.setAttribute("glow", new T.BufferAttribute(glow, 1));
  return new T.Mesh(g, material);
}
export function printMaterial(map: T.Texture) {
  const m = new T.MeshLambertMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = "attribute float glow; varying float lit;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nlit=glow;");
    s.fragmentShader = "varying float lit;\n" + s.fragmentShader.replace("#include <aomap_fragment>", evenLight).replace("#include <opaque_fragment>", `outgoingLight=mix(outgoingLight,diffuseColor.rgb*lit*mix(1.,.75,nightNow.y),min(1.,lit));
    // Most boards have a lamp over them or a tube inside, until the shop closes.
    if (nightNow.x>0.) {
      vec3 spot_=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
      float own=cityDice(floor(spot_.xz/7.));
      outgoingLight+=diffuseColor.rgb*nightNow.x*step(own,.8)*mix(.05,.55,shopOpen(cityDice(floor(spot_.zx/9.))));
    }
    #include <opaque_fragment>`);
  };
  return m;
}
