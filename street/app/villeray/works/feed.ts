import { activeOn, permitsFrom, type Listed, type Row } from "./records.ts";

const city = "https://donnees.montreal.ca/api/3/action/datastore_search";
const lists = { permits: "cc41b532-f12d-40fb-9f55-eb58c9a2b12b", impacts: "a2bc8014-488c-495d-941b-e7ae1999d1bd" };
/** The boroughs that the map touches, as the list writes them. */
const boroughs = ["Villeray-Saint-Michel-Parc-Extension", "Rosemont-La Petite-Patrie", "Ahuntsic-Cartierville"];

async function ask(list: string, filters: Record<string, string[]>, fields: string[], signal: AbortSignal, get: typeof fetch) {
  const query = new URLSearchParams({
    resource_id: list,
    filters: JSON.stringify(filters),
    fields: fields.join(),
    limit: "2000",
  });
  const answer = await get(`${city}?${query}`, { signal, credentials: "omit", referrerPolicy: "no-referrer" });
  if (!answer.ok) throw new Error(`The city answered ${answer.status}`);
  const { success, result } = (await answer.json()) as { success: boolean; result: { records: Row[] } };
  if (!success || !Array.isArray(result?.records)) throw new Error("The city sent no list");
  return result.records;
}

/** The day in Montréal, as year-month-day. */
export const today = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/** Asks the city for the works of a day within a part of the map. */
export async function cityWorks(
  day: string,
  within: (x: number, z: number) => boolean,
  signal: AbortSignal,
  get: typeof fetch = fetch,
): Promise<Listed> {
  const permits = await ask(
    lists.permits,
    { boroughid: boroughs },
    ["id", "permit_permit_id", "duration_start_date", "duration_end_date", "reason_category", "organizationname", "longitude", "latitude"],
    signal,
    get,
  );
  if (!permits.length) throw new Error("The city lists no works at all");
  const ours = permits.filter((r) => permitsFrom([r], []).some((p) => activeOn(p, day) && within(p.x, p.z)));
  const impacts = ours.length
    ? await ask(
        lists.impacts,
        { id_request: ours.map((r) => String(r.id)) },
        ["id_request", "name", "fromname", "toname", "streetimpactwidth", "streetimpacttype", "sidewalk_blockedtype", "backsidewalk_blockedtype", "bikepath_blockedtype"],
        signal,
        get,
      )
    : [];
  return { date: day, permits: permitsFrom(ours, impacts) };
}

/** Whether the streets of the map have snow on a day, so that the works of that day belong there. */
export const snowyDay = (day: string) => [11, 12, 1, 2, 3, 4].includes(Number(day.slice(5, 7)));

/**
 * The works for the snowy or the green streets. Today's come from the city itself, as long as it
 * answers soon; the other half of the year has those of a day that was kept.
 */
export async function worksFor(
  snowy: boolean,
  kept: (snowy: boolean) => Promise<Listed>,
  within: (x: number, z: number) => boolean,
  signal: AbortSignal,
  { day = today(), patience = 4000, get = fetch }: { day?: string; patience?: number; get?: typeof fetch } = {},
): Promise<{ listed: Listed; live: boolean }> {
  if (snowyDay(day) === snowy)
    try {
      const listed = await cityWorks(day, within, AbortSignal.any([signal, AbortSignal.timeout(patience)]), get);
      return { listed, live: true };
    } catch {
      signal.throwIfAborted();
    }
  return { listed: await kept(snowy), live: false };
}
