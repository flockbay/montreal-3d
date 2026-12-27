export type Language = "fr" | "en";

export function initialLanguage(search: string, preference: string | null): Language {
  const requested = new URLSearchParams(search).get("lang");
  if (requested === "fr" || requested === "en") return requested;
  return preference === "en" ? "en" : "fr";
}

const preference = "montreal3d.language";
let current: Language = "fr";
if (typeof document !== "undefined") {
  let saved = null;
  try {
    saved = localStorage.getItem(preference);
  } catch {}
  current = initialLanguage(location.search, saved);
  document.documentElement.lang = current;
}

export const language = () => current;
const subscribers = new Set<() => void>();
export function listen(onChange: () => void) {
  subscribers.add(onChange);
  return () => { subscribers.delete(onChange); };
}

export function setLanguage(next: Language) {
  if (current === next) return;
  current = next;
  if (typeof document !== "undefined") {
    document.documentElement.lang = next;
    try {
      localStorage.setItem(preference, next);
    } catch {}
    const url = new URL(location.href);
    if (url.searchParams.has("lang")) {
      url.searchParams.set("lang", next);
      history.replaceState(history.state, "", url);
    }
  }
  for (const update of subscribers) update();
}

export function french<F, E>(fr: F, _en: E): F | E { return fr; }
export function english<F, E>(_fr: F, en: E): F | E { return en; }
export function text<F, E>(fr: F, en: E): F | E { return current === "fr" ? fr : en; }
