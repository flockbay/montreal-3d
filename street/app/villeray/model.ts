import type { Season } from "./seasons";
import { wallRing, type Drawing, type Drawings } from "./facades";
import { furnish } from "./elevation";
import { type Elevation, type Elevations } from "./observations";
import {
  branchTree,
  leafColor,
  spray,
  profile,
  trunkScale,
  foliage,
  crownGeometry,
  type Forest,
} from "./forest";
import { type Approach, pavementHeight, sidewalkRise } from "./slabs";
import { terrainTiles } from "./terrain";
import { frontKey } from "./shops";
import type { Typicals } from "./typical";
import { typicalDrawings } from "./typical";
import { area, heights, layRoofs, numbers, region, unitRing, type RoofRecords, type Thing, type Volume } from "./roofs";
import { openingMaterial, Panels, plainWalls } from "./panels";
import { Dresser, rearTone, useOf, wallTone, weathered, type Wall } from "./walls";
import { grain, roofMaterial } from "./roofSurface";
import { outfit } from "./outfit";
import * as T from "three";
import {
  parkOffset,
  atStreet,
  facades,
  height,
  roofY,
  type District,
  type Face,
  type Point,
  type Roof,
  along,
  around,
  shellHoles,
  frontHeight,
  distance,
} from "./geo";
function seed(s: string) {
  let n = 1;
  for (const c of s) n = (n * 31 + c.charCodeAt(0)) % 104729;
  return n;
}
class Batch {
  vertices: number[] = [];
  colors: number[] = [];
  uv: number[] = [];
  owners: number[] = [];
  // Which tile of the wall surfaces covers what is added next.
  surface = 1;
  tiles: number[] = [];
  vertex([x, z]: Point, y: number, c: T.Color, u = 0, v = 0) {
    this.vertices.push(x, y, z);
    this.colors.push(c.r, c.g, c.b);
    this.uv.push(u, v);
    this.tiles.push(this.surface);
  }
  wall(
    a: Point,
    b: Point,
    y0: number,
    y1: number,
    y2: number,
    c: T.Color,
    owner: number,
    u = 0,
    v = 0,
  ) {
    this.vertex(a, y0, c);
    this.vertex(a, y1, c, 0, v);
    this.vertex(b, y2, c, u, v);
    this.vertex(a, y0, c);
    this.vertex(b, y2, c, u, v);
    this.vertex(b, y0, c, u, 0);
    this.owners.push(owner, owner);
  }
  mesh(material: T.Material) {
    const g = new T.BufferGeometry();
    for (const [key, array, n] of [
      ["position", this.vertices, 3],
      ["color", this.colors, 3],
      ["uv", this.uv, 2],
      ["wallTile", this.tiles, 1],
    ] as const)
      g.setAttribute(key, new T.Float32BufferAttribute(array, n));
    g.computeVertexNormals();
    const mesh = new T.Mesh(g, material);
    mesh.userData.owners = this.owners;
    return mesh;
  }
}
function split(b: Roof, a: Point, d: Point): Point[] {
  const p = b.pitch;
  if (!p) return [a];
  const offset = ([x, z]: Point) =>
    (x - p.center[0]) * p.axis[0] + (z - p.center[1]) * p.axis[1];
  const s = offset(a),
    e = offset(d);
  if (s * e >= 0) return [a];
  const t = s / (s - e);
  return [a, [a[0] + (d[0] - a[0]) * t, a[1] + (d[1] - a[1]) * t]];
}
export function terrain(data: District, texture: T.Texture) {
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  const material = new T.MeshLambertMaterial({ map: texture });
  const group = new T.Group();
  for (const tile of terrainTiles(data.heights))
    group.add(new T.Mesh(tile, material));
  return { group, material };
}
function masonry() {
  const c = document.createElement("canvas");
  c.width = c.height = 768;
  const ctx = c.getContext("2d")!;
  // One running-bond tile spans about five metres in each direction.
  let state = 73;
  const noise = () => (state = (state * 16807) % 2147483647) / 2147483647;
  ctx.fillStyle = "#f8f6ee";
  ctx.fillRect(0, 0, c.width, c.height);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 24; x++) {
      const top = y * 12,
        left = x * 32 + (y % 2) * 16;
      const tone = Math.round(218 + noise() * 23);
      for (const u of left > 736 ? [left, left - 768] : [left]) {
        ctx.fillStyle = "rgb(" + tone + "," + tone + "," + tone + ")";
        ctx.fillRect(u, top, 30.6, 10.7);
        ctx.fillStyle = "rgba(0,0,0,.1)";
        ctx.fillRect(u, top + 9.7, 30.6, 1);
        for (let i = 0; i < 5; i++)
          ctx.fillRect(u + noise() * 27, top + noise() * 8.6, 3, 1);
      }
    }
  }
  const map = new T.CanvasTexture(c);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  map.colorSpace = T.SRGBColorSpace;
  return new T.MeshLambertMaterial({
    map,
    vertexColors: true,
    side: T.DoubleSide,
  });
}

function glazing() {
  const material = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    // Interpolate the horizon in world space as the viewer passes each pane.
    shader.vertexShader =
      "varying vec2 pane;\n" +
      shader.vertexShader.replace(
        "#include <uv_vertex>",
        "#include <uv_vertex>\npane=uv;",
      );
    shader.fragmentShader =
      "varying vec2 pane;\n" +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
       vec3 eye=normalize(vViewPosition);
       vec3 reflection=transformDirectionByInverseViewMatrix(reflect(-eye,normal),viewMatrix);
       float horizon=.22+.045*sin(reflection.x*21.+reflection.z*18.);
       float sky=smoothstep(horizon-.07,horizon+.08,reflection.y);
       vec3 street=mix(vec3(.032,.045,.04),vec3(.084,.10,.127),pane.y);
       vec3 outside=mix(street,vec3(.48,.66,.76),sky);
       float fresnel=pow(1.-clamp(dot(eye,normal),0.,1.),5.);
       float edge = min(pane.x,1.-pane.x);
       float shade=smoothstep(0.,.05,min(edge,1.-pane.y));
       float roll = smoothstep(.71,.74,pane.y);
       float slat = .95+.05*sin(pane.y*138.);
       vec3 inside=mix(outgoingLight*.61,outgoingLight*1.5*slat,roll*.54);
       outgoingLight=mix(inside,outside,.27+.54*fresnel)*(.52+.48*shade);
       #include <opaque_fragment>
    `,
      );
  };
  return material;
}

const sheets = () => ({
  brick: new Batch(),
  windows: new Batch(),
  doors: new Batch(),
});
/** A front with the openings a photograph showed. */
function fitElevation(
  alt: ReturnType<typeof sheets>,
  { a, b: d, out, owner, seed, color }: Wall,
  elevation: Elevation,
  h: number,
  y: number,
) {
  const width = Math.hypot(d[0] - a[0], d[1] - a[1]);
  const tint = new T.Color(elevation.color ?? color);
  alt.brick.wall(a, d, y - 0.16, y + h, y + h, tint.multiplyScalar(1.34), owner, width / 5.04, (h + 0.16) / 4.8);
  const dx = (d[0] - a[0]) / width,
    dz = (d[1] - a[1]) / width;
  const at = (u: number): Point => [
    (a[0] + d[0]) / 2 + dx * u + out[0] * 0.063,
    (a[1] + d[1]) / 2 + dz * u + out[1] * 0.063,
  ];
  for (const p of elevation.openings) {
    if (p.kind === "balcony") continue;
    const door = p.kind === "door",
      high = y + p.y + p.h / 2;
    const fill = door
      ? (elevation.doorColor ?? ["#594235", "#36413c", "#6d352d", "#3d474b"][seed % 4])
      : ["#67838d", "#4f6b72", "#a4acaa", "#45616e"][(seed + Math.round((p.u + width) * 10)) % 4];
    (door ? alt.doors : alt.windows).wall(
      at(p.u - p.w / 2), at(p.u + p.w / 2), y + p.y - p.h / 2, high, high, new T.Color(fill), owner, 1, 1,
    );
  }
}

// Metres of roofs and walls drawn in one call.
const block = 500;
// Beyond this many metres the drawn fronts are replaced by their openings alone.
export const frontsUpTo = 500;
type Layer = Volume["layer"];
export function buildings(
  data: District,
  roofRecords: RoofRecords = {},
  elevations?: Elevations,
  drawings: Drawings = new Map(),
  snow = { value: 0 },
  borrowed: Typicals = new Map(),
  tiles?: T.DataArrayTexture,
) {
  const noise = grain();
  const batches = new Map<string, Batch>();
  const panels = new Map<string, Panels>();
  const things: Thing[] = [];
  const comparison = new Map<string, ReturnType<typeof sheets>>();
  const of = <V>(map: Map<string, V>, key: string, make: () => V) => {
    if (!map.has(key)) map.set(key, make());
    return map.get(key)!;
  };
  const step = (x: number, z: number) =>
    pavementHeight(data.heights, x, z) + sidewalkRise;
  const levels: Volume[] = [];
  data.buildings.forEach((b, owner) => {
    const base = height(data.heights, ...b.center);
    const add = (h: number, rings: Point[][], layer: Layer) =>
      levels.push({ roof: b, owner, base, h, rings, layer });
    const sectioned = b.faces.some((f) => drawings.get(f)?.remaining);
    const ring = wallRing(b, drawings);
    const volumes = (!sectioned && b.homes) || [
      { h: b.h, rings: ring === b.rings[0] ? b.rings : [ring, ...b.rings.slice(1)] },
    ];
    for (const { h, rings } of volumes)
      add(h, rings, sectioned ? "plain" : "always");
    if (!sectioned) return;
    // The municipal shell can represent several homes of unequal height.
    const seen = new Set<Drawing>();
    for (const f of b.faces) {
      const fit = drawings.get(f);
      if (!fit?.upper || b.pitch || seen.has(fit)) continue;
      seen.add(fit);
      add(
        step(...atStreet(fit.a, fit.b, 0)) + fit.height - 0.14 - base,
        fit.upper,
        "read",
      );
      for (const [k, rings] of (fit.remaining ?? []).entries())
        add(fit.levels?.[k] ?? b.h, rings, "read");
    }
  });
  const above = heights(levels);
  const byRoof = new Map<number, Volume[]>();
  for (const v of levels)
    byRoof.set(v.owner, [...(byRoof.get(v.owner) ?? []), v]);

  data.buildings.forEach((b, i) => {
    const [x, z] = b.center,
      cell = Math.floor(x / block) + " " + Math.floor(z / block);
    const batch = (layer: string) =>
      of(batches, layer + " " + cell, () => new Batch());
    const dresser = (layer: string) =>
      new Dresser(
        of(panels, layer + " " + cell, () => new Panels()),
        layer === "always" || layer === "read" ? things : [],
      );
    const y = height(data.heights, x, z);
    const use = useOf(b);
    const usual = wallTone(b, 0);
    const faces = facades(b);
    const bricks = faces.flatMap((f): [Face, string][] => {
      const own = drawings.get(f)?.brick ?? borrowed.get(f)?.brick;
      return own ? [[f, own]] : [];
    });
    const brickBeside = (x: number, z: number) => {
      let least = Infinity,
        found: string | undefined;
      for (const [f, own] of bricks) {
        const away = distance(f, x, z);
        if (away < least) [least, found] = [away, own];
      }
      return found ? weathered(found, 0.6) : usual.color;
    };
    const units = (roofRecords[b.id]?.u ?? []).map((u) =>
      region([unitRing(u, b.center)]),
    );
    // The stretches of a wall that belong to different homes.
    const homes = (a: Point, d: Point, out: Point): [number, number, number][] => {
      const run = Math.hypot(d[0] - a[0], d[1] - a[1]);
      if (units.length < 2 || run < 4) {
        const m: Point = [(a[0] + d[0]) / 2 - out[0] * 0.4, (a[1] + d[1]) / 2 - out[1] * 0.4];
        return [[0, run, Math.max(0, units.findIndex((holds) => holds(...m)))]];
      }
      const spans: [number, number, number][] = [];
      const n = Math.ceil(run / 0.6);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        const p: Point = [
          a[0] + (d[0] - a[0]) * t - out[0] * 0.4,
          a[1] + (d[1] - a[1]) * t - out[1] * 0.4,
        ];
        const unit = units.findIndex((holds) => holds(...p));
        const last = spans.at(-1);
        if (last && (unit === last[2] || unit < 0 || last[1] - last[0] < 1.6))
          last[1] = ((k + 1) * run) / n;
        else spans.push([(k * run) / n, ((k + 1) * run) / n, Math.max(0, unit)]);
      }
      return spans;
    };
    const drawn = b.faces.flatMap((f) => drawings.get(f) ?? []);
    // A recess in a drawn front needs the same opening in the solid building behind it.
    const pierced = (
      batch: Batch,
      a: Point,
      d: Point,
      y0: number,
      y1: number,
      y2: number,
      tint: T.Color,
    ) => {
      const holes = shellHoles(a, d, drawn, step);
      const length = Math.hypot(d[0] - a[0], d[1] - a[1]);
      const at = (u: number): Point => [
        a[0] + ((d[0] - a[0]) * u) / length,
        a[1] + ((d[1] - a[1]) * u) / length,
      ];
      if (!holes.length) return batch.wall(a, d, y0, y1, y2, tint, i);
      for (const [u, v, from, left, right] of around(length, y0, y1, y2, holes))
        batch.wall(at(u), at(v), from, left, right, tint, i);
    };
    const gate = numbers(b.id)() * 4;
    for (const { h, rings, layer } of byRoof.get(i)!)
      rings.forEach((ring, hole) => {
        const turn = Math.sign(area(ring)) * (hole ? -1 : 1);
        const edge = b.pitch
          ? ring.flatMap((a, j) => split(b, a, ring[(j + 1) % ring.length]))
          : ring;
        edge.forEach((a, j) => {
          const d = edge[(j + 1) % edge.length];
          const run = Math.hypot(d[0] - a[0], d[1] - a[1]);
          if (run < 0.01) return;
          const out: Point = [
            ((d[1] - a[1]) / run) * turn,
            (-(d[0] - a[0]) / run) * turn,
          ];
          const front = faces.some(
            (f) => along(f.a, f.b, a, d) || along(a, d, f.a, f.b),
          );
          const back =
            use === "home" &&
            run > 1.3 &&
            faces.some((f) => {
              const wide = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
              const against =
                (out[0] * (f.b[1] - f.a[1]) - out[1] * (f.b[0] - f.a[0])) / wide;
              return against < -0.8 && distance(f, a[0], a[1]) < 45;
            });
          for (const [from, to, unit] of front ? [[0, run, 0]] : homes(a, d, out)) {
            const at = (t: number): Point => [
              a[0] + ((d[0] - a[0]) * t) / run,
              a[1] + ((d[1] - a[1]) * t) / run,
            ];
            const p = at(from),
              q = at(to);
            const [mx, mz] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
            const seed = b.id * 101 + unit;
            const { color, surface } = front
              ? { color: brickBeside(mx, mz), surface: usual.surface }
              : use === "home"
                ? rearTone(brickBeside(mx, mz), seed)
                : usual;
            const y1 = y + roofY({ ...b, h }, p),
              y2 = y + roofY({ ...b, h }, q);
            const shell = batch(layer);
            shell.surface = surface;
            pierced(
              shell,
              p,
              q,
              Math.min(y, height(data.heights, ...p), height(data.heights, ...q)) - 0.55,
              y1,
              y2,
              color,
            );
            if (front) continue;
            const beyond = (n: number) => above([mx + out[0] * n, mz + out[1] * n], layer);
            const foot = height(data.heights, mx + out[0] * 0.6, mz + out[1] * 0.6);
            const top = Math.min(y1, y2);
            const beside = beyond(0.35);
            if (beside > top - 1.2) continue;
            const wall: Wall = {
              a: p,
              b: q,
              out,
              foot,
              top,
              clear: beside > foot ? beside + 0.4 : -Infinity,
              color,
              surface,
              owner: i,
              seed: seed * 7 + j,
              room: [0.7, 1.3, 1.9, 2.6, 3.5, 5, 7].find((n) => beyond(n) > foot + 1.4) ?? 10,
            };
            const make = dresser(layer);
            if (use === "shed") make.shed(wall, j === Math.floor(gate) && wall.room > 3);
            else if (use === "school") make.school(wall, false);
            else if (use === "works") make.works(wall, false);
            else if (use === "shop") make.shop(wall, false);
            else if (use === "tower") make.tower(wall);
            else if (back) make.rear(wall, wall.clear < foot);
            else make.side(wall);
          }
        });
      });
    const met = new Set<Drawing>();
    for (const f of faces) {
      const out: Point = [0, 0];
      {
        const [ox, oz] = atStreet(f.a, f.b, 1),
          [mx, mz] = atStreet(f.a, f.b, 0);
        out[0] = ox - mx;
        out[1] = oz - mz;
      }
      const shift = (p: Point): Point => [p[0] + out[0] * 0.07, p[1] + out[1] * 0.07];
      const a = shift(f.a),
        d = shift(f.b);
      const h = frontHeight(b, f);
      const plan = borrowed.get(f);
      const color = plan ? weathered(plan.brick, 0.6) : f.use === b.use ? usual.color : wallTone({ ...b, use: f.use }, 1).color;
      const elevation = elevations?.get(f);
      const drawing = drawings.get(f);
      const wall: Wall = {
        a,
        b: d,
        out,
        foot: step(...atStreet(f.a, f.b, 0.3)),
        top: y + h,
        clear: -Infinity,
        color,
        surface: plan ? 1 : usual.surface,
        owner: i,
        seed: b.id * 7 + Math.round(f.a[0] * 3 + f.a[1]),
        room: Math.max(0, f.setback),
      };
      const layer = elevation || drawing ? "plain" : "always";
      const shell = batch(layer);
      shell.surface = wall.surface;
      shell.wall(a, d, y - 0.12, y + h - 0.15, y + h - 0.15, color, i);
      const make = dresser(layer);
      if (plan && layer === "always")
        for (const home of typicalDrawings(f, plan, y + h - wall.foot))
          make.drawn(home, { ...wall, foot: step(...atStreet(home.a, home.b, 0)) }, true);
      else {
        const kind = useOf({ ...b, use: f.use });
        if (kind === "school") make.school(wall, true);
        else if (kind === "works") make.works(wall, true);
        else if (kind === "shop") make.shop(wall, true);
        else if (kind === "tower") make.tower(wall);
        else if (kind === "shed") make.shed(wall, true);
        else make.street(wall);
      }
      if (elevation) fitElevation(of(comparison, cell, sheets), wall, elevation, h, y);
      if (drawing && !met.has(drawing)) {
        met.add(drawing);
        const own = weathered(drawing.brick, 0.6);
        dresser("far").drawn(
          drawing,
          {
            ...wall,
            color: own,
            surface: Math.min(11, drawing.surface ?? 1),
            foot: step(...atStreet(drawing.a, drawing.b, 0)),
          },
          false,
        );
      }
    }
  });
  const group = new T.Group();
  const walls = plainWalls(tiles, noise),
    glazed = openingMaterial(tiles, noise, snow);
  const put = (key: string, mesh: T.Mesh) => {
    const layer = key.split(" ")[0];
    if (layer === "far") mesh.userData.far = true;
    else if (layer !== "always") mesh.userData.municipal = layer === "read";
    group.add(mesh);
  };
  for (const [key, batch] of batches)
    if (batch.owners.length) put(key, batch.mesh(walls));
  for (const [key, set] of panels)
    if (set.count) put(key, set.mesh(glazed));
  if (comparison.size) {
    const clay = masonry(),
      glass = glazing(),
      leaves = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    for (const row of comparison.values())
      for (const [batch, material] of [
        [row.brick, clay],
        [row.windows, glass],
        [row.doors, leaves],
      ] as const)
        if (batch.owners.length) put("read", batch.mesh(material));
    comparison.clear();
  }
  // Shader callbacks can retain this scope after the GPU buffers have been built.
  batches.clear();
  panels.clear();
  const laid = layRoofs(levels, roofRecords, above);
  const surface = roofMaterial(noise, snow);
  for (const [key, sheet] of laid.sheets) {
    const mesh = sheet.mesh(surface);
    mesh.userData.roof = true;
    put(key, mesh);
  }
  for (const t of things) laid.things.push(t);
  return Object.assign(group, { outfit: outfit(laid.things, snow) });
}
export class Instances {
  matrix: T.Matrix4[] = [];
  colors: T.Color[] = [];
  add(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    angle = 0,
    slope = 0,
  ) {
    const mat = new T.Matrix4().makeRotationY(angle);
    if (slope) mat.multiply(new T.Matrix4().makeRotationX(slope));
    mat.scale(new T.Vector3(w, h, d)).setPosition(x, y, z);
    this.matrix.push(mat);
    this.colors.push(new T.Color(color));
  }
  render(
    g: T.BufferGeometry,
    material: T.Material = new T.MeshLambertMaterial(),
  ) {
    const m = new T.InstancedMesh(g, material, this.matrix.length);
    this.matrix.forEach((v, i) => {
      m.setMatrixAt(i, v);
      m.setColorAt(i, this.colors[i]);
    });
    return m;
  }
}
function parkFurniture(data: District) {
  const parts = new Instances(),
    wood = "#a3734b",
    metal = "#354644",
    enamel = "#315f52";
  const { items } = data.jarry;
  for (const kind of ["BNC", "TPN", "FAB", "SUV", "POU"] as const) {
    for (const site of items[kind]) {
      const [x, z, angle] = site,
        y = height(data.heights, x, z);
      function box(
        u: number,
        h: number,
        v: number,
        w: number,
        t: number,
        d: number,
        color: string,
      ) {
        const [a, b] = parkOffset(site, u, v);
        parts.add(a, y + h, b, w, t, d, color, angle);
      }
      switch (kind) {
        case "BNC":
          for (const v of [-0.16, 0, 0.16])
            box(0, 0.44, v, 1.72, 0.065, 0.144, wood);
          for (const h of [0.6, 0.76, 0.92])
            box(0, h, -0.22, 1.72, 0.14, 0.06, wood);
          for (const side of [-0.65, 0.65]) {
            box(side, 0.19, 0, 0.075, 0.45, 0.4, metal);
            box(side, 0.67, -0.255, 0.065, 0.55, 0.06, metal);
          }
          break;
        case "TPN": {
          // A few groups share a small survey footprint.
          const scale = items.TPN.some(
            (p) => p !== site && Math.hypot(p[0] - x, p[1] - z) < 2.4,
          )
            ? 0.52
            : 1;
          for (const v of [-0.24, 0, 0.24])
            box(0, 0.76, v * scale, 1.8 * scale, 0.065, 0.225 * scale, wood);
          for (const side of [-1, 1]) {
            box(
              0,
              0.45,
              side * 0.64 * scale,
              1.8 * scale,
              0.065,
              0.3 * scale,
              wood,
            );
            box(side * 0.59 * scale, 0.38, 0, 0.08, 0.09, 1.48 * scale, metal);
            for (const v of [-0.26, 0.26])
              box(
                side * 0.59 * scale,
                0.35,
                v * scale,
                0.08,
                0.76,
                0.08,
                metal,
              );
          }
          break;
        }
        case "FAB":
          box(0, 0.44, 0, 0.24, 0.94, 0.24, enamel);
          box(0, 0.92, 0.06, 0.38, 0.1, 0.48, "#b7c1c0");
          box(0, 1.01, -0.08, 0.08, 0.1, 0.13, metal);
          break;
        case "POU":
          box(0, 0.39, 0, 0.48, 0.83, 0.48, enamel);
          box(0, 0.84, 0, 0.53, 0.07, 0.53, metal);
          box(0, 0.88, 0, 0.34, 0.02, 0.23, "#192722");
          break;
        case "SUV":
          for (const u of [-0.8, -0.4, 0, 0.4, 0.8]) {
            for (const v of [-0.29, 0.29])
              box(u, 0.36, v, 0.05, 0.79, 0.05, metal);
            box(u, 0.76, 0, 0.05, 0.05, 0.63, metal);
          }
      }
    }
  }
  return parts.render(new T.BoxGeometry());
}
// Metres of tree crowns drawn in one call from above `highAbove`.
const grove = 1100;
const highAbove = 900;
export function gardens(
  data: District,
  forest: Forest,
  bark?: T.Texture,
  hedges: [number, number, number][] = [],
  canPlant?: (x: number, z: number) => boolean,
) {
  const tileSize = 154;
  class Cluster extends Instances {
    ids: number[] = [];
  }
  const tiles = new Map<
    string,
    {
      stems: Instances;
      near: Map<string, Cluster>;
      far: Map<string, Cluster>;
      beds: Instances;
      blossoms: Instances;
    }
  >();
  function tile(x: number, z: number) {
    const key = Math.floor(x / tileSize) + " " + Math.floor(z / tileSize);
    if (!tiles.has(key))
      tiles.set(key, {
        stems: new Instances(),
        near: new Map(),
        far: new Map(),
        beds: new Instances(),
        blossoms: new Instances(),
      });
    return tiles.get(key)!;
  }
  const result = new T.Group();
  const types = forest.species.map(([latin]) => profile(latin));
  const tree = (i: number) => types[forest.records[i][0]];
  data.trees.forEach(([x, z], i) => {
    const [, dbh, , , h, r] = forest.records[i];
    const kind = tree(i);
    const y = height(data.heights, x, z),
      angle = i * 2.39996;
    const t = tile(x, z);
    const { length, radius } = trunkScale(h, dbh);
    t.stems.add(
      x,
      y + length * 0.5,
      z,
      radius,
      length,
      radius,
      kind.bark,
      angle,
    );
    function group(groups: Map<string, Cluster>, key: string) {
      if (!groups.has(key)) groups.set(key, new Cluster());
      const batch = groups.get(key)!;
      batch.ids.push(i);
      batch.add(
        x,
        y,
        z,
        r,
        h,
        r * (0.83 + 0.15 * Math.cos(i)),
        kind.bark,
        angle,
      );
    }
    group(t.near, kind.form);
    group(t.far, kind.evergreen ? "evergreen" : kind.shape);
  });
  const hues = ["#6c8731", "#486b36", "#9ca942", "#618f64", "#4e7137"];
  const flowers = ["#ecd6e3", "#ce6f76", "#f0ae32", "#b19bdf", "#fff8cc"];
  forest.beds.forEach(([x, z, angle, w], i) => {
    const t = tile(x, z),
      n = Math.ceil(w / 0.38);
    for (let j = 0; j < n; j++) {
      const u = ((j + 0.5) / n - 0.5) * w,
        a = x + Math.cos(angle) * u,
        b = z + Math.sin(angle) * u;
      if (canPlant && !canPlant(a, b)) continue;
      const h = 0.31 + (i % 7) * 0.068 + 0.08 * Math.cos(j * 3 + i),
        y = height(data.heights, a, b);
      t.beds.add(a, y - h * 0.47, b, 0.32, h * 1.52, 0.34, hues[i % 5], i + j);
      if (i % 3 === 1)
        for (let k = 0; k < 6; k++) {
          const theta = (j * 6 + k) * 2.4;
          t.blossoms.add(
            a + 0.18 * Math.cos(theta),
            y + h * (0.75 + 0.15 * Math.sin(k + i)),
            b + 0.19 * Math.sin(theta),
            0.047,
            0.04,
            0.045,
            flowers[(i * 17) % 5],
            theta,
          );
        }
    }
  });
  const wood = new T.MeshLambertMaterial({ map: bark ?? null });
  type Leaf = ReturnType<typeof profile>["leaf"];
  const materials = new Map<Leaf, T.MeshLambertMaterial>();
  function leaves(leaf: Leaf) {
    if (!materials.has(leaf))
      materials.set(leaf, foliage(bark ? spray(leaf) : undefined));
    return materials.get(leaf)!;
  }
  const stem = new T.CylinderGeometry(0.4, 1, 1, 9);
  const flared = new T.LatheGeometry(
    [
      new T.Vector2(1.58, -0.553),
      new T.Vector2(1.24, -0.488),
      new T.Vector2(0.964, -0.44),
      new T.Vector2(0.4, 0.5),
    ],
    13,
  );
  const bloom = new T.IcosahedronGeometry(1, 0);
  const petals = new T.MeshLambertMaterial();
  const shrubs = crownGeometry("broad", true);
  const beds = new Instances(),
    soil = new Instances(),
    roots = new Instances();
  hedges.forEach(([x, z, h], i) => {
    const y = pavementHeight(data.heights, x, z) + sidewalkRise;
    soil.add(x, y - 0.031, z, 0.32, 0.068, 0.31, "#493727", i * 2.4);
    roots.add(x, y + h * 0.2, z, 0.042, h * 0.5, 0.042, "#513c2b");
    beds.add(
      x,
      y - h * 0.42,
      z,
      0.35,
      h * 1.47,
      0.36,
      ["#365523", "#506828", "#526930", "#395827", "#527834"][i % 5],
      i * 2.4,
    );
  });
  const frontage = beds.matrix.length
    ? beds.render(shrubs, leaves("oval"))
    : undefined;
  if (frontage) {
    const mulch = soil.render(new T.SphereGeometry(1, 10, 6));
    const stems = roots.render(stem);
    mulch.name = "soil";
    stems.name = "stems";
    frontage.add(mulch, stems);
    result.add(frontage);
  }
  const models = new Map<
    string,
    { crown: T.BufferGeometry; arms: T.BufferGeometry }
  >();
  const foliageBatches: { mesh: T.InstancedMesh; ids: number[] }[] = [];
  // From high up a tile is a few pixels wide, so whole districts of crowns share a call.
  const close = new T.Group(),
    high = new T.Group();
  close.name = "tiles";
  high.name = "groves";
  high.visible = false;
  result.add(close, high);
  const groves = new Map<string, Cluster>();
  const flowersInBeds: T.InstancedMesh[] = [],
    bushes: T.InstancedMesh[] = [],
    winterBranches: T.InstancedMesh[] = [];
  for (const [key, t] of tiles) {
    const [x, z] = key.split(" ").map((k) => (+k + 0.5) * tileSize);
    const lod = new T.LOD();
    lod.position.set(x, height(data.heights, x, z), z);
    for (const near of [true, false]) {
      const layer = new T.Group();
      layer.position.copy(lod.position).negate();
      const add = (
        batch: Instances,
        geometry: T.BufferGeometry,
        mat: T.Material,
      ) => {
        const mesh = batch.render(geometry, mat);
        layer.add(mesh);
        return mesh;
      };
      if (t.stems.matrix.length) add(t.stems, near ? flared : stem, wood);
      if (near) {
        if (t.beds.matrix.length)
          bushes.push(add(t.beds, shrubs, leaves("oval")));
        if (t.blossoms.matrix.length)
          flowersInBeds.push(add(t.blossoms, bloom, petals));
      }
      for (const [form, batch] of near ? t.near : t.far) {
        const kind = tree(batch.ids[0]);
        const modelKey = (near ? "near " : "far ") + form;
        if (!models.has(modelKey))
          models.set(modelKey, {
            crown: crownGeometry(kind.shape, near, near ? kind : undefined),
            arms: branchTree(near ? kind : profile(""), near),
          });
        const model = models.get(modelKey)!;
        if (near) add(batch, model.arms, wood);
        else if (!kind.evergreen)
          winterBranches.push(add(batch, model.arms, wood));
        const mesh = add(
          batch,
          model.crown,
          leaves(near ? kind.leaf : kind.shape === "spire" ? "needle" : "oval"),
        );
        mesh.name = "leaves";
        foliageBatches.push({ mesh, ids: batch.ids });
        if (near) continue;
        const place = [x, z].map((v) => Math.floor(v / grove)).join(" ");
        const key = `${place} ${form}`;
        if (!groves.has(key)) groves.set(key, new Cluster());
        const all = groves.get(key)!;
        all.ids.push(...batch.ids);
        all.matrix.push(...batch.matrix);
        all.colors.push(...batch.colors);
      }
      lod.addLevel(layer, near ? 0 : 171, 0.08);
    }
    close.add(lod);
  }
  tiles.clear();
  for (const [key, batch] of groves) {
    const kind = tree(batch.ids[0]);
    const { crown, arms } = models.get("far " + key.split(" ")[2])!;
    if (!kind.evergreen) {
      const branches = batch.render(arms, wood);
      winterBranches.push(branches);
      high.add(branches);
    }
    const mesh = batch.render(
      crown,
      leaves(kind.shape === "spire" ? "needle" : "oval"),
    );
    mesh.name = "leaves";
    foliageBatches.push({ mesh, ids: batch.ids });
    high.add(mesh);
  }
  result.add(parkFurniture(data));
  function setSeason(season: Season) {
    const winter = season === "winter";
    for (const m of winterBranches) m.visible = winter;
    for (const m of bushes) m.visible = !winter;
    for (const m of flowersInBeds)
      m.visible = season === "spring" || season === "summer";
    const colors = forest.records.map((_, i) => leafColor(tree(i), i, season));
    for (const { mesh, ids } of foliageBatches) {
      mesh.visible = !winter || tree(ids[0]).evergreen;
      if (!mesh.visible) continue;
      ids.forEach((index, j) => mesh.setColorAt(j, colors[index]));
      mesh.instanceColor!.needsUpdate = true;
    }
  }
  setSeason("summer");
  function setRange(range: number) {
    high.visible = range > highAbove;
    close.visible = !high.visible;
  }
  return Object.assign(result, {
    setSeason,
    setRange,
    frontage,
    shrub: { shape: shrubs, leaves: leaves("oval") },
  });
}
export function details(
  data: District,
  x: number,
  z: number,
  occupied: Set<string>,
  elevations?: Elevations,
  drawings?: Drawings,
  borrowed?: Typicals,
) {
  const pieces = new Instances();
  const approaches: Approach[] = [];
  for (const b of data.buildings) {
    if (Math.hypot(x - b.center[0], z - b.center[1]) > 320) continue;
    const base = height(data.heights, ...b.center);
    for (const f of facades(b)) {
      const [cx, cz] = atStreet(f.a, f.b, 0);
      const drawing = drawings?.get(f);
      if (drawing) {
        for (const [u, width] of drawing.drive ? [] : (drawing.paving ?? []))
          approaches.push({ x: cx, z: cz, u, width, start: 0 });
        continue;
      }
      if (borrowed?.has(f) || Math.hypot(x - cx, z - cz) > 100) continue;
      const dx = f.b[0] - f.a[0],
        dz = f.b[1] - f.a[1],
        w = Math.hypot(dx, dz);
      if (w < 2.1) continue;
      const angle = -Math.atan2(dz, dx),
        k = seed(f.address || String(b.id));
      const box = (
        u: number,
        y: number,
        v: number,
        width: number,
        h: number,
        d: number,
        c: string,
        slope = 0,
      ) => {
        pieces.add(
          cx + (u * dx + v * dz) / w,
          base + y,
          cz + (u * dz - v * dx) / w,
          width,
          h,
          d,
          c,
          angle,
          slope,
        );
      };
      const h = frontHeight(b, f);
      const shop = occupied.has(frontKey(f.a, f.b)) || f.use === "commercial";
      const access = (u: number, width: number, start: number) =>
        approaches.push({ x: cx, z: cz, u, width, start });
      const ground = (u: number, v: number) =>
        sidewalkRise +
        pavementHeight(
          data.heights,
          cx + (u * dx + v * dz) / w,
          cz + (u * dz - v * dx) / w,
        ) -
        base;
      const elevation = elevations?.get(f);
      if (elevation?.openings.some((p) => p.kind !== "balcony"))
        furnish(
          box,
          elevation.openings,
          w,
          h,
          f.setback,
          k,
          ground,
          elevation.trimColor,
          elevation.ironColor,
          shop ? Math.min(4.05, Math.max(2.74, h / b.stories)) : 0,
          access,
        );
    }
  }
  return Object.assign(pieces.render(new T.BoxGeometry()), { approaches });
}
