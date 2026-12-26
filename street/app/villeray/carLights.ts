import * as T from "three";
import { cityLights } from "./cityLights.ts";
import { corners, glowMaterial, measured } from "./cityLamps.ts";

/** Something on its way with its lamps on. `wide` is 0 for a bicycle, which has one lamp at each end. */
export type Lit = {
  x: number;
  y: number;
  z: number;
  heading: number;
  /** How the road rises ahead. */
  slope: number;
  long: number;
  wide: number;
  tall: number;
  braking: boolean;
  /** The one whose beams every surface knows about. */
  own?: boolean;
  /** How bright its lamps still are: front right, front left, rear right, rear left. All are when it says nothing. */
  shine?: readonly number[];
};

/** The lamps of the traffic as one sees them, and the light that they throw on the road. */
export function carLights(limit: number, snow: { value: number }) {
  const place = new T.InstancedBufferAttribute(new Float32Array(limit * 4), 4),
    kind = new T.InstancedBufferAttribute(new Float32Array(limit * 4), 4);
  const alight = new T.InstancedBufferAttribute(new Float32Array(limit * 4), 4);
  for (const a of [place, kind, alight]) a.setUsage(T.DynamicDrawUsage);
  const glow = corners();
  // Four lamps for each: which end and which side.
  const ends = [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ],
    square = [-1, -1, 1, -1, 1, 1, -1, 1];
  glow.setAttribute(
    "position",
    new T.Float32BufferAttribute(ends.flatMap(() => [0, 1, 2, 3].flatMap((k) => [square[k * 2], square[k * 2 + 1], 0])), 3),
  );
  glow.setAttribute("end", new T.Float32BufferAttribute(ends.flatMap((e) => [e, e, e, e].flat()), 2));
  glow.setIndex(ends.flatMap((_, n) => [0, 1, 2, 0, 2, 3].map((k) => n * 4 + k)));
  glow.setAttribute("place", place);
  glow.setAttribute("kind", kind);
  glow.setAttribute("alight", alight);
  const spots = glowMaterial(`
    attribute vec4 place, kind, alight;
    attribute vec2 end;
    void main() {
      vec2 ahead = vec2( cos( place.w ), -sin( place.w ) );
      bool bicycle = kind.y < .1;
      float tall = fract( kind.w ) * 10. * ( bicycle ? ( end.x > 0. ? .56 : .42 ) : end.x > 0. ? .44 : .55 );
      // Lamps wrap around corners that are rounder than the box around a car.
      vec2 out_ = ahead * end.x * ( bicycle ? kind.x : kind.x - ( end.x > 0. ? .2 : .12 ) ) + vec2( -ahead.y, ahead.x ) * end.y * kind.y * .74;
      vec3 where = place.xyz + vec3( out_.x, tall + kind.z * end.x * kind.x, out_.y );
      vec3 to = normalize( cameraPosition - where );
      float seen = max( 0., dot( to.xz, ahead * end.x ) );
      float braking = step( .99, mod( kind.w, 2. ) );
      vec3 colour = end.x > 0.
        ? vec3( 1., .95, .87 ) * ( bicycle ? 1.6 : 5. ) * ( .12 + .88 * pow( seen, 6. ) )
        : vec3( 1., .035, .02 ) * ( bicycle ? 1.4 * step( .4, fract( nightNow.w * 1.6 ) ) : .9 + 2.2 * braking ) * seen;
      vec2 pair = end.x > 0. ? alight.xy : alight.zw;
      colour *= end.y > 0. ? pair.x : pair.y;
      shine( where, ( bicycle ? .5 : end.x > 0. ? 1.5 : .75 ), bicycle ? .035 : .07, colour * nightNow.x );
    }`);
  const lamps = new T.Mesh(glow, spots);
  measured(lamps, spots);
  lamps.renderOrder = 111;
  lamps.name = "car lamps";

  const ground = corners();
  ground.setAttribute("place", place);
  ground.setAttribute("kind", kind);
  ground.setAttribute("alight", alight);
  const pool = new T.ShaderMaterial({
    uniforms: { ...cityLights, snow },
    transparent: true,
    depthWrite: false,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -16,
    vertexShader: `
      attribute vec4 place, kind, alight;
      varying vec2 at;
      varying float half_;
      varying vec2 fronts;
      void main() {
        float reach = kind.y < .1 ? 7. : 27.;
        at = vec2( .4 + ( position.x * .5 + .5 ) * reach, position.y * reach * .28 );
        half_ = kind.y * .76;
        fronts = alight.xy;
        vec2 ahead = vec2( cos( place.w ), -sin( place.w ) );
        vec2 out_ = ahead * ( kind.x + at.x ) + vec2( -ahead.y, ahead.x ) * at.y;
        // Whoever drives the first one sees its light on everything instead.
        gl_Position = kind.w > 1.99 ? vec4( 2., 2., 2., 1. ) : projectionMatrix * viewMatrix * vec4( place.xyz + vec3( out_.x, kind.z * ( kind.x + at.x ) + .03, out_.y ), 1. );
      }`,
    fragmentShader: `
      uniform vec4 nightNow;
      uniform float snow;
      varying vec2 at;
      varying float half_;
      varying vec2 fronts;
      void main() {
        float reach = half_ < .1 ? 7. : 27., far = at.x / reach;
        float turn = ( abs( at.y ) - half_ * .6 ) / ( at.x + 1.6 );
        float pool = exp( -turn * turn * 26. ) * smoothstep( 0., .09, far ) * ( 1. - far ) * ( 1. - far ) / ( .35 + 1.6 * far );
        pool *= 1. - smoothstep( .8, 1., abs( at.y ) / ( reach * .28 ) );
        gl_FragColor = vec4( vec3( 1., .93, .82 ) * mix( .045, .16, snow ) * ( half_ < .1 ? .45 : 1. ) * pool * mix( fronts.y, fronts.x, smoothstep( -half_ - .01, half_ + .01, at.y ) ) * nightNow.x, 1. );
      }`,
  });
  const pools = new T.Mesh(ground, pool);
  pools.renderOrder = 3;
  pools.name = "car beams";
  const group = new T.Group();
  for (const mesh of [lamps, pools]) {
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return Object.assign(group, {
    draw(all: Lit[]) {
      const count = cityLights.nightNow.value[0] > 0 ? Math.min(limit, all.length) : 0;
      lamps.visible = pools.visible = count > 0;
      glow.instanceCount = ground.instanceCount = count;
      if (!count) return;
      for (let i = 0; i < count; i++) {
        const { x, y, z, heading, slope, long, wide, tall, braking, own, shine } = all[i];
        place.setXYZW(i, x, y, z, heading);
        // Its height takes the place behind the point, in tens of metres.
        kind.setXYZW(i, long, wide, slope, Number(braking) + (own ? 2 : 0) + Math.min(0.9, tall / 10));
        alight.setXYZW(i, shine?.[0] ?? 1, shine?.[1] ?? 1, shine?.[2] ?? 1, shine?.[3] ?? 1);
      }
      for (const a of [place, kind, alight]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, count * 4);
        a.needsUpdate = true;
      }
    },
    dispose() {
      for (const part of [glow, ground, spots, pool]) part.dispose();
    },
  });
}
/** Turns the headlights of the car that someone drives to where it stands, or off without one. */
export function aimBeams(at?: Omit<Lit, "braking">) {
  const { beamFrom, beamAim, nightNow } = cityLights;
  const [right, left] = at ? (at.shine ?? [1, 1]) : [0, 0];
  beamFrom.value[3] = nightNow.value[0] * (right + left) * 0.5;
  if (!at || !beamFrom.value[3]) return;
  // A single lamp throws both spots from where it sits.
  const half = at.wide * 0.76,
    off = right && left ? 0 : right ? half : -half;
  const c = Math.cos(at.heading),
    s = -Math.sin(at.heading),
    flat = 1 / Math.hypot(1, at.slope);
  beamFrom.value[0] = at.x + c * at.long - s * off;
  beamFrom.value[1] = at.y + at.tall * 0.44 + at.slope * at.long;
  beamFrom.value[2] = at.z + s * at.long + c * off;
  beamAim.value.set([c * flat, at.slope * flat, s * flat, off ? 0 : half]);
}
