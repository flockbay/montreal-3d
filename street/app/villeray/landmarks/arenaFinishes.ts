import * as T from "three";

type Snow = { value: number };

const noise = /* glsl */ `
float speck(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float cloud(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(speck(i),speck(i+vec2(1.,0.)),f.x),mix(speck(i+vec2(0.,1.)),speck(i+1.),f.x),f.y);
}
float wear(vec2 p){ return cloud(p)*.5+cloud(p*2.3+7.)*.3+cloud(p*5.1+3.)*.2; }
// A groove every \`gap\` metres that fades out before it shimmers.
float groove(float p,float gap,float width){
  float d=abs(fract(p/gap+.5)-.5)*gap, a=fwidth(p);
  return (1.-smoothstep(width*.5,width*.5+a,d))*min(1.,width/max(a,.0001));
}
`;

// The lines of a tennis court, in metres from the net and from the middle.
const courtLines = /* glsl */ `
float stroke(float d,float width){
  float a=max(fwidth(d),.0004), w=max(width,a*.7);
  return clamp((w*.5-abs(d))/a+.5,0.,1.);
}
float within(float d,float reach){ return step(abs(d),reach); }
vec3 tennis(vec2 p){
  float a=abs(p.x), b=abs(p.y);
  float line=stroke(a-11.86,.1)*within(b,5.485);
  line=max(line,stroke(b-5.46,.05)*within(a,11.91));
  line=max(line,stroke(b-4.09,.05)*within(a,11.91));
  line=max(line,stroke(a-6.4,.05)*within(b,4.115));
  line=max(line,stroke(p.y,.05)*within(a,6.4));
  line=max(line,stroke(p.y,.05)*step(11.7,a)*step(a,11.86));
  float inner=step(a,11.885)*step(b,5.485);
  float play=wear(p*vec2(.35,.5))-.5;
  float baseline=exp(-pow((a-12.3)/1.1,2.))*exp(-pow(p.y/2.6,2.));
  vec3 green=vec3(.168,.265,.102)*(1.+.16*play), blue=vec3(.036,.078,.205)*(1.+.13*play);
  vec3 floor_=mix(green,blue,inner);
  floor_*=1.-.12*baseline+.05*(speck(floor(p*90.))-.5);
  return mix(floor_,vec3(.72,.73,.7),line*.93);
}
`;

function withSnow(
  material: T.Material,
  snow: Snow,
  name: string,
  vertex: string,
  moved: string,
  head: string,
  body: string,
  end = "",
) {
  material.customProgramCacheKey = () => "stadium-" + name;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.snow = snow;
    shader.vertexShader =
      vertex +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n" + moved,
      );
    shader.fragmentShader =
      "uniform float snow;\n" +
      noise +
      head +
      shader.fragmentShader
        .replace(
          "#include <color_fragment>",
          "#include <color_fragment>\n" + body,
        )
        .replace(
          "#include <opaque_fragment>",
          end + "\n#include <opaque_fragment>",
        );
  };
}

/** Concrete, steel, cladding and paint, told apart by each face's finish. */
export function buildingMaterial(
  snow: Snow,
  rogers: [number, number],
  round: number[],
) {
  const material = new T.MeshLambertMaterial({ side: T.DoubleSide });
  withSnow(
    material,
    snow,
    "building",
    "attribute vec3 tone;attribute float finish;varying vec3 vTone,vSpot,vWay;varying float vFinish;\n",
    "vTone=tone*tone;vSpot=position;vWay=normal;vFinish=finish;",
    "varying vec3 vTone,vSpot,vWay;varying float vFinish;\n" + courtLines,
    /* glsl */ `
    {
      int kind=int(vFinish+.5);
      vec3 way=normalize(vWay), c=vTone;
      bool level=abs(way.y)>.7;
      float along=abs(way.x)>abs(way.z) ? vSpot.z : vSpot.x;
      vec2 bowl=vSpot.xz-vec2(${round
        .slice(0, 2)
        .map((v) => v.toFixed(3))
        .join()});
      float far=length(bowl);
      if(bowl.x>9. && (abs(far-46.)<3.5 || abs(far-21.5)<.2)) along=atan(bowl.y,bowl.x)*far;
      vec2 p=level ? vSpot.xz : vec2(along,vSpot.y);
      float blur=max(fwidth(p.x),fwidth(p.y));
      float old=wear(p*.35), streak=level ? .5 : wear(vec2(p.x*1.7,p.y*.12));
      if(kind==0){
        float pores=(speck(floor(p*45.))-.5)*(1.-smoothstep(.01,.05,blur));
        c*=.86+.34*(old-.5)+.3*cloud(p*.09)+.05*pores;
        if(level){ c*=1.-.1*groove(p.x,7.5,.02); }
        else {
          c*=1.-.24*smoothstep(.55,.8,streak);
          c*=1.-.3*groove(p.x,2.5,.014)-.22*groove(p.y,1.25,.012);
          vec2 tie=(fract(p/vec2(1.25,.625))-.5)*vec2(1.25,.625);
          c*=1.-.4*(1.-smoothstep(.016,.03,length(tie)))*(1.-smoothstep(.01,.04,blur));
        }
      }
      else if(kind==1){ c*=.93+.14*old; }
      else if(kind==2){
        float ribs=sin(p.y*6.2831853/.15)*(1.-smoothstep(.03,.09,blur));
        c*=.95+.1*old+.05*ribs;
        c*=1.-.45*groove(p.y,1.55,.03)-.3*groove(p.x,7.5,.03);
        c*=1.-.08*smoothstep(.55,.85,streak);
      }
      else if(kind==3){
        float course=floor(p.y/.2);
        vec2 brick=vec2(p.x+mod(course,2.)*.2,p.y);
        float each=speck(vec2(floor(brick.x/.4),course))-.5;
        float detail=1.-smoothstep(.04,.2,blur);
        c*=.88+.2*old+.26*each*detail;
        c*=1.-.4*max(groove(brick.x,.4,.012),groove(p.y,.2,.012));
        c*=1.-.24*smoothstep(.5,.85,streak);
      }
      else if(kind==4){
        float slat=fract(p.y/.11);
        c*=mix(.93,.76+.3*slat,1.-smoothstep(.03,.08,blur))*(.96+.08*old);
        c*=1.-.07*smoothstep(.55,.85,streak);
      }
      else if(kind==5){
        c*=.93+.16*(cloud(p*.12)-.3)+.1*(old-.5);
        c*=1.-.1*groove(p.x,3.,.05);
        // Rust and soot gather around the machines on the press roof.
        float soot=smoothstep(.5,.72,wear(vSpot.xz*.3+19.))*(1.-smoothstep(1.5,3.6,abs(far-44.8)));
        if(bowl.x>9.) c=mix(c,vec3(.27,.21,.14)*(.6+.8*old),soot*.62);
      }
      else if(kind==6){ c=tennis(vSpot.z>50. ? vSpot.xz-vec2(${rogers.map((v) => v.toFixed(3)).join()}) : vSpot.xz); }
      else if(kind==9){ c*=.45+1.1*cloud(vSpot.xz*9.+vSpot.y*7.); }
      else if(kind==11){
        float stones=(speck(floor(p*22.))-.5)*(1.-smoothstep(.02,.09,blur));
        c*=.84+.3*cloud(p*vec2(.03,.16))+.22*(old-.5)+.22*stones;
        c*=1.-.3*smoothstep(.6,.8,wear(p*.08+31.));
        c*=1.-.12*groove(p.y,9.4,.12);
      }
      else if(kind==10){ c*=1.+.3*sin(p.x*6.2831853/.3)*(1.-smoothstep(.05,.15,blur)); }
      // Water leaves the foot of a wall and the edge of a tread darker.
      if(snow>0. && (way.y>.5 || kind==6)){
        float cover=kind==6 ? .97 : clamp(.62+.75*(wear(vSpot.xz*.6)-.2),.45,.97);
        c=mix(c,vec3(.72,.79,.86)*(.95+.1*old),snow*cover);
      }
      diffuseColor.rgb=c;
    }`,
  );
  return material;
}

/** Glass with a dim room behind it and the sky in front of it. */
export function glassMaterial(snow: Snow) {
  const material = new T.MeshLambertMaterial({ side: T.DoubleSide });
  withSnow(
    material,
    snow,
    "glass",
    "attribute vec3 tone;attribute vec2 spot;varying vec3 vTone;varying vec2 vPane;\n",
    "vTone=tone;vPane=spot;",
    "varying vec3 vTone;varying vec2 vPane;\n",
    /* glsl */ `
      float room=speck(floor(vec2(vPane.x/2.4,3.)));
      diffuseColor.rgb=vTone*(.65+.8*room);`,
    /* glsl */ `
      vec3 eye=normalize(vViewPosition);
      vec3 mirrored=transformDirectionByInverseViewMatrix(reflect(-eye,normal),viewMatrix);
      float block=atan(mirrored.z,mirrored.x)*7.;
      float skyline=.05+.09*speck(vec2(floor(block),3.))+.02*wear(vec2(block*6.,1.));
      float open=smoothstep(skyline-.012,skyline+.015,mirrored.y);
      vec3 heaven=mix(vec3(.36,.46,.55),vec3(.14,.26,.48),smoothstep(.05,.8,mirrored.y));
      heaven=mix(heaven,vec3(.62),.4*smoothstep(.45,.7,wear(mirrored.xz/(.3+abs(mirrored.y))*1.6))*smoothstep(.12,.4,mirrored.y));
      vec3 across=mix(vec3(.07,.085,.06),heaven,open);
      float grazing=pow(1.-clamp(abs(dot(eye,normal)),0.,1.),5.);
      outgoingLight=mix(outgoingLight,across*dayNow.rgb,.2+.55*grazing);
      if (nightNow.y>0.) outgoingLight+=nightNow.y*mix(.12,1.,step(7.,nightNow.z)*step(nightNow.z,23.))*vec3(.5,.44,.33)*(.6+.5*room);`,
  );
  return material;
}

/** Moulded seats, tinted one by one. */
export function seatMaterial(snow: Snow) {
  const material = new T.MeshLambertMaterial({ side: T.DoubleSide });
  withSnow(
    material,
    snow,
    "seat",
    "varying vec3 vUp;\n",
    "vUp=normal;",
    "varying vec3 vUp;\n",
    "diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.79,.86),snow*smoothstep(.45,.8,normalize(vUp).y)*.93);",
  );
  return material;
}

/** Leaves the ground out where a building goes deeper than the terrain. */
export function sinkGround(
  material: T.Material,
  [x, z, angle]: [number, number, number],
  sunk: number[][],
  round: [number, number, number],
) {
  const compile = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  const n = (v: number) => v.toFixed(3);
  material.customProgramCacheKey = () => key + "/sunk";
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    const c = Math.cos(angle),
      s = Math.sin(angle);
    shader.fragmentShader = shader.fragmentShader.replace(
      "void main() {",
      `void main() {
      {
        vec2 g=groundPoint-vec2(${n(x)},${n(z)});
        if(dot(g,g)<32400.){
          vec2 q=vec2(${c.toFixed(6)}*g.x-(${s.toFixed(6)})*g.y,${s.toFixed(6)}*g.x+${c.toFixed(6)}*g.y);
          if(${sunk
            .map(
              ([a, b, d, e]) =>
                `(q.x>${n(a)}&&q.x<${n(d)}&&q.y>${n(b)}&&q.y<${n(e)})`,
            )
            .join(
              "||",
            )}||(q.x>20.&&distance(q,vec2(${n(round[0])},${n(round[1])}))<${n(round[2])})) discard;
        }
      }`,
    );
  };
}
