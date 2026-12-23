// Two layouts that graphics chips read straight from memory, each with 16 bytes for a square
// of 4 by 4 pixels: ASTC on phones and BC7 on computers. A square is one line through
// colour space, two ends and a place between them for every pixel.

/** Five numbers from 0 to 2 share eight bits. The eight bits for every five, the first counting least. */
export function tritCodes() {
  const codes: number[] = Array(243).fill(-1);
  for (let bits = 255; bits >= 0; bits--) {
    const bit = (n: number) => (bits >> n) & 1;
    const t = [0, 0, 0, 0, 0];
    let c = bits & 31;
    if (((bits >> 2) & 7) === 7) {
      c = (((bits >> 5) & 7) << 2) | (bits & 3);
      t[4] = t[3] = 2;
    } else if (((bits >> 5) & 3) === 3) {
      t[4] = 2;
      t[3] = bit(7);
    } else {
      t[4] = bit(7);
      t[3] = (bits >> 5) & 3;
    }
    const at = (n: number) => (c >> n) & 1;
    if ((c & 3) === 3) {
      t[2] = 2;
      t[1] = at(4);
      t[0] = (at(3) << 1) | (at(2) & ~at(3));
    } else if (((c >> 2) & 3) === 3) {
      t[2] = t[1] = 2;
      t[0] = c & 3;
    } else {
      t[2] = at(4);
      t[1] = (c >> 2) & 3;
      t[0] = (at(1) << 1) | (at(0) & ~at(1));
    }
    codes[t.reduceRight((sum, v) => sum * 3 + v, 0)] = bits;
  }
  return codes;
}

/** What each of the 192 codes for the end of a line stands for, from 0 to 255. */
export function endValues() {
  return Array.from({ length: 192 }, (_, code) => {
    const trit = code >> 6,
      a = code & 1 ? 511 : 0;
    const high = (code >> 1) & 31;
    const spread = (high << 4) | (high >> 4);
    const mixed = (trit * 5 + spread) ^ a;
    return (a & 128) | (mixed >> 2);
  });
}

/** The closest code for every level from 0 to 255, with the level it gives above it. */
export function endCodes() {
  const values = endValues();
  return Array.from({ length: 256 }, (_, level) => {
    let best = 0;
    values.forEach((v, code) => {
      if (Math.abs(v - level) < Math.abs(values[best] - level)) best = code;
    });
    return (values[best] << 8) | best;
  });
}

const list = (name: string, of: number[]) =>
  `const uint ${name}[ ${of.length} ] = uint[]( ${of.map((v) => v + "u").join()} );`;

const astc = () => /* glsl */ `
${list("tritCode", tritCodes())}
${list("endCode", endCodes())}
const float most = 7.;
float share( float step_ ) { return ( step_ * 9. + step( 3.5, step_ ) ) / 64.; }
void ends( inout vec4 a, inout vec4 b, bool solid ) {
  for ( int k = 0; k < 4; k ++ ) {
    a[ k ] = float( endCode[ int( a[ k ] + .5 ) ] >> 8 );
    b[ k ] = float( endCode[ int( b[ k ] + .5 ) ] >> 8 );
  }
  // The brighter end comes last: the other order means another way of storing.
  if ( dot( b.rgb, vec3( 1. ) ) < dot( a.rgb, vec3( 1. ) ) ) { vec4 t = a; a = b; b = t; }
}
uvec4 packed_( vec4 a, vec4 b, float steps[ 16 ] ) {
  uvec4 block = uvec4( 0x53u | 12u << 13, 0u, 0u, 0u );
  uint low[ 8 ], high[ 8 ];
  for ( int k = 0; k < 8; k ++ ) {
    uint code = endCode[ int( ( k % 2 == 0 ? a[ k / 2 ] : b[ k / 2 ] ) + .5 ) ] & 255u;
    low[ k ] = code & 63u;
    high[ k ] = code >> 6;
  }
  uint one = tritCode[ high[ 0 ] + 3u * high[ 1 ] + 9u * high[ 2 ] + 27u * high[ 3 ] + 81u * high[ 4 ] ];
  uint two = tritCode[ high[ 5 ] + 3u * high[ 6 ] + 9u * high[ 7 ] ];
  int at = 17;
  for ( int k = 0; k < 8; k ++ ) {
    int n = k % 5;
    uint trits = k < 5 ? one : two;
    int from = n == 0 ? 0 : n == 1 ? 2 : n == 2 ? 4 : n == 3 ? 5 : 7;
    int size = n == 2 || n == 4 ? 1 : 2;
    put( block, low[ k ], at, 6 );
    put( block, ( trits >> from ) & ( ( 1u << size ) - 1u ), at + 6, size );
    at += 6 + size;
  }
  for ( int i = 0; i < 16; i ++ ) {
    uint s = uint( steps[ i ] );
    put( block, ( s & 1u ) << 2 | ( s & 2u ) | s >> 2, 125 - 3 * i, 3 );
  }
  return block;
}`;

const bc7 = () => /* glsl */ `
const float most = 15.;
float share( float step_ ) { return floor( ( step_ * 64. + 7. ) / 15. ) / 64.; }
// Seven bits for each channel and one last bit that all four share.
vec4 even( vec4 v, bool solid ) {
  vec4 zero = clamp( floor( v / 2. + .5 ), 0., 127. ) * 2., one = clamp( floor( ( v - 1. ) / 2. + .5 ), 0., 127. ) * 2. + 1.;
  vec4 p = zero - v, q = one - v;
  return solid || dot( q, q ) < dot( p, p ) ? one : zero;
}
void ends( inout vec4 a, inout vec4 b, bool solid ) { a = even( a, solid ); b = even( b, solid ); }
uvec4 packed_( vec4 a, vec4 b, float steps[ 16 ] ) {
  // The first pixel leaves out its highest bit, so it has to lie in the first half of the line.
  bool turned = steps[ 0 ] > 7.5;
  if ( turned ) { vec4 t = a; a = b; b = t; }
  uvec4 block = uvec4( 64u, 0u, 0u, 0u ), first = uvec4( a + .5 ), last = uvec4( b + .5 );
  for ( int k = 0; k < 4; k ++ ) {
    put( block, first[ k ] >> 1, 7 + 14 * k, 7 );
    put( block, last[ k ] >> 1, 14 + 14 * k, 7 );
  }
  put( block, first.a & 1u, 63, 1 );
  put( block, last.a & 1u, 64, 1 );
  for ( int i = 0; i < 16; i ++ )
    put( block, uint( turned ? 15. - steps[ i ] : steps[ i ] ), i == 0 ? 65 : 64 + 4 * i, i == 0 ? 3 : 4 );
  return block;
}`;

export type Layout = "astc" | "bc7";

/** Draws the squares of one level of a picture, each as the four numbers it is stored in. */
export const blockShader = (layout: Layout, layered: boolean) => /* glsl */ `
precision highp float;
precision highp int;
uniform highp ${layered ? "sampler2DArray" : "sampler2D"} source;
uniform int level, layer;
uniform ivec2 size, corner;
uniform bool curved;
layout( location = 0 ) out highp uvec4 result;
void put( inout uvec4 block, uint value, int at, int count ) {
  int word = at >> 5, shift = at & 31;
  block[ word ] |= value << shift;
  if ( shift + count > 32 ) block[ word + 1 ] |= value >> ( 32 - shift );
}
${layout === "astc" ? astc() : bc7()}
void main() {
  ivec2 first = ( ivec2( gl_FragCoord.xy ) + corner ) * 4;
  vec4 c[ 16 ], middle = vec4( 0. );
  float clearest = 255.;
  for ( int i = 0; i < 16; i ++ ) {
    ivec2 p = min( first + ivec2( i & 3, i >> 2 ), size - 1 );
    vec4 v = texelFetch( source, ${layered ? "ivec3( p, layer )" : "p"}, level );
    // The chip has undone the curve of the colours, and stores them with it.
    if ( curved ) v.rgb = mix( v.rgb * 12.92, 1.055 * pow( max( v.rgb, 1e-5 ), vec3( 1. / 2.4 ) ) - .055, step( .0031308, v.rgb ) );
    c[ i ] = v * 255.;
    middle += c[ i ];
    clearest = min( clearest, c[ i ].a );
  }
  middle /= 16.;
  bool solid = clearest > 254.5;
  // The direction in which the colours of this square differ most.
  mat4 spread = mat4( 0. );
  for ( int i = 0; i < 16; i ++ ) spread += outerProduct( c[ i ] - middle, c[ i ] - middle );
  int widest = 0;
  for ( int k = 1; k < 4; k ++ ) if ( spread[ k ][ k ] > spread[ widest ][ widest ] ) widest = k;
  vec4 way = spread[ widest ];
  if ( dot( way, way ) < 1e-6 ) way = vec4( 1. );
  for ( int k = 0; k < 8; k ++ ) { vec4 next = spread * way; float l = length( next ); if ( l > 1e-6 ) way = next / l; }
  way = normalize( way );
  float low = 0., high = 0.;
  for ( int i = 0; i < 16; i ++ ) { float t = dot( c[ i ] - middle, way ); low = min( low, t ); high = max( high, t ); }
  vec4 a = clamp( middle + way * low, 0., 255. ), b = clamp( middle + way * high, 0., 255. );
  float steps[ 16 ];
  vec4 bestA, bestB;
  float best[ 16 ], least = 1e20;
  for ( int round_ = 0; round_ < 3; round_ ++ ) {
    ends( a, b, solid );
    vec4 line = b - a;
    float far = dot( line, line ), off = 0.;
    float aa = 0., ab = 0., bb = 0.;
    vec4 toA = vec4( 0. ), toB = vec4( 0. );
    for ( int i = 0; i < 16; i ++ ) {
      steps[ i ] = far > 0. ? clamp( floor( dot( c[ i ] - a, line ) / far * most + .5 ), 0., most ) : 0.;
      float s = share( steps[ i ] );
      vec4 miss = a + line * s - c[ i ];
      off += dot( miss, miss );
      aa += ( 1. - s ) * ( 1. - s ); ab += s * ( 1. - s ); bb += s * s;
      toA += ( 1. - s ) * c[ i ]; toB += s * c[ i ];
    }
    if ( off < least ) { least = off; bestA = a; bestB = b; best = steps; }
    // The ends that fit these places best.
    float whole = aa * bb - ab * ab;
    if ( whole < 1e-4 ) break;
    a = clamp( ( toA * bb - toB * ab ) / whole, 0., 255. );
    b = clamp( ( toB * aa - toA * ab ) / whole, 0., 255. );
  }
  result = packed_( bestA, bestB, best );
}`;
