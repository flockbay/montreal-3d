const place = "quiet";
const hearers = new Set<(quiet: boolean) => void>();
let quiet: boolean | undefined;

/** Whether this visitor wants no sound. Kept from one visit to the next. */
export function isQuiet() {
  if (quiet === undefined)
    try {
      quiet = localStorage.getItem(place) === "yes";
    } catch {
      quiet = false;
    }
  return quiet;
}
export function setQuiet(to: boolean) {
  quiet = to;
  try {
    localStorage.setItem(place, to ? "yes" : "no");
  } catch {
    // Some browsers keep nothing. The choice then holds for this visit.
  }
  for (const tell of hearers) tell(to);
}
/** Calls back with every change. Returns how to stop that. */
export function onQuiet(tell: (quiet: boolean) => void) {
  hearers.add(tell);
  return () => void hearers.delete(tell);
}
