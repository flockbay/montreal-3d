import * as T from "three";
import type { Sign, SignLook } from "./facades";
import { drawnPrint, signedChain, type SignSheet } from "./chains.ts";
import { glassDepth, type ShopFront } from "./shopFronts.ts";
import { nounOf, offers } from "./shopKinds.ts";
import {
  chalkPrint, glassPrint, hoursPrint, neonPrint, numberPrint, posterPrint,
  photographedPrint, signPrint, stickersPrint, welcomePrint, type Print,
} from "./shopPrint.ts";
import { dice } from "./shopRooms.ts";
import type { Board } from "./terraces.ts";

/** The colour of a sign that hangs out over the sidewalk. */
export const blade = (f: ShopFront) => ["#24463e", "#843626", "#152f48", "#312e2c"][f.seed % 4];

/** Metres that a hanging sign reaches out: a photo from across the street shows it edge on. */
export const bladeWidth = (wide: number, high: number) => Math.min(1, Math.max(0.45, wide, high * 0.6));

/** The drawing that a sign of a well-known shop names in place of a kind of letters. */
export const ownSign = (font?: string) => (font?.startsWith("drawn:") ? font.slice(6) : undefined);

/**
 * All that is written on a shop. A real name stands alone with what is true of any open
 * door: no hours, prices, offers or notices, which would be claims about a real business.
 */
export function prints(shop: { front: ShopFront; signs: Sign[]; frame: T.Matrix4 }, away: number, close: boolean, boards: Board[], rise: (u: number, z: number) => number, chains?: SignSheet, emblems?: SignSheet): Print[] {
  const list: Print[] = [];
  const { front: f, frame } = shop;
  /** Draws the sign that one shop alone has, or that of a chain on a board of its colour, once those drawings are here. */
  const known = (text: string, look: SignLook | undefined, board: string | undefined, hangs = false): Print["draw"] | undefined => {
    const own = ownSign(look?.[0]);
    if (own) return emblems && ((ink, w, h) => drawnPrint(ink, w, h, own, emblems, board));
    const c = chains && signedChain(text, f.name);
    if (!c) return;
    const behind = look?.[0] === "chain" ? board : ((hangs && c.hung) || c.band);
    return (ink, w, h) => drawnPrint(ink, w, h, c.key, chains, behind);
  };
  // Middle and size of all that hangs already: nothing covers anything else.
  const full: [number, number, number, number][] = [];
  const fine = Math.min(1, 15 / Math.max(4, away - 14));
  const hang = (u: number, v: number, z: number, turn = 0, lean = 0) =>
    new T.Matrix4().makeRotationY(turn).multiply(new T.Matrix4().makeRotationX(lean)).setPosition(u, v, z).premultiply(frame);
  for (const [l, r, b, t, out, color, text, board, look] of shop.signs) {
    const w = r - l, h = t - b;
    full.push([(l + r) / 2, (b + t) / 2, w, h]);
    list.push({
      w, h, at: hang((l + r) / 2, (b + t) / 2, out + 0.004),
      // Small letters need more pixels for each metre than large ones.
      sharp: Math.max(28, Math.min(420, 190 / Math.sqrt(h)) * fine),
      draw: known(text, look, board) ?? ((ink, a, c) => (look ? photographedPrint(ink, a, c, text, color, board, look) : signPrint(ink, a, c, text, color, board, f.kind, f.seed))),
    });
  }
  for (const { at: [l, r, b, t], board, ink: color, look, text } of f.closer?.blades ?? []) {
    const w = bladeWidth(r - l, t - b), u = (l + r) / 2;
    for (const s of [-1, 1])
      list.push({ w: w - 0.03, h: t - b - 0.03, sharp: 240 * fine, at: hang(u + s * 0.047, (b + t) / 2, 0.22 + w / 2, (s * Math.PI) / 2), draw: known(text, look, board, true) ?? ((ink, a, c) => photographedPrint(ink, a, c, text, color, board, look)) });
  }
  if (!close || !f.panes.length) return list;
  const random = dice(f.seed + 3);
  const back = glassDepth + 0.0052;
  const large = f.panes.filter((p) => p !== f.door && p[3] - p[2] > 0.8 && p[1] - p[0] > 0.6 && !(f.door && Math.abs(p[0] - f.door[0]) < 0.12));
  const wide = [...large].sort((p, q) => q[1] - q[0] - (p[1] - p[0]))[0];
  const names = f.known ? f.name : nounOf(f.kind, f.seed);
  const offered = f.known ? [] : offers[f.kind];
  const stick = (pane: number[], u: number, v: number, w: number, h: number) => {
    if (u - w / 2 < pane[0] + 0.03 || u + w / 2 > pane[1] - 0.03 || v - h / 2 < pane[2] + 0.02 || v + h / 2 > pane[3] - 0.02) return false;
    if (full.some(([a, b, c, d]) => Math.abs(a - u) < (c + w) / 2 + 0.04 && Math.abs(b - v) < (d + h) / 2 + 0.04)) return false;
    full.push([u, v, w, h]);
    return true;
  };
  if (wide && !f.closer && (!f.signed || random() < 0.5)) {
    const w = Math.min(1.7, (wide[1] - wide[0]) * 0.82), h = Math.min(w * 0.5, (wide[3] - wide[2]) * 0.42);
    const u = (wide[0] + wide[1]) / 2, v = Math.min(wide[3] - h / 2 - 0.12, f.opening[2] + 1.72);
    if (stick(wide, u, v, w, h))
      list.push({ w, h, sharp: 300 * fine, at: hang(u, v, glassDepth + 0.0066), draw: (ink, a, c) => glassPrint(ink, a, c, names, f.kind, f.seed, offered) });
  }
  if (f.door) {
    const [l, r, b, t] = f.door;
    const mid = (l + r) / 2, w = Math.min(0.26, (r - l) * 0.36);
    if (f.closer?.recesses.length) return list;
    if (f.known) list.push({ w, h: w * 0.5, sharp: 400 * fine, at: hang(mid, b + (t - b) * 0.68, back), draw: (ink, a, c) => welcomePrint(ink, a, c, f.seed) });
    else list.push({ w, h: w * 1.3, sharp: 460 * fine, at: hang(mid, b + (t - b) * 0.62, back), draw: (ink, a, c) => hoursPrint(ink, a, c, f.seed) });
    const [pu, pv] = f.plate ?? [mid, t - 0.13];
    if (f.civic) list.push({ w: 0.27, h: 0.13, sharp: 380 * fine, at: hang(pu, pv, f.plate ? 0.036 : glassDepth + 0.0066), draw: (ink, a, c) => numberPrint(ink, a, c, f.civic, Boolean(f.plate)) });
    list.push({ w: 0.2, h: 0.1, sharp: 360 * fine, at: hang(l + 0.16, b + (t - b) * 0.42, back), draw: (ink, a, c) => stickersPrint(ink, a, c, f.seed) });
  }
  const busyKinds = ["grocery", "fabric", "electronics", "cleaner", "fruit", "hardware", "butcher"].includes(f.kind);
  if (!f.closer && random() < (busyKinds || ["restaurant", "bar", "hair", "cafe"].includes(f.kind) ? 0.35 : 0.1)) {
    const w = 0.5, h = 0.22;
    for (const pane of [...large].reverse()) {
      const v = Math.min(pane[3] - 0.22, f.opening[2] + 2.05);
      const u = [pane[1] - w / 2 - 0.12, pane[0] + w / 2 + 0.12].find((u) => stick(pane, u, v, w, h));
      if (u === undefined) continue;
      list.push({ w, h, sharp: 300 * fine, glow: 2.6, at: hang(u, v, back), draw: (ink, a, c) => neonPrint(ink, a, c, f.seed) });
      break;
    }
  }
  if (!f.known && (f.kind === "cafe" || f.kind === "restaurant") && f.door && random() < 0.7) {
    // The menu beside the door.
    const pane = [...large].sort((p, q) => Math.abs(p[0] - f.door![0]) - Math.abs(q[0] - f.door![0]))[0];
    const w = 0.42, h = 0.62;
    if (pane) {
      const u = pane[0] > f.door[0] ? pane[0] + w / 2 + 0.08 : pane[1] - w / 2 - 0.08, v = Math.min(pane[3] - 0.5, f.opening[2] + 1.42);
      if (stick(pane, u, v, w, h)) list.push({ w, h, sharp: 380 * fine, at: hang(u, v, back), draw: (ink, a, c) => chalkPrint(ink, a, c, names, offered, f.seed + 2) });
    }
  }
  if (!f.known) for (const pane of large) {
    const [l, r, b] = pane;
    const n = random() < (busyKinds ? 0.75 : 0.3) ? 1 + Math.floor(random() * (busyKinds ? 2.4 : 1.2)) : 0;
    for (let i = 0; i < n; i++) {
      const h = random.between(0.24, 0.55), w = h * 0.74;
      const u = random() < 0.5 ? l + w / 2 + random.between(0.06, 0.2) : r - w / 2 - random.between(0.06, 0.2);
      const v = b + h / 2 + random.between(0.05, 0.8);
      if (!stick(pane, u, v, w, h)) continue;
      const seed = f.seed + i * 31 + Math.round((l + 20) * 13);
      list.push({ w, h, sharp: 260 * fine, at: new T.Matrix4().makeRotationZ(random.between(-0.04, 0.04)).setPosition(u, v, back).premultiply(frame), draw: (ink, a, c) => posterPrint(ink, a, c, f.kind, seed) });
    }
  }
  for (const { u, z, yaw } of boards)
    for (const s of [0, 1])
      list.push({
        w: 0.52, h: 0.8, sharp: 300 * fine,
        at: new T.Matrix4().makeRotationX(-0.17).setPosition(0, 0.52, 0.167).premultiply(new T.Matrix4().makeRotationY(yaw + s * Math.PI)).premultiply(new T.Matrix4().makeTranslation(u, rise(u, z), z)).premultiply(frame),
        draw: (ink, a, c) => chalkPrint(ink, a, c, names, offered, f.seed),
      });
  if (f.seed % 10 === 3 && f.signed && !f.closer) {
    const u = f.opening[f.seed % 2] + (f.seed % 2 ? -0.1 : 0.1), v = f.opening[3] + 0.42;
        for (const s of [-1, 1])
      list.push({ w: 0.74, h: 0.5, sharp: 260 * fine, at: hang(u + s * 0.041, v, 0.68, (s * Math.PI) / 2), draw: (ink, a, c) => signPrint(ink, a, c, names, "#fff8e6", blade(f), f.kind, f.seed + 4) });
  }
  return list;
}
