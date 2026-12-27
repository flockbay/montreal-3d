import { blend, type Moves, type Worn } from "../bustle/moves.ts";
import { fade, gettingUp, handsOnGround, laid, lying, rising, smooth, tumble, type Blow, type Obstacles } from "../bustle/tumble.ts";

type Place = { x: number; y: number; z: number; heading: number };
/** How long the body takes from the way it moved to the way it falls. */
const slip = 0.12;

/** The player is knocked over by a car or thrown off a bicycle, lies there for a moment and gets up again. */
export function knocked(moves: Moves, own: Worn, from: Place, velocity: readonly [number, number], blow: Blow, was: "stands" | "rides" = "stands") {
  const body = tumble(own.joints, { ...from, tall: 1 }, was, velocity, blow),
    lies = lying(moves);
  const pose = moves.pose(),
    recorded = moves.pose();
  const place = { ...from },
    // Whoever is hit harder needs longer to come round.
    rest = 0.3 + Math.min(1.1, Math.hypot(blow.vx, blow.vz) * 0.07);
  let t = 0,
    lain = 0,
    clip: keyof typeof rising | undefined;
  return {
    place,
    pose,
    /** How far this has taken over from the movement before. */
    get share() {
      return clip ? 1 : Math.min(1, t / slip);
    },
    /** Falls on, or gets up. `eager` is someone who wants to go on. Says when they stand again. */
    advance(dt: number, world: Obstacles, eager: boolean) {
      t += dt;
      if (!clip) {
        body.advance(dt, world);
        [place.x, , place.z] = body.middle();
        if (body.still > 0.2 || t > 5) lain += dt;
        if (lain > (eager ? rest * 0.4 : rest)) {
          clip = body.up > 0 ? "rise back" : "rise front";
          Object.assign(place, gettingUp(body, lies[clip === "rise back" ? "back" : "front"]));
          t = 0;
        }
      }
      place.y = world.ground(place.x, place.z);
      laid(moves, own, body, { ...place, tall: 1 }, pose);
      if (!clip) return false;
      const share = Math.max(0, t - fade * 0.6) / rising[clip];
      moves.read(moves.clips[clip], Math.min(1, share), recorded);
      blend(pose, own.fit(recorded), smooth(t / fade));
      handsOnGround(pose, own);
      return share >= 1;
    },
  };
}
export type Knocked = ReturnType<typeof knocked>;
