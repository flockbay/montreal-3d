import type { Park } from "./park";
import { yardMaterials } from "./forecourts";
import { forecourtGeometry, type Approach, type Yard } from "./slabs";
import { meadow } from "./forest";
import { pavingScans, surfaceShader } from "../paving";
import { pavementHeight, sidewalkGeometry, treeBeds } from "./slabs";
import { bikeColors, type Streets } from "./curb";
import * as T from "three";
import { inside, ringBounds, type District, type Point } from "./geo";

export function pavement(
  data: District,
  material: T.MeshLambertMaterial,
  streets: Streets,
  yards: Yard[],
  refresh: () => void,
  fields?: Pick<Park, "outlines">,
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
  // Courts and pitches carry their own surface, so no blade of grass grows there.
  const bare = paths(Object.values(fields?.outlines ?? {}).flat());
  const outlines = new Map(data.walk.map((rings, i) => [rings, walk[i].path]));
  const scans = pavingScans(refresh);
  const loader = new T.TextureLoader();
  const lawn = loader.load("/greenery/lawn.webp", refresh);
  lawn.wrapS = lawn.wrapT = T.RepeatWrapping;
  lawn.anisotropy = 4;
  const cover = loader.load("/greenery/cover.webp", refresh);
  const grass = meadow(
    (x, z) => pavementHeight(data.heights, x, z),
    cover,
    texture,
    center,
  );
  const concrete = new T.MeshLambertMaterial({ side: T.DoubleSide });
  concrete.shadowSide = T.BackSide;
  const sidewalk = new T.Mesh(new T.BufferGeometry(), concrete);
  const snow = { value: 0 };
  const grassTint = { value: new T.Color() };
  const yard = yardMaterials(scans, lawn, cover, snow, grassTint, refresh);
  const courts = new T.Mesh(
    new T.BufferGeometry(),
    new T.MeshLambertMaterial({ side: T.DoubleSide }),
  );
  yard.apply(courts.material);
  const coverage = `
    vec2 uvLocal=(groundPoint-origin)*vec2(1.,-1.)/160.+.5;
    vec4 path=texture2D(upClose,uvLocal);
    float edge=1.-smoothstep(.35,.485,max(abs(uvLocal.x-.5),abs(uvLocal.y-.5)));
    float chroma=max(max(path.r,path.g),path.b)-min(min(path.r,path.g),path.b);
  `;
  function localLayer(shader: Parameters<T.Material["onBeforeCompile"]>[0]) {
    shader.uniforms.upClose = { value: texture };
    shader.uniforms.snow = snow;
    shader.uniforms.grassTint = grassTint;
    shader.uniforms.origin = { value: center };
    shader.fragmentShader =
      "uniform float snow;uniform vec3 grassTint;uniform sampler2D upClose;uniform vec2 origin;\n" +
      shader.fragmentShader;
  }
  concrete.onBeforeCompile = (shader) => {
    localLayer(shader);
    shader.uniforms.mulch = { value: yard.mulch };
    shader.fragmentShader =
      "uniform sampler2D mulch;\n" + shader.fragmentShader;
    surfaceShader(
      shader,
      scans,
      `
      ${coverage}
      diffuseColor.rgb=concreteColor(groundPoint,slab.x,slab.y,relief);
      if(path.r>path.g*1.8 && path.r<.3 && slab.y<.5) {
        float chips=textureTone(mulch,groundPoint/2.1,.5);
        float soil=texture2D(aggregate,groundPoint*.75).r;
        relief=chips*.018;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.104,.067,.036)*clamp(.32+soil*1.25+chips*2.95,.19,2.5),edge);
      } else if(chroma>.14 || path.r>.85) diffuseColor.rgb=mix(diffuseColor.rgb,path.rgb,path.a*edge);
      float dusting=clamp(.17+slab.y*.43+textureTone(aggregate,groundPoint*.6,.5)*.9,.06,.84);
      if(path.r>path.g*1.8 && path.r<.3 && slab.y<.5)
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.64,.7,.79),snow*edge*clamp(.75+relief*3.,.4,.92));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.78,.82),snow*dusting*(1.-step(.14,chroma)));
    `,
    );
  };
  material.onBeforeCompile = (shader) => {
    localLayer(shader);
    shader.uniforms.lawn = { value: lawn };
    shader.uniforms.cover = { value: cover };
    shader.uniforms.pondBounds = {
      value: new T.Vector4(...ringBounds(data.jarry.pond)),
    };
    shader.fragmentShader =
      "uniform sampler2D lawn;uniform sampler2D cover;uniform vec4 pondBounds;\n" +
      shader.fragmentShader;
    surfaceShader(
      shader,
      scans,
      `
 #include <map_fragment>
 ${coverage}
 vec2 plane=groundPoint;
 float blur=1.-smoothstep(.025,.2,fwidth(plane.x)+fwidth(plane.y));
 vec3 rgb=mix(diffuseColor.rgb,path.rgb,path.a*edge*.94);
 float closeGrass=1.-smoothstep(65.,260.,length(vViewPosition));
 float bank=step(.008,path.g-path.r)*step(.047,path.r-path.b)*step(.17,path.r);
 if(closeGrass>0. && (path.a*edge<.99 || bank>.5)){
   float vegetation=texture2D(cover,vMapUv).r;
   float fine=textureTone(lawn,plane*.47,.268);
   float medium=textureTone(lawn,mat2(.103,.068,-.068,.103)*plane,.268);
   float clumps=textureTone(castStone,plane*.16,.49);
   float green=smoothstep(.025,.36,vegetation+min(.12,vegetation)*(fine+medium));
   float shade=clamp(dot(diffuseColor.rgb,vec3(.5,1.8,.4)),.41,1.25);
   vec3 turf=mix(vec3(.254,.241,.092),vec3(.144,.213,.061),smoothstep(.27,.87,vegetation+clumps+medium*.7));
   float weight=(green*(1.-edge*path.a)+bank*path.a*edge)*closeGrass;
   rgb=mix(rgb,grassTint*turf*(.72+.67*shade)*clamp(1.+fine*1.77+medium*1.23+clumps*1.15,.29,1.87),weight);
   relief=fine*.011*weight;
 }
 if(path.a*edge>.01 && chroma<.07 && path.r<.44){
   vec3 asphalt=asphaltColor(plane,relief);
   float gutter=clamp((.142-path.r)*7.,0.,.64);
   vec3 road=mix(asphalt*(1.-gutter),vec3(.53,.57,.64),snow*gutter*clamp(.94+textureTone(lawn,plane*.67,.268)*2.4,0.,1.45));
   rgb=mix(diffuseColor.rgb,road,edge*path.a);
   relief*=edge*path.a;
 }
 if(snow>0.){
   float mask=texture2D(cover,vMapUv).r;
   float vegetation=max(smoothstep(.04,.35,mask),smoothstep(.012,.11,rgb.g-rgb.r));
   float shore=step(.106,path.r)*step(.039,path.g-path.r)*step(.0,path.g-path.b);
   float area=mix(.28+.7*vegetation,.98*max(shore,bank),path.a*edge);
   float grain=textureTone(lawn,plane*.33,.268);
   vec3 powder=vec3(.72,.8,.88)*clamp(.95+grain*.48,.76,1.05);
   rgb=mix(rgb,powder,area);
 }
 // The water layer has blue above green and very little red.
 if(all(greaterThanEqual(plane,pondBounds.xy)) && all(lessThanEqual(plane,pondBounds.zw)) && rgb.b>rgb.g && rgb.g>rgb.r*2.0){
   vec3 eye=normalize(vViewPosition)*mat3(viewMatrix);
   float phase=sin(plane.x*3.1+plane.y*1.3)+sin(plane.y*2.3-plane.x*.6);
   float wave=sin(plane.y*16.+phase*2.)*.57+sin(plane.y*31.+phase*3.6+plane.x*2.2)*.43;
   float facing=clamp(abs(eye.y)+wave*.085*blur,0.,1.);
   float sky=pow(1.-facing,3.);
   rgb=mix(rgb,vec3(.48,.68,.76),.68*sky);
   rgb+=vec3(.028,.048,.05)*wave*blur;
   rgb=mix(rgb,vec3(.43,.61,.73)+textureTone(lawn,plane*.07,.268)*.26,snow);
 }
 diffuseColor.rgb=rgb;
 `,
    );
  };
  return {
    sidewalk,
    courts,
    grass,
    snow,
    grassTint,
    bikes: false,
    markings: true,
    update(x: number, z: number, approaches?: Approach[]) {
      if (approaches) {
        courts.geometry.dispose();
        courts.geometry = forecourtGeometry(
          yards,
          data.heights,
          x,
          z,
          110,
          approaches,
        );
      }
      if (center.x !== x || center.y !== z) {
        sidewalk.geometry.dispose();
        sidewalk.geometry = sidewalkGeometry(data.walk, data.heights, x, z);
      }
      center.set(x, z);
      ctx.setTransform(12.8, 0, 0, 12.8, 1024 - x * 12.8, 1024 - z * 12.8);
      ctx.clearRect(x - 81, z - 81, 162, 162);
      ctx.save();
      ctx.lineJoin = "round";
      ctx.fillStyle = "#696a6c";
      for (const { path, x0, x1, z0, z1 } of bare)
        if (x0 < x + 81 && x1 > x - 81 && z0 < z + 81 && z1 > z - 81)
          ctx.fill(path, "evenodd");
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
        ctx.lineJoin = "round";
        for (const { path, x0, z0, x1, z1 } of layer) {
          if (x0 > x + 81 || x1 < x - 81 || z0 > z + 81 || z1 < z - 81)
            continue;
          if (curb) {
            ctx.globalCompositeOperation = "source-atop";
            for (const [size, shade] of [
              [0.92, "#626264"],
              [0.43, "#555659"],
              [0.18, "#3b3a39"],
            ] as const) {
              ctx.lineWidth = size;
              ctx.strokeStyle = shade;
              ctx.stroke(path);
            }
            ctx.globalCompositeOperation = "source-over";
          }
          ctx.fill(path, "evenodd");
        }
      }
      for (const bed of treeBeds(data.walk, data.trees, inside, x, z)) {
        ctx.save();
        ctx.clip(outlines.get(bed.outline)!, "evenodd");
        ctx.translate(bed.x, bed.z);
        ctx.rotate(bed.angle);
        ctx.fillStyle = "#7a4629";
        ctx.fillRect(-0.76, -0.52, 1.52, 1.04);
        ctx.strokeStyle = "#553320";
        ctx.lineWidth = 0.09;
        ctx.strokeRect(-0.76, -0.52, 1.52, 1.04);
        ctx.restore();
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
    dispose() {
      texture.dispose();
      yard.dispose();
      lawn.dispose();
      cover.dispose();
      for (const scan of Object.values(scans)) scan.value.dispose();
    },
  };
}
