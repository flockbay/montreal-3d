import * as T from "three";
import type { Ride } from "./ride";
import { trails, type Kind, type Mark, type Puff } from "./trails";

/** Size at first and at last, how dense, how long it stays, and its colour. */
const looks: Record<Kind, [number, number, number, number, string]> = {
  smoke: [0.2, 1.3, 0.36, 1.15, "#c9cbd0"],
  dust: [0.22, 1.5, 0.3, 1.1, "#98907f"],
  snow: [0.12, 0.95, 0.4, 0.7, "#f4f8ff"],
  breath: [0.1, 0.85, 0.3, 1.5, "#dfe5ec"],
  steam: [0.2, 1.05, 0.55, 1.7, "#d9dde0"],
  fumes: [0.22, 1.3, 0.62, 2.3, "#26272a"],
  flame: [0.24, 0.07, 0.8, 0.45, "#ff7a1f"],
};
/** How much brighter than its colour a flame shines by itself. */
const blaze = 5;

/** Smoke, dust, snow and the marks of tyres, drawn in two calls. */
export function whirl(phone: boolean) {
  const group = new T.Group();
  const clock = { value: 0 };
  const most = phone ? 90 : 220;

  const puff = new T.InstancedBufferGeometry();
  puff.setAttribute(
    "position",
    new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  puff.setAttribute(
    "normal",
    new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3),
  );
  puff.setIndex([0, 1, 2, 0, 2, 3]);
  const store = (size: number) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(most * size), size);
    a.setUsage(T.DynamicDrawUsage);
    return a;
  };
  const born = store(4),
    way = store(4),
    growth = store(4),
    hue = store(3);
  puff.setAttribute("born", born);
  puff.setAttribute("way", way);
  puff.setAttribute("growth", growth);
  puff.setAttribute("hue", hue);
  puff.instanceCount = 0;
  const cloud = new T.MeshLambertMaterial({ transparent: true, depthWrite: false });
  cloud.onBeforeCompile = (s) => {
    s.uniforms.clock = clock;
    s.vertexShader =
      `uniform float clock;
      attribute vec4 born, way, growth; attribute vec3 hue;
      varying vec3 tint; varying vec2 inPuff; varying float thick, seed, above;
      ` +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `
        float age=(clock-born.w)/way.w;
        float alive=step(0.,age)*step(age,1.);
        float size=mix(growth.x,growth.y,sqrt(clamp(age,0.,1.)))*alive;
        seed=growth.w;
        // Flames stand upright, tall and yellow at first, and end small and red.
        bool burns=hue.r>1.01;
        float turn=burns?(seed-.5)*.5:seed*6.283+age*(seed-.5)*1.4;
        inPuff=position.xy;
        vec2 leaf=vec2(position.x*cos(turn)-position.y*sin(turn),position.x*sin(turn)+position.y*cos(turn))*size;
        if(burns) leaf*=vec2(.8,1.7);
        // Air slows what flies up, and it goes on rising a little.
        vec3 middle=born.xyz+way.xyz*(1.-exp(-age*way.w*2.2))/2.2+vec3(0.,size*.45+age*age*.25,0.);
        vec3 transformed=middle
          +vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])*leaf.x
          +vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])*leaf.y;
        above=transformed.y-born.y+.1;
        tint=burns?hue*mix(vec3(1.,1.35,1.6),vec3(.7,.35,.3),age):hue;
        // It thins out as it spreads, and right before the lens.
        float near=-(viewMatrix*vec4(middle,1.)).z;
        thick=growth.z*smoothstep(0.,.08,age)*pow(1.-clamp(age,0.,1.),1.6)*smoothstep(1.2,3.6,near);`,
      );
    s.fragmentShader =
      `varying vec3 tint; varying vec2 inPuff; varying float thick, seed, above;
      float lump(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        vec4 h=fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1.,0.),vec2(127.1,311.7)),dot(i+vec2(0.,1.),vec2(127.1,311.7)),dot(i+1.,vec2(127.1,311.7))))*43758.55);
        return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
      }
      ` +
      s.fragmentShader
        // Only flames have a colour beyond white, which is their own light.
        .replace("#include <emissivemap_fragment>", "if(tint.r>1.01) totalEmissiveRadiance+=tint;")
        .replace(
        "#include <map_fragment>",
        `
        float round_=1.-dot(inPuff,inPuff);
        if(round_<=0.||thick<=.002) discard;
        float torn=lump(inPuff*2.1+seed*37.)*.65+lump(inPuff*4.7+seed*91.)*.35;
        diffuseColor=vec4(min(tint,vec3(1.)),thick*round_*smoothstep(.36,.95,torn+round_*.3)*smoothstep(0.,tint.r>1.01?.55:.22,above));`,
      );
  };
  cloud.customProgramCacheKey = () => "whirl";
  const clouds = new T.Mesh(puff, cloud);
  clouds.receiveShadow = true;
  clouds.renderOrder = 6;
  clouds.name = "tyre smoke";

  const pieces = phone ? 420 : 1100;
  const strip = new T.BufferGeometry();
  const place = new T.BufferAttribute(new Float32Array(pieces * 12), 3),
    // How dark, from which side to which, and since when.
    print = new T.BufferAttribute(new Float32Array(pieces * 12), 3),
    up = new T.BufferAttribute(
      new Float32Array(pieces * 12).map((_, i) => Number(i % 3 === 1)),
      3,
    );
  for (const a of [place, print]) a.setUsage(T.DynamicDrawUsage);
  strip.setAttribute("position", place);
  strip.setAttribute("normal", up);
  strip.setAttribute("print", print);
  strip.setIndex(
    Array.from({ length: pieces }, (_, i) =>
      [0, 1, 2, 1, 3, 2].map((k) => i * 4 + k),
    ).flat(),
  );
  strip.setDrawRange(0, 0);
  const rubber = new T.MeshBasicMaterial({
    color: "#08080a",
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -12,
  });
  rubber.forceSinglePass = true;
  rubber.onBeforeCompile = (s) => {
    s.uniforms.clock = clock;
    s.vertexShader =
      "uniform float clock; attribute vec3 print; varying vec2 inMark;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        inMark=vec2(print.x*(1.-smoothstep(25.,70.,clock-print.z)),print.y);`,
      );
    s.fragmentShader =
      "varying vec2 inMark;\n" +
      s.fragmentShader.replace(
        "#include <map_fragment>",
        // Two darker shoulders, as a loaded tyre leaves them.
        `float off=abs(inMark.y);
        diffuseColor.a=inMark.x*smoothstep(1.,.72,off)*(.7+.3*smoothstep(.2,.65,off));`,
      );
  };
  rubber.customProgramCacheKey = () => "tyre marks";
  const marks = new T.Mesh(strip, rubber);
  marks.renderOrder = 3;
  marks.name = "tyre marks";
  for (const m of [clouds, marks]) m.frustumCulled = false;
  group.add(marks, clouds);

  let nextPuff = 0,
    nextPiece = 0,
    drawn = 0;
  const colours = Object.fromEntries(
    Object.entries(looks).map(([kind, look]) => [kind, new T.Color(look[4])]),
  );
  function blow({ kind, at, way: go, strength }: Puff) {
    const [from, to, dense, life] = looks[kind];
    const n = nextPuff;
    nextPuff = (nextPuff + 1) % most;
    const vary = 0.75 + Math.random() * 0.5;
    born.setXYZW(n, ...at, clock.value);
    way.setXYZW(n, ...go, life * vary);
    growth.setXYZW(n, from, to * vary, dense * Math.min(1, strength), Math.random());
    const { r, g, b } = colours[kind],
      shine = kind === "flame" ? 1 + blaze : 1;
    hue.setXYZ(n, r * shine, g * shine, b * shine);
    for (const a of [born, way, growth, hue]) {
      a.addUpdateRange(n * a.itemSize, a.itemSize);
      a.needsUpdate = true;
    }
    puff.instanceCount = Math.max(puff.instanceCount, n + 1);
  }
  function press({ edges, strength }: Mark, dark: number) {
    const n = nextPiece;
    nextPiece = (nextPiece + 1) % pieces;
    edges.forEach((p, k) => {
      place.setXYZ(n * 4 + k, p[0], p[1] + 0.008, p[2]);
      print.setXYZ(n * 4 + k, strength * dark, k % 2 ? 1 : -1, clock.value);
    });
    for (const a of [place, print]) {
      a.addUpdateRange(n * 12, 12);
      a.needsUpdate = true;
    }
    drawn = Math.max(drawn, n + 1);
    strip.setDrawRange(0, drawn * 6);
  }
  let left = trails();
  return Object.assign(group, {
    /** Goes on for a moment behind this car. */
    follow(dt: number, at: Ride, winter: boolean) {
      clock.value += dt;
      // The chip has them since the last frame.
      for (const a of [born, way, growth, hue, place, print]) a.clearUpdateRanges();
      const { puffs, marks } = left.advance(
        phone ? dt * 0.6 : dt,
        at.feet,
        at.pipe,
        [at.me.vx, at.me.vz],
        at.gauges,
        winter,
      );
      puffs.forEach(blow);
      const dark = winter ? 0.22 : at.gauges.surface === "grass" ? 0.4 : 0.55;
      for (const m of marks) press(m, dark);
    },
    /** What still hangs in the air blows on without a car. */
    drift(dt: number) {
      clock.value += dt;
      for (const a of [born, way, growth, hue]) a.clearUpdateRanges();
    },
    /** One more, from something else than the wheels. */
    puff: blow,
    /** Another car begins its own marks. */
    lift() {
      left = trails();
    },
    /** Clears the air and the ground. */
    clear() {
      nextPuff = nextPiece = drawn = 0;
      puff.instanceCount = 0;
      strip.setDrawRange(0, 0);
      left = trails();
    },
  });
}
export type Whirl = ReturnType<typeof whirl>;
