import * as T from "three";

const size = 128,
  steep = 6;

/** Slopes of a repeating patch of wind ripples, `size` cells wide, as x and z pairs. */
export function rippleSlopes(waves = 44, seed = 7) {
  let s = seed;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const out = new Float32Array(size * size * 2);
  for (let n = 0; n < waves; n++) {
    // Whole waves across the patch, mostly along the wind, so that it repeats without a seam.
    const length = 2 + 17 * rand() ** 1.7,
      turn = (rand() + rand() + rand() - 1.5) * 1.5;
    const a = Math.round(length * Math.cos(turn)),
      b = Math.round(length * Math.sin(turn));
    const k = Math.hypot(a, b);
    if (!k) continue;
    const slope = k ** -0.35,
      phase = rand() * 6.2831853;
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const c =
          Math.cos(((a * i + b * j) / size) * 6.2831853 + phase) * slope;
        const at = (j * size + i) * 2;
        out[at] += (c * a) / k;
        out[at + 1] += (c * b) / k;
      }
  }
  let sum = 0;
  for (const v of out) sum += v * v;
  const scale = 1 / Math.sqrt(sum / (size * size));
  return out.map((v) => v * scale);
}

/** Ripples with a mean steepness of one, packed around the middle of each channel. */
export function rippleTexture() {
  const slopes = rippleSlopes();
  const pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    pixels[i * 4] = T.MathUtils.clamp(
      128 + (slopes[i * 2] / steep) * 255,
      0,
      255,
    );
    pixels[i * 4 + 1] = T.MathUtils.clamp(
      128 + (slopes[i * 2 + 1] / steep) * 255,
      0,
      255,
    );
    pixels[i * 4 + 3] = 255;
  }
  const map = new T.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  map.needsUpdate = true;
  return map;
}

// Three layers of the same patch, turned and stretched differently, hide its repeats.
export const rippleGlsl = `
uniform sampler2D ripples;
uniform float waterTime;
vec2 slopeAt( vec2 p, float metres, float turn, float speed ) {
  float c = cos( turn ), s = sin( turn );
  vec2 q = vec2( c * p.x + s * p.y, c * p.y - s * p.x ) / metres;
  q.x -= waterTime * speed / metres;
  vec2 v = ( texture2D( ripples, q ).rg - .50196 ) * ${steep.toFixed(1)};
  return vec2( c * v.x - s * v.y, s * v.x + c * v.y );
}
float swirl( vec2 p ) {
  vec2 i = floor( p ), f = p - i;
  f = f * f * ( 3. - 2. * f );
  vec4 h = fract( sin( vec4( dot( i, vec2( 127.1, 311.7 ) ), dot( i + vec2( 1., 0. ), vec2( 127.1, 311.7 ) ), dot( i + vec2( 0., 1. ), vec2( 127.1, 311.7 ) ), dot( i + 1., vec2( 127.1, 311.7 ) ) ) ) * 43758.5453 );
  return mix( mix( h.x, h.y, f.x ), mix( h.z, h.w, f.x ), f.y );
}
float drift( vec2 p ) {
  return .5 * swirl( p ) + .3 * swirl( p * 2.03 + 7.1 ) + .2 * swirl( p * 4.1 + 3.3 );
}
`;
