import * as T from "three";
import { inside, ringBounds, type Point } from "./geo";
import { landGlsl, type Land } from "./land";
import { skyward } from "./grass";
import { surfaceShader, type pavingScans } from "../paving";
import type { Basin } from "./water";

type Ground = (x: number, z: number) => number;
type Site = [number, number, number];

function numbers(seed: number) {
  let s = seed;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}

/** Points every `step` metres around a ring, each with the way into the water. */
export function bankPoints(rings: Point[][], step: number) {
  const out: { x: number; z: number; nx: number; nz: number }[][] = [];
  rings.forEach((ring, hole) => {
    let area = 0;
    ring.forEach(([x, z], i) => {
      const [u, v] = ring[(i + 1) % ring.length];
      area += x * v - u * z;
    });
    const side = area > 0 === (hole === 0) ? 1 : -1;
    const points: Point[] = [];
    ring.forEach(([x, z], i) => {
      const [u, v] = ring[(i + 1) % ring.length];
      const n = Math.max(1, Math.round(Math.hypot(u - x, v - z) / step));
      for (let k = 0; k < n; k++)
        points.push([x + ((u - x) * k) / n, z + ((v - z) * k) / n]);
    });
    out.push(
      points.map(([x, z], i) => {
        const a = points[(i + points.length - 1) % points.length],
          b = points[(i + 1) % points.length];
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return {
          x,
          z,
          nx: (-(b[1] - a[1]) / d) * side,
          nz: ((b[0] - a[0]) / d) * side,
        };
      }),
    );
  });
  return out;
}

/** Places for clumps inside an outline, the same on every visit. */
export function scatter(ring: Point[], spacing: number, seed = 11): Site[] {
  const rand = numbers(seed),
    [x0, z0, x1, z1] = ringBounds([ring]),
    out: Site[] = [];
  for (let x = x0; x < x1; x += spacing)
    for (let z = z0; z < z1; z += spacing) {
      const p: Point = [x + rand() * spacing, z + rand() * spacing],
        turn = rand();
      if (inside(p, [ring])) out.push([...p, turn]);
    }
  return out;
}

function edgeDistance([x, z]: Point, ring: Point[]) {
  let best = Infinity;
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length];
    const dx = bx - ax,
      dz = bz - az;
    const t = T.MathUtils.clamp(
      ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1),
      0,
      1,
    );
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
  });
  return best;
}

const bankLook = `
  vec2 plane=groundPoint;
  float px=max(length(dFdx(plane)),length(dFdy(plane)));
  float up=altitude-slab.x;
  vec3 rgb;
  if(slab.y>.5){
    // Cast concrete, stained where the water laps at it.
    rgb=vec3(.31,.3,.275)*clamp(1.+textureTone(castStone,vec2(plane.x+plane.y,altitude*1.7)*.45,.49)*1.5,.6,1.4);
    rgb*=mix(.36,1.,smoothstep(.02,.14,up));
  }else{
    float rough=mottles(plane*2.3)-.5;
    rgb=lawnColor(plane,0.,px,relief);
    vec3 mud=vec3(.085,.066,.043)*clamp(1.+textureTone(aggregate,plane*.8,.51)*2.6,.4,1.8);
    rgb=mix(mud,rgb,smoothstep(.06,.13,up+rough*.12));
    rgb*=mix(.5,1.,smoothstep(-.02,.06,up));
  }
  rgb=mix(rgb,vec3(.74,.81,.88),snow*.96);
  diffuseColor.rgb=rgb;
`;

/** The ground between the lawn and the water, with concrete where a paved edge meets it. */
function bankMesh(
  pond: Basin,
  pools: Basin[],
  paved: Point[][][],
  y: Ground,
  land: Land,
  scans: ReturnType<typeof pavingScans>,
) {
  const position: number[] = [],
    uv: number[] = [];
  type Row = [number, number, number];
  const strip = (
    basin: Basin,
    step: number,
    section: (x: number, z: number, nx: number, nz: number) => [Row[], number],
  ) => {
    for (const ring of bankPoints(basin.rings, step))
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length];
        const [near, kind] = section(p.x, p.z, p.nx, p.nz),
          [next, other] = section(q.x, q.z, q.nx, q.nz);
        for (let k = 1; k < near.length; k++)
          for (const v of [
            near[k - 1],
            next[k - 1],
            near[k],
            near[k],
            next[k - 1],
            next[k],
          ]) {
            position.push(...v);
            uv.push(basin.level, Math.max(kind, other));
          }
      });
  };
  const pads = paved.map((rings) => ({ rings, box: ringBounds(rings) }));
  strip(pond, 0.8, (x, z, nx, nz) => {
    const out: Point = [x - nx * 1.1, z - nz * 1.1];
    const hard = pads.some(
      ({ rings, box: [a, b, c, d] }) =>
        out[0] > a &&
        out[0] < c &&
        out[1] > b &&
        out[1] < d &&
        inside(out, rings),
    );
    const top = Math.max(y(x, z), pond.level + 0.09);
    const at = (d: number, h: number): Row => [x + nx * d, h, z + nz * d];
    if (hard) {
      const lip = Math.max(top, pond.level + 0.3) + 0.09;
      return [
        [
          at(-0.62, y(x - nx * 0.62, z - nz * 0.62) - 0.05),
          at(-0.6, lip),
          at(0.02, lip),
          at(0.05, lip - 0.03),
          at(0.06, pond.level - 0.8),
        ],
        1,
      ];
    }
    return [
      [
        at(-0.5, y(x - nx * 0.5, z - nz * 0.5) + 0.012),
        at(-0.05, top + 0.012),
        at(0.28, pond.level + (top - pond.level) * 0.5),
        at(0.7, pond.level - 0.03),
        at(1.5, pond.level - 0.5),
      ],
      0,
    ];
  });
  for (const pool of pools)
    strip(pool, 2, (x, z, nx, nz) => {
      const top = Math.max(y(x, z), pool.level) + 0.05;
      const at = (d: number, h: number): Row => [x + nx * d, h, z + nz * d];
      return [
        [
          at(-0.42, y(x - nx * 0.42, z - nz * 0.42) + 0.015),
          at(-0.4, top),
          at(0.03, top),
          at(0.05, top - 0.02),
          at(0.05, pool.level - 1),
        ],
        1,
      ];
    });
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const material = new T.MeshLambertMaterial({ side: T.DoubleSide });
  material.customProgramCacheKey = () => "bank";
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, land);
    shader.fragmentShader =
      "uniform float snow;\n" + landGlsl + shader.fragmentShader;
    surfaceShader(shader, scans, bankLook);
  };
  const mesh = new T.Mesh(g, material);
  mesh.receiveShadow = true;
  mesh.name = "bank";
  return mesh;
}

// One card of stems, leaves and plumes, two metres wide and as tall as the bed.
function reedPicture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const c = canvas.getContext("2d")!,
    rand = numbers(77);
  c.fillStyle = "#6d7443";
  c.globalAlpha = 0.004;
  c.fillRect(0, 0, 512, 512);
  c.globalAlpha = 1;
  const blade = (
    x: number,
    y: number,
    dx: number,
    dy: number,
    w: number,
    color: string,
  ) => {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(x - w, y);
    c.quadraticCurveTo(x + dx * 0.4 - w, y + dy * 0.75, x + dx, y + dy);
    c.quadraticCurveTo(x + dx * 0.4 + w, y + dy * 0.7, x + w, y);
    c.fill();
  };
  for (let i = 0; i < 74; i++) {
    const front = i / 74,
      x = 22 + rand() * 468,
      tall = 300 + rand() * 170,
      lean = (rand() - 0.5) * 62;
    const light = 33 + front * 22 + rand() * 10,
      hue = 72 + rand() * 22;
    const green = `hsl(${hue},${30 + rand() * 12}%,${light}%)`;
    blade(x, 514, lean, -tall, 2.4, `hsl(${hue - 14},26%,${light * 0.9}%)`);
    for (let k = 0; k < 6; k++) {
      const t = 0.18 + k * 0.125 + rand() * 0.05,
        side = (k + i) % 2 ? 1 : -1;
      const long = 52 + rand() * 58;
      blade(
        x + lean * t * t,
        514 - tall * t,
        side * long * 0.66,
        -long * (0.75 - rand() * 0.55),
        2.8,
        green,
      );
    }
    if (rand() < 0.42) {
      const tx = x + lean,
        ty = 514 - tall;
      for (let k = 0; k < 16; k++)
        blade(
          tx - lean * 0.02 * k * 0.4,
          ty + 16 + k * 2.6,
          (rand() - 0.35) * 21,
          -17 - rand() * 13,
          1.7,
          `hsl(${32 + rand() * 10},${24 + rand() * 12}%,${38 + rand() * 20}%)`,
        );
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

const fresh = [1, 1, 1],
  dry = [1.6, 1.25, 1.35];

function reedBeds(
  beds: Point[][],
  level: number,
  y: Ground,
  time: { value: number },
) {
  const quads = new T.BufferGeometry(),
    at: number[] = [],
    uv: number[] = [],
    normal: number[] = [];
  for (const a of [0.2, 2.3])
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ]) {
      at.push((u - 0.5) * Math.cos(a), v, (u - 0.5) * Math.sin(a));
      uv.push(u, v);
      // Lit from above, as a whole bed is, instead of card by card.
      normal.push(Math.sin(a) * 0.25, 1, -Math.cos(a) * 0.25);
    }
  quads.setAttribute("position", new T.Float32BufferAttribute(at, 3));
  quads.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  quads.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  const material = new T.MeshLambertMaterial({
    map: reedPicture(),
    alphaTest: 0.42,
    side: T.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.waterTime = time;
    shader.vertexShader =
      "uniform float waterTime;varying float stem;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        stem=position.y;
        vec2 clump=instanceMatrix[3].xz;
        transformed.x+=position.y*position.y*.07*(sin(clump.x*.5+waterTime*1.3)+.5*sin(clump.y*1.3+waterTime*2.1));`,
      );
    shader.fragmentShader =
      "varying float stem;\n" +
      shader.fragmentShader
        .replace(
          "#include <color_fragment>",
          // Little light reaches down between the stems.
          "#include <color_fragment>\ndiffuseColor.rgb*=.4+.75*smoothstep(0.,.8,stem);",
        )
        // Both faces of a card take the light that falls on the bed.
        .replace("#include <normal_fragment_begin>", skyward);
  };
  // A bed thins out and gets shorter toward its edge, along a wandering line.
  const sites = beds.flatMap((ring, i) =>
    scatter(ring, 0.66, 31 + i).flatMap(([x, z, r]) => {
      const reach =
        edgeDistance([x, z], ring) +
        0.55 * Math.sin(x * 1.1) * Math.sin(z * 0.9 + 1);
      return reach < 0.15 ? [] : [[x, z, r, Math.min(1, 0.5 + reach * 0.27)]];
    }),
  );
  const mesh = new T.InstancedMesh(quads, material, sites.length);
  const m = new T.Matrix4(),
    s = new T.Vector3(),
    tone = new T.Color();
  const thick = numbers(5);
  sites.forEach(([x, z, r, grown], i) => {
    const tall =
        (1.95 + 0.75 * thick() + 0.35 * Math.sin(x * 0.31 + z * 0.23)) * grown,
      wide = 1.5 + 0.7 * thick();
    m.makeRotationY(r * 6.28)
      .scale(s.set(wide, tall, wide))
      .setPosition(x, Math.max(level - 0.12, y(x, z) - 0.08), z);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(
      i,
      tone.setHSL(
        0.2 + 0.035 * Math.sin(x * 0.17 - z * 0.11),
        0.12,
        0.82 + 0.16 * thick(),
      ),
    );
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/** A weathered block of limestone, about a metre across. */
export function boulder(seed: number) {
  const g = new T.IcosahedronGeometry(0.5, 2),
    p = g.attributes.position,
    rand = numbers(seed);
  const cuts = Array.from({ length: 9 }, () => {
    const n = new T.Vector3(rand() - 0.5, rand() - 0.4, rand() - 0.5);
    return { n: n.normalize(), d: 0.29 + rand() * 0.15 };
  });
  const v = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Flat faces, as if split along the bedding of the rock.
    for (const { n, d } of cuts) {
      const over = v.dot(n) - d;
      if (over > 0) v.addScaledVector(n, -over * 0.92);
    }
    p.setXYZ(i, v.x * 1.25, v.y * 0.85, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function stones(
  sites: Site[],
  level: number,
  y: Ground,
  snow: { value: number },
) {
  const material = new T.MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.snow = snow;
    shader.vertexShader =
      "varying vec3 rock;varying vec3 topside;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nrock=(instanceMatrix*vec4(position,1.)).xyz;topside=mat3(instanceMatrix)*normal;",
      );
    shader.fragmentShader =
      "uniform float snow;varying vec3 rock;varying vec3 topside;\nfloat fleck(vec3 p){return fract(sin(dot(floor(p),vec3(12.9,78.2,37.7)))*43758.5);}\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float mark=.5*fleck(rock*9.)+.3*fleck(rock*23.)+.2*fleck(rock*61.);
        diffuseColor.rgb*=.74+.5*mark;
        diffuseColor.rgb*=mix(.4,1.,smoothstep(.0,.13,rock.y-${level.toFixed(2)}));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.81,.88),snow*smoothstep(.3,.6,normalize(topside).y));`,
      );
  };
  const group = new T.Group(),
    m = new T.Matrix4(),
    s = new T.Vector3(),
    turn = new T.Euler(),
    q = new T.Quaternion(),
    tone = new T.Color();
  for (let kind = 0; kind < 3; kind++) {
    const some = sites.filter((_, i) => i % 3 === kind);
    const mesh = new T.InstancedMesh(
      boulder(17 + kind * 9),
      material,
      some.length,
    );
    some.forEach(([x, z, r], i) => {
      const size = 0.34 + 0.95 * r * r;
      q.setFromEuler(turn.set((r - 0.5) * 0.5, r * 37, 0.15 - r * 0.3));
      m.compose(
        new T.Vector3(x, Math.max(level - 0.1, y(x, z)) + size * 0.12, z),
        q,
        s.set(size * (1 + ((r * 7) % 0.5)), size * 0.8, size),
      );
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, tone.setHSL(0.1, 0.06, 0.4 + 0.14 * ((r * 13) % 1)));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/** Drops thrown up by a ring of jets and a taller one in the middle. */
export function sprayDrops(count: number) {
  const rand = numbers(3),
    out: {
      way: number;
      rise: number;
      out: number;
      phase: number;
      size: number;
    }[] = [];
  for (let i = 0; i < count; i++) {
    const middle = i % 5 < 2;
    out.push({
      way: middle
        ? rand() * 6.283
        : (Math.floor(rand() * 9) / 9) * 6.283 + (rand() - 0.5) * 0.2,
      rise: middle ? 10.2 + rand() * 1.5 : 7.4 + rand() * 1.5,
      out: middle ? rand() * 0.35 : 1.35 + rand() * 0.5,
      phase: rand(),
      size: 0.6 + rand() * 0.8,
    });
  }
  return out;
}

function fountain([x, z]: number[], level: number, time: { value: number }) {
  const drops = sprayDrops(2600);
  const g = new T.InstancedBufferGeometry();
  g.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0],
      3,
    ),
  );
  g.instanceCount = drops.length;
  g.setAttribute(
    "flight",
    new T.InstancedBufferAttribute(
      new Float32Array(drops.flatMap((d) => [d.way, d.rise, d.out, d.phase])),
      4,
    ),
  );
  g.setAttribute(
    "size",
    new T.InstancedBufferAttribute(
      new Float32Array(drops.map((d) => d.size)),
      1,
    ),
  );
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { waterTime: time },
    vertexShader: `
      attribute vec4 flight;
      attribute float size;
      uniform float waterTime;
      varying vec2 at;
      varying float thin;
      vec3 place( float t ) {
        float r = flight.z * t + .05;
        return vec3( cos( flight.x ) * r, .25 + flight.y * t - 4.905 * t * t, sin( flight.x ) * r );
      }
      void main() {
        float whole = flight.y / 4.905;
        float t = fract( flight.w + waterTime / whole ) * whole;
        vec3 a = place( t ), b = place( t + .035 );
        // Drops drift apart and downwind as they lose their speed.
        vec3 loose = vec3( sin( flight.w * 91. ), sin( flight.w * 57. ) * .4, cos( flight.w * 73. ) ) * t * t * .3;
        vec4 p = modelViewMatrix * vec4( mix( a, b, position.y ) + loose, 1. );
        vec4 q = modelViewMatrix * vec4( b + loose, 1. ), o = modelViewMatrix * vec4( a + loose, 1. );
        vec2 along = normalize( q.xy - o.xy + vec2( 1e-4 ) );
        float wide = max( size * ( .012 + .022 * t ), -p.z * .00045 );
        p.xy += vec2( -along.y, along.x ) * position.x * wide;
        p.xy += along * ( position.y - .5 ) * wide * 3.;
        at = vec2( position.x, position.y * 2. - 1. );
        thin = min( 1., size * ( .012 + .022 * t ) / wide ) * mix( .75, .3, t / whole );
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 at;
      varying float thin;
      void main() {
        float body = 1. - smoothstep( .3, 1., length( at ) );
        gl_FragColor = vec4( vec3( 1.55, 1.62, 1.7 ), body * thin );
      }`,
  });
  const spray = new T.Mesh(g, material);
  spray.position.set(x, level, z);
  spray.frustumCulled = false;
  spray.castShadow = false;
  spray.renderOrder = 3;
  // Foam rides outward from where the drops land.
  const foam = new T.Mesh(
    new T.RingGeometry(0.3, 6.5, 72, 8).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { waterTime: time },
      vertexShader:
        "varying vec2 at;void main(){at=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `
        uniform float waterTime;
        varying vec2 at;
        float speck( vec2 p ) { return fract( sin( dot( floor( p ), vec2( 41.3, 289.1 ) ) ) * 43758.5 ); }
        void main() {
          float r = length( at ), a = atan( at.y, at.x );
          float falls = exp( -pow( ( r - 2.7 ) / .75, 2. ) ) * ( .6 + .4 * cos( a * 9. ) ) + exp( -r * 1.6 );
          float rings = .5 + .5 * sin( r * 7. - waterTime * 5. + sin( a * 5. ) );
          float dots = .5 * speck( at * 13. + floor( waterTime * 9. ) ) + .5 * speck( at * 29. - floor( waterTime * 9. ) );
          float white = falls * dots * .8 + rings * .13 * smoothstep( 6.5, 2., r );
          gl_FragColor = vec4( vec3( 1.25, 1.32, 1.36 ), clamp( white, 0., .75 ) );
        }`,
    }),
  );
  foam.position.set(x, level + 0.015, z);
  foam.renderOrder = 2;
  foam.castShadow = false;
  const head = new T.Mesh(
    new T.CylinderGeometry(0.55, 0.7, 0.3, 18),
    new T.MeshLambertMaterial({ color: "#23282a" }),
  );
  head.position.set(x, level + 0.06, z);
  const group = new T.Group();
  group.add(foam, head, spray);
  return group;
}

// Rings of an egg-shaped body, a neck and a head, swimming toward +x.
function bird(plumage: {
  body: string;
  breast: string;
  tail: string;
  neck: string;
  head: string;
  beak: string;
  slim: number;
}) {
  const position: number[] = [],
    color: number[] = [];
  const add = (
    g: T.BufferGeometry,
    paint: (x: number, y: number) => string,
  ) => {
    const flat = g.toNonIndexed(),
      p = flat.attributes.position,
      c = new T.Color();
    for (let i = 0; i < p.count; i++) {
      position.push(p.getX(i), p.getY(i), p.getZ(i));
      c.set(paint(p.getX(i), p.getY(i)));
      color.push(c.r, c.g, c.b);
    }
  };
  const body = new T.SphereGeometry(1, 12, 8),
    b = body.attributes.position;
  for (let i = 0; i < b.count; i++) {
    const x = b.getX(i);
    const thin = 1 - 0.45 * Math.max(0, -x) ** 2;
    b.setXYZ(
      i,
      x * 0.24,
      0.045 + b.getY(i) * 0.085 * thin + 0.05 * Math.max(0, -x) ** 2,
      b.getZ(i) * 0.095 * thin * plumage.slim,
    );
  }
  add(body, (x) =>
    x > 0.13 ? plumage.breast : x < -0.17 ? plumage.tail : plumage.body,
  );
  add(
    new T.CylinderGeometry(0.03, 0.045, 0.13, 8)
      .rotateZ(-0.22)
      .translate(0.185, 0.15, 0),
    () => plumage.neck,
  );
  add(
    new T.SphereGeometry(0.047, 10, 7)
      .scale(1.2, 1, 0.9)
      .translate(0.208, 0.225, 0),
    () => plumage.head,
  );
  add(
    new T.ConeGeometry(0.017, 0.07, 6)
      .rotateZ(-Math.PI / 2)
      .translate(0.288, 0.216, 0),
    () => plumage.beak,
  );
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  g.computeVertexNormals();
  return g;
}

const drake = {
    body: "#8f8a80",
    breast: "#4a2f22",
    tail: "#26241f",
    neck: "#e6e6e0",
    head: "#17432f",
    beak: "#b9a63a",
    slim: 1,
  },
  hen = {
    body: "#6b533a",
    breast: "#7d6447",
    tail: "#9a8a70",
    neck: "#7d674b",
    head: "#6a553d",
    beak: "#a8742f",
    slim: 1,
  },
  gull = {
    body: "#aeb4b8",
    breast: "#ecece8",
    tail: "#24262a",
    neck: "#ecece8",
    head: "#ecece8",
    beak: "#cfae3c",
    slim: 0.82,
  };

function birds(water: (p: Point) => boolean, pond: Basin) {
  const group = new T.Group(),
    rand = numbers(29);
  const [x0, z0, x1, z1] = ringBounds(pond.rings);
  const flocks: [T.BufferGeometry, number, number, number][] = [
    [bird(drake), 9, 0.4, 0.45],
    [bird(hen), 8, 0.42, 0.47],
    [bird(gull), 24, 0.62, 0.5],
  ];
  const material = new T.MeshLambertMaterial({ vertexColors: true });
  for (const [g, count, u, v] of flocks) {
    const mesh = new T.InstancedMesh(g, material, count),
      m = new T.Matrix4();
    for (let i = 0; i < count;) {
      const near = i % 3 ? 26 : 90;
      const p: Point = [
        x0 + (x1 - x0) * u + (rand() - 0.5) * near,
        z0 + (z1 - z0) * v + (rand() - 0.5) * near * 0.7,
      ];
      if (!water(p)) continue;
      m.makeRotationY(1 + (rand() - 0.5) * 3).setPosition(
        p[0],
        pond.level,
        p[1],
      );
      mesh.setMatrixAt(i++, m);
    }
    mesh.castShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return group;
}

/** Everything that grows, stands or swims along the water. */
export function shore(
  pond: Basin,
  pools: Basin[],
  plan: { reeds: Point[][]; stones: Point[][]; fountain: number[][] },
  paved: Point[][][],
  y: Ground,
  land: Land,
  scans: ReturnType<typeof pavingScans>,
  time: { value: number },
) {
  const group = new T.Group();
  const bank = bankMesh(pond, pools, paved, y, land, scans);
  const beds = reedBeds(plan.reeds, pond.level, y, time);
  const rocks = stones(
    plan.stones.flatMap((ring, i) => scatter(ring, 1.7, 50 + i)),
    pond.level,
    y,
    land.snow,
  );
  const reedy = (p: Point) => plan.reeds.some((ring) => inside(p, [ring]));
  const flock = birds((p) => inside(p, pond.rings) && !reedy(p), pond);
  const jets = new T.Group();
  for (const site of plan.fountain) jets.add(fountain(site, pond.level, time));
  group.add(bank, beds, rocks, flock, jets);
  return Object.assign(group, {
    setWinter(on: boolean) {
      flock.visible = jets.visible = !on;
      // Dry reeds stand through the winter.
      beds.material.color.setRGB(
        ...((on ? dry : fresh) as [number, number, number]),
      );
    },
    setRange(range: number) {
      flock.visible = !land.snow.value && range < 300;
      rocks.visible = range < 900;
    },
  });
}
