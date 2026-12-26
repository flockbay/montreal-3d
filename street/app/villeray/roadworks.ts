import * as T from "three";
import { standsOut, type Step } from "./folds.ts";
import { subdivide, type Vertex } from "./slabs";
import { axisPoint, lanesOf, lengthOf, passes } from "./axes";
import type { Point } from "./geo";
import { laneWear } from "./lanes";
import { pavementSymbols, symbolCells } from "./cycleSigns";
import { addSheen, sheenGlsl, type pavingScans } from "../paving";
import { breath } from "./breath.ts";
import type { Chore, Chores } from "./chores.ts";
import { pieces } from "./pieces.ts";
import { Column } from "./roofs.ts";

/** What the last number of a stroke says. From "sharrow" on, all but the lines are symbols. */
const paints = [
  "white",
  "yellow",
  "sharrow",
  "blue",
  "green",
  "surface",
  "bicycle",
  "diamond",
  "arrow",
  "turn",
  "path",
  "ground",
] as const;
/** x and z of both ends, width and paint; a symbol has a place, a heading, a length and a width. */
type Stroke = [number, number, number, number, number, number];
export type Surface = {
  paint: Stroke[];
  drains: [x: number, z: number, heading: number][];
  holes: [x: number, z: number][];
  /** 1 asphalt or 0 concrete, wear from 0 to 3, planted, outline. */
  alleys: [number, number, number, Point[]][];
  /**
   * Axis, width to the right and left kerb, clear part, arterial, direction. Beside cycle
   * lanes also the middles of the traffic lanes, and the width kept clear of snow for
   * bicycles from the right and left kerb.
   */
  axes: [
    Point[],
    number,
    number,
    number | null,
    number | null,
    number,
    number,
    number[]?,
    [number, number]?,
  ][];
  lots: Point[][];
  /** Outlines of kerbed islands with their planted holes, and of false gaps in the road. */
  islands: Point[][][];
  gaps: Point[][][];
  /** Numbers of the sidewalks of the district that nobody walks along: on islands, and mere kerbs. */
  unwalked: number[];
  /** Painted crosswalks from pavement to pavement, with halts on the islands between. */
  crosswalks: Point[][];
};

const kinds = {
  white: 0,
  yellow: 1,
  sharrow: 2,
  tar: 3,
  patch: 4,
  wear: 5,
  hole: 6,
  drain: 7,
  concrete: 8,
  asphalt: 9,
  verge: 10,
  stain: 11,
  crack: 12,
  blue: 13,
  green: 14,
  surface: 15,
  bicycle: 16,
  diamond: 17,
  arrow: 18,
  turn: 19,
  ground: 20,
};
type Kind = keyof typeof kinds;
/** How much each kind stands out from the asphalt, next to its width. */
const contrast: Partial<Record<Kind, number>> = {
  white: 3,
  yellow: 3,
  bicycle: 3,
  patch: 0.6,
  wear: 0.5,
  stain: 0.3,
  hole: 0.6,
  drain: 0.6,
  concrete: Infinity,
  asphalt: Infinity,
};
// From this many metres on, bands take the shortest way over dips this deep.
const relaxed = 120,
  dip = 0.08;
// A band is cut into parts of about this length, each drawn as a whole.
const stretch = 60;

function random(seed: number) {
  let s = Math.floor(seed * 7919) >>> 0 || 1;
  return () => {
    s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9;
    s ^= s >>> 13;
    return (s >>> 0) / 4294967296;
  };
}

const half = T.DataUtils.toHalfFloat;
class Marks {
  positions = new Column(Float32Array);
  /** How far along the mark each point lies, and its length. */
  marks = new Column(Float32Array);
  /** Kind, place across, seed and width, as half floats. */
  traits = new Column(Uint16Array);
  indices = new Column(Uint32Array);
  /** The same marks with fewer steps over the ground. */
  coarse = new Column(Uint32Array);
  // The mark each triangle belongs to, and whether others cover it.
  parts: { width: number; place: Point; under: boolean }[] = [];
  coarseParts: Marks["parts"] = [];
  constructor(
    private ground: (x: number, z: number) => number,
    private lift: number,
    // Marks near the viewer are never seen from afar.
    private far = false,
  ) {}
  point(
    x: number,
    z: number,
    kind: Kind,
    u: number,
    v: number,
    seed: number,
    l: number,
    w: number,
  ) {
    this.positions.add(x, this.ground(x, z) + this.lift, z);
    this.marks.add(u, l);
    this.traits.add(half(kinds[kind]), half(v), half(seed), half(w));
    return this.positions.length / 3 - 1;
  }
  /** Raises a step of a band to where no fold of the ground stands out of it. */
  private raise(a: number, b: number) {
    const p = this.positions.data;
    const corners = [a, a + 1, b, b + 1].map((i) => 3 * i);
    const rise = standsOut(corners.map((c) => [p[c], p[c + 1] - this.lift, p[c + 2]]) as Step, this.ground);
    if (rise > 0.001) for (const c of corners) p[c + 1] += rise;
  }
  /** Tells of the last triangles which mark they belong to. */
  private tell(width: number, kind: Kind, x: number, z: number, under: boolean) {
    const part = {
      width: width * (contrast[kind] ?? 1),
      place: [x, z] as Point,
      under,
    };
    while (this.parts.length < this.indices.length / 3) this.parts.push(part);
    while (this.coarseParts.length < this.coarse.length / 3)
      this.coarseParts.push(part);
  }
  /**
   * Joins the steps of a band, given as its pairs of points, wherever the ground and the band
   * bend less than so many metres. Tells how far the ground stands out above each part.
   */
  private *joined(pairs: number[], dip: number, sway: number) {
    const p = this.positions.data,
      u = (i: number) => this.marks.data[2 * i];
    let from = 0;
    while (from < pairs.length - 1) {
      let to = from + 1,
        rise = 0;
      for (let next = to + 1; next < pairs.length; next++) {
        let low = 0,
          high = 0,
          bent = false;
        for (let k = from + 1; k < next && !bent; k++)
          for (let side = 0; side < 2; side++) {
            const i = pairs[from] + side,
              j = pairs[next] + side,
              m = pairs[k] + side;
            const t = (u(m) - u(i)) / (u(j) - u(i));
            const off = (n: number) =>
              p[3 * m + n] - p[3 * i + n] * (1 - t) - p[3 * j + n] * t;
            const y = off(1);
            low = Math.min(low, y);
            high = Math.max(high, y);
            bent ||= off(0) ** 2 + off(2) ** 2 > sway ** 2;
          }
        if (bent || high - low > dip) break;
        to = next;
        rise = high;
      }
      yield [pairs[from], pairs[to], rise];
      from = to;
    }
  }
  /** The band as seen from near and from afar. */
  private draw(pairs: number[]) {
    const quad = (list: Column<Uint32Array>, a: number, b: number) => {
      list.add(a, b + 1, a + 1);
      list.add(a, b, b + 1);
    };
    if (!this.far) {
      for (let i = 1; i < pairs.length; i++) quad(this.indices, pairs[i - 1], pairs[i]);
      return;
    }
    for (const [a, b] of this.joined(pairs, 0.005, 0.01)) quad(this.indices, a, b);
    for (const [a, b, rise] of this.joined(pairs, dip, 0.05)) {
      if (rise < 0.01) {
        quad(this.coarse, a, b);
        continue;
      }
      // It never passes below the ground.
      const { positions: p, marks, traits } = this,
        first = p.length / 3;
      for (const i of [a, a + 1, b, b + 1]) {
        p.add(p.data[3 * i], p.data[3 * i + 1] + rise, p.data[3 * i + 2]);
        marks.add(marks.data[2 * i], marks.data[2 * i + 1]);
        const [kind, v, seed, w] = traits.data.subarray(4 * i, 4 * i + 4);
        traits.add(kind, v, seed, w);
      }
      quad(this.coarse, first, first + 2);
    }
  }
  /** A band that follows points. u runs along it in metres, v from -1 to 1 across. */
  band(
    path: Point[],
    width: number | ((t: number) => number),
    kind: Kind,
    seed: number,
    step = 2.5,
    under = false,
  ) {
    let total = 0;
    let pairs: number[] = [];
    const wide = typeof width === "number" ? width : width(0.5);
    const finish = () => {
      if (pairs.length < 2) return;
      const x = this.positions.data[3 * pairs[0]],
        z = this.positions.data[3 * pairs[0] + 2];
      this.draw(pairs);
      this.tell(wide, kind, x, z, under);
      pairs = [pairs[pairs.length - 1]];
    };
    const lengths = path.map((p, i) => {
      if (i) total += Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]);
      return total;
    });
    let before = -1;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i],
        l = lengths[i] - lengths[i - 1];
      if (l < 1e-3) continue;
      const n = Math.max(1, Math.ceil(l / step));
      for (let k = before < 0 ? 0 : 1; k <= n; k++) {
        const t = k / n;
        // Corners are mitred between the two directions that meet there.
        const c = k === n && i + 1 < path.length ? path[i + 1] : b;
        const o = k === 0 && i > 1 ? path[i - 2] : a;
        const dx = c[0] - o[0],
          dz = c[1] - o[1],
          d = Math.hypot(dx, dz) || 1;
        const x = a[0] + (b[0] - a[0]) * t,
          z = a[1] + (b[1] - a[1]) * t,
          u = lengths[i - 1] + l * t;
        const w = (typeof width === "number" ? width : width(u / total)) / 2;
        const at = this.point(
          x - (dz / d) * w,
          z + (dx / d) * w,
          kind,
          u,
          1,
          seed,
          total,
          w * 2,
        );
        this.point(
          x + (dz / d) * w,
          z - (dx / d) * w,
          kind,
          u,
          -1,
          seed,
          total,
          w * 2,
        );
        if (pairs.length) this.raise(pairs[pairs.length - 1], at);
        before = at;
        pairs.push(at);
        if (u - this.marks.data[2 * pairs[0]] > stretch) finish();
      }
    }
    finish();
  }
  /** A flat cover, turned to a heading. */
  square(
    x: number,
    z: number,
    heading: number,
    l: number,
    w: number,
    kind: Kind,
    seed: number,
  ) {
    const c = Math.cos(heading),
      s = -Math.sin(heading);
    const [a, b, d, e] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([u, v]) =>
      this.point(
        x + (c * u * l - s * v * w) / 2,
        z + (s * u * l + c * v * w) / 2,
        kind,
        u,
        v,
        seed,
        l,
        w,
      ),
    );
    for (const list of [this.indices, this.coarse]) {
      list.add(a, d, b);
      list.add(a, e, d);
    }
    this.tell(Math.min(l, w), kind, x, z, false);
  }
  area(ring: Point[], kind: Kind, seed: number) {
    // Counted from nearby, in whole waves of the snow that lies on it.
    const across = (x: number, z: number) => z * dx - x * dz;
    const contour = ring.map((p) => new T.Vector2(...p));
    let long = 0,
      dx = 1,
      dz = 0;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length],
        l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l > long) [long, dx, dz] = [l, (q[0] - p[0]) / l, (q[1] - p[1]) / l];
    });
    const shift = 4 * Math.round(across(...ring[0]) / 4);
    for (const tri of T.ShapeUtils.triangulateShape(contour, []))
      subdivide(
        tri.map((i): Vertex => [ring[i][0], ring[i][1], 0, 0]),
        0,
        (part) => {
          const ids = part.map(([x, z]) =>
            this.point(
              x,
              z,
              kind,
              x * dx + z * dz,
              across(x, z) - shift,
              seed,
              1,
              1,
            ),
          );
          for (let i = 2; i < ids.length; i++) {
            const [a, b, c] = [part[0], part[i - 1], part[i]];
            const up =
              (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
            for (const list of [this.indices, this.coarse])
              if (up > 0) list.add(ids[0], ids[i - 1], ids[i]);
              else list.add(ids[0], ids[i], ids[i - 1]);
          }
          this.tell(1, kind, part[0][0], part[0][1], true);
        },
      );
  }
  /** Lets go of the points that no triangle uses. */
  private prune() {
    const count = this.positions.length / 3,
      to = new Uint32Array(count);
    const lists = [this.indices, this.coarse];
    for (const { data, length } of lists) for (let i = 0; i < length; i++) to[data[i]] = 1;
    let kept = 0;
    for (let i = 0; i < count; i++) {
      if (!to[i]) continue;
      for (const [{ data }, size] of [
        [this.positions, 3],
        [this.marks, 2],
        [this.traits, 4],
      ] as const)
        data.copyWithin(kept * size, i * size, (i + 1) * size);
      to[i] = kept++;
    }
    for (const { data, length } of lists)
      for (let i = 0; i < length; i++) data[i] = to[data[i]];
    this.positions.length = 3 * kept;
    this.marks.length = 2 * kept;
    this.traits.length = 4 * kept;
  }
  geometry() {
    if (this.far) this.prune();
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(this.positions.whole(), 3));
    g.setAttribute("mark", new T.BufferAttribute(this.marks.whole(), 2));
    g.setAttribute("trait", new T.Float16BufferAttribute(this.traits.whole(), 4));
    g.setIndex(new T.BufferAttribute(this.indices.whole(), 1));
    return g;
  }
  meshes(material: T.Material, cell: number) {
    const known = (parts: Marks["parts"]) => ({
      size: (t: number) => parts[t].width,
      place: (t: number) => parts[t].place,
      first: (t: number) => parts[t].under,
    });
    return pieces(this.geometry(), material, {
      cell,
      ...known(this.parts),
      afar: { from: relaxed, index: this.coarse.whole(), ...known(this.coarseParts) },
    });
  }
}

/** What is painted, patched and set into the pavement. */
export function roadworks(
  data: Surface,
  ground: (x: number, z: number) => number,
  parked: () => Iterable<[x: number, z: number, heading: number]>,
  snow: { value: number },
  scans: ReturnType<typeof pavingScans>,
  phone: boolean,
  work: Chores,
) {
  const group = new T.Group();
  const sign = new T.CanvasTexture(pavementSymbols());
  sign.anisotropy = 8;
  const showPaint = { value: 1 };
  function material() {
    const m = new T.MeshLambertMaterial({
      transparent: true,
      depthWrite: false,
      // Between its steps a mark is straight, and the ground may stand out by a centimetre.
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -40,
    });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, scans, {
        snow,
        sign: { value: sign },
        showPaint,
      });
      shader.vertexShader =
        "attribute vec2 mark; attribute vec4 trait; varying vec4 spot; varying vec2 size; varying vec2 street;\n" +
        shader.vertexShader
          .replace(
            "#include <beginnormal_vertex>",
            "vec3 objectNormal=vec3(0.,1.,0.);",
          )
          .replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\nspot=vec4(trait.x,mark.x,trait.yz); size=vec2(mark.y,trait.w); street=position.xz;",
          );
      shader.fragmentShader =
        `
        ${sheenGlsl}
        uniform sampler2D aggregate,fractured,castStone,sign;
        uniform float snow,showPaint;
        varying vec4 spot; varying vec2 size; varying vec2 street;
        float rough(sampler2D scan,vec2 p,float mean){ return textureSize(scan,0).x<2?0.:texture2D(scan,p).r-mean; }
        float blurred(sampler2D scan,vec2 p,float size,float mean){ return textureSize(scan,0).x<2?0.:textureLod(scan,p,size).r-mean; }
        float dice(vec2 p){ return fract(sin(dot(p,vec2(12.99,78.23)))*43758.55); }
        ` +
        shader.fragmentShader
          .replace("#include <opaque_fragment>", addSheen)
          .replace(
          "#include <map_fragment>",
          `
          int kind=int(spot.x+.5);
          vec2 at=spot.yz; float seed=spot.w;
          vec2 turned=mat2(.925,-.38,.38,.925)*street;
          float grain=rough(aggregate,turned*.26,.51),
                fine=rough(aggregate,turned*.9,.51),
                blotch=rough(castStone,street*.081,.49),
                broad=rough(aggregate,street*.031,.51);
          float soft=max(fwidth(street.x),fwidth(street.y));
          // Across the line of sight, a pixel is much narrower than along it.
          vec2 stepX=dFdx(street),stepY=dFdy(street);
          float across=sqrt(max(1e-8,abs(stepX.x*stepY.y-stepX.y*stepY.x)));
          vec3 c=vec3(.1); float a=1.;
          // Distance to the edge of a band, in metres.
          float edge=(1.-abs(at.y))*size.y*.5;
          float rim=smoothstep(0.,.012+soft,edge+grain*.02);
          if(kind<=2||kind>=13&&kind<20){
            c=kind==1?vec3(.56,.36,.055):kind==13?vec3(.055,.24,.4):kind==14?vec3(.06,.27,.12):kind==15?vec3(.15,.3,.085):vec3(.6,.6,.575);
            float fresh=.35+.65*fract(seed*7.7);
            // Paint survives between the stones and goes first where tyres roll.
            float worn=smoothstep(-.17,.1,grain+fine*.9+blotch*1.3+broad*1.1+fresh*.36-.2);
            // Rubber and dust dull it in places.
            c*=1.-.3*smoothstep(-.02,.12,broad*1.6-blotch*.5);
            a=rim*(.55*fresh+.25)*worn;
            float ends=min(at.x,size.x-at.x);
            a*=smoothstep(0.,.02+soft,ends+grain*.03);
            if(kind==13||kind==14) a=max(a,rim*(.45+.4*worn));
            if(kind==15) a=rim*(.3+.45*worn);
            vec2 cell=${Object.entries(symbolCells)
              .map(
                ([name, [x, w]]) =>
                  `kind==${kinds[name as Kind]}?vec2(${x.toFixed(3)},${w.toFixed(3)}):`,
              )
              .join("")}vec2(0.);
            if(cell.y>0.) a=texture2D(sign,vec2(cell.x+(.5+at.y*.5)*cell.y,.5+at.x*.5)).r*(.35+.65*worn)*.85;
            c*=.86+grain*1.1;
            a*=(1.-snow*smoothstep(-.12,.12,blotch+broad*2.)*.85)*showPaint;
          }else if(kind==3){
            float w=.5+.5*rough(castStone,vec2(at.x*.21,seed*9.),.49)*3.;
            a=smoothstep(0.,.35,1.-abs(at.y)-.35+w*.4+grain*.8)*.86;
            c=vec3(.028,.028,.031)*(1.+fine*2.);
            a*=1.-.5*snow; polish=.55*(1.-snow);
          }else if(kind==4){
            float tone=.6+.75*fract(seed*3.31);
            c=vec3(.121,.121,.123)*tone*(1.+grain*2.4+fine*1.5+blotch*.9+broad*1.6);
            c*=1.+max(-.12,rough(fractured,turned.yx*.64,.35))*1.2;
            polish=.3*(1.-snow);
            float along=min(at.x,size.x-at.x);
            float d=min(edge,along)+fine*.05+blotch*.12;
            a=smoothstep(0.,.02+soft,d)*.92;
            // The sealed joint around it.
            c=mix(vec3(.034),c,smoothstep(.03,.055+soft,d+fine*.03));
            a*=1.-.35*snow;
          }else if(kind==5){
            // Tyres smooth the stone in long streaks and leave rubber and oil on it.
            float streaks=rough(castStone,vec2(at.x*.017+seed*3.,at.y*.21+seed*5.),.49)+rough(aggregate,vec2(at.x*.031,at.y*.13+seed*7.),.51);
            a=pow(max(0.,1.-at.y*at.y),2.4)*(.25+.95*seed)*clamp(.9+broad*4.+blotch*1.5+streaks*3.2,.15,1.6);
            a*=smoothstep(0.,7.,min(at.x,size.x-at.x));
            c=vec3(.036,.036,.038)*(1.+grain*2.+fine); a=clamp(a,0.,.75); polish=.45*(1.-snow);
          }else if(kind==6){
            float r=length(at);
            float bump=step(.42,fract(at.x*4.5+.25))*step(.42,fract(at.y*4.5+.25));
            c=vec3(.085,.077,.07)*(1.+grain+.55*bump*(1.-smoothstep(.02,.08,soft))*step(r,.76));
            c=mix(c,vec3(.018),smoothstep(.03,.0,abs(r-.82))*.9);
            c=mix(c,vec3(.14,.137,.133)*(1.+fine),smoothstep(.98,1.,r));
            a=1.-smoothstep(.97,.985+soft,r);
            c=mix(c,vec3(.5,.54,.6),snow*.25);
          }else if(kind==7){
            float slot=step(.5,fract(at.x*3.5))*step(abs(at.y),.78)*step(abs(at.x),.86);
            c=mix(vec3(.105,.095,.085)*(1.+grain),vec3(.006),slot*(1.-smoothstep(.03,.14,soft)*.55));
            float square=max(abs(at.x),abs(at.y));
            a=1.-smoothstep(.985,1.,square);
          }else if(kind==8){
            // Poured slabs with saw cuts, darker and broken where the lane is old.
            float cut=abs(fract(at.x/4.6+.5)-.5)*4.6;
            float slab=dice(vec2(floor(at.x/4.6),seed));
            float joint=1.-smoothstep(.008,.022+soft,cut+fine*.02);
            float crack=smoothstep(.0,.12,rough(fractured,street.yx*vec2(.13,.17),.35))*(.2+seed);
            c=vec3(.395,.372,.335)*(.82+.3*slab)*(1.+rough(castStone,street*.4,.49)*1.1+grain*.7+broad*2.2);
            c*=1.-.62*joint*min(1.,.03/soft)-.55*crack;
          }else if(kind==9){
            float crack=rough(fractured,street.yx*vec2(.19,.23),.35);
            c=vec3(.152,.151,.149)*clamp(1.+grain*2.+blotch*.9+broad*3.+crack*(1.1+seed*2.),.3,1.8);
            c=mix(c,vec3(.061,.061,.061),step(.62,dice(floor(street/vec2(5.3,7.1))))*.35*smoothstep(-.1,.1,broad*3.+.05));
          }else if(kind==10){
            // Weeds and grit creep in from the yards.
            float reach=.5-.5*at.y;
            float weed=rough(aggregate,street*.33,.51)*2.2+rough(castStone,street*.7,.49)*2.+.42+seed*.35;
            a=smoothstep(.0,.25,weed-reach*1.05)*.95;
            float leaf=dice(floor(street*38.));
            c=mix(vec3(.17,.145,.105),mix(vec3(.075,.12,.03),vec3(.16,.2,.055),leaf),smoothstep(.12,.42,weed-reach*.8));
          }else if(kind==20){
            // Young grass over the earth of a planted island.
            float leaf=dice(floor(street*38.));
            c=mix(vec3(.15,.115,.08)*(1.+grain),mix(vec3(.05,.078,.026),vec3(.095,.125,.045),leaf),smoothstep(-.12,.2,blotch+grain*.6+.1));
          }else if(kind==12){
            // An open crack wanders within its band, widens, closes, and frays into crumbled edges.
            float open=.5+blurred(castStone,vec2(at.x*.6,seed*17.),3.,.49)*5.;
            float bend=blurred(castStone,vec2(at.x*.19,seed*31.),5.,.49)*7.+blurred(aggregate,vec2(at.x*.43,seed*13.),4.,.51)*3.;
            float off=abs(at.y-clamp(bend,-.7,.7))*size.y*.5;
            float gap=(.0022+.0062*clamp(open,0.,1.2))*(.7+.6*seed);
            float line=(1.-smoothstep(gap*.5,gap+across,off+fine*.004))*min(1.,gap*2.4/across);
            float crumbs=(1.-smoothstep(gap,gap*3.+.016,off+fine*.018))*.34*(1.-smoothstep(.006,.03,across));
            float shut=smoothstep(.02,.3,open);
            a=max(line*.88,crumbs)*shut*(1.-.8*snow);
            c=mix(vec3(.052,.049,.045),vec3(.013),clamp(line*1.4,0.,1.));
          }else{
            float r=length(at);
            a=smoothstep(1.,.15,r+grain*1.6+blotch*1.4)*.42*seed;
            c=vec3(.03,.029,.028);
          }
          if(kind>=8&&kind<=10||kind==20){
            float lay=clamp(.86+broad*2.+grain*.8-(kind==10?0.:.45*smoothstep(.5,.2,abs(abs(fract(at.y*.25)-.5)*4.-.8))),0.,1.);
            c=mix(c,vec3(.68,.73,.8)*(1.+blotch*.4),snow*lay);
          }
          if(kind==9) polish=.25*(1.-snow);
          diffuseColor=vec4(max(c,0.),a);
          `,
        );
    };
    m.customProgramCacheKey = () => "roadworks";
    return m;
  }
  const flat = material();
  const add = (mesh: T.Mesh, order: number) => {
    mesh.receiveShadow = true;
    mesh.renderOrder = order;
    group.add(mesh);
    return mesh;
  };

  // The whole district, in large squares: lanes, wear, patches, paint and covers.
  const block = 450;
  const squares = new Map<string, Marks[]>();
  const layer = (x: number, z: number, order: number) => {
    const key = Math.floor(x / block) + "," + Math.floor(z / block);
    let row = squares.get(key);
    if (!row)
      squares.set(
        key,
        (row = [0, 1].map((i) => new Marks(ground, 0.006 + i * 0.004, true))),
      );
    return row[order];
  };
  const tile = ([x, z]: readonly number[]) =>
    Math.floor(x / block) + "," + Math.floor(z / block);
  const places = new Map<string, Point>();
  for (const spot of [
    ...data.alleys.map(([, , , ring]) => ring[0]),
    ...data.axes.map(([points]) => points[0]),
    ...data.paint,
    ...data.holes,
    ...data.drains,
  ])
    places.set(tile(spot), [spot[0], spot[1]].map((v) => Math.floor(v / block) + 0.5) as Point);
  // The squares that are painted, or soon will be.
  const laid = new Map<string, T.Mesh[]>();
  /** Paints the squares within `reach` metres of a place, and lets go of those far beyond. */
  async function lay([x, z]: Point, reach: number) {
    // How far a square lies from the place.
    const away = (key: string) =>
      Math.hypot(
        ...[places.get(key)![0] * block - x, places.get(key)![1] * block - z].map((v) =>
          Math.max(0, Math.abs(v) - block / 2),
        ),
      );
    for (const [key, meshes] of laid) {
      if (!meshes.length || away(key) < reach * 1.4 + 200) continue;
      for (const mesh of meshes) mesh.geometry.dispose();
      group.remove(...meshes);
      laid.delete(key);
    }
    const lacking = new Set([...places.keys()].filter((key) => !laid.has(key) && away(key) < reach));
    for (const key of lacking) laid.set(key, []);
    if (lacking.size) await put((key) => lacking.has(key));
    return lacking.size > 0;
  }
  async function put(chosen: (key: string) => boolean) {
    const turn = breath();
    for (const [asphalt, poor, leafy, ring] of data.alleys) {
      if (turn.due()) await turn.take();
      if (!chosen(tile(ring[0]))) continue;
      const under = layer(...ring[0], 0);
      under.area(ring, asphalt ? "asphalt" : "concrete", 0.3 + poor * 0.23);
      const over = layer(...ring[0], 1);
      const { bands, drains } = laneWear(ring, poor, leafy > 0);
      for (const { path, width, kind, seed } of bands)
        (kind === "patch" || kind === "wear" ? under : over).band(
          path,
          width,
          kind,
          seed,
        );
      for (const [x, z, heading] of drains) {
        under.square(x, z, heading, 2.6, 2, "stain", 0.7);
        over.square(x, z, heading, 0.62, 0.62, "drain", 0.5);
      }
    }
    for (const [
      i,
      [points, right, left, a, b, main, oneway, middles],
    ] of data.axes.entries()) {
      if (turn.due()) await turn.take();
      if (a === null || b === null || b - a < 12 || !chosen(tile(points[0]))) continue;
      const dice = random(i + 11);
      const under = layer(...points[0], 0);
      const lanes = lanesOf(right, left, main, oneway, middles);
      const run = (off: number, from: number, to: number): Point[] => {
        const n = Math.max(1, Math.ceil((to - from) / 14));
        return Array.from({ length: n + 1 }, (_, k) =>
          axisPoint(points, from + ((to - from) * k) / n, off),
        );
      };
      for (const lane of lanes)
        for (const track of [-0.78, 0.78, 0])
          under.band(
            run(lane + track, a - 4, b + 4),
            track ? 1.05 : 0.7,
            "wear",
            (track ? 0.62 : 0.34) * (main ? 1.1 : 0.85),
            5,
            true,
          );
      // Trenches cut for pipes: long ones along a lane, short ones to a house.
      let s = a + dice() * 14;
      while (s < b - 5) {
        const pick = dice();
        if (pick < 0.16) {
          const l = Math.min(b - s, 12 + dice() * 38);
          under.band(
            run((dice() - 0.5) * (right + left - 5), s, s + l),
            1 + dice() * 1.1,
            "patch",
            dice(),
          );
        } else if (pick < 0.62) {
          const side = dice() < 0.5 ? right - 0.05 : -left + 0.05;
          under.band(
            [
              axisPoint(points, s, (dice() - 0.6) * 2 * Math.sign(side)),
              axisPoint(points, s, side),
            ],
            0.8 + dice() * 0.9,
            "patch",
            dice(),
          );
        } else {
          const off = (dice() - 0.5) * (right + left - 3);
          const l = 1 + dice() * 3.4;
          under.band(
            [axisPoint(points, s, off), axisPoint(points, s + l, off)],
            0.8 + dice() * 1.8,
            "patch",
            dice(),
          );
        }
        s += 6 + dice() * 24;
      }
    }
    for (const [i, [x, z, u, v, w, kind]] of data.paint.entries()) {
      if (turn.due()) await turn.take();
      if (!chosen(tile([x, z]))) continue;
      const over = layer(x, z, 1);
      const paint = paints[kind];
      if (paint === "path" || paint === "ground")
        layer(x, z, 0).band(
          [
            [x, z],
            [u, v],
          ],
          w,
          paint === "path" ? "asphalt" : "ground",
          0.2,
        );
      else if (paint in symbolCells)
        over.square(x, z, u, v || 2.7, w || 1.15, paint, 0.6);
      else
        over.band(
          [
            [x, z],
            [u, v],
          ],
          w,
          paint as Kind,
          (Math.floor(i / 9) * 0.377) % 1,
          3,
        );
    }
    for (const [x, z] of data.holes) {
      if (!chosen(tile([x, z]))) continue;
      const over = layer(x, z, 1);
      if (Math.abs(x * 3.7) % 1 < 0.4)
        over.square(
          x,
          z,
          (x * 7) % 3,
          1.15,
          1.15,
          "patch",
          0.9 * Math.abs(Math.sin(x)),
        );
      over.square(x, z, (x * 7) % 3, 0.76, 0.76, "hole", 0);
    }
    for (const [x, z, h] of data.drains)
      if (chosen(tile([x, z]))) layer(x, z, 1).square(x, z, h, 0.62, 0.42, "drain", 0);
    for (const [key, row] of squares) {
      for (const [i, m] of row.entries()) {
        if (turn.due()) await turn.take();
        if (m.indices.length)
          for (const mesh of m.meshes(flat, block))
            laid.get(key)!.push(add(mesh, 1 + i * 2));
      }
      squares.delete(key);
    }
  }

  // Cracks, tar and oil only matter near the viewer.
  const reach = phone ? 75 : 115;
  const details = add(new T.Mesh(new Marks(ground, 0.008).geometry(), flat), 2);
  details.frustumCulled = false;
  function* detail(cx: number, cz: number): Chore {
    const marks = new Marks(ground, 0.008);
    for (const [
      i,
      [points, right, left, a, b, main, oneway, middles],
    ] of data.axes.entries()) {
      if (a === null || b === null) continue;
      if (!passes(points, [cx, cz], reach)) continue;
      yield;
      const dice = random(i * 3 + 5);
      const long = lengthOf(points);
      const close = (s: number) => {
        const [x, z] = axisPoint(points, s, 0);
        return Math.hypot(x - cx, z - cz) < reach + 8;
      };
      /** A line that turns at every step, from a place on the road towards an angle. */
      const ragged = (
        s: number,
        off: number,
        angle: number,
        length: number,
        step: number,
        unrest: number,
      ) => {
        const path: Point[] = [];
        let turn = 0;
        for (let l = 0; l <= length; l += step * (0.5 + dice())) {
          if (off > right - 0.05 || off < -left + 0.05 || s < 0.5 || s > long)
            break;
          path.push(axisPoint(points, s, off));
          turn = turn * 0.55 + (dice() - 0.5) * unrest;
          s += Math.cos(angle + turn) * step;
          off += Math.sin(angle + turn) * step;
        }
        return { path, s, off };
      };
      const draw = (path: Point[], wide: number, kind: Kind) => {
        if (path.length < 3) return;
        const p = dice() * 9;
        marks.band(
          path,
          // A crack wanders within a band several times its own width.
          kind === "crack"
            ? wide * 4.5
            : (t: number) => wide * (0.8 + 0.4 * Math.sin(t * 31 + p)),
          kind,
          dice(),
          1,
        );
      };
      // Some streets were paved lately, others are more crack than road.
      const age = dice(),
        sealed = dice() < 0.55 ? 0 : dice();
      const across = right + left;
      const wide = () => 0.02 + dice() * 0.022;
      const count = (each: number) =>
        Math.round((long / each) * (0.15 + age * age * 1.5));
      // Frost opens fine cracks from the gutters inwards.
      for (let k = count(phone ? 5 : 2.6); k > 0; k--) {
        const s = dice() * long,
          side = dice() < 0.5 ? 1 : -1,
          length = 0.8 + dice() ** 2 * across * 1.1,
          tar = dice() < sealed * 0.7,
          angle = -side * (Math.PI / 2) + (dice() - 0.5) * 0.9;
        const start = side > 0 ? right - 0.1 : -left + 0.1;
        const branch = dice();
        if (!close(s)) continue;
        const main = ragged(s, start, angle, length, 0.24, 1.7);
        draw(
          main.path,
          tar ? 0.045 + dice() * 0.03 : wide(),
          tar ? "tar" : "crack",
        );
        if (branch < 0.45)
          draw(
            ragged(main.s, main.off, angle + 0.9, 0.6 + dice() * 1.6, 0.2, 1.9)
              .path,
            wide(),
            "crack",
          );
      }
      // Others follow the wheels, or a seam between two passes of the paver.
      const lanes = lanesOf(right, left, main, oneway, middles);
      const seams = lanes.flatMap((m) => [
        m - 0.95,
        m + 0.9,
        m + 1.75,
      ]);
      for (let k = count(phone ? 9 : 5); k > 0; k--) {
        yield;
        const s = dice() * long,
          off = seams[Math.floor(dice() * seams.length)] + (dice() - 0.5) * 0.7,
          length = 1.5 + dice() ** 2 * 11,
          tar = dice() < sealed * 0.75;
        if (!close(s)) continue;
        draw(
          ragged(s, off, 0, length, tar ? 0.5 : 0.28, tar ? 0.35 : 1.05).path,
          tar ? 0.05 + dice() * 0.035 : wide(),
          tar ? "tar" : "crack",
        );
      }
      // Where a wheel lane gives way it breaks up like dry mud.
      if (age > 0.45 && !phone)
        for (let k = Math.round((long / 45) * age); k > 0; k--) {
          const s = dice() * long,
            off = seams[Math.floor(dice() * seams.length)];
          if (!close(s)) continue;
          for (let n = 0; n < 15; n++)
            draw(
              ragged(
                s + (dice() - 0.5) * 2.6,
                off + (dice() - 0.5) * 0.9,
                dice() * 6.3,
                0.4 + dice() * 0.6,
                0.17,
                1.3,
              ).path,
              0.016,
              "crack",
            );
        }
      // Oil drips in the middle of a lane where cars wait.
      for (const [end, way] of [
        [a, 1],
        [b, -1],
      ])
        for (const lane of lanes)
          for (let n = 0; n < 4; n++) {
            const [x, z] = axisPoint(
              points,
              Math.max(0, Math.min(long, end + way * (1.5 + dice() * 14))),
              lane + (dice() - 0.5) * 0.6,
            );
            const r = 0.25 + dice() * 0.6;
            marks.square(
              x,
              z,
              dice() * 6,
              r * 1.5,
              r,
              "stain",
              0.25 + dice() * 0.5,
            );
          }
    }
    let n = 0;
    for (const [x, z, h] of parked()) {
      if (Math.hypot(x - cx, z - cz) > reach) continue;
      const luck = Math.abs(Math.sin(x * 3.1 + z * 7.7));
      const c = Math.cos(h) * 1.25,
        s = -Math.sin(h) * 1.25;
      if (n++ % 3)
        marks.square(
          x + c,
          z + s,
          luck * 6,
          0.8 + luck * 0.5,
          0.7,
          "stain",
          0.35 + 0.65 * luck,
        );
    }
    yield;
    const shape = marks.geometry();
    yield;
    details.geometry.dispose();
    details.geometry = shape;
  }
  let centre: Point = [Infinity, Infinity],
    laying: Promise<unknown> = Promise.resolve(),
    round = { at: centre, reach: 0 };
  return Object.assign(group, {
    /**
     * Has the marks painted that someone sees who looks at a place from so far, a little at a time.
     * Says once they lie there whether any came.
     */
    follow(at: Point, range: number, reach = 540 + range * 4) {
      if (Math.hypot(at[0] - round.at[0], at[1] - round.at[1]) < 40 && Math.abs(reach - round.reach) < 60) return;
      round = { at, reach };
      const next = laying.then(() => lay(at, reach));
      laying = next.catch(() => {});
      return next;
    },
    details,
    focus(x: number, z: number) {
      if (Math.hypot(x - centre[0], z - centre[1]) < 32) return;
      centre = [x, z];
      work.give("marks", detail(x, z));
    },
    setPaint(on: boolean) {
      showPaint.value = on ? 1 : 0;
    },
    dispose() {
      sign.dispose();
    },
  });
}
