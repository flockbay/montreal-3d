let folder = "";
/** From now on the files of a place are those in this folder. A page is in one place at a time. */
export function filesIn(base: string) {
  folder = base;
}
/** Where a file of the present place lies. */
export const fileOf = (path: string) => folder + path;

// Files of a place that someone is about to enter, still packed, by their address.
const ahead = new Map<string, Promise<Blob | undefined>>();
/** Fetches files before they are needed. Those that fail are asked for again by whoever needs them. */
export function bringAhead(addresses: readonly string[], signal?: AbortSignal, get: typeof fetch = fetch) {
  return Promise.all(
    addresses.map((address) => {
      const known = ahead.get(address);
      if (known) return known;
      const coming = get(address, { signal })
        .then((file) => (file.ok ? file.blob() : undefined))
        .catch(() => undefined);
      ahead.set(address, coming);
      return coming;
    }),
  );
}
/** Lets go of what was brought and never used, of these files or of all. */
export const letGo = (addresses: Iterable<string> = [...ahead.keys()]) => {
  for (const address of addresses) ahead.delete(address);
};

/** Fetches a file, or takes the one that was brought ahead. Each of those is given out once. */
export async function bring(address: string, init?: RequestInit): Promise<Response> {
  const coming = ahead.get(address);
  if (coming) {
    ahead.delete(address);
    const found = await coming;
    init?.signal?.throwIfAborted();
    if (found) return new Response(found);
  }
  return fetch(address, init);
}

/** What the first picture of an area is made of, and what follows it soon. */
export const kitOf = (base: string, phone: boolean) => {
  const size = phone ? "-phone" : "";
  return [
    ...["zone", "bixiStations", "fuelStations", "spots"].map((name) => `/place/${name}.json`),
    ...["district", "shops", "grounds", "homes", "streets", "streetlife", "lanes", "parks"].map((name) => `/district/${name}.bin`),
    ...["ground-first", `ground${size}`, `cover${size}`].map((name) => `/district/${name}.webp`),
    ...["forest", "yards", "yard-trees"].map((name) => `/greenery/${name}.bin`),
    ...["wayside.bin", "faces.json", `faces${size}.webp`].map((name) => `/signs/${name}`),
  ].map((path) => base + path);
};
