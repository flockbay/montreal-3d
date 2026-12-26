import * as T from "three";
import { breaksAt } from "./strength.ts";

/** The energy in kilojoules from which an outside stair gives way a little. It never breaks. */
export const stairBends = 45;
const most = 6;

/** How far something is pushed in by a blow, in metres. */
export const bentBy = (hard: number, mass: number) =>
  hard < breaksAt({ energy: stairBends }, mass) ? 0 : Math.min(0.3, 0.1 + (0.5 * mass * hard * hard - stairBends) * 0.0016);

/** Stairs that were pushed in where a car hit them. The shader of whatever they are drawn with moves its points there. */
export function bends() {
  const places = Array.from({ length: most }, () => new T.Vector3()),
    pushes = Array.from({ length: most }, () => new T.Vector3());
  let held: { at: T.Vector3; push: T.Vector3 }[] = [];
  const count = { value: 0 };
  const show = () => {
    count.value = held.length;
    held.forEach(({ at, push }, i) => {
      places[i].copy(at);
      pushes[i].copy(push);
    });
  };
  return {
    count,
    pushes,
    /** Pushes in what stands at a place, along a way on the ground. Returns how to straighten it. */
    push(x: number, y: number, z: number, [u, w]: readonly [number, number], deep: number) {
      const one = { at: new T.Vector3(x, y, z), push: new T.Vector3(u * deep, -deep * 0.2, w * deep) };
      held = [...held, one].slice(-most);
      show();
      return () => {
        held = held.filter((other) => other !== one);
        show();
      };
    },
    /** Lets a material follow. */
    take<M extends T.Material>(material: M) {
      const compile = material.onBeforeCompile,
        key = material.customProgramCacheKey();
      material.customProgramCacheKey = () => key + "/bends";
      material.onBeforeCompile = (shader, renderer) => {
        compile.call(material, shader, renderer);
        Object.assign(shader.uniforms, { bendCount: count, bendAt: { value: places }, bendPush: { value: pushes } });
        shader.vertexShader =
          `uniform int bendCount; uniform vec3 bendAt[${most}]; uniform vec3 bendPush[${most}];\n` +
          shader.vertexShader.replace(
            "#include <project_vertex>",
            `#include <project_vertex>
            if (bendCount>0) {
              vec4 stands=vec4(transformed,1.);
              #ifdef USE_INSTANCING
                stands=instanceMatrix*stands;
              #endif
              stands=modelMatrix*stands;
              vec3 pushed=vec3(0.);
              for (int i=0;i<${most};i++) {
                if (i>=bendCount) break;
                pushed+=bendPush[i]*(1.-smoothstep(.25,1.5,distance(stands.xyz,bendAt[i])));
              }
              mvPosition.xyz+=(viewMatrix*vec4(pushed,0.)).xyz;
              gl_Position=projectionMatrix*mvPosition;
            }`,
          );
      };
      return material;
    },
  };
}
export type Bends = ReturnType<typeof bends>;
