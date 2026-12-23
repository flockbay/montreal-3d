import type { Season } from "./seasons";
import { wallRing, type Drawings } from "./facades";
import { furnish } from "./elevation";
import { storeys, type Elevations } from "./observations";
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
import { brickwork } from "./surfaces";
import type { Typicals } from "./typical";
import * as T from "three";
import {
  aerialUV,
  parkOffset,
  rear,
  atStreet,
  facades,
  height,
  pathHeight,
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
const brick = [
  "#976b55",
  "#865c49",
  "#a17157",
  "#81503f",
  "#a59f95",
  "#916355",
  "#885541",
  "#c9ad83",
  "#b6b1a8",
  "#c9b798",
];
function seed(s: string) {
  let n = 1;
  for (const c of s) n = (n * 31 + c.charCodeAt(0)) % 104729;
  return n;
}
function tile() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 192;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#d9cabb";
  c.fillRect(0, 0, 192, 192);
  for (let j = 0; j < 32; j++)
    for (let i = -1; i < 12; i++) {
      const k = 222 + ((i * 29 + j * 13) % 30);
      c.fillStyle = "rgb(" + k + "," + k + "," + k + ")";
      c.fillRect(i * 16 + (j % 2) * 8, j * 6, 15, 5);
    }
  c.fillStyle = "#978672";
  c.fillRect(37, 33, 120, 128);
  c.fillStyle = "#fff8ed";
  c.fillRect(40, 29, 112, 125);
  c.fillStyle = "#263940";
  c.fillRect(45, 34, 102, 113);
  const g = c.createLinearGradient(0, 34, 0, 147);
  g.addColorStop(0, "#abcbd9");
  g.addColorStop(0.43, "#819ca4");
  g.addColorStop(0.44, "#465d60");
  g.addColorStop(1, "#232934");
  c.fillStyle = g;
  c.fillRect(49, 38, 94, 105);
  c.fillStyle = "#faf9e7";
  c.fillRect(94, 36, 4, 109);
  c.fillRect(48, 69, 96, 4);
  c.fillRect(32, 150, 128, 7);
  c.fillRect(34, 19, 124, 9);
  const tex = new T.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
class Batch {
  vertices: number[] = [];
  colors: number[] = [];
  uv: number[] = [];
  owners: number[] = [];
  vertex([x, z]: Point, y: number, c: T.Color, u = 0, v = 0) {
    this.vertices.push(x, y, z);
    this.colors.push(c.r, c.g, c.b);
    this.uv.push(u, v);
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
    const dark = c.clone().multiplyScalar(0.56);
    this.vertex(a, y0, dark);
    this.vertex(a, y1, c, 0, v);
    this.vertex(b, y2, c, u, v);
    this.vertex(a, y0, dark);
    this.vertex(b, y2, c, u, v);
    this.vertex(b, y0, dark, u, 0);
    this.owners.push(owner, owner);
  }
  mesh(material: T.Material) {
    const g = new T.BufferGeometry();
    for (const [key, array, n] of [
      ["position", this.vertices, 3],
      ["color", this.colors, 3],
      ["uv", this.uv, 2],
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
function roofColor(b: Roof) {
  return new T.Color(b.color).lerp(
    new T.Color(b.pitch ? "#948678" : "#4e4d4a"),
    0.22,
  );
}
function top(batch: Batch, b: Roof, owner: number, ground: number) {
  const rings = b.rings.map((r) => r.map(([x, z]) => new T.Vector2(x, z)));
  const triangles = T.ShapeUtils.triangulateShape(rings[0], rings.slice(1));
  const points = rings.flat().map((p) => p.toArray() as Point);
  const color = roofColor(b);
  function emit(a: Point, c: Point, d: Point) {
    for (const pt of [a, d, c])
      batch.vertex(pt, ground + roofY(b, pt), color, ...aerialUV(pt));
    batch.owners.push(owner);
  }
  for (const tri of triangles) {
    const pts = tri.map((i) => points[i]);
    if (!b.pitch) {
      emit(pts[0], pts[1], pts[2]);
      continue;
    }
    const poly = pts.flatMap((a, i) => split(b, a, pts[(i + 1) % 3]));
    const pivot = poly.findIndex((p) => !pts.includes(p));
    if (pivot >= 0) poly.push(...poly.splice(0, pivot));
    for (let i = 2; i < poly.length; i++) emit(poly[0], poly[i - 1], poly[i]);
  }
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

// Metres of roofs and walls drawn in one call.
const block = 500;
export function buildings(
  data: District,
  aerial: T.Texture,
  elevations?: Elevations,
  drawings: Drawings = new Map(),
  snow = { value: 0 },
  borrowed: Typicals = new Map(),
  tiles?: T.DataArrayTexture,
) {
  const chunks = new Map<string, Batch[]>();
  const windows = tile();
  const comparison = new Map<
    string,
    {
      upperWalls: Batch;
      upperRoofs: Batch;
      original: Batch;
      tinted: Batch;
      brick: Batch;
      windows: Batch;
      doors: Batch;
    }
  >();
  const tops = new T.MeshLambertMaterial({
    map: aerial,
    vertexColors: true,
    side: T.DoubleSide,
  });
  tops.onBeforeCompile = (shader) => {
    shader.uniforms.snow = snow;
    shader.fragmentShader =
      "uniform float snow;\n" +
      shader.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
   vec3 surface=texture2D(map,vMapUv).rgb;
   vec3 local=texture2D(map,vMapUv,2.6).rgb;
   float contrast=dot(surface-local,vec3(.3,.6,.1));
   diffuseColor.rgb *= 1.+clamp(contrast*3.5,-.38,.35);
   `,
        )
        .replace(
          "#include <color_fragment>",
          `
   #include <color_fragment>
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.79,.86)*(1.+contrast*.48),snow*.93);
   `,
        );
  };
  const walls = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  });
  const leaves = walls.clone();
  if (tiles) brickwork(walls, tiles);
  const fronts = new T.MeshLambertMaterial({
    vertexColors: true,
    map: windows,
    side: T.DoubleSide,
  });
  fronts.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `
 vec2 bay=fract(vMapUv);
 float opening=step(.20,bay.x)*step(bay.x,.80)*step(.18,bay.y)*step(bay.y,.86);
 diffuseColor.rgb *= mix(vColor.rgb,vec3(.95),opening);
 `,
    );
  };
  data.buildings.forEach((b, i) => {
    if (b.modelled) return;
    const sectioned = b.faces.some((f) => drawings.get(f)?.remaining);
    const [x, z] = b.center,
      key =
        (sectioned ? "split:" : "") +
        Math.floor(x / block) +
        " " +
        Math.floor(z / block);
    if (!chunks.has(key))
      chunks.set(key, [new Batch(), new Batch(), new Batch()]);
    const [roofs, shell, street] = chunks.get(key)!;
    const y = height(data.heights, x, z);
    const ring = wallRing(b, drawings);
    const outline =
      ring === b.rings[0] ? b : { ...b, rings: [ring, ...b.rings.slice(1)] };
    const volumes = (!sectioned && b.homes) || [
      { h: b.h, rings: outline.rings },
    ];
    for (const { h, rings } of volumes)
      top(roofs, { ...outline, h, rings }, i, y);
    const plain = new T.Color(
      b.use === "residential" ? brick[i % brick.length] : "#bfad98",
    );
    const bricks = b.faces.flatMap((f): [Face, T.Color][] => {
      const own = drawings.get(f)?.brick ?? borrowed.get(f)?.brick;
      return own ? [[f, new T.Color(own)]] : [];
    });
    // The sides and the back share the brick of the nearest front.
    const brickBeside = (a: Point, d: Point) => {
      const x = (a[0] + d[0]) / 2,
        z = (a[1] + d[1]) / 2;
      let least = Infinity,
        found = plain;
      for (const [f, own] of bricks) {
        const away = distance(f, x, z);
        if (away < least) [least, found] = [away, own];
      }
      return found;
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
      const holes = shellHoles(
        a,
        d,
        drawn,
        (x, z) => pavementHeight(data.heights, x, z) + sidewalkRise,
      );
      const length = Math.hypot(d[0] - a[0], d[1] - a[1]);
      const at = (u: number): Point => [
        a[0] + ((d[0] - a[0]) * u) / length,
        a[1] + ((d[1] - a[1]) * u) / length,
      ];
      if (!holes.length) return batch.wall(a, d, y0, y1, y2, tint, i);
      for (const [u, v, from, left, right] of around(length, y0, y1, y2, holes))
        batch.wall(at(u), at(v), from, left, right, tint, i);
    };
    const faces = facades(b);
    const windowed: [Point, Point][] = [];
    // Behind homes of unequal height the shared rear wall stops at the lowest roof.
    const back = sectioned
      ? Math.min(b.h, ...b.faces.flatMap((f) => drawings.get(f)?.height ?? []))
      : Infinity;
    for (const { h, rings } of volumes)
      for (const ring of rings) {
        const edge = b.pitch
          ? ring.flatMap((a, j) => split(b, a, ring[(j + 1) % ring.length]))
          : ring;
        edge.forEach((a, j) => {
          const d = edge[(j + 1) % edge.length];
          const color = brickBeside(a, d);
          if (b.use === "residential" && !b.pitch && rear(a, d, faces)) {
            windowed.push([a, d]);
            street.wall(
              a,
              d,
              y - 0.6,
              y + Math.min(back, h),
              y + Math.min(back, h),
              color,
              i,
              Math.max(
                1,
                Math.round(Math.hypot(d[0] - a[0], d[1] - a[1]) / 3.3),
              ),
              Math.max(1, h === b.h ? b.stories : Math.round(h / 3.3)),
            );
            return;
          }
          pierced(
            shell,
            a,
            d,
            Math.min(
              y,
              height(data.heights, ...a),
              height(data.heights, ...d),
            ) - 0.55,
            y + roofY({ ...b, h }, a),
            y + roofY({ ...b, h }, d),
            color,
          );
        });
      }
    for (const f of facades(b)) {
      const t = seed(f.address || String(b.id));
      const offset = atStreet(f.a, f.b, 0.07);
      const shift = (p: Point): Point => [
        p[0] + offset[0] - (f.a[0] + f.b[0]) / 2,
        p[1] + offset[1] - (f.a[1] + f.b[1]) / 2,
      ];
      const a = shift(f.a),
        d = shift(f.b);
      const width = Math.hypot(d[0] - a[0], d[1] - a[1]);
      const h = frontHeight(b, f);
      const col =
        f.use === "public" || f.use === "industrial"
          ? "#d7cbb9"
          : (borrowed.get(f)?.brick ??
            brick[(t + (f.year || 0)) % brick.length]);
      const elevation = elevations?.get(f);
      let facade = street;
      if (elevation || drawings.has(f)) {
        if (!comparison.has(key))
          comparison.set(key, {
            upperWalls: new Batch(),
            upperRoofs: new Batch(),
            original: new Batch(),
            tinted: new Batch(),
            brick: new Batch(),
            windows: new Batch(),
            doors: new Batch(),
          });
        const alt = comparison.get(key)!;
        facade = alt.original;
        const fit = drawings.get(f);
        if (sectioned && fit?.upper && !b.pitch) {
          // The municipal shell can represent several homes of unequal height.
          const base =
            pavementHeight(data.heights, ...atStreet(fit.a, fit.b, 0)) +
            sidewalkRise;
          const high = base + fit.height - 0.14;
          const section = (rings: Point[][], level: number, tint?: T.Color) => {
            top(alt.upperRoofs, { ...b, h: level - y, rings }, i, y);
            for (const ring of rings)
              ring.forEach((point, index) => {
                const next = ring[(index + 1) % ring.length];
                // The windowed rear wall already covers this side up to the roof.
                const covered = windowed.some(([p, q]) =>
                  along(p, q, point, next),
                );
                if (covered && level <= y + back) return;
                const bottom = covered
                  ? y + back
                  : Math.min(
                      y,
                      height(data.heights, ...point),
                      height(data.heights, ...next),
                    ) - 0.55;
                pierced(
                  alt.upperWalls,
                  point,
                  next,
                  bottom,
                  level,
                  level,
                  tint ?? brickBeside(point, next),
                );
              });
          };
          section(fit.upper, high, new T.Color(fit.brick));
          for (const [k, rings] of (fit.remaining ?? []).entries())
            section(rings, y + (fit.levels?.[k] ?? b.h));
        }
      }
      if (elevation) {
        const alt = comparison.get(key)!;
        const tint = new T.Color(elevation.color ?? col);
        if (!elevation.openings.some((p) => p.kind !== "balcony")) {
          alt.tinted.wall(
            a,
            d,
            y - 0.12,
            y + h - 0.15,
            y + h - 0.15,
            tint,
            i,
            Math.max(1, Math.round(width / 2.55)),
            storeys(b, f),
          );
        } else {
          alt.brick.wall(
            a,
            d,
            y - 0.16,
            y + h,
            y + h,
            tint.multiplyScalar(1.34),
            i,
            width / 5.04,
            (h + 0.16) / 4.8,
          );
          const dx = (d[0] - a[0]) / width,
            dz = (d[1] - a[1]) / width;
          const at = (u: number): Point => [
            offset[0] + dx * u + dz * 0.063,
            offset[1] + dz * u - dx * 0.063,
          ];
          for (const p of elevation.openings) {
            if (p.kind === "balcony") continue;
            const door = p.kind === "door",
              high = y + p.y + p.h / 2;
            const fill = door
              ? (elevation.doorColor ??
                ["#594235", "#36413c", "#6d352d", "#3d474b"][t % 4])
              : ["#67838d", "#4f6b72", "#a4acaa", "#45616e"][
                  (t + Math.round((p.u + width) * 10)) % 4
                ];
            (door ? alt.doors : alt.windows).wall(
              at(p.u - p.w / 2),
              at(p.u + p.w / 2),
              y + p.y - p.h / 2,
              high,
              high,
              new T.Color(fill),
              i,
              1,
              1,
            );
          }
        }
      }
      facade.wall(
        a,
        d,
        y - 0.12,
        y + h - 0.15,
        y + h - 0.15,
        new T.Color(col),
        i,
        Math.max(1, Math.round(width / 2.55)),
        storeys(b, f),
      );
    }
  });
  const group = new T.Group();
  for (const [key, batches] of chunks)
    batches.forEach((batch, i) => {
      if (!batch.owners.length) return;
      const mesh = batch.mesh(i === 2 ? fronts : i === 0 ? tops : walls);
      if (i === 0) mesh.userData.roof = true;
      if (key.startsWith("split:") && i !== 2) mesh.userData.municipal = false;
      group.add(mesh);
    });
  if (comparison.size) {
    const clay = masonry(),
      glass = glazing();
    for (const row of comparison.values()) {
      for (const [batch, material] of [
        [row.upperWalls, walls],
        [row.upperRoofs, tops],
        [row.original, fronts],
        [row.tinted, fronts],
        [row.brick, clay],
        [row.windows, glass],
        [row.doors, leaves],
      ] as const) {
        if (!batch.owners.length) continue;
        const mesh = batch.mesh(material);
        mesh.userData.municipal = batch !== row.original;
        if (batch === row.upperRoofs) mesh.userData.roof = true;
        group.add(mesh);
      }
    }
    comparison.clear();
  }
  // Shader callbacks can retain this scope after the GPU buffers have been built.
  chunks.clear();
  return group;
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
      const n = storeys(b, f),
        h = frontHeight(b, f),
        floor = h / n;
      const trim = k % 3 === 0 ? "#43362f" : "#f5e6c9",
        iron = k % 4 === 1 ? "#ece2d1" : "#273032";
      const count = Math.max(1, Math.round(w / 2.55)),
        bay = w / count;
      const door = ((k % 2 === 0 ? 0 : count - 1) + 0.5) * bay - w / 2;
      const storefront = occupied.has(frontKey(f.a, f.b));
      const shop = storefront || f.use === "commercial",
        stone = "#cfbe9f";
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
      if (elevation?.openings.some((p) => p.kind !== "balcony")) {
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
        continue;
      }
      box(0, h - 0.2, 0.14, w, 0.24, 0.35, trim);
      box(0, h - 0.42, 0.12, w, 0.1, 0.25, iron);
      box(0, -0.25, 0.13, w, 1.1, 0.28, stone);
      const approach = ground(door, 1.2);
      const pad = shop || f.setback < 1.5 ? 0.08 : 0.48;
      const landing = pad + Math.max(-0.33, Math.min(0.33, approach));
      const stairCenter = door - Math.sign(door) * 1.64;
      const hasStairs =
        !shop &&
        f.setback >= 4.6 &&
        w >= 5.5 &&
        n >= 2 &&
        n <= 4 &&
        k % 4 !== 0 &&
        floor < 3.9;
      const finish = k % 2 ? "#4b4542" : iron;
      for (let j = storefront ? 1 : 0; j < n; j++) {
        for (let i = 0; i < count; i++) {
          const u = (i + 0.5) * bay - w / 2,
            y = j * floor;
          if (
            Math.abs(door - u) < 0.01 &&
            (!j ||
              (!shop && n <= 4 && f.setback >= 1.65 && w > 4 && k % 4 !== 0))
          ) {
            const step = j ? 0 : landing;
            const doorH = Math.min(2.22, floor * 0.87 - step);
            box(
              u,
              y + floor * 0.49,
              0.085,
              bay * 0.74,
              floor * 0.94,
              0.04,
              elevation?.color ?? brick[(k + (f.year || 0)) % brick.length],
            );
            box(u, y + step + doorH / 2, 0.16, 1.36, doorH + 0.16, 0.17, trim);
            box(
              u,
              y + step + doorH / 2,
              0.24,
              1.07,
              doorH,
              0.055,
              ["#524437", "#325446", "#882f24", "#3f555e", "#e6dcc3"][k % 5],
            );
            if (k % 3)
              box(
                u,
                y + step + doorH * 0.71,
                0.28,
                0.76,
                doorH * 0.4,
                0.06,
                "#364c56",
              );
            box(u + 0.39, y + step + 0.93, 0.32, 0.08, 0.14, 0.075, "#ac8c51");
            if (j) {
              const span = Math.min(
                  w - 0.25,
                  hasStairs ? 3.65 : 2.9 + 0.55 * (k % 4),
                ),
                mid = (Math.sign(door) * (w - span)) / 2;
              box(mid, y - 0.04, 0.7, span, 0.15, 1.36, stone);
              const gap = hasStairs && j === 1;
              for (const dy of [0.12, 1.02]) {
                if (!gap) box(mid, y + dy, 1.35, span, 0.055, 0.062, iron);
                else
                  for (const sign of [-1, 1]) {
                    const edge = mid + (sign * span) / 2,
                      stop = stairCenter + sign * 0.52;
                    if ((edge - stop) * sign > 0)
                      box(
                        (edge + stop) / 2,
                        y + dy,
                        1.35,
                        Math.abs(edge - stop),
                        0.055,
                        0.062,
                        iron,
                      );
                  }
              }
              for (let q = -span / 2; q <= span / 2; q += 0.18)
                if (!gap || Math.abs(mid + q - stairCenter) > 0.53)
                  box(mid + q, y + 0.55, 1.35, 0.028, 0.92, 0.028, iron);
              for (const end of [mid - span / 2, mid + span / 2]) {
                box(end, y + 1.02, 0.73, 0.05, 0.055, 1.28, iron);
                box(end, y + 0.51, 1.34, 0.062, 1.02, 0.062, iron);
              }
            } else if (pad > 0.1) {
              for (let s = 0; s < 3; s++) {
                const top = pathHeight(landing, approach, s / 3),
                  bottom = Math.min(-0.15, approach - 0.3);
                box(
                  u,
                  (top + bottom) / 2,
                  0.65 + s * 0.34,
                  1.65,
                  top - bottom,
                  0.75,
                  stone,
                );
              }
            } else if (shop) {
              box(
                0,
                floor * 0.81,
                0.69,
                w,
                0.13,
                1.4,
                k % 2 ? "#466854" : "#b54131",
              );
            }
          } else {
            box(
              u,
              y + floor * 0.19 - 0.1,
              0.13,
              bay * 0.69,
              0.135,
              0.27,
              stone,
            );
            box(u, y + floor * 0.87 - 0.11, 0.11, bay * 0.7, 0.18, 0.24, trim);
          }
        }
      }
      if (pad > 0.1 && f.setback > 1.7) {
        access(door, 1.48, 1.17);
        if (hasStairs) {
          const run = Math.min(f.setback - 1.6, 4.45),
            end = ground(stairCenter, 1.35 + run);
          const steps = Math.max(5, Math.round((floor - end) / 0.19));
          const tread = run / steps;
          for (let j = 0; j < steps; j++) {
            const u = stairCenter,
              v = 1.35 + (j + 0.5) * tread,
              top = pathHeight(floor, end, j / steps);
            box(u, top - 0.055, v, 1.15, 0.11, tread + 0.015, finish);
            for (const side of [-0.53, 0.53]) {
              box(u + side, top + 0.45, v, 0.033, 0.9, 0.033, iron);
              box(u + side, top + 0.9, v, 0.055, 0.055, tread + 0.02, iron);
              box(u + side, top - 0.11, v, 0.085, 0.24, tread + 0.02, finish);
            }
          }
        }
        for (const off of [-0.69, 0.69])
          for (let s = 0; s < 3; s++) {
            box(
              door + off,
              landing + 0.425 - s * 0.16,
              0.55 + s * 0.38,
              0.06,
              0.85,
              0.06,
              iron,
            );
            box(
              door + off,
              landing + 0.95 - s * 0.16,
              0.55 + s * 0.38,
              0.055,
              0.06,
              0.44,
              iron,
            );
          }
      }
      if (!b.pitch) box(0, h + 0.09, -0.08, w, 0.18, 0.28, "#b0a799");
      if (!b.pitch && w > 4 && k % 3 !== 0)
        box(0, h + 0.23, -3, 1.25, 0.46, 0.93, "#948f7e");
    }
  }
  return Object.assign(pieces.render(new T.BoxGeometry()), { approaches });
}
