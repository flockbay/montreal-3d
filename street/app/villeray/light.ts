import * as T from "three";
import { Pictures } from "./pictures.ts";
import skies from "./skies.ts";

// Two shadow maps share one sun: a sharp one around the viewer and a wide one
// for the rest of the view. The second light only carries its map.
T.ShaderChunk.lights_fragment_begin =
  T.ShaderChunk.lights_fragment_begin.replace(
    /#if \( NUM_DIR_LIGHTS > 0 \) && defined\( RE_Direct \)[\s\S]*?#pragma unroll_loop_end\s*#endif/,
    /* glsl */ `
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  getDirectionalLightInfo( directionalLights[ 0 ], directLight );
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
  if ( receiveShadow ) {
    vec3 nearSpot = vDirectionalShadowCoord[ 0 ].xyz;
    float nearEdge = 2. * max( abs( nearSpot.x - .5 ), abs( nearSpot.y - .5 ) );
    float wide = smoothstep( .84, .98, nearEdge );
    float shade = 1.;
    if ( wide < 1. ) shade = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, 1., directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
    if ( wide > 0. ) shade = mix( shade, getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, 1., directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] ), wide );
    directLight.color *= shade;
  }
  #endif
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,
  );
// The shadow radius also carries the number of the frame, so that still views
// average many different sampling patterns into a smooth edge.
T.ShaderChunk.shadowmap_pars_fragment = T.ShaderChunk.shadowmap_pars_fragment
  .replace(
    "float radius = shadowRadius * texelSize.x;",
    "float radius = mod( shadowRadius, 16. ) * texelSize.x;",
  )
  .replace(
    "float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;",
    "float phi = ( interleavedGradientNoise( gl_FragCoord.xy ) + .618034 * floor( shadowRadius / 16. ) ) * PI2;",
  );

export type Sky = keyof typeof skies;
const softness = [2.2, 1.5];
// Milliseconds that a change waits for others before the near and the wide map show it.
const patient = [300, 3000];

/** The width under which a thing falls between the points of a shadow map. */
export const finest = (map: T.Camera) => 0.2 * (map.userData.texel ?? 0);

/**
 * A shadow map of the smallest kind that serves: nobody reads its colour, and 16 bits of
 * depth part heights a centimetre apart near the viewer.
 */
function shadowSheet(size: number) {
  const depthTexture = new T.DepthTexture(size, size, T.UnsignedShortType);
  depthTexture.compareFunction = T.LessEqualCompare;
  depthTexture.minFilter = depthTexture.magFilter = T.LinearFilter;
  return new T.WebGLRenderTarget(size, size, {
    format: T.RedFormat,
    generateMipmaps: false,
    depthTexture,
  });
}

/** The sun with its shadow maps, and the light of the sky measured from its photograph. */
export function daylight(size: number) {
  const group = new T.Group();
  const suns = [0, 1].map(() => {
    const sun = new T.DirectionalLight();
    sun.castShadow = true;
    sun.shadow.mapSize.set(size, size);
    sun.shadow.autoUpdate = false;
    group.add(sun, sun.target);
    return sun;
  });
  const probe = new T.LightProbe();
  group.add(probe);
  const direction = new T.Vector3(0, 1, 0);
  const placed = suns.map(() => ({ at: new T.Vector3(Infinity), extent: 0 }));
  // Which of the maps no longer show what casts a shadow.
  const stale = [true, true];
  // Which of them were set down elsewhere. These cannot wait.
  const moved = [true, true];
  // Since when each of them waits for what else changes.
  const since = [Infinity, Infinity];
  const basis = new T.Matrix4();
  function place(i: number, x: number, y: number, z: number, extent: number) {
    const sun = suns[i];
    // Whole texels keep the edges still from one placement to the next.
    basis.lookAt(direction, new T.Vector3(), new T.Vector3(0, 1, 0));
    const inverse = basis.clone().transpose();
    const texel = (2 * extent) / size;
    const p = new T.Vector3(x, y, z).applyMatrix4(inverse);
    p.x = Math.round(p.x / texel) * texel;
    p.y = Math.round(p.y / texel) * texel;
    p.applyMatrix4(basis);
    const reach = extent * 1.6 + 260;
    sun.target.position.copy(p);
    sun.position.copy(p).addScaledVector(direction, reach);
    Object.assign(sun.shadow.camera, {
      top: extent,
      bottom: -extent,
      left: -extent,
      right: extent,
      near: 1,
      far: reach * 2,
    });
    Object.assign(sun.shadow.camera.userData, { texel, extent });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = Math.max(0.03, texel * 1.3);
    sun.shadow.bias = -0.35 * (texel / reach) - 0.00004;
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();
    placed[i] = { at: new T.Vector3(x, y, z), extent };
  }
  return {
    group,
    direction,
    color: suns[0].color,
    /** Something that casts a shadow changed. */
    renew() {
      stale.fill(true);
    },
    /**
     * Readies the maps that have to be drawn again, one in each frame unless they start from
     * nothing. While more is `coming` or the view is `moving`, what changed waits for it, though
     * not for long. The wide map waits longer: it takes the most work and only shows further off.
     * Says whether there was one.
     */
    refresh(render: T.WebGLRenderer, coming = false, moving = false) {
      const now = performance.now();
      const due = stale.map((old, i) => {
        if (!old) return false;
        since[i] = Math.min(since[i], now);
        const patience = moving ? patient[i] : coming ? patient[0] : 0;
        return moved[i] || now - since[i] >= patience;
      });
      const first = due.indexOf(true);
      if (first < 0) return false;
      const empty = suns.some((s) => !s.shadow.map);
      suns.forEach(({ shadow }, i) => {
        if (!stale[i] || (i !== first && !empty)) return;
        shadow.map ??= shadowSheet(size);
        shadow.needsUpdate = true;
        stale[i] = moved[i] = false;
        since[i] = Infinity;
      });
      return (render.shadowMap.needsUpdate = true);
    },
    /** Moves the shadow maps to the view. */
    follow(x: number, y: number, z: number, range: number) {
      const extents = [
        T.MathUtils.clamp(range * 0.62, 42, 900),
        T.MathUtils.clamp(range * 3.4, 420, 3400),
      ];
      const spot = new T.Vector3(x, y, z);
      extents.forEach((e, i) => {
        const { at, extent } = placed[i];
        if (
          at.distanceTo(spot) < extent * 0.22 &&
          e <= extent * 1.25 &&
          e >= extent * 0.7
        )
          return;
        place(i, x, y, z, e);
        stale[i] = moved[i] = true;
      });
    },
    frame(n: number) {
      suns.forEach((sun, i) => (sun.shadow.radius = softness[i] + 16 * n));
    },
    set(sky: Sky, elevation: number, color: string, sun: number, fill: number) {
      const [x, , z] = skies[sky].sun;
      const flat = Math.hypot(x, z);
      const up = T.MathUtils.degToRad(elevation);
      direction.set(
        (x / flat) * Math.cos(up),
        Math.sin(up),
        (z / flat) * Math.cos(up),
      );
      for (const s of suns) {
        s.color.set(color);
        s.intensity = sun;
      }
      // A camera set for daylight sees the shade less blue than it is.
      probe.sh.coefficients.forEach((c, i) => {
        c.fromArray(skies[sky].light[i]);
        c.lerp(
          new T.Vector3().setScalar(c.x * 0.3 + c.y * 0.6 + c.z * 0.1),
          0.8,
        );
      });
      probe.intensity = fill;
      for (const p of placed) p.extent = 0;
    },
  };
}
export type Daylight = ReturnType<typeof daylight>;

/** The photographed sky, drawn behind everything. Brightness is in units of the mean sky. */
export function skyDome(phone: boolean, changed: () => void) {
  const uniforms = {
    photo: { value: null as T.Texture | null },
    peak: { value: 6 },
    haze: { value: new T.Color() },
    strength: { value: 1 },
    tidy: { value: 0 },
  };
  const dome = new T.Mesh(
    new T.SphereGeometry(1, 48, 24),
    new T.ShaderMaterial({
      uniforms,
      side: T.BackSide,
      depthWrite: false,
      depthTest: true,
      vertexShader: `
        varying vec3 way;
        void main() {
          way = position;
          vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1. );
          gl_Position = p.xyww;
        }`,
      fragmentShader: `
        uniform sampler2D photo;
        uniform float peak, strength, tidy;
        uniform vec3 haze;
        varying vec3 way;
        void main() {
          vec3 d = normalize( way );
          vec2 uv = vec2( atan( d.x, -d.z ) / 6.2831853 + .5, clamp( asin( clamp( d.y, 0., 1. ) ) / 1.5707963, .002, .998 ) );
          vec3 light = pow( textureLod( photo, uv, 0. ).rgb, vec3( 2.2 ) ) * peak;
          light = mix( haze, light, smoothstep( -.004, .075, d.y ) );
          // Clouds low in the photo are a little mauve.
          light.g *= 1. + .045 * tidy * ( 1. - smoothstep( .1, .6, d.y ) );
          // The picture keeps few bits for each colour, and a smooth sky would show the steps.
          float grain = fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - .5;
          gl_FragColor = vec4( light * strength * ( 1. + .03 * grain ), 1. );
        }`,
    }),
  );
  dome.frustumCulled = false;
  dome.renderOrder = 100;
  dome.castShadow = dome.receiveShadow = false;
  const photos = new Map<Sky, T.Texture>();
  return Object.assign(dome, {
    uniforms,
    async show(sky: Sky) {
      uniforms.peak.value = skies[sky].peak;
      uniforms.tidy.value = sky === "summer" ? 1 : 0;
      uniforms.haze.value.fromArray(skies[sky].horizon);
      if (sky === "summer") uniforms.haze.value.setRGB(0.9, 1.03, 1.2);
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
  });
}
