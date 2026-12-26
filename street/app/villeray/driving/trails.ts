import type { Gauges } from "./ride.ts";

type Spot = [x: number, y: number, z: number];
/** What flies up: tyre smoke, dust, snow, the breath of an exhaust, or what a broken engine lets off. */
export type Kind = "smoke" | "dust" | "snow" | "breath" | "steam" | "fumes" | "flame";
export type Puff = { kind: Kind; at: Spot; way: Spot; strength: number };
/** A mark between two moments of a wheel: its left and right edge then and now. */
export type Mark = { edges: [Spot, Spot, Spot, Spot]; strength: number };

/** What the wheels leave behind: marks on the ground and what they whirl up. */
export function trails(
  /** Metres between two pieces of a mark. */
  piece = 0.24,
  width = 0.17,
  luck: () => number = Math.random,
) {
  const last: ({ at: Spot; edge: [Spot, Spot] } | undefined)[] = [];
  const due = [0, 0, 0, 0, 0];
  return {
    advance(
      dt: number,
      /** Where the wheels stand: front right, front left, rear right, rear left. */
      feet: Spot[],
      tail: Spot,
      velocity: readonly [x: number, z: number],
      g: Gauges,
      winter: boolean,
    ) {
      const puffs: Puff[] = [],
        marks: Mark[] = [];
      const [vx, vz] = velocity,
        pace = Math.hypot(vx, vz);
      const soft = winter || g.surface === "grass";
      const loose = () => (luck() - 0.5) * 2;
      feet.forEach((at, i) => {
        const scrub = i < 2 ? g.slip.front - 0.8 : g.slip.rear;
        const pressed = Math.min(1, Math.max(0, scrub - 1.1) / 5);
        const before = last[i];
        if (!pressed) last[i] = undefined;
        else {
          const dx = at[0] - (before?.at[0] ?? at[0]),
            dz = at[2] - (before?.at[2] ?? at[2]),
            far = Math.hypot(dx, dz);
          if (!before || far > 3) last[i] = { at, edge: [at, at] };
          else if (far > piece) {
            const u = (-dz / far) * width * 0.5,
              v = (dx / far) * width * 0.5;
            const edge: [Spot, Spot] = [
              [at[0] - u, at[1], at[2] - v],
              [at[0] + u, at[1], at[2] + v],
            ];
            // The first piece begins as wide as it ends.
            const from: [Spot, Spot] =
              before.edge[0] === before.edge[1]
                ? [
                    [before.at[0] - u, before.at[1], before.at[2] - v],
                    [before.at[0] + u, before.at[1], before.at[2] + v],
                  ]
                : before.edge;
            marks.push({ edges: [...from, ...edge], strength: pressed });
            last[i] = { at, edge };
          }
        }
        const kind: Kind = winter ? "snow" : g.surface === "grass" ? "dust" : "smoke";
        const rate = soft
          ? (i > 1 ? Math.min(1, Math.max(0, pace - 4) / 14) * 12 : 0) + pressed * 12
          : // A blow pushes the tyres aside for a moment, too short to heat them.
            Math.min(1, Math.max(0, scrub - 2.6) / 5) * 24 * (1 - g.shaken);
        due[i] = rate ? due[i] + rate * dt : 0;
        for (; due[i] > 1; due[i]--)
          puffs.push({
            kind,
            at: [at[0] + loose() * 0.12, at[1] + 0.1, at[2] + loose() * 0.12],
            // Smoke hangs where the wheel was, spray follows the car for a moment.
            way: [
              vx * (soft ? 0.38 : 0.2) + loose() * 0.5,
              soft ? 0.7 + luck() * pace * 0.07 : 0.35 + luck() * 0.4,
              vz * (soft ? 0.38 : 0.2) + loose() * 0.5,
            ],
            strength: soft ? 0.35 + rate / 40 : 0.3 + rate / 34,
          });
      });
      // Warm breath in the cold, until the car outruns it.
      if (winter && pace < 9 && g.ails?.running !== false) due[4] += (3.5 + 9 * g.load) * dt;
      for (; due[4] > 1; due[4]--)
        puffs.push({
          kind: "breath",
          at: tail,
          way: [vx * 0.3 + loose() * 0.15, 0.25 + luck() * 0.2, vz * 0.3 + loose() * 0.15],
          strength: 0.5 + 0.4 * g.load,
        });
      return { puffs, marks };
    },
  };
}
