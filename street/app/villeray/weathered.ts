import * as T from "three";

/** Lets every corner of a surface have its own finish, and snow lie on what faces up. */
export function weathered<M extends T.MeshStandardMaterial>(material: M, snow: { value: number }) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.snow = snow;
    shader.vertexShader =
      "attribute vec3 finish; varying vec3 stuff; varying float up; varying vec3 spotAt;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nstuff=finish; up=normal.y; spotAt=position;",
      );
    shader.fragmentShader =
      "uniform float snow; varying vec3 stuff; varying float up; varying vec3 spotAt;\n" +
      shader.fragmentShader
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          vec3 lit=diffuseColor.rgb*stuff.z;
          float wear=sin(spotAt.x*31.)*sin(spotAt.y*9.7+spotAt.x*3.)*sin(spotAt.z*29.);
          diffuseColor.rgb*=1.+.09*wear*step(stuff.x,.99);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.81,.88),snow*smoothstep(.55,.8,up)*step(stuff.x,.99));`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          "float roughnessFactor=stuff.x;",
        )
        .replace(
          "#include <metalnessmap_fragment>",
          "float metalnessFactor=stuff.y;",
        )
        .replace(
          "#include <emissivemap_fragment>",
          // Faint lamps by day are plain ones at night.
          "totalEmissiveRadiance+=lit*(1.+7.*nightNow.x*step(stuff.z,.99));",
        )
        .replace(
          "#include <lights_fragment_maps>",
          T.ShaderChunk.lights_fragment_maps.replace(
            "iblIrradiance += getIBLIrradiance( geometryNormal );",
            "",
          ),
        );
  };
  return material;
}

/** The sheet of a road sign, whose beads of glass throw headlights back at the driver. */
export function beaded(material: T.MeshLambertMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      "totalEmissiveRadiance+=thrownBack(diffuseColor.rgb,-vViewPosition);",
    );
  };
  material.customProgramCacheKey = () => "beaded";
  return material;
}
