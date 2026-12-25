import * as T from "three";

/**
 * The shadow of the driven car. The shadow maps stay as they are while it moves, so its own is
 * worked out for each point of the ground, where the sun reaches it at all.
 */
export function carShade() {
  const uniforms = {
    sunward: { value: new T.Vector3(0, 1, 0) },
    room: { value: new T.Vector3(2.3, 0.9, 1.5) },
  };
  const material = new T.ShadowMaterial({
    opacity: 0.8,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -14,
  });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader =
      "varying vec2 onGround;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nonGround=position.xz;",
      );
    s.fragmentShader =
      "uniform vec3 sunward, room; varying vec2 onGround;\n" +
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
          vec2 p=onGround+sunward.xz*(y/sunward.y);
          float cabin=smoothstep(.55,1.,t);
          vec2 halves=mix(vec2(room.x-.05,room.y-.02),vec2(room.x*.42,room.y*.72),t<.6?0.:cabin*.7+.3);
          d=min(d,plate(p,vec2(t<.6?0.:-room.x*.16,0.),halves));
        }
        return 1.-smoothstep(-.07,.07,d);
      }
      void main() {`,
    );
  };
  const shape = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const mesh = new T.Mesh(shape, material);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.name = "car shade";
  const basis = new T.Matrix4();
  return Object.assign(mesh, {
    /** Lays it under a car, in the light of a sun in this direction. */
    lay(
      [x, y, z, heading, , , ahead, aside]: Float32Array,
      [long, wide]: [number, number],
      tall: number,
      sun: T.Vector3,
    ) {
      const c = Math.cos(heading),
        s = Math.sin(heading);
      uniforms.sunward.value.set(
        sun.x * c - sun.z * s,
        sun.y,
        sun.x * s + sun.z * c,
      );
      uniforms.room.value.set(long, wide, tall);
      const reach = (tall / sun.y) * Math.hypot(sun.x, sun.z) + 0.3;
      const across = 2 * (Math.hypot(long, wide) + reach);
      if (shape.userData.across !== across) {
        shape.userData.across = across;
        const at = shape.getAttribute("position");
        const half = across / 2;
        [-half, half, -half, half].forEach((u, i) =>
          at.setXYZ(i, u, 0, i < 2 ? -half : half),
        );
        at.needsUpdate = true;
      }
      basis.makeBasis(
        new T.Vector3(c, ahead, -s),
        new T.Vector3(0, 1, 0),
        new T.Vector3(s, aside, c),
      );
      mesh.matrix.copy(basis).setPosition(x, y + 0.02, z);
      mesh.matrixWorld.copy(mesh.matrix);
      mesh.matrixAutoUpdate = false;
    },
  });
}
