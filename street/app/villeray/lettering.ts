import * as T from "three";
import { shownOnce } from "./pictures.ts";
import type { Sign } from "./facades";

const line = 30;
const sheet = 1024;

// Share out one sheet between the signs, row by row. Each takes the room its shape needs.
export function shelves(sizes: [number, number][]) {
  let x = 0,
    y = 0;
  const places = sizes.map(([w, h]) => {
    const width = Math.min(sheet, Math.max(8, Math.ceil((w / h) * line)));
    if (x + width > sheet) {
      x = 0;
      y += line;
    }
    const place = { x, y, width };
    x += width;
    return place;
  });
  return { places, height: 2 ** Math.ceil(Math.log2(Math.max(64, y + line))) };
}

// The words of every sign, written on one texture and drawn as one mesh.
export function lettering(signs: [T.Matrix4, Sign][]) {
  if (!signs.length) return;
  const { places, height } = shelves(
    signs.map(([, [l, r, b, t]]) => [r - l, t - b]),
  );
  const canvas = document.createElement("canvas");
  canvas.width = sheet;
  canvas.height = height;
  const ink = canvas.getContext("2d")!;
  ink.textAlign = "center";
  ink.textBaseline = "middle";
  const positions: number[] = [],
    uvs: number[] = [],
    index: number[] = [];
  signs.forEach(([frame, [l, r, b, t, out, color, words]], i) => {
    const { x, y, width } = places[i];
    ink.save();
    ink.beginPath();
    ink.rect(x, y, width, line);
    ink.clip();
    ink.fillStyle = color;
    ink.font = `700 ${line * 0.66}px Arial, sans-serif`;
    const fit = Math.min(1, (width * 0.92) / ink.measureText(words).width);
    ink.translate(x + width / 2, y + line * 0.53);
    ink.scale(fit, Math.max(fit, 0.6));
    ink.fillText(words, 0, 0);
    ink.restore();
    const first = positions.length / 3;
    for (const [u, v, s, q] of [
      [l, b, x, y + line],
      [r, b, x + width, y + line],
      [r, t, x + width, y],
      [l, t, x, y],
    ]) {
      positions.push(...new T.Vector3(u, v, out).applyMatrix4(frame).toArray());
      uvs.push(s / sheet, 1 - q / height);
    }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  });
  const geometry = new T.BufferGeometry().setIndex(index);
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  const map = shownOnce(new T.CanvasTexture(canvas));
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new T.Mesh(
    geometry,
    new T.MeshLambertMaterial({ map, transparent: true, depthWrite: false }),
  );
  mesh.name = "lettering";
  geometry.index!.usage = T.DynamicDrawUsage;
  const whole = geometry.index!.array.slice();
  return Object.assign(mesh, {
    /** Leaves out the signs that are drawn in more detail close by. */
    hide(near: ReadonlySet<Sign>) {
      const shown = geometry.index!.array;
      signs.forEach(([, sign], i) => {
        for (let k = i * 6; k < i * 6 + 6; k++) shown[k] = near.has(sign) ? 0 : whole[k];
      });
      geometry.index!.needsUpdate = true;
    },
  });
}
