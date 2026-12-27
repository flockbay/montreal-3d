import { text } from "../locale.ts";
import type { Worksite } from "./setup.ts";
import { plainly, tradeOf, type Impact, type Permit } from "./records.ts";

/** What the card of a site says. */
export type Told = {
  street: string;
  between: string;
  what: string;
  /** Said when the kind of work was read from the name of the firm. */
  guessed: boolean;
  by: string;
  when: string;
  closes: string;
  permits: string[];
  /** Where it comes from, and of which day. */
  source: string;
  /** Works of a day long past. */
  past: boolean;
};
const day = (date: string, year = true) =>
  new Intl.DateTimeFormat(text("fr-CA", "en-CA"), { timeZone: "UTC", day: "numeric", month: "long", ...(year ? { year: "numeric" } : {}) }).format(
    new Date(date + "T12:00:00Z"),
  );
function span({ start, end }: Permit) {
  if (start === end) return day(start);
  const first = day(start, start.slice(0, 4) !== end.slice(0, 4));
  const last = day(end);
  return text(`Du ${first} au ${last}`, `${first} to ${last}`);
}

/** What a permit takes of the street, in plain words. */
export function closing({ lane, walk, far, bike }: Impact) {
  const said = {
    closed: text("Rue fermée", "Street closed"),
    both: text("Voies de stationnement et de circulation rétrécies", "Parking and traffic lanes narrowed"),
    traffic: text("Voie de circulation occupée", "Traffic lane taken"),
    parking: text("Voie de stationnement occupée", "Parking lane taken"),
    "": "",
  }[lane];
  const sides = walk === "closed" && far === "closed"
    ? text("deux trottoirs fermés", "both sidewalks closed")
    : walk === "closed" || far === "closed"
      ? text("un trottoir fermé", "one sidewalk closed")
      : walk || far ? text("trottoir rétréci", "sidewalk narrowed") : "";
  const all = [said, sides, bike ? text("piste cyclable touchée", "bike lane affected") : ""].filter(Boolean).join(", ");
  return all && all[0].toUpperCase() + all.slice(1);
}

export function tell({ site: { site }, date, live }: { site: Worksite; date: string; live: boolean }): Told {
  const [{ permit, impact }] = site.permits;
  const { trade, guessed } = tradeOf(permit);
  return {
    street: impact.street,
    between: impact.from && impact.to ? `${impact.from} – ${impact.to}` : "",
    get what() { return text(...plainly[trade]); },
    guessed,
    by: permit.by,
    get when() { return span(permit); },
    get closes() { return closing(impact); },
    permits: site.permits.map((p) => p.permit.id),
    get source() {
      const asOf = day(date);
      return live
        ? text(`données de la Ville consultées aujourd’hui, le ${asOf}`, `read from the city today, ${asOf}`)
        : text(`liste de la Ville du ${asOf}`, `the city's list of ${asOf}`);
    },
    past: !live,
  };
}
