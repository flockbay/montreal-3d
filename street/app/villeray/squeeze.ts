import * as T from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { blockShader, type Layout } from "./blockFormats.ts";

const wraps: Record<number, number> = {
  [T.RepeatWrapping]: 0x2901,
  [T.ClampToEdgeWrapping]: 0x812f,
  [T.MirroredRepeatWrapping]: 0x8370,
};
// Squares of four pixels drawn at once, along each side.
const batch = 512;
const mipped = (t: T.Texture) => t.minFilter === T.LinearMipmapLinearFilter;

/** Width, height and the number of layers, or none for a flat picture. */
export type Size = [number, number, number];

/**
 * Makes pictures four times smaller in graphics memory. The chip itself turns each into
 * squares that it can read without unpacking them, so nothing more has to be downloaded.
 */
export function squeezer(render: T.WebGLRenderer) {
  const gl = render.getContext() as WebGL2RenderingContext;
  const bc7 = gl.getExtension("EXT_texture_compression_bptc"),
    astc = bc7 ? null : gl.getExtension("WEBGL_compressed_texture_astc");
  const crisp = gl.getExtension("EXT_texture_filter_anisotropic");
  if (!bc7 && !astc) return;
  const layout: Layout = bc7 ? "bc7" : "astc";
  const [plain, curved] = bc7
    ? [bc7.COMPRESSED_RGBA_BPTC_UNORM_EXT, bc7.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT]
    : [astc!.COMPRESSED_RGBA_ASTC_4x4_KHR, astc!.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR];
  const [flat, layered] = [false, true].map(
    (many) =>
      new T.RawShaderMaterial({
        glslVersion: T.GLSL3,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          source: { value: null },
          level: { value: 0 },
          layer: { value: 0 },
          size: { value: new T.Vector2() },
          corner: { value: new T.Vector2() },
          curved: { value: false },
        },
        vertexShader:
          "in vec3 position; void main() { gl_Position = vec4( position.xy, 0., 1. ); }",
        fragmentShader: blockShader(layout, many),
      }),
  );
  const quad = new FullScreenQuad(flat);
  let table: T.WebGLRenderTarget | undefined, buffer: WebGLBuffer | null | undefined;

  /** A smaller copy of a picture that the chip already has, with all its levels. */
  function copy(source: T.Texture, width: number, height: number, layers = 0) {
    if (width % 4 || height % 4) return;
    if (!table) {
      table = new T.WebGLRenderTarget(batch, batch, {
        format: T.RGBAIntegerFormat,
        type: T.UnsignedIntType,
        internalFormat: "RGBA32UI",
        minFilter: T.NearestFilter,
        magFilter: T.NearestFilter,
        depthBuffer: false,
      });
      buffer = gl.createBuffer();
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, batch * batch * 16, gl.STREAM_COPY);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    }
    const kind = layers ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
    const format = source.colorSpace === T.SRGBColorSpace ? curved : plain;
    const levels = mipped(source) ? 1 + Math.floor(Math.log2(Math.max(width, height))) : 1;
    const made = gl.createTexture();
    render.state.bindTexture(kind, made);
    if (layers) gl.texStorage3D(kind, levels, format, width, height, layers);
    else gl.texStorage2D(kind, levels, format, width, height);
    gl.texParameteri(kind, gl.TEXTURE_WRAP_S, wraps[source.wrapS]);
    gl.texParameteri(kind, gl.TEXTURE_WRAP_T, wraps[source.wrapT]);
    gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (crisp && source.anisotropy > 1)
      gl.texParameterf(
        kind,
        crisp.TEXTURE_MAX_ANISOTROPY_EXT,
        Math.min(source.anisotropy, render.capabilities.getMaxAnisotropy()),
      );
    const before = render.getRenderTarget();
    const material = (quad.material = layers ? layered : flat);
    const { uniforms } = material;
    uniforms.source.value = source;
    uniforms.curved.value = source.colorSpace === T.SRGBColorSpace;
    for (let layer = 0; layer < Math.max(1, layers); layer++)
      for (let level = 0; level < levels; level++) {
        const [w, h] = [Math.max(1, width >> level), Math.max(1, height >> level)];
        const [across, up] = [Math.ceil(w / 4), Math.ceil(h / 4)];
        uniforms.layer.value = layer;
        uniforms.level.value = level;
        uniforms.size.value.set(w, h);
        for (let y = 0; y < up; y += batch)
          for (let x = 0; x < across; x += batch) {
            const [m, n] = [Math.min(batch, across - x), Math.min(batch, up - y)];
            uniforms.corner.value.set(x, y);
            table.viewport.set(0, 0, m, n);
            render.setRenderTarget(table);
            quad.render(render);
            gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer!);
            gl.readPixels(0, 0, m, n, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 0);
            gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
            gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, buffer!);
            render.state.bindTexture(kind, made);
            const [wide, tall] = [Math.min(m * 4, w - x * 4), Math.min(n * 4, h - y * 4)];
            if (layers)
              gl.compressedTexSubImage3D(
                kind, level, x * 4, y * 4, layer, wide, tall, 1, format, m * n * 16, 0,
              );
            else
              gl.compressedTexSubImage2D(kind, level, x * 4, y * 4, wide, tall, format, m * n * 16, 0);
            gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
          }
      }
    uniforms.source.value = null;
    render.setRenderTarget(before);
    return made;
  }

  function rest() {
    table?.dispose();
    if (buffer) gl.deleteBuffer(buffer);
    table = buffer = undefined;
  }

  /** Whether a picture that went through all this still looks the same on this chip. */
  function faithful() {
    const side = 16;
    const given = Uint8Array.from({ length: side * side * 4 }, (_, i) => {
      const along = ((i >> 2) % side) + Math.floor((i >> 2) / side);
      return [along * 8, 40 + along * 5, 255 - along * 8, 128 + along * 4][i & 3];
    });
    const sample = new T.DataTexture(given, side, side);
    sample.needsUpdate = true;
    const seen = new T.WebGLRenderTarget(side, side, { depthBuffer: false });
    const look = new T.RawShaderMaterial({
      glslVersion: T.GLSL3,
      depthTest: false,
      uniforms: { source: { value: null } },
      vertexShader: "in vec3 position; void main() { gl_Position = vec4( position.xy, 0., 1. ); }",
      fragmentShader:
        "precision highp float; uniform sampler2D source; out vec4 result; void main() { result = texelFetch( source, ivec2( gl_FragCoord.xy ), 0 ); }",
    });
    while (gl.getError());
    render.initTexture(sample);
    const handle = copy(sample, side, side)!;
    const small = new T.ExternalTexture(handle);
    look.uniforms.source.value = small;
    quad.material = look;
    const before = render.getRenderTarget();
    render.setRenderTarget(seen);
    quad.render(render);
    const back = new Uint8Array(given.length);
    render.readRenderTargetPixels(seen, 0, 0, side, side, back);
    render.setRenderTarget(before);
    const off = given.reduce((sum, v, i) => sum + Math.abs(v - back[i]), 0) / given.length;
    for (const d of [sample, small, seen, look]) d.dispose();
    gl.deleteTexture(handle);
    return !gl.getError() && off < 3;
  }
  if (!faithful()) {
    rest();
    return;
  }

  return {
    copy,
    /** Puts the smaller copy in the place of a picture that has been handed to the chip. */
    replace(texture: T.Texture, [width, height, layers]: Size) {
      const own = render.properties.get(texture) as { __webglTexture?: WebGLTexture };
      const made = own.__webglTexture && copy(texture, width, height, layers);
      if (!made) return;
      gl.deleteTexture(own.__webglTexture!);
      own.__webglTexture = made;
    },
    rest,
    dispose() {
      rest();
      for (const m of [flat, layered]) m.dispose();
      quad.dispose();
    },
  };
}
export type Squeezer = NonNullable<ReturnType<typeof squeezer>>;
