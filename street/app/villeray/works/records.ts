import type { Point } from "../geo.ts";

/** What the city's list of street works says, in its own field names. */
export type Row = Record<string, string | number | null | undefined>;

/** How far a sidewalk is taken: closed, or narrowed with 1.5 m kept for walkers. */
export type Walk = "closed" | "narrowed" | "";
export type Impact = {
  street: string;
  from: string;
  to: string;
  /** Metres of roadway taken, the upper end of the city's step, or 0. */
  width: number;
  /** Which part of the roadway is taken. */
  lane: "parking" | "traffic" | "both" | "closed" | "";
  walk: Walk;
  /** The sidewalk across the street. */
  far: Walk;
  bike: boolean;
};
export type Permit = {
  id: string;
  /** First and last day, as year-month-day in Montréal. */
  start: string;
  end: string;
  reason: string;
  /** The firm that does it, where the city names one. */
  by: string;
  x: number;
  z: number;
  impacts: Impact[];
};
/** The permits that the city listed on a day. */
export type Listed = { date: string; permits: Permit[] };

const words = (v: Row[string]) => String(v ?? "").replace(/\s+/g, " ").trim();

const radians = Math.PI / 180;
/**
 * A place in the metres of a map, which are those of the city's own grid (MTM zone 8) from the
 * middle of that map, with z to the south.
 */
export function placed(longitude: number, latitude: number, [x, y]: Point): Point {
  const a = 6378137,
    f = 1 / 298.257222101,
    e2 = f * (2 - f),
    k0 = 0.9999;
  const p = latitude * radians,
    s = Math.sin(p),
    c = Math.cos(p);
  const n = a / Math.sqrt(1 - e2 * s * s),
    t = Math.tan(p) ** 2,
    q = (e2 / (1 - e2)) * c * c,
    l = (longitude + 73.5) * radians * c;
  const m =
    a *
    ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * p -
      ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * p) +
      ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * p) -
      ((35 * e2 ** 3) / 3072) * Math.sin(6 * p));
  const east = 304800 + k0 * n * (l + ((1 - t + q) * l ** 3) / 6 + ((5 - 18 * t + t * t + 72 * q) * l ** 5) / 120);
  const north =
    k0 * (m + n * Math.tan(p) * (l ** 2 / 2 + ((5 - t + 9 * q + 4 * q * q) * l ** 4) / 24));
  return [east - x, y - north];
}

/**
 * The city writes local time as if it were four or five hours earlier, so a first day begins the
 * evening before and a last day ends in its afternoon.
 */
const dayOf = (stamp: Row[string], hours: number) => {
  const at = Date.parse(words(stamp));
  return Number.isNaN(at) ? "" : new Date(at + hours * 3600e3).toISOString().slice(0, 10);
};

const walkOf = (v: Row[string]): Walk =>
  /^Barr/.test(words(v)) ? "closed" : /^Obstru/.test(words(v)) ? "narrowed" : "";
function laneOf(v: Row[string]): Impact["lane"] {
  const said = words(v).toLowerCase();
  if (said.startsWith("rue barr")) return "closed";
  const parking = said.includes("stationnement"),
    traffic = said.includes("circulation");
  return parking && traffic ? "both" : parking ? "parking" : traffic ? "traffic" : "";
}

/** Joins the two lists of the city: the permits, and what each takes of which street. */
export function permitsFrom(permits: readonly Row[], impacts: readonly Row[], origin: Point): Permit[] {
  const taken = new Map<string, Impact[]>();
  for (const r of impacts) {
    const lane = laneOf(r.streetimpacttype);
    const own: Impact = {
      street: words(r.name),
      from: words(r.fromname),
      to: words(r.toname),
      width: lane ? Number(/(\d+) m/.exec(words(r.streetimpactwidth))?.[1] ?? 0) : 0,
      lane,
      walk: walkOf(r.sidewalk_blockedtype),
      far: walkOf(r.backsidewalk_blockedtype),
      bike: /^(Barr|Obstru)/.test(words(r.bikepath_blockedtype)),
    };
    const id = words(r.id_request);
    taken.set(id, [...(taken.get(id) ?? []), own]);
  }
  return permits.flatMap((r) => {
    const [x, z] = placed(Number(r.longitude), Number(r.latitude), origin);
    const start = dayOf(r.duration_start_date, 5),
      end = dayOf(r.duration_end_date, 4);
    if (!r.longitude || !Number.isFinite(x + z) || !start || !end) return [];
    return {
      id: words(r.permit_permit_id),
      start,
      end,
      reason: words(r.reason_category),
      by: words(r.organizationname),
      x: Math.round(x * 10) / 10,
      z: Math.round(z * 10) / 10,
      impacts: taken.get(words(r.id)) ?? [],
    };
  });
}

export const activeOn = (p: Permit, day: string) => p.start <= day && day <= p.end;

/** What goes on at a site, which decides what stands there. */
export type Trade =
  | "sewer"
  | "inspection"
  | "sidewalk"
  | "paving"
  | "gas"
  | "cable"
  | "drilling"
  | "excavation"
  | "building"
  | "roof"
  | "moving"
  | "other";
const byReason: [RegExp, Trade][] = [
  [/égouts.*inspection/i, "inspection"],
  [/égouts/i, "sewer"],
  [/trottoirs/i, "sidewalk"],
  [/réseaux? routier/i, "paving"],
  [/gaz/i, "gas"],
  [/électri|aérien|aéro|massifs|puits/i, "cable"],
  [/forage/i, "drilling"],
  [/sans excavation/i, "building"],
  [/avec excavation/i, "excavation"],
  [/toiture/i, "roof"],
  [/déménagement/i, "moving"],
];
const byFirm: [RegExp, Trade][] = [
  [/pavage|asphalte/i, "paving"],
  [/excavation|michaudville/i, "sewer"],
  [/toiture|couvreur/i, "roof"],
  [/maçonnerie/i, "building"],
  [/énergir/i, "gas"],
  [/telecon|hydro|bell|vidéotron/i, "cable"],
];
const find = (list: [RegExp, Trade][], said: string) => list.find(([r]) => r.test(said))?.[1];
/**
 * What kind of work it is. Where the city only says "Autre", the name of the firm may tell, and then
 * it is `guessed`.
 */
export function tradeOf({ reason, by }: Pick<Permit, "reason" | "by">): { trade: Trade; guessed: boolean } {
  const known = find(byReason, reason);
  if (known) return { trade: known, guessed: false };
  const likely = find(byFirm, by);
  return { trade: likely ?? "other", guessed: Boolean(likely) };
}

export const plainly: Record<Trade, [fr: string, en: string]> = {
  sewer: ["Travaux sur une conduite d’eau ou d’égout", "Digging up a sewer or water main"],
  inspection: ["Inspection et nettoyage des égouts", "Inspecting and cleaning the sewer"],
  sidewalk: ["Réfection du trottoir", "Rebuilding the sidewalk"],
  paving: ["Réfection de la chaussée", "Repairing the road surface"],
  gas: ["Travaux sur une conduite de gaz", "Work on a gas main"],
  cable: ["Travaux sur des câbles souterrains", "Work on underground cables"],
  drilling: ["Forage pour analyser le sol", "Drilling to test the soil"],
  excavation: ["Construction avec excavation", "Building work with excavation"],
  building: ["Travaux en bordure de rue", "Building work beside the street"],
  roof: ["Travaux de toiture", "Roof work"],
  moving: ["Déménagement", "Moving"],
  other: ["Travaux de voirie", "Street works"],
};
