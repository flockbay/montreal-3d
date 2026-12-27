import * as T from "three";

const side = 256;
// Four tileable layers: fine grain, soft clouds, mottling and fibres.
function pattern() {
  let state = 9173;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  // Each row uses the same columns and each column the same rows.
  const axis = (n: number) =>
    Array.from({ length: side }, (_, i) => {
      const at = (i / side) * n, from = Math.floor(at), t = at - from;
      return { from, to: (from + 1) % n, mix: t * t * (3 - 2 * t) };
    });
  const data = new Uint8Array(side * side * 4);
  const layer = (channel: number, strength: number, grids: [number, number][]) => {
    const sum = new Float64Array(side * side);
    let weight = 0;
    grids.forEach(([cols, rows], i) => {
      const grid = Float32Array.from({ length: cols * rows }, random);
      const across = axis(cols), down = axis(rows), w = 0.6 ** i;
      weight += w;
      for (let y = 0; y < side; y++) {
        const { from, to, mix } = down[y];
        const a = from * cols, b = to * cols;
        for (let x = 0; x < side; x++) {
          const { from: l, to: r, mix: p } = across[x];
          const top = grid[a + l] * (1 - p) + grid[a + r] * p;
          const bottom = grid[b + l] * (1 - p) + grid[b + r] * p;
          sum[y * side + x] += w * (top * (1 - mix) + bottom * mix);
        }
      }
    });
    for (let i = 0; i < sum.length; i++)
      data[i * 4 + channel] = T.MathUtils.clamp(0.5 + (sum[i] / weight - 0.5) * strength, 0, 1) * 255;
  };
  layer(1, 1.7, [4, 8, 16, 32, 64].map((n) => [n, n]));
  layer(2, 1.6, [16, 32, 64, 128].map((n) => [n, n]));
  layer(3, 1, [[6, 128], [12, 256]]);
  for (let i = 0; i < data.length; i += 4) data[i] = random() * 255;
  return data;
}

// Materials and their textures go with the area, but every roof has the same grain.
let pixels: ReturnType<typeof pattern> | undefined;
export function grain() {
  const data = (pixels ??= pattern());
  const texture = new T.DataTexture(data, side, side);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

// The share of a pixel that a line or a rectangle covers, so that nothing shimmers from afar.
export const coverage = `
float covers(float x, float from, float to) {
  float w=max(fwidth(x),1e-5);
  return clamp((x-from)/w+.5,0.,1.)-clamp((x-to)/w+.5,0.,1.);
}
// Lines of half width "half_" every "gap" metres.
float ruled(float x, float gap, float half_) {
  float w=fwidth(x), n=abs(fract(x/gap+.5)-.5)*gap;
  float line=1.-smoothstep(half_-w*.5,half_+w*.75,n);
  return mix(line,2.*half_/gap,smoothstep(gap*.35,gap*.9,w));
}
`;

/** Gravel, felt, membrane, shingles and sheet metal, told apart by the colour's fourth number. */
export function roofMaterial(noise: T.Texture, snow: { value: number }) {
  const material = new T.MeshLambertMaterial({ side: T.DoubleSide });
  material.addEventListener("dispose", () => noise.dispose());
  material.onBeforeCompile = (shader) => {
    shader.uniforms.snow = snow;
    shader.uniforms.noise = { value: noise };
    shader.vertexShader =
      "attribute vec4 tone;\nattribute vec2 place;\nvarying vec4 look;\nvarying vec2 spot;\nvarying vec3 ground;\nvarying float up;\n" +
      shader.vertexShader.replace(
        "#include <uv_vertex>",
        "#include <uv_vertex>\nlook=vec4(tone.rgb*tone.rgb,tone.a*255./32.);spot=place*.01;ground=position;up=normal.y;",
      );
    shader.fragmentShader =
      "uniform float snow;\nuniform sampler2D noise;\nvarying vec4 look;\nvarying vec2 spot;\nvarying vec3 ground;\nvarying float up;\n" +
      coverage +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
        int kind=int(look.a+.5);
        vec3 tint=look.rgb;
        vec4 wide=texture2D(noise,ground.xz/37.), middle=texture2D(noise,ground.zx/9.7+.31);
        vec4 fine=texture2D(noise,spot/1.9);
        float cloud=wide.g-.5, blot=middle.b-.5;
        // Rolls of felt or membrane run across the roof and end somewhere different each time.
        float roll=floor(spot.x/.98);
        float seams=ruled(spot.x,.98,.013);
        float ends=ruled(spot.y+fract(sin(roll*12.99)*437.)*9.6,9.6,.013);
        if (kind<2) {
          // The aerial photograph warms greys and flattens them.
          float level=dot(tint,vec3(.3,.6,.1));
          tint=mix(vec3(level),tint,.66)*vec3(.97,1.,1.07)*mix(.66,1.1,smoothstep(.1,.42,level));
        }
        if (kind==0) {
          tint*=1.+cloud*.34+blot*.24+(fine.r-.5)*.5+(texture2D(noise,spot/.61).r-.5)*.36;
          tint*=1.-.16*max(seams,ends);
          float lap=fract(sin(roll*78.2)*43758.5);
          tint*=.965+.07*lap;
        } else if (kind==1) {
          float dust=smoothstep(.5,.78,wide.g*.6+middle.b*.4);
          tint=mix(tint,tint*vec3(.70,.665,.60),dust*.75);
          tint*=1.+blot*.1+(fine.b-.5)*.07;
          tint*=1.-.13*max(seams,ends);
        } else if (kind==2) {
          float course=spot.y/.14;
          float tab=fract(sin(floor(spot.x/.3+.5*mod(floor(course),2.))*91.7+floor(course)*37.3)*43758.5);
          tint*=.88+.24*mix(tab,.5,smoothstep(.1,.35,fwidth(spot.x)))+(fine.r-.5)*.3+cloud*.25;
          tint*=1.-.38*ruled(spot.y,.14,.012);
        } else if (kind==3) tint*=1.+cloud*.22+(fine.a-.5)*.16;
        else tint*=1.+cloud*.3+blot*.2;
        float white=snow*smoothstep(.2,.7,up);
        // Wind keeps a few crests thin.
        tint=mix(tint,vec3(.78,.82,.87)*(1.+cloud*.1+blot*.06),white*(.965-.3*smoothstep(.74,.9,wide.g)));
        diffuseColor.rgb=tint;`,
      );
  };
  return material;
}
