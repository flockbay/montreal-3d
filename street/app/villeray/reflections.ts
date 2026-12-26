import * as T from "three";
import { Pictures } from "./pictures.ts";
import skies from "./skies.ts";
import type { Sky } from "./light";

/**
 * What polished things in a street mirror: the photographed sky above two rows
 * of houses, trees, parked cars and the road. Only for materials that ask for it.
 */
export function reflections(render: T.WebGLRenderer, changed: () => void) {
  const uniforms = {
    photo: { value: null as T.Texture | null },
    peak: { value: 6 },
    snow: { value: 0 },
  };
  const street = new T.Scene();
  const shell = new T.Mesh(
    new T.SphereGeometry(10, 64, 48),
    new T.ShaderMaterial({
      uniforms,
      side: T.BackSide,
      vertexShader: `varying vec3 way; void main(){ way=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `
        uniform sampler2D photo; uniform float peak, snow; varying vec3 way;
        float hash(float n){ return fract(sin(n*91.17)*4375.85); }
        float noise(vec2 p){
          vec2 i=floor(p), f=p-i; f=f*f*(3.-2.*f);
          float n=i.x+i.y*57.;
          return mix(mix(hash(n),hash(n+1.),f.x),mix(hash(n+57.),hash(n+58.),f.x),f.y);
        }
        // The street runs the way most streets of the district do, seen from its middle.
        const vec2 along=vec2(.924,.382);
        void main(){
          vec3 d=normalize(way);
          vec2 uv=vec2(atan(d.x,-d.z)/6.2831853+.5,clamp(asin(clamp(d.y,0.,1.))/1.5707963,.002,.998));
          vec3 light=pow(textureLod(photo,uv,0.).rgb,vec3(2.2))*peak;
          float down=dot(d.xz,along), aside=dot(d.xz,vec2(-along.y,along.x)), side=sign(aside);
          aside=max(abs(aside),1e-3);
          // Fronts at eleven metres on both sides, one of them in the sun.
          float x=down/aside*11., y=1.+d.y/aside*11.;
          float house=floor(x/7.6)+side*37.5, own=fract(x/7.6);
          float roof=6.6+floor(hash(house)*2.4)*2.1;
          float sun=side>0.?1.25:.55;
          vec3 brick=mix(vec3(.25,.115,.08),vec3(.42,.37,.31),step(.6,hash(house+7.)))*(.7+.5*hash(house+3.));
          float bay=abs(fract(own*3.)-.5), storey=fract((y-.5)/3.1);
          float window=step(bay,.24)*step(.3,storey)*step(storey,.8)*step(1.,y);
          vec3 wall=mix(brick,mix(vec3(.05,.06,.07),light*.35+.05,step(.7,hash(house+floor(own*3.)*3.+floor(y/3.1)))),window);
          wall=mix(wall,brick*.4,step(roof-.5,y));
          wall*=sun;
          float far=smoothstep(60.,190.,abs(x));
          vec3 c=mix(light,mix(wall,vec3(.42,.47,.52)*sun,far*.8),step(y,roof)*(1.-smoothstep(150.,260.,abs(x))));
          // Trees along the kerb, bare in winter.
          float tx=down/aside*7., ty=1.+d.y/aside*7., tree=floor(tx/11.);
          float crown=length(vec2(fract(tx/11.)-.5-.2*hash(tree+side*9.),(ty-6.6)/9.5)*vec2(1.5,1.7));
          float leaves=smoothstep(.62,.5,crown+.3*noise(vec2(tx,ty)*2.3))*step(.25,hash(tree+side*5.))*(1.-smoothstep(90.,160.,abs(tx)));
          c=mix(c,vec3(.075,.12,.035)*sun*(.5+noise(vec2(tx,ty)*4.)),leaves*(1.-.85*snow));
          // Parked cars, and the road between them.
          float px=down/aside*4.2, py=1.+d.y/aside*4.2, pc=floor(px/5.6), pu=abs(fract(px/5.6)-.5);
          float height=mix(1.42,.85,smoothstep(.2,.36,pu))*step(pu,.44)*step(.18,hash(pc+side*3.));
          vec3 body=mix(vec3(.05),vec3(.5),hash(pc+side*11.)*hash(pc+side*11.))*sun;
          if(py<height&&py>0.) c=mix(body,vec3(.03,.035,.04),step(.88,py));
          if(d.y<0.){
            float t=1./-d.y, off=aside*t;
            vec3 road=mix(vec3(.15,.15,.155),vec3(.62,.66,.72),snow*.8);
            road=mix(road,mix(vec3(.36,.355,.34),vec3(.75,.8,.86),snow),step(5.2,off));
            road*=mix(1.,.8,noise(vec2(down,off)*t*.7));
            if(off<4.2||py<0.) c=mix(road,vec3(.4),smoothstep(60.,250.,t));
          }
          gl_FragColor=vec4(min(c,vec3(9.)),1.);
        }`,
    }),
  );
  street.add(shell);
  const maker = new T.PMREMGenerator(render);
  let target: T.WebGLRenderTarget | undefined;
  const users = new Set<T.MeshStandardMaterial>();
  let latest: Sky | undefined;
  let arrived = () => {};
  const first = new Promise<void>((done) => (arrived = done));
  const probe = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType });
  return {
    use<M extends T.MeshStandardMaterial>(material: M) {
      users.add(material);
      material.envMap = target?.texture ?? null;
      // The drawn sky is several times brighter beside a sunlit road than a real one.
      material.envMapIntensity = 0.4;
      return material;
    },
    /** Once there is something to mirror, so that what mirrors it is made ready with it. */
    first,
    async show(sky: Sky, snow: number) {
      try {
        await this.paint(sky, snow);
      } finally {
        arrived();
      }
    },
    async paint(sky: Sky, snow: number) {
      latest = sky;
      const photo = await new Pictures().loadAsync(
        `/sky/${sky}-phone.webp`,
      );
      // Drawing at once would wait for every program the chip still has to make.
      const before = render.getRenderTarget();
      render.setRenderTarget(probe);
      const ready = render.compileAsync(street, new T.PerspectiveCamera());
      render.setRenderTarget(before);
      await ready;
      if (latest !== sky) return photo.dispose();
      photo.wrapS = T.RepeatWrapping;
      photo.generateMipmaps = false;
      photo.minFilter = T.LinearFilter;
      uniforms.photo.value = photo;
      uniforms.peak.value = skies[sky].peak;
      uniforms.snow.value = snow;
      const made = maker.fromScene(street, 0.0, 0.1, 100);
      // The sheet it was blurred on, as large as the result. It comes back for the next sky.
      (maker as unknown as { _pingPongRenderTarget: T.WebGLRenderTarget | null })._pingPongRenderTarget?.dispose();
      photo.dispose();
      for (const m of users) {
        if (!m.envMap) m.needsUpdate = true;
        m.envMap = made.texture;
      }
      target?.dispose();
      target = made;
      changed();
    },
    dispose() {
      latest = undefined;
      target?.dispose();
      maker.dispose();
      probe.dispose();
      shell.geometry.dispose();
      shell.material.dispose();
    },
  };
}
export type Reflections = ReturnType<typeof reflections>;
