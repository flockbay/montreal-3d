import * as T from "three";

/** Lets dust, and snow in winter, lie on every face of a material that looks up: treads, rails, sills and ledges. */
export function takeSnow<M extends T.Material>(
  material: M,
  snow: { value: number },
) {
  const compile = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + "/snow";
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.uniforms.fallen = snow;
    shader.vertexShader =
      "varying float skyward; varying vec3 snowAt;\n" +
      shader.vertexShader
        .replace(
          "#include <defaultnormal_vertex>",
          `#include <defaultnormal_vertex>
          skyward=normalize((vec4(transformedNormal,0.)*viewMatrix).xyz).y;`,
        )
        .replace(
          "#include <project_vertex>",
          `#include <project_vertex>
          vec4 lies=vec4(transformed,1.);
          #ifdef USE_INSTANCING
            lies=instanceMatrix*lies;
          #endif
          snowAt=(modelMatrix*lies).xyz;`,
        );
    shader.fragmentShader =
      "#define SNOW_FALLS\nuniform float fallen; varying float skyward; varying vec3 snowAt;\n" +
      shader.fragmentShader.replace(
        "#include <alphamap_fragment>",
        `
        float faces=skyward*(gl_FrontFacing?1.:-1.);
        // Dust and rain dull the paint that looks up.
        float dusty=smoothstep(.6,.95,faces);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1))),diffuseColor.rgb,.45)*.52+.01,dusty);
        if(fallen>0.){
          vec2 q=snowAt.xz*vec2(1.,.93)+snowAt.zx*vec2(.37,-.41);
          float drift=sin(q.x*7.3+2.1*sin(q.y*3.1))*sin(q.y*8.7+1.7*sin(q.x*4.3))+.6*sin(q.x*23.+3.*sin(q.y*9.))*sin(q.y*27.);
          float lies=smoothstep(.55,.8,faces+drift*.06)*smoothstep(-1.7,-1.25,drift);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.88,.905,.94)*(.97+.03*drift),fallen*lies*.95);
        }`,
      );
  };
  return material;
}
