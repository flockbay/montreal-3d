import * as T from "three";
import type { Evening } from "./evening.ts";
import { Pictures } from "./pictures.ts";
import skies from "./skies.ts";
import type { Sky } from "./light.ts";

/** What `skyLight` reads. Water and shop glass share it with the sky itself. */
export function skyUniforms() {
  const tones = () => Array.from({ length: 5 }, () => new T.Color(0, 0, 0));
  return {
    photo: { value: null as T.Texture | null },
    peak: { value: 6 },
    haze: { value: new T.Color() },
    strength: { value: 1 },
    /** How much of the photograph's whiteness is clouds. */
    tidy: { value: 0 },
    /** The share that is worked out for the hour, how far the photographed sun is out of place, how
     * far the photograph has turned, and the glow of the city's lamps. */
    skyNow: { value: new T.Vector4(0, 0, 0, 0) },
    /** Straight up, along the horizon, low where the sun is, lit clouds, and clouds in shade. */
    tones: { value: tones() },
    /** The sun, and how bright its disc and halo are. */
    sunAt: { value: new T.Vector3(0, 1, 0) },
  };
}
export type SkyUniforms = ReturnType<typeof skyUniforms>;

/** The light of the sky in a direction, in units of the mean sky by day. */
export const skyLight = /* glsl */ `
uniform sampler2D photo;
uniform float peak, strength, tidy;
uniform vec3 haze, sunAt, tones[ 5 ];
uniform vec4 skyNow;
vec3 skyLight( vec3 d, out float clouds ) {
  vec2 uv = vec2( atan( d.x, -d.z ) / 6.2831853 + .5 - skyNow.z, clamp( asin( clamp( d.y, 0., 1. ) ) / 1.5707963, .002, .998 ) );
  vec3 light = pow( textureLod( photo, uv, 0. ).rgb, vec3( 2.2 ) ) * peak;
  // Whatever is as red as it is blue is a cloud, and its brightness tells its lit sides from the rest.
  clouds = tidy * smoothstep( .5, .92, light.r / ( light.b + .001 ) ) * smoothstep( .015, .1, d.y );
  if ( skyNow.x + skyNow.y > 0. ) {
    float bright = smoothstep( .16, 1.25, light.g );
    light = min( light, vec3( mix( 9., 1.45, skyNow.y ) ) );
    vec2 low = normalize( sunAt.xz + 1e-4 );
    // Right across from the sun a rounding below zero has no power, and one such point would blind the light meter.
    float towards = max( 0., .5 + .5 * dot( normalize( d.xz + 1e-4 ), low ) ), up = clamp( d.y, 0., 1. );
    vec3 own = mix( tones[ 1 ], tones[ 0 ], pow( up, .5 ) );
    own += tones[ 2 ] * pow( towards, 3.5 ) * exp( -up * 5.5 );
    // The sun reaches the clouds on its own side of the sky longest.
    vec3 cloud = mix( tones[ 4 ], tones[ 3 ], bright * ( .3 + .7 * towards ) );
    own = mix( own, cloud, clouds * .82 );
    light = mix( light, own, skyNow.x );
  }
  light = mix( haze, light, smoothstep( -.004, .075, d.y ) );
  // The lamps of the city light the air from below.
  light += skyNow.w * vec3( .05, .037, .027 ) * ( exp( -max( d.y, 0. ) * 6.5 ) + .1 + .16 * clouds );
  return light * strength;
}
vec3 skyLight( vec3 d ) { float clouds; return skyLight( d, clouds ); }
`;

/** The photographed sky, drawn behind everything, and what the hour makes of it. */
export function skyDome(phone: boolean, changed: () => void) {
  const uniforms = skyUniforms();
  const heavens = {
    /** The colour of the sun's disc, and how clearly the stars show. */
    disc: { value: new T.Vector4(0, 0, 0, 0) },
    moonAt: { value: new T.Vector4(0, -1, 0, 0) },
    /** How far the stars have turned. */
    wheel: { value: 0 },
  };
  const dome = new T.Mesh(
    new T.SphereGeometry(1, 48, 24),
    new T.ShaderMaterial({
      uniforms: { ...uniforms, ...heavens },
      side: T.BackSide,
      depthWrite: false,
      depthTest: true,
      vertexShader: `
        varying vec3 way;
        void main() {
          way = position;
          vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1. );
          // As far away as anything can be.
          #ifdef USE_REVERSED_DEPTH_BUFFER
            gl_Position = vec4( p.xy, 0., p.w );
          #else
            gl_Position = p.xyww;
          #endif
        }`,
      fragmentShader: `
        ${skyLight}
        uniform vec4 disc, moonAt;
        uniform float wheel;
        varying vec3 way;
        float dice( vec3 p ) { return fract( sin( dot( p, vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 ); }
        float stain( vec2 p ) {
          vec2 i = floor( p ), f = fract( p ); f *= f * ( 3. - 2. * f );
          return mix( mix( dice( i.xyx ), dice( ( i + vec2( 1., 0. ) ).xyx ), f.x ), mix( dice( ( i + vec2( 0., 1. ) ).xyx ), dice( ( i + 1. ).xyx ), f.x ), f.y );
        }
        void main() {
          vec3 d = normalize( way );
          float clouds;
          vec3 light = skyLight( d, clouds );
          // Clouds low in the photo are a little mauve.
          light.g *= 1. + .045 * tidy * ( 1. - smoothstep( .1, .6, d.y ) ) * ( 1. - skyNow.x );
          float open = ( 1. - .93 * clouds ) * smoothstep( -.004, .02, d.y );
          float near = dot( d, sunAt );
          if ( near > .5 && disc.r > 0. ) {
            float off = acos( min( near, 1. ) );
            // A little larger than it is, as every photograph shows it.
            float shine = 46. * ( 1. - smoothstep( .0085, .0115, off ) ) + 2.6 * exp( -off * 30. ) + .34 * exp( -off * 7. );
            light += disc.rgb * shine * mix( .12, 1., open ) * smoothstep( -.012, .004, d.y );
          }
          if ( disc.a > 0. ) {
            // The stars turn about the pole, which stands as high as the city is north.
            const vec3 pole = vec3( 0., .7139, -.7003 );
            vec3 s = d * cos( wheel ) + cross( pole, d ) * sin( wheel ) + pole * dot( pole, d ) * ( 1. - cos( wheel ) );
            vec3 p = s * 95., cell = floor( p );
            float luck = dice( cell );
            if ( luck > .982 ) {
              vec3 spot = cell + .3 + .4 * vec3( dice( cell + 1. ), dice( cell + 2. ), dice( cell + 3. ) );
              // No narrower than a pixel, so that none of them blink as the view turns.
              float wide = max( .07, length( fwidth( p ) ) * .75 );
              float star = exp( -dot( p - spot, p - spot ) / ( wide * wide ) ) * min( 1., .01 / ( wide * wide ) );
              float size = pow( dice( cell + 5. ), 5. );
              light += disc.a * open * smoothstep( .03, .4, d.y ) * star * ( .1 + 1.5 * size ) * mix( vec3( .75, .86, 1. ), vec3( 1., .84, .66 ), dice( cell + 7. ) );
            }
          }
          float moon = dot( d, moonAt.xyz );
          // How wide a pixel is, in widths of the moon. Inside the branch the neighbours of its last pixels have none.
          float edge = length( fwidth( d ) ) / .0115;
          if ( moonAt.w > 0. && moon > .97 ) {
            vec3 right = normalize( cross( moonAt.xyz, vec3( 0., 1., 0. ) ) ), over = cross( right, moonAt.xyz );
            vec2 q = vec2( dot( d, right ), dot( d, over ) ) / .0115;
            float r = length( q );
            float full = 1. - smoothstep( 1. - edge, 1. + edge, r );
            float round_ = sqrt( max( 0., 1. - r * r ) );
            // Almost full: the sun stands a little to one side behind the viewer.
            float lit = smoothstep( -.08, .3, dot( vec3( q, round_ ), normalize( vec3( .72, .1, .62 ) ) ) );
            float seas = smoothstep( .38, .7, .6 * stain( q * 1.7 + 4. ) + .4 * stain( q * 4.1 ) );
            float veil = mix( .16, 1., open );
            light = mix( light, vec3( 1.05, 1., .9 ) * ( .95 - .42 * seas ) * lit * 1.5 + light * .4, full * veil * moonAt.w );
            // The glow is gone before the part of the sky ends that it is worked out for.
            light += smoothstep( .97, .99, moon ) * moonAt.w * veil * vec3( .5, .6, .78 ) * ( .055 * exp( -r * .32 ) + .02 * exp( -r * .08 ) );
          }
          // The picture keeps few bits for each colour, and a smooth sky would show the steps.
          float grain = fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - .5;
          gl_FragColor = vec4( light * ( 1. + .03 * grain ), 1. );
        }`,
    }),
  );
  dome.frustumCulled = false;
  dome.renderOrder = 100;
  dome.castShadow = dome.receiveShadow = false;
  const photos = new Map<Sky, T.Texture>();
  const daily = new T.Color();
  return Object.assign(dome, {
    uniforms,
    async show(sky: Sky) {
      uniforms.peak.value = skies[sky].peak;
      uniforms.tidy.value = sky === "summer" ? 1 : 0;
      daily.fromArray(skies[sky].horizon);
      if (sky === "summer") daily.setRGB(0.9, 1.03, 1.2);
      uniforms.haze.value.copy(daily);
      if (!photos.has(sky)) {
        const map = await new Pictures().loadAsync(
          `/sky/${sky}${phone ? "-phone" : ""}.webp`,
        );
        map.wrapS = T.RepeatWrapping;
        map.generateMipmaps = false;
        map.minFilter = T.LinearFilter;
        photos.set(sky, map);
      }
      uniforms.photo.value = photos.get(sky)!;
      changed();
    },
    /** Shows an hour. The photograph has `turned` so far, and its horizon keeps a share of its light. */
    shine(hour: Evening, turned: number, share: T.Color) {
      uniforms.haze.value.copy(daily).multiply(share);
      uniforms.skyNow.value.set(hour.own, hour.astray, turned / (2 * Math.PI), hour.lamps);
      [hour.zenith, hour.horizon, hour.glow, hour.cloud, hour.shade].forEach((c, i) =>
        uniforms.tones.value[i].fromArray(c),
      );
      uniforms.sunAt.value.fromArray(hour.way);
      const own = Math.max(hour.own, hour.astray);
      heavens.disc.value.set(hour.sun[0] * own, hour.sun[1] * own, hour.sun[2] * own, hour.stars);
      const [x, y, z] = hour.moonWay;
      heavens.moonAt.value.set(x, y, z, T.MathUtils.smoothstep(-hour.height, 1, 9) * T.MathUtils.smoothstep(y, -0.01, 0.05));
      heavens.wheel.value = Math.atan2(x, -z);
    },
  });
}
