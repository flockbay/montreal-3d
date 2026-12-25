import { metres, surfaces } from "./tiles.ts";

// Metres between the deepest and the highest point of each surface, in the order of the tiles.
const depths: Record<string, number> = {
  smooth_brick: 0.005,
  rough_brick: 0.007,
  mixed_brick: 0.007,
  long_brick: 0.006,
  painted_brick: 0.0032,
  cut_stone: 0.007,
  rough_stone: 0.026,
  stucco: 0.004,
  siding: 0.013,
  panel: 0.008,
  concrete: 0.0035,
  boards: 0.006,
  fieldstone: 0.02,
};
// Units along a tile, courses up it, and how far every other course is shifted. A wall of these
// takes each unit from another place of its tile, so that no stretch of it comes back.
const bonds: Record<string, [number, number, number]> = {
  smooth_brick: [12, 36, 0.5],
  rough_brick: [12, 36, 0.5],
  mixed_brick: [12, 36, 0.5],
  long_brick: [6, 40, 0.33],
  painted_brick: [12, 36, 0.5],
  cut_stone: [4, 8, 0.5],
};
const numbers = (values: number[]) => values.map((v) => v.toFixed(4)).join();

/**
 * The surface of a wall as the shaders of drawn homes and plain blocks read it. `wallAt` gives the
 * colour of a tile and keeps how steep the wall is there; `reliefOn` turns the light by it.
 * Relief is for whoever stands near: it is gone before its joints are as thin as a pixel.
 */
export const relief = `
const float depthOf[${surfaces.length}]=float[](${numbers(surfaces.map((name) => depths[name]))});
const vec3 bondOf[${Object.keys(bonds).length}]=vec3[](${surfaces
  .filter((name) => bonds[name])
  .map((name) => `vec3(${numbers(bonds[name])})`)
  .join()});
vec2 slope=vec2(0.);
// How much rain runs down here, around zero.
float rain=0.;
vec2 wallDice(vec2 p) {
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.xx+q.yz)*q.zy);
}
// Twice the share of light that a point of a wall gives back, compared with the whole of it.
vec3 wallAt(vec2 spot, float tile) {
  vec2 dx=dFdx(spot), dy=dFdy(spot);
  // Points of the tile under one pixel.
  float fine=sqrt(abs(dx.x*dy.y-dx.y*dy.x))*512.;
  vec4 found;
  vec2 from=spot;
  float mixed=tile<5.5 ? 1.-smoothstep(2.8,4.6,fine) : 0.;
  if (mixed>0.) {
    vec3 bond=bondOf[int(tile+.5)];
    float course=floor(spot.y*bond.y);
    vec2 unit=vec2(floor(spot.x*bond.x-bond.z*mod(course,2.)),course);
    vec2 dice=floor(wallDice(unit)*vec2(bond.x,bond.y*.5));
    from=spot+dice/vec2(bond.x,bond.y*.5);
    found=textureGrad(tiles,vec3(from,tile),dx,dy);
    if (mixed<1.) found=mix(textureGrad(tiles,vec3(spot,tile),dx,dy),found,mixed);
  } else found=textureGrad(tiles,vec3(spot,tile),dx,dy);
  vec3 c=2.*found.rgb;
  float near=1.-smoothstep(2.6,6.5,fine);
  if (near>0.) {
    float e=max(1.,fine)/512.;
    vec2 rise=vec2(textureGrad(tiles,vec3(from+vec2(e,0.),tile),dx,dy).a,textureGrad(tiles,vec3(from+vec2(0.,e),tile),dx,dy).a)-found.a;
    float deep=depthOf[int(tile+.5)];
    slope=rise*(near*deep/(e*${metres}));
    // Sand and pores, a millimetre wide, for whoever stands a step away.
    float close=1.-smoothstep(.25,1.1,fine);
    if (close>0.) {
      float sand=textureGrad(tiles,vec3(spot*7.3+.37,${surfaces.indexOf("concrete")}.),dx*7.3,dy*7.3).g;
      c*=1.+close*2.2*(sand-.5);
    }
  }
  // Years of rain and soot leave broad stains, and streaks that run down.
  float broad=texture(tiles,vec3(spot*.083+.19,${surfaces.indexOf("concrete")}.)).g, run=texture(tiles,vec3(spot.x*.31,spot.y*.021+.4,${surfaces.indexOf("concrete")}.)).g;
  rain=run+broad-1.;
  return c*clamp(1.+3.*(broad-.5)+1.2*(run-.5),.66,1.28);
}
// Turns a normal by the slope of the wall. \`along\` and \`down\` are the ways its tile runs.
vec3 reliefOn(vec3 normal, vec3 along, vec3 down) {
  return normalize(normal-slope.x*along-slope.y*down);
}
// Dirt on a wall: grey, and darker than what it covers.
vec3 soiled(vec3 c, float dirt) {
  return mix(c,mix(vec3(dot(c,vec3(.3,.6,.1))),c,.55)*.42+vec3(.012,.011,.009),clamp(dirt,0.,.85));
}
// What splashes up from the ground on the first half metre of a wall.
float splashed(float high) {
  high+=rain*3.;
  return .5*smoothstep(.45,.0,high)+.42*smoothstep(1.7,.0,high);
}
`;
