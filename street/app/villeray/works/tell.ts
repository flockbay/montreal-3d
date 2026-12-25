import type { Worksite } from "./layout.ts";
import { plainly, tradeOf, type Impact, type Permit } from "./records.ts";

/** What the card and the short tag of a site say. */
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
  new Intl.DateTimeFormat("en-CA", { timeZone: "UTC", day: "numeric", month: "long", ...(year ? { year: "numeric" } : {}) }).format(
    new Date(date + "T12:00:00Z"),
  );
const span = ({ start, end }: Permit) =>
  start === end ? day(start) : `${day(start, start.slice(0, 4) !== end.slice(0, 4))} to ${day(end)}`;

/** What a permit takes of the street, in plain words. */
export function closing({ lane, walk, far, bike }: Impact) {
  const said = {
    closed: "Street closed",
    both: "Parking and traffic lanes narrowed",
    traffic: "Traffic lane taken",
    parking: "Parking lane taken",
    "": "",
  }[lane];
  const sides = walk === "closed" && far === "closed" ? "both sidewalks closed" : walk === "closed" || far === "closed" ? "one sidewalk closed" : walk || far ? "sidewalk narrowed" : "";
  const all = [said, sides, bike ? "bike lane affected" : ""].filter(Boolean).join(", ");
  return all && all[0].toUpperCase() + all.slice(1);
}

export function tell({ site: { site }, date, live }: { site: Worksite; date: string; live: boolean }): Told {
  const [{ permit, impact }] = site.permits;
  const { trade, guessed } = tradeOf(permit);
  return {
    street: impact.street,
    between: impact.from && impact.to ? `${impact.from} – ${impact.to}` : "",
    what: plainly[trade],
    guessed,
    by: permit.by,
    when: span(permit),
    closes: closing(impact),
    permits: site.permits.map((p) => p.permit.id),
    source: live ? `read from the city today, ${day(date)}` : `the city's list of ${day(date)}`,
    past: !live,
  };
}
export const inShort = ({ what, when, by }: Told) => [what, by, when].filter(Boolean).join(" · ");
