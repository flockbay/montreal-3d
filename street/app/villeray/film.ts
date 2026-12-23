import * as T from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

const vertexShader = `
varying vec2 at, here;
void main() {
  at = here = uv;
  gl_Position = vec4( position.xy, 0., 1. );
}`;
const depthTools = `
uniform sampler2D depth;
uniform mat4 unproject;
vec3 viewPoint( vec2 uv ) {
  vec4 p = unproject * vec4( vec3( uv, textureLod( depth, uv, 0. ).r ) * 2. - 1., 1. );
  return p.xyz / p.w;
}`;

// Frames averaged into a still picture.
const still = 28;
// Shares of the full resolution for a moving camera, from fast machines to slow ones.
const sharpness = [1, 0.75, 0.55];

/**
 * Develops each frame like a photograph: corners darken, distance takes the
 * colour of the air, and highlights roll off. While the camera rests, frames
 * with slightly different samples average into a clean picture.
 */
export function film(render: T.WebGLRenderer, phone: boolean) {
  const size = new T.Vector2();
  const picture = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    samples: 4,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  picture.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType);
  const plain = { type: T.HalfFloatType, depthBuffer: false } as const;
  const corners = new T.WebGLRenderTarget(1, 1, {
    ...plain,
    type: T.UnsignedByteType,
  });
  let [past, next] = [0, 1].map(() => new T.WebGLRenderTarget(1, 1, plain));
  const shared = {
    depth: { value: picture.depthTexture },
    unproject: { value: new T.Matrix4() },
  };
  const pass = (uniforms: Record<string, T.IUniform>, fragmentShader: string) =>
    new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
  const occlusion = pass(
    {
      ...shared,
      reach: { value: 1.5 },
      span: { value: 1 },
      turn: { value: 0 },
      texel: { value: new T.Vector2() },
    },
    `
    uniform float reach, span, turn;
    uniform vec2 texel;
    varying vec2 here;
    ${depthTools}
    vec2 centre( vec2 uv ) { return ( floor( uv / texel ) + .5 ) * texel; }
    void main() {
      vec2 at = centre( here );
      if ( textureLod( depth, at, 0. ).r >= 1. ) { gl_FragColor = vec4( 1. ); return; }
      vec3 p = viewPoint( at );
      vec3 r = viewPoint( at + vec2( texel.x, 0. ) ) - p, l = p - viewPoint( at - vec2( texel.x, 0. ) );
      vec3 u = viewPoint( at + vec2( 0., texel.y ) ) - p, d = p - viewPoint( at - vec2( 0., texel.y ) );
      vec3 n = normalize( cross( abs( r.z ) < abs( l.z ) ? r : l, abs( u.z ) < abs( d.z ) ? u : d ) );
      p += n * .002 * -p.z;
      float noise = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) + turn );
      float radius = min( .12, reach * span / -p.z );
      float hidden = 0., tight = 0.;
      const int count = 16;
      for ( int i = 0; i < count; i ++ ) {
        float f = ( float( i ) + noise ) / float( count );
        float a = 6.2831853 * ( noise + float( i ) * .381966 );
        // Every other look goes no further than a hand or two, where things touch.
        bool nearby = i % 2 == 1;
        float within = nearby ? reach * .2 : reach;
        vec2 uv = at + vec2( cos( a ), sin( a ) * texel.y / texel.x ) * max( radius * f * within / reach, nearby ? texel.x * 1.5 : 0. );
        vec3 v = viewPoint( centre( uv ) ) - p;
        float far = length( v );
        float shut = max( 0., dot( n, v ) / ( far + .0001 ) - .06 ) * smoothstep( within * 1.6, within * .5, far );
        if ( nearby ) tight += shut; else hidden += shut;
      }
      float open = clamp( 1. - 3.5 * hidden / float( count ), 0., 1. ) * clamp( 1. - 2.2 * tight / float( count ), 0., 1. );
      gl_FragColor = vec4( vec3( open ), 1. );
    }`,
  );
  const develop = pass(
    {
      ...shared,
      picture: { value: picture.texture },
      corners: { value: corners.texture },
      before: { value: past.texture },
      weight: { value: 1 },
      half_: { value: new T.Vector2() },
      toWorld: { value: new T.Matrix3() },
      sunWay: { value: new T.Vector3() },
      air: { value: new T.Color() },
      glow: { value: new T.Color() },
      hazeNear: { value: 100 },
      hazeFar: { value: 1000 },
      thick: { value: 1 },
      exposure: { value: 1 },
      adapt: { value: 0 },
      white: { value: new T.Vector3(1, 1, 1) },
      vivid: { value: 1.45 },
    },
    `
    uniform sampler2D picture, corners, before;
    uniform float weight, hazeNear, hazeFar, thick, exposure, adapt, vivid;
    uniform vec3 white;
    uniform vec2 half_;
    uniform mat3 toWorld;
    uniform vec3 sunWay, air, glow;
    varying vec2 at;
    ${depthTools}
    float cornerShade( float z ) {
      float sum = 0., total = 0.;
      for ( int i = -1; i <= 2; i ++ ) for ( int j = -1; j <= 2; j ++ ) {
        vec2 uv = at + ( vec2( i, j ) - .5 ) * half_;
        float w = 1. / ( .02 * -z + abs( viewPoint( uv ).z - z ) );
        sum += w * textureLod( corners, uv, 0. ).r;
        total += w;
      }
      return sum / total;
    }
    // AgX, after Troy Sobotka and Filament, with a little more contrast and colour.
    vec3 agx( vec3 c ) {
      const mat3 into = mat3( .856627153315983, .137318972929847, .11189821299995, .0951212405381588, .761241990602591, .0767994186031903, .0482516061458583, .101439036467562, .811302368396859 );
      const mat3 back = mat3( 1.1271005818144368, -.1413297634984383, -.14132976349843826, -.11060664309660323, 1.157823702216272, -.11060664309660294, -.016493938717834573, -.016493938717834257, 1.2519364065950405 );
      c = clamp( ( log2( max( into * c, 1e-10 ) ) + 12.47393 ) / ( 4.026069 + 12.47393 ), 0., 1. );
      vec3 x2 = c * c, x4 = x2 * x2;
      c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + .4298 * x2 + .1191 * c - .00232;
      c = pow( max( c, 0. ), vec3( 1.46 ) ) * 1.06;
      c = max( mix( vec3( dot( c, vec3( .2126, .7152, .0722 ) ) ), c, vivid ), 0. );
      return clamp( pow( max( back * c, 0. ), vec3( 2.2 ) ), 0., 1. );
    }
    // Opens up in the shade and closes in the sun, as a camera pointed there would.
    float metered() {
      float level = log2( float( textureSize( picture, 0 ).x ) ) - 2.6, sum = 0.;
      for ( int i = 0; i < 9; i ++ ) {
        vec2 uv = vec2( .22 + .28 * float( i % 3 ), .2 + .22 * float( i / 3 ) );
        sum += log2( dot( textureLod( picture, uv, level ).rgb, vec3( .2126, .7152, .0722 ) ) + .001 );
      }
      return clamp( pow( .4 / exp2( sum / 9. ), adapt ), .8, 1.9 );
    }
    void main() {
      vec3 c = textureLod( picture, at, 0. ).rgb;
      if ( textureLod( depth, at, 0. ).r < 1. ) {
        vec3 p = viewPoint( at );
        float open = cornerShade( p.z );
        // Light bounced between coloured surfaces keeps corners from going black.
        vec3 tint = clamp( c, 0., 1. );
        c *= mix( vec3( open ), vec3( 1. ), .35 * tint * ( 1. - open ) + .08 );
        float far = length( p );
        vec3 way = toWorld * ( p / far );
        float towards = max( 0., dot( way, sunWay ) );
        vec3 haze = mix( air, glow, .55 * pow( towards, 5. ) );
        float veil = 1. - exp( -pow( max( 0., far - hazeNear ) / hazeFar, 1.25 ) * 1.9 );
        c = mix( c, haze, veil * thick );
      }
      c = agx( c * white * exposure * metered() );
      c = pow( c, vec3( 1. / 2.2 ) );
      vec2 off = at - .5;
      c *= 1. - .22 * dot( off, off );
      c = mix( textureLod( before, at, 0. ).rgb, c, weight );
      gl_FragColor = vec4( c, 1. );
    }`,
  );
  const show = pass(
    { result: { value: null } },
    `
    uniform sampler2D result;
    varying vec2 at;
    void main() {
      vec3 c = textureLod( result, at, 0. ).rgb;
      float n = fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
      gl_FragColor = vec4( c + ( n - .5 ) / 255., 1. );
    }`,
  );
  const quad = new FullScreenQuad();
  const on = (material: T.Material, target: T.WebGLRenderTarget | null) => {
    quad.material = material;
    render.setRenderTarget(target);
    quad.render(render);
  };
  let taken = 0;
  // While the camera moves, the picture gives up resolution before smoothness.
  let pace = 0,
    last = 0,
    slow = 0;
  function measure(travelling: boolean) {
    const now = performance.now();
    const spent = now - last;
    last = travelling ? now : 0;
    if (!travelling || spent > 400) return;
    slow = Math.max(
      -40,
      spent > 24 ? Math.max(0, slow) + 1 : slow - (spent < 15 ? 1 : 0),
    );
    if (slow > 3 && pace < sharpness.length - 1) pace++;
    else if (slow <= -40 && pace) pace--;
    else return;
    slow = 0;
  }
  const u = develop.uniforms;
  return {
    look: {
      air: u.air.value as T.Color,
      glow: u.glow.value as T.Color,
      sunWay: u.sunWay.value as T.Vector3,
      set exposure(v: number) {
        u.exposure.value = v;
      },
      /** How far the exposure follows what the camera sees: not at all (0) or fully (1). */
      set adapt(v: number) {
        u.adapt.value = v;
      },
      white: u.white.value as T.Vector3,
      set thickness(v: number) {
        u.thick.value = v;
      },
      haze(near: number, far: number) {
        u.hazeNear.value = near;
        u.hazeFar.value = far;
      },
      set corners(v: number) {
        occlusion.uniforms.reach.value = v;
      },
    },
    /** Forget the average: something moved. */
    reset() {
      taken = 0;
    },
    get taken() {
      return taken;
    },
    /** Draws one frame. Says whether another would still improve the picture. */
    take(
      world: T.Scene,
      camera: T.PerspectiveCamera,
      frame: (n: number) => void,
      moving = false,
      travelling = false,
    ) {
      measure(travelling);
      render.getDrawingBufferSize(size);
      if (travelling) size.multiplyScalar(sharpness[pace]).floor();
      const { x: w, y: h } = size;
      if (picture.width !== w || picture.height !== h) {
        for (const t of [picture, past, next]) t.setSize(w, h);
        corners.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
        occlusion.uniforms.texel.value.set(1 / w, 1 / h);
        u.half_.value.set(2 / w, 2 / h);
        taken = 0;
      }
      const n = taken;
      // A low-discrepancy shift of less than a pixel.
      const halton = (i: number, base: number) => {
        let f = 1,
          r = 0;
        for (; i > 0; i = Math.floor(i / base)) r += (f /= base) * (i % base);
        return r;
      };
      frame(n % still);
      if (n)
        camera.setViewOffset(
          w,
          h,
          halton((n % still) + 1, 2) - 0.5,
          halton((n % still) + 1, 3) - 0.5,
          w,
          h,
        );
      render.setRenderTarget(picture);
      render.render(world, camera);
      shared.unproject.value.copy(camera.projectionMatrixInverse);
      occlusion.uniforms.span.value = camera.projectionMatrix.elements[5] * 0.5;
      occlusion.uniforms.turn.value = (n * 0.618034) % 1;
      u.toWorld.value.setFromMatrix4(camera.matrixWorld);
      on(occlusion, corners);
      u.before.value = past.texture;
      u.weight.value = n ? Math.max(moving ? 0.12 : 0, 1 / (n + 1)) : 1;
      on(develop, next);
      show.uniforms.result.value = next.texture;
      on(show, null);
      [past, next] = [next, past];
      if (n) camera.clearViewOffset();
      taken = n + 1;
      return moving || taken < (phone ? 16 : still);
    },
    dispose() {
      for (const t of [picture, corners, past, next]) t.dispose();
      for (const m of [occlusion, develop, show]) m.dispose();
      quad.dispose();
    },
  };
}
