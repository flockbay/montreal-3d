import * as T from "three";
import { cityLights } from "./cityLights.ts";
import type { CarLamps } from "./carLamps.ts";
import { corners, glowMaterial, measured } from "./cityLamps.ts";

/** Something on its way with its lamps on. */
export type Lit = {
  x: number;
  y: number;
  z: number;
  heading: number;
  /** How the road rises ahead. */
  slope: number;
  /** How it rises to the right. */
  lean: number;
  /** Those of its right side. A bicycle has one at each end, in the middle. */
  lamps: CarLamps;
  braking: boolean;
  /** The one whose beams every surface knows about. */
  own?: boolean;
  /** How bright its lamps still are: front right, front left, rear right, rear left. All are when it says nothing. */
  shine?: readonly number[];
};

/** On the handlebar and under the saddle. */
export const bicycleLamps: CarLamps = { front: [0.62, 0.95, 0, 0], rear: [-0.62, 0.71, 0, 0] };

/** The lamps of the traffic as one sees them, and the light that they throw on the road. */
export function carLights(limit: number, snow: { value: number }) {
  const place = new T.InstancedBufferAttribute(new Float32Array(limit * 4), 4),
    pose = new T.InstancedBufferAttribute(new Float32Array(limit * 4), 4),
    front = new T.InstancedBufferAttribute(new Float32Array(limit * 4), 4),
    rear = new T.InstancedBufferAttribute(new Float32Array(limit * 4), 4),
    alight = new T.InstancedBufferAttribute(new Float32Array(limit * 4), 4);
  const each = { place, pose, front, rear, alight };
  for (const a of Object.values(each)) a.setUsage(T.DynamicDrawUsage);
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
  for (const [name, a] of Object.entries(each)) glow.setAttribute(name, a);
  const spots = glowMaterial(`
    attribute vec4 place, pose, front, rear, alight;
    attribute vec2 end;
    void main() {
      vec4 lamp = end.x > 0. ? front : rear;
      bool bicycle = lamp.z < .1;
      vec3 p = lamp.xyz * vec3( 1., 1., end.y );
      // Leans with the road the way the body does.
      p.xy = vec2( p.x - p.y * pose.x, p.y + p.x * pose.x );
      p.zy = vec2( p.z - p.y * pose.y, p.y + p.z * pose.y );
      vec2 ahead = vec2( cos( place.w ), -sin( place.w ) ), aside = vec2( -ahead.y, ahead.x );
      vec2 flat_ = ahead * p.x + aside * p.z;
      vec3 where = place.xyz + vec3( flat_.x, p.y, flat_.y );
      vec3 to = normalize( cameraPosition - where );
      float seen = max( 0., dot( to.xz, ahead * end.x ) );
      // Its glass faces out and wraps around the corner. The body hides it from the other side.
      vec2 facing = ahead * end.x * cos( lamp.w ) + aside * end.y * sin( lamp.w );
      float open = smoothstep( 0., .6, dot( to.xz, facing ) );
      vec3 colour = end.x > 0.
        ? vec3( 1., .95, .87 ) * ( bicycle ? 1.6 : 5. ) * ( .12 + .88 * pow( seen, 6. ) )
        : vec3( 1., .035, .02 ) * ( bicycle ? 1.4 * step( .4, fract( nightNow.w * 1.6 ) ) : .9 + 2.2 * pose.z );
      vec2 pair = end.x > 0. ? alight.xy : alight.zw;
      colour *= open * ( end.y > 0. ? pair.x : pair.y );
      shine( where, ( bicycle ? .5 : end.x > 0. ? 1.5 : .75 ), bicycle ? .035 : .07, colour * nightNow.x );
    }`, true);
  const lamps = new T.Mesh(glow, spots);
  measured(lamps, spots);
  lamps.renderOrder = 111;
  lamps.name = "car lamps";

  const ground = corners();
  for (const name of ["place", "pose", "front", "alight"] as const) ground.setAttribute(name, each[name]);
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
      attribute vec4 place, pose, front, alight;
      varying vec2 at;
      varying float half_;
      varying vec2 fronts;
      void main() {
        float reach = front.z < .1 ? 7. : 27.;
        at = vec2( .4 + ( position.x * .5 + .5 ) * reach, position.y * reach * .28 );
        half_ = front.z;
        fronts = alight.xy;
        vec2 ahead = vec2( cos( place.w ), -sin( place.w ) );
        vec2 out_ = ahead * ( front.x + at.x ) + vec2( -ahead.y, ahead.x ) * at.y;
        // Whoever drives the first one sees its light on everything instead.
        gl_Position = pose.w > .5 ? vec4( 2., 2., 2., 1. ) : projectionMatrix * viewMatrix * vec4( place.xyz + vec3( out_.x, pose.x * ( front.x + at.x ) + .03, out_.y ), 1. );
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
        const { x, y, z, heading, slope, lean, lamps: at, braking, own, shine } = all[i];
        place.setXYZW(i, x, y, z, heading);
        pose.setXYZW(i, slope, lean, Number(braking), Number(own ?? false));
        front.setXYZW(i, ...at.front);
        rear.setXYZW(i, ...at.rear);
        alight.setXYZW(i, shine?.[0] ?? 1, shine?.[1] ?? 1, shine?.[2] ?? 1, shine?.[3] ?? 1);
      }
      for (const a of Object.values(each)) {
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
  const [ahead, up, half] = at.lamps.front,
    off = right && left ? 0 : right ? half : -half;
  const c = Math.cos(at.heading),
    s = -Math.sin(at.heading),
    flat = 1 / Math.hypot(1, at.slope);
  beamFrom.value[0] = at.x + c * ahead - s * off;
  beamFrom.value[1] = at.y + up + at.slope * ahead;
  beamFrom.value[2] = at.z + s * ahead + c * off;
  beamAim.value.set([c * flat, at.slope * flat, s * flat, off ? 0 : half]);
}
