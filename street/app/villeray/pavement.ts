import type { Park } from "./park";
import { yardMaterials } from "./forecourts";
import { forecourtGeometry, forecourtsAround, type Approach, type Yard } from "./slabs";
import { blades } from "./grass";
import { land, landBody, landGlsl } from "./land";
import { mottlingGlsl } from "./mottling";
import { pavingScans, surfaceShader } from "../paving";
import { atOnce, type Chore } from "./chores";
import { pavementHeight, sidewalkGeometry, sidewalksAround, type Level } from "./slabs";
import { pitGeometry, pitsAround, treePits } from "./treePits";
import { bikeColors, type Streets } from "./curb";
import * as T from "three";
import { boxOf } from "./grid.ts";
import { emptySurface } from "./empty";
import { easel, Pictures } from "./pictures.ts";
import { markLawns } from "./yardLawns.ts";
import { ringBounds, type District, type Point } from "./geo";

// Marks ground that has a drawing of its own, for the blades of grass alone. The marker
// is faint, and the ground takes no colour from anything that is no stronger.
const noGrass = "rgb(0 0 0 / 0.4)";

export function pavement(
  data: District,
  material: T.MeshLambertMaterial,
  streets: Streets,
  yards: Yard[],
  refresh: () => void,
  fields: Pick<Park, "outlines"> | undefined,
  phone: boolean,
) {
  const texture = new T.CanvasTexture(document.createElement("canvas"));
  const paint = easel(texture);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  const center = new T.Vector2(10000, 10000);
  // Where the sidewalks were last built, which may be before the ground around is painted.
  const laid = new T.Vector2(Infinity, Infinity);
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
    walks = [...data.walk],
    walk = paths(walks);
  // Courts and pitches carry their own surface, so no blade of grass grows there.
  const bare = paths([
    ...Object.values(fields?.outlines ?? {}).flat(),
    data.jarry.pond,
  ]);
  const scans = pavingScans(refresh);
  const loader = new Pictures();
  const lawn = loader.load("/greenery/lawn.webp", refresh);
  lawn.wrapS = lawn.wrapT = T.RepeatWrapping;
  lawn.anisotropy = 8;
  const concrete = new T.MeshLambertMaterial({ side: T.DoubleSide });
  concrete.shadowSide = T.BackSide;
  const sidewalk = new T.Mesh(emptySurface(), concrete);
  const snow = { value: 0 };
  const grassTint = { value: new T.Color() };
  const ground = land(material.map!, lawn, grassTint, snow, refresh, boxOf(data.heights));
  const cover = ground.cover.value;
  // Grass grows wild around the pond, if there is one.
  const nowhere = 1e6,
    [px0, pz0, px1, pz1] = data.jarry.pond.length ? ringBounds(data.jarry.pond) : [nowhere, nowhere, nowhere, nowhere];
  const grass = blades(
    data.heights,
    ground,
    texture,
    center,
    new T.Vector4(px0 - 3, pz0 - 3, px1 + 3, pz1 + 3),
    phone,
  );
  const yard = yardMaterials(scans, lawn, cover, ground.mapBox, snow, grassTint, refresh);
  const courts = new T.Mesh(
    emptySurface(),
    new T.MeshLambertMaterial({ side: T.DoubleSide }),
  );
  yard.apply(courts.material);
  const pits = treePits(yard.mulch, snow);
  sidewalk.add(pits);
  const coverage = `
    vec2 uvLocal=(groundPoint-origin)*vec2(1.,-1.)/160.+.5;
    vec4 path=texture2D(upClose,uvLocal);
    path.a=clamp((path.a-.42)/.58,0.,1.);
    float edge=1.-smoothstep(.35,.485,max(abs(uvLocal.x-.5),abs(uvLocal.y-.5)));
    float chroma=max(max(path.r,path.g),path.b)-min(min(path.r,path.g),path.b);
  `;
  function localLayer(shader: Parameters<T.Material["onBeforeCompile"]>[0]) {
    shader.uniforms.upClose = { value: texture };
    shader.uniforms.snow = snow;
    shader.uniforms.origin = { value: center };
    shader.fragmentShader =
      "uniform float snow;uniform sampler2D upClose;uniform vec2 origin;\n" +
      shader.fragmentShader;
  }
  concrete.onBeforeCompile = (shader) => {
    localLayer(shader);
    shader.uniforms.patchy = ground.patchy;
    shader.fragmentShader =
      mottlingGlsl +
      `
      float dimple(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f);
        vec4 r=fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1,0),vec2(127.1,311.7)),dot(i+vec2(0,1),vec2(127.1,311.7)),dot(i+1.,vec2(127.1,311.7))))*43758.5);
        return mix(mix(r.x,r.y,f.x),mix(r.z,r.w,f.x),f.y); }
      ` + shader.fragmentShader;
    surfaceShader(
      shader,
      scans,
      `
      ${coverage}
      diffuseColor.rgb=concreteColor(groundPoint,slab.x,slab.y,relief);
      if(chroma>.14 || path.r>.85) diffuseColor.rgb=mix(diffuseColor.rgb,path.rgb,path.a*edge);
      // Soil, moss and trodden grass creep over the edge that lies away from the roadway.
      float inland=textureLod(upClose,uvLocal,3.4).a;
      float ragged=mottles(groundPoint*2.3)*.6+mottles(groundPoint*11.)*.4-.5;
      float creep=smoothstep(.86,.6,inland+ragged*.42)*edge;
      if(slab.y<.5||slab.y>1.5){
        vec3 earth=mix(vec3(.13,.108,.077),vec3(.078,.092,.036),smoothstep(.45,.62,mottles(groundPoint*1.1+31.)));
        diffuseColor.rgb=mix(diffuseColor.rgb,earth*(1.+textureTone(aggregate,groundPoint*.8,.51)*4.),creep*.8);
      }
      polish*=1.-snow;
      float dusting=clamp(.17+slab.y*.43+textureTone(aggregate,groundPoint*.6,.5)*.9,.06,.84);
      // Feet pack the snow into a grey crust that breaks open along the way.
      float crust=textureTone(castStone,groundPoint*.17,.49);
      vec2 bent=groundPoint+dimple(groundPoint*1.3)*.4;
      float soles=dimple(bent*vec2(3.4,3.1))*.6+dimple(bent*7.3+9.)*.4-.5, powder=textureTone(aggregate,groundPoint*.43,.51);
      float bared=smoothstep(.13,.3,dimple(groundPoint*.55+3.)*.6+soles*.5+crust*1.6-.3+slab.y*.05);
      float face=step(.5,slab.y)*step(slab.y,1.5);
      // Snow does not hold on the face of a kerb.
      float packed_=mix(.96,.35,bared*.8)*(1.-.75*face);
      vec3 trodden=mix(vec3(.55,.55,.55),vec3(.86,.88,.905),clamp(.66+crust*1.3+soles*.75+powder*.4,0.,1.));
      relief=mix(relief,soles*.03+crust*.02+powder*.003,snow*packed_);
      diffuseColor.rgb=mix(diffuseColor.rgb,trodden,snow*max(dusting*.6*(1.-face),packed_)*(1.-step(.14,chroma)));
    `,
    );
  };
  material.onBeforeCompile = (shader) => {
    localLayer(shader);
    Object.assign(shader.uniforms, ground);
    shader.fragmentShader = landGlsl + shader.fragmentShader;
    surfaceShader(
      shader,
      scans,
      `
 #include <map_fragment>
 ${coverage}
 float covered=path.a*edge>.995?1.:0.;
 ${landBody}
 // Close by, the streets' exact outlines and painted lines replace the coarser picture.
 if(path.a*edge>.01){
   vec3 near=path.rgb;
   if(chroma<.07 && path.r<.44){
     // From 0 on the roadway to .64 against the kerb.
     float gutter=clamp((.142-path.r)*7.,0.,.64);
     float across=pixelAcross(plane), grit=texture2D(lawn,plane*.67).r-.268;
     near=asphaltColor(plane,relief)*.82;
     // Rain and brooms leave sand along the kerb, with leaves and scraps in it.
     float heaps=mottles(plane*.9+5.);
     float sand=smoothstep(.02,.3,gutter+(heaps-.5)*.34+grit*.3-.06)*smoothstep(0.,.03,gutter);
     float sharp=1.-smoothstep(.006,.05,across);
     near=mix(near,vec3(.112,.1,.083)*clamp(1.+grit*2.6*sharp+(heaps-.5)*.9,.4,1.8),sand*.72);
     float scraps=smoothstep(.2,.26,(texture2D(lawn,plane*.29+.4).r-.268)*(1.+sharp)+(heaps-.62)*.5)*sand;
     near=mix(near,vec3(.17,.115,.052)*(.7+heaps*.8),scraps*.8);
     // Damp and shadow in the joint itself.
     near*=1.-.55*smoothstep(.36,.64,gutter);
     polish*=1.-.8*sand;
     near=mix(near,vec3(.53,.57,.64),snow*gutter*clamp(.94+grit*2.4,0.,1.45));
   }
   rgb=mix(rgb,near,edge*path.a);
   if(chroma>=.07||path.r>=.44) polish*=1.-edge*path.a;
 }
 if(snow>0.){
   float street=smoothstep(-.1,.1,region.g)*(1.-smoothstep(.1,.5,region.r));
   float grain=texture2D(lawn,plane*.33).r-.268;
   float trails=mottles(plane*.21)-.5;
   // Salt and ploughs leave a thin crust on the roadway, torn open to the asphalt.
   float torn=textureTone(castStone,plane*.23,.49)*2.4+grain*1.1*(1.-smoothstep(.1,.5,px));
   vec3 powder=vec3(.87,.9,.94)*clamp(.97+grain*.4*(1.-smoothstep(.1,.5,px))+trails*.08,.76,1.05);
   relief=mix(relief,grain*.012+trails*.05,1.-street);
   rgb=mix(rgb,powder,snow*mix(mix(.72+trails*.7,.97,grassy),clamp(.22+trails*.6+torn*.5,.02,.8),street));
 }
 polish*=1.-snow;
 diffuseColor.rgb=rgb;
 `,
    );
  };
  // What is known of each sidewalk and forecourt around the last place.
  const paved: Parameters<typeof sidewalkGeometry>[4] = new Map();
  let level: Level | undefined;
  const yarded: Parameters<typeof forecourtsAround>[6] = new Map();
  let crossing: Approach[] = [];
  const reach = 110;
  return {
    scans,
    sidewalk,
    courts,
    grass,
    snow,
    grassTint,
    ground,
    bikes: false,
    /** Puts up the sidewalks, forecourts and tree pits around a place. */
    lay(x: number, z: number, approaches?: Approach[]) {
      if (approaches) {
        crossing = approaches;
        courts.geometry.dispose();
        courts.geometry = forecourtGeometry(
          yards,
          data.heights,
          x,
          z,
          reach,
          approaches,
          yarded,
        );
      }
      if (laid.x !== x || laid.y !== z) {
        sidewalk.geometry.dispose();
        sidewalk.geometry = sidewalkGeometry(walks, data.heights, x, z, paved, level);
        pits.geometry.dispose();
        pits.geometry = pitGeometry(
          atOnce(pitsAround(walks, data.trees, x, z)),
          data.heights,
        );
      }
      laid.set(x, z);
    },
    /** Lays and paints the ground around a place, a little at a time. */
    *move(x: number, z: number, approaches: Approach[]): Chore {
      for (const _ of sidewalksAround(walks, data.heights, x, z, paved, level)) yield;
      for (const _ of forecourtsAround(yards, data.heights, x, z, reach, approaches, yarded)) yield;
      yield;
      const courtyards = forecourtGeometry(yards, data.heights, x, z, reach, approaches, yarded);
      yield;
      const slabs = sidewalkGeometry(walks, data.heights, x, z, paved, level);
      yield;
      const cut = yield* pitsAround(data.walk, data.trees, x, z);
      const openings = pitGeometry(cut, data.heights);
      yield;
      crossing = approaches;
      for (const [mesh, shape] of [[courts, courtyards], [sidewalk, slabs], [pits, openings]] as const) {
        mesh.geometry.dispose();
        mesh.geometry = shape;
      }
      laid.set(x, z);
      yield* this.painting(x, z);
    },
    update(x: number, z: number, approaches?: Approach[]) {
      this.lay(x, z, approaches);
      atOnce(this.painting(x, z));
    },
    /** Paints the ground around a place, and shows it once all of it is there. */
    *painting(x: number, z: number): Chore {
      const ctx = paint.begin(2048, 2048).getContext("2d")!;
      ctx.setTransform(12.8, 0, 0, 12.8, 1024 - x * 12.8, 1024 - z * 12.8);
      ctx.save();
      ctx.lineJoin = "round";
      ctx.fillStyle = noGrass;
      for (const { path, x0, x1, z0, z1 } of bare)
        if (x0 < x + 81 && x1 > x - 81 && z0 < z + 81 && z1 > z - 81)
          ctx.fill(path, "evenodd");
      yield;
      yield* markLawns(ctx, yards, crossing, x, z, 95);
      ctx.restore();
      yield;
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
              [1.7, "#666768"],
              [0.92, "#626264"],
              [0.43, "#555659"],
              [0.18, "#3b3a39"],
            ] as const) {
              ctx.lineWidth = size;
              ctx.strokeStyle = shade;
              ctx.stroke(path);
            }
            // Asphalt runs on under the kerb, which hides where the two meet.
            ctx.globalCompositeOperation = "destination-over";
          } else {
            ctx.lineWidth = 0.4;
            ctx.strokeStyle = ctx.fillStyle;
            ctx.stroke(path);
          }
          ctx.fill(path, "evenodd");
          ctx.globalCompositeOperation = "source-over";
          yield;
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
      yield;
      center.set(x, z);
      paint.hang();
    },
    /** Adds kerbed islands, and closes gaps in the roadway. */
    extend(islands: Point[][][], gaps: Point[][][]) {
      walks.push(...islands);
      const added = [...paths(islands), ...paths(gaps)];
      walk.push(...added.slice(0, islands.length));
      roads.push(...added.slice(islands.length));
      const { x, y } = center;
      // What lies out of sight waits until someone comes near.
      if (x !== 10000 && !added.some((p) => p.x0 < x + 90 && p.x1 > x - 90 && p.z0 < y + 90 && p.z1 > y - 90)) return;
      laid.x = Infinity;
      if (x !== 10000) this.update(x, y);
    },
    /** Adds the streets outside the district, on the ground that is there. */
    outside(streets: { walks: Point[][][]; roads: Point[][][] }, ground: Level) {
      level = ground;
      this.extend(streets.walks, streets.roads);
    },
    dispose() {
      texture.dispose();
      yard.dispose();
      lawn.dispose();
      cover.dispose();
      grass.drain();
      ground.turf.value.dispose();
      ground.patchy.value.dispose();
      for (const scan of Object.values(scans)) scan.value.dispose();
    },
  };
}
