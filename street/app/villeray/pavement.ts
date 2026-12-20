import * as T from "three";
import type { District, Point } from "./geo";

export function pavement(data: District, material: T.MeshLambertMaterial) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 2048;
  const ctx = canvas.getContext("2d")!;
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  const center = new T.Vector2(10000, 10000);
  const paths = (rows: Point[][][]) =>
    rows.map((rings) => {
      const path = new Path2D();
      let x0 = Infinity,
        z0 = Infinity,
        x1 = -Infinity,
        z1 = -Infinity;
      for (const ring of rings) {
        path.moveTo(...ring[0]);
        for (const [x, z] of ring) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          z0 = Math.min(z0, z);
          z1 = Math.max(z1, z);
          path.lineTo(x, z);
        }
        path.closePath();
      }
      return { path, x0, z0, x1, z1 };
    });
  const roads = paths([...data.road, ...data.junction]),
    walk = paths(data.walk);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.upClose = { value: texture };
    shader.uniforms.origin = { value: center };
    shader.fragmentShader =
      "uniform sampler2D upClose;uniform vec2 origin;\n" +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
 #include <map_fragment>
 vec2 plane=(vMapUv-.5)*vec2(4096.,-3584.);
 vec2 uv=(plane-origin)*vec2(1.,-1.)/160.+.5;
 vec4 path=texture2D(upClose,uv);
 float edge=1.-smoothstep(.35,.485,max(abs(uv.x-.5),abs(uv.y-.5)));
 float grit=fract(52.982*fract(dot(floor(plane*24.),vec2(.06711,.00584))));
 float blur=1.-smoothstep(.025,.2,fwidth(plane.x)+fwidth(plane.y));
 vec3 rgb=mix(diffuseColor.rgb,path.rgb,path.a*edge*.94);
 diffuseColor.rgb=rgb*(1.+(grit-.5)*.17*blur);
 `,
      );
  };
  return {
    update(x: number, z: number) {
      center.set(x, z);
      ctx.setTransform(12.8, 0, 0, 12.8, 1024 - x * 12.8, 1024 - z * 12.8);
      ctx.clearRect(x - 81, z - 81, 162, 162);
      for (const layer of [roads, walk]) {
        const curb = layer === walk;
        ctx.fillStyle = curb ? "#cfcbc0" : "#696a6c";
        ctx.strokeStyle = "#a29f92";
        ctx.lineWidth = 0.22;
        for (const { path, x0, z0, x1, z1 } of layer) {
          if (x0 > x + 81 || x1 < x - 81 || z0 > z + 81 || z1 < z - 81)
            continue;
          if (curb) ctx.stroke(path);
          ctx.fill(path, "evenodd");
        }
      }
      texture.needsUpdate = true;
    },
    dispose: () => texture.dispose(),
  };
}
