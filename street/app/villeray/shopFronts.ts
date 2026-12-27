import type { Drawing, Sign } from "./facades";
import type { Point } from "./geo";
import type { Store } from "./shops";
import { tone } from "./craft.ts";
import { chainFront, chainOf } from "./chains.ts";
import { emblemOf } from "./emblems.ts";
import { inkOn, sum } from "./shopInk.ts";
import { commonTrade, nounOf, tradeOf, type Kind } from "./shopKinds.ts";
import { shopGlass } from "./surfaces.ts";
import { portraitFront, replaced, withoutBoxes, type Closer, type Portrait } from "./shopPortraits.ts";

type Box = Drawing["boxes"][number];
export type Span = [left: number, right: number];
export type Rect = [left: number, right: number, bottom: number, top: number];
/** A shop front in the frame of its wall: metres to the right, up and out. */
export type ShopFront = {
  kind: Kind;
  // From the city's survey or from the sign. A shop without one shows its trade.
  name: string;
  // A real name. Nothing invented may stand beside it.
  known: boolean;
  civic: string;
  seed: number;
  // The whole opening, from the floor of the shop to the top of the glass.
  opening: Rect;
  panes: Rect[];
  door?: Rect;
  frame: string;
  // Middle of the plate with the civic number, where a photo shows one.
  plate?: [u: number, v: number];
  // Whether a board, a valance or the wall above already carries the name.
  signed: boolean;
  // Stretches of the wall where steps, rails or other doors leave no room.
  busy: Span[];
  // Drawn from a photo of this very shop, with what shows close by. Nothing else is added to it.
  closer?: Closer;
};

// The colours that stand for the inside of a shop and for its glass in a drawing.
const inside = "#2b2a28",
  glasses = ["#59646a", "#4c555a"];
/** Glass lies this far behind the wall. What is inside starts here. */
export const glassDepth = -0.052;
/** The pane of a plain drawing stands behind the room that a near shop shows. */
export const paneDepth = -0.088;

export function seedOf(text: string) {
  let n = 7;
  for (const c of text) n = (n * 37 + c.charCodeAt(0)) % 100003;
  return n;
}
const rect = ([x, y, , w, h]: Box): Rect => [x - w / 2, x + w / 2, y - h / 2, y + h / 2];
const over = (a: Span, b: Span) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]);

// A reading stops at sixty letters, sometimes inside a word.
export function wording(text: string) {
  const words = text.replace(/\s+/g, " ").trim();
  return words.length < 59 ? words : words.replace(/[\s·•,-]+\S*$/, "");
}

/** What a shop sells: what its chain sells, or what its words say outright. */
const kindOf = (name: string, words: string): Kind => chainOf(name)?.kind ?? tradeOf(words) ?? "neutral";

// The boxes of one shop front follow the dark box behind its glass.
function group(boxes: Box[], from: number) {
  const [l, r, b, t] = rect(boxes[from]);
  let to = from + 1;
  while (to < boxes.length) {
    const [x0, x1, y0, y1] = rect(boxes[to]);
    const part = x0 > l - 0.15 && x1 < r + 0.15 && y0 > b - 0.1 && y1 < t + 0.1;
    if (!part || boxes[to][6] === inside) break;
    to++;
  }
  // The board above it comes with a strip that stands for letters.
  const board =
    to + 1 < boxes.length &&
    Math.abs(boxes[to][5] - 0.14) < 0.002 &&
    Math.abs(boxes[to + 1][5] - 0.015) < 0.002
      ? to
      : undefined;
  return { to, board };
}

const isFront = (boxes: Box[], i: number) =>
  boxes[i][6] === inside &&
  Math.abs(boxes[i][5] - 0.06) < 0.002 &&
  boxes.slice(i + 1, i + 12).some((b) => glasses.includes(b[6]));

/** Where a point of the map lies along the wall of a drawing. */
function alongWall({ a, b }: Pick<Drawing, "a" | "b">, [x, z]: Point) {
  const w = Math.hypot(a[0] - b[0], a[1] - b[1]);
  return (
    ((x - (a[0] + b[0]) / 2) * (a[0] - b[0]) + (z - (a[1] + b[1]) / 2) * (a[1] - b[1])) / w
  );
}

function busySpans(d: Drawing, boxes: Box[], skip: Set<number>) {
  const spans: Span[] = [];
  const paths = new Set([d.path ?? [], d.paths ?? []].flat());
  boxes.forEach((box, i) => {
    if (skip.has(i) || paths.has(i)) return;
    const [l, r, b, t] = rect(box);
    if (b < 1.6 && t > 0.05 && box[2] + box[5] / 2 > 0.3) spans.push([l, r]);
  });
  for (const [p, q] of d.rods)
    if (Math.min(p[1], q[1]) < 1.6 && Math.max(p[2], q[2]) > 0.3)
      spans.push([Math.min(p[0], q[0]), Math.max(p[0], q[0])]);
  for (const part of d.parts ?? [])
    if (part[0] === "door") {
      const [x, , , w] = part.slice(5) as number[];
      spans.push([x - w / 2 - 0.25, x + w / 2 + 0.25]);
    }
  return spans
    .sort((p, q) => p[0] - q[0])
    .reduce<Span[]>((all, s) => {
      const last = all[all.length - 1];
      if (last && s[0] <= last[1] + 0.05) last[1] = Math.max(last[1], s[1]);
      else all.push([...s]);
      return all;
    }, [])
    .map(([l, r]): Span => [round(l), round(r)]);
}
// A range of numbers belongs to several doors and says none of them.
const number = (address: string) => address.match(/^\d+(?![\d\u2013-])/)?.[0] ?? "";
const round = (n: number) => Math.round(n * 1000) / 1000;

/** Names the shops of a drawing, gives every board its words and sets the glass in one plane. */
export function withShops(d: Drawing, stores: Store[], portraits: Record<string, Portrait> = {}): Drawing {
  return photographed(named(d, stores), portraits);
}

function named(d: Drawing, stores: Store[]): Drawing {
  const starts = d.boxes.map((_, i) => i).filter((i) => isFront(d.boxes, i));
  if (!starts.length && !d.signs?.length) return d;
  const boxes = d.boxes.map((b) => [...b] as Box);
  const signs = (d.signs ?? []).map((s) => {
    const sign = [...s] as Sign;
    sign[6] = wording(sign[6]);
    return sign;
  });
  const fronts: ShopFront[] = [];
  const skip = new Set<number>();
  const edge = (d.survey ?? [d.a, d.b]).join("/");
  const here = stores
    .filter((s) => [s.faceA, s.faceB].join("/") === edge)
    .map((s) => ({
      s,
      u: alongWall(d, [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2]),
    }));
  const taken = new Set<Store>();
  for (const from of starts) {
    const { to, board } = group(boxes, from);
    const opening = rect(boxes[from]);
    const span: Span = [opening[0], opening[1]];
    const panes: Rect[] = [];
    let door: Rect | undefined,
      frame = "#2c2c2c";
    for (let i = from; i < to; i++) {
      const box = boxes[i];
      skip.add(i);
      if (glasses.includes(box[6])) {
        panes.push(rect(box));
        if (Math.abs(box[5] - 0.03) < 0.002) door = rect(box);
        // A set-back door comes forward to the one plane of the glass.
        box[2] = paneDepth - 0.005;
        box[5] = 0.01;
        box[7] = box[8] = 0;
        box[9] = shopGlass;
      } else if (box[2] < -0.065 && i > from) box[2] += 0.055;
      if (Math.abs(box[5] - 0.08) < 0.002 && box[3] < 0.1) frame = box[6];
    }
    const store = here
      .filter(({ s, u }) => !taken.has(s) && u > span[0] - 1 && u < span[1] + 1)
      .sort((p, q) => Math.abs(p.u - (span[0] + span[1]) / 2) - Math.abs(q.u - (span[0] + span[1]) / 2))[0]?.s;
    if (store) taken.add(store);
    const mine = signs.filter(
      ([l, r, b, , , , words]) =>
        over([l, r], span) > 0.3 * Math.min(r - l, span[1] - span[0]) &&
        b < opening[3] + 2 &&
        /\p{L}{3}|\d{3}\D+\d{4}/u.test(words),
    );
    const words = mine.map((s) => s[6]).join(" ");
    const seed = seedOf(d.name + from);
    const known = Boolean(store || mine.length);
    const said = store?.name ?? mine.sort((p, q) => (q[3] - q[2]) * (q[1] - q[0]) - (p[3] - p[2]) * (p[1] - p[0]))[0]?.[6];
    const kind = known ? kindOf(said ?? "", [store?.name ?? "", words].join(" ")) : commonTrade(seed);
    const name = said ?? nounOf(kind, seed);
    let signed = mine.length > 0;
    if (board !== undefined) {
      skip.add(board).add(board + 1);
      const [l, r, b, t] = rect(boxes[board]);
      const bar = boxes[board + 1],
        color = boxes[board][6];
      // The strip becomes the moulding under the board.
      bar[0] = boxes[board][0];
      bar[1] = b + 0.02;
      bar[3] = r - l + 0.02;
      bar[4] = 0.04;
      bar[6] = tone(color, sum(color) < 200 ? 1.5 : 0.72);
      const clear = signs.every((s) => over([s[0], s[1]], [l, r]) < 0.2 || s[2] > t || s[3] < b);
      if (clear) {
        const w = Math.min(r - l - 0.2, (t - b) * 9);
        const mid = (l + r) / 2;
        signs.push([
          round(mid - w / 2), round(mid + w / 2), round(b + 0.06), round(t - 0.03),
          0.14, inkOn(color, seed), name, color,
        ]);
        signed = true;
      }
    }
    const valance = boxes.findIndex(
      (b) =>
        Math.abs(b[5] - 0.03) < 0.002 &&
        Math.abs(b[4] - 0.12) < 0.005 &&
        b[2] > 0.35 && b[1] > 1.9 && b[1] < opening[3] + 1.4 && b[3] > 1.4 &&
        over([b[0] - b[3] / 2, b[0] + b[3] / 2], span) > 0.5 * b[3],
    );
    if (valance >= 0) {
      const v = boxes[valance];
      v[4] = 0.22;
      v[1] -= 0.04;
      const [l, r, b, t] = rect(v);
      const mid = (l + r) / 2,
        w = Math.min(r - l - 0.2, 3.4);
      signs.push([
        round(mid - w / 2), round(mid + w / 2), round(b + 0.02), round(t - 0.02),
        round(v[2] + v[5] / 2 + 0.008), inkOn(v[6], seed),
        signed && !known ? nounOf(kind, seed) : name, v[6],
      ]);
      signed = true;
    }
    const plate = (d.parts ?? [])
      .filter((p) => p[0] === "fixture" && p[11] === "number_plate")
      .map((p) => p.slice(5, 7) as [number, number])
      .find(([u, v]) => u > span[0] - 0.1 && u < span[1] + 0.1 && v < opening[3] + 0.2);
    fronts.push({
      ...(plate ? { plate } : {}),
      kind, name: wording(name), civic: number(store?.address ?? d.name), known, seed,
      opening: opening.map(round) as Rect,
      panes: panes.map((p) => p.map(round) as Rect),
      ...(door ? { door: door.map(round) as Rect } : {}),
      frame, signed, busy: [],
    });
  }
  raiseSigns(signs, boxes);
  if (fronts.length) {
    const busy = busySpans(d, boxes, skip);
    for (const f of fronts) f.busy = busy.filter((s) => over(s, [f.opening[0], f.opening[1]]) > 0);
  }
  return {
    ...d,
    boxes,
    ...(signs.length ? { signs } : {}),
    ...(fronts.length ? { fronts } : {}),
  };
}

/** Puts what a photo shows of each shop in the place of the plain front that was measured for it. */
function photographed(d: Drawing, portraits: Record<string, Portrait>): Drawing {
  const found = (d.fronts ?? []).flatMap((f, i) => {
    const portrait = portraits[d.name + "#" + i];
    return portrait ? [{ i, f, portrait }] : [];
  });
  if (!found.length) return d;
  const starts = d.boxes.map((_, i) => i).filter((i) => isFront(d.boxes, i));
  const gone = new Set<number>();
  const added: Box[] = [],
    letters: Sign[] = [];
  const fronts = [...d.fronts!];
  let signs = d.signs ?? [];
  for (const { i, f, portrait } of found) {
    const whole = portrait.bays.length > 0;
    const old = replaced({ ...d, signs }, f.opening, portrait);
    for (const k of old.gone) gone.add(k);
    signs = old.signs;
    const { to, board } = group(d.boxes, starts[i]);
    if (whole) for (let k = starts[i]; k < to; k++) gone.add(k);
    if (board !== undefined && portrait.signs?.length) gone.add(board).add(board + 1);
    const [l, r, b, t] = f.opening;
    const name = portrait.name ?? f.name;
    const words = [name, ...(portrait.signs ?? []).flatMap((s) => [s.text, s.small ?? ""])].join(" ");
    const made = portraitFront(
      old.covered ? { ...portrait, awning: undefined } : portrait,
      { left: l, foot: 0, width: r - l, face: 0.005, back: -0.1, most: Math.min(d.height, t + 2.6), wall: { color: d.brick, surface: Math.min(11, d.surface ?? 0) } },
      { kind: kindOf(name, words), name: wording(name), known: true, civic: f.civic, seed: f.seed },
    );
    // A drawn opening can start above the sidewalk, on a wall that already has its base.
    const low = whole ? made.boxes.flatMap((box) => raised(box, b)) : made.boxes.filter((box) => box[2] > 0);
    added.push(...low);
    letters.push(...made.signs);
    fronts[i] = {
      ...f, kind: made.front.kind, name: made.front.name, known: true, closer: made.front.closer,
      signed: made.front.signed || f.signed,
      ...(whole ? { panes: made.front.panes, door: made.front.door, frame: made.front.frame, opening: [l, r, Math.min(b, made.front.opening[2]), t] as Rect } : {}),
      ...(f.plate ? { plate: f.plate } : {}),
    };
    if (!whole) fronts[i].closer = { ...made.front.closer!, recesses: [], covers: [] };
  }
  const kept = withoutBoxes(d, gone);
  const boxes = [...kept.boxes, ...added];
  raiseSigns(letters.filter((s) => s[4] > 0), boxes);
  return { ...kept, boxes, signs: [...signs, ...letters], fronts };
}

// The part of a box above a height.
function raised(box: Box, least: number): Box[] {
  const [l, r, b, t] = rect(box);
  if (t <= least + 0.01) return [];
  if (b >= least) return [box];
  const low = [...box] as Box;
  low[0] = (l + r) / 2;
  low[1] = (least + t) / 2;
  low[4] = t - least;
  return [low];
}

/** The shop fronts of a drawing on another wall: the same glass, never the same shop. */
export function lentFronts(d: Drawing, address: string, wide: number, tall: number, mirror: boolean): Pick<Drawing, "fronts" | "signs"> {
  if (!d.fronts?.length) return {};
  const ends = (l: number, r: number): Span => (mirror ? [-r * wide, -l * wide] : [l * wide, r * wide]);
  const place = ([l, r, b, t]: Rect): Rect => [...ends(l, r), b * tall, t * tall];
  const signs: Sign[] = [];
  const fronts = d.fronts.map((f, i): ShopFront => {
    const seed = seedOf(address + i);
    const kind = commonTrade(seed),
      name = nounOf(kind, seed);
    const own = (d.signs ?? []).filter((s) => s[7] && s[1] - s[0] > 0.8 && over([s[0], s[1]], [f.opening[0], f.opening[1]]) > 0.5 * (s[1] - s[0]));
    for (const [l, r, b, t, out, ink, , board] of own) signs.push([...ends(l, r), b * tall, t * tall, out, ink, name, board]);
    return {
      kind, name, known: false, civic: number(address), seed,
      opening: place(f.opening),
      panes: f.panes.map(place),
      ...(f.door ? { door: place(f.door) } : {}),
      ...(f.plate ? { plate: [f.plate[0] * wide * (mirror ? -1 : 1), f.plate[1] * tall] } : {}),
      frame: f.frame,
      signed: own.length > 0,
      busy: f.busy.map(([l, r]) => ends(l, r)),
    };
  });
  return { fronts, ...(signs.length ? { signs } : {}) };
}

// Letters stand on the foremost board behind them. A board of their own comes before a longer one.
function raiseSigns(signs: Sign[], boxes: Box[]) {
  for (const sign of signs) {
    const [l, r, b, t] = sign;
    const x = (l + r) / 2,
      y = (b + t) / 2;
    const behind = boxes.filter((box) => {
      const [x0, x1, y0, y1] = rect(box);
      return (
        !box[7] && !box[8] && x > x0 && x < x1 && y > y0 && y < y1 &&
        x1 - x0 > 0.6 * (r - l) && y1 - y0 > 0.5 * (t - b) && box[2] + box[5] / 2 < 0.5
      );
    });
    const face = (box: Box) => box[2] + box[5] / 2;
    const front = Math.max(0, ...behind.map(face));
    if (sign[4] > front + 0.3) continue;
    const own = behind.find(
      (box) =>
        box[2] > 0 &&
        rect(box).every((v, i) => Math.abs(v - (sign[i] as number)) < 0.16),
    );
    if (own && face(own) < front) own[2] += front + 0.012 - face(own);
    const board = own ?? behind.sort((p, q) => face(q) - face(p))[0];
    sign[4] = round(Math.max(sign[4], front + (own ? 0.022 : 0.01)));
    if (board && face(board) > 0.01 && !sign[8]) sign[7] ??= board[6];
  }
}

const boards = [
  "#24463e", "#312e2c", "#843626", "#eee4cb", "#152f48", "#632538",
  "#dbc298", "#3f535b", "#a4482c", "#2a302c", "#f2eee4", "#323438",
];
const paints = ["#233e37", "#55433c", "#282928", "#c9beab", "#433534", "#263744"];

/** The front of a surveyed shop that no photo shows: `w` metres wide, `h` high. */
export function plainFront(name: string, w: number, h: number, address = "", portrait?: Portrait, most = h) {
  if (!portrait?.bays.length) portrait = emblemOf(name, address, w, most) ?? portrait;
  const chain = chainOf(name);
  if (!portrait?.bays.length && chain) portrait = chainFront(chain, wording(name), w, h, most, seedOf(name + address));
  if (portrait?.bays.length) {
    const words = [name, ...(portrait.signs ?? []).flatMap((s) => [s.text, s.small ?? ""])].join(" ");
    return {
      ...portraitFront(
        portrait,
        { left: -w / 2, foot: 0, width: w, face: 0.05, back: -0.2, most },
        { kind: kindOf(name, words), name: wording(name), known: true, civic: number(address), seed: seedOf(name) },
      ),
      awning: undefined,
    };
  }
  const seed = seedOf(name);
  const kind = tradeOf(name) ?? "neutral";
  const boxes: Box[] = [],
    signs: Sign[] = [];
  const put = (l: number, r: number, b: number, t: number, z: number, depth: number, color: string, surface?: number) =>
    boxes.push([(l + r) / 2, (b + t) / 2, z, r - l, t - b, depth, color, 0, 0, surface]);
  const paint = paints[seed % paints.length],
    board = boards[seed % boards.length],
    sash = tone(paint, 0.85);
  // The front stands before the wall of the mapped building, on which its frame rests.
  const L = -w / 2,
    R = w / 2;
  const tall = Math.min(0.72, h * 0.2),
    head = h - tall - 0.08,
    sill = [0.35, 0.55, 0.42][seed % 3];
  put(L, R, 0, h, -0.12, 0.06, inside);
  const post = seed % 2 ? 0.24 : 0.14;
  for (const s of [-1, 1]) {
    const u = s * (w / 2 - post / 2);
    put(u - post / 2, u + post / 2, 0, h - tall, 0.02, 0.2, paint);
    if (seed % 2) {
      put(u - post / 2 - 0.03, u + post / 2 + 0.03, 0, 0.26, 0.04, 0.22, sash);
      put(u - post / 2 - 0.03, u + post / 2 + 0.03, h - tall - 0.14, h - tall, 0.04, 0.24, sash);
    }
  }
  const l = L + post,
    r = R - post,
    wide = Math.min(1.02, (r - l) * 0.42),
    side = seed % 3;
  const a = side === 0 ? l + 0.04 : side === 1 ? r - wide - 0.04 : -wide / 2;
  const door: Rect = [a + 0.05, a + wide - 0.05, 0.1, Math.min(2.12, head)];
  const panes: Rect[] = [door];
  const glass = ([x0, x1, y0, y1]: Rect) =>
    put(x0, x1, y0, y1, paneDepth - 0.005, 0.01, "#59646a", shopGlass);
  glass(door);
  put(a, a + 0.06, 0, head, -0.02, 0.09, sash);
  put(a + wide - 0.06, a + wide, 0, head, -0.02, 0.09, sash);
  put(a, a + wide, 0.02, 0.3, -0.03, 0.05, sash);
  put(a, a + wide, door[3] - 0.03, door[3] + 0.05, -0.02, 0.09, sash);
  if (head - door[3] > 0.2) {
    const light: Rect = [a + 0.05, a + wide - 0.05, door[3] + 0.05, head];
    panes.push(light);
    glass(light);
  }
  const transom = head > 2.5 && seed % 7 < 4 ? head - 0.5 : head;
  for (const [x0, x1] of [[l, a], [a + wide, r]]) {
    if (x1 - x0 < 0.3) {
      if (x1 - x0 > 0.01) put(x0, x1, 0, head, -0.02, 0.09, paint);
      continue;
    }
    put(x0, x1, 0, sill, 0, 0.12, seed % 4 === 1 ? "#a79b8b" : paint);
    put(x0, x1, sill, sill + 0.05, 0.03, 0.18, seed % 4 === 1 ? "#c4baa9" : sash);
    // A panelled base under the glass.
    if (seed % 4 !== 1 && x1 - x0 > 0.7)
      put(x0 + 0.12, x1 - 0.12, 0.1, sill - 0.08, 0.063, 0.01, tone(paint, 1.18));
    const n = Math.max(1, Math.round((x1 - x0) / (1.5 + (seed % 5) * 0.35)));
    // Equal panes, or one wide pane beside narrow ones.
    const wider = n > 1 && seed % 11 < 5 ? 1.7 : 1,
      step = (x1 - x0) / (n - 1 + wider);
    const edges = Array.from({ length: n + 1 }, (_, i) => x0 + step * (i ? i - 1 + wider : 0));
    for (let i = 0; i < n; i++) {
      const p: Rect = [edges[i] + 0.03, edges[i + 1] - 0.03, sill + 0.05, transom];
      panes.push(p);
      glass(p);
      if (transom < head) {
        const light: Rect = [p[0], p[1], transom + 0.05, head];
        panes.push(light);
        glass(light);
      }
      put(edges[i] - 0.03, edges[i] + 0.03, sill, head, -0.02, 0.09, sash);
    }
    if (transom < head) put(x0, x1, transom, transom + 0.05, -0.02, 0.08, sash);
  }
  put(L, R, head, h - tall, 0, 0.13, sash);
  // The board, its moulding and the cornice over it. Some boards fill the band over the glass,
  // some hang on it, and some names stand on the band itself.
  const hung = seed % 13 > 7 && w > 3.4,
    lettered = seed % 13 < 3;
  const room = Math.min(w - 0.3, tall * (hung ? 5 : 8.5));
  const band = hung || lettered ? paint : board;
  put(L, R, h - tall, h - 0.05, 0.07, 0.2, band);
  if (hung) put(-room / 2 - 0.08, room / 2 + 0.08, h - tall + 0.03, h - 0.08, 0.175, 0.04, board);
  put(L - 0.02, R + 0.02, h - tall - 0.03, h - tall + 0.02, 0.09, 0.26, tone(band, 0.75));
  put(L - 0.04, R + 0.04, h - 0.06, h + 0.02, 0.11, 0.32, tone(band, 0.82));
  signs.push([-room / 2, room / 2, h - tall + 0.06, h - 0.1, hung ? 0.2 : 0.18, inkOn(hung ? board : band, seed), wording(name), hung ? board : band]);
  const front: ShopFront = {
    kind, name: wording(name), civic: number(address), known: true, seed,
    opening: [l, r, 0, head], panes, door, frame: sash, signed: true, busy: [],
  };
  return { front, boxes, signs, awning: seed % 5 < 2 ? { color: board, y: head + 0.02 } : undefined };
}
