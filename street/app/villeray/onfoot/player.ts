import { reachFor, type Moves } from "../bustle/moves.ts";
import type { Person, Shape } from "../bustle/folk.ts";
import type { Bulk, Shot } from "../driving/follower.ts";
import type { Blow, Obstacles } from "../bustle/tumble.ts";
import type { Fleet } from "../driving/ride.ts";
import { ease, turnBetween } from "../driving/springs.ts";
import type { Point } from "../geo.ts";
import { gait } from "./gait.ts";
import { knocked, type Knocked } from "./knocked.ts";
import { flow, overShoulder, type Clearing } from "./over.ts";
import { aroundCar, doorAt, doorsOf, placeOf, seating, takes, type Cabin, type Place } from "./seat.ts";
import { stroller, type Ways, type Wish } from "./stroll.ts";

/** The cars of the streets, as someone on foot meets them. */
export type Doors = {
  fleet: Fleet;
  cabin(car: number): Cabin;
  open(car: number, wide: number, place?: Place): void;
  /** How fast a car goes over the ground that someone else drives, in metres per second. */
  speed(car: number): readonly [number, number];
};
type Door = { car: number; place: Place; spot: Point; heading: number };
type Act = Door & { what: "leave" | "walk" | "enter"; t: number; before: number };

const at = ([x, , z, heading]: ArrayLike<number> & Iterable<number>, ahead: number, right: number): Point => {
  const c = Math.cos(heading),
    s = -Math.sin(heading);
  return [x + ahead * c - right * s, z + ahead * s + right * c];
};
/** A car that goes faster than this does not let anyone in. */
const rolling = 0.8;

/** The one whom the player moves on foot, and who gets in and out of cars. */
export function player(moves: Moves, shape: Shape, ways: Ways, clearing: Clearing, doors: Doors, ground: (x: number, z: number) => number) {
  const { fleet } = doors;
  const body = gait(moves, shape, (x, z, y) => ways.floor(x, z, y));
  const acting = moves.pose();
  let walker = stroller(0, 0, 0, ways),
    camera = overShoulder(walker.me, clearing, ground),
    act: Act | undefined,
    fallen: Knocked | undefined,
    seat: ReturnType<typeof seating> | undefined,
    // How far the pose is still that of getting out.
    left = 0,
    flowing: ReturnType<typeof flow> | undefined,
    last: Shot | undefined,
    glance = 0;
  const person: Person = {
    x: 0,
    y: 0,
    z: 0,
    heading: 0,
    shape: 0,
    tall: 1,
    slope: [0, 0],
    pose: body.pose,
    own: body.own,
  };
  const boxOf = (car: number) => {
    const [x, , z, heading, model] = fleet.row(car);
    const [long, wide] = fleet.halves[Math.floor(model)];
    return [x, z, heading, long, wide] as const;
  };
  /** How far a place is from the side of a car. */
  function away(car: number, x: number, z: number) {
    const [u, v, heading, long, wide] = boxOf(car);
    const c = Math.cos(heading),
      s = -Math.sin(heading);
    return Math.hypot(
      Math.max(0, Math.abs((x - u) * c + (z - v) * s) - long),
      Math.max(0, Math.abs((z - v) * c - (x - u) * s) - wide),
    );
  }
  /** The door someone can use: that of the driver, or the other one where something stands beside it. */
  function doorOf(car: number): Door | undefined {
    const row = fleet.row(car),
      cabin = doors.cabin(car);
    for (const side of doorsOf(cabin)) {
      const place = placeOf(cabin, side),
        spot = at(row, ...place.beside);
      const [x, z] = ways.hold(...spot, 0.24);
      if (Math.hypot(x - spot[0], z - spot[1]) > 0.12 || ways.shut(...spot)) continue;
      if (fleet.nearby(...spot, 7).some((n) => n !== car && away(n, ...spot) < 0.24)) continue;
      return { car, place, spot, heading: row[3] };
    }
  }
  /** The seat as someone sees it whose feet are on the ground beside the car. */
  function sit({ car, place, spot }: Door) {
    const [a, height, b] = place.hips;
    const lower = fleet.row(car)[1] - ways.floor(...spot, fleet.row(car)[1] + 0.3);
    return seating(moves, body.own, { ...place, hips: [a, height + lower, b] });
  }
  /** Stands somewhere, facing somewhere. */
  function stand([x, z]: Point, heading: number, way = heading) {
    const { view } = camera;
    walker = stroller(x, z, heading, ways);
    camera = overShoulder(walker.me, clearing, ground, way);
    camera.view = view;
    body.lift();
  }
  /** What stops the player who falls. */
  const world: Obstacles = {
    ground: (x, z) => ways.floor(x, z, walker.me.y),
    hold: ways.hold,
    cars: () =>
      fleet.nearby(walker.me.x, walker.me.z, 7).map((car) => {
        const [x, z, heading, long, wide] = boxOf(car),
          [vx, vz] = doors.speed(car);
        return { x, z, heading, long, wide, tall: fleet.heights?.[Math.floor(fleet.row(car)[4])], vx, vz };
      }),
  };
  function finish() {
    if (act && act.what !== "walk") doors.open(act.car, 0);
    act = undefined;
  }

  return {
    person,
    get me() {
      return walker.me;
    },
    get camera() {
      return camera;
    },
    get footfalls() {
      return body.footfalls;
    },
    /** What someone is about: getting out, on the way to a door, or getting in. */
    get doing() {
      return fallen ? "fall" : act?.what;
    },
    /** Is hit by a car. */
    fall(blow: Blow) {
      if (fallen || (act && act.what !== "walk")) return;
      const { me } = walker;
      finish();
      left = 0;
      const { x, y, z, heading, pace } = me;
      fallen = knocked(moves, body.own, { x, y, z, heading }, [Math.cos(heading) * pace, -Math.sin(heading) * pace], blow);
      if (camera.view === "eyes") camera.view = "shoulder";
    },
    /** Runs into someone with the shoulder. */
    bump() {
      walker.me.pace *= 0.45;
    },
    /** Whether anything still moves. */
    get moving() {
      const { me } = walker;
      return Boolean(act || fallen || flowing || left || me.pace || me.airborne || camera.moving);
    },
    /** Gets out of a car, seen from where its driver was. Says no when there is no room beside it. */
    leave(car: number, from: Shot, way: number) {
      const door = doorOf(car);
      if (!door) return false;
      seat = sit(door);
      act = { ...door, what: "leave", t: 0, before: 0 };
      // From across the car nobody would see them get out, so the camera then goes along it.
      const off = turnBetween(door.heading, way),
        across = -door.place.side * Math.sin(off) > 0.3;
      stand(door.spot, door.heading + seat.facing("leave"), across ? door.heading + (Math.cos(off) < 0 ? Math.PI : 0) : way);
      flowing = flow(from, 0.9);
      left = 1;
      return true;
    },
    /** Is somewhere at once. */
    land(spot: Point, heading: number, from?: Shot) {
      finish();
      fallen = undefined;
      stand(spot, heading);
      left = 0;
      flowing = from && flow(from, 0.9);
    },
    /** The car that someone here could get into, with its side at most so many metres away. */
    near(reach = 2) {
      if (act || fallen) return;
      const { me } = walker;
      let best: number | undefined,
        least = Infinity;
      for (const car of fleet.nearby(me.x, me.z, reach + 4)) {
        const far = away(car, me.x, me.z);
        if (far > reach) continue;
        // Rather the one ahead than the one behind.
        const [x, , z] = fleet.row(car);
        const off = Math.abs(turnBetween(me.heading, Math.atan2(me.z - z, x - me.x)));
        // And one that runs before one that never will again.
        const dead = (fleet.marks?.harm(car)?.faults.engine ?? 0) >= 1;
        const cost = far + off * 0.25 + (dead ? 20 : 0);
        if (cost > least || Math.hypot(...doors.speed(car)) > rolling || Math.abs(fleet.row(car)[1] - me.y) > 1.2 || !doorOf(car)) continue;
        least = cost;
        best = car;
      }
      return best;
    },
    /** Walks to the door of a car and gets in. */
    enter(car: number) {
      const door = act || fallen ? undefined : doorOf(car);
      if (!door) return false;
      act = { ...door, what: "walk", t: 0, before: 0 };
      return true;
    },
    jump() {
      if (!act && !fallen) walker.jump();
    },
    /** Goes on for a moment. Tells the camera, and the car once someone sits at its wheel. */
    advance(dt: number, wish: Wish, portrait: boolean, around: () => readonly Bulk[]): { shot: Shot; seated?: number; landed: number } {
      const { me } = walker;
      let seated: number | undefined;
      let held: { pose: typeof acting; share: number } | undefined;
      if (act) act.t += dt;
      if (fallen) {
        const up = fallen.advance(dt, world, wish.push > 0.5);
        Object.assign(me, fallen.place, { pace: 0, turning: 0, rise: 0, airborne: false });
        held = fallen;
        if (up) {
          acting.turns.set(fallen.pose.turns);
          acting.seat.set(fallen.pose.seat);
          fallen = undefined;
          left = 1;
          body.lift();
        }
      } else if (act?.what === "walk") {
        const [x, z] = aroundCar([me.x, me.z], act.spot, boxOf(act.car), act.place.side);
        const far = Math.hypot(act.spot[0] - me.x, act.spot[1] - me.z);
        // Whoever pushes the stick has changed their mind, and nobody walks against a wall for long.
        if ((act.t > 0.35 && wish.push > 0.5) || act.t > 6) act = undefined;
        else if (far < 0.14) {
          seat = sit(act);
          const want = act.heading + seat.facing("enter"),
            off = turnBetween(me.heading, want);
          me.heading = turnBetween(0, me.heading + off * ease(11, dt));
          me.pace = me.turning = 0;
          me.x += (act.spot[0] - me.x) * ease(12, dt);
          me.z += (act.spot[1] - me.z) * ease(12, dt);
          if (Math.abs(off) < 0.09) act = { ...act, what: "enter", t: 0 };
        } else {
          const last = far < 1.1;
          walker.advance(dt, {
            way: Math.atan2(me.z - z, x - me.x),
            push: last ? 0.3 : far < 2.2 ? 0.55 : 0.8,
            sprint: false,
          });
        }
      } else if (act) {
        const { what } = act,
          share = Math.min(1, act.t / takes[what]);
        me.x = act.spot[0];
        me.z = act.spot[1];
        me.heading = turnBetween(0, act.heading + seat!.facing(what));
        me.pace = me.turning = 0;
        doors.open(act.car, doorAt(what, share), act.place);
        held = { pose: seat!.pose(what, share, acting), share: what === "enter" ? Math.min(1, act.t / 0.25) : 1 };
        if (share === 1) {
          if (what === "enter") seated = act.car;
          finish();
        }
        // The door falls shut behind whoever already walks away.
        else if (what === "leave" && share > 0.86 && wish.push > 0.2) act.t = Math.max(act.t, takes.leave * 0.98);
      } else {
        walker.advance(dt, wish);
        if (left) {
          left = Math.max(0, left - dt / 0.3);
          held = { pose: acting, share: left * left * (3 - 2 * left) };
        }
      }
      const landed = me.landed;
      if (landed) {
        body.land(landed);
        me.landed = 0;
      }
      Object.assign(person, body.advance(dt, me, held), { within: false });
      // The head turns towards what the camera looks at, when that is not behind.
      const off = turnBetween(me.heading, camera.way);
      const wanted = act || fallen || Math.abs(off) > 1.9 ? 0 : off;
      glance += (wanted - glance) * ease(5, dt);
      if (!act && !fallen) body.look(glance, -camera.tilt * 0.4, 0.6 * (1 - left));
      const rise = (dx: number, dz: number) =>
        Math.max(-0.4, Math.min(0.4, (ground(me.x + dx, me.z + dz) - ground(me.x - dx, me.z - dz)) / (2 * Math.hypot(dx, dz))));
      person.slope = me.airborne ? [0, 0] : [rise(0.3, 0), rise(0, 0.3)];
      let shot = camera.follow(dt, portrait, around);
      if (flowing) {
        shot = flowing.to(shot, dt);
        if (flowing.done) flowing = undefined;
      }
      last = shot;
      const [x, y, z] = shot.eye;
      const close = Math.hypot(x - person.x, y - person.y - 1.4, z - person.z) < 0.6;
      person.unseen = close || (camera.view === "eyes" && !flowing);
      return { shot, seated, landed };
    },
    get shot() {
      return last;
    },
    /** Sits at the wheel of a car that drives, with the hands on it. */
    drive(car: number, steer: number): Person {
      const row = fleet.row(car),
        place = placeOf(doors.cabin(car));
      seat = seating(moves, body.own, place);
      seat.pose("enter", 1, body.pose);
      const [ahead, high] = place.hips;
      const turned = Math.max(-1.1, Math.min(1.1, steer * 2.2));
      for (const [side, name] of ["L", "R"].entries()) {
        const a = (side ? 0.35 : Math.PI - 0.35) + turned;
        // Seen by someone who looks at the car from beside it.
        reachFor(body.pose, body.own, [`${name} UpperArm`, `${name} Forearm`, `${name} Hand`].map(moves.bone) as [number, number, number], [
          -place.beside[1] + place.hips[2] + 0.17 * Math.cos(a),
          high + 0.36 + 0.15 * Math.sin(a),
          place.beside[0] - ahead - 0.4 - 0.05 * Math.sin(a),
        ]);
      }
      const [x, z] = at(row, ...place.beside);
      return Object.assign(person, {
        x,
        y: row[1],
        z,
        heading: row[3] + seat.facing("enter"),
        slope: [0, 0] as const,
        within: true,
      });
    },
  };
}
export type Player = ReturnType<typeof player>;
