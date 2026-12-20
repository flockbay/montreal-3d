import { bikeColors, type Streets } from "./curb";
import * as T from "three";
import { ringBounds, type District, type Point } from "./geo";

export function pavement(
  data: District,
  material: T.MeshLambertMaterial,
  streets: Streets,
) {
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
      const [x0, z0, x1, z1] = ringBounds(rings);
      for (const ring of rings) {
        path.moveTo(...ring[0]);
        for (const [x, z] of ring) path.lineTo(x, z);
        path.closePath();
      }
      return { path, x0, z0, x1, z1 };
    });
  const roads = paths([...data.road, ...data.junction]),
    walk = paths(data.walk),
    park = paths([data.jarry.paths, data.jarry.pond]);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.upClose = { value: texture };
    shader.uniforms.origin = { value: center };
    shader.uniforms.pondBounds = {
      value: new T.Vector4(...ringBounds(data.jarry.pond)),
    };
    shader.fragmentShader =
      "uniform sampler2D upClose;uniform vec2 origin;uniform vec4 pondBounds;\n" +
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
 // The water layer has blue above green and very little red.
 if(all(greaterThanEqual(plane,pondBounds.xy)) && all(lessThanEqual(plane,pondBounds.zw)) && rgb.b>rgb.g && rgb.g>rgb.r*2.0){
   vec3 eye=normalize(vViewPosition)*mat3(viewMatrix);
   float phase=sin(plane.x*3.1+plane.y*1.3)+sin(plane.y*2.3-plane.x*.6);
   float wave=sin(plane.y*16.+phase*2.)*.57+sin(plane.y*31.+phase*3.6+plane.x*2.2)*.43;
   float facing=clamp(abs(eye.y)+wave*.085*blur,0.,1.);
   float sky=pow(1.-facing,3.);
   rgb=mix(rgb,vec3(.48,.68,.76),.68*sky);
   rgb+=vec3(.028,.048,.05)*wave*blur;
   grit=.5;
 }
 diffuseColor.rgb=rgb*(1.+(grit-.5)*.17*blur);
 `,
      );
  };
  return {
    bikes: false,
    markings: true,
    update(x: number, z: number) {
      center.set(x, z);
      ctx.setTransform(12.8, 0, 0, 12.8, 1024 - x * 12.8, 1024 - z * 12.8);
      ctx.clearRect(x - 81, z - 81, 162, 162);
      ctx.save();
      ctx.lineJoin = "round";
      for (const [i, { path, x0, x1, z0, z1 }] of park.entries()) {
        if (x0 > x + 81 || x1 < x - 81 || z0 > z + 81 || z1 < z - 81) continue;
        const pond = i === 1;
        ctx.strokeStyle = pond ? "#819263" : "#95905e";
        ctx.lineWidth = pond ? 3.2 : 0.48;
        ctx.stroke(path);
        ctx.fillStyle = pond ? "#307e88" : "#c7b993";
        ctx.fill(path, "evenodd");
        if (pond) {
          ctx.strokeStyle = "#74ab9f";
          ctx.lineWidth = 0.45;
          ctx.stroke(path);
        }
      }
      ctx.restore();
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
      ctx.save();
      if (this.bikes) {
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        for (const r of streets.routes) {
          const points = r.displayPoints ?? r.points;
          ctx.beginPath();
          ctx.moveTo(...points[0]);
          for (const point of points.slice(1)) ctx.lineTo(...point);
          ctx.strokeStyle = bikeColors[r.kind];
          ctx.lineWidth = 1.08;
          ctx.globalAlpha = 0.72;
          ctx.setLineDash(
            r.kind === "shared" || r.kind === "velorue" ? [2, 2] : [],
          );
          ctx.stroke();
        }
      }
      ctx.restore();
      if (this.markings) {
        ctx.strokeStyle = "#f5f3df";
        for (const m of streets.crossings)
          for (const [u, v, a, b, width] of m.lines) {
            if (Math.abs(x - u) > 100 || Math.abs(z - v) > 100) continue;
            ctx.lineWidth = width;
            ctx.beginPath();
            ctx.moveTo(u, v);
            ctx.lineTo(a, b);
            ctx.stroke();
          }
      }
      texture.needsUpdate = true;
    },
    dispose: () => texture.dispose(),
  };
}
