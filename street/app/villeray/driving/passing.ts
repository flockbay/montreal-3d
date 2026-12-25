/** Someone on the street who can be heard: a car or a bicycle with its place and its way. */
export type Passer = {
  id: number;
  x: number;
  z: number;
  /** Over the ground, in metres per second. */
  vx: number;
  vz: number;
  /** A tall car with a slower engine. */
  van: boolean;
};
/** Who listens: a place, the way they look (0 is towards -z, and it grows to the left) and their speed. */
export type Ear = { x: number; z: number; yaw: number; vx: number; vz: number };
export type Heard = { gain: number; pan: number; doppler: number; away: number };

/** How something at a place sounds to an ear. */
export function heardFrom(
  { x, z, yaw, vx, vz }: Ear,
  of: { x: number; z: number; vx?: number; vz?: number },
): Heard {
  const dx = of.x - x,
    dz = of.z - z,
    away = Math.hypot(dx, dz);
  const right = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  const closing = away
    ? (dx * (vx - (of.vx ?? 0)) + dz * (vz - (of.vz ?? 0))) / away
    : 0;
  return {
    away,
    gain: 1 / (1 + (away / 7) ** 1.7),
    // Sounds beside the ear come from both sides a little.
    pan: (right / Math.max(4, away)) * 0.85,
    doppler: 340 / (340 - Math.max(-60, Math.min(60, closing))),
  };
}

/** Gives a few voices to the nearest passers. A voice stays with its car until others are clearly nearer. */
export function nearestVoices(count: number, reach = 75) {
  const held: (number | undefined)[] = Array.from({ length: count });
  return function assign(ear: Ear, all: readonly Passer[]) {
    const away = (p: Passer) =>
      Math.hypot(p.x - ear.x, p.z - ear.z) * (held.includes(p.id) ? 0.8 : 1);
    const near = all
      .map((p) => ({ p, d: away(p) }))
      .filter(({ d }) => d < reach)
      .sort((a, b) => a.d - b.d)
      .slice(0, count)
      .map(({ p }) => p);
    held.forEach((id, i) => {
      if (id !== undefined && !near.some((p) => p.id === id)) held[i] = undefined;
    });
    for (const p of near) if (!held.includes(p.id)) held[held.indexOf(undefined)] = p.id;
    return held.map((id) => near.find((p) => p.id === id));
  };
}
