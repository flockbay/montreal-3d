// Keeps the city's list of street works of a day, for the season when it is not the present one and
// for whoever cannot reach the city. Usage:
//   AREA=<slug> node works.mjs <summer|winter> <day as 2025-08-08> <permits.csv> <impacts.csv>
// Both files come from https://donnees.montreal.ca/dataset/info-travaux (CC BY 4.0).
import { readFileSync, writeFileSync } from "node:fs";
import { area, files } from "./here.mjs";
import { activeOn, permitsFrom } from "./app/villeray/works/records.ts";
import { zone } from "./app/villeray/zone.ts";

/** Reads comma separated values with quotes, which may hold line breaks. */
export function table(text) {
  const rows = [[""]];
  let quoted = false;
  const said = text.replace(/^\ufeff/, "");
  for (let i = 0; i < said.length; i++) {
    const c = said[i],
      row = rows[rows.length - 1];
    if (c === '"') {
      if (quoted && said[i + 1] === '"') row[row.length - 1] += said[++i];
      else quoted = !quoted;
    } else if (c === "," && !quoted) row.push("");
    else if (c === "\n" && !quoted) rows.push([""]);
    else if (c !== "\r" || quoted) row[row.length - 1] += c;
  }
  const [head, ...body] = rows.filter((r) => r.length > 1);
  return body.map((r) => Object.fromEntries(head.map((name, i) => [name, r[i]])));
}

if (process.argv[1] === import.meta.filename) {
  const [season, date, permits, impacts] = process.argv.slice(2);
  if (!/^(summer|winter)$/.test(season) || !/^\d{4}-\d\d-\d\d$/.test(date) || !impacts)
    throw new Error("node works.mjs <summer|winter> <day> <permits.csv> <impacts.csv>");
  const [a, b] = [permits, impacts].map((f) => table(readFileSync(f, "utf8")));
  const listed = {
    date,
    permits: permitsFrom(a, b, area.origin)
      .filter((p) => activeOn(p, date) && zone.away(p.x, p.z) < 0)
      .sort((p, q) => p.id.localeCompare(q.id)),
  };
  writeFileSync(
    new URL(`place/${season}.json`, files),
    `{"date":"${date}","permits":[\n${listed.permits.map((p) => JSON.stringify(p)).join(",\n")}\n]}\n`,
  );
  console.log(season, date, listed.permits.length, "permits");
}
