import type { Post } from "./driving/obstacles";
import { trunkOf } from "./driving/posts.ts";
import * as T from "three";
import { Pictures } from "./pictures.ts";
import { motorway } from "./motorway.ts";
import { onForecourt, standsAsStation } from "./fuelPlan.ts";
import type { Point } from "./geo.ts";
import { pieces } from "./pieces.ts";
import { centreLines, linePaint, plainStreets, type StreetRecord } from "./plainStreets.ts";
import { unpacked } from "./unpacked.ts";

type Record_ = {
  xs: number[];
  zs: number[];
  heights: number[];
  near: number[];
  far: number[];
  /** Height, roof colour, then steps from one corner to the next, all in decimetres. */
  buildings: number[][];
  trees: number[];
  /** Lanes, width, then x, y, z and the height above the street of each point, in decimetres. */
  roads: number[][];
};
const inner = [2048, 1792];
const walls = [
  "#8a675a",
  "#7c5f54",
  "#957c6b",
  "#a08a72",
  "#6d544c",
  "#8f8a80",
  "#b3a68f",
  "#7a5f52",
].map((c) => new T.Color(c));
/** The cap of a parapet, paler than the roof. */
const metal = new T.Color(0.42, 0.42, 0.41);

/**
 * Terrain outside the district's own rectangle, with the height at any place on it. Its cells are
 * wide, so the first of them lean on the edge of the district step by step, or there would be a
 * ledge between the two.
 */
export function relief(
  { xs, zs, heights }: Pick<Record_, "xs" | "zs" | "heights">,
  /** The height of the ground where it is known in detail. */
  own: (x: number, z: number) => number | undefined,
) {
  const w = xs.length;
  const cell = (list: number[], v: number) => {
    let a = 0,
      b = list.length - 2;
    while (a < b) {
      const m = (a + b + 1) >> 1;
      if (list[m] <= v) a = m;
      else b = m - 1;
    }
    return a;
  };
  /** The height as the wide cells have it, each two triangles. */
  function wide(x: number, z: number) {
    const i = cell(xs, x),
      j = cell(zs, z);
    const u = T.MathUtils.clamp((x - xs[i]) / (xs[i + 1] - xs[i]), 0, 1),
      v = T.MathUtils.clamp((z - zs[j]) / (zs[j + 1] - zs[j]), 0, 1);
    const at = (a: number, b: number) => heights[b * w + a] / 10;
    return u + v <= 1
      ? at(i, j) * (1 - u - v) + at(i + 1, j) * u + at(i, j + 1) * v
      : at(i + 1, j + 1) * (u + v - 1) + at(i + 1, j) * (1 - v) + at(i, j + 1) * (1 - u);
  }
  // The lines of the grid around the rectangle.
  const beside = [xs, zs].map((list, k) => [
    list.findLast((v) => v < -inner[k])!,
    list.find((v) => v > inner[k])!,
  ]);
  function height(x: number, z: number) {
    const p = [x, z];
    for (const k of [0, 1]) {
      const [low, high] = beside[k];
      if (Math.abs(p[k]) < inner[k] || p[k] < low || p[k] > high) continue;
      if (Math.abs(p[1 - k]) > inner[1 - k]) break;
      const edge = Math.sign(p[k]) * inner[k],
        line = p[k] < 0 ? low : high;
      const on = (v: number): Point => (k ? [x, v] : [v, z]);
      const t = (p[k] - edge) / (line - edge);
      return (own(...on(edge)) ?? wide(...on(edge))) * (1 - t) + wide(...on(line)) * t;
    }
    return wide(x, z);
  }
  const position: number[] = [],
    index: number[] = [];
  zs.forEach((z, j) => xs.forEach((x, i) => position.push(x, heights[j * w + i] / 10, z)));
  /** Lays a grid over a part of the ground. */
  function lay(along: number[], down: number[]) {
    const from = position.length / 3,
      n = along.length;
    for (const z of down) for (const x of along) position.push(x, height(x, z), z);
    for (let j = 0; j + 1 < down.length; j++)
      for (let i = 0; i + 1 < n; i++) {
        const a = from + j * n + i;
        index.push(a, a + n, a + 1, a + n, a + n + 1, a + 1);
      }
  }
  const every = (from: number, to: number, step: number) => {
    const n = Math.round((to - from) / step);
    return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
  };
  const sides = beside.map(([low, high], k) => [
    every(low, -inner[k], 32),
    every(inner[k], high, 32),
  ]);
  for (const xs of sides[0]) lay(xs, every(-inner[1], inner[1], 8));
  for (const zs of sides[1]) lay(every(-inner[0], inner[0], 8), zs);
  const [[west, east], [north, south]] = beside;
  for (let j = 0; j + 1 < zs.length; j++)
    for (let i = 0; i + 1 < w; i++) {
      const x = (xs[i] + xs[i + 1]) / 2,
        z = (zs[j] + zs[j + 1]) / 2;
      const across = Math.abs(x) < inner[0],
        down = Math.abs(z) < inner[1];
      if ((across && z > north && z < south) || (down && x > west && x < east)) continue;
      const a = j * w + i;
      index.push(a, a + w, a + 1, a + w, a + w + 1, a + 1);
    }
  const shape = new T.BufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  // `height` stays as long as the page, and would keep these lists with it.
  position.length = index.length = 0;
  return { shape, height };
}

/** The corners of a building, whose record holds steps in decimetres. */
function corners([, , ...steps]: number[]) {
  const ring: Point[] = [];
  let x = 0,
    z = 0;
  for (let i = 0; i < steps.length; i += 2)
    ring.push([(x += steps[i]) / 10, (z += steps[i + 1]) / 10]);
  return ring;
}

type Standing = { rings: Point[][] };
/** Finds the buildings beyond the district around a place. The same one is always the same object. */
export function standingBeyond() {
  const cell = 64;
  const squares = new Map<string, (Standing | number[])[]>(),
    known = new Map<number[], Standing>();
  return {
    add(row: number[]) {
      const ring = corners(row);
      const [xs, zs] = [0, 1].map((k) => ring.map((p) => Math.floor(p[k] / cell)));
      for (let i = Math.min(...xs); i <= Math.max(...xs); i++)
        for (let j = Math.min(...zs); j <= Math.max(...zs); j++) {
          const at = squares.get(i + " " + j);
          if (at) at.push(row);
          else squares.set(i + " " + j, [row]);
        }
    },
    /** Those that may cover a point. */
    near(x: number, z: number) {
      const at = squares.get(Math.floor(x / cell) + " " + Math.floor(z / cell));
      if (!at) return [];
      at.forEach((row, i) => {
        if (!Array.isArray(row)) return;
        if (!known.has(row)) known.set(row, { rings: [corners(row)] });
        at[i] = known.get(row)!;
      });
      return at as Standing[];
    },
  };
}

// Roofs this close to the district have a parapet, in metres from its rectangle of streets.
const seenFromInside = 700;
/** The ring moved inwards by `d`, or nothing where a corner would fold over. */
export function inset(ring: T.Vector2[], d: number) {
  const n = ring.length;
  const turn = T.ShapeUtils.area(ring) > 0 ? 1 : -1;
  const result = ring.map((p, i) => {
    const a = p
        .clone()
        .sub(ring[(i + n - 1) % n])
        .normalize(),
      b = ring[(i + 1) % n].clone().sub(p).normalize();
    const way = new T.Vector2(-a.y - b.y, a.x + b.x).multiplyScalar(turn);
    const long = way.lengthSq() / 2;
    return long < 0.3 ? null : p.clone().addScaledVector(way, d / long);
  });
  if (result.some((p) => !p)) return;
  const inner = result as T.Vector2[];
  const folded = inner.some((p, i) => {
    const q = inner[(i + 1) % n];
    return (
      q
        .clone()
        .sub(p)
        .dot(ring[(i + 1) % n].clone().sub(ring[i])) <= 0
    );
  });
  return folded ? undefined : inner;
}

/**
 * Walls and roofs of many buildings in one shape. Faces find their own direction while drawing.
 * Also the width of the part each triangle belongs to, and whether it only shows from above.
 */
/** The longest wall and the tallest building that `masses` can tell the paint about, in metres. */
const longest = 400;
export function masses(
  rows: number[][],
  height: (x: number, z: number) => number,
) {
  const position: number[] = [],
    roof: number[] = [],
    wall: number[] = [],
    rise: number[] = [],
    index: number[] = [],
    widths: number[] = [],
    skyward: boolean[] = [];
  const c = new T.Color();
  /** A corner's colours, the length of the wall that starts there and its height above ground. */
  const paint = (over: T.Color, tone: T.Color, run: number, tall: number, up: number) => {
    roof.push(over.r, over.g, over.b, Math.min(1, run / longest));
    wall.push(tone.r, tone.g, tone.b, Math.min(1, tall / longest));
    rise.push(up);
  };
  const known = (width: number, above: boolean) => {
    while (widths.length < index.length / 3) {
      widths.push(width);
      skyward.push(above);
    }
  };
  for (const row of rows) {
    const [tall, color] = row;
    const ring = corners(row).map((p) => new T.Vector2(...p));
    const ground = Math.min(...ring.map((p) => height(p.x, p.y)));
    const start = position.length / 3;
    c.setHex(color);
    const tone =
      tall > 280 ? walls[5 + (rows.length % 2)] : walls[(color ^ tall) & 7];
    ring.forEach((p, i) => {
      const run = p.distanceTo(ring[(i + 1) % ring.length]);
      for (const up of [-1.5, tall / 10]) {
        position.push(p.x, ground + up, p.y);
        paint(c, tone, run, tall / 10, up);
      }
    });
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const a = start + 2 * i,
        b = start + 2 * ((i + 1) % n);
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
    known(Infinity, false);
    const { x: cx, y: cz } = ring[0];
    const beside =
      Math.abs(cx) < 1700 + seenFromInside &&
      Math.abs(cz) < 1500 + seenFromInside;
    const inner = beside ? inset(ring, 0.35) : undefined;
    let lid = start + 1;
    if (inner) {
      lid = position.length / 3 + 1;
      for (const p of inner)
        for (const down of [0, 0.5]) {
          position.push(p.x, ground + tall / 10 - down, p.y);
          paint(down ? c : metal, tone, 0, tall / 10, -1);
        }
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const [a, b] = [start + 2 * i + 1, start + 2 * j + 1];
        const [p, q] = [lid - 1 + 2 * i, lid - 1 + 2 * j];
        index.push(a, p, b, p, q, b);
        known(0.35, true);
        // Behind the cap, as dark as the roof beside it.
        index.push(p, p + 1, q, p + 1, q + 1, q);
        known(0.25, true);
      }
    }
    for (const [p, q, r] of T.ShapeUtils.triangulateShape(inner ?? ring, []))
      index.push(lid + 2 * p, lid + 2 * q, lid + 2 * r);
    known(Infinity, true);
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  const shares = (of: number[]) =>
    new T.BufferAttribute(Uint16Array.from(of, (v) => Math.round(v * 65535)), 4, true);
  shape.setAttribute("roof", shares(roof));
  shape.setAttribute("wall", shares(wall));
  shape.setAttribute("rise", new T.Float32BufferAttribute(rise, 1));
  // The light finds each face's own direction; shadows only need to be lifted off the roofs.
  const up = new Int8Array((position.length / 3) * 4);
  for (let i = 1; i < up.length; i += 4) up[i] = 127;
  shape.setAttribute("normal", new T.BufferAttribute(up, 4, true));
  shape.setIndex(index);
  return { shape, widths, skyward };
}

function facadeMaterial(snow: { value: number }) {
  const material = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    flatShading: true,
  });
  material.onBeforeCompile = (shader, render) => {
    shader.uniforms.snow = snow;
    // Without this a triangle speaks for its last corner, where the next wall starts.
    const starts = render.getContext().getExtension("WEBGL_provoking_vertex");
    shader.vertexShader =
      `attribute vec4 roof, wall;
attribute float rise;
varying vec3 roofTone, spot;
varying float up;
flat varying vec3 wallTone, anchor, bays;
flat varying vec2 storeys;
` +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        roofTone=roof.rgb; wallTone=wall.rgb; up=rise; spot=anchor=position;
        // Each building has its own rhythm of windows, spread evenly over each wall.
        float own=fract(dot(wall.rgb,vec3(37.1,91.7,17.3))+dot(roof.rgb,vec3(53.,29.,71.)));
        float run=roof.a*${longest}.-.9, tall=wall.a*${longest}.-1.1;
        float wide=2.4+1.4*own;
        bays=${starts ? "vec3(run/max(1.,floor(run/wide)),run<1.6?0.:max(1.,floor(run/wide)),own)" : "vec3(wide,1e4,own)"};
        float count=max(1.,floor(tall/3.+.4));
        storeys=vec2(tall/count,tall<1.6?0.:count);`,
      );
    shader.fragmentShader =
      `uniform float snow;
varying vec3 roofTone, spot;
varying float up;
flat varying vec3 wallTone, anchor, bays;
flat varying vec2 storeys;
vec3 seenIn=vec3(0.);
// The share of a pixel, as wide as \`px\`, that lies within \`reach\` of the middle.
vec2 within( vec2 p, vec2 reach, vec2 px ) { return clamp( ( min( p + px * .5, reach ) - max( p - px * .5, -reach ) ) / px, 0., 1. ); }
float box( vec2 p, vec2 reach, vec2 px ) { vec2 w = within( p, reach, px ); return w.x * w.y; }
float dot2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float patchy( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3. - 2. * f );
  return mix( mix( dot2( i ), dot2( i + vec2( 1., 0. ) ), f.x ), mix( dot2( i + vec2( 0., 1. ) ), dot2( i + 1. ), f.x ), f.y );
}
` +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
        vec3 face=normalize(cross(dFdx(spot),dFdy(spot)));
        float px=length(fwidth(spot));
        float near=1.-smoothstep(.15,1.2,px);
        if(abs(face.y)>.5) {
          // Sheets of membrane, their seams and what the rain leaves on them.
          vec2 p=spot.xz*mat2(.87,.49,-.49,.87);
          float worn=patchy(p*.13)*.6+patchy(p*.41)*.4;
          float seam=smoothstep(.06+px,.0,abs(fract(p.x/2.)-.5)*2.);
          vec3 flat_=mix(vec3(dot(roofTone,vec3(.3,.6,.1))),roofTone,.45)*vec3(.95,.98,1.04)*(.78+.36*worn)*(1.-.14*seam*near);
          diffuseColor.rgb=mix(flat_,vec3(.74,.79,.85),snow*.93);
        } else if(up<-.99) diffuseColor.rgb=roofTone*.7;
        else {
          // From the wall's own corner, because places in the city are too large to tell millimetres.
          vec2 run=spot.xz-anchor.xz;
          float along=length(run);
          vec2 dir=run/max(along,1e-3);
          vec2 at_=vec2(along-.45,up-.6);
          vec2 size=vec2(bays.x,storeys.x);
          vec2 px=max(fwidth(at_),1e-4);
          vec2 cell=floor(at_/size);
          vec2 p=at_-(cell+.5)*size;
          float kept=step(0.,cell.x)*step(cell.x+.5,bays.y)*step(0.,cell.y)*step(cell.y+.5,storeys.y);
          vec2 half_=vec2(bays.z>.55?min(.95,size.x*.32):.5,min(.8,size.y*.29));
          // The glass lies deeper than the wall, so the eye sees one cheek of the opening.
          vec3 sight=spot-cameraPosition;
          vec2 q=p+.13*vec2(dot(sight.xz,dir),sight.y)/max(abs(dot(sight.xz,vec2(-dir.y,dir.x))),.05*length(sight));
          float open_=box(p,half_,px);
          float deep=box(q,half_,px);
          float sash=box(q,half_-.07,px)*(1.-within(q-vec2(0.,.05),vec2(.03),px).y);
          if(bays.z>.55) sash*=1.-within(q,vec2(.03),px).x;
          float surround=box(p,half_+.07,px);
          float lintel=box(p-vec2(0.,half_.y+.11),vec2(half_.x+.2,.11),px);
          float sill=box(p+vec2(0.,half_.y+.05),vec2(half_.x+.14,.05),px);
          float shade=box(p+vec2(0.,half_.y+.14),vec2(half_.x+.14,.04),px);
          float dice=fract(sin(dot(cell,vec2(12.99,78.23))+bays.z*40.)*4375.85);
          vec3 glass=mix(vec3(.035,.045,.055),vec3(.13,.16,.19),smoothstep(-1.,1.,q.y));
          // Some have a blind, pulled down as far as someone liked.
          glass=mix(glass,vec3(.34,.33,.3),step(.6,dice)*smoothstep(-px.y,px.y,q.y-half_.y*(3.-4.*dice)));
          if(nightNow.y>0.) {
            // Seen from outside the zone, a home is two windows of a storey.
            vec4 home=homeLight(vec2(floor(cell.x*.5)+floor(bays.z*997.),cell.y+floor(anchor.x)),cell.x);
            vec3 lit=(home.rgb*mix(.55,.3,step(.2,glass.r))+home.a*screenBlue*.16)*kept;
            float blur=smoothstep(.5,1.1,max(px.x/size.x,px.y/size.y));
            seenIn=mix(lit*sash*deep*open_,vec3(1.,.62,.32)*.018*nightNow.y,blur);
          }
          float tone=.88+.24*patchy(vec2(along*.4+bays.z*50.,up*.7))+.06*near*(patchy(vec2(along*3.,up*9.))-.5);
          vec3 stone=vec3(.5,.48,.44);
          vec3 front=wallTone*tone*(1.-.35*shade);
          front=mix(front,stone,.8*max(max(lintel,sill),surround));
          vec3 cheek=mix(stone*.55,stone*.3,step(half_.y,q.y));
          vec3 inside_=mix(cheek,mix(vec3(.45,.45,.43),glass,sash),deep);
          // Windows smaller than a pixel leave only their share of the colour.
          vec2 share=half_*2./size;
          float far_=smoothstep(.5,1.1,max(px.x/size.x,px.y/size.y));
          vec3 plain=mix(wallTone*tone,vec3(.13,.14,.15),share.x*share.y);
          diffuseColor.rgb=mix(wallTone*tone,mix(mix(front,inside_,open_),plain,far_),kept);
          // Rain and splashes darken the foot of a wall.
          diffuseColor.rgb*=.72+.28*smoothstep(-.2,1.1,up);
        }`,
      )
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=seenIn;");
  };
  return material;
}

function groundMaterial(
  near: T.Texture,
  far: T.Texture,
  water: T.Texture,
  { near: n, far: f }: Record_,
  snow: { value: number },
) {
  const material = new T.MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      nearPhoto: { value: near },
      farPhoto: { value: far },
      waterMask: { value: water },
      nearBox: { value: new T.Vector4(...n) },
      farBox: { value: new T.Vector4(...f) },
      snow,
    });
    shader.vertexShader =
      "varying vec2 place;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nplace=position.xz;",
      );
    shader.fragmentShader =
      `uniform sampler2D nearPhoto, farPhoto, waterMask;
       uniform vec4 nearBox, farBox;
       uniform float snow;
       varying vec2 place;\n` +
      shader.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
        vec2 a=(place-nearBox.xy)/(nearBox.zw-nearBox.xy);
        vec2 b=(place-farBox.xy)/(farBox.zw-farBox.xy);
        vec2 rim=min(a,1.-a)*20.;
        vec3 tone=mix(texture2D(farPhoto,vec2(b.x,1.-b.y)).rgb,texture2D(nearPhoto,vec2(a.x,1.-a.y)).rgb,clamp(min(rim.x,rim.y),0.,1.));
        diffuseColor.rgb=mix(tone,mix(vec3(.62,.67,.73),tone,.3),snow*.9);
        float wet=smoothstep(.35,.65,texture2D(waterMask,vec2(b.x,1.-b.y)).r);
        diffuseColor.rgb*=1.-wet;`,
        )
        // Water is dark from above and takes the colour of the sky near the horizon.
        .replace(
          "#include <opaque_fragment>",
          `vec3 eye=normalize(vViewPosition);
          float grazing=pow(1.-abs(dot(eye,normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz))),4.);
          float ripple=.92+.08*sin(place.x*.021+3.*sin(place.y*.013))*sin(place.y*.027+2.*sin(place.x*.017));
          outgoingLight+=wet*dayNow.rgb*mix(vec3(.045,.075,.085),mix(vec3(.5,.62,.74),vec3(.75,.78,.82),snow),grazing)*ripple;
          #include <opaque_fragment>`,
        );
  };
  return material;
}

/** Shapes that everyone knows on the horizon: the Olympic tower, the Oratory's dome and the cross on the mountain. */
function horizonMarks(height: (x: number, z: number) => number) {
  const group = new T.Group();
  const concrete = new T.MeshLambertMaterial({
    color: "#b9b6ac",
    side: T.DoubleSide,
  });
  const at = (x: number, z: number, o: T.Object3D) => {
    o.position.set(x, height(x, z), z);
    group.add(o);
  };
  const stadium = new T.Group();
  const bowl = new T.Mesh(
    new T.SphereGeometry(1, 48, 12, 0, 6.2832, 0, 1.5708),
    concrete,
  );
  bowl.scale.set(150, 46, 122);
  // The tower leans over the bowl at 45 degrees, 165 m high.
  const spine = new T.CatmullRomCurve3(
    [
      [0, 0, -190],
      [0, 62, -168],
      [0, 122, -118],
      [0, 165, -58],
    ].map((p) => new T.Vector3(...p)),
  );
  const mast = new T.TubeGeometry(spine, 24, 1, 10);
  const spots = mast.attributes.position;
  const middle = new T.Vector3(),
    p = new T.Vector3();
  for (let i = 0; i <= 24; i++) {
    spine.getPointAt(i / 24, middle);
    const wide = T.MathUtils.lerp(34, 11, i / 24);
    for (let j = 0; j <= 10; j++) {
      const k = i * 11 + j;
      p.fromBufferAttribute(spots, k).sub(middle);
      p.set(p.x * wide, p.y * 9, p.z * 9).add(middle);
      spots.setXYZ(k, p.x, p.y, p.z);
    }
  }
  mast.computeVertexNormals();
  stadium.add(bowl, new T.Mesh(mast, concrete));
  stadium.rotation.y = 2.6;
  at(5472, -1455, stadium);
  const oratory = new T.Group();
  const copper = new T.MeshLambertMaterial({ color: "#6f8f7c" });
  const stone = new T.MeshLambertMaterial({ color: "#a39e93" });
  const nave = new T.Mesh(new T.BoxGeometry(64, 52, 88), stone);
  nave.position.y = 26;
  const drum = new T.Mesh(new T.CylinderGeometry(20, 20, 20, 32), stone);
  drum.position.y = 62;
  const dome = new T.Mesh(
    new T.SphereGeometry(20, 32, 16, 0, 6.2832, 0, 1.5708),
    copper,
  );
  dome.position.y = 72;
  dome.scale.y = 1.28;
  const lantern = new T.Mesh(new T.CylinderGeometry(2.4, 3, 12, 12), copper);
  lantern.position.y = 102;
  oratory.add(nave, drum, dome, lantern);
  at(379, 5875, oratory);
  const iron = new T.MeshLambertMaterial({ color: "#8b8f92" });
  const cross = new T.Group();
  const post = new T.Mesh(new T.BoxGeometry(2.2, 31, 2.2), iron);
  post.position.y = 15.5;
  const arm = new T.Mesh(new T.BoxGeometry(11, 2.2, 2.2), iron);
  arm.position.y = 23;
  cross.add(post, arm);
  at(2686, 4033, cross);
  return group;
}

/** Everything seen beyond the district, loaded after the first view. */
export async function around(
  /** The folder of the files. */
  base: string,
  phone: boolean,
  snow: { value: number },
  signal: AbortSignal,
  /** The height of the ground where it is known in detail. */
  own: (x: number, z: number) => number | undefined,
  crown?: (spots: number[][]) => T.Object3D,
) {
  const suffix = phone ? "-phone" : "";
  const picture = async (name: string) => {
    const map = await new Pictures().loadAsync(
      `${base}/around/${name}${suffix}.webp`,
    );
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  };
  const [file, streetFile, near, far, water] = await Promise.all([
    fetch(base + "/around/around.bin", { signal }),
    fetch(base + "/around/streets.bin", { signal }),
    picture("near"),
    picture("far"),
    new Pictures().loadAsync(base + "/around/water.webp"),
  ]);
  const record: Record_ = await unpacked(file);
  const drawn: StreetRecord = await unpacked(streetFile);
  signal.throwIfAborted();
  const group = new T.Group();
  const { shape, height } = relief(record, own);
  const level = (x: number, z: number) =>
    (Math.abs(x) <= inner[0] && Math.abs(z) <= inner[1] ? own(x, z) : undefined) ?? height(x, z);
  for (const ground of pieces(
    shape,
    groundMaterial(near, far, water, record, snow),
    { cell: 2400, size: () => Infinity },
  )) {
    ground.receiveShadow = true;
    group.add(ground);
  }
  const material = facadeMaterial(snow);
  // Someone may go out as far as the low buildings are drawn.
  const reach: Point = phone ? [2190, 1990] : [2750, 2500];
  const streets = plainStreets(drawn, reach);
  const lines = pieces(centreLines(streets.lines, level), linePaint(snow), {
    cell: 600,
    size: () => 0.4,
  });
  for (const line of lines) {
    line.receiveShadow = true;
    line.renderOrder = 3;
    group.add(line);
  }
  const standing = standingBeyond();
  const blocks = new Map<string, number[][]>();
  for (const row of record.buildings) {
    const x = row[2] / 10,
      z = row[3] / 10;
    const away = Math.hypot(
      Math.max(0, Math.abs(x) - 1700),
      Math.max(0, Math.abs(z) - 1500),
    );
    if (phone && row[0] < 240 && away > 500) continue;
    // A fuel station has its own drawing.
    if (standsAsStation(corners(row))) continue;
    const key = `${Math.floor(x / 1200)} ${Math.floor(z / 1200)}`;
    blocks.set(key, [...(blocks.get(key) ?? []), row]);
  }
  for (const rows of blocks.values()) {
    for (const row of rows)
      if (Math.abs(row[2]) < reach[0] * 10 + 900 && Math.abs(row[3]) < reach[1] * 10 + 900)
        standing.add(row);
    const { shape, widths, skyward } = masses(rows, height);
    for (const mesh of pieces(shape, material, {
      cell: 600,
      size: (t) => widths[t],
      skyward: (t) => skyward[t],
    })) {
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    // Leaves the page free to answer between blocks.
    await new Promise((done) => setTimeout(done));
    signal.throwIfAborted();
  }
  // Place and height of each drawn tree.
  let trunks = new Float32Array();
  if (crown) {
    const spots: number[][] = [];
    let [x, z, tall] = [0, 0, 0];
    for (let i = 0; i < record.trees.length; i += 3) {
      x += record.trees[i];
      z += record.trees[i + 1];
      tall += record.trees[i + 2];
      if ((phone && i % 9) || onForecourt(x, z)) continue;
      spots.push([x, height(x, z), z, tall / 10]);
    }
    trunks = Float32Array.from(spots.flatMap(([x, , z, tall]) => [x, z, tall]));
    group.add(crown(spots));
  }
  const viaduct = motorway(record.roads);
  group.add(horizonMarks(height), viaduct);
  return Object.assign(group, {
    /** The trees and the columns of the motorway in a square of so many metres, as a car meets them. */
    posts(i: number, j: number, size: number): Post[] {
      const found: Post[] = [];
      const holds = (x: number, z: number) => Math.floor(x / size) === i && Math.floor(z / size) === j;
      for (let k = 0; k < trunks.length; k += 3)
        if (trunks[k + 2] > 1.5 && holds(trunks[k], trunks[k + 1])) found.push([trunks[k], trunks[k + 1], trunkOf(trunks[k + 2])]);
      for (const [x, z] of viaduct.feet) if (holds(x, z)) found.push([x, z, 0.62]);
      return found;
    }, ground: height, near: standing.near, reach, streets, level });
}
export type CityBeyond = Awaited<ReturnType<typeof around>>;
