export type Song = { title: string; artist: string };

const plain = (text: string) =>
  text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();

/** Reads from the list of a station what plays at this time, in milliseconds. Nothing once it is over. */
export function songOf(list: string, now: number): Song | undefined {
  const first = list.split("</nowplaying-info>")[0];
  const told = (name: string) =>
    plain(
      first.match(
        new RegExp(`name="${name}"><!\\[CDATA\\[([\\s\\S]*?)\\]\\]>`),
      )?.[1] ?? "",
    );
  const title = told("cue_title"),
    start = Number(told("cue_time_start")),
    long = Number(told("cue_time_duration")) || 240;
  if (!title || !start) return;
  // Some stations count in seconds, others in milliseconds.
  const lasts = long < 5000 ? long * 1000 : long;
  if (now > start + lasts + 25e3) return;
  return { title, artist: told("track_artist_name") };
}
/** Asks the server behind a stream what it plays. */
export async function songOn(mount: string, signal: AbortSignal) {
  const answer = await fetch(
    `https://np.tritondigital.com/public/nowplaying?mountName=${mount}&numberToFetch=1&eventType=track`,
    { signal, credentials: "omit" },
  );
  return answer.ok ? songOf(await answer.text(), Date.now()) : undefined;
}
