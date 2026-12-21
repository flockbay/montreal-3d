export const seasons = ["spring", "summer", "autumn", "winter"] as const;
export type Season = (typeof seasons)[number];
export function seasonFrom(value: string | null): Season {
  return seasons.find((s) => s === value) ?? "summer";
}
export function seasonalLink(href: string, season: Season) {
  const url = new URL(href);
  if (season === "summer") url.searchParams.delete("season");
  else url.searchParams.set("season", season);
  return url;
}
