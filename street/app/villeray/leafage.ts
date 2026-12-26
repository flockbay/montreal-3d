import * as T from "three";
import { sequence, type Leaf } from "./growth.ts";

export const paths: Partial<Record<Leaf, string>> = {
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
  maple: [0.2, 3, 6],
  heart: [0.18, 3, 6],
  oval: [0.17, 4, 6],
  small: [0.18, 4, 5],
  oak: [0.21, 3, 6],
  fan: [0.19, 3, 6],
  compound: [0.12, 2, 5],
  fine: [0.056, 2, 7],
  spruce: [0.034, 0, 13],
  pine: [0.13, 0, 8],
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
  const [span, many, twigs] = leaf === "twigs" ? [0, 0, 8] : recipe[leaf];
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
          size * 0.5 * span,
          depth,
        );
    }
    if (leaf === "compound") blade(x + dx * long, y + dy * long, angle, size * 0.5 * span * 1.1, depth);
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
      foot[1] - half * (leaf === "twigs" ? 0.88 : leaf === "spruce" ? 0.7 : 0.62) * t,
    ];
    const layers = leaf === "pine" || leaf === "larch" ? 2 : 1;
    for (let layer = 0; layer < layers; layer++) {
      const depth = layers === 1 ? 1 : layer;
      for (let i = 0; i < 12; i++) {
        const [x, y] = axis(i / 12),
          [u, v] = axis((i + 1) / 12);
        const w = half * (leaf === "twigs" ? 0.013 : 0.011) * (1 - i / 15);
        line(x, y, u, v, w, paint(0.55, 0.5, 1));
      }
      for (let i = 0; i <= twigs; i++) {
        const t = leaf === "spruce" ? 0.05 + (0.95 * Math.min(twigs, i + 0.8 * rand())) / twigs : 0.16 + (0.84 * i) / twigs;
        const [x, y] = axis(t);
        const s = i % 2 ? 1 : -1;
        for (const side of leaf === "spruce" ? [-1, 1] : [s]) {
          const a =
            i === twigs
              ? bend
              : side * ((leaf === "spruce" ? 0.7 : leaf === "twigs" ? 0.62 : 0.95) + (rand() - 0.5) * 0.5) * (1 - t * 0.35);
          const long =
            half *
            (leaf === "spruce"
              ? 0.42 * (1 - t * 0.62) * (0.5 + 0.7 * rand())
              : leaf === "twigs"
                ? (0.3 + 0.3 * rand()) * (1.1 - t * 0.75)
                : (0.17 + 0.22 * rand()) * (1.15 - t * 0.35));
          const u = x + Math.sin(a) * long,
            v = y - Math.cos(a) * long * (i === twigs ? 0.6 : 1);
          line(x, y, u, v, half * (leaf === "twigs" ? 0.0085 : 0.006), paint(0.5, 0.5, 1), 0.06 * side);
          if (leaf === "twigs") {
            // Winter wood: every shoot forks again and ends in a bud.
            for (let k = 0; k < 3; k++) {
              const at = 0.15 + 0.8 * rand();
              const d = a + (k % 2 ? -1 : 1) * (0.25 + 0.4 * rand());
              const l = long * (0.3 + 0.35 * rand()) * (1.2 - at * 0.5);
              const px = x + (u - x) * at,
                py = y + (v - y) * at;
              line(px, py, px + Math.sin(d) * l, py - Math.cos(d) * l, half * 0.0055, paint(0.45 + 0.2 * rand(), rand(), 1), 0.08);
            }
          } else if (leaf === "spruce" || leaf === "larch") {
            needles(x, y, u, v, depth);
            if (leaf === "larch") continue;
            // Each twig of a spruce forks once more.
            const at = 0.25 + 0.4 * rand();
            const d = a + (rand() < 0.5 ? -1 : 1) * (0.5 + 0.3 * rand());
            const [px, py] = [x + (u - x) * at, y + (v - y) * at];
            needles(px, py, px + Math.sin(d) * long * 0.45, py - Math.cos(d) * long * 0.45, depth);
          }
          else if (leaf === "pine") {
            for (let k = 0; k < 46; k++) {
              const at = 0.55 + 0.45 * rand();
              const d = a * 0.8 + (rand() + rand() - 1) * 1.25;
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
                feather(px, py, turn, half * (leaf === "fine" ? 0.3 : 0.34) * (0.8 + 0.4 * rand()), depth);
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
  return texture(canvas);
}
function texture(canvas: HTMLCanvasElement) {
  const map = new T.CanvasTexture(canvas);
  map.premultiplyAlpha = true;
  map.anisotropy = 4;
  return map;
}

/** Whole boughs for trees further off: many small sprays of another sheet on one card. */
export function boughSheet(sprays: T.CanvasTexture, size: number) {
  const from = sprays.image as HTMLCanvasElement;
  const part = from.width / 2;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  const rand = sequence(from.width + 11);
  const one = document.createElement("canvas");
  one.width = one.height = Math.ceil(size * 0.14);
  const brush = one.getContext("2d")!;
  brush.imageSmoothingQuality = "high";
  // Every spray has its own brightness and number, so that some catch the sun and others lie in shade.
  function tone(pick: number) {
    const whole = [0, 0, one.width, one.width] as const;
    const spray = () =>
      brush.drawImage(from, (pick % 2) * part, Math.floor(pick / 2) * part, part, part, ...whole);
    brush.globalCompositeOperation = "copy";
    spray();
    const own = rand();
    const level = (v: number) => Math.round(255 * v);
    brush.globalCompositeOperation = "multiply";
    brush.fillStyle = `rgb(${level(0.9 + 0.1 * rand())},${level(Math.min(1, own * 1.7 + 0.1))},255)`;
    brush.fillRect(...whole);
    brush.globalCompositeOperation = "screen";
    brush.fillStyle = `rgb(0,${level(Math.max(0, own * 1.6 - 0.75))},0)`;
    brush.fillRect(...whole);
    brush.globalCompositeOperation = "destination-in";
    spray();
  }
  const half = size / 2;
  for (let cell = 0; cell < 4; cell++) {
    const left = (cell % 2) * half,
      top = (1 - Math.floor(cell / 2)) * half;
    const count = 34;
    for (let i = 0; i < count; i++) {
      const t = (i + 0.4) / count;
      const side = i % 2 ? 1 : -1;
      // Wider ones would close the gaps that show the sky between real sprays.
      const wide = half * (0.165 + 0.06 * rand());
      const spread = side * Math.sin(Math.PI * (0.12 + 0.8 * t)) * (0.08 + 0.92 * rand());
      const x = half * (0.5 + 0.33 * spread),
        y = half * (0.93 - 0.6 * t - 0.04 * rand());
      ctx.save();
      ctx.translate(left + x, top + y);
      ctx.rotate(spread * 1.15 + (rand() - 0.5) * 0.7);
      tone(Math.floor(rand() * 4));
      ctx.drawImage(one, -wide / 2, -wide * 0.97, wide, wide);
      ctx.restore();
    }
  }
  return texture(canvas);
}

// Every plant shares these numbers: how far each version is drawn, and the snow.
export const shared = {
  near: { value: new T.Vector2(6, 6.6) },
  middle: { value: new T.Vector2(25, 28) },
  snow: { value: 0 },
  // Seconds that the wind has blown. It stands still while a still view gets its last polish.
  wind: { value: 0 },
};

// A plant that was run over leans around a line on the ground, by an angle as long as that line.
const leaning = /* glsl */ `
attribute vec2 lean;
vec3 leaned( vec3 p, vec2 by ) {
  float angle = length( by );
  if ( angle == 0. ) return p;
  vec3 k = vec3( by.x, 0., by.y ) / angle;
  return p * cos( angle ) + cross( k, p ) * sin( angle ) + k * dot( k, p ) * ( 1. - cos( angle ) );
}
`;
/** Where a plant stands, how big it is and its colours, once for each instance. */
const instance = leaning + /* glsl */ `
attribute vec4 place; // x, y, z and turn
attribute vec4 build; // radius, height, scale of the leaves, radius of the trunk
attribute vec3 tintA, tintB;
attribute vec4 bark; // colour, and the share of its leaves that a plant still has: none is a bare plant
uniform vec2 near, middle;
varying vec3 vTintA, vTintB;
varying vec4 vLight;
varying float vOwn;
vec3 turned( vec3 p, float a ) { float c = cos( a ), s = sin( a ); return vec3( c * p.x + s * p.z, p.y, c * p.z - s * p.x ); }
// A place in the world as it would be beside the same plant upright.
vec3 beside( vec3 p ) { return place.xyz + leaned( p - place.xyz, - lean ); }
// How deep inside the crown an eye is: 1 at the heart and 0 outside.
float within( vec3 eye ) {
  vec3 q = ( beside( eye ) - place.xyz - vec3( 0., build.y * .6, 0. ) ) / vec3( build.x, build.y * .42, build.x );
  return 1. - smoothstep( .82, 1.02, length( q ) );
}
float farness( vec3 eye ) { return distance( beside( eye ), place.xyz + vec3( 0., build.y * .5, 0. ) ) / ( 1.2 + .8 * max( build.x, build.y * .4 ) ); }
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
// Towards the sun, along which the depths of its map rise or fall.
vec3 sunWay() {
  mat4 m = directionalShadowMatrix[ 0 ];
  vec3 rise = normalize( vec3( m[ 0 ][ 2 ], m[ 1 ][ 2 ], m[ 2 ][ 2 ] ) );
  #ifdef USE_REVERSED_DEPTH_BUFFER
  return rise;
  #else
  return - rise;
  #endif
}
// The way out of a plant's own crown towards the sun: inside it, light is worked out from the leaves.
vec3 wayOut( vec3 from, bool wood ) {
  vec3 radii = vec3( build.x, build.y * .44, build.x ) * 1.12;
  vec3 d = sunWay(), own = beside( from );
  vec3 q = ( own - place.xyz - vec3( 0., build.y * .6, 0. ) ) / radii, s = leaned( d, - lean ) / radii;
  float a = dot( s, s ), b = dot( q, s ), c = dot( q, q ) - 1., root = b * b - a * c;
  float out_ = root < 0. ? - b / a : ( - b + sqrt( root ) ) / a;
  // The picture that throws the shadow stands across the middle of the plant.
  if ( wood ) out_ = max( root < 0. ? 0. : out_, dot( place.xyz + vec3( 0., build.y * .5, 0. ) - own, leaned( d, - lean ) ) + .4 );
  return d * max( 0., out_ );
}
#endif
`;
const common = /* glsl */ `
uniform float snow;
varying vec3 vTintA, vTintB;
varying vec4 vLight;
varying float vOwn;
float leafOwn, leafWood;
vec4 leafLight;
`;
// Leaves are thin and point everywhere: each one is either in the sun or in the shade
// of the others, and seen from below it glows with the light that comes through.
const leafLighting = /* glsl */ `
void RE_Direct_Leaf( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
  float open = clamp( leafLight.w + dot( leafLight.xyz, directLight.direction ), 0., 1. );
  #ifdef EACH_LEAF
  open = mix( open, smoothstep( leafOwn - .3, leafOwn + .3, open * 1.1 - .02 ), .72 );
  #endif
  float facing = dot( geometryViewDir, directLight.direction );
  float behind = max( 0., - facing );
  // Light that comes through a leaf is yellower than light that it throws back.
  vec3 through = material.diffuseColor * vec3( 1.08, 1.14, .46 ) * ( 1. - leafWood );
  #ifdef NEEDLES
  through *= .3;
  #endif
  // Leaves hang at every angle, so neighbours never catch the same light.
  #ifdef EACH_LEAF
  float tilt = mix( .62 + .76 * leafOwn, 1., leafWood );
  #else
  float tilt = 1.;
  #endif
  vec3 seen = tilt * ( material.diffuseColor * ( .46 + .2 * facing ) + through * ( .1 + .56 * pow( behind, 1.5 ) ) );
  // A waxed leaf that faces the sun throws some of it back white.
  #ifdef EACH_LEAF
  seen += .055 * smoothstep( .62, .95, leafOwn ) * max( 0., facing ) * ( 1. - leafWood );
  #endif
  reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * ( open * seen + .06 * mix( material.diffuseColor * vec3( .95, 1.1, .7 ), material.diffuseColor, leafWood ) );
}
void RE_IndirectDiffuse_Leaf( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
  vec3 up = normalize( viewMatrix[ 1 ].xyz );
  // The heart of a crown is dark: what light gets there has passed many leaves.
  float open = clamp( leafLight.w * 1.05 + .5 * dot( leafLight.xyz, up ) - .14, .13, 1. );
  reflectedLight.indirectDiffuse += irradiance * RECIPROCAL_PI * material.diffuseColor * mix( vec3( 1., 1.06, .85 ), vec3( 1. ), leafWood ) * open;
}
#undef RE_Direct
#undef RE_IndirectDiffuse
#define RE_Direct RE_Direct_Leaf
#define RE_IndirectDiffuse RE_IndirectDiffuse_Leaf
`;
const leafColour = /* glsl */ `
  vec3 leafPaint = mix( vTintA, vTintB, smoothstep( .2, .8, leafOwn * .65 + vOwn * .35 ) );
  leafPaint *= diffuseColor.rgb;
  leafPaint *= .2 + .3 * sprayTone.r + .56 * sprayTone.r * sprayTone.r;
  // City foliage is olive under its dust. Autumn colours keep their strength.
  leafPaint = mix( leafPaint, mix( vec3( dot( leafPaint, vec3( .3, .6, .1 ) ) ), leafPaint, .83 ) * vec3( 1.04, 1., .96 ), smoothstep( 1., 1.25, leafPaint.g / max( leafPaint.r, .001 ) ) );
  // Dry autumn leaves are thin, and glow even where the crown shades them.
  leafPaint *= 1. + .5 * smoothstep( .95, 1.5, leafPaint.r / max( leafPaint.g, .001 ) ) * ( 1.2 - sprayTone.r );
  diffuseColor.rgb = mix( leafPaint, diffuseColor.rgb * vec3( .075, .07, .066 ) * ( .6 + sprayTone.r ), leafWood );
  float caught = smoothstep( .1, .5, leafLight.w + dot( leafLight.xyz, normalize( viewMatrix[ 1 ].xyz ) ) - .35 * leafOwn );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .8, .84, .9 ), snow * caught * .85 * ( 1. - leafWood ) );
`;

/** Thin wood covers only a part of each pixel and blends with what stands behind it. */
export function thin<M extends T.Material>(m: M) {
  m.alphaTest = 0;
  m.alphaToCoverage = m.depthWrite = false;
  m.transparent = true;
  return m;
}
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
/** The light of three.js, where even the deepest shadow leaves some sun that other leaves pass on. */
const dappled = () =>
  T.ShaderChunk.lights_fragment_begin.replace("directLight.color *= shade;", "directLight.color *= mix( .24, 1., shade );");
const swap = (source: string, parts: Record<string, string>) =>
  Object.entries(parts).reduce((s, [chunk, code]) => s.replace(`#include <${chunk}>`, () => code), source);
const pushed = (from: string, wood: boolean) => `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  worldPosition.xyz += wayOut( ${from}, ${wood} );
#endif
#include <shadowmap_vertex>`;
// One version of a plant takes over from another leaf by leaf, and every leaf is whole or gone.
const span = (level: "near" | "middle") =>
  level === "near"
    ? "float come = 1., leave = smoothstep( near.x, near.y, farness( cameraPosition ) );"
    : `float away = farness( cameraPosition );
      float come = smoothstep( near.x, near.y, away ), leave = smoothstep( middle.x, middle.y, away );`;
const nowhere = "gl_Position = vec4( 2., 2., 2., 1. );";
// Small leaves average away in the distance, so far samples count for more.
const cover = /* glsl */ `
  // Edges are smoothed by the samples of each pixel, so a finer size of the picture keeps the leaves apart.
  #ifdef TWIGS
  vec4 sprayTone = texture2D( map, vMapUv );
  #else
  vec4 sprayTone = texture2D( map, vMapUv, - .8 );
  #endif
  sprayTone.rgb /= max( sprayTone.a, .02 );
  vec2 texels = vMapUv * vec2( textureSize( map, 0 ) );
  float worn = max( 0., .5 * log2( max( dot( dFdx( texels ), dFdx( texels ) ), dot( dFdy( texels ), dFdy( texels ) ) ) ) );
  diffuseColor.a = min( 1., sprayTone.a * ( 1. + .16 * worn ) );
  // A flat spray seen along its own plane would show as a streak.
  vec3 plane = normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) );
  diffuseColor.a *= smoothstep( .02, .14, abs( dot( plane, normalize( vViewPosition ) ) ) );
  leafOwn = sprayTone.g; leafWood = sprayTone.b;
  // Each spray arches: its foot lies in the shade of its own leaves, its middle catches the light.
  vec2 bow = fract( vMapUv * 2. ) - vec2( .5, 0. );
  sprayTone.r *= ( .58 + .62 * smoothstep( .1, .8, bow.y ) ) * ( 1.1 - 1.5 * bow.x * bow.x );
  // The sprays painted on a bough shade each other there already, so a bough is lit like the sprays close by.
  #if defined( LEVEL ) && LEVEL == 1
  sprayTone.r *= 1.14;
  #endif
  leafLight = vLight;
  #ifdef TWIGS
  // Twigs are finer than a pixel, so they cover a part of it. No leaves shade them.
  diffuseColor.a = min( 1., sprayTone.a * ( 1.35 + .2 * worn ) );
  leafLight = mix( vLight, vec4( 0., 0., 0., .85 ), .7 );
  if ( diffuseColor.a < .04 ) discard;
  #endif`;

export function leafMaterial(map: T.Texture | null, level: "near" | "middle", kind: "leaves" | "needles" | "twigs" = "leaves") {
  const m = plantMaterial("leaves", map, (shader) => {
    shader.vertexShader = swap(shader.vertexShader, {
      common: "#include <common>\nuniform float wind;\nattribute vec4 reach, light;",
      shadowmap_pars_vertex: "#include <shadowmap_pars_vertex>" + instance,
      beginnormal_vertex: `vec3 objectNormal = normalize( leaned( turned( light.xyz, place.w ), lean ) + vec3( 0., .45, 0. ) );`,
      begin_vertex: `
        vec3 spread = reach.xyz * build.z;
        #if LEVEL == 0
        // A breath of wind: gusts pass along the street, and each spray flutters on its twig.
        float gust = .55 + .45 * sin( wind * .7 + place.x * .11 + place.z * .07 );
        float beat = sin( wind * ( 2.1 + 1.7 * fract( reach.w * 5.3 ) ) + reach.w * 41. );
        spread += gust * ( .09 * beat * vec3( spread.z, .6 * spread.x, - spread.x )
          + .035 * position.y * vec3( sin( wind * 1.3 + position.x * 3. ), 0., cos( wind * 1.1 + position.z * 3. ) ) );
        #endif
        vec3 transformed = place.xyz + leaned( turned( position * build.xyx + spread, place.w ), lean );
        vLight = vec4( mat3( viewMatrix ) * leaned( turned( light.xyz, place.w ), lean ), light.w );
        vTintA = tintA; vTintB = tintB;
        vOwn = fract( reach.w + place.w );
        ${span(level)}
        float turn = fract( reach.w * 7.31 ), stay = fract( reach.w * 23.7 + place.w );
        bool gone = turn >= come || turn < leave || turn < within( cameraPosition ) || ( bark.w > 0. && stay > bark.w )
          || distance( beside( cameraPosition ), place.xyz + turned( position * build.xyx, place.w ) ) < 1.5 + 2.4 * turn;`,
      project_vertex: `#include <project_vertex>
        if ( gone ) ${nowhere}`,
      shadowmap_vertex: pushed("transformed", false),
    });
    shader.fragmentShader = swap(shader.fragmentShader, {
      common: "#include <common>" + common,
      lights_lambert_pars_fragment: "#include <lights_lambert_pars_fragment>\n#define EACH_LEAF" + leafLighting,
      lights_fragment_begin: dappled(),
      map_fragment: cover + leafColour,
      normal_fragment_begin: "vec3 normal = normalize( leafLight.xyz + .45 * viewMatrix[ 1 ].xyz ), nonPerturbedNormal = normal;",
    });
  });
  m.defines = { LEVEL: level === "near" ? 0 : 1, ...(kind !== "leaves" && { [kind.toUpperCase()]: "" }) };
  return kind === "twigs" ? thin(m) : m;
}

/** Leaves of a small plant placed by an ordinary instanced mesh, coloured by its instance colour. */
export function sprigMaterial(map: T.Texture | null) {
  return plantMaterial("sprig", map, (shader) => {
    shader.vertexShader = swap(shader.vertexShader, {
      common: "#include <common>\nattribute vec4 light;varying vec3 vTintA, vTintB;varying vec4 vLight;varying float vOwn;",
      beginnormal_vertex: "vec3 objectNormal = normalize( light.xyz + vec3( 0., .45, 0. ) );",
      begin_vertex: `
        vec3 transformed = position;
        vec3 slope = light.xyz;
        #ifdef USE_INSTANCING
        slope = mat3( normalize( instanceMatrix[ 0 ].xyz ), normalize( instanceMatrix[ 1 ].xyz ), normalize( instanceMatrix[ 2 ].xyz ) ) * slope;
        vOwn = fract( instanceMatrix[ 3 ].x * 7.3 );
        #endif
        vLight = vec4( mat3( viewMatrix ) * slope, light.w );
        vTintA = vec3( .92 ); vTintB = vec3( 1.12, 1.08, .92 );`,
    });
    shader.fragmentShader = swap(shader.fragmentShader, {
      common: "#include <common>" + common,
      lights_lambert_pars_fragment: "#include <lights_lambert_pars_fragment>\n#define EACH_LEAF" + leafLighting,
      lights_fragment_begin: dappled(),
      map_fragment: cover + leafColour,
      normal_fragment_begin: "vec3 normal = normalize( leafLight.xyz + .45 * viewMatrix[ 1 ].xyz ), nonPerturbedNormal = normal;",
    });
  });
}

export function woodMaterial(bark: T.Texture | null, level: "near" | "middle") {
  const m = plantMaterial("wood", bark, (shader) => {
    shader.vertexShader = swap(shader.vertexShader, {
      common: "#include <common>\nattribute vec4 reach, light;",
      shadowmap_pars_vertex: "#include <shadowmap_pars_vertex>" + instance,
      beginnormal_vertex: "vec3 objectNormal = leaned( turned( normal, place.w ), lean );",
      begin_vertex: `
        vec3 transformed = place.xyz + leaned( turned( position * build.xyx + reach.xyz * build.w, place.w ), lean );
        vLight = vec4( mat3( viewMatrix ) * leaned( turned( light.xyz, place.w ), lean ), light.w );
        vTintA = vTintB = bark.rgb;
        // Only limbs and trunks are wide enough to carry snow.
        vOwn = smoothstep( .035, .09, length( reach.xyz ) * build.w );
        ${span(level)}`,
      project_vertex: `#include <project_vertex>
        if ( come < .5 || leave >= .5 ) ${nowhere}`,
      shadowmap_vertex: pushed("transformed", true),
    });
    shader.fragmentShader = swap(shader.fragmentShader, {
      common: "#include <common>" + common,
      lights_lambert_pars_fragment: `#include <lights_lambert_pars_fragment>
        void RE_Direct_Bough( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
          float open = clamp( leafLight.w + dot( leafLight.xyz, directLight.direction ) + .05, 0., 1. );
          reflectedLight.directDiffuse += open * saturate( dot( geometryNormal, directLight.direction ) ) * directLight.color * BRDF_Lambert( material.diffuseColor );
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Bough`,
      map_fragment:
        /* glsl */ `
        leafLight = mix( vLight, vec4( 0., 0., 0., .95 ), snow * .75 );
        // Long furrows between plates, from the same photo drawn out along the trunk.
        float furrows = texture2D( map, vec2( vMapUv.x * 2. + .02 * sin( vMapUv.y * 1.7 ), vMapUv.y * .117 + .31 ) ).g;
        float plates = texture2D( map, vec2( vMapUv.x + .37, vMapUv.y * .43 + .13 ) ).g;
        float ridges = ( .3 * texture2D( map, vMapUv ).g + .4 * furrows + .3 * plates ) / .23;
        ridges = 1. + ( ridges - 1. ) * 1.9;
        // Lichen and weather leave some sides paler, and furrows hold the dark.
        float weathered = texture2D( map, vMapUv * vec2( 1., .061 ) + .57 ).g / .23 - 1.;
        diffuseColor.rgb *= vTintA * vec3( 1.28, 1.3, 1.31 ) * ( 1. + .22 * weathered ) * clamp( ridges * ridges * .5 + ridges * .42, .26, 1.9 );
        float settled = vOwn * smoothstep( .72, .9, dot( normalize( vNormal ), normalize( viewMatrix[ 1 ].xyz ) ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .8, .84, .9 ), snow * settled * .8 );`,
    });
  });
  m.defines = { LEVEL: level === "near" ? 0 : 1 };
  return m;
}
export const glsl = { leaning, dappled, instance, common, leafLighting, leafColour, pushed, swap };
