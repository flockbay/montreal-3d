import * as T from "three";

const side = 256;
// Four tileable layers: fine grain, soft clouds, mottling and fibres.
export function grain() {
  let state = 9173;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const layer = (cells: number, tall = cells) => {
    const grid = Float32Array.from({ length: cells * tall }, random);
    return (x: number, y: number) => {
      const u = (x / side) * cells,
        v = (y / side) * tall;
      const i = Math.floor(u),
        j = Math.floor(v);
      const smooth = (t: number) => t * t * (3 - 2 * t);
      const p = smooth(u - i),
        q = smooth(v - j);
      const at = (m: number, n: number) =>
        grid[(n % tall) * cells + (m % cells)];
      return (
        (at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) +
        (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q
      );
    };
  };
  const clouds = [4, 8, 16, 32, 64].map((n) => layer(n)),
    spots = [16, 32, 64, 128].map((n) => layer(n)),
    fibres = [layer(6, 128), layer(12, 256)];
  const sum = (
    parts: ((x: number, y: number) => number)[],
    x: number,
    y: number,
  ) => {
    let total = 0,
      weight = 0;
    parts.forEach((f, i) => {
      const w = 0.6 ** i;
      total += w * f(x, y);
      weight += w;
    });
    return total / weight;
  };
  const data = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++)
      [
        random(),
        0.5 + (sum(clouds, x, y) - 0.5) * 1.7,
        0.5 + (sum(spots, x, y) - 0.5) * 1.6,
        sum(fibres, x, y),
      ].forEach(
        (v, i) =>
          (data[(y * side + x) * 4 + i] = T.MathUtils.clamp(v, 0, 1) * 255),
      );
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
