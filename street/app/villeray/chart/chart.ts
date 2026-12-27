type Corners = number[];
/** The file of the simplified map: rows of corners in metres, each a first place and the steps from there. */
export type ChartFile = {
  box: [west: number, north: number, east: number, south: number];
  water: Corners[][];
  parks: Corners[][];
  /** The narrowest first, from 0 for a street of homes to 3 for a highway. */
  streets: [name: string, wide: number, corners: Corners][];
  metro: [line: string, colour: string, corners: Corners][];
  stations: [name: string, x: number, z: number][];
};
/** What part of the city lies in the frame: its middle, and how many pixels a metre takes. */
export type View = { x: number; z: number; scale: number };
type Frame = { wide: number; tall: number };

/** The least and the most pixels for a metre: the whole island, and a few blocks. */
export const closest = 1.6,
  furthest = 0.012;
export const onArrival = 0.32;
const between = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));

/** Moves a view by so many pixels, without leaving the city. */
export function moved({ x, z, scale }: View, right: number, down: number, [west, north, east, south]: ChartFile["box"]): View {
  return { x: between(x + right / scale, west, east), z: between(z + down / scale, north, south), scale };
}
/** Comes so many times closer, while what lies under a place of the frame stays there. */
export function closer(view: View, times: number, box: ChartFile["box"], [u, v]: readonly [number, number] = [0, 0]): View {
  const scale = between(view.scale * times, furthest, closest),
    kept = 1 / view.scale - 1 / scale;
  return moved({ x: view.x + u * kept, z: view.z + v * kept, scale }, 0, 0, box);
}

/** The places that a row of the file stands for. */
export function placed(corners: Corners) {
  const all = Float32Array.from(corners);
  for (let i = 2; i < all.length; i++) all[i] += all[i - 2];
  return all;
}
function drawn(rows: Corners[], shut = false) {
  const path = new Path2D();
  for (const row of rows) {
    const at = placed(row);
    path.moveTo(at[0], at[1]);
    for (let i = 2; i < at.length; i += 2) path.lineTo(at[i], at[i + 1]);
    if (shut) path.closePath();
  }
  return path;
}

const colours = { water: "#a5c4cd", land: "#ece8da", park: "#bfd6ac", street: "#ffffff", edge: "#cbc5b2", highway: "#eebf7c", ink: "#173e37", me: "#b34625" };
/** How wide each kind of street is in metres, and the least pixels it takes on the map. */
const widths = [
  [9, 0.35],
  [13, 0.9],
  [18, 1.7],
  [24, 2.4],
] as const;
/** From how many pixels a metre on each kind shows, and shows its name. */
const shows = [0.045, 0.02, 0, 0],
  named = [0.42, 0.2, 0.09, 0.13];

/** Where a name is written along a street: in the middle of the part that is in the frame. */
export function along(at: Float32Array, { x, z, scale }: View, { wide, tall }: Frame) {
  const inFrame = (i: number) => Math.abs((at[i] - x) * scale) < wide / 2 && Math.abs((at[i + 1] - z) * scale) < tall / 2;
  let long = 0;
  const parts: [i: number, long: number][] = [];
  for (let i = 0; i + 3 < at.length; i += 2) {
    if (!inFrame(i) && !inFrame(i + 2)) continue;
    const own = Math.hypot(at[i + 2] - at[i], at[i + 3] - at[i + 1]) * scale;
    parts.push([i, own]);
    long += own;
  }
  let half = long / 2;
  for (const [i, own] of parts) {
    if ((half -= own) > 0) continue;
    const t = own ? 1 + half / own : 0;
    const [dx, dz] = [at[i + 2] - at[i], at[i + 3] - at[i + 1]];
    let turn = Math.atan2(dz, dx);
    if (Math.abs(turn) > Math.PI / 2) turn -= Math.sign(turn) * Math.PI;
    return { u: (at[i] + dx * t - x) * scale + wide / 2, v: (at[i + 1] + dz * t - z) * scale + tall / 2, turn, long };
  }
}

/** The simplified map of the whole island, drawn on a flat canvas. */
export function chart(file: ChartFile) {
  const water = file.water.map((rings) => drawn(rings, true)),
    parks = drawn(file.parks.flat(), true),
    streets = widths.map((_, kind) => drawn(file.streets.filter(([, wide]) => wide === kind).map(([, , corners]) => corners)));
  const metro = file.metro.map(([, colour, corners]) => ({ colour, path: drawn([corners]) }));
  const names = file.streets
    .filter(([name]) => name)
    .map(([name, kind, corners]) => ({ name, kind, at: placed(corners) }))
    .reverse();

  return {
    box: file.box,
    /** Draws the map around a view, with the player as an arrow. */
    draw(ctx: CanvasRenderingContext2D, view: View, frame: Frame, me: { x: number; z: number; heading: number }, boundary?: Path2D) {
      const { x, z, scale } = view,
        { wide, tall } = frame,
        dense = ctx.getTransform();
      const spot = (u: number, v: number) => [(u - x) * scale + wide / 2, (v - z) * scale + tall / 2] as const;
      ctx.save();
      ctx.fillStyle = colours.land;
      ctx.fillRect(0, 0, wide, tall);
      ctx.translate(wide / 2 - x * scale, tall / 2 - z * scale);
      ctx.scale(scale, scale);
      ctx.fillStyle = colours.park;
      ctx.fill(parks, "evenodd");
      ctx.fillStyle = colours.water;
      for (const shape of water) ctx.fill(shape, "evenodd");
      ctx.lineCap = ctx.lineJoin = "round";
      const across = (kind: number, more = 0) => (Math.max(widths[kind][0] * scale, widths[kind][1]) + more) / scale;
      for (const [edge, colour] of [[1.6, colours.edge], [0, colours.street]] as const)
        streets.forEach((path, kind) => {
          if (scale < shows[kind] || (edge && scale < 0.05 && kind < 3)) return;
          ctx.lineWidth = across(kind, edge);
          ctx.strokeStyle = kind === 3 && !edge ? colours.highway : colour;
          ctx.stroke(path);
        });
      if (boundary) {
        ctx.lineWidth = 5 / scale;
        ctx.strokeStyle = "#1c87f547";
        ctx.stroke(boundary);
        ctx.lineWidth = 1.8 / scale;
        ctx.strokeStyle = "#126cd4";
        ctx.stroke(boundary);
      }
      ctx.globalAlpha = 0.85;
      for (const { colour, path } of metro) {
        ctx.strokeStyle = colour;
        ctx.lineWidth = Math.max(2.4, Math.min(5, 9 * scale)) / scale;
        ctx.stroke(path);
      }
      ctx.restore();
      ctx.setTransform(dense);

      const taken: [u: number, v: number, room: number, name: string][] = [];
      const free = (u: number, v: number, room: number, name: string) =>
        taken.every(([p, q, own, other]) => Math.hypot(u - p, v - q) > (other === name ? 380 : (room + own) / 2));
      const write = (name: string, size: number, weight = 600) => {
        ctx.font = `${weight} ${size}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineJoin = "round";
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = "#fffef6e6";
        ctx.fillStyle = colours.ink;
        return ctx.measureText(name).width;
      };
      if (scale > 0.03)
        for (const [name, u, v] of file.stations) {
          const [p, q] = spot(u, v);
          if (p < -40 || q < -20 || p > wide + 40 || q > tall + 20) continue;
          ctx.beginPath();
          ctx.arc(p, q, scale > 0.1 ? 6 : 4, 0, 2 * Math.PI);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = colours.ink;
          ctx.stroke();
          if (scale < 0.07) continue;
          const room = write(name, 12, 750);
          if (!free(p, q + 16, room, name)) continue;
          ctx.strokeText(name, p, q + 16);
          ctx.fillText(name, p, q + 16);
          taken.push([p, q + 12, room + 8, name]);
        }
      for (const { name, kind, at } of names) {
        if (scale < named[kind] || taken.length > 90) continue;
        const spot = along(at, view, frame);
        if (!spot) continue;
        const room = write(name, kind > 1 ? 13 : 11.5);
        if (spot.long < room + 14 || !free(spot.u, spot.v, room, name)) continue;
        ctx.save();
        ctx.translate(spot.u, spot.v);
        ctx.rotate(spot.turn);
        ctx.strokeText(name, 0, 0);
        ctx.fillText(name, 0, 0);
        ctx.restore();
        taken.push([spot.u, spot.v, room, name]);
      }

      const [p, q] = spot(me.x, me.z);
      ctx.save();
      ctx.translate(p, q);
      ctx.rotate(-me.heading);
      ctx.shadowColor = "#0006";
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.moveTo(15, 0);
      ctx.lineTo(-10, 10);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-10, -10);
      ctx.closePath();
      ctx.fillStyle = colours.me;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = "#fffef6";
      ctx.stroke();
      ctx.restore();
    },
  };
}
export type Chart = ReturnType<typeof chart>;

let kept: Promise<Chart> | undefined;
/** Fetches the map the first time that someone opens it. */
export function fetched() {
  return (kept ??= fetch("/map/city.bin").then(async (file) => {
    if (!file.ok) throw new Error(`The map answered ${file.status}`);
    return chart(await new Response(file.body!.pipeThrough(new DecompressionStream("gzip"))).json());
  }).catch((e) => {
    kept = undefined;
    throw e;
  }));
}
