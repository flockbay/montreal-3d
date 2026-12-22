import * as T from "three";

// The order of the tiles in /textures/walls.webp.
export const surfaces = [
  "smooth_brick",
  "rough_brick",
  "mixed_brick",
  "long_brick",
  "painted_brick",
  "cut_stone",
  "rough_stone",
  "stucco",
  "siding",
  "panel",
];
const metres = 2.44;

export async function wallSurfaces(url = "/textures/walls.webp") {
  const image = await new T.ImageLoader().loadAsync(url);
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ink = canvas.getContext("2d", { willReadFrequently: true })!;
  ink.drawImage(image, 0, 0);
  const pixels = ink.getImageData(0, 0, image.width, image.height).data;
  const tiles = new T.DataArrayTexture(
    new Uint8Array(pixels.buffer),
    image.width,
    image.width,
    image.height / image.width,
  );
  tiles.colorSpace = T.SRGBColorSpace;
  tiles.wrapS = tiles.wrapT = T.RepeatWrapping;
  tiles.magFilter = T.LinearFilter;
  tiles.minFilter = T.LinearMipmapLinearFilter;
  tiles.generateMipmaps = true;
  tiles.anisotropy = 4;
  tiles.needsUpdate = true;
  return surfaceMaterial(tiles);
}

// Each box names its own tile, so one draw covers walls of every material.
export function surfaceMaterial(tiles: T.DataArrayTexture) {
  const material = new T.MeshLambertMaterial();
  material.addEventListener("dispose", () => tiles.dispose());
  material.onBeforeCompile = (shader) => {
    shader.uniforms.tiles = { value: tiles };
    shader.vertexShader =
      "attribute float surface;\nvarying vec2 wallSpot;\nflat varying float wallTile;\n" +
      shader.vertexShader.replace(
        "#include <uv_vertex>",
        `#include <uv_vertex>
        vec3 spot=(instanceMatrix*vec4(position,1.)).xyz;
        // The returns of a box run along its depth, its top and bottom along both.
        vec3 along=normalize(abs(normal.x)>.5 ? instanceMatrix[2].xyz : instanceMatrix[0].xyz);
        float rise=abs(normal.y)>.5 ? dot(spot,normalize(instanceMatrix[2].xyz)) : -spot.y;
        wallSpot=vec2(dot(spot,along),rise)/${metres};
        wallTile=surface;`,
      );
    shader.fragmentShader =
      "precision mediump sampler2DArray;\nuniform sampler2DArray tiles;\nvarying vec2 wallSpot;\nflat varying float wallTile;\n" +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        // A tile averages half of full scale, so twice its value keeps the wall's own colour.
        "diffuseColor.rgb*=2.*texture(tiles,vec3(wallSpot,wallTile)).rgb;",
      );
  };
  return material;
}
