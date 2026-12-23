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
  "concrete",
  "boards",
];
// Glass comes after every tile. What hangs behind it is the rest of its number.
export const glazed = 40;
export const metres = 2.44;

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

// Fronts lie in shade half the day. A little more light, with less of the sky's blue in it,
// lets a wall in the shade still show the colour read from its photos.
const evenLight = `#include <aomap_fragment>
          reflectedLight.indirectDiffuse*=1.55*mix(vec3(1.),dot(irradiance,vec3(.3,.6,.1))/irradiance,.6);`;

// A wall's colour is read from its bricks. The joints between them, dust and weather are grey and
// take colour away from a wall seen across the street, most of all from the reddest ones. The
// amounts match patches of the same walls in the city's photos.
const joints = `
vec3 withJoints(vec3 brick) {
  float top=max(brick.r,max(brick.g,brick.b)), low=min(brick.r,min(brick.g,brick.b));
  float rich=(top-low)/max(top,.001);
  float red=smoothstep(.5,.85,(top-brick.g)/max(top-low,.001));
  return mix(brick,dot(brick,vec3(.2126,.7152,.0722))*vec3(1.2,1.1,.96)+.015,.2+.36*rich*red);
}
`;

const behindGlass = `
vec3 behindGlass(int kind) {
  vec2 p=pane, spot=pane*paneSize;
  float near=1.-smoothstep(.004,.03,fwidth(spot.y));
  float slats=1.-near*.32*smoothstep(.55,.95,fract(spot.y/.05));
  float folds=1.-.2*(1.-smoothstep(.01,.05,fwidth(spot.x)))*(.5+.5*sin(spot.x*62.+3.*sin(spot.x*11.)));
  // The reveal shades the top and the sides of whatever hangs inside.
  float edge=min(min(p.x,1.-p.x)*paneSize.x,(1.-p.y)*paneSize.y);
  float shade=.45+.55*smoothstep(0.,.16,edge);
  vec3 room=mix(vec3(.05,.047,.042),vec3(.018,.021,.025),p.y);
  vec3 cloth=vec3(.52,.49,.44);
  if (kind==1) return shade*slats*vec3(.5,.49,.46);
  if (kind==2) return p.y>.42 ? shade*slats*vec3(.5,.49,.46) : room;
  if (kind==3) return abs(p.x-.5)>.27+.03*p.y ? shade*folds*cloth : room;
  if (kind==4) return shade*folds*vec3(.47,.47,.46);
  if (kind==5) return p.y>.6 ? shade*vec3(.55,.52,.46) : room;
  if (kind==6) return room*1.2;
  if (kind==7) return shade*vec3(.33,.35,.35);
  return room;
}
`;

// Each box names its own tile, so one draw covers walls of every material.
export function surfaceMaterial(tiles: T.DataArrayTexture) {
  const material = new T.MeshLambertMaterial();
  material.addEventListener("dispose", () => tiles.dispose());
  material.userData.tiles = tiles;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.tiles = { value: tiles };
    shader.vertexShader =
      "attribute float surface;\nvarying vec2 wallSpot;\nvarying vec2 pane;\nflat varying vec2 paneSize;\nflat varying float wallTile;\n" +
      shader.vertexShader.replace(
        "#include <uv_vertex>",
        `#include <uv_vertex>
        vec3 spot=(instanceMatrix*vec4(position,1.)).xyz;
        // The returns of a box run along its depth, its top and bottom along both.
        vec3 along=normalize(abs(normal.x)>.5 ? instanceMatrix[2].xyz : instanceMatrix[0].xyz);
        float rise=abs(normal.y)>.5 ? dot(spot,normalize(instanceMatrix[2].xyz)) : -spot.y;
        wallSpot=vec2(dot(spot,along),rise)/${metres};
        wallTile=surface;
        pane=uv;
        paneSize=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));`,
      );
    shader.fragmentShader =
      "precision mediump sampler2DArray;\nuniform sampler2DArray tiles;\nvarying vec2 wallSpot;\nvarying vec2 pane;\nflat varying vec2 paneSize;\nflat varying float wallTile;\n" +
      joints +
      behindGlass +
      shader.fragmentShader
        .replace(
          "#include <map_fragment>",
          // A tile averages half of full scale, so twice its value keeps the wall's own colour.
          `vec3 texel=texture(tiles,vec3(wallSpot,min(wallTile,${surfaces.length - 1}.))).rgb;
          bool glass=wallTile>${glazed - 0.5};
          diffuseColor.rgb*=glass ? behindGlass(int(wallTile+.5)-${glazed}) : 2.*texel;`,
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          // Smooth, rough, mixed and long brick. Paint covers its joints.
          if (wallTile<3.5) diffuseColor.rgb=withJoints(diffuseColor.rgb);`,
        )
        .replace("#include <aomap_fragment>", evenLight)
        .replace(
          "#include <opaque_fragment>",
          `if (glass) {
            vec3 eye=normalize(vViewPosition);
            vec3 mirrored=transformDirectionByInverseViewMatrix(reflect(-eye,normal),viewMatrix);
            // Roofs and trees across the street stand between the pane and the sky.
            float skyline=.3+.09*sin(mirrored.x*9.+mirrored.z*7.)+.035*sin(mirrored.x*41.-mirrored.z*37.);
            float open=smoothstep(skyline-.05,skyline+.06,mirrored.y);
            vec3 across=mix(vec3(.075,.085,.07),vec3(.36,.5,.64),open);
            float grazing=pow(1.-clamp(dot(eye,normal),0.,1.),4.);
            outgoingLight=mix(outgoingLight,across,.2+.6*grazing);
          }
          #include <opaque_fragment>`,
        );
  };
  return material;
}

// Lay plain brick on the walls between homes, measured on the ground rather than by box.
export function brickwork(material: T.Material, tiles: T.DataArrayTexture) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.tiles = { value: tiles };
    shader.vertexShader =
      "varying vec3 wallPlace;\nvarying vec3 wallFacing;\n" +
      shader.vertexShader.replace(
        "#include <uv_vertex>",
        "#include <uv_vertex>\nwallPlace=(modelMatrix*vec4(position,1.)).xyz;\nwallFacing=normal;",
      );
    shader.fragmentShader =
      "precision mediump sampler2DArray;\nuniform sampler2DArray tiles;\nvarying vec3 wallPlace;\nvarying vec3 wallFacing;\n" +
      joints +
      shader.fragmentShader.replace("#include <aomap_fragment>", evenLight).replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec2 facing=normalize(wallFacing.xz+vec2(1e-5));
        vec2 spot=vec2(dot(wallPlace.xz,vec2(-facing.y,facing.x)),-wallPlace.y)/${metres};
        diffuseColor.rgb=withJoints(2.*diffuseColor.rgb*texture(tiles,vec3(spot,1.)).rgb);`,
      );
  };
}
