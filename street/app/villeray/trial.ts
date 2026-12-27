import { text } from "./locale.ts";
import type { Place } from "./geo";
import type { Observation } from "./observations";

export type Trial = {
  examples: string[];
  observations: Observation[];
  sources: Record<string, string>;
};
export function trialStops(rows: Place[], addresses: string[]) {
  const byName = new Map(
    rows.filter((p) => p.face && p.roof && !p.shop).map((p) => [p.name, p]),
  );
  return addresses.flatMap((name) => byName.get(name) ?? []);
}
export function trialIndex(params: URLSearchParams, count: number) {
  const index = Number(params.get("trial") ?? params.get("facades")) - 1;
  return Number.isInteger(index) && index >= 0 && index < count ? index : 0;
}
export function trialLink(href: string, index: number, city: boolean) {
  const url = new URL(href);
  url.searchParams.set(
    url.searchParams.has("facades") ? "facades" : "trial",
    String(index + 1),
  );
  if (city) url.searchParams.delete("model");
  else url.searchParams.set("model", "base");
  return url;
}
export async function loadTrial(
  signal: AbortSignal,
): Promise<Trial | undefined> {
  if (!new URLSearchParams(location.search).has("trial")) return;
  const result = await fetch("/district/trial.json", { signal });
  if (!result.ok) throw Error("Trial dataset unavailable");
  return result.json();
}

export function evidenceLabel(
  city: boolean,
  observed: boolean,
  inferred: number,
) {
  if (!city) return text("Modèle de base", "Base model");
  if (!observed) return text("Couleur seulement", "Colour only");
  return inferred ? text("Disposition mixte", "Mixed layout") : text("Disposition d’après les photos", "Photo layout");
}

type Frame = Pick<import("./facades").Drawing, "a" | "b" | "height">;

// One address can span several parallel wall planes with different setbacks.
export function tourFrames(drawings: (Frame & { name: string })[]) {
  const frames = new Map<string, Frame>();
  for (const { name, a, b, height } of drawings) {
    const frame = frames.get(name);
    if (!frame) {
      frames.set(name, { a, b, height });
      continue;
    }
    const dx = frame.b[0] - frame.a[0],
      dz = frame.b[1] - frame.a[1];
    const along = ([x, z]: number[]) => x * dx + z * dz;
    if (along(a) < along(frame.a)) frame.a = a;
    if (along(b) > along(frame.b)) frame.b = b;
    frame.height = Math.max(height, frame.height);
  }
  return frames;
}
