import * as T from "three";
import { sequence, type Leaf } from "./growth.ts";

const paths: Partial<Record<Leaf, string>> = {
  // Unit leaves: the stalk joins at 0,0 and the tip is at 0,-1.
  maple:
    "M0 0 L-.2 -.03 -.34 -.02 -.3 -.13 -.55 -.22 -.46 -.29 -.6 -.5 -.44 -.47 -.4 -.56 -.2 -.42 -.26 -.72 -.15 -.68 0 -1 .15 -.68 .26 -.72 .2 -.42 .4 -.56 .44 -.47 .6 -.5 .46 -.29 .55 -.22 .3 -.13 .34 -.02 .2 -.03 Z",
  heart: "M0 0 C-.2 .1 -.5 .02 -.46 -.32 C-.43 -.62 -.14 -.78 0 -1 C.14 -.78 .43 -.62 .46 -.32 C.5 .02 .2 .1 0 0",
  oval: "M0 0 C-.32 -.12 -.36 -.6 0 -1 C.36 -.6 .32 -.12 0 0",
  small: "M0 0 C-.36 -.1 -.4 -.62 0 -1 C.4 -.62 .36 -.1 0 0",
  oak: "M0 0 Q-.2 -.08 -.13 -.2 Q-.38 -.2 -.3 -.36 Q-.2 -.38 -.2 -.43 Q-.5 -.5 -.36 -.66 Q-.22 -.66 -.22 -.7 Q-.34 -.86 -.16 -.9 Q-.06 -.92 0 -1 Q.06 -.92 .16 -.9 Q.34 -.86 .22 -.7 Q.22 -.66 .36 -.66 Q.5 -.5 .2 -.43 Q.2 -.38 .3 -.36 Q.38 -.2 .13 -.2 Q.2 -.08 0 0",
  fan: "M0 0 Q-.1 -.4 -.52 -.68 Q-.36 -.98 -.05 -.94 L0 -.7 L.05 -.94 Q.36 -.98 .52 -.68 Q.1 -.4 0 0",
};
// Leaf length as a part of the spray, leaves on each twig, side twigs.
const recipe: Record<Leaf, [number, number, number]> = {
  maple: [0.13, 6, 9],
  heart: [0.125, 5, 7],
  oval: [0.1, 7, 9],
  small: [0.115, 6, 8],
  oak: [0.155, 5, 7],
  fan: [0.11, 6, 8],
  compound: [0.075, 3, 6],
  fine: [0.026, 3, 9],
  spruce: [0.045, 0, 10],
  pine: [0.17, 0, 7],
  larch: [0.05, 0, 9],
};

/**
 * Four sprays of leaves on one sheet. Red is brightness, green a number for each
 * leaf, blue tells twigs from leaves.
 */
export function leafSheet(leaf: Leaf | "twigs", size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const rand = sequence(leaf.length * 31 + leaf.charCodeAt(0));
  const paint = (light: number, own: number, wood = 0) =>
    `rgb(${Math.round(255 * Math.min(1, light))},${Math.round(255 * own)},${wood * 255})`;
  const [span, many, twigs] = leaf === "twigs" ? [0, 0, 9] : recipe[leaf];
  const outline = leaf !== "twigs" && paths[leaf] ? new Path2D(paths[leaf]) : undefined;
  ctx.lineCap = "round";
  function line(x: number, y: number, u: number, v: number, w: number, style: string, bend = 0) {
    ctx.strokeStyle = style;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo((x + u) / 2 + bend * (v - y), (y + v) / 2 - bend * (u - x), u, v);
    ctx.stroke();
  }
  // One flat leaf, turned and tipped away from the viewer, with a fold along its rib.
  function blade(x: number, y: number, angle: number, long: number, depth: number) {
    // A leaf that would cross the edge of its picture would show a straight cut.
    const inside = (v: number, reach: number) => v - reach > 3 && v + reach < size / 2 - 3;
    const [mx, my] = [x + Math.sin(angle) * long * 0.5, y - Math.cos(angle) * long * 0.5];
    if (!inside(mx, long * 0.62) || !inside(my, long * 0.62)) return;
    const own = rand();
    const light = (0.5 + 0.38 * rand()) * (0.62 + 0.38 * depth);
    const wide = long * (0.62 + 0.45 * rand());
    const tip = long * (0.62 + 0.4 * rand());
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(wide, tip);
    if (outline) {
      ctx.fillStyle = paint(light, own);
      ctx.fill(outline);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, -1.1, 0.8, 1.3);
      ctx.clip();
      ctx.fillStyle = paint(light * (1.12 + 0.16 * rand()), own);
      ctx.fill(outline);
      ctx.restore();
      ctx.strokeStyle = paint(light * 1.32, own);
      ctx.lineWidth = 0.028;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -0.9);
      for (const s of leaf === "maple" ? [-1, 1] : []) {
        ctx.moveTo(0, -0.04);
        ctx.lineTo(0.48 * s, -0.42);
      }
      ctx.stroke();
    } else {
      ctx.fillStyle = paint(light, own);
      ctx.beginPath();
      ctx.ellipse(0, -0.5, 0.21, 0.5, 0, 0, 7);
      ctx.fill();
    }
    ctx.restore();
  }
  // A stalk with leaflets on both sides, as on ash and honey locust.
  function feather(x: number, y: number, angle: number, long: number, depth: number) {
    const pairs = leaf === "fine" ? 10 : 4;
    const curl = (rand() - 0.5) * 0.5;
    const [dx, dy] = [Math.sin(angle), -Math.cos(angle)];
    line(x, y, x + dx * long, y + dy * long, size * 0.0012, paint(0.7, 0.4), 0);
    for (let i = 1; i <= pairs; i++) {
      const t = (i / pairs) * (leaf === "fine" ? 1 : 0.92);
      for (const s of [-1, 1])
        blade(
          x + dx * long * t,
          y + dy * long * t,
          angle + s * (1.05 + curl * s) + (rand() - 0.5) * 0.35,
          size * 0.5 * span * (leaf === "fine" ? 1.3 : 1.25),
          depth,
        );
    }
    if (leaf === "compound") blade(x + dx * long, y + dy * long, angle, size * 0.5 * span * 1.3, depth);
  }
  function needles(x: number, y: number, u: number, v: number, depth: number) {
    const long = Math.hypot(u - x, v - y),
      a = Math.atan2(u - x, y - v);
    const n = Math.round(long / (size * 0.0017));
    for (let i = 0; i < n; i++) {
      const t = (i + rand()) / n,
        px = x + (u - x) * t,
        py = y + (v - y) * t;
      const tufted = leaf === "larch";
      const s = rand() < 0.5 ? -1 : 1;
      const d = a + s * (tufted ? rand() * 1.9 : 0.35 + rand() * 0.85);
      const l = size * 0.5 * span * (0.65 + 0.5 * rand()) * (1 - 0.35 * t);
      const spot = tufted ? Math.round(t * 9) / 9 : t;
      const qx = tufted ? x + (u - x) * spot : px,
        qy = tufted ? y + (v - y) * spot : py;
      line(
        qx,
        qy,
        qx + Math.sin(d) * l,
        qy - Math.cos(d) * l,
        size * 0.0021,
        paint((0.35 + 0.5 * rand()) * (0.6 + 0.4 * depth), Math.round(t * 9 + depth * 7) / 17),
      );
    }
  }
  for (let cell = 0; cell < 4; cell++) {
    const half = size / 2;
    const left = (cell % 2) * half,
      // The first row of the sheet is at the bottom of the texture.
      top = (1 - Math.floor(cell / 2)) * half;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left + 2, top + 2, half - 4, half - 4);
    ctx.clip();
    ctx.translate(left, top);
    const foot = [half * 0.5, half * 0.97];
    const bend = (rand() - 0.5) * 0.35;
    const axis = (t: number) => [
      foot[0] + half * bend * Math.sin(t * 2.2) * 0.5,
      foot[1] - half * (leaf === "spruce" ? 0.7 : 0.62) * t,
    ];
    const layers = leaf === "spruce" || leaf === "twigs" ? 1 : 2;
    for (let layer = 0; layer < layers; layer++) {
      const depth = layers === 1 ? 1 : layer;
      for (let i = 0; i < 12; i++) {
        const [x, y] = axis(i / 12),
          [u, v] = axis((i + 1) / 12);
        const w = half * (0.013 * (1 - i / 14));
        line(x, y, u, v, w, paint(0.55, 0.5, 1));
      }
      for (let i = 0; i <= twigs; i++) {
        const t = leaf === "spruce" ? 0.06 + (0.94 * i) / twigs : 0.16 + (0.84 * i) / twigs;
        const [x, y] = axis(t);
        const s = i % 2 ? 1 : -1;
        for (const side of leaf === "spruce" ? [-1, 1] : [s]) {
          const a =
            i === twigs
              ? bend
              : side * ((leaf === "spruce" ? 0.92 : 0.95) + (rand() - 0.5) * 0.5) * (1 - t * 0.35);
          const long =
            half *
            (leaf === "spruce"
              ? 0.47 * (1 - t * 0.72) * (0.85 + 0.3 * rand())
              : (0.17 + 0.22 * rand()) * (1.15 - t * 0.35));
          const u = x + Math.sin(a) * long,
            v = y - Math.cos(a) * long * (i === twigs ? 0.6 : 1);
          line(x, y, u, v, half * 0.006, paint(0.5, 0.5, 1), 0.06 * side);
          if (leaf === "twigs") {
            // Winter wood: every shoot forks again and ends in a bud.
            for (let k = 0; k < 9; k++) {
              const at = 0.15 + 0.8 * rand();
              const d = a + (rand() < 0.5 ? -1 : 1) * (0.35 + 0.5 * rand());
              const l = long * (0.25 + 0.35 * rand()) * (1.2 - at * 0.5);
              const px = x + (u - x) * at,
                py = y + (v - y) * at;
              line(px, py, px + Math.sin(d) * l, py - Math.cos(d) * l, half * 0.0055, paint(0.5 + 0.2 * rand(), rand(), 1), 0.08);
            }
          } else if (leaf === "spruce" || leaf === "larch") needles(x, y, u, v, depth);
          else if (leaf === "pine") {
            for (let k = 0; k < 46; k++) {
              const at = 0.55 + 0.45 * rand();
              const d = a * 0.8 + (rand() + rand() - 1) * 1.7;
              const l = half * span * (0.7 + 0.45 * rand());
              const px = x + (u - x) * at,
                py = y + (v - y) * at;
              line(px, py, px + Math.sin(d) * l, py - Math.cos(d) * l, half * 0.0048, paint((0.32 + 0.55 * rand()) * (0.65 + 0.35 * depth), (i + 1) / (twigs + 2)));
            }
          } else
            for (let k = 0; k < many; k++) {
              const at = (k + 0.7 + 0.3 * rand()) / many;
              const px = x + (u - x) * at,
                py = y + (v - y) * at;
              const turn = a + (k === many - 1 ? 0 : (k % 2 ? 1 : -1) * (0.45 + 0.85 * rand()));
              if (leaf === "compound" || leaf === "fine")
                feather(px, py, turn, half * (leaf === "fine" ? 0.17 : 0.2) * (0.8 + 0.4 * rand()), depth);
              else {
                const stalk = half * span * 0.35;
                const qx = px + Math.sin(turn) * stalk,
                  qy = py - Math.cos(turn) * stalk;
                line(px, py, qx, qy, half * 0.003, paint(0.7, 0.4));
                blade(qx, qy, turn + (rand() - 0.5) * 0.5, half * span * (0.8 + 0.4 * rand()), depth);
              }
            }
        }
      }
    }
    ctx.restore();
  }
  const map = new T.CanvasTexture(canvas);
  map.premultiplyAlpha = true;
  map.anisotropy = 4;
  return map;
}

// Every plant shares these numbers: how far each version is drawn, and the snow.
export const shared = {
  near: { value: new T.Vector2(6, 6.6) },
  middle: { value: new T.Vector2(25, 28) },
  snow: { value: 0 },
};

/** Where a plant stands, how big it is and its colours, once for each instance. */
const instance = /* glsl */ `
attribute vec4 place; // x, y, z and turn
attribute vec4 build; // radius, height, scale of the leaves, radius of the trunk
attribute vec3 tintA, tintB, bark;
uniform vec2 near, middle;
varying vec3 vTintA, vTintB;
varying vec4 vLight;
varying float vOwn, vFade;
vec3 turned( vec3 p, float a ) { float c = cos( a ), s = sin( a ); return vec3( c * p.x + s * p.z, p.y, c * p.z - s * p.x ); }
float farness( vec3 eye ) { return distance( eye, place.xyz + vec3( 0., build.y * .5, 0. ) ) / ( 1.2 + .8 * max( build.x, build.y * .4 ) ); }
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
vec3 sunWay() { mat4 m = directionalShadowMatrix[ 0 ]; return - normalize( vec3( m[ 0 ][ 2 ], m[ 1 ][ 2 ], m[ 2 ][ 2 ] ) ); }
// The way out of a plant's own crown towards the sun: inside it, light is worked out from the leaves.
vec3 wayOut( vec3 from, bool wood ) {
  vec3 radii = vec3( build.x, build.y * .44, build.x ) * 1.12;
  vec3 q = ( from - place.xyz - vec3( 0., build.y * .6, 0. ) ) / radii, d = sunWay(), s = d / radii;
  float a = dot( s, s ), b = dot( q, s ), c = dot( q, q ) - 1., root = b * b - a * c;
  float out_ = root < 0. ? - b / a : ( - b + sqrt( root ) ) / a;
  // The picture that throws the shadow stands across the middle of the plant.
  if ( wood ) out_ = max( root < 0. ? 0. : out_, dot( place.xyz + vec3( 0., build.y * .5, 0. ) - from, d ) + .4 );
  return d * max( 0., out_ );
}
#endif
`;
const common = /* glsl */ `
uniform float snow;
varying vec3 vTintA, vTintB;
varying vec4 vLight;
varying float vOwn, vFade;
float leafOwn, leafWood, frameTurn;
vec4 leafLight;
float speckle( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( .06711056, .00583715 ) ) ) + .618034 * frameTurn ); }
`;
const counting = /* glsl */ `
void startFrame() {
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  frameTurn = floor( directionalLightShadows[ 0 ].shadowRadius / 16. );
  #else
  frameTurn = 0.;
  #endif
}
`;
// Leaves are thin and point everywhere: each one is either in the sun or in the shade
// of the others, and seen from below it glows with the light that comes through.
const leafLighting = /* glsl */ `
void RE_Direct_Leaf( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
  float open = clamp( leafLight.w + dot( leafLight.xyz, directLight.direction ), 0., 1. );
  #ifdef EACH_LEAF
  open = mix( open, smoothstep( leafOwn - .22, leafOwn + .22, open * 1.1 - .05 ), .75 );
  #endif
  float facing = dot( geometryViewDir, directLight.direction );
  float behind = max( 0., - facing );
  vec3 through = material.diffuseColor * vec3( 1.2, 1.2, .7 ) * ( 1. - leafWood );
  vec3 seen = material.diffuseColor * ( .46 + .2 * facing ) + through * ( .1 + .75 * behind * behind );
  reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * ( open * seen + .055 * mix( material.diffuseColor * vec3( 1.1, 1.2, .6 ), material.diffuseColor, leafWood ) );
}
void RE_IndirectDiffuse_Leaf( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
  vec3 up = normalize( viewMatrix[ 1 ].xyz );
  float open = clamp( leafLight.w * .8 + .5 * dot( leafLight.xyz, up ), .27, 1. );
  reflectedLight.indirectDiffuse += irradiance * RECIPROCAL_PI * material.diffuseColor * mix( vec3( 1.2, 1.15, .7 ), vec3( 1. ), leafWood ) * open;
}
#undef RE_Direct
#undef RE_IndirectDiffuse
#define RE_Direct RE_Direct_Leaf
#define RE_IndirectDiffuse RE_IndirectDiffuse_Leaf
`;
const leafColour = /* glsl */ `
  vec3 leafPaint = mix( vTintA, vTintB, smoothstep( .2, .8, leafOwn * .65 + vOwn * .35 ) );
  leafPaint *= .44 + .54 * sprayTone.r;
  diffuseColor.rgb *= mix( leafPaint, vec3( .115, .098, .082 ) * ( .6 + sprayTone.r ), leafWood );
  float caught = smoothstep( .1, .5, leafLight.w + dot( leafLight.xyz, normalize( viewMatrix[ 1 ].xyz ) ) - .35 * leafOwn );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .8, .84, .9 ), snow * caught * mix( .85, .1, leafWood ) );
`;

export function plantMaterial(
  kind: "leaves" | "sprig" | "wood" | "picture",
  map: T.Texture | null,
  edit: (shader: T.WebGLProgramParametersWithUniforms) => void,
) {
  const flat = kind !== "wood";
  const m = new T.MeshLambertMaterial({
    map,
    side: flat ? T.DoubleSide : T.FrontSide,
    alphaTest: flat ? 0.4 : 0,
    alphaToCoverage: flat,
  });
  m.customProgramCacheKey = () => kind + JSON.stringify(m.defines ?? {});
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    edit(shader);
  };
  return m;
}
const swap = (source: string, parts: Record<string, string>) =>
  Object.entries(parts).reduce((s, [chunk, code]) => s.replace(`#include <${chunk}>`, () => code), source);
const pushed = (from: string, wood: boolean) => `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  worldPosition.xyz += wayOut( ${from}, ${wood} );
#endif
#include <shadowmap_vertex>`;
// Two versions of a plant share the pixels between them while one takes over from the other.
const crossing = /* glsl */ `
  startFrame();
  {
    float dots = speckle( gl_FragCoord.xy );
    if ( vFade >= 0. ? dots < vFade : dots >= 1. + vFade ) discard;
  }`;
const span = (level: "near" | "middle") =>
  level === "near"
    ? "vFade = smoothstep( near.x, near.y, farness( cameraPosition ) );"
    : `{
      float d = farness( cameraPosition ), come = smoothstep( near.x, near.y, d );
      vFade = come < 1. ? come - 1. : smoothstep( middle.x, middle.y, d );
    }`;
// Small leaves average away in the distance, so far samples count for more.
const cover = /* glsl */ `
  vec4 sprayTone = texture2D( map, vMapUv );
  sprayTone.rgb /= max( sprayTone.a, .02 );
  vec2 texels = vMapUv * vec2( textureSize( map, 0 ) );
  float worn = max( 0., .5 * log2( max( dot( dFdx( texels ), dFdx( texels ) ), dot( dFdy( texels ), dFdy( texels ) ) ) ) );
  diffuseColor.a = min( 1., sprayTone.a * ( 1. + .1 * worn ) );
  // A flat spray seen along its own plane would show as a streak.
  vec3 plane = normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) );
  // Needles stand all around their twig and keep their depth.
  #ifdef NEEDLES
  const vec2 thinning = vec2( .02, .14 );
  #else
  const vec2 thinning = vec2( .12, .45 );
  #endif
  diffuseColor.a *= smoothstep( thinning.x, thinning.y, abs( dot( plane, normalize( vViewPosition ) ) ) );
  leafOwn = sprayTone.g; leafWood = sprayTone.b;
  leafLight = vLight;
  #ifdef TWIGS
  // Twigs are finer than a pixel: some of the dots show them, and none of the leaves shade them.
  if ( min( 1., sprayTone.a * 1.5 ) < speckle( gl_FragCoord.yx + 17. ) + .02 ) discard;
  diffuseColor.a = 1.;
  leafLight = mix( vLight, vec4( 0., 0., 0., .85 ), .7 );
  #endif`;

export function leafMaterial(map: T.Texture | null, level: "near" | "middle", kind?: "twigs" | "needles") {
  const m = plantMaterial("leaves", map, (shader) => {
    shader.vertexShader = swap(shader.vertexShader, {
      common: "#include <common>\nattribute vec4 reach, light;",
      shadowmap_pars_vertex: "#include <shadowmap_pars_vertex>" + instance,
      beginnormal_vertex: `vec3 objectNormal = normalize( turned( light.xyz, place.w ) + vec3( 0., .45, 0. ) );`,
      begin_vertex: `
        vec3 transformed = place.xyz + turned( position * build.xyx + reach.xyz * build.z, place.w );
        vLight = vec4( mat3( viewMatrix ) * turned( light.xyz, place.w ), light.w );
        vTintA = tintA; vTintB = tintB;
        vOwn = fract( reach.w + place.w );
        ${span(level)}`,
      shadowmap_vertex: pushed("transformed", false),
    });
    shader.fragmentShader = swap(shader.fragmentShader, {
      common: "#include <common>" + common,
      shadowmap_pars_fragment: "#include <shadowmap_pars_fragment>" + counting,
      lights_lambert_pars_fragment: "#include <lights_lambert_pars_fragment>\n#define EACH_LEAF" + leafLighting,
      map_fragment:
        crossing +
        // Leaves right in front of the eye make way, as when walking under a crown.
        "if ( smoothstep( .9, 2., length( vViewPosition ) ) < speckle( gl_FragCoord.yx ) + .01 ) discard;" +
        cover +
        leafColour,
      normal_fragment_begin: "vec3 normal = normalize( leafLight.xyz + .45 * viewMatrix[ 1 ].xyz ), nonPerturbedNormal = normal;",
    });
  });
  m.defines = { LEVEL: level === "near" ? 0 : 1, ...(kind ? { [kind.toUpperCase()]: "" } : {}) };
  return m;
}

/** Leaves of a small plant placed by an ordinary instanced mesh, coloured by its instance colour. */
export function sprigMaterial(map: T.Texture | null) {
  return plantMaterial("sprig", map, (shader) => {
    shader.vertexShader = swap(shader.vertexShader, {
      common: "#include <common>\nattribute vec4 light;varying vec3 vTintA, vTintB;varying vec4 vLight;varying float vOwn, vFade;",
      beginnormal_vertex: "vec3 objectNormal = normalize( light.xyz + vec3( 0., .45, 0. ) );",
      begin_vertex: `
        vec3 transformed = position;
        vec3 slope = light.xyz;
        #ifdef USE_INSTANCING
        slope = mat3( normalize( instanceMatrix[ 0 ].xyz ), normalize( instanceMatrix[ 1 ].xyz ), normalize( instanceMatrix[ 2 ].xyz ) ) * slope;
        vOwn = fract( instanceMatrix[ 3 ].x * 7.3 );
        #endif
        vLight = vec4( mat3( viewMatrix ) * slope, light.w );
        vTintA = vec3( 1. ); vTintB = vec3( 1.25, 1.2, .9 ); vFade = 0.;`,
    });
    shader.fragmentShader = swap(shader.fragmentShader, {
      common: "#include <common>" + common,
      shadowmap_pars_fragment: "#include <shadowmap_pars_fragment>" + counting,
      lights_lambert_pars_fragment: "#include <lights_lambert_pars_fragment>\n#define EACH_LEAF" + leafLighting,
      map_fragment: "startFrame();" + cover + leafColour,
      normal_fragment_begin: "vec3 normal = normalize( leafLight.xyz + .45 * viewMatrix[ 1 ].xyz ), nonPerturbedNormal = normal;",
    });
  });
}

export function woodMaterial(bark: T.Texture | null, level: "near" | "middle") {
  const m = plantMaterial("wood", bark, (shader) => {
    shader.vertexShader = swap(shader.vertexShader, {
      common: "#include <common>\nattribute vec4 reach, light;",
      shadowmap_pars_vertex: "#include <shadowmap_pars_vertex>" + instance,
      beginnormal_vertex: "vec3 objectNormal = turned( normal, place.w );",
      begin_vertex: `
        vec3 transformed = place.xyz + turned( position * build.xyx + reach.xyz * build.w, place.w );
        vLight = vec4( mat3( viewMatrix ) * turned( light.xyz, place.w ), light.w );
        vTintA = vTintB = bark; vOwn = 0.;
        ${span(level)}`,
      shadowmap_vertex: pushed("transformed", true),
    });
    shader.fragmentShader = swap(shader.fragmentShader, {
      common: "#include <common>" + common,
      shadowmap_pars_fragment: "#include <shadowmap_pars_fragment>" + counting,
      lights_lambert_pars_fragment: `#include <lights_lambert_pars_fragment>
        void RE_Direct_Bough( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
          float open = clamp( leafLight.w + dot( leafLight.xyz, directLight.direction ) + .05, 0., 1. );
          reflectedLight.directDiffuse += open * saturate( dot( geometryNormal, directLight.direction ) ) * directLight.color * BRDF_Lambert( material.diffuseColor );
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Bough`,
      map_fragment:
        crossing +
        /* glsl */ `
        leafLight = mix( vLight, vec4( 0., 0., 0., .95 ), snow * .75 );
        // Long furrows between plates, from the same photo drawn out along the trunk.
        float furrows = texture2D( map, vec2( vMapUv.x * 2. + .02 * sin( vMapUv.y * 1.7 ), vMapUv.y * .117 + .31 ) ).g;
        float plates = texture2D( map, vec2( vMapUv.x + .37, vMapUv.y * .43 + .13 ) ).g;
        float ridges = ( .3 * texture2D( map, vMapUv ).g + .4 * furrows + .3 * plates ) / .23;
        ridges = 1. + ( ridges - 1. ) * 1.7;
        diffuseColor.rgb *= vTintA * clamp( ridges * ridges * .5 + ridges * .4, .22, 1.8 );
        float settled = smoothstep( .35, .8, dot( normalize( vNormal ), normalize( viewMatrix[ 1 ].xyz ) ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .8, .84, .9 ), snow * settled * .8 );`,
    });
  });
  m.defines = { LEVEL: level === "near" ? 0 : 1 };
  return m;
}
export const glsl = { instance, common, counting, leafLighting, leafColour, crossing, pushed, swap };
