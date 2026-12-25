import * as T from "three";
import { Pictures } from "./villeray/pictures.ts";

/**
 * Smooth stone and tar mirror the sky at a low angle, and the sun beyond it. A surface sets
 * `polish`, from 0 (dust) to 1 (wet), and adds this to the light that it throws back.
 */
export const sheenGlsl = `
float polish=0.;
vec3 sheen(vec3 toEye,vec3 up,vec3 sky,vec3 toSun,vec3 sun){
  float grazing=1.-clamp(dot(up,toEye),0.,1.);
  float mirror=.03+.97*grazing*grazing*grazing*grazing*grazing;
  float glint=pow(clamp(dot(up,normalize(toEye+toSun)),0.,1.),36.);
  return polish*mirror*(sky*.85+sun*glint*1.5);
}
`;
export const addSheen = `
  #if NUM_DIR_LIGHTS > 0
  if(polish>.01) outgoingLight+=sheen(normalize(vViewPosition),normal,reflectedLight.indirectDiffuse/max(diffuseColor.rgb,vec3(.01)),directLight.direction,directLight.color*RECIPROCAL_PI);
  #endif
  #include <opaque_fragment>
`;

export function pavingScans(refresh: () => void) {
  const loader = new Pictures();
  function scan(name: string) {
    const tex = loader.load("/paving/" + name + ".webp", refresh);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.anisotropy = 8;
    return { value: tex };
  }
  return {
    aggregate: scan("asphalt"),
    fractured: scan("cracks"),
    castStone: scan("concrete"),
  };
}

type Scans = ReturnType<typeof pavingScans>;
type Shader = Parameters<T.Material["onBeforeCompile"]>[0];

const materials = `
${sheenGlsl}
uniform sampler2D aggregate;
uniform sampler2D fractured;
uniform sampler2D castStone;
varying vec2 groundPoint;
varying vec2 slab; varying float altitude;

float textureTone(sampler2D scan,vec2 coords,float mean){
  if(textureSize(scan,0).x<2)return 0.;
  return texture2D(scan,coords).r-mean;
}
float stoneNoise(vec2 p){
  return textureTone(aggregate,p*.063,.51);
}
// The width of a pixel on the ground, across the line of sight.
float pixelAcross(vec2 p){
  vec2 x=dFdx(p),y=dFdy(p);
  return sqrt(max(1e-8,abs(x.x*y.y-x.y*y.x)));
}
vec3 asphaltColor(vec2 p, out float relief) {
  vec2 uv=mat2(.925,-.38,.38,.925)*p;
  float close=1.-smoothstep(.004,.022,pixelAcross(p));
  float grain=textureTone(aggregate,uv*.26,.51);
  float wear=stoneNoise(p);
  float patches=textureTone(castStone,p*.081,.49);
  // Loads of asphalt differ from one stretch to the next.
  float load=textureTone(aggregate,vec2(p.y,-p.x)*.0137+.37,.51);
  vec2 warp=vec2(sin(uv.x*1.35+uv.y*.8),cos(uv.y*1.6-uv.x*.7))*.024;
  float cracked=textureTone(fractured,uv.yx*vec2(.23,.29)+warp,.35);
  float open=smoothstep(.0,.1,wear-.45*patches+load*1.4);
  float chips=max(-.12,textureTone(fractured,uv*.64,.35));
  float shade=.86+grain*2.75+wear*1.5+load*1.2+patches*.65+chips*.95+cracked*open*2.25;
  // Close by, single stones stand out of the tar: pale worn heads and dark gaps.
  float stones=0.;
  if(close>0.){
    stones=textureTone(fractured,vec2(uv.y,-uv.x)*1.31+.17,.35);
    shade+=close*(max(stones-.03,0.)*2.6+min(stones+.03,0.)*3.4);
  }
  relief=grain*.008+cracked*open*.006+chips*.004+stones*close*.005;
  // Tar that lies bare shines more than dusty stone.
  polish=clamp(.34-shade*.12+wear*.8,.06,.4);
  vec3 stain=mix(vec3(.131,.134,.137),vec3(.123,.131,.142),clamp(.5+load*3.+patches*1.5,0.,1.));
  return stain*clamp(shade,.21,2.1);
}

vec3 concreteColor(vec2 p,float station,float band,out float relief){
  if(band>.5 && band<1.5)p+=altitude*vec2(.52,.84);
  float across=pixelAcross(p), close=1.-smoothstep(.004,.022,across);
  float fine=textureTone(castStone,p*.48,.49);
  float dirt=textureTone(aggregate,mat2(.08,-.19,.19,.08)*p,.51);
  float grain=textureTone(castStone,p*.113,.49);
  float blotch=textureTone(aggregate,p*.041+.21,.51);
  float t=station/1.55, slabId=mod(floor(t),249.);
  float tone=fract(sin(slabId*7.13)*157.21)-.5, luck=fract(sin(slabId*3.77+1.3)*271.9);
  float seam=abs(fract(t+.5)-.5)*1.55;
  float aa=max(.002,.72*fwidth(station));
  float cut=1.-smoothstep(.003,.009+aa,seam+fine*.013);
  cut*=min(1.,.013/aa);
  float border=1.-smoothstep(.022,.059+aa,seam);
  // One slab in nine was poured again and is still pale; a few have darkened with age.
  float slabTone=tone*.2+(luck>.89?.2:luck<.14?-.2:0.);
  float shade=1.+fine*1.36+grain*.9+dirt*1.5+blotch*1.2+slabTone;
  float pitting=smoothstep(.05,.15,-grain*.78-fine*.74-dirt*.54);
  shade-=.135*pitting;
  // The top wears down to its sand and small stones.
  float sand=0.;
  if(close>0.){
    sand=textureTone(aggregate,p.yx*1.7,.51);
    shade+=close*sand*1.9;
  }
  // Dirt gathers in the joints and along them.
  float grime=border*clamp(.6+dirt*5.+fine*2.,0.,1.);
  shade*=1.-cut*.72-grime*.16;
  // Some slabs have cracked across.
  float crack=0.;
  if(band<.5&&luck>.5&&luck<.8){
    vec2 q=vec2(p.x*.31+luck*3.,p.y*.27);
    crack=smoothstep(.1,.2,.02-textureTone(fractured,q,.35)+fine*.12)*min(1.,.02/max(across,.01));
    shade*=1.-.5*crack;
  }
  vec3 tint=mix(vec3(.47,.443,.402),vec3(.452,.443,.42),clamp(.5+tone+dirt*4.,0.,1.));
  // Chewing gum trodden flat.
  if(band<.5&&across<.03){
    vec2 cell=floor(p*1.9), at=fract(p*1.9);
    vec3 dice=fract(sin(vec3(dot(cell,vec2(12.99,78.23)),dot(cell,vec2(39.35,11.14)),dot(cell,vec2(73.16,52.24))))*43758.55);
    float spot=smoothstep(.026,.018,distance(at,.1+.8*dice.xy)/1.9+fine*.01)*step(.62,dice.z);
    shade*=1.-.34*spot*(1.-smoothstep(.012,.03,across));
  }
  polish=.05;
  if(band>1.5){
    float edge=1.-smoothstep(2.,2.2,band);
    // Ploughs and wheels knock the edge of the kerb down to the stones in it.
    float knocked=edge*smoothstep(.02,.1,grain+fine*.8+dirt);
    shade*=1.05-.5*smoothstep(2.84,2.99,band)+.1*edge;
    shade*=1.-knocked*.3;
    tint=mix(tint,vec3(.4,.36,.31),knocked*.6);
  }else if(band>.5){
    // Tyres rub it black and salt leaves pale runs.
    float rubbed=smoothstep(.0,.13,textureTone(aggregate,vec2(station*.13,altitude*.9),.51)+grain*.4);
    float runs=textureTone(castStone,vec2(station*.9,altitude*.12),.49);
    shade*=.66*(1.-.42*rubbed)*(1.+runs*1.6);
  }
  relief=fine*.0035-cut*.006+sand*close*.0025-crack*.004;
  return tint*clamp(shade,.1,1.6);
}
`;

// Dimensions in the scans and grooves stay fixed in street coordinates as the camera moves.
export function surfaceShader(shader: Shader, scans: Scans, body: string) {
  Object.assign(shader.uniforms, scans);
  shader.vertexShader =
    "varying vec2 groundPoint; varying vec2 slab; varying float altitude;\n" +
    shader.vertexShader.replace(
      "#include <begin_vertex>",
      `
    #include <begin_vertex>
    vec3 streetPosition=(modelMatrix*vec4(position,1.)).xyz;
    groundPoint=streetPosition.xz;
    slab=uv; altitude=streetPosition.y;
  `,
    );
  shader.fragmentShader =
    materials +
    shader.fragmentShader
      .replace(
        "#include <map_fragment>",
        `
    float relief=0.;
    ${body}
  `,
      )
      .replace("#include <opaque_fragment>", addSheen)
      .replace(
        "#include <normal_fragment_maps>",
        `
    #include <normal_fragment_maps>
    vec3 surfaceX=dFdx(-vViewPosition),surfaceY=dFdy(-vViewPosition);
    vec3 bx=cross(surfaceY,normal),by=cross(normal,surfaceX);
    float area=dot(surfaceX,bx);
    vec3 slope=(dFdx(relief)*bx+dFdy(relief)*by)*sign(area);
    normal=normalize(normal-slope/max(abs(area),.000003));
  `,
      );
}

export function streetSurface(mat: T.MeshStandardMaterial, scans: Scans) {
  const road = mat.name === "asphalt";
  if (!road && mat.name !== "concrete") return;
  mat.bumpMap = null;
  mat.customProgramCacheKey = () =>
    road ? "street-asphalt" : "street-concrete";
  mat.onBeforeCompile = (shader) =>
    surfaceShader(
      shader,
      scans,
      road
        ? "diffuseColor.rgb=asphaltColor(groundPoint,relief);"
        : "diffuseColor.rgb=concreteColor(groundPoint,groundPoint.x-.55,0.,relief);",
    );
}
