import * as T from "three";

/** Sparks of scraped metal: one draw call whose movement the graphics chip works out. */
export function sparks(phone: boolean) {
  const clock = { value: 0 };
  const most = phone ? 90 : 220;
  const shape = new T.InstancedBufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  shape.setAttribute("normal", new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  shape.setIndex([0, 1, 2, 0, 2, 3]);
  const store = (size: number) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(most * size), size);
    a.setUsage(T.DynamicDrawUsage);
    return a;
  };
  // Place and second of birth; speed and how long it glows; the height of the ground.
  const born = store(4),
    way = store(4),
    floor = store(1);
  shape.setAttribute("born", born);
  shape.setAttribute("way", way);
  shape.setAttribute("floorAt", floor);
  shape.instanceCount = 0;
  const glow = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
  });
  glow.forceSinglePass = true;
  glow.onBeforeCompile = (s) => {
    s.uniforms.clock = clock;
    s.vertexShader =
      `uniform float clock; attribute vec4 born, way; attribute float floorAt;
      varying vec3 heat;
      // Where a spark is after so many seconds, with one bounce off the ground.
      vec3 flown(float t){
        float high=max(.01,born.y-floorAt), hit=(way.y+sqrt(way.y*way.y+19.6*high))/9.8;
        if(t<hit) return born.xyz+way.xyz*t-vec3(0.,4.9*t*t,0.);
        float after=t-hit, up=.38*(9.8*hit-way.y);
        return vec3(born.xz+way.xz*(hit+after*.6),max(floorAt+.01,floorAt+up*after-4.9*after*after)).xzy;
      }
      ` +
      s.vertexShader.replace("#include <project_vertex>", `
        float age=(clock-born.w)/way.w, t=clock-born.w;
        float alive=step(0.,age)*step(age,1.);
        vec4 head=viewMatrix*vec4(flown(max(t,0.)),1.), tail=viewMatrix*vec4(flown(max(t-.022,0.)),1.);
        vec2 along=head.xy/head.z-tail.xy/tail.z;
        vec2 aside=length(along)>1e-6?normalize(vec2(along.y,-along.x)):vec2(1.,0.);
        // Never thinner than a dot of the picture.
        float thick=max(.006,-head.z*.0011)*alive;
        vec4 mvPosition=mix(tail,head,position.y);
        mvPosition.xy+=aside*position.x*thick;
        heat=mix(vec3(9.,5.2,2.),vec3(3.2,.55,.05),age)*(1.-age*age)*(.35+.65*position.y);
        gl_Position=projectionMatrix*mvPosition;`);
    s.fragmentShader =
      "varying vec3 heat;\n" +
      s.fragmentShader.replace("#include <map_fragment>", "diffuseColor.rgb=heat;");
  };
  glow.customProgramCacheKey = () => "sparks";
  const mesh = new T.Mesh(shape, glow);
  mesh.name = "sparks";
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  let next = 0,
    ends = -Infinity;
  return Object.assign(mesh, {
    /** Throws so many off a point, along a speed and wildly apart. */
    fly(
      count: number,
      [x, y, z]: readonly [number, number, number],
      [vx, vy, vz]: readonly [number, number, number],
      wild: number,
      ground: number,
    ) {
      for (let i = 0; i < count; i++) {
        const n = next;
        next = (next + 1) % most;
        const any = () => (Math.random() + Math.random() - 1) * wild,
          pace = 0.4 + Math.random() * 0.8,
          life = 0.22 + Math.random() * 0.5;
        born.setXYZW(n, x, y, z, clock.value + Math.random() * 0.016);
        way.setXYZW(n, vx * pace + any(), vy * pace + Math.abs(any()) * 0.8, vz * pace + any(), life);
        floor.setX(n, ground);
        for (const a of [born, way, floor]) {
          a.addUpdateRange(n * a.itemSize, a.itemSize);
          a.needsUpdate = true;
        }
        shape.instanceCount = Math.max(shape.instanceCount, n + 1);
        ends = Math.max(ends, clock.value + life);
      }
    },
    /** Lets time pass. */
    drift(dt: number) {
      clock.value += dt;
      for (const a of [born, way, floor]) a.clearUpdateRanges();
      if (clock.value > ends) shape.instanceCount = next = 0;
    },
    clear() {
      shape.instanceCount = next = 0;
      ends = -Infinity;
    },
  });
}
export type Sparks = ReturnType<typeof sparks>;
