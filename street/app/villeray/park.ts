import * as T from "three";
import { inside, parkOffset, type Point } from "./geo";
import { Instances } from "./model";
import { pavementHeight } from "./slabs";
import { pavingScans, surfaceShader } from "../paving";

type Site = [number, number, number];
type Stands = [
  "stands",
  Site,
  // First column, first row, columns and rows of one-metre cells.
  [number, number, number, number],
  // Height of every grid corner above the court, in steps of 5 cm.
  number[],
  // One digit per cell: whether something is built there.
  string,
  // Corners on the edge that slide onto the smooth outline: index, across, along.
  [number, number, number][],
];
type Hall = ["hall", number, Point[][]];
export type Park = {
  surfaces: Record<string, number[]>;
  outlines: Record<string, Point[][][]>;
  lines: [number, number[]][];
  fences: [
    "mesh" | "backstop" | "picket" | "board" | "wall",
    number,
    number[],
  ][];
  items: Record<string, number[][]>;
  shelters: [number, number, string, Point[]][];
  arena: (Hall | Stands)[];
  standPhoto: [number, number, number, number] | null;
  replaced: number[];
};

const grounds = [
  "asphalt",
  "concrete",
  "gravel",
  "clay",
  "sand",
  "chips",
  "turf",
  "cricket mat",
  "green court",
  "blue court",
  "red court",
  "slate court",
  "rink",
  "pool",
];
const steel = "#8f979a",
  aluminium = "#b9c0c2",
  enamel = "#24282a",
  murals = ["#5e8f9c", "#c9c5bb", "#8d77ad", "#6fa3a0", "#cbb88b", "#b9bdba"];

// Loose ground, painted courts and water, each with its own grain.
const groundLook = `
  float fine=textureTone(aggregate,groundPoint*.61,.51);
  float broad=textureTone(aggregate,groundPoint*.052,.51);
  float stone=textureTone(castStone,groundPoint*.19,.49);
  int kind=int(groundKind+.5);
  vec3 tone=vec3(.3);
  if(kind==0){ tone=mix(asphaltColor(groundPoint,relief)*1.55,vec3(.098,.1,.102)*(1.+broad*1.6+stone*.6),smoothstep(.02,.16,fwidth(groundPoint.x)+fwidth(groundPoint.y))); }
  else if(kind==1){ 
    vec2 slab=abs(fract(groundPoint/1.8)-.5)*1.8;
    float sharp=fwidth(groundPoint.x)+fwidth(groundPoint.y);
    float joint=smoothstep(.02+sharp*.6,0.,.9-max(slab.x,slab.y))*(1.-smoothstep(.04,.3,sharp));
    tone=vec3(.37,.365,.345)*clamp(1.+fine*1.3+broad*1.1+stone*.7,.6,1.4)*(1.-joint*.45); relief=fine*.005-joint*.01;
  }
  else if(kind==2){ 
    // Two turned copies of the grain, so that its repeats do not line up as tiles.
    float turned=textureTone(aggregate,mat2(.77,-.64,.64,.77)*groundPoint*.47,.51);
    tone=vec3(.29,.272,.24)*clamp(1.+(fine+turned)*1.5*(1.-smoothstep(.04,.2,fwidth(groundPoint.x)))+broad*1.3,.35,1.9); relief=fine*.012;
   }
  else if(kind==3){
    float raked=sin(dot(groundPoint,vec2(.8,.6))*22.+broad*9.)*.04*(1.-smoothstep(.02,.2,fwidth(groundPoint.x)));
    tone=vec3(.262,.098,.064)*clamp(1.+fine*2.2+broad*1.9+stone*.9+raked,.45,1.8); relief=fine*.011;
  }
  else if(kind==4){ tone=vec3(.52,.43,.3)*clamp(1.+fine*1.5+broad*1.1+stone*.7,.55,1.5); relief=fine*.009; }
  else if(kind==5){ tone=vec3(.25,.152,.09)*clamp(1.+fine*4.2+stone*1.2,.25,2.1); relief=fine*.02; }
  else if(kind==6){
    float blades=textureTone(aggregate,groundPoint*vec2(1.9,1.3),.51);
    tone=vec3(.032,.105,.043)*clamp(1.+blades*2.+broad*.8+stone*.5,.5,1.7); relief=blades*.006;
  }
  else if(kind==7){ tone=vec3(.055,.2,.1)*(1.+fine*.9+broad*.6); }
  else if(kind==13){
    vec2 p=groundPoint;
    float swell=sin(p.x*2.3+sin(p.y*1.7)*1.4)+sin(p.y*2.9-p.x*1.1+sin(p.x*2.1));
    float glint=smoothstep(1.2,2.3,swell)*(1.-smoothstep(.05,.5,fwidth(p.x)));
    tone=mix(vec3(.085,.43,.62),vec3(.3,.72,.84),.25+.12*swell*(1.-smoothstep(.03,.3,fwidth(p.x))))+glint*.09;
  }
  else {
    if(kind==8)tone=vec3(.068,.17,.112);
    else if(kind==9)tone=vec3(.035,.083,.235);
    else if(kind==10)tone=vec3(.235,.071,.055);
    else if(kind==11)tone=vec3(.093,.118,.15);
    else tone=vec3(.115,.31,.56);
    tone*=clamp(1.+fine*.65+broad*.75+stone*.55,.65,1.45);
    relief=fine*.002;
  }
  if(snow>0.){
    vec3 powder=vec3(.73,.8,.87)*(1.+stone*.3);
    // The rink is flooded instead of ploughed.
    vec3 ice=vec3(.6,.74,.84)*(1.+broad*.5+stone*.25);
    float cover=kind==0 ? clamp(.45+broad*2.+stone,.15,.9) : .96;
    tone=mix(tone,kind==12 ? ice : powder,snow*cover);
  }
  diffuseColor.rgb=tone;
`;

function meshTexture(draw: (c: CanvasRenderingContext2D, n: number) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d")!;
  draw(c, 128);
  const map = new T.CanvasTexture(canvas);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

// Upright sheets of wire, netting or pickets, measured in metres along and up.
class Sheets {
  position: number[] = [];
  uv: number[] = [];
  add(a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3) {
    const w = a.distanceTo(b),
      h = a.distanceTo(d);
    for (const [p, u, v] of [
      [a, 0, 0],
      [b, w, 0],
      [c, w, h],
      [a, 0, 0],
      [c, w, h],
      [d, 0, h],
    ] as const) {
      this.position.push(p.x, p.y, p.z);
      this.uv.push(u, v);
    }
  }
  mesh(map: T.Texture, metres: number) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.position, 3));
    g.setAttribute(
      "uv",
      new T.Float32BufferAttribute(
        this.uv.map((v) => v / metres),
        2,
      ),
    );
    g.computeVertexNormals();
    return new T.Mesh(
      g,
      new T.MeshLambertMaterial({
        map,
        transparent: true,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    );
  }
}

function groundMesh(
  park: Park,
  y: (x: number, z: number) => number,
  snow: { value: number },
  refresh: () => void,
) {
  const total = Object.values(park.surfaces).reduce((n, a) => n + a.length, 0);
  const position = new Float32Array((total / 2) * 3),
    kinds = new Float32Array(total / 2);
  let i = 0;
  for (const [name, points] of Object.entries(park.surfaces)) {
    const kind = Math.max(0, grounds.indexOf(name));
    for (let k = 0; k < points.length; k += 6)
      // Reversed, so that the triangles face the sky.
      for (const j of [k, k + 4, k + 2]) {
        const x = points[j] / 100,
          z = points[j + 1] / 100;
        position.set([x, y(x, z) + 0.03, z], i * 3);
        kinds[i++] = kind;
      }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(position, 3));
  g.setAttribute("groundKind0", new T.BufferAttribute(kinds, 1));
  g.setAttribute("uv", new T.BufferAttribute(new Float32Array(total), 2));
  g.computeVertexNormals();
  const material = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const scans = pavingScans(refresh);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.snow = snow;
    shader.vertexShader =
      "attribute float groundKind0;varying float groundKind;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ngroundKind=groundKind0;",
      );
    shader.fragmentShader =
      "uniform float snow;varying float groundKind;\n" + shader.fragmentShader;
    surfaceShader(shader, scans, groundLook);
  };
  const mesh = new T.Mesh(g, material);
  mesh.receiveShadow = true;
  return mesh;
}

function paintMesh(park: Park, y: (x: number, z: number) => number) {
  const position: number[] = [],
    side: number[] = [];
  for (const [width, line] of park.lines)
    for (let i = 2; i < line.length; i += 2) {
      const a: Point = [line[i - 2], line[i - 1]],
        b: Point = [line[i], line[i + 1]];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length < 0.01) continue;
      const nx = (-(b[1] - a[1]) / length) * (width / 2),
        nz = ((b[0] - a[0]) / length) * (width / 2);
      const n = Math.ceil(length / 3);
      for (let k = 0; k < n; k++) {
        const at = (t: number): Point => [
          a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t,
        ];
        const p = at(k / n),
          q = at((k + 1) / n);
        for (const [[x, z], s] of [
          [p, -1],
          [p, 1],
          [q, 1],
          [p, -1],
          [q, 1],
          [q, -1],
        ] as const) {
          position.push(x, y(x, z) + 0.045, z);
          side.push(nx * s, nz * s);
        }
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("side", new T.Float32BufferAttribute(side, 2));
  g.setAttribute(
    "normal",
    new T.Float32BufferAttribute(
      position.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  const material = new T.MeshLambertMaterial({
    color: "#eeeee6",
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5,
  });
  // From above, a line stays about a pixel wide instead of flickering away.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "attribute vec2 side;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float reach=length((modelViewMatrix*vec4(position,1.)).xyz);
        transformed.xz+=side*max(1.,reach*.00042/max(length(side),.001));`,
      );
  };
  const mesh = new T.Mesh(g, material);
  mesh.receiveShadow = true;
  return mesh;
}

// Stands rise in rows as the laser survey measured them, under the seats' own photograph.
function arenaMeshes(
  park: Park,
  y: (x: number, z: number) => number,
  snow: { value: number },
  refresh: () => void,
) {
  const group = new T.Group();
  const tops: number[] = [],
    uv: number[] = [],
    roofs: number[] = [],
    roofUv: number[] = [],
    walls: number[] = [],
    tint: number[] = [];
  const concrete = new T.Color("#a7a9a6"),
    shade = new T.Color("#74787a"),
    cladding = new T.Color("#c9cdcd");
  const [px0, pz0, px1, pz1] = park.standPhoto ?? [0, 0, 1, 1];
  const above = (x: number, z: number) => [
    (x - px0) / (px1 - px0),
    1 - (z - pz0) / (pz1 - pz0),
  ];
  // `out` is where the wall faces, which its shadows and light depend on.
  function quad(p: number[][], color: T.Color, out: number[]) {
    const [a, b, , d] = p.map((q) => new T.Vector3(...q));
    const faces =
      b
        .sub(a)
        .cross(d.sub(a))
        .dot(new T.Vector3(...out)) > 0;
    for (const i of faces ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
      walls.push(...p[i]);
      tint.push(color.r, color.g, color.b);
    }
  }
  for (const part of park.arena) {
    if (part[0] === "hall") {
      const [, h, [ring]] = part;
      const base = Math.min(...ring.map(([x, z]) => y(x, z)));
      const cx = ring.reduce((n, p) => n + p[0], 0) / ring.length,
        cz = ring.reduce((n, p) => n + p[1], 0) / ring.length;
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length];
        const out = [(a[0] + b[0]) / 2 - cx, 0, (a[1] + b[1]) / 2 - cz];
        const wall = (low: number, high: number, color: T.Color) =>
          quad(
            [
              [a[0], base + low, a[1]],
              [b[0], base + low, b[1]],
              [b[0], base + high, b[1]],
              [a[0], base + high, a[1]],
            ],
            color,
            out,
          );
        wall(-1, 1.2, shade);
        wall(1.2, h - 0.6, cladding);
        wall(h - 0.6, h + 0.4, concrete);
      });
      const flat = T.ShapeUtils.triangulateShape(
        ring.map(([x, z]) => new T.Vector2(x, z)),
        [],
      );
      for (const t of flat)
        for (const i of t) {
          roofs.push(ring[i][0], base + h, ring[i][1]);
          roofUv.push(...above(ring[i][0], ring[i][1]));
        }
      continue;
    }
    const [, site, [x0, z0, w, d], rise, cells, moved] = part;
    const base = y(site[0], site[1]);
    const shift = new Map(moved.map(([k, u, v]) => [k, [u, v]]));
    const stand = (i: number, j: number) =>
      i >= 0 && j >= 0 && i < w && j < d && cells[j * w + i] === "1";
    const corner = (i: number, j: number) => {
      const k = j * (w + 1) + i,
        [u, v] = shift.get(k) ?? [0, 0];
      const [x, z] = parkOffset(site, x0 + i + u, z0 + j + v);
      return [x, Math.max(base + rise[k] / 20, y(x, z) + 0.05), z];
    };
    for (let j = 0; j < d; j++)
      for (let i = 0; i < w; i++) {
        if (!stand(i, j)) continue;
        const c = [
          corner(i, j),
          corner(i + 1, j),
          corner(i + 1, j + 1),
          corner(i, j + 1),
        ];
        const levels = c.map((p) => p[1]);
        // A jump of a storey is a wall, which the view from above cannot show.
        if (Math.max(...levels) - Math.min(...levels) > 2.2)
          quad([c[0], c[3], c[2], c[1]], concrete, [0, 1, 0]);
        else
          for (const k of [0, 2, 1, 0, 3, 2]) {
            tops.push(...c[k]);
            uv.push(...above(c[k][0], c[k][2]));
          }
        for (const [k, open] of [
          [0, !stand(i, j - 1)],
          [1, !stand(i + 1, j)],
          [2, !stand(i, j + 1)],
          [3, !stand(i - 1, j)],
        ] as const) {
          if (!open) continue;
          const a = c[k],
            b = c[(k + 1) % 4];
          const far = c[(k + 2) % 4];
          const foot = (p: number[]) => [p[0], y(p[0], p[2]) - 0.3, p[2]];
          quad(
            [foot(a), foot(b), b, a],
            Math.max(a[1], b[1]) - base > 6 ? cladding : shade,
            [b[0] - far[0], 0, b[2] - far[2]],
          );
        }
      }
  }
  const powder = (material: T.Material, flat: string) =>
    (material.onBeforeCompile = (shader) => {
      shader.uniforms.snow = snow;
      shader.fragmentShader =
        "uniform float snow;\n" +
        shader.fragmentShader.replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.79,.86),snow*${flat});`,
        );
    });
  function mesh(position: number[], material: T.MeshLambertMaterial) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
    g.computeVertexNormals();
    const m = new T.Mesh(g, material);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return g;
  }
  if (walls.length) {
    const material = new T.MeshLambertMaterial({
      vertexColors: true,
      side: T.DoubleSide,
    });
    powder(material, "smoothstep(.55,.8,abs(vNormal.y))*0.");
    mesh(walls, material).setAttribute(
      "color",
      new T.Float32BufferAttribute(tint, 3),
    );
  }
  if (tops.length) {
    const map = new T.TextureLoader().load("/district/stands.webp", refresh);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const material = new T.MeshLambertMaterial({ map, side: T.DoubleSide });
    powder(material, ".88");
    for (const [points, places] of [
      [tops, uv],
      [roofs, roofUv],
    ])
      mesh(points, material).setAttribute(
        "uv",
        new T.Float32BufferAttribute(places, 2),
      );
    // A flat roof only receives shadows: the walls already cast its outline.
    group.children.at(-1)!.castShadow = false;
  }
  return group;
}

function equipment(park: Park, y: (x: number, z: number) => number) {
  const group = new T.Group();
  const boxes = new Instances(),
    poles = new Instances(),
    wire = new Sheets(),
    pickets = new Sheets(),
    netting = new Sheets(),
    solid: number[] = [],
    solidTint: number[] = [];
  const point = (x: number, h: number, z: number) => new T.Vector3(x, h, z);
  // Tools for one piece of equipment, measured from its own place and direction.
  function bench(site: number[]) {
    const place = [site[0], site[1], site[2] ?? 0] as Site,
      ground = y(place[0], place[1]);
    const spot = (u: number, h: number, v: number) => {
      const [x, z] = parkOffset(place, u, v);
      return point(x, ground + h, z);
    };
    return {
      spot,
      box(
        u: number,
        h: number,
        v: number,
        w: number,
        t: number,
        d: number,
        color: string,
        turn = 0,
        slope = 0,
      ) {
        const p = spot(u, h, v);
        boxes.add(p.x, p.y, p.z, w, t, d, color, place[2] + turn, slope);
      },
      pole(
        u: number,
        v: number,
        height: number,
        r: number,
        color: string,
        from = 0,
      ) {
        const p = spot(u, from + height / 2, v);
        poles.add(p.x, p.y, p.z, r * 2, height, r * 2, color);
      },
      sheet(
        sheets: Sheets,
        a: [number, number, number],
        b: [number, number, number],
        c: [number, number, number],
        d: [number, number, number],
      ) {
        sheets.add(spot(...a), spot(...b), spot(...c), spot(...d));
      },
    };
  }
  const draw: Record<string, (item: number[]) => void> = {
    // Goals open along +u, toward the middle of the field.
    goal([x, z, angle, w, h]) {
      const { box, pole, sheet } = bench([x, z, angle]),
        deep = w > 6 ? 2 : 1.1,
        r = w > 6 ? 0.06 : 0.035,
        color = w < 2 ? "#b53a2f" : "#f0f1ee",
        k = w / 2;
      for (const v of [-k, k]) {
        pole(0, v, h, r, color);
        box(-deep / 2, 0.05, v, deep, 0.07, 0.07, color);
        sheet(
          netting,
          [0, 0, v],
          [-deep, 0, v],
          [-deep * 0.45, h, v],
          [0, h, v],
        );
      }
      box(0, h, 0, r * 2, r * 2, w + r * 2, color);
      box(-deep, 0.05, 0, 0.07, 0.07, w, color);
      sheet(
        netting,
        [-deep, 0, -k],
        [-deep, 0, k],
        [-deep * 0.45, h, k],
        [-deep * 0.45, h, -k],
      );
      sheet(
        netting,
        [0, h, -k],
        [0, h, k],
        [-deep * 0.45, h, k],
        [-deep * 0.45, h, -k],
      );
    },
    net([x, z, angle, w, h]) {
      const { box, pole, sheet } = bench([x, z, angle]),
        k = w / 2,
        low = h > 2 ? h - 1 : 0.05;
      for (const v of [-k, k]) pole(0, v, h + 0.05, 0.045, enamel);
      sheet(netting, [0, low, -k], [0, low, k], [0, h, k], [0, h, -k]);
      box(0, h, 0, 0.05, 0.07, w, "#f2f2ee");
    },
    hoop(site) {
      const { box, pole } = bench(site);
      pole(-1.3, 0, 3.2, 0.09, enamel);
      box(-0.75, 3.1, 0, 1.2, 0.09, 0.09, enamel);
      box(-0.12, 3.35, 0, 0.05, 1.07, 1.8, "#e9ebea");
      box(-0.09, 3.2, 0, 0.02, 0.45, 0.59, "#c34a34");
      for (let i = 0; i < 8; i++) {
        const t = (i * Math.PI) / 4;
        box(
          0.16 + 0.23 * Math.cos(t),
          3.05,
          0.23 * Math.sin(t),
          0.03,
          0.03,
          0.19,
          "#d2542c",
          -t,
        );
      }
    },
    mast([x, z, angle, h]) {
      const { box, pole } = bench([x, z, angle]);
      pole(0, 0, h, 0.13, steel);
      box(0, h, 0, 2.6, 0.12, 0.12, steel);
      for (const u of [-1.1, -0.37, 0.37, 1.1])
        box(u, h + 0.28, 0.12, 0.55, 0.42, 0.32, "#d5d9d8", 0, 0.5);
    },
    // Rows climb away from the field, which lies along +v.
    stand([x, z, angle, w, d]) {
      const { box, pole } = bench([x, z, angle]),
        rows = Math.max(3, Math.min(8, Math.round(d / 0.72))),
        deep = d / rows;
      for (let i = 0; i < rows; i++) {
        const v = d / 2 - (i + 0.5) * deep,
          h = 0.42 + i * 0.24;
        box(0, h, v - deep * 0.12, w, 0.05, 0.27, aluminium);
        box(0, h - 0.3, v + deep * 0.22, w, 0.04, 0.3, "#a3aaac");
      }
      const top = 0.42 + (rows - 1) * 0.24;
      const bays = Math.max(1, Math.round(w / 2.4));
      for (let i = 0; i <= bays; i++) {
        const u = -w / 2 + (i * w) / bays;
        pole(u, -d / 2, top + 1, 0.03, steel);
        pole(u, 0, top / 2, 0.03, steel);
        box(
          u,
          top / 2,
          0,
          0.05,
          0.05,
          Math.hypot(d, top),
          steel,
          0,
          Math.atan2(top, d),
        );
      }
      for (const h of [top + 0.55, top + 1])
        box(0, h, -d / 2, w, 0.045, 0.045, steel);
    },
    bench([x, z, angle, w]) {
      const { box } = bench([x, z, angle]);
      box(0, 0.45, 0, w, 0.05, 0.28, enamel);
      for (const u of [-w / 3, w / 3]) box(u, 0.21, 0, 0.09, 0.44, 0.09, steel);
    },
    pole(site) {
      bench(site).pole(0, 0, 4.6, 0.05, "#e0b52e");
    },
    wicket(site) {
      for (const v of [-0.11, 0, 0.11])
        bench(site).pole(0, v, 0.71, 0.019, "#d8b27c");
    },
    cage([x, z, angle, l, w]) {
      bench([x, z, angle]).sheet(
        netting,
        [-l / 2, 3.6, -w / 2],
        [l / 2, 3.6, -w / 2],
        [l / 2, 3.6, w / 2],
        [-l / 2, 3.6, w / 2],
      );
    },
    disk([x, z, r, h]) {
      bench([x, z, 0]).pole(0, 0, h, r, "#aab7b9");
      bench([x, z, 0]).pole(0, 0, h * 0.35, r * 1.35, "#7fa9b2");
    },
    // The curve faces +v, with its deck and railing behind.
    quarter([x, z, angle, w, d, h]) {
      const { box, pole } = bench([x, z, angle]),
        steps = 7,
        run = d * 0.68;
      for (let i = 0; i < steps; i++) {
        const curve = (t: number) => h * (1 - Math.sqrt(1 - t * t));
        const a = i / steps,
          b = Math.min(0.995, (i + 1) / steps);
        const rise = curve(b) - curve(a),
          along = (b - a) * run,
          v = d / 2 - ((a + b) / 2) * run;
        box(
          0,
          (curve(a) + curve(b)) / 2,
          v,
          w,
          0.05,
          Math.hypot(rise, along) + 0.03,
          i > 1 && i < 5
            ? murals[(i + Math.abs(Math.round(x))) % murals.length]
            : "#a9aeae",
          0,
          Math.atan2(rise, along),
        );
      }
      const deck = d - run;
      box(0, h, -d / 2 + deck / 2, w, 0.07, deck, "#9da3a4");
      for (const u of [-w / 2, 0, w / 2]) {
        pole(u, -d / 2, h + 1, 0.03, steel);
        pole(u, -d / 2 + deck, h, 0.04, steel);
      }
      for (const v of [h + 0.5, h + 1]) box(0, v, -d / 2, w, 0.04, 0.04, steel);
      for (const u of [-w / 2, w / 2])
        box(u, h + 1, -d / 2 + deck / 2, 0.04, 0.04, deck, steel);
    },
    pyramid([x, z, angle, w, d, h]) {
      const { box } = bench([x, z, angle]);
      box(0, h / 2, 0, w * 0.4, h, d * 0.3, "#b4b4ae");
      for (const s of [-1, 1])
        box(
          0,
          h / 2,
          s * d * 0.32,
          w * 0.4,
          0.06,
          Math.hypot(d * 0.35, h),
          murals[s + 1],
          0,
          s * Math.atan2(h, d * 0.35),
        );
      for (const s of [-1, 1])
        for (let i = 0; i < 5; i++)
          box(
            s * w * (0.2 + 0.06 * (i + 0.5)),
            (h * (4.5 - i)) / 10,
            0,
            w * 0.06,
            (h * (4.5 - i)) / 5,
            d * 0.3,
            "#a8a9a4",
          );
    },
    box([x, z, angle, w, d, h]) {
      const { box } = bench([x, z, angle]);
      box(0, h / 2, 0, w, h, d, "#aeb0ab");
      box(0, h, d / 2, w, 0.05, 0.05, steel);
    },
    swings([x, z, angle, w]) {
      const { box, pole } = bench([x, z, angle]),
        bays = Math.max(2, Math.round(w / 3.2));
      box(0, 2.4, 0, w, 0.09, 0.09, "#2f6f8f");
      for (let i = 0; i <= bays; i++) {
        const u = -w / 2 + (i * w) / bays;
        for (const s of [-1, 1])
          box(u, 1.2, s * 0.55, 0.08, 2.62, 0.08, "#2f6f8f", 0, s * 0.43);
        if (i === bays) break;
        for (const k of [0.3, 0.7]) {
          const seat = u + (w / bays) * k;
          for (const s of [-0.22, 0.22])
            box(seat + s, 1.4, 0, 0.02, 1.9, 0.02, "#4c5254");
          box(seat, 0.46, 0, 0.48, 0.05, 0.18, "#1c1f21");
        }
      }
      pole(0, 0, 0.01, 0.01, steel);
    },
    tower([x, z, angle, size]) {
      const { box, spot } = bench([x, z, angle]);
      const cabins = size > 1 ? [-3.2, 0, 3.2] : [-1.6, 1.2];
      cabins.forEach((u, i) => {
        const deck = 1.1 + (i % 2) * 0.5;
        for (const a of [-0.65, 0.65])
          for (const b of [-0.65, 0.65])
            box(u + a, 1.65, b, 0.1, 3.3, 0.1, "#356b52");
        box(u, deck, 0, 1.3, 0.1, 1.3, "#8a5a3a");
        for (const h of [deck + 0.35, deck + 0.7])
          box(u, h, -0.65, 1.3, 0.06, 0.05, "#d6a02c");
        const peak = spot(u, 4.3, 0),
          eaves = [
            [-0.95, -0.95],
            [0.95, -0.95],
            [0.95, 0.95],
            [-0.95, 0.95],
          ].map(([a, b]) => spot(u + a, 3.25, b));
        cone(eaves, peak, i % 2 ? "#d0a22e" : "#b23b30");
        box(
          u,
          deck / 2 + 0.1,
          1.95,
          0.55,
          0.07,
          Math.hypot(2.5, deck),
          i % 2 ? "#c8402f" : "#e0b32c",
          0,
          Math.atan2(deck, 2.5),
        );
        if (i) {
          const from = cabins[i - 1];
          box((u + from) / 2, 1.3, 0, u - from - 1.3, 0.08, 0.8, "#8a5a3a");
          box((u + from) / 2, 2, -0.4, u - from - 1.3, 0.05, 0.05, "#d6a02c");
        }
      });
    },
    climber(site) {
      const { box } = bench(site);
      for (const u of [-1.5, -0.5, 0.5, 1.5]) {
        for (const v of [-1, 1]) box(u, 1.1, v, 0.06, 2.2, 0.06, "#b23b30");
        box(u, 2.2, 0, 0.06, 0.06, 2, "#b23b30");
      }
      for (const h of [0.7, 1.45, 2.2])
        for (const v of [-1, 1]) box(0, h, v, 3, 0.05, 0.05, "#e0b32c");
    },
    spring(site) {
      const { box, pole } = bench(site);
      pole(0, 0, 0.4, 0.11, "#3b4144");
      box(0, 0.6, 0, 0.95, 0.42, 0.2, "#c8402f");
      box(0.36, 0.95, 0, 0.26, 0.36, 0.18, "#e0b32c");
    },
    arch(site) {
      const { box } = bench(site),
        r = 1.5;
      for (let i = 0; i < 12; i++) {
        const t = ((i + 0.5) * Math.PI) / 12;
        box(
          0,
          0.4 + r * 1.3 * Math.sin(t),
          r * Math.cos(t),
          0.13,
          0.13,
          (r * 1.25 * Math.PI) / 12 + 0.04,
          "#cc2f2b",
          0,
          Math.atan2(1.3 * Math.cos(t), Math.sin(t)),
        );
      }
    },
    jet(site) {
      const { box, pole } = bench(site);
      pole(0, 0, 2.6, 0.06, "#2f86a8");
      box(0.25, 2.6, 0, 0.55, 0.09, 0.09, "#e0b32c");
    },
  };
  function cone(ring: T.Vector3[], peak: T.Vector3, color: string) {
    const c = new T.Color(color);
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      for (const p of [a, b, peak]) {
        solid.push(p.x, p.y, p.z);
        solidTint.push(c.r, c.g, c.b);
      }
    });
  }
  for (const [kind, sites] of Object.entries(park.items))
    for (const site of sites) draw[kind]?.(site);

  for (const [, h, color, ring] of park.shelters) {
    const x = ring.reduce((n, p) => n + p[0], 0) / ring.length,
      z = ring.reduce((n, p) => n + p[1], 0) / ring.length,
      ground = y(x, z),
      peak = Math.max(3.6, Math.min(6.5, h)),
      eave = peak * 0.62;
    const rim = ring.map(([a, b]) =>
      point(x + (a - x) * 1.12, ground + eave, z + (b - z) * 1.12),
    );
    cone(rim, point(x, ground + peak, z), color);
    ring.forEach(([a, b], i) => {
      const [c, d] = ring[(i + 1) % ring.length];
      const u = x + (a - x) * 0.94,
        v = z + (b - z) * 0.94;
      poles.add(u, ground + eave / 2, v, 0.2, eave, 0.2, "#dcdcd4");
      const length = Math.hypot(c - a, d - b);
      boxes.add(
        (a + c) / 2,
        ground + eave,
        (b + d) / 2,
        length,
        0.22,
        0.12,
        "#dcdcd4",
        Math.atan2(-(d - b), c - a),
      );
    });
  }

  for (const [kind, h, line] of park.fences) {
    const points: Point[] = [];
    for (let i = 0; i < line.length; i += 2)
      points.push([line[i], line[i + 1]]);
    const cx = points.reduce((n, p) => n + p[0], 0) / points.length,
      cz = points.reduce((n, p) => n + p[1], 0) / points.length;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length < 0.02) continue;
      const angle = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
      const bays = Math.max(
        1,
        Math.round(length / (kind === "backstop" ? 4 : 3)),
      );
      for (let k = 0; k < bays; k++) {
        const p = [
            a[0] + ((b[0] - a[0]) * k) / bays,
            a[1] + ((b[1] - a[1]) * k) / bays,
          ],
          q = [
            a[0] + ((b[0] - a[0]) * (k + 1)) / bays,
            a[1] + ((b[1] - a[1]) * (k + 1)) / bays,
          ];
        const low = y(p[0], p[1]),
          high = y(q[0], q[1]),
          run = length / bays,
          mx = (p[0] + q[0]) / 2,
          mz = (p[1] + q[1]) / 2,
          my = (low + high) / 2;
        if (kind === "board") {
          boxes.add(mx, my + h / 2, mz, run + 0.05, h, 0.08, "#e8eae9", angle);
          boxes.add(mx, my + 0.12, mz, run + 0.06, 0.2, 0.1, "#d9b93b", angle);
          boxes.add(mx, my + h, mz, run + 0.05, 0.06, 0.14, "#2b5f9e", angle);
          continue;
        }
        if (kind === "wall") {
          const color = murals[(i * 3 + k) % murals.length];
          boxes.add(
            mx,
            my + h / 2 - 0.05,
            mz,
            run + 0.06,
            h + 0.1,
            0.42,
            color,
            angle,
          );
          boxes.add(mx, my + h, mz, run + 0.08, 0.09, 0.55, "#c4c5bf", angle);
          continue;
        }
        const sheets = kind === "picket" ? pickets : wire,
          color = kind === "picket" ? "#1f7f80" : steel,
          thick = kind === "backstop" ? 0.13 : 0.06;
        sheets.add(
          point(p[0], low, p[1]),
          point(q[0], high, q[1]),
          point(q[0], high + h, q[1]),
          point(p[0], low + h, p[1]),
        );
        poles.add(p[0], low + h / 2, p[1], thick, h, thick, color);
        if (i === points.length - 1 && k === bays - 1)
          poles.add(q[0], high + h / 2, q[1], thick, h, thick, color);
        for (const rail of kind === "backstop" ? [0.1, h / 2, h] : [h])
          boxes.add(mx, my + rail, mz, run, 0.05, 0.05, color, angle);
        if (kind === "backstop") {
          // The hood leans over home plate and catches pop flies.
          const lean = ([u, v]: number[]) => {
            const d = Math.hypot(cx - u, cz - v) || 1;
            return point(
              u + ((cx - u) / d) * 2.4,
              my + h + 0.5,
              v + ((cz - v) / d) * 2.4,
            );
          };
          wire.add(
            point(p[0], low + h, p[1]),
            point(q[0], high + h, q[1]),
            lean(q),
            lean(p),
          );
        }
      }
    }
  }

  const lattice = meshTexture((c, n) => {
    c.strokeStyle = "#b8bfc0";
    c.lineWidth = 3.4;
    for (let i = -n; i <= n * 2; i += n / 2) {
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i + n, n);
      c.moveTo(i, 0);
      c.lineTo(i - n, n);
      c.stroke();
    }
  });
  const bars = meshTexture((c, n) => {
    c.fillStyle = "#1f7f80";
    for (let i = 0; i < 4; i++) c.fillRect((i * n) / 4 + 11, 0, 8, n);
  });
  const cords = meshTexture((c, n) => {
    c.strokeStyle = "#e9ebe8";
    c.lineWidth = 5;
    c.strokeRect(0, 0, n, n);
  });
  const sheets = new T.Group();
  if (wire.position.length) sheets.add(wire.mesh(lattice, 0.16));
  if (pickets.position.length) sheets.add(pickets.mesh(bars, 0.5));
  if (netting.position.length) sheets.add(netting.mesh(cords, 0.13));
  group.add(sheets);
  const upright = new T.CylinderGeometry(0.5, 0.5, 1, 14);
  for (const m of [boxes.render(new T.BoxGeometry()), poles.render(upright)]) {
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    group.add(m);
  }
  if (solid.length) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(solid, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(solidTint, 3));
    g.computeVertexNormals();
    const m = new T.Mesh(
      g,
      new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    );
    m.castShadow = true;
    group.add(m);
  }
  return { group, sheets };
}

function fountains(park: Park, y: (x: number, z: number) => number) {
  const group = new T.Group();
  const spray = new T.MeshLambertMaterial({
    color: "#f4fbff",
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: T.DoubleSide,
  });
  for (const [x, z] of park.items.fountain ?? [])
    for (const [r, h] of [
      [0.35, 6],
      [0.9, 4.3],
      [1.7, 2.3],
    ]) {
      const plume = new T.Mesh(new T.ConeGeometry(r, h, 12, 1, true), spray);
      plume.position.set(x, y(x, z) + h / 2, z);
      group.add(plume);
    }
  return group;
}

export function parkScene(
  park: Park,
  heights: number[],
  snow: { value: number },
  refresh: () => void,
) {
  const y = (x: number, z: number) => pavementHeight(heights, x, z);
  const { group, sheets } = equipment(park, y);
  const paint = paintMesh(park, y),
    spray = fountains(park, y);
  group.add(groundMesh(park, y, snow, refresh), paint, spray);
  group.add(arenaMeshes(park, y, snow, refresh));
  const halls = park.arena.filter((a): a is Hall => a[0] === "hall"),
    stands = park.arena.filter((a): a is Stands => a[0] === "stands"),
    pools = park.outlines.pool ?? [];
  return Object.assign(group, {
    setWinter(on: boolean) {
      paint.visible = spray.visible = !on;
    },
    setRange(range: number) {
      sheets.visible = range < 1000;
    },
    // Where a walker cannot stand: indoors, on the seats or in the water.
    solid(x: number, z: number) {
      return (
        halls.some(([, , rings]) => inside([x, z], rings)) ||
        pools.some((rings) => inside([x, z], rings)) ||
        stands.some(([, [cx, cz, angle], [x0, z0, w, d], , cells]) => {
          const c = Math.cos(angle),
            s = Math.sin(angle);
          const i = Math.floor(c * (x - cx) - s * (z - cz)) - x0,
            j = Math.floor(s * (x - cx) + c * (z - cz)) - z0;
          return i >= 0 && j >= 0 && i < w && j < d && cells[j * w + i] === "1";
        })
      );
    },
  });
}
