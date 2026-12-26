import * as T from "three";
import { cityLight, cityLights } from "./cityLights.ts";
import { finishes } from "./shopRooms.ts";
import { skyLight, type SkyUniforms } from "./sky.ts";

/** Shops furnished at once, one row each in the table the shaders read. */
export const mostRooms = 40;
// The rooms that leave keep their rows while others come.
const sets = 2;

export function roomTable() {
  const values = new Float32Array(sets * mostRooms * 4 * 4);
  const table = new T.DataTexture(values, 4, sets * mostRooms, T.RGBAFormat, T.FloatType);
  return {
    table,
    /** The wall's origin and direction, the opening that shows the room, and the room's own size. */
    set(row: number, frame: T.Matrix4, opening: number[], room: number[]) {
      const e = frame.elements;
      const ox = e[12], oy = e[13], oz = e[14];
      values.set([ox, oy, oz, 0, e[0], e[2], 0, 0, ...opening, ...room], row * 16);
      table.needsUpdate = true;
    },
  };
}

const wallOf = `
  uniform highp sampler2D rooms;
  vec3 wallOrigin(int i){ return texelFetch(rooms,ivec2(0,i),0).xyz; }
  vec3 wallAlong(int i){ vec2 a=texelFetch(rooms,ivec2(1,i),0).xy; return vec3(a.x,0.,a.y); }`;

/**
 * Furniture seen through the glass. Each room keeps its true place on screen while its depth is
 * pressed into the few centimetres behind the glass, so the solid wall of the building needs no hole.
 */
export function roomMaterial(rooms: T.Texture, shared: Record<string, T.IUniform>, depth: number) {
  return new T.ShaderMaterial({
    uniforms: { rooms: { value: rooms }, ...shared, ...cityLights },
    side: T.DoubleSide,
    vertexShader: `
      ${wallOf}
      attribute vec3 trait;
      varying vec3 spot, facing, tint, local;
      flat varying vec3 size;
      flat varying int row;
      flat varying vec2 look;
      void main(){
        row=int(trait.x+.5); look=trait.yz;
        mat4 part=modelMatrix*instanceMatrix;
        vec4 world=part*vec4(position,1.);
        spot=world.xyz;
        size=vec3(length(part[0].xyz),length(part[1].xyz),length(part[2].xyz));
        facing=normalize(mat3(part)*(normal/(size*size)));
        local=position*size;
        tint=instanceColor;
        vec3 origin=wallOrigin(row), along=wallAlong(row), out_=vec3(-along.z,0.,along.x);
        origin+=out_*${depth.toFixed(3)};
        float before=dot(cameraPosition-origin,out_), behind=min(0.,dot(world.xyz-origin,out_));
        vec4 clip=projectionMatrix*viewMatrix*world;
        if(before<.02){ gl_Position=vec4(2.,2.,2.,1.); return; }
        vec3 pane=mix(cameraPosition,world.xyz,before/(before-behind));
        vec4 flat_=projectionMatrix*viewMatrix*vec4(pane,1.);
        float away=max(before,length(cameraPosition-origin)*.6);
        float share=.03*(away+5.)/(away*5.);
        clip.z=mix(flat_.z/flat_.w,clip.z/clip.w,min(share,.5))*clip.w;
        gl_Position=clip;
      }`,
    fragmentShader: `
      ${cityLight}
      ${wallOf}
      uniform float warm;
      varying vec3 spot, facing, tint, local;
      flat varying vec3 size;
      flat varying int row;
      flat varying vec2 look;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      vec3 product(float n){
        float k=floor(n*9.);
        return k<1.?vec3(.5,.045,.03):k<2.?vec3(.62,.36,.05):k<3.?vec3(.05,.13,.33):k<4.?vec3(.6,.57,.48):k<5.?vec3(.07,.2,.08):
          k<6.?vec3(.045,.04,.04):k<7.?vec3(.55,.2,.03):k<8.?vec3(.25,.33,.38):vec3(.3,.16,.08);
      }
      vec3 bright(float n){ return .5+.5*cos(6.2831853*(n+vec3(0.,.33,.67))); }
      void main(){
        vec3 origin=wallOrigin(row), along=wallAlong(row), out_=vec3(-along.z,0.,along.x);
        vec4 hole=texelFetch(rooms,ivec2(2,row),0), room=texelFetch(rooms,ivec2(3,row),0);
        origin+=out_*${depth.toFixed(3)};
        float before=dot(cameraPosition-origin,out_), behind=dot(spot-origin,out_);
        vec3 pane=mix(cameraPosition,spot,before/(before-min(0.,behind)))-origin;
        float u=dot(pane,along);
        if(u<hole.x||u>hole.y||pane.y<hole.z||pane.y>hole.w) discard;
        vec3 n=normalize(facing);
        vec3 eye=normalize(cameraPosition-spot);
        if(dot(n,eye)<0.) n=-n;
        vec3 here=spot-origin;
        float across=dot(here,along), deep=max(0.,-behind), high=here.y-room.z;
        int f=int(look.x+.5);
        vec3 c=tint;
        vec3 ln=abs(normalize(cross(dFdx(local),dFdy(local))));
        vec2 at=ln.y>.6?local.xz:ln.x>.6?local.zy:local.xy;
        float px=length(fwidth(at));
        float fine=1.-smoothstep(.01,.05,px);
        if(f==${finishes.boards}){
          vec2 q=ln.y>.6?at.yx:at; float r=floor(q.y/.11);
          c*=.82+.3*hash(vec2(r,floor(q.x/1.3+hash(vec2(r,3.))*4.)));
          c*=1.-.35*fine*smoothstep(.93,1.,fract(q.y/.11));
        }else if(f==${finishes.tiles}){
          float s=ln.y>.6?.32:.15; vec2 q=fract(at/s);
          c*=.94+.1*hash(floor(at/s));
          c*=1.-.25*fine*max(step(.95,q.x),step(.95,q.y));
        }else if(f==${finishes.packages}){
// Boxes, cans and bags side by side, each with its label.
          float line_=floor(at.y/.19+3.), lot=floor(at.x/.31)+line_*7.;
          float wide=.05+.09*hash(vec2(lot,floor(tint.r*91.)));
          vec2 cell=vec2(floor(at.x/wide),line_); vec2 q=vec2(fract(at.x/wide),fract(at.y/.19+3.));
          float brand=hash(vec2(lot,floor(tint.g*77.))), pick=hash(cell+lot);
          vec3 pack=product(brand);
          float label=step(.12,q.x)*step(q.x,.88)*step(.25+.2*fract(brand*7.),q.y)*step(q.y,.62+.2*fract(brand*3.));
          c=mix(pack,product(fract(brand*5.7+.2)),label*.85);
          float tall=.72+.26*fract(brand*11.);
          c*=.8+.3*pick;
          c*=1.-.6*step(.94,q.x)-.72*step(tall,q.y);
          c=mix(tint*.42+.05,c,1.-smoothstep(.06,.2,px));
        }else if(f==${finishes.books}){
          float id=floor(at.x/.034); float pick=hash(vec2(id,floor(size.x*50.)));
          c=mix(tint,bright(pick)*.6+.12,.6)*(.55+.6*fract(pick*9.));
          float rise=fract(at.y/.28);
          c*=1.-.6*step(.86,fract(at.x/.034));
          c=mix(c,vec3(.8,.7,.45),.6*step(.7,rise)*step(rise,.75)*step(.4,pick));
          c=mix(tint*.45,c,fine);
        }else if(f==${finishes.folds}){
          float a=dot(at,vec2(1.,.06));
          c*=.78+.26*sin(a*48.+3.*sin(a*9.))*(1.-smoothstep(.02,.09,px));
        }else if(f==${finishes.bottles}){
          float id=floor(at.x/.078); vec2 q=vec2(fract(at.x/.078)-.5,fract(at.y/.3));
          float pick=hash(vec2(id,floor(at.y/.3)));
          float body=step(abs(q.x),q.y<.62?.42:mix(.42,.14,smoothstep(.62,.74,q.y)))*step(q.y,.95);
          vec3 glass=pick<.35?vec3(.12,.2,.1):pick<.6?vec3(.32,.15,.05):pick<.8?vec3(.55,.62,.62):bright(pick)*.5;
          glass=mix(glass,vec3(.8,.76,.65),step(.2,q.y)*step(q.y,.5)*.8);
          glass*=.65+.7*(1.-smoothstep(.0,.42,abs(q.x+.12)));
          c=mix(tint*.35,glass,body*(1.-smoothstep(.04,.12,px))+.4*smoothstep(.04,.12,px));
        }else if(f==${finishes.mirror}){
          c=mix(vec3(.28,.32,.34),vec3(.75,.8,.82),clamp(.5+.5*sin(across*3.+high*2.2+dot(eye,along)*4.),0.,1.)*.6);
        }else if(f==${finishes.brick}){
          float r=floor(at.y/.075); vec2 q=vec2(fract(at.x/.21+.5*mod(r,2.)),fract(at.y/.075));
          float pick=hash(vec2(floor(at.x/.21+.5*mod(r,2.)),r));
          c=mix(tint,vec3(.33,.13,.085)*(.7+.6*pick),.85);
          c=mix(c,vec3(.42,.38,.33),fine*max(step(.95,q.x),step(.86,q.y)));
        }else if(f==${finishes.print}){
          vec2 q=at/size.xy; float pick=hash(floor(tint.rg*91.));
          float hill=step(q.y,.35+.12*sin(q.x*7.+pick*9.)); float sun=step(length((q-vec2(.25-.5*pick,.68))*size.xy),.09);
          c=mix(mix(tint,vec3(.86,.82,.72),.55),mix(tint*.6,bright(pick)*.5,.4),hill); c=mix(c,vec3(.85,.45,.2),sun);
        }
        else if(f==${finishes.notice}){
          // A heading, a picture or none, and lines of words too small to read.
          vec2 q=at/size.xy+vec2(.5,0.); float pick=hash(floor(tint.rg*91.)+floor(size.xy*37.));
          vec3 paper=mix(tint,vec3(.86,.84,.78),step(.45,pick)*.75), dark=mix(tint*.3,bright(pick)*.35,.5);
          vec2 rim=step(vec2(.08),q)*step(q,vec2(.92));
          float in_=rim.x*rim.y;
          float head=step(.8,q.y)*in_;
          float photo=step(.42,q.y)*step(q.y,.76)*in_*step(.35,fract(pick*7.));
          float words=step(q.y,mix(.76,.38,step(.35,fract(pick*7.))))*in_*step(.45,fract(q.y*14.))*step(q.x,.55+.37*hash(vec2(floor(q.y*14.),pick)));
          c=mix(paper,dark,head*.8);
          c=mix(c,mix(product(fract(pick*3.7)),product(fract(pick*9.1)),step(.5+.2*sin(q.y*9.+pick*20.),q.x))*.9+.06,photo*.85);
          c=mix(c,dark,words*.5*fine+words*.15);
        }
        // Daylight comes from the street and fades towards the back, where the lamps take over.
        float facingOut=dot(n,out_);
        float day=exp(-deep*.62)*(.42+.58*max(0.,facingOut)+.28*max(0.,n.y));
        float lamps=(.5+.32*max(0.,n.y)+.2*max(0.,facingOut))*mix(.75,1.15,smoothstep(0.,room.w,high));
        float corner=min(min(across-room.x,room.y-across),min(high+.02,room.w-high));
        float shut=.45+.55*smoothstep(0.,.45,corner);
        shut*=.6+.4*smoothstep(0.,.5,abs(deep-look.y*0.)*.0+corner);
        // After closing one lamp stays on at the back.
        lamps*=mix(.1+.12*smoothstep(1.,4.,deep),1.,shopOpen(cityDice(floor(origin.xz))));
        vec3 light=dayNow.rgb*vec3(.78,.86,.95)*day*mix(.62,.4,warm)+mix(vec3(1.,.9,.74),vec3(1.,.78,.5),warm)*lamps*mix(.3,.52,warm);
        vec3 seen=c*light*shut;
        if(look.y>0.) seen=mix(seen,c*mix(vec3(1.),vec3(1.05,.86,.62),warm*.6)*look.y,min(1.,look.y));
        gl_FragColor=vec4(seen,1.);
      }`,
  });
}

/** Clear glass that mirrors the sky, the houses across the street and the road, most of all edge on. */
export function glassMaterial(shared: Record<string, T.IUniform>, sky: SkyUniforms) {
  return new T.ShaderMaterial({
    uniforms: { ...shared, ...sky, ...cityLights },
    transparent: true,
    depthWrite: false,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    vertexShader: `
      attribute float ground;
      varying vec3 spot, facing; varying vec2 rim; varying float road;
      void main(){ spot=position; facing=normal; rim=uv; road=ground; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: `
      ${cityLight}
      ${skyLight}
      uniform float warm;
      varying vec3 spot, facing; varying vec2 rim; varying float road;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      float soft(vec2 p){ vec2 i=floor(p),f=fract(p); f*=f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
      vec3 across(vec3 way, vec3 n){
        vec3 side=vec3(n.z,0.,-n.x);
        float out_=max(.03,dot(way,n));
        // A row of houses seventeen metres away, each with its own height, colour and windows.
        float reach=17./out_;
        vec3 hit=spot+way*reach;
        float u=dot(hit,side), v=hit.y-road;
        float lot=floor(u/7.6), pick=hash(vec2(lot,3.));
        float roof=6.8+3.6*pick;
        vec3 sky=min(skyLight(way),vec3(1.7));
        vec3 wall=mix(vec3(.24,.115,.08),vec3(.36,.31,.25),step(.6,hash(vec2(lot,9.))))*(.75+.6*hash(vec2(lot,5.)));
        vec2 cell=vec2(fract(u/7.6*3.),fract((v-.4)/3.1));
        float pane=step(.28,cell.x)*step(cell.x,.72)*step(.28,cell.y)*step(cell.y,.8);
        wall=mix(wall,vec3(.12,.15,.18),pane*.85);
        // What is not the sky is as bright as the day, or has a window lit after dark.
        vec3 lit=homeLight(vec2(lot,floor((v-.4)/3.1)),floor(u/2.53)).rgb*pane;
        vec3 c=mix(wall*dayNow.rgb+lit*.7+lampColour*wall*.12*nightNow.x,sky,smoothstep(-.25,.25,v-roof));
        // Street trees stand before them.
        float near=11./out_; vec3 t=spot+way*near; float a=dot(t,side);
        float crown=soft(vec2(a*.17,2.))*1.3+.35*soft(vec2(a,t.y)*1.1)-.12*abs(t.y-road-5.2);
        c=mix(c,mix(vec3(.09,.15,.05),vec3(.16,.13,.11),warm)*dayNow.rgb*(.6+.8*soft(vec2(a,t.y)*3.)),smoothstep(.62,.8,crown)*(1.-.65*warm));
        float car=8./out_; vec3 k=spot+way*car; float b=dot(k,side), h=k.y-road;
        float bay=floor(b/5.6), x=abs(fract(b/5.6)-.5)*5.6;
        float body=step(x,2.15)*step(h,.95)+step(x,1.2-.5*(h-.95))*step(h,1.45)*step(.95,h);
        if(way.y<-.005){
          float floor_=(road-spot.y)/way.y; vec3 g=spot+way*floor_; float d=dot(g-spot,n);
          vec3 stone=mix(d<4.?vec3(.48,.46,.43):vec3(.2,.2,.21),vec3(.72,.76,.82),warm*.8);
          c=mix(c,stone*(dayNow.rgb+lampColour*.14*nightNow.x),step(d,17.));
          if(d<car*out_) body=0.;
        }
        c=mix(c,(dayNow.rgb+lampColour*.12*nightNow.x)*mix(vec3(.05,.055,.06),vec3(.45,.46,.47),hash(vec2(bay,1.)))*(h>.95?.5:1.),clamp(body,0.,1.)*step(.42,hash(vec2(bay,6.)))*step(0.,h));
        return c;
      }
      void main(){
        vec3 n=normalize(facing), eye=normalize(cameraPosition-spot);
        float face=dot(eye,n);
        if(face<=0.) discard;
        // Large sheets are never perfectly flat.
        vec3 bent=normalize(n+vec3(.006*sin(spot.y*1.9+spot.x),.004*sin(spot.x*1.3+spot.z*1.7),.006*sin(spot.y*1.6+spot.z)));
        vec3 way=reflect(-eye,bent);
        float mirror=.12+.86*pow(1.-face,4.2);
        float dust=.012+.02*smoothstep(.35,0.,rim.y);
        vec3 c=across(way,n)*mirror+dayNow.rgb*vec3(.6,.62,.62)*dust;
        gl_FragColor=vec4(c,clamp(mirror+dust+.05,0.,1.));
      }`,
  });
}
