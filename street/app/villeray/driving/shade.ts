import * as T from "three";

const fields = { spot: 4, size: 4, lie: 2 } as const;
/** A car as its shadow sees it: its row in the fleet, half its length and width, and its height. */
export type Shaded = [row: Float32Array, halves: [number, number], tall: number];

/**
 * The shadows of cars on the move. The shadow maps stay as they are while they drive, so theirs
 * are worked out for each point of the ground, where the sun reaches it at all.
 */
export function carShade(limit: number) {
  const sunward = { value: new T.Vector3(0, 1, 0) };
  const material = new T.ShadowMaterial({
    opacity: 0.8,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -14,
  });
  material.onBeforeCompile = (s) => {
    s.uniforms.sunward = sunward;
    s.vertexShader =
      `uniform vec3 sunward;
      attribute vec4 spot, size; attribute vec2 lie;
      varying vec2 onGround; flat varying vec3 light, room;
      ` +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `
        float c=cos(spot.w), si=sin(spot.w);
        light=vec3(sunward.x*c-sunward.z*si,sunward.y,sunward.x*si+sunward.z*c);
        room=size.xyz;
        float reach=room.z/light.y*length(light.xz)+.3;
        onGround=position.xz*(length(room.xy)+reach);
        vec3 transformed=vec3(onGround.x*c+onGround.y*si,.02+dot(onGround,lie),onGround.y*c-onGround.x*si)+spot.xyz;`,
      );
    s.fragmentShader =
      "varying vec2 onGround; flat varying vec3 light, room;\n" +
      s.fragmentShader.replace(
        "opacity * ( 1.0 - getShadowMask() )",
        "opacity * under() * getShadowMask()",
      );
    s.fragmentShader = s.fragmentShader.replace(
      "void main() {",
      `
      float plate(vec2 p, vec2 middle, vec2 halves){
        vec2 q=abs(p-middle)-halves+.22;
        return length(max(q,0.))+min(max(q.x,q.y),0.)-.22;
      }
      // How deep a point lies in the shadow: the car is taken as a pile of plates.
      float under(){
        float d=1e3;
        for(int i=0;i<16;i++){
          float t=(float(i)+.5)/16., y=mix(.2,room.z,t);
          vec2 p=onGround+light.xz*(y/light.y);
          float cabin=smoothstep(.55,1.,t);
          vec2 halves=mix(vec2(room.x-.05,room.y-.02),vec2(room.x*.42,room.y*.72),t<.6?0.:cabin*.7+.3);
          d=min(d,plate(p,vec2(t<.6?0.:-room.x*.16,0.),halves));
        }
        return 1.-smoothstep(-.07,.07,d);
      }
      void main() {`,
    );
  };
  const shape = new T.InstancedBufferGeometry();
  shape.setAttribute(
    "position",
    new T.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3),
  );
  shape.setAttribute(
    "normal",
    new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3),
  );
  shape.setIndex([0, 1, 2, 0, 2, 3]);
  const rows = Object.entries(fields).map(([name, size]) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(limit * size), size);
    a.setUsage(T.DynamicDrawUsage);
    shape.setAttribute(name, a);
    return a;
  });
  shape.instanceCount = 0;
  const mesh = new T.Mesh(shape, material);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.name = "car shade";
  return Object.assign(mesh, {
    /** Lays one under each of these cars, in the light of a sun in this direction, as dark as its `share` of the light. */
    lay(cars: Shaded[], sun: T.Vector3, share = 1) {
      const count = Math.min(limit, cars.length);
      const [spot, size, lie] = rows;
      for (let i = 0; i < count; i++) {
        const [[x, y, z, heading, , , ahead, aside], [long, wide], tall] = cars[i];
        spot.setXYZW(i, x, y, z, heading);
        size.setXYZW(i, long, wide, tall, 0);
        lie.setXY(i, ahead, aside);
      }
      // A sun on the horizon would draw shadows without end.
      sunward.value.copy(sun).setY(Math.max(sun.y, 0.12)).normalize();
      material.opacity = 0.8 * share;
      for (const a of rows) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, count * a.itemSize);
        a.needsUpdate = true;
      }
      shape.instanceCount = count;
      mesh.visible = count > 0 && share > 0.03;
    },
  });
}
