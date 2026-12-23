import * as T from "three";
import { Pictures } from "./villeray/pictures.ts";

export function pavingScans(refresh: () => void) {
  const loader = new Pictures();
  function scan(name: string) {
    const tex = loader.load("/paving/" + name + ".webp", refresh);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.anisotropy = 4;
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
vec3 asphaltColor(vec2 p, out float relief) {
  vec2 uv=mat2(.925,-.38,.38,.925)*p;
  float grain=textureTone(aggregate,uv*.26,.51);
  float wear=stoneNoise(p);
  float patches=textureTone(castStone,p*.081,.49);
  vec2 warp=vec2(sin(uv.x*1.35+uv.y*.8),cos(uv.y*1.6-uv.x*.7))*.024;
  float cracked=textureTone(fractured,uv.yx*vec2(.23,.29)+warp,.35);
  float open=smoothstep(-.04,.07,wear-.45*patches);
  float chips=max(-.12,textureTone(fractured,uv*.64,.35));
  float shade=1.+grain*2.75+wear*1.8+patches*.65+chips*.95+cracked*open*2.25;
  relief=grain*.008+cracked*open*.006+chips*.003;
  return vec3(.134,.137,.142)*clamp(shade,.21,2.);
}

vec3 concreteColor(vec2 p,float station,float band,out float relief){
  if(band>.5 && band<1.5)p+=altitude*vec2(.52,.84);
  float fine=textureTone(castStone,p*.48,.49);
  float dirt=textureTone(aggregate,mat2(.08,-.19,.19,.08)*p,.51);
  float grain=textureTone(castStone,p*.113,.49);
  float t=station/1.55;
  float tone=fract(sin(mod(floor(t),249.)*7.13)*157.21)-.5;
  float seam=abs(fract(t+.5)-.5)*1.55;
  float aa=max(.002,.72*fwidth(station));
  float cut=1.-smoothstep(.003,.009+aa,seam+fine*.013);
  cut*=min(1.,.013/aa);
  float border=1.-smoothstep(.022,.059+aa,seam);
  float shade=1.+fine*1.36+grain*.78+dirt*1.24+tone*.265;
  float pitting=smoothstep(.05,.15,-grain*.78-fine*.74-dirt*.54);
  shade-=.135*pitting;
  shade*=1.-cut*.69-border*.095;
  if(band>1.5){
    shade*=1.05-.58*smoothstep(2.84,2.99,band)+.11*(1.-smoothstep(2.,2.16,band));
  }else if(band>.5)shade*=.66;
  relief=fine*.0035-cut*.006;
  return vec3(.47,.443,.402)*clamp(shade,.12,1.6);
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
