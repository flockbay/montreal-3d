import * as T from "three";
import { shownOnce } from "./pictures.ts";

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
  "fieldstone",
];
// Glass comes after every tile. What hangs behind it is the rest of its number.
export const glazed = 40;
// The window of a shop, after the eight ways a home dresses its own.
export const shopGlass = glazed + 8;
export const metres = 2.44;

export async function wallSurfaces(url = "/textures/walls.webp") {
  const image = await new T.ImageLoader().loadAsync(url);
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ink = canvas.getContext("2d", { willReadFrequently: true })!;
  ink.drawImage(image, 0, 0);
  const pixels = ink.getImageData(0, 0, image.width, image.height).data;
  canvas.width = canvas.height = 0;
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
  tiles.anisotropy = 12;
  tiles.needsUpdate = true;
  shownOnce(tiles);
  return surfaceMaterial(tiles);
}

// Fronts lie in shade half the day. A little more light, with less of the sky's blue in it,
// lets a wall in the shade still show the colour read from its photos.
export const evenLight = `#include <aomap_fragment>
          reflectedLight.indirectDiffuse*=1.55*mix(vec3(1.),dot(irradiance,vec3(.3,.6,.1))/irradiance,.6);`;

// A wall's colour is read from its bricks. The joints between them, dust and weather are grey and
// take colour away from a wall seen across the street, most of all from the reddest ones. The
// amounts match patches of the same walls in the city's photos.
export const joints = `
vec3 withJoints(vec3 brick) {
  float top=max(brick.r,max(brick.g,brick.b)), low=min(brick.r,min(brick.g,brick.b));
  float rich=(top-low)/max(top,.001);
  float red=smoothstep(.5,.85,(top-brick.g)/max(top-low,.001));
  return mix(brick,dot(brick,vec3(.2126,.7152,.0722))*vec3(1.2,1.1,.96)+.015,.2+.36*rich*red);
}
`;

const behindGlass = `
float paneDice(vec2 p) { return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5453); }
vec3 inWorld(vec3 v) { return (vec4(v,0.)*viewMatrix).xyz; }
// The room behind a pane: walls, floor and ceiling where the line of sight meets them.
vec3 roomBehind(vec2 spot, vec3 out_, vec3 look, vec2 own) {
  vec3 side=normalize(cross(vec3(0.,1.,0.),out_));
  vec3 way=vec3(dot(look,side),look.y,max(.02,-dot(look,out_)));
  float dice=paneDice(own);
  vec3 low=vec3(-.5-1.6*dice,-.85,0.), high=vec3(paneSize.x+.4+1.7*fract(dice*7.),paneSize.y+.45,2.6+1.8*fract(dice*13.));
  vec3 reach=mix(low-vec3(spot,0.),high-vec3(spot,0.),step(0.,way))/(way+sign(way)*1e-4);
  float t=min(reach.x,min(reach.y,reach.z));
  vec3 at=vec3(spot,0.)+way*t;
  vec3 paint=mix(vec3(.5,.46,.39),mix(vec3(.42,.46,.45),vec3(.55,.53,.5),fract(dice*29.)),step(.45,dice));
  vec3 tone=paint*.7;
  if(t==reach.z) {
    tone=paint;
    // A picture, a doorway or a shelf on the back wall.
    vec2 q=vec2((at.x-low.x)/(high.x-low.x),at.y+.85);
    float door=step(abs(q.x-.2-.6*fract(dice*3.)),.13)*step(q.y,2.05);
    float frame=step(abs(q.x-.2-.6*fract(dice*5.+.5)),.1)*step(abs(q.y-1.55),.28);
    tone=mix(tone,vec3(.05,.045,.04),door*.8);
    tone=mix(tone,vec3(.22,.13,.09)+.25*fract(dice*vec3(3.,5.,9.)),frame*(1.-door)*.7);
  } else if(t==reach.y) tone=way.y>0. ? vec3(.62,.61,.58) : vec3(.2,.12,.07);
  // A sofa back or a table under the sill.
  float low_=step(at.y,-.25+.2*fract(dice*17.))*step(.8,at.z);
  tone=mix(tone,vec3(.13,.12,.12)+.1*fract(dice*vec3(11.,7.,5.)),low_*.8);
  return tone*(.05+.34*exp(-at.z*.62));
}
vec3 behindGlass(int kind) {
  vec2 p=pane, spot=pane*paneSize;
  float near=1.-smoothstep(.004,.03,fwidth(spot.y));
  float slats=1.-near*.32*smoothstep(.55,.95,fract(spot.y/.05));
  float folds=1.-.2*(1.-smoothstep(.01,.05,fwidth(spot.x)))*(.5+.5*sin(spot.x*62.+3.*sin(spot.x*11.)));
  // The reveal shades the top and the sides of whatever hangs inside.
  float edge=min(min(p.x,1.-p.x)*paneSize.x,(1.-p.y)*paneSize.y);
  float shade=.45+.55*smoothstep(0.,.16,edge);
  vec3 out_=normalize(inWorld(cross(dFdx(-vViewPosition),dFdy(-vViewPosition))));
  vec3 place=cameraPosition-inWorld(vViewPosition);
  vec3 room=abs(out_.y)>.3 ? vec3(.03) : roomBehind(spot,out_,normalize(inWorld(-vViewPosition)),floor((place.xz-(spot.x-.5*paneSize.x)*normalize(cross(vec3(0.,1.,0.),out_)).xz)*2.+.5)+floor(place.y-spot.y));
  room=mix(vec3(.032,.033,.033),room,1.-smoothstep(.02,.12,fwidth(spot.x)));
  vec3 cloth=vec3(.52,.49,.44);
  if (kind==1) return shade*slats*vec3(.5,.49,.46);
  if (kind==2) return p.y>.42 ? shade*slats*vec3(.5,.49,.46) : room;
  if (kind==3) return abs(p.x-.5)>.27+.03*p.y ? shade*folds*cloth : room;
  if (kind==4) return shade*folds*vec3(.47,.47,.46);
  if (kind==5) return p.y>.6 ? shade*vec3(.55,.52,.46) : room;
  if (kind==6) return room*1.2;
  if (kind==7) return shade*vec3(.33,.35,.35);
  if (kind==8) {
    // Seen from across the street: goods along the bottom, a lit ceiling at the back.
    float rows=smoothstep(.75,.0,spot.y);
    vec2 cell=floor(spot/vec2(.17,.24));
    float pick=fract(sin(dot(cell+floor(paneSize*37.),vec2(12.99,78.23)))*43758.5);
    vec3 goods=mix(vec3(.17,.12,.08),mix(vec3(.2,.21,.2),vec3(.21,.08,.06),step(.6,pick)),pick);
    vec3 far=mix(vec3(.05,.045,.04),vec3(.13,.105,.075),smoothstep(.35,1.,p.y)*(.6+.4*step(.5,fract(spot.x/1.3))));
    return mix(far,goods*(.5+.7*pick),rows*.8)*(.6+.4*shade);
  }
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
      shader.fragmentShader
        .replace("void main() {", behindGlass + "void main() {")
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
            // No two panes hang quite alike, and none is quite flat.
            vec3 place=cameraPosition-inWorld(vViewPosition);
            vec3 out_=normalize(inWorld(normal));
            vec2 own=vec2(paneDice(floor(place.xz-pane.x*.3)+paneSize),paneDice(floor(place.yy*1.1)+paneSize.yx))-.5;
            vec3 bent=normalize(out_+vec3(own.x,own.y*.7,own.x)*.03+.0022*vec3(sin(place.y*5.),sin(place.x*4.+place.z*4.),0.));
            vec3 mirrored=reflect(-normalize(inWorld(eye)),bent);
            // The houses across the street, eighteen metres off, with their trees and the sky above.
            vec3 hit=place+mirrored*18./max(.08,dot(mirrored,out_));
            float along=dot(hit.xz,normalize(vec2(-out_.z,out_.x)));
            float house=floor(along/7.6), dice=paneDice(vec2(house,3.));
            float up=hit.y-place.y+pane.y*paneSize.y+2.5;
            float level=8.4+2.6*dice+1.1*step(.7,fract(dice*7.));
            float soft=clamp(fwidth(up)*1.5,.05,.8);
            float open=smoothstep(level-soft,level+soft,up);
            vec3 brick=mix(vec3(.2,.085,.06),mix(vec3(.24,.17,.12),vec3(.3,.27,.22),step(.72,dice)),step(.45,fract(dice*5.)));
            vec2 bay=abs(vec2(fract(along/2.55),fract((up-.6)/3.1))-.5);
            float hole=smoothstep(.2,.17,bay.x)*smoothstep(.3,.27,bay.y)*(1.-smoothstep(.3,1.6,fwidth(along)));
            brick=mix(brick,vec3(.045,.05,.055),hole);
            #if NUM_DIR_LIGHTS > 0
              float lit=max(0.,-dot(directionalLights[0].direction,normal));
            #else
              float lit=.3;
            #endif
            brick=mix(vec3(dot(brick,vec3(.34))),brick,.75)*(.3+1.9*lit);
            float crown=length((vec2(along,up)-vec2((floor(along/11.)+.3+.4*paneDice(vec2(floor(along/11.),9.)))*11.,6.))/vec2(3.6,3.9));
            float leafy=smoothstep(1.02,.9,crown+.12*sin(along*4.1)*sin(up*3.7)+.07*sin(along*11.+up*9.));
            #ifdef SNOW_FALLS
              // Bare crowns let the houses through.
              leafy*=1.-.8*fallen;
              vec3 leaf=mix(vec3(.055,.095,.03),vec3(.07,.06,.055),fallen);
            #else
              vec3 leaf=vec3(.055,.095,.03);
            #endif
            vec3 leaves=leaf*(.55+1.5*lit+.3*sin(along*9.)*sin(up*8.));
            vec3 across=mix(brick,mix(vec3(.62,.74,.86),vec3(.3,.45,.66),smoothstep(.1,.8,mirrored.y)),open);
            across=mix(across,max(leaves,0.),leafy*.75);
            across=mix(vec3(.14,.14,.14),across,smoothstep(-.4,.2,up));
            float grazing=pow(1.-clamp(dot(eye,normal),0.,1.),4.);
            outgoingLight=mix(outgoingLight,vec3(0.),grazing)+across*(.13+.75*grazing);
          }
          #include <opaque_fragment>`,
        );
  };
  return material;
}
