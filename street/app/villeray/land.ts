import * as T from "three";

/** The same edge distances as neighbourhood/ground.py, back in metres. */
export const edgeMetres = "(texel-.50196)*6.0236";

/** What the ground is made of, shared by the terrain, the parks and the blades of grass. */
export type Land = {
  // Metres inside a lawn, a street and a roadway. Water is where the first two meet.
  cover: { value: T.Texture };
  // The colour of the lawns alone, eight metres to a pixel.
  turf: { value: T.Texture };
  // The natural colours of all the ground, one metre to a pixel.
  ground: { value: T.Texture };
  lawn: { value: T.Texture };
  grassTint: { value: T.Color };
  snow: { value: number };
};

export function land(
  phone: boolean,
  ground: T.Texture,
  lawn: T.Texture,
  grassTint: { value: T.Color },
  snow: { value: number },
  refresh: () => void,
): Land {
  const loader = new T.TextureLoader();
  const picture = (name: string) =>
    loader.load(`/district/${name}.webp`, refresh);
  const cover = picture(phone ? "cover-phone" : "cover");
  cover.anisotropy = 8;
  const turf = picture("turf");
  turf.colorSpace = T.SRGBColorSpace;
  return {
    cover: { value: cover },
    turf: { value: turf },
    ground: { value: ground },
    lawn: { value: lawn },
    grassTint,
    snow,
  };
}

// Uses the helpers of surfaceShader, so it goes into the body of one of its materials.
export const landGlsl = `
uniform sampler2D cover, turf, lawn, ground;
uniform vec3 grassTint;
float hash21( vec2 p ) { p = fract( p * vec2( .1031, .1130 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x * 7.13 ); }
float mottle( vec2 p ) {
  vec2 i = floor( p ), f = p - i;
  f = f * f * ( 3. - 2. * f );
  return mix( mix( hash21( i ), hash21( i + vec2( 1., 0. ) ), f.x ), mix( hash21( i + vec2( 0., 1. ) ), hash21( i + 1. ), f.x ), f.y );
}
float mottles( vec2 p ) { return .55 * mottle( p ) + .3 * mottle( p * 2.17 + 5.3 ) + .15 * mottle( p * 4.7 + 1.9 ); }
vec2 mapSpot( vec2 p ) { return p / vec2( 4096., -3584. ) + .5; }
vec3 coverAt( vec2 p ) { return ( texture2D( cover, mapSpot( p ) ).rgb - .50196 ) * 6.0236; }

// Mown park grass: tufts, clover, dry patches and bare earth where people walk.
// \`wear\` runs from untouched to bare, \`px\` is the size of a pixel on the ground.
vec3 lawnColor( vec2 p, float wear, float px, inout float relief ) {
  // The fine picture brings mown stripes and wear. Near an edge it has paving mixed in.
  vec3 kept = texture2D( ground, mapSpot( p ) ).rgb;
  vec3 base = mix( texture2D( turf, mapSpot( p ) ).rgb, kept, smoothstep( .7, 1.9, coverAt( p ).r ) );
  float close = 1. - smoothstep( .02, .16, px ), middle = 1. - smoothstep( .15, 1.1, px );
  float blades = ( texture2D( lawn, p * .71 ).r - .268 ) * close;
  float tufts = texture2D( lawn, mat2( .131, .086, -.086, .131 ) * p ).r - .268;
  float patches = mottles( p * .55 ) - .5, fields = mottles( p * .043 + 3. ) - .5;
  float dry = smoothstep( .1, .42, fields + patches * .35 );
  vec3 c = base * mix( vec3( 1. ), vec3( 1.32, 1.06, 1.02 ), dry );
  // Clover grows in rounded, darker and bluer islands.
  float clover = smoothstep( .1, .17, mottles( p * .31 + 40. ) - .5 + patches * .3 ) * middle;
  c *= mix( vec3( 1. ), vec3( .8, .94, .98 ), clover * .75 );
  c *= clamp( 1. + blades * 1.9 + tufts * .95 * middle + patches * .32 * middle + fields * .3, .35, 1.9 );
  c *= grassTint;
  float bare = smoothstep( .42, .62, wear + patches * .55 + tufts * .5 );
  vec3 soil = vec3( .155, .118, .08 ) * clamp( 1. + textureTone( aggregate, p * .67, .51 ) * 2.2 * middle + patches * .5, .5, 1.6 );
  // Where the baked lawn leans to brown, the grass is thin and the earth shows between it.
  float thin = smoothstep( .84, 1.1, base.r / max( base.g, .01 ) );
  bare = max( bare, thin * clamp( .42 + patches * 1.1 + tufts * 1.6 * middle, 0., .8 ) );
  relief += blades * .012 * ( 1. - bare );
  return mix( c, soil, bare );
}
// Paved or trodden ground takes its broad colour from the photograph and its grain from scans.
vec3 hardColor( vec2 p, vec3 tone, float px, inout float relief ) {
  float close = 1. - smoothstep( .03, .22, px );
  float level = dot( tone, vec3( .3, .6, .1 ) );
  float earthy = smoothstep( .012, .035, tone.r - tone.b - level * .1 );
  float grain = textureTone( aggregate, p * .31, .51 ), broad = textureTone( aggregate, p * .047, .51 );
  float stone = textureTone( castStone, p * .113, .49 );
  float cracks = textureTone( fractured, p * .13 + vec2( broad, stone ) * .2, .35 );
  vec3 paved = tone * clamp( 1. + ( grain * 2. + min( cracks + .1, 0. ) * .7 ) * close + broad * 1.1 + stone * .8, .45, 1.7 );
  vec3 earth = tone * clamp( 1. + ( textureTone( aggregate, p * .83, .51 ) * 2.6 ) * close + stone * 1.3 + broad * 1.2, .4, 1.8 );
  relief += grain * .006 * close;
  return mix( paved, earth, earthy );
}
`;

// The colour of the open ground at \`plane\`. Water lies in the openings it leaves out.
export const landBody = `
 vec2 plane=groundPoint;
 float px=max(length(dFdx(plane)),length(dFdy(plane)));
 vec3 region=coverAt(plane);
 if(min(region.r,region.g)>.75) discard;
 float ragged=(mottle(plane*3.1)-.5)*.22+(mottle(plane*9.)-.5)*.1;
 float lawnEdge=region.r+ragged*(1.-smoothstep(.1,.6,px));
 float soft=max(.035,px*.6);
 float grassy=smoothstep(-soft,soft,lawnEdge);
 vec3 rgb=diffuseColor.rgb;
 if(grassy<1.){
   // Colours near a lawn are read a little away from it, clear of its green.
   vec2 slide=vec2(coverAt(plane+vec2(1.,0.)).r-coverAt(plane-vec2(1.,0.)).r,coverAt(plane+vec2(0.,1.)).r-coverAt(plane-vec2(0.,1.)).r);
   vec2 off=slide/max(length(slide),.2)*clamp(1.7+region.r,0.,1.7);
   vec3 tone=texture2D(map,mapSpot(plane-off)).rgb;
   rgb=hardColor(plane,tone,px,relief);
 }
 if(grassy>0.){
   float trodden=(1.-smoothstep(0.,.9,lawnEdge))*.42*smoothstep(.45,.75,mottle(plane*.11+7.));
   rgb=mix(rgb,lawnColor(plane,trodden,px,relief),grassy);
 }
 // Beyond the district, where a roadway lies in no street, the photograph is the ground.
 float beyond=smoothstep(-.6,.6,region.b)*(1.-smoothstep(-1.2,-.2,region.g));
 if(beyond>0.){
   vec3 photo=texture2D(map,mapSpot(plane)).rgb;
   float grain=1.+textureTone(aggregate,plane*.31,.51)*1.6*(1.-smoothstep(.03,.4,px));
   rgb=mix(rgb,photo*grain,beyond);
   relief*=1.-beyond;
 }
 if(region.g>-.4){
   float blend=smoothstep(-soft,soft,region.g);
   float bare=0.;
   float roadway=smoothstep(-soft,soft,region.b);
   vec3 tone=texture2D(map,mapSpot(plane)).rgb;
   vec3 way=mix(concreteColor(plane,plane.x*.8+plane.y*.6,0.,bare)*.78,asphaltColor(plane,bare)*clamp(dot(tone,vec3(.3,.6,.1))/.09,.75,1.3)*.82,roadway);
   // The curb throws a thin dark line along the gutter.
   way*=1.-.3*(1.-smoothstep(.08,.22+px,abs(region.b)))*step(.6,region.g);
   rgb=mix(rgb,way,blend);
   relief=mix(relief,bare,blend);
 }
`;
