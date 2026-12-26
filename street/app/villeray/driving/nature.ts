import type { Season } from "../seasons.ts";

const lively: Record<Season, { birds: number; chirps: number; hush: number; crickets: number }> = {
  spring: { birds: 0.5, chirps: 1, hush: 0, crickets: 0 },
  summer: { birds: 0.5, chirps: 1, hush: 0, crickets: 1 },
  autumn: { birds: 0.34, chirps: 0.3, hush: 0, crickets: 0 },
  winter: { birds: 0, chirps: 0, hush: 0.42, crickets: 0 },
};
/** How loud birds and crickets are, how often a bird calls and how much snow hushes, from day (0) to night (1). */
export function nature(season: Season, night: number) {
  const { birds, chirps, hush, crickets } = lively[season];
  // Birds stop at dusk, and crickets begin once it is nearly dark.
  const awake = Math.max(0, 1 - night * 1.6),
    late = Math.max(0, (night - 0.4) / 0.6);
  return { birds: birds * awake, chirps: chirps * awake, hush, crickets: crickets * late };
}
