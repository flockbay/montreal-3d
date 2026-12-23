import * as T from "three";
import { shownOnce } from "./pictures.ts";

const cells = 128,
  side = 1024;

/**
 * Soft random patches in a picture that repeats every 128 cells. Red holds three
 * octaves of them and green a single one, both between 0 and 1.
 */
export function mottling() {
  const lattice = (period: number, seed: number) => {
    let s = seed;
    return Float32Array.from({ length: period * period }, () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return ((s ^ (s >>> 15)) >>> 0) / 4294967296;
    });
  };
  const pixels = new Float32Array(side * side),
    single = new Float32Array(side * side);
  for (const [times, share, seed] of [
    [1, 0.55, 11],
    [2, 0.3, 57],
    [4, 0.15, 93],
  ]) {
    const period = cells * times,
      step = period / side,
      grid = lattice(period, seed);
    // Every row and column meets the lattice the same way.
    const low = new Int32Array(side),
      high = new Int32Array(side),
      blend = new Float32Array(side);
    for (let i = 0; i < side; i++) {
      const p = (i + 0.5) * step,
        f = p - Math.floor(p);
      low[i] = Math.floor(p) % period;
      high[i] = (low[i] + 1) % period;
      blend[i] = f * f * (3 - 2 * f);
    }
    for (let j = 0, n = 0; j < side; j++) {
      const a = low[j] * period,
        b = high[j] * period,
        v = blend[j];
      for (let i = 0; i < side; i++, n++) {
        const l = low[i],
          h = high[i],
          u = blend[i];
        const top = grid[a + l] + (grid[a + h] - grid[a + l]) * u,
          foot = grid[b + l] + (grid[b + h] - grid[b + l]) * u;
        const value = top + (foot - top) * v;
        pixels[n] += value * share;
        if (times === 1) single[n] = value;
      }
    }
  }
  const data = new Uint8Array(side * side * 2);
  for (let n = 0; n < pixels.length; n++) {
    data[n * 2] = Math.round(pixels[n] * 255);
    data[n * 2 + 1] = Math.round(single[n] * 255);
  }
  const texture = new T.DataTexture(data, side, side, T.RGFormat);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return shownOnce(texture);
}

export const mottlingGlsl = `
uniform sampler2D patchy;
float mottles( vec2 p ) { return texture2D( patchy, p / ${cells}. ).r; }
float mottle( vec2 p ) { return texture2D( patchy, p / ${cells}. ).g; }
`;
