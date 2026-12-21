import * as T from "three";
import { inside, type Point } from "./geo";
import { type Yard } from "./slabs";
import { surfaceShader, type pavingScans } from "../paving";

import library from "./ground-materials.json";

export function yardMaterials(
  scans: ReturnType<typeof pavingScans>,
  lawn: T.Texture,
  cover: T.Texture,
  snow: T.IUniform<number>,
  grassTint: T.IUniform<T.Color>,
  refresh: () => void,
) {
  const loader = new T.TextureLoader();
  const tiles = library.map(({ name }) => {
    const tile = loader.load("/greenery/" + name + ".webp", refresh);
    tile.wrapS = tile.wrapT = T.RepeatWrapping;
    tile.anisotropy = 4;
    return tile;
  });
  function apply(material: T.Material, captured: boolean) {
    material.customProgramCacheKey = () =>
      captured ? "survey-paving" : "forecourts";
    material.onBeforeCompile = (shader) => {
      shader.uniforms.snow = snow;
      shader.uniforms.grassTint = grassTint;
      shader.uniforms.lawn = { value: lawn };
      shader.uniforms.cover = { value: cover };
      tiles.forEach((value, i) => (shader.uniforms["yard" + i] = { value }));
      shader.vertexShader =
        "attribute float finish;varying float surfaceId;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nsurfaceId=finish;",
        );
      shader.fragmentShader =
        "varying float surfaceId;uniform float snow;uniform vec3 grassTint;uniform sampler2D lawn;uniform sampler2D cover;\n" +
        tiles.map((_, i) => "uniform sampler2D yard" + i + ";").join("") +
        "\n" +
        shader.fragmentShader;
      const choices = library
        .map(
          ({ metres, mean, tint, relief }, i) =>
            `if(surfaceId<${i + 0.5}){
           sampleRGB=texture2D(yard${i},slab/${metres.toFixed(2)}).rgb;
           meanTone=${mean}; tint=vec3(${tint.join(",")}); bump=${relief};
         } else `,
        )
        .join("");
      surfaceShader(
        shader,
        scans,
        `
       vec3 sampleRGB, tint;
       float meanTone,bump;
       ${choices}{sampleRGB=vec3(.5);meanTone=.5;bump=.01;tint=vec3(.29,.27,.18);}
       if(surfaceId>8.5){sampleRGB=texture2D(yard1,slab/1.8).rgb;meanTone=.486;tint=vec3(.398,.367,.325);bump=.006;}
       float grain=textureTone(aggregate,groundPoint*.62,.51);
       float wear=textureTone(castStone,groundPoint*.164,.49);
       float value=dot(sampleRGB,vec3(.25,.6,.15))-meanTone;
       float shade=clamp(1.+value*3.3+wear*.94+grain*1.17,.18,2.3);
       vec3 rgb=tint*shade;
       relief=value*bump+grain*.004;
       if(surfaceId<.5){
         float chip=textureTone(yard2,slab*.67,.635);
         rgb*=clamp(1.+chip*2.2+grain*1.45,.38,1.76);
         relief+=chip*.013;
       }
       float vegetation=texture2D(cover,groundPoint/vec2(4096.,-3584.)+.5).r;
       float fine=textureTone(lawn,groundPoint*.48,.268);
       float green=${captured ? "0." : "surfaceId>8.5?0.:surfaceId>7.5?1.:smoothstep(.21,.58,vegetation+fine*.17)"};
       vec3 turf=grassTint*mix(vec3(.24,.224,.091),vec3(.135,.187,.057),clamp(vegetation+wear,0.,1.));
       rgb=mix(rgb,turf*clamp(1.+fine*1.95+wear+grain*.74,.33,1.9),green);
       relief+=fine*.012*green;
       float powder=clamp(.41+wear*.86+grain*.63+green*.65,.21,1.);
       rgb=mix(rgb,vec3(.7,.775,.846)*(1.+fine*.48),powder*snow);
       float contact=smoothstep(-.04,.38,slab.y+grain*.075);
       diffuseColor.rgb=rgb*(.66+.34*contact);
      `,
      );
    };
  }
  return {
    apply,
    mulch: tiles[library.findIndex((t) => t.name === "mulch")],
    dispose() {
      for (const tile of tiles) tile.dispose();
    },
  };
}

// Packed survey vertices are quantized and nested. Sample after applying both transforms.
export function surfaceApproach(
  mesh: T.Mesh,
  yards: Yard[],
  materials: ReturnType<typeof yardMaterials>,
) {
  const source = mesh.geometry;
  const g = source.index ? source.toNonIndexed() : source;
  if (source !== g) source.dispose();
  mesh.geometry = g;
  const pos = g.attributes.position;
  const uv: number[] = [],
    ids: number[] = [];
  const bounds = new T.Box3().setFromObject(mesh);
  const center = bounds.getCenter(new T.Vector3());
  const radius = bounds.getSize(new T.Vector3()).length() / 2 + 25;
  const candidates = yards.filter(
    ([, , x, z]) => Math.hypot(x - center.x, z - center.z) < radius,
  );
  for (let i = 0; i < pos.count; i += 3) {
    const tri = [0, 1, 2].map((j) =>
      new T.Vector3()
        .fromBufferAttribute(pos, i + j)
        .applyMatrix4(mesh.matrixWorld),
    );
    const mid = tri
      .reduce((p, v) => p.add(v), new T.Vector3())
      .multiplyScalar(1 / 3);
    const pt: Point = [mid.x, mid.z];
    const yard = candidates.find((y) => inside(pt, y[5]));
    const [id, angle, x, z] = yard ?? [1, 0, 0, 0];
    const dx = Math.cos(angle),
      dz = Math.sin(angle);
    for (const p of tri) {
      uv.push((p.x - x) * dx + (p.z - z) * dz, (p.x - x) * dz - (p.z - z) * dx);
      ids.push(id === 8 || id === 5 ? 1 : id);
    }
  }
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setAttribute("finish", new T.Float32BufferAttribute(ids, 1));
  const mat = mesh.material as T.MeshStandardMaterial;
  mat.metalness = 0;
  mat.roughness = 0.92;
  materials.apply(mat, true);
}
