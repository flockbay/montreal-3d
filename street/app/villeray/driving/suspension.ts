import { builds, type Build } from "./builds.ts";
import { spring } from "./springs.ts";

/** What stands on the ground at each wheel: front right, front left, rear right, rear left. */
export type Four = [number, number, number, number];
/** The body of a car on the springs of its four wheels. */
export function suspension(height: number, pitch: number, roll: number, build: Build = builds.compact) {
  const { travel, soft } = build;
  // Soft springs swing slowly and long. A high weight leans further on them.
  const pace = soft ** -0.35,
    calm = soft ** -0.25,
    lean = soft * (build.high / 0.54);
  const heave = spring(height, 9.6 * pace, 0.36 * calm),
    nose = spring(pitch, 9 * pace, 0.38 * calm),
    side = spring(roll, 8.6 * pace, 0.42 * calm);
  // As far as the springs let the body tip, along the car and across it.
  const furthest = (most: number) => most * Math.max(0.6, Math.min(1.45, lean));
  const wheels = [
    spring(height, 45),
    spring(height, 45),
    spring(height, 45),
    spring(height, 45),
  ];
  const hop: Four = [0, 0, 0, 0];
  return {
    /** How far each wheel stands below the place it has on a level body, upwards positive. */
    hop,
    /** The height of the body, and its slope to the nose and to the right side. */
    get lie(): [height: number, pitch: number, roll: number] {
      return [heave.at, nose.at, side.at];
    },
    /**
     * Goes on for a moment over ground of these heights, half a wheelbase and half a track apart,
     * while the tyres push the car ahead and to its left.
     */
    advance(
      dt: number,
      ground: Four,
      [ahead, left]: readonly [number, number],
      half: number,
      track: number,
    ) {
      const [fr, fl, br, bl] = wheels.map((w, i) => w.follow(ground[i], dt));
      const level = (fr + fl + br + bl) / 4,
        slope = (fr + fl - br - bl) / (4 * half),
        bank = (fr + br - fl - bl) / (4 * track);
      heave.follow(level, dt);
      // The tail squats under power, the nose dives under the brakes, and the outer side goes down.
      nose.follow(slope + Math.max(-16, Math.min(12, ahead)) * 0.0024 * lean * (1.4 / half), dt);
      side.follow(bank - Math.max(-14, Math.min(14, left)) * 0.0066 * lean, dt);
      const dip = furthest(0.075) * Math.min(1, 1.4 / half),
        tip = furthest(0.11);
      nose.within(slope - dip, slope + dip);
      side.within(bank - tip, bank + tip);
      // The body rests on the wheel that has gone all the way up into its arch.
      const lowest = Math.max(
        ...[fr, fl, br, bl].map(
          (h, i) => h - nose.at * (i < 2 ? half : -half) - side.at * (i % 2 ? -track : track),
        ),
      ) - travel;
      heave.within(lowest, Math.max(lowest, level + travel));
      [fr, fl, br, bl].forEach((h, i) => {
        const u = i < 2 ? half : -half,
          v = i % 2 ? -track : track;
        const free = h - (heave.at + nose.at * u + side.at * v);
        hop[i] = Math.max(-travel, Math.min(travel, free));
      });
    },
    /** A blow from outside throws the body about. */
    blow(ahead: number, left: number) {
      nose.kick(Math.max(-0.7, Math.min(0.7, ahead * 0.05)));
      side.kick(Math.max(-0.8, Math.min(0.8, -left * 0.07)));
    },
  };
}
