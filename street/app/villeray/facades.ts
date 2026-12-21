import * as T from "three";
import type { District, Face, Roof, Point } from "./geo";

type XYZ = [number, number, number];
export type Drawing = {
  name: string;
  roof: number;
  a: Point;
  b: Point;
  height: number;
  projection?: XYZ;
  path?: number;
  paths?: number[];
  survey?: [Point, Point];
  hedges?: [number, number, number][];
  rampRails?: [number, number];
  upper?: Point[][];
  remaining?: Point[][][];
  paving?: Point[];
  drive?: XYZ;
  drives?: XYZ[];
  plaque?: [number, number, number, number];
  brick: string;
  iron: string;
  // Left, right, bottom, top, then colour, front and back where a section differs.
  wall: [number, number, number, number, string?, number?, number?][];
  // Left, right, bottom, top and depth of each recess behind the front wall.
  insets?: [number, number, number, number, number][];
  boxes: [number, number, number, number, number, number, string, number?][];
  rods: [XYZ, XYZ, number, string][];
  flight: [XYZ, XYZ][];
};
export type Drawings = Map<Face, Drawing>;

export const driveSpecs = (d: Drawing) =>
  d.drives ?? (d.drive ? [d.drive] : []);

const near = (a: Point, b: Point) =>
  Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02;

export function bindDrawings(
  roofs: Roof[],
  drawings: Drawing[],
  captured: Set<number>,
) {
  const byId = new Map(roofs.map((b) => [b.id, b]));
  const result: Drawings = new Map();
  for (const d of drawings) {
    if (captured.has(d.roof)) continue;
    const [a, b] = d.survey ?? [d.a, d.b];
    const faces =
      byId
        .get(d.roof)
        ?.faces.filter(
          (f) =>
            f.address === d.name &&
            (d.projection || (near(f.a, a) && near(f.b, b))),
        ) ?? [];
    if (
      faces.length !== (d.projection ? 2 : 1) ||
      !faces.some((f) => near(f.a, a)) ||
      !faces.some((f) => near(f.b, b))
    )
      continue;
    for (const f of faces) result.set(f, d);
  }
  return result;
}

// A mapped balcony cover can protrude beyond both flanking brick walls.
// Leave the returns at the wall, and let the fitted decks occupy the opening.
export function wallRing(b: Roof, drawings: Drawings) {
  const covers = new Set(
    b.faces.map((f) => drawings.get(f)).filter((d) => d?.projection),
  );
  const ring = b.rings[0];
  if (!covers.size) return ring;
  return ring.filter(([x, z]) => {
    for (const d of covers) {
      const [start, end, depth] = d!.projection!;
      const [a, c] = d!.a,
        dx = d!.b[0] - a,
        dz = d!.b[1] - c,
        w = Math.hypot(dx, dz);
      const u = ((x - a) * dx + (z - c) * dz) / w,
        v = ((x - a) * dz - (z - c) * dx) / w;
      if (
        Math.abs(v - depth) < 0.12 &&
        Math.min(Math.abs(u - start), Math.abs(u - end)) < 0.12
      )
        return false;
    }
    return true;
  });
}

export function frontageFrame(d: Drawing, ground: number) {
  const [x, z] = d.a,
    [a, b] = d.b;
  const across = new T.Vector3(x - a, 0, z - b).normalize();
  const front = new T.Vector3(-across.z, 0, across.x);
  // Leave room between the municipal shell and recessed glazing.
  const origin = new T.Vector3(
    (x + a) / 2,
    ground,
    (z + b) / 2,
  ).addScaledVector(front, 0.21);
  return new T.Matrix4()
    .makeBasis(across, new T.Vector3(0, 1, 0), front)
    .setPosition(origin);
}

type Streets = Pick<District, "walk" | "road">;
type Height = (x: number, z: number) => number;

// Project the polygon boundaries into the façade frame. A ray beginning
// inside the sidewalk has no yard, even if it next hits the opposite curb.
function firstContact(polygons: Point[][][], frame: T.Matrix4, u: number) {
  const [ux, , uz, , , , , , vx, , vz, , ox, , oz] = frame.elements;
  let first = Infinity;
  for (const rings of polygons) {
    let inside = false;
    for (const ring of rings) {
      let [a, b] = ring[ring.length - 1];
      let left = (a - ox) * ux + (b - oz) * uz - u;
      for (const [x, z] of ring) {
        const right = (x - ox) * ux + (z - oz) * uz - u;
        if (left > 0 !== right > 0) {
          const t = left / (left - right);
          const depth =
            (a + t * (x - a) - ox) * vx + (b + t * (z - b) - oz) * vz;
          if (depth < 0) inside = !inside;
          else first = Math.min(first, depth);
        }
        left = right;
        a = x;
        b = z;
      }
    }
    if (inside) return 0;
  }
  return first;
}

function approach(
  box: Drawing["boxes"][number],
  frame: T.Matrix4,
  streets: Streets,
  height: Height,
  positions: number[],
  colors: number[],
  walks: Array<(x: number, z: number) => boolean>,
) {
  const [x, y, z, w, h, depth, color] = box;
  const start = z - depth / 2;
  const near: T.Vector3[] = [],
    far: T.Vector3[] = [];
  const edges: Point[] = [];
  for (const u of [x - w / 2, x, x + w / 2]) {
    const end = firstContact(streets.walk, frame, u);
    // Match the district's 14 m setback search and never cross the road.
    if (end <= start || end > 14 || end >= firstContact(streets.road, frame, u))
      return;
    const contact = new T.Vector3(u, 0, end).applyMatrix4(frame);
    contact.y = height(contact.x, contact.z) + 0.007;
    // On a cross slope the yard can be higher than the wall datum.
    const foot = new T.Vector3(u, y + h / 2, start).applyMatrix4(frame);
    foot.y = Math.max(foot.y, height(foot.x, foot.z) + 0.007);
    near.push(foot);
    far.push(contact);
    edges.push([end, contact.y - frame.elements[13]]);
  }
  // The three sidewalk contacts define the same sloping edge as the mesh.
  const [ux, , uz, , , , , , vx, , vz, , ox, , oz] = frame.elements;
  walks.push((a, b) => {
    const u = (a - ox) * ux + (b - oz) * uz - x;
    if (Math.abs(u) > w / 2 + 0.32) return false;
    const v = (a - ox) * vx + (b - oz) * vz;
    const end = T.MathUtils.lerp(
      edges[1][0],
      edges[u < 0 ? 0 : 2][0],
      Math.min(1, (2 * Math.abs(u)) / w),
    );
    return v >= start - 0.32 && v <= end + 0.32;
  });
  const paint = new T.Color(color);
  function quad(a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3) {
    for (const p of [a, b, c, a, c, d]) {
      positions.push(p.x, p.y, p.z);
      colors.push(paint.r, paint.g, paint.b);
    }
  }
  function side(a: T.Vector3, b: T.Vector3) {
    const drop = new T.Vector3(0, -0.22, 0);
    quad(a, a.clone().add(drop), b.clone().add(drop), b);
  }
  for (let j = 0; j < 2; j++) {
    quad(near[j], far[j], far[j + 1], near[j + 1]);
    side(far[j], far[j + 1]);
    side(near[j + 1], near[j]);
  }
  side(near[0], far[0]);
  side(far[2], near[2]);
  return ([u, v, d]: XYZ): XYZ => {
    const [end, rise] = edges[u < x ? 0 : 2];
    const t = (d - start) / depth;
    return [u, v + rise * t, start + (end - start) * t];
  };
}

type Cut = { axis: T.Vector4; span: T.Vector4 };

// The yard and the underlying terrain both cover a driveway below grade.
// Use its own two sidewalk contacts so the cut stops at an oblique curb.
export function cutDriveways(
  material: T.Material,
  cuts: Cut[],
  enabled: T.IUniform<boolean>,
) {
  if (!cuts.length) return;
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + "/driveways/" + cuts.length;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.uniforms.showDrives = enabled;
    shader.uniforms.driveAxis = { value: cuts.map((c) => c.axis) };
    shader.uniforms.driveSpan = { value: cuts.map((c) => c.span) };
    shader.fragmentShader =
      `
      uniform bool showDrives;
      uniform vec4 driveAxis[${cuts.length}], driveSpan[${cuts.length}];
    ` +
      shader.fragmentShader.replace(
        "void main() {",
        `void main() {
      if (showDrives) {
        for (int i=0; i<${cuts.length}; ++i) {
          vec4 axis=driveAxis[i], bounds=driveSpan[i];
          vec2 p=groundPoint-axis.xy;
          float u=dot(p,axis.zw);
          float v=dot(p,vec2(-axis.w,axis.z));
          if (abs(u)<bounds.x && v>bounds.y &&
              v<mix(bounds.z,bounds.w,.5+.5*u/bounds.x)) discard;
        }
      }`,
      );
  };
}

function driveway(
  drive: XYZ,
  frame: T.Matrix4,
  streets: Streets,
  height: Height,
  cuts: Cut[],
  walks: Array<(x: number, z: number) => boolean>,
  vertices: number[],
  colors: number[],
) {
  const [x, width, floor] = drive;
  const half = width / 2;
  const edges = [x - half, x + half].map((u) =>
    firstContact(streets.walk, frame, u),
  );
  if (
    edges.some(
      (v, i) =>
        v < 0.6 ||
        v > 14 ||
        v >= firstContact(streets.road, frame, i ? x + half : x - half),
    )
  )
    return;
  const pt = (u: number, v: number, h = 0) =>
    new T.Vector3(x + u, h, v).applyMatrix4(frame);
  const origin = pt(0, 0);
  const [ux, , uz] = frame.elements;
  cuts.push({
    axis: new T.Vector4(origin.x, origin.z, ux, uz),
    span: new T.Vector4(half + 0.026, -0.09, ...edges),
  });
  walks.push((a, b) => {
    const u = (a - origin.x) * ux + (b - origin.z) * uz;
    const v = (b - origin.z) * ux - (a - origin.x) * uz;
    return Math.abs(u) < half + 0.24 && v >= 0 && v <= Math.max(...edges);
  });
  function quad(
    a: T.Vector3,
    b: T.Vector3,
    c: T.Vector3,
    d: T.Vector3,
    tint: string,
  ) {
    const color = new T.Color(tint);
    for (const p of [a, b, c, a, c, d]) {
      vertices.push(p.x, p.y, p.z);
      colors.push(color.r, color.g, color.b);
    }
  }
  const far = (u: number, z: number, h = 0) => {
    const p = pt(u, z);
    p.y = height(p.x, p.z) + 0.008 + h;
    return p;
  };
  const start = -0.115;
  const ends = [-half, half].map((u, i) => {
    const v = edges[i],
      outer = u + Math.sign(u) * 0.095;
    const low = pt(u, start, floor + 0.006),
      high = far(u, v);
    const a = far(u, start, 0.055),
      b = far(u, v, 0.015);
    const c = far(outer, v, 0.015),
      d = far(outer, start, 0.055);
    quad(low, high, b, a, "#91877a");
    quad(a, b, c, d, "#c2b7a3");
    quad(d, c, far(outer, v, -0.21), far(outer, start, -0.21), "#807870");
    return { low, high };
  });
  quad(ends[0].low, ends[0].high, ends[1].high, ends[1].low, "#726f69");
}

export function facadeMeshes(
  drawings: Drawing[],
  height: Height,
  masonry: T.Material | undefined,
  streets: Streets,
) {
  const group = new T.Group();
  const tiles = new Map<string, Drawing[]>();
  for (const d of drawings) {
    const key = d.a.map((n) => Math.floor(n / 80)).join("/");
    if (!tiles.has(key)) tiles.set(key, []);
    tiles.get(key)!.push(d);
  }
  const cuts: Cut[] = [];
  const solid = new T.MeshLambertMaterial();
  const walks: Array<(x: number, z: number) => boolean> = [];
  const paths = new T.MeshLambertMaterial({ vertexColors: true });
  const unit = new T.BoxGeometry();
  const up = new T.Vector3(0, 1, 0);
  const treadMaterial = new T.MeshLambertMaterial({
    color: "#58544d",
    side: T.DoubleSide,
  });
  for (const rows of tiles.values()) {
    const objects: [T.Matrix4, string][] = [];
    const walls: [T.Matrix4, string][] = [];
    const steps: number[] = [];
    const drives: number[] = [],
      driveColors: number[] = [];
    const pathVertices: number[] = [],
      pathColors: number[] = [];
    for (const d of rows) {
      const ground = height((d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2);
      const frame = frontageFrame(d, ground);
      for (const drive of driveSpecs(d))
        driveway(
          drive,
          frame,
          streets,
          height,
          cuts,
          walks,
          drives,
          driveColors,
        );
      function box(
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        depth: number,
        color: string,
        tilt = 0,
        wall = false,
      ) {
        const local = new T.Matrix4().makeScale(w, h, depth);
        if (tilt) local.premultiply(new T.Matrix4().makeRotationX(-tilt));
        local.setPosition(x, y, z);
        (wall ? walls : objects).push([local.premultiply(frame), color]);
      }
      for (const [l, r, b, t, tint, front = 0, back = -0.29] of d.wall)
        box(
          (l + r) / 2,
          (b + t) / 2,
          (front + back) / 2,
          r - l,
          t - b,
          front - back,
          tint ?? d.brick,
          0,
          true,
        );
      let fitRail: ReturnType<typeof approach>;
      for (const [i, b] of d.boxes.entries()) {
        if (i !== d.path && !d.paths?.includes(i)) {
          box(...b);
          continue;
        }
        // Keep the top flush with the foot of the stair and slope towards the sidewalk.
        fitRail = approach(
          b,
          frame,
          streets,
          height,
          pathVertices,
          pathColors,
          walks,
        );
      }
      function rod(a: XYZ, b: XYZ, size: number, color: string) {
        const p = new T.Vector3(...a),
          q = new T.Vector3(...b);
        const axis = q.clone().sub(p),
          length = axis.length();
        if (length < 0.0001) return;
        const local = new T.Matrix4().compose(
          p.lerp(q, 0.5),
          new T.Quaternion().setFromUnitVectors(up, axis.normalize()),
          new T.Vector3(size, length, size),
        );
        objects.push([local.premultiply(frame), color]);
      }
      for (const [i, r] of d.rods.entries()) {
        if (d.rampRails && i >= d.rampRails[0] && i < d.rampRails[1]) {
          if (fitRail) rod(fitRail(r[0]), fitRail(r[1]), r[2], r[3]);
        } else rod(...r);
      }
      const lift = ([x, y, z]: XYZ, h: number): XYZ => [x, y + h, z];
      for (let i = 1; i < d.flight.length; i++) {
        const a = d.flight[i - 1],
          b = d.flight[i];
        const top = b[0][1] + (a[0][1] - b[0][1]) * 0.52;
        const outline = [a[0], a[1], b[1], b[0]];
        const vertices = [top, top - 0.048].flatMap((h) =>
          outline.map(([x, , z]) =>
            new T.Vector3(x, h, z).applyMatrix4(frame).toArray(),
          ),
        );
        for (const [p, q, r, s] of [
          [0, 1, 2, 3],
          [7, 6, 5, 4],
          [0, 4, 5, 1],
          [1, 5, 6, 2],
          [2, 6, 7, 3],
          [3, 7, 4, 0],
        ])
          for (const j of [p, q, r, p, r, s]) steps.push(...vertices[j]);
        for (const side of [0, 1]) {
          const p = a[side],
            q = b[side];
          for (const [h, size] of [
            [-0.075, 0.107],
            [0.14, 0.029],
            [0.98, 0.051],
          ])
            rod(lift(p, h), lift(q, h), size, d.iron);
          const mid: XYZ = [
            (p[0] + q[0]) / 2,
            (p[1] + q[1]) / 2,
            (p[2] + q[2]) / 2,
          ];
          rod(lift(p, -0.09), lift(p, 0.98), i === 1 ? 0.052 : 0.032, d.iron);
          rod(lift(mid, -0.09), lift(mid, 0.98), 0.021, d.iron);
          if (i === d.flight.length - 1) rod(q, lift(q, 0.98), 0.052, d.iron);
        }
      }
    }
    for (const parts of [objects, walls]) {
      const mesh = new T.InstancedMesh(
        unit,
        parts === walls && masonry ? masonry : solid,
        parts.length,
      );
      parts.forEach(([matrix, color], i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(
          i,
          new T.Color(color).multiplyScalar(parts === walls ? 1.25 : 1),
        );
      });
      group.add(mesh);
    }
    if (pathVertices.length) {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(pathVertices, 3));
      g.setAttribute("color", new T.Float32BufferAttribute(pathColors, 3));
      g.computeVertexNormals();
      const mesh = new T.Mesh(g, paths);
      mesh.name = "approaches";
      group.add(mesh);
    }
    if (drives.length) {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(drives, 3));
      g.setAttribute("color", new T.Float32BufferAttribute(driveColors, 3));
      g.computeVertexNormals();
      const mesh = new T.Mesh(
        g,
        new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
      );
      mesh.name = "driveways";
      group.add(mesh);
    }
    if (steps.length) {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(steps, 3));
      g.computeVertexNormals();
      group.add(new T.Mesh(g, treadMaterial));
    }
  }
  return Object.assign(group, {
    cuts,
    canPlant: (x: number, z: number) => !walks.some((inside) => inside(x, z)),
  });
}
