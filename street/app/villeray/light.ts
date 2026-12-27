import * as T from "three";
import "./cityLights.ts";
import type { Evening } from "./evening.ts";
import { facing } from "./depths.ts";
import { shadowSheets } from "./shadowCast.ts";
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
// Of all its shadows, three.js forgets for these alone that a bias turns around with the depths.
T.ShaderChunk.shadowmap_pars_fragment = T.ShaderChunk.shadowmap_pars_fragment
  .replace(
    "shadowCoord.z += shadowBias;",
    `#ifdef USE_REVERSED_DEPTH_BUFFER
      shadowCoord.z -= shadowBias;
    #else
      shadowCoord.z += shadowBias;
    #endif`,
  )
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

// Seconds between two drawings of the near and the wide map as the sun moves on, at the least.
const pauses = [0.3, 2.4];
/** How far the sun may move before a shadow shows it: less when low, as shadows then run fast. */
const steady = (height: number, i: number) =>
  T.MathUtils.clamp(0.019 * height * height, 0.0009, 0.008) * (i ? 3.5 : 1);

/** Where something stands along the horizon: clockwise from the north, as on a compass. */
export const headingOf = ([x, , z]: readonly number[]) => Math.atan2(x, -z);

/** Coefficients of light from all around, turned about the vertical. */
export function turned(from: T.Vector3[], angle: number, to: T.Vector3[]) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  to[0].copy(from[0]);
  to[1].copy(from[1]);
  for (const k of ["x", "y", "z"] as const) {
    // From -z towards +x, as headings on a compass go.
    const [z, x] = [from[2][k], from[3][k]];
    to[2][k] = z * c + x * s;
    to[3][k] = x * c - z * s;
    const [xy, yz, zz, xz, xxyy] = [4, 5, 6, 7, 8].map((i) => from[i][k]);
    to[4][k] = xy * c - yz * s;
    to[5][k] = yz * c + xy * s;
    // The rest as a square of numbers, turned from both sides.
    const [p, q, r] = [xxyy * 0.546274 - zz * 0.315392, zz * 0.630784, xz * 0.546274];
    const y = -xxyy * 0.546274 - zz * 0.315392;
    const xx = p * c * c - 2 * r * c * s + q * s * s,
      zz2 = p * s * s + 2 * r * c * s + q * c * c,
      xz2 = (p - q) * c * s + r * (c * c - s * s);
    to[6][k] = zz2 / 0.630784;
    to[7][k] = xz2 / 0.546274;
    to[8][k] = (xx - y) / 1.092548;
  }
  return to;
}

/** The sun with its shadow maps, and the light of the sky measured from its photograph. */
export function daylight(size: number, down = false) {
  // A shader for a streamed part needs only this scene to discover every light.
  const group = new T.Scene();
  const suns = [0, 1].map(() => {
    const sun = new T.DirectionalLight();
    sun.castShadow = true;
    sun.shadow.mapSize.set(size, size);
    sun.shadow.autoUpdate = false;
    facing(sun.shadow.camera, down);
    group.add(sun, sun.target);
    return sun;
  });
  const probe = new T.LightProbe();
  group.add(probe);
  const direction = new T.Vector3(0, 1, 0);
  const placed = suns.map(() => ({
    at: new T.Vector3(Infinity),
    extent: 0,
    reach: 1,
    lift: { normalBias: 0.03, bias: 0 },
  }));
  const sheets = shadowSheets(size, down);
  // Where the sun stood when each map was last asked for, and when that was.
  const shown = suns.map(() => ({ way: new T.Vector3(), at: -Infinity }));
  // Which maps show nothing of the place where the viewer is now.
  const lost = [true, true];
  // What a visit opens with, before the hour does anything to it.
  const usual = { colour: new T.Color(1, 1, 1), power: 1, fill: 1, light: Array.from({ length: 9 }, () => new T.Vector3()) };
  const around = Array.from({ length: 9 }, () => new T.Vector3());
  let casts = true,
    beside = 1;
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
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();
    placed[i] = {
      at: new T.Vector3(x, y, z),
      extent,
      reach,
      lift: { normalBias: Math.max(0.03, texel * 1.3), bias: -0.35 * (texel / reach) - 0.00004 },
    };
  }
  let photographed: number[] = [0, 1, 0];
  return {
    group,
    direction,
    /** Where the sun stands in the photograph of the sky. */
    get photographed() {
      return photographed;
    },
    color: suns[0].color,
    /** Something that casts a shadow changed. */
    renew() {
      stale.fill(true);
    },
    /**
     * Readies the maps that have to be drawn again, one in each frame unless they start from
     * nothing. While more is `coming` or the view is `moving`, what changed waits for it, though
     * not for long. The wide map waits longer: it takes the most work and only shows further off.
     * On the move a map is drawn a part in each frame, out of sight. Says whether one is drawn whole.
     */
    refresh(render: T.WebGLRenderer, coming = false, moving = false) {
      const now = performance.now();
      if (sheets.busy) {
        // Whoever arrives somewhere else has no use for the rest of it.
        if (moving && !lost.includes(true)) {
          render.shadowMap.needsUpdate = true;
          return false;
        }
        const left = sheets.drop();
        if (left >= 0) stale[left] = moved[left] = true;
      }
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
        shadow.map ??= sheets.sheet();
        shadow.needsUpdate = true;
        shown[i].way.copy(direction);
        shown[i].at = now;
        stale[i] = moved[i] = false;
        since[i] = Infinity;
      });
      render.shadowMap.needsUpdate = true;
      if (moving && !empty && !lost[first]) {
        sheets.begin(first, suns[first], placed[first].lift);
        return false;
      }
      suns.forEach(({ shadow }, i) => {
        if (!shadow.needsUpdate) return;
        Object.assign(shadow, placed[i].lift);
        lost[i] = false;
      });
      return true;
    },
    /** Draws the maps that `refresh` asked for. Called while a picture begins. */
    cast: sheets.cast,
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
        ) {
          const { way, at } = shown[i];
          if (!casts || way.angleTo(direction) < steady(direction.y, i) || performance.now() - at < pauses[i] * 1000) return;
        } else if (!(at.distanceTo(spot) < extent * 0.9 && e < extent * 2)) lost[i] = true;
        place(i, x, y, z, e);
        stale[i] = moved[i] = true;
      });
    },
    frame(n: number) {
      suns.forEach((sun, i) => (sun.shadow.radius = softness[i] + 16 * n));
    },
    set(sky: Sky, elevation: number, color: string, sun: number, fill: number) {
      photographed = skies[sky].sun;
      const [x, , z] = photographed;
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
      usual.colour.set(color);
      usual.power = sun;
      usual.fill = fill;
      // A camera set for daylight sees the shade less blue than it is.
      probe.sh.coefficients.forEach((c, i) => {
        c.fromArray(skies[sky].light[i]);
        c.lerp(
          new T.Vector3().setScalar(c.x * 0.3 + c.y * 0.6 + c.z * 0.1),
          0.8,
        );
      });
      probe.intensity = fill;
      probe.sh.coefficients.forEach((c, i) => usual.light[i].copy(c));
      for (const p of placed) p.extent = 0;
    },
    /** The light of an hour, on top of what was `set`. The sky has `turned` since a visit opened. */
    shine(hour: Evening, angle: number) {
      const { sun, moon, moonlit, tint } = hour;
      const before = direction.y,
        way = direction.clone().fromArray(moonlit ? hour.moonWay : hour.way);
      // Below the horizon nothing casts a shadow, but a shader still wants a sun above the ground.
      way.y = Math.max(way.y, 0.035);
      way.normalize();
      casts = moonlit ? moon > 0.02 : sun[0] > 0.004;
      // The moon takes over from the sun in a moment when neither shines.
      if (way.angleTo(direction) > 0.2 && before) stale.fill(true);
      direction.copy(way);
      suns.forEach((s, i) => {
        // Its strength goes with the colour, which water flashes back.
        const power = (0.045 * moon) / usual.power;
        if (moonlit) s.color.setRGB(0.6 * power, 0.74 * power, power);
        else s.color.setRGB(usual.colour.r * sun[0], usual.colour.g * sun[1], usual.colour.b * sun[2]);
        s.intensity = usual.power;
        s.position.copy(s.target.position).addScaledVector(way, placed[i].reach);
        s.updateMatrixWorld();
      });
      turned(usual.light, angle, around);
      const mean = (usual.light[0].x * 0.3 + usual.light[0].y * 0.6 + usual.light[0].z * 0.1) * hour.own;
      const flat = Math.hypot(hour.way[0], hour.way[2]) || 1,
        low = 0.22 * (1 - hour.night);
      probe.sh.coefficients.forEach((c, i) => {
        const own = [1, 0.3, (low * hour.way[2]) / flat, (low * hour.way[0]) / flat][i] ?? 0;
        c.copy(around[i]).multiplyScalar(1 - hour.own);
        c.x = (c.x + own * mean * (i > 1 ? 1.5 : 1)) * tint[0];
        c.y = (c.y + own * mean) * tint[1];
        c.z = (c.z + own * mean * (i > 1 ? 0.5 : 1)) * tint[2];
      });
      probe.intensity = usual.fill * hour.fill;
      // By day four fifths of the light on a street are the sun's, and lamps fill its shadows.
      const grey = (c: T.Color) => c.r * 0.3 + c.g * 0.6 + c.b * 0.1,
        sunny = (4 * grey(suns[0].color)) / grey(usual.colour) / Math.max(hour.fill, 1e-4);
      beside = Math.min(1, (1.25 * sunny) / (sunny + 1)) * (1 - 0.75 * hour.lamps);
    },
    /** How strong the sun or the moon is beside the rest, next to the opening's: for shadows drawn by hand. */
    get share() {
      return beside;
    },
  };
}
export type Daylight = ReturnType<typeof daylight>;
