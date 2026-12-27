import { useSyncExternalStore } from "react";
import { english, french, language, listen } from "./locale";

export function useText() {
  const locale = useSyncExternalStore(listen, language, () => "fr");
  return locale === "fr" ? french : english;
}
