import * as T from "three";
import { shownOnce } from "./pictures.ts";
import { relief } from "./relief.ts";
import { glazed, metres, numbered, surfaces } from "./tiles.ts";

export { glazed, marks, metres, numbered, shopGlass, surfaces, tileOf } from "./tiles.ts";
// The figures of house numbers, on the tile after the last surface.
const figures = surfaces.length;

/**
 * Reads the tiles of a picture, one under the other, into `pixels` a tile at a time: their colours,
 * or how bright they are as the fourth number of each point. No function made here may hold
 * `pixels`: what the material keeps would hold it too, 15 MB for as long as the page is open.
 */
async function readTiles(url: string, pixels: Uint8Array, asFourth = false) {
  const image = await new T.ImageLoader().loadAsync(url);
  const { width, height } = image;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = width;
  const ink = canvas.getContext("2d", { willReadFrequently: true })!;
  for (let y = 0; y < height; y += width) {
    ink.drawImage(image, 0, y, width, width, 0, 0, width, width);
    const tile = ink.getImageData(0, 0, width, width).data;
    const at = y * width * 4;
    if (asFourth) for (let i = 0; i < tile.length; i += 4) pixels[at + i + 3] = tile[i];
    else pixels.set(tile, at);
  }
  canvas.width = canvas.height = 0;
}

/** The surfaces of walls: a colour, and beside it how far each point stands out. */
export async function wallSurfaces() {
  const side = 512,
    count = surfaces.length + 1;
  const pixels = new Uint8Array(side * side * 4 * count);
  await readTiles("/textures/walls.webp", pixels);
  await readTiles("/textures/relief.webp", pixels, true);
  const tiles = new T.DataArrayTexture(pixels, side, side, count);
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

// What the years do to the parts of a house.
const weather = `
float figure(float number) {
  float count=number<10. ? 1. : number<100. ? 2. : number<1000. ? 3. : number<10000. ? 4. : 5.;
  // Each figure is 128 by 170 points of its tile and stands in the middle of them.
  float tall=min(paneSize.y*1.25,paneSize.x*1.66/count), wide=tall*.565;
  float at=(pane.x-.5)*paneSize.x/wide+.5*count, place=floor(at);
  vec2 dx=dFdx(pane)*paneSize, dy=dFdy(pane)*paneSize, small=vec2(.1875/wide,-.333/tall);
  float high=(.5-pane.y)*paneSize.y/tall+.5;
  if (place<0. || place>=count || high<0. || high>1.) return 0.;
  float digit=mod(floor(number/pow(10.,count-1.-place)+.001),10.);
  vec2 cell=vec2(mod(digit,4.),floor(digit/4.));
  vec2 spot=(cell+vec2(.5+(fract(at)-.5)*.75,high))/vec2(4.,3.);
  return textureGrad(tiles,vec3(spot,${figures}.),dx*small,dy*small).a;
}
vec3 weathered(vec3 c) {
  float drop=(1.-pane.y)*paneSize.y;
  // Unlike the wall behind it, a run of dirty water is narrow and long.
  float run=texture(tiles,vec3(wallSpot.x*3.1,wallSpot.y*.06+.7,10.)).g+texture(tiles,vec3(wallSpot.x*1.27,wallSpot.y*.11+.2,10.)).g-1.;
  float dirt=0.;
  if (wallMark<1.5) {
    // Water runs off a sill at its ends, and a little all along it.
    float end=min(pane.x,1.-pane.x)*paneSize.x;
    float ends=smoothstep(0.,.05,end)*smoothstep(.26,.09,end);
    float side=smoothstep(0.,.07,end);
    dirt=side*(.28+.62*ends+3.2*run)*(1.-smoothstep(.1,1.,drop/paneSize.y+run*1.2));
    dirt+=.3*side*exp(-drop*22.);
  } else if (wallMark<2.5) dirt=splashed(pane.y*paneSize.y-buried);
  else if (wallMark>3.5) dirt=(.3+3.4*run)*exp(-drop/paneSize.y*2.6)*smoothstep(1.,.75,drop/paneSize.y);
  return soiled(c,dirt);
}
// The edges of cut stone, planks and sills are rounded, which catches the light near by.
vec3 chamfered(vec3 normal) {
  vec2 from=pane*paneSize, to=paneSize-from;
  vec2 pixel=fwidth(from);
  float near=1.-smoothstep(.004,.014,max(pixel.x,pixel.y));
  if (near<=0.) return normal;
  vec2 lean=smoothstep(vec2(.011),vec2(0.),to)-smoothstep(vec2(.011),vec2(0.),from);
  // The sides of a stair are many boxes, one behind the other, and read as one wall.
  if (sideways>.5) lean.x=0.;
  vec3 p=-vViewPosition, a=dFdx(p), b=dFdy(p);
  vec2 u=dFdx(from), v=dFdy(from);
  float turn=sign(u.x*v.y-u.y*v.x);
  vec3 right=normalize(a*v.y-b*u.y)*turn, up=normalize(b*u.x-a*v.x)*turn;
  return normalize(normal+near*.8*(lean.x*right+lean.y*up));
}
`;

const behindGlass = `
vec3 lamplight=vec3(0.);
vec4 homeNow=vec4(0.);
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
  // Here and there somebody left a lamp on.
  float lamp=step(.88,fract(dice*43.7));
  vec2 bulb=vec2((at.x-low.x)/(high.x-low.x)-.3-.4*fract(dice*19.),at.y-1.15);
  float glow=exp(-6.*dot(bulb,bulb));
  lamplight=lamp*tone*vec3(1.,.74,.44)*(.045+.4*glow);
  // After dark a home is lit when somebody is in, and a screen flickers low on a wall.
  if (nightNow.y>0.) lamplight=mix(lamplight,vec3(0.),nightNow.y)+tone*(homeNow.rgb*(.5+1.5*glow)+homeNow.a*screenBlue*(.16+.5*exp(-3.*dot(bulb+vec2(0.,.7),bulb+vec2(0.,.7)))));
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
  vec3 beside=normalize(cross(vec3(0.,1.,0.),out_)+1e-5);
  homeNow=windowLight(place-(spot.x-.5*paneSize.x)*beside-vec3(0.,spot.y-.5*paneSize.y,0.),out_);
  // What hangs in a window lets some of the light through.
  vec3 through=.42*shade*(homeNow.rgb+.5*homeNow.a*screenBlue);
  vec3 room=abs(out_.y)>.3 ? vec3(.03) : roomBehind(spot,out_,normalize(inWorld(-vViewPosition)),floor((place.xz-(spot.x-.5*paneSize.x)*normalize(cross(vec3(0.,1.,0.),out_)).xz)*2.+.5)+floor(place.y-spot.y));
  room=mix(vec3(.032,.033,.033),room,1.-smoothstep(.02,.12,fwidth(spot.x)));
  vec3 cloth=vec3(.52,.49,.44), lamps=lamplight;
  lamplight=vec3(0.);
  if (kind==1) { lamplight=through*slats*slats; return shade*slats*vec3(.5,.49,.46); }
  if (kind==2) { if (p.y>.42) { lamplight=through*slats*slats; return shade*slats*vec3(.5,.49,.46); } lamplight=lamps; return room; }
  if (kind==3) { if (abs(p.x-.5)>.27+.03*p.y) { lamplight=through*folds*folds; return shade*folds*cloth; } lamplight=lamps; return room; }
  if (kind==4) { lamplight=1.3*through*folds*folds; return shade*folds*vec3(.47,.47,.46); }
  if (kind==5) { if (p.y>.6) { lamplight=through; return shade*vec3(.55,.52,.46); } lamplight=lamps; return room; }
  if (kind==6) return room*1.2;
  if (kind==7) { lamplight=.8*through; return shade*vec3(.33,.35,.35); }
  if (kind==8) {
    // Seen from across the street: goods along the bottom, a lit ceiling at the back.
    float rows=smoothstep(.75,.0,spot.y);
    vec2 cell=floor(spot/vec2(.17,.24));
    float pick=fract(sin(dot(cell+floor(paneSize*37.),vec2(12.99,78.23)))*43758.5);
    vec3 goods=mix(vec3(.17,.12,.08),mix(vec3(.2,.21,.2),vec3(.21,.08,.06),step(.6,pick)),pick);
    vec3 far=mix(vec3(.05,.045,.04),vec3(.13,.105,.075),smoothstep(.35,1.,p.y)*(.6+.4*step(.5,fract(spot.x/1.3))));
    vec3 seen=mix(far,goods*(.5+.7*pick),rows*.8)*(.6+.4*shade);
    float own=paneDice(floor(place.xz/9.));
    lamplight=nightNow.y*mix(.12,1.,shopOpen(own))*(seen*2.6+.05)*vec3(1.,.86,.66);
    return seen;
  }
  lamplight=lamps;
  return room;
}
`;

// The sunlight that falls on a point, worked out from what the point gives back of it.
const sunlight = `
vec3 sunOn(vec3 back, vec3 color) { return back*PI/max(color,vec3(.004)); }
`;

/** Lets painted wood and iron shine: a glint of the sun, and a pale sky where it is seen edge on. */
export function enamel(material: T.MeshLambertMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader =
      shader.fragmentShader.replace("void main() {", sunlight + "void main() {").replace(
        "#include <opaque_fragment>",
        `{
          vec3 eye=normalize(vViewPosition);
          #if NUM_DIR_LIGHTS > 0
            vec3 between=normalize(eye+directionalLights[0].direction);
            outgoingLight+=sunOn(reflectedLight.directDiffuse,diffuseColor.rgb)*.03*pow(max(0.,dot(normal,between)),70.);
          #endif
          vec3 sky=reflectedLight.indirectDiffuse*PI/max(diffuseColor.rgb,vec3(.004));
          float up=(vec4(reflect(-eye,normal),0.)*viewMatrix).y;
          outgoingLight+=sky*vec3(.26,.3,.34)*(.03+.6*pow(1.-clamp(dot(eye,normal),0.,1.),5.))*smoothstep(-.15,.6,up);
        }
        #include <opaque_fragment>`,
      );
  };
  return material;
}

// Each box names its own tile, so one draw covers walls of every material.
export function surfaceMaterial(tiles: T.DataArrayTexture) {
  const material = new T.MeshLambertMaterial();
  material.addEventListener("dispose", () => tiles.dispose());
  material.userData.tiles = tiles;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.tiles = { value: tiles };
    shader.vertexShader =
      "attribute float surface;\nvarying vec2 wallSpot;\nvarying vec2 pane;\nflat varying vec2 paneSize;\nflat varying float wallTile, wallMark, buried, sideways;\nflat varying vec3 wallAlong, wallDown;\n" +
      shader.vertexShader.replace(
        "#include <uv_vertex>",
        `#include <uv_vertex>
        vec3 spot=(instanceMatrix*vec4(position,1.)).xyz;
        // The returns of a box run along its depth, its top and bottom along both.
        vec3 along=normalize(abs(normal.x)>.5 ? instanceMatrix[2].xyz : instanceMatrix[0].xyz);
        float rise=abs(normal.y)>.5 ? dot(spot,normalize(instanceMatrix[2].xyz)) : -spot.y;
        wallSpot=vec2(dot(spot,along),rise)/${metres};
        float code=floor(surface);
        wallMark=code<${glazed}. || code>=${numbered}. ? 0. : code<100. ? 0. : floor(code/100.);
        wallTile=code-100.*wallMark;
        // How deep the foot of a wall lies in the ground, in units of four metres.
        buried=4.*(surface-code);
        sideways=abs(normal.x);
        pane=uv;
        paneSize=vec2(length(abs(normal.x)>.5 ? instanceMatrix[2].xyz : instanceMatrix[0].xyz),length(abs(normal.y)>.5 ? instanceMatrix[2].xyz : instanceMatrix[1].xyz));
        wallAlong=normalize((modelViewMatrix*vec4(along,0.)).xyz);
        wallDown=normalize((modelViewMatrix*vec4(abs(normal.y)>.5 ? instanceMatrix[2].xyz : vec3(0.,-1.,0.),0.)).xyz);`,
      );
    shader.fragmentShader =
      "precision mediump sampler2DArray;\nuniform sampler2DArray tiles;\nvarying vec2 wallSpot;\nvarying vec2 pane;\nflat varying vec2 paneSize;\nflat varying float wallTile, wallMark, buried, sideways;\nflat varying vec3 wallAlong, wallDown;\n" +
      relief +
      joints +
      shader.fragmentShader
        .replace("void main() {", weather + sunlight + behindGlass + "void main() {")
        .replace(
          "#include <map_fragment>",
          `bool numbers=wallTile>${numbered - 0.5}, glass=!numbers && wallTile>${glazed - 0.5};
          if (glass) diffuseColor.rgb*=behindGlass(int(wallTile+.5)-${glazed});
          else if (!numbers) diffuseColor.rgb*=wallAt(wallSpot,wallTile);`,
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          // Smooth, rough, mixed and long brick. Paint covers its joints.
          if (wallTile<3.5) diffuseColor.rgb=withJoints(diffuseColor.rgb);
          if (numbers) {
            // Dark figures on a pale plate, pale ones on a dark plate.
            float pale=step(.12,dot(diffuseColor.rgb,vec3(.3,.6,.1)));
            diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.62,.6,.55),vec3(.018),pale),figure(wallTile-${numbered}.));
          }
          if (wallMark>.5) diffuseColor.rgb=weathered(diffuseColor.rgb);`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
          if (!glass && !numbers) normal=reliefOn(normal,wallAlong,wallDown);
          if (wallMark>2.5 && wallMark<3.5) normal=chamfered(normal);`,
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
            // The grain of cast stone, stretched over metres, serves as leaves and as clouds.
            float ragged=texture(tiles,vec3(vec2(along,up)*.12,10.)).g-.5, cloudy=texture(tiles,vec3(mirrored.xz/max(.12,mirrored.y)*.16,10.)).g-.5;
            vec3 brick=mix(vec3(.2,.085,.06),mix(vec3(.24,.17,.12),vec3(.3,.27,.22),step(.72,dice)),step(.45,fract(dice*5.)));
            vec2 bay=abs(vec2(fract(along/2.55),fract((up-.6)/3.1))-.5);
            float hole=smoothstep(.2,.17,bay.x)*smoothstep(.3,.27,bay.y)*(1.-smoothstep(.3,1.6,fwidth(along)));
            brick=mix(brick,vec3(.06,.065,.07),hole*.85)*(1.+3.*ragged);
            vec3 sunFrom=vec3(0.,-1.,0.);
            #if NUM_DIR_LIGHTS > 0
              sunFrom=normalize(inWorld(directionalLights[0].direction));
              float lit=max(0.,-dot(directionalLights[0].direction,normal));
            #else
              float lit=.3;
            #endif
            brick=mix(vec3(dot(brick,vec3(.34))),brick,.75)*(.3+1.9*lit);
            float crown=length((vec2(along,up)-vec2((floor(along/11.)+.3+.4*paneDice(vec2(floor(along/11.),9.)))*11.,6.))/vec2(3.6,3.9));
            float leafy=smoothstep(1.08,.86,crown+5.5*ragged);
            #ifdef SNOW_FALLS
              // Bare crowns let the houses through.
              leafy*=1.-.8*fallen;
              vec3 leaf=mix(vec3(.055,.095,.03),vec3(.07,.06,.055),fallen);
            #else
              vec3 leaf=vec3(.055,.095,.03);
            #endif
            vec3 leaves=leaf*(.55+1.5*lit+6.*ragged);
            vec3 across=mix(brick,mix(vec3(.62,.74,.86),vec3(.3,.45,.66),smoothstep(.1,.8,mirrored.y))+vec3(.3,.25,.18)*smoothstep(.0,.09,cloudy),open);
            across=mix(across,max(leaves,0.),leafy*.75);
            across=mix(vec3(.14,.14,.14),across,smoothstep(-.4,.2,up));
            float grazing=pow(1.-clamp(dot(eye,normal),0.,1.),5.);
            outgoingLight=mix(outgoingLight,vec3(0.),grazing)+across*dayNow.rgb*(.12+.75*grazing)+lamplight;
            outgoingLight+=sunOn(reflectedLight.directDiffuse,diffuseColor.rgb)*pow(max(0.,dot(normalize(inWorld(eye)),reflect(-sunFrom,bent))),900.)*2.5;
          }
          #include <opaque_fragment>`,
        );
  };
  return material;
}
