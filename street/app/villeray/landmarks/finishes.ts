import * as T from "three";
import { smallCopy } from "../pictures.ts";

// Each grain is one square of masonry, metal or wood that repeats, with its size in metres.
export const grains = {
  rockface: [4.2, 4.2],
  ashlar: [4.5, 4],
  brick: [2.52, 2.4],
  copper: [4, 4],
  slate: [2.5, 2.4],
  boards: [2.4, 2.4],
  limestone: [3, 3],
  gravel: [5, 5],
  shingle: [3, 2.8],
  rubble: [4, 4],
  yellowbrick: [2.52, 2.4],
  tile: [2.4, 2.4],
} as const;
const layers = Object.keys(grains) as (keyof typeof grains)[];
// Finishes without a grain come after every layer.
const plain = [
  "paint",
  "metal",
  "gilt",
  "glass",
  "leaded",
  "dark",
  "patina",
  "leaves",
  // The glass of a hall that is lit as long as the metro runs.
  "hall",
] as const;
export const kinds = [...layers, ...plain];
export type Kind = (typeof kinds)[number];
export const kindIndex = Object.fromEntries(
  kinds.map((kind, i) => [kind, i]),
) as Record<Kind, number>;

/** Added to the kind of what stands under a roof: no snow lies on it. */
export const underRoof = 64;

const noise = /* glsl */ `
float hash(vec2 p) { p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float hash3(vec3 p) { p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
// Value noise that repeats after a whole number of cells.
float grain(vec2 p, vec2 period) {
  vec2 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  vec2 a=mod(i,period), b=mod(i+1.,period);
  return mix(mix(hash(a),hash(vec2(b.x,a.y)),f.x),mix(hash(vec2(a.x,b.y)),hash(b),f.x),f.y);
}
float rough(vec2 uv, vec2 cells) {
  float sum=0., weight=.5;
  for (int i=0;i<5;i++) { sum+=weight*grain(uv*cells+float(i)*vec2(cells),cells); cells*=2.; weight*=.5; }
  return sum/.97;
}`;

// Relief in metres in x, then how light the stone is and how warm.
const relief = /* glsl */ `
struct Block { vec2 from; vec2 to; float id; };
// Which stone of a coursed wall holds this point. Joints wander from one course to the next.
Block coursed(vec2 p, vec2 size, float rows, float across, float wander, float shift) {
  float row=floor(p.y/size.y*rows);
  float cell=size.x/across;
  float start=(row*shift+hash(vec2(row,7.))*step(.001,wander))*cell;
  float x=mod(p.x-start,size.x);
  float i=floor(x/cell);
  float left=(i+wander*(hash(vec2(mod(i,across),row+3.))-.5))*cell;
  float right=(i+1.+wander*(hash(vec2(mod(i+1.,across),row+3.))-.5))*cell;
  float id=i;
  if (x<left) { right=left; id=i-1.; left=(i-1.+wander*(hash(vec2(mod(i-1.,across),row+3.))-.5))*cell; }
  else if (x>right) { left=right; id=i+1.; right=(i+2.+wander*(hash(vec2(mod(i+2.,across),row+3.))-.5))*cell; }
  Block b;
  b.from=vec2(x-left,p.y-row*size.y/rows);
  b.to=vec2(right-x,(row+1.)*size.y/rows-p.y);
  b.id=hash(vec2(mod(id,across)+11.,row+5.));
  return b;
}
vec3 surface(int layer, vec2 p, vec2 size) {
  vec2 uv=p/size;
  if (layer==0) {
    Block b=coursed(p,size,13.,6.,.62,.5);
    vec2 near=min(b.from,b.to);
    float d=min(near.x,near.y);
    float joint=smoothstep(.004,.011,d);
    vec2 middle=(b.from-b.to)*.5;
    float tilt=dot(middle,vec2(hash(vec2(b.id,1.)),hash(vec2(b.id,2.)))-.5)*.16;
    float lumps=rough(uv,vec2(18.));
    float chips=abs(rough(uv+.31,vec2(34.))-.5)*2.;
    float face=(.022+.034*b.id+tilt+.06*(lumps-.45)-.034*chips)*smoothstep(.0,.055,d);
    float tone=.86+.2*fract(b.id*7.13)+.3*(rough(uv,vec2(60.))-.5)+.4*(lumps-.5)-.3*chips*chips;
    tone*=.72+.28*smoothstep(0.,.05,d);
    return vec3(max(0.,face)*joint,mix(.6,tone,joint),fract(b.id*13.7));
  }
  if (layer==1) {
    Block b=coursed(p,size,9.,5.,.35,.5);
    vec2 near=min(b.from,b.to);
    float joint=smoothstep(.002,.008,min(near.x,near.y));
    float tone=.93+.12*fract(b.id*5.3)+.2*(rough(uv,vec2(40.))-.5);
    return vec3(.007*joint+.0022*rough(uv,vec2(90.)),mix(.55,tone,joint),fract(b.id*9.1));
  }
  if (layer==2 || layer==10) {
    Block b=coursed(p,size,36.,12.,0.,.5);
    vec2 near=min(b.from,b.to);
    float joint=smoothstep(.0035,.0075,min(near.x,near.y));
    float tone=(layer==2 ? .74+.44*b.id : .86+.24*b.id)+.3*(rough(uv,vec2(70.))-.5);
    return vec3(.007*joint+.003*rough(uv,vec2(90.)),mix(layer==2 ? 1.24 : .9,tone,joint),mix(.9,fract(b.id*9.1),joint));
  }
  if (layer==3) {
    float lane=fract(uv.x*8.);
    float ridge=1.-smoothstep(.013,.02,abs(lane-.5)*.5);
    float id=hash(vec2(floor(uv.x*8.-.5),4.));
    float lap=fract(uv.y*2.+id);
    float fold=smoothstep(.0,.006,lap)*(1.-smoothstep(.985,1.,lap));
    float streak=rough(uv,vec2(46.,3.));
    float cloud=rough(uv,vec2(5.,4.));
    float swell=.012*rough(uv,vec2(9.,5.));
    float tone=.98+.75*(streak-.5)+.3*(cloud-.5)+.1*id;
    float beside=smoothstep(.013,.02,abs(lane-.5)*.5)*(1.-smoothstep(.022,.05,abs(lane-.5)*.5));
    return vec3(.024*ridge+swell+.0025*fold,mix(tone*.66,tone,fold)*(1.-.42*beside)-.04*ridge,cloud);
  }
  if (layer==4) {
    Block b=coursed(p,size,14.,10.,.12,.5);
    float gap=smoothstep(.0015,.005,min(b.from.x,b.to.x));
    float lift=b.from.y<.0 ? 0. : 1.-b.from.y/(size.y/14.);
    float tone=.74+.46*b.id+.2*(rough(uv,vec2(36.,60.))-.5);
    float shadow=smoothstep(0.,.022,b.to.y);
    return vec3((.004+.008*lift)*gap+.0015*rough(uv,vec2(60.)),tone*mix(.5,1.,gap)*mix(.6,1.,shadow),fract(b.id*9.1));
  }
  if (layer==5) {
    float lane=fract(uv.x*20.), id=hash(vec2(floor(uv.x*20.),2.));
    float groove=smoothstep(.0,.05,min(lane,1.-lane));
    float line=rough(uv+vec2(0.,id),vec2(120.,4.));
    return vec3(.005*groove+.001*line,mix(.55,.84+.18*id+.4*(line-.5),groove),line);
  }
  if (layer==6) {
    float wide=rough(uv,vec2(4.)), fine=rough(uv,vec2(70.));
    return vec3(.0022*fine,1.+.16*(wide-.5)+.2*(fine-.5),wide);
  }
  if (layer==7) {
    float wide=rough(uv,vec2(5.)), fine=grain(uv*190.,vec2(190.));
    float seam=smoothstep(.0,.004,abs(fract(uv.x*5.)-.5)*1.);
    return vec3(.004*fine,.98+.35*(wide-.5)+.24*(fine-.5)-.1*(1.-seam),wide);
  }
  if (layer==8) {
    Block b=coursed(p,size,20.,10.,0.,.5);
    float gap=smoothstep(.002,.007,min(b.from.x,b.to.x));
    float shadow=smoothstep(0.,.02,b.to.y);
    float tone=.82+.32*b.id+.24*(grain(uv*230.,vec2(230.))-.5);
    return vec3(.004*(1.-b.from.y/.14)*gap+.001*rough(uv,vec2(80.)),tone*mix(.7,1.,gap)*mix(.6,1.,shadow),b.id);
  }
  if (layer==9) {
    vec2 q=uv*9.; vec2 cell=floor(q); float first=9., second=9., id=0.;
    for (int i=-1;i<=1;i++) for (int j=-1;j<=1;j++) {
      vec2 c=cell+vec2(i,j), m=mod(c,9.);
      vec2 s=c+.15+.7*vec2(hash(m+3.),hash(m+19.));
      vec2 away=abs(q-s); float l=max(max(away.x,away.y),.75*(away.x+away.y));
      if (l<first) { second=first; first=l; id=hash(m+41.); } else second=min(second,l);
    }
    float d=(second-first)*.22, joint=smoothstep(.006,.022,d);
    float lumps=rough(uv,vec2(18.));
    return vec3((.02+.02*id+.045*(lumps-.4))*smoothstep(0.,.07,d)*joint,mix(1.05,.72+.5*id+.3*(lumps-.5),joint),fract(id*13.7));
  }
  float square=8.; vec2 q=fract(uv*square); vec2 near=min(q,1.-q)*size/square;
  float joint=smoothstep(.0015,.004,min(near.x,near.y));
  return vec3(.004*joint,mix(.8,.98+.06*hash(floor(uv*square)),joint),.5);
}`;

/** Draws every grain once on the graphics card: slope across and up, lightness, warmth. */
function engrave(render: T.WebGLRenderer, side: number) {
  const target = new T.WebGLArrayRenderTarget(side, side, layers.length, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    magFilter: T.LinearFilter,
    wrapS: T.RepeatWrapping,
    wrapT: T.RepeatWrapping,
    anisotropy: 8,
    depthBuffer: false,
  });
  const material = new T.ShaderMaterial({
    uniforms: { layer: { value: 0 }, size: { value: new T.Vector2() } },
    vertexShader:
      "varying vec2 at; void main() { at=uv; gl_Position=vec4(position.xy,0.,1.); }",
    fragmentShader: `
      uniform int layer; uniform vec2 size; varying vec2 at;
      ${noise}
      ${relief}
      void main() {
        vec2 step=size/${side}.;
        vec2 p=at*size;
        vec3 here=surface(layer,p,size);
        float right=surface(layer,p+vec2(step.x,0.),size).x, left=surface(layer,p-vec2(step.x,0.)+size*vec2(step.x>p.x,0.),size).x;
        float up=surface(layer,p+vec2(0.,step.y),size).x, down=surface(layer,p-vec2(0.,step.y)+size*vec2(0.,step.y>p.y),size).x;
        vec2 slope=vec2(right-left,up-down)/(2.*step);
        slope/=1.+.5*length(slope);
        gl_FragColor=vec4(slope*.25+.5,here.y*.5,here.z);
      }`,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  const scene = new T.Scene().add(quad);
  const camera = new T.OrthographicCamera();
  quad.frustumCulled = false;
  const before = render.getRenderTarget();
  layers.forEach((name, i) => {
    material.uniforms.layer.value = i;
    material.uniforms.size.value.set(...grains[name]);
    render.setRenderTarget(target, i);
    render.render(scene, camera);
  });
  render.setRenderTarget(before);
  quad.geometry.dispose();
  material.dispose();
  return target;
}

/** One material for every landmark. The kind of each vertex picks its grain. */
export function finishes(
  render: T.WebGLRenderer,
  phone: boolean,
  snow: { value: number },
) {
  const side = phone ? 512 : 1024,
    target = engrave(render, side),
    small = smallCopy(render, target.texture, side, side, layers.length),
    drawn = small ?? target.texture;
  if (small) target.dispose();
  const material = new T.MeshStandardMaterial({
    roughness: 1,
    shadowSide: T.DoubleSide,
  });
  material.addEventListener("dispose", () => (small ?? target).dispose());
  const sizes = layers
    .map((name) => `vec2(${grains[name].map((n) => n.toFixed(3)).join()})`)
    .join();
  const first = layers.length;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.grains = { value: drawn };
    shader.uniforms.snow = snow;
    shader.vertexShader =
      `attribute vec4 finish;
      varying vec2 spot; varying vec3 place; varying vec3 facing; varying vec3 dye; flat varying int kind; flat varying int roofed;
      ` +
      shader.vertexShader.replace(
        "#include <uv_vertex>",
        `spot=uv; kind=int(finish.a*255.+.5); roofed=kind/${underRoof}; kind-=roofed*${underRoof}; dye=finish.rgb*finish.rgb;
        place=(modelMatrix*vec4(position,1.)).xyz; facing=mat3(modelMatrix)*normal;`,
      );
    shader.fragmentShader =
      `precision mediump sampler2DArray;
      uniform sampler2DArray grains; uniform float snow;
      varying vec2 spot; varying vec3 place; varying vec3 facing; varying vec3 dye; flat varying int kind; flat varying int roofed;
      const vec2 sizes[${first}]=vec2[](${sizes});
      float hash3(vec3 p) { p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
      float cloud(vec3 p) {
        vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
          mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);
      }
      float white;
      ` +
      shader.fragmentShader
        .replace(
          "#include <map_fragment>",
          /* glsl */ `
          bool grained=kind<${first};
          bool copper=kind==${kindIndex.copper} || kind==${kindIndex.patina};
          bool glass=kind==${kindIndex.glass} || kind==${kindIndex.leaded} || kind==${kindIndex.hall};
          vec4 texel=vec4(.5,.5,.5,.5);
          diffuseColor.rgb=dye;
          // Climbing plants drop their leaves for the winter and leave a net of brown stems.
          if (kind==${kindIndex.leaves} && snow>.02+.98*hash3(floor(place*3.))) {
            if (abs(cloud(place*vec3(3.4,1.7,3.4))-.5)>.022 && abs(cloud(place*vec3(6.,2.6,6.)+7.)-.5)>.02) discard;
            diffuseColor.rgb=vec3(.045,.032,.024);
          }
          float run=cloud(place*vec3(2.3,.13,2.3)+3.)*.55+cloud(place*vec3(6.7,.3,6.7))*.45;
          float upright=1.-abs(normalize(facing).y);
          if (grained) {
            texel=texture(grains,vec3(spot/sizes[kind],float(kind)));
            float wide=cloud(place*.23)*.6+cloud(place*vec3(1.1,.28,1.1)+9.)*.4;
            bool stony=kind==${kindIndex.rockface} || kind==${kindIndex.ashlar} || kind==${kindIndex.limestone} || kind==${kindIndex.rubble};
            diffuseColor.rgb*=2.*texel.b*(1.+(copper ? .3 : .15)*(wide-.5));
            // Bricks and stones of one wall differ a little in colour as well as in lightness.
            diffuseColor.rgb*=1.+(stony ? .8 : 1.)*mix(vec3(-.035,0.,.045),vec3(.045,0.,-.06),texel.a);
            // Rain runs down from the ledges: soot and rust on stone, bare metal and pale salts on copper.
            if (stony) diffuseColor.rgb*=mix(vec3(1.),vec3(.72,.67,.6),smoothstep(.5,.85,run)*upright*(kind==${kindIndex.limestone} ? .5 : 1.));
          } else if (kind==${kindIndex.leaded}) {
            // Lead lines draw small panes with a darker border.
            vec2 pane=abs(fract(spot*vec2(5.4,3.6))-.5);
            float thin=max(fwidth(spot.x),fwidth(spot.y));
            float lines=1.-smoothstep(.0,.06+thin*4.,.5-max(pane.x,pane.y));
            float piece=hash3(vec3(floor(spot*vec2(5.4,3.6)),3.));
            diffuseColor.rgb*=mix(.75+.6*piece,1.55,lines*.55*(1.-smoothstep(.05,.2,thin)));
          }
          if (copper) {
            float dark=smoothstep(.46,.78,run)*(.35+.65*upright);
            float pale=smoothstep(.5,.2,run)*(.3+.7*upright);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.075,.062)*(.7+texel.b),dark*.62);
            diffuseColor.rgb=mix(diffuseColor.rgb,dot(diffuseColor.rgb,vec3(.3,.6,.1))*vec3(1.16,1.27,1.17),pale*.55);
          }
          white=snow*smoothstep(.62,.8,normalize(facing).y+.12*(cloud(place*1.7)-.5))*(glass || roofed>0 ? 0. : 1.);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.8,.87),white*.95);
          `,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `float roughnessFactor=.92;
          if (copper) roughnessFactor=.62;
          else if (kind==${kindIndex.slate}) roughnessFactor=.6;
          else if (kind==${kindIndex.metal} || kind==${kindIndex.tile}) roughnessFactor=.42;
          else if (kind==${kindIndex.gilt}) roughnessFactor=.3;
          else if (glass) roughnessFactor=.16;
          roughnessFactor=mix(roughnessFactor,.9,white);`,
        )
        .replace(
          "#include <metalnessmap_fragment>",
          "float metalnessFactor=0.;",
        )
        .replace(
          "#include <normal_fragment_maps>",
          /* glsl */ `
          if (grained) {
            vec3 px=dFdx(-vViewPosition), py=dFdy(-vViewPosition);
            vec2 sx=dFdx(spot), sy=dFdy(spot);
            vec3 across=cross(py,normal), along=cross(normal,px);
            vec3 tangent=across*sx.x+along*sy.x, up=across*sx.y+along*sy.y;
            float size=max(dot(tangent,tangent),dot(up,up));
            vec2 slope=(texel.rg-.5)*4.*(1.-.8*white);
            if (size>0.) normal=normalize(normal-(tangent*slope.x+up*slope.y)*inversesqrt(size)*faceDirection);
          }`,
        )
        // Fronts in the shade take the same even light as the houses around them.
        .replace(
          "#include <aomap_fragment>",
          `reflectedLight.indirectDiffuse*=1.3*mix(vec3(1.),dot(irradiance,vec3(.3,.6,.1))/irradiance,.6);`,
        )
        .replace(
          "#include <opaque_fragment>",
          /* glsl */ `
          {
            vec3 eye=normalize(vViewPosition);
            vec3 mirrored=transformDirectionByInverseViewMatrix(reflect(-eye,normal),viewMatrix);
            float skyline=.26+.09*sin(mirrored.x*9.+mirrored.z*7.)+.035*sin(mirrored.x*41.-mirrored.z*37.);
            float open=smoothstep(skyline-.05,skyline+.06,mirrored.y);
            float grazing=pow(1.-clamp(dot(eye,normal),0.,1.),4.);
            vec3 across=mix(vec3(.075,.085,.07),vec3(.36,.5,.64),open);
            across*=dayNow.rgb;
            if (glass) {
              outgoingLight=mix(outgoingLight,across,.24+.6*grazing);
              // Schools, churches and halls keep a few rooms lit until late.
              if (nightNow.y>0.) {
                vec3 spot_=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz, out_=normalize((vec4(normal,0.)*viewMatrix).xyz);
                float along=dot(spot_.xz,vec2(out_.z,-out_.x));
                vec2 room_=floor(vec2(along/3.1,spot_.y/3.3));
                float hour_=nightNow.z<12.?nightNow.z+24.:nightNow.z;
                float lit_=step(cityDice(room_+floor(dot(spot_.xz,out_.xz)/9.)),.5-.42*smoothstep(20.,25.,hour_));
                if (kind==${kindIndex.hall}) lit_=1.-step(25.,hour_)*step(hour_,29.4);
                outgoingLight+=nightNow.y*lit_*(1.-.7*grazing)*vec3(.62,.47,.29)*(.55+.45*fract(spot_.y/3.3));
              }
            }
            else if (kind==${kindIndex.gilt}) outgoingLight=mix(outgoingLight,across*dye*3.2,.55);
            else if (kind==${kindIndex.metal} || kind==${kindIndex.tile}) outgoingLight=mix(outgoingLight,across,.07+.4*grazing);
          }
          #include <opaque_fragment>`,
        );
  };
  return material;
}
