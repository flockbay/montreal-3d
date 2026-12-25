import * as T from "three";
import type { Chore } from "./chores.ts";
import { cityLights, fillMap } from "./cityLights.ts";
import { fieldSize, headOf, lampField, wide, type Lamp, type Spill } from "./lampField.ts";

/** Spots of light that never get smaller than a point of the picture, with a soft ring around them. */
export function glowMaterial(vertex: string) {
  return new T.ShaderMaterial({
    uniforms: { ...cityLights, view: { value: new T.Vector2(1, 1) } },
    transparent: true,
    depthWrite: false,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    vertexShader: `
      uniform vec4 nightNow;
      uniform vec2 view;
      varying vec2 at;
      varying vec3 light;
      varying float core;
      // Turns a square to the eye. \`size\` is the ring's reach in metres, \`heart\` that of the lamp itself.
      void shine( vec3 where, float size, float heart, vec3 colour ) {
        vec4 p = viewMatrix * vec4( where, 1. );
        // A little closer than the lamp, whose own glass would hide half of it.
        p.xyz *= 1. - min( .5, .35 / max( .5, -p.z ) );
        float pixel = -p.z * 2. / ( projectionMatrix[ 1 ][ 1 ] * view.y );
        float wide = max( size, pixel * 2.6 );
        core = max( heart, pixel * .75 ) / wide;
        at = position.xy;
        light = colour * min( 1., size / wide );
        p.xy += position.xy * wide;
        gl_Position = projectionMatrix * p;
      }
      ${vertex}`,
    fragmentShader: `
      varying vec2 at;
      varying vec3 light;
      varying float core;
      void main() {
        float r = length( at );
        if ( r > 1. ) discard;
        float ring = ( 1. - r ) * ( 1. - r );
        gl_FragColor = vec4( light * ( .075 * ring * ring + 1. - smoothstep( core * .5, core * 1.3, r ) ), 1. );
      }`,
  });
}
export const corners = () => {
  const shape = new T.InstancedBufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  shape.setIndex([0, 1, 2, 0, 2, 3]);
  return shape;
};
const size = new T.Vector2();
/** Tells spots of light how many points the picture has. */
export function measured(mesh: T.Mesh, material: T.ShaderMaterial) {
  mesh.onBeforeRender = (render) => {
    const target = render.getRenderTarget();
    if (target) material.uniforms.view.value.set(target.width, target.height);
    else material.uniforms.view.value.copy(render.getDrawingBufferSize(size));
  };
}

/** The street lamps of the district: their light on everything around, and the lamps themselves from afar. */
export function cityLamps(lamps: readonly Lamp[], ground: (x: number, z: number) => number, rise: number) {
  const field = lampField(lamps, ground);
  const near = cityLights.lampNear.value,
    far = cityLights.lampFar.value;
  let survey: Chore | undefined = field.survey(),
    tile: ReturnType<typeof field.fill> | undefined,
    begun = false;
  const shape = corners();
  const heads = new Float32Array(lamps.length * 3);
  lamps.forEach((lamp, i) => {
    const { x, z, up } = headOf(lamp);
    heads.set([x, ground(lamp[0], lamp[1]) + rise + up - 0.1, z], i * 3);
  });
  shape.setAttribute("head", new T.InstancedBufferAttribute(heads, 3));
  shape.instanceCount = lamps.length;
  const material = glowMaterial(`
    attribute vec3 head;
    void main() {
      vec3 to = cameraPosition - head;
      float away = length( to );
      // The lens looks down: from above one only sees what the road gives back.
      float below = mix( .16, 1., smoothstep( .25, -.35, to.y / away ) );
      shine( head, 1.5, .16, vec3( 1., .74, .47 ) * 3.2 * nightNow.x * below * exp( -away / 5200. ) );
    }`);
  const mesh = new T.Mesh(shape, material);
  measured(mesh, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 110;
  mesh.name = "lamp glow";
  return Object.assign(mesh, {
    spill: field.spill,
    /**
     * Rolls the light out around the viewer, for some milliseconds at the most. Says whether more
     * of it shows now.
     */
    follow(x: number, z: number, most: number) {
      mesh.visible = cityLights.nightNow.value[0] > 0;
      const until = performance.now() + most;
      let more = false;
      const at = cityLights.lampAt.value;
      do {
        if (survey) {
          if (!survey.next().done) continue;
          survey = undefined;
          fillMap(far, field.far, wide.width, wide.height);
          more = true;
          continue;
        }
        const wanted = tile ? undefined : field.missing(x, z);
        if (!tile && !wanted) break;
        tile ??= field.fill(...wanted!.tile);
        const { done, value } = tile.next();
        if (!done) continue;
        tile = undefined;
        more = true;
        if (!begun) {
          begun = true;
          fillMap(near, field.near, fieldSize, fieldSize);
          continue;
        }
        const [left, top] = value;
        for (let v = 0; v < field.tile; v++) near.addUpdateRange(((top + v) * fieldSize + left) * 4, field.tile * 4);
        near.needsUpdate = true;
      } while (performance.now() < until);
      at[0] = x;
      at[1] = z;
      at[2] = Math.max(1, Math.min(fieldSize / 2 - field.tile / 2, field.missing(x, z)?.away ?? Infinity));
      return more;
    },
    dispose() {
      shape.dispose();
      material.dispose();
    },
  });
}
export type CityLamps = ReturnType<typeof cityLamps>;
export type { Spill };
