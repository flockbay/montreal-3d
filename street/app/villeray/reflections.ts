import * as T from "three";
import { Pictures } from "./pictures.ts";
import skies from "./skies.ts";
import type { Sky } from "./light";

/**
 * What polished things in a street mirror: the photographed sky above two rows
 * of houses and the road. Only for materials that ask for it.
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
        void main(){
          vec3 d=normalize(way);
          float turn=atan(d.x,-d.z)/6.2831853+.5;
          vec2 uv=vec2(turn,clamp(asin(clamp(d.y,0.,1.))/1.5707963,.002,.998));
          vec3 light=pow(textureLod(photo,uv,0.).rgb,vec3(2.2))*peak;
          float house=floor(turn*18.);
          float roof=.17+.12*hash(house);
          float open=smoothstep(.82,.97,abs(sin(turn*6.2831853+.5)));
          roof*=1.-.75*open;
          vec3 wall=mix(vec3(.2,.11,.085),vec3(.33,.3,.26),step(.62,hash(house+7.)))*(.5+.6*hash(house+3.));
          vec3 road=mix(vec3(.17,.17,.175),vec3(.62,.66,.72),snow*.8)*(.75+.5*smoothstep(0.,-.35,d.y));
          vec3 c=mix(wall,light,smoothstep(roof-.03,roof+.03,d.y));
          c=mix(road,c,smoothstep(-.03,.0,d.y));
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
