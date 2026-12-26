import * as T from "three";

/** Seconds that a broken hydrant gives water at full force, and until it is shut. */
const full = 45,
  shut = 70;

/** The water that shoots out of the ground where a hydrant stood. The graphics chip moves every drop. */
export function fountain(phone: boolean) {
  const clock = { value: 0 },
    most = 3,
    each = phone ? 220 : 520;
  // Place and second of birth of each jet.
  const jets = { value: Array.from({ length: most }, () => new T.Vector4(0, 0, 0, -1e6)) };
  const shape = new T.InstancedBufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  shape.setAttribute("normal", new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  shape.setIndex([0, 1, 2, 0, 2, 3]);
  const luck = new Float32Array(most * each * 4);
  for (let i = 0; i < luck.length; i++) luck[i] = i % 4 === 3 ? Math.floor(i / 4) % most : (Math.sin(i * 127.1) * 43758.5453) % 1;
  for (let i = 0; i < luck.length; i++) if (luck[i] < 0) luck[i] += 1;
  shape.setAttribute("luck", new T.InstancedBufferAttribute(luck, 4));
  shape.instanceCount = most * each;
  const water = new T.MeshLambertMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide });
  water.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { clock, jets });
    s.vertexShader =
      `uniform float clock; uniform vec4 jets[${most}]; attribute vec4 luck; varying vec3 drop;\n` +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `vec4 jet=jets[int(luck.w+.5)];
        float since=clock-jet.w;
        float force=smoothstep(0.,.35,since)*(1.-smoothstep(${full}.,${shut}.,since));
        // Each drop rises, falls and begins again.
        float rise=(8.6+2.2*luck.y)*sqrt(max(force,.0001)), life=2.*rise/9.81+.12;
        float age=mod(clock+luck.x*life*7.,life);
        float turn=luck.z*6.283, wide=(.25+1.15*luck.y*luck.y)*(.35+.65*force);
        vec3 way=vec3(cos(turn)*wide,rise,sin(turn)*wide);
        vec3 at=jet.xyz+way*age-vec3(0.,4.905*age*age,0.);
        vec3 along=normalize(way-vec3(0.,9.81*age,0.));
        vec3 side=normalize(cross(along,cameraPosition-at));
        float shown=step(.02,force)*step(age,since)*smoothstep(.6,2.5,distance(cameraPosition,at));
        float fat=(.012+.05*age*(.4+luck.x))*shown, tall=(.05+.1*(1.-age/life))*shown;
        vec3 transformed=at+side*position.x*fat+along*position.y*tall;
        drop=vec3(position.xy,.75-.5*age/life);`,
      );
    s.fragmentShader =
      "varying vec3 drop;\n" +
      s.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        diffuseColor=vec4(.78,.86,.9,drop.z*(1.-smoothstep(.2,1.,length(drop.xy))));`,
      );
  };
  water.customProgramCacheKey = () => "fountain";
  const mesh = new T.Mesh(shape, water);
  mesh.name = "water of hydrants";
  mesh.frustumCulled = false;
  mesh.visible = false;
  let next = 0,
    ends = -Infinity;
  return Object.assign(mesh, {
    /** Water shoots up here from now on. */
    burst(x: number, y: number, z: number) {
      jets.value[next].set(x, y, z, clock.value);
      next = (next + 1) % most;
      ends = clock.value + shut;
      mesh.visible = true;
    },
    advance(dt: number) {
      if (!mesh.visible) return false;
      clock.value += dt;
      return (mesh.visible = clock.value < ends);
    },
    clear() {
      for (const jet of jets.value) jet.w = -1e6;
      mesh.visible = false;
    },
  });
}
export type Fountain = ReturnType<typeof fountain>;
