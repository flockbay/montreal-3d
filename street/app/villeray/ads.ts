import * as T from "three";
import type { Faces } from "./placards.ts";
import { Pictures, shownOnce, unpackedPicture } from "./pictures.ts";

type Area = [x: number, y: number, w: number, h: number];
/** Where each advertisement lies on its sheet, from 0 to 1: `ads/print.cjs` draws them. */
export type AdSheet = { posters: Area[]; boards: Area[] };

const listed = async (signal: AbortSignal): Promise<AdSheet> => {
  const file = await fetch("/ads/sheet.json", { signal });
  if (!file.ok) throw Error("The advertisements are missing");
  return file.json();
};
const sheetFor = (phone: boolean) => `/ads/sheet${phone ? "-phone" : ""}.webp`;

/** The large advertisements, for billboards. */
export async function adBoards(phone: boolean, signal: AbortSignal) {
  const [{ boards }, map] = await Promise.all([listed(signal), new Pictures().loadAsync(sheetFor(phone))]);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return { areas: boards, map };
}

/** The name of a poster among the faces, for a side of a shelter that a number stands for. */
export const posterFor = (faces: Faces, luck: number, side: number) => {
  const count = Object.keys(faces).filter((name) => name.startsWith("ad ")).length;
  // The two sides of one shelter never show the same.
  return count ? `ad ${(Math.floor(luck * count) + (side > 0 ? 0 : 1 + (Math.floor(luck * 7919) % (count - 1)))) % count}` : "poster";
};

/** One sheet with the faces of the signs, and the posters of the bus shelters below them. */
export async function withPosters(faces: Faces, signs: ImageBitmap, phone: boolean, signal: AbortSignal): Promise<{ list: Faces; map: T.Texture }> {
  const [sheet, ads] = await Promise.all([listed(signal), unpackedPicture(sheetFor(phone), false)]).catch(() => [undefined, undefined]);
  const { width: wide, height: tall } = signs,
    posters = sheet?.posters ?? [],
    band = Math.max(0, ...posters.map(([, y, , h]) => y + h));
  const whole = document.createElement("canvas");
  Object.assign(whole, { width: wide, height: tall + Math.ceil(band * wide) });
  const ink = whole.getContext("2d")!;
  ink.drawImage(signs, 0, 0);
  if (ads) ink.drawImage(ads, 0, 0, ads.width, band * ads.height, 0, tall, wide, band * wide);
  signs.close();
  ads?.close();
  const map = new T.Texture(whole);
  map.needsUpdate = true;
  const size = faces.poster?.size ?? [1.12, 1.72];
  const list: Faces = {};
  for (const [name, face] of Object.entries(faces)) {
    const [x, y, w, h] = face.area;
    list[name] = { ...face, area: [x, (y * tall) / whole.height, w, (h * tall) / whole.height] };
  }
  posters.forEach(([x, y, w, h], i) => {
    list[`ad ${i}`] = { area: [x, (tall + y * wide) / whole.height, w, (h * wide) / whole.height], size };
  });
  return { list, map: shownOnce(map) };
}
