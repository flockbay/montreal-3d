import type { Board } from "./layout.ts";

/** Where each board lies on the sheet of 1024 by 512 pixels, and a white spot for all that has no picture. */
export const boardCells: Record<Board | "blank", [x: number, y: number, w: number, h: number]> = {
  worker: [0, 0, 256, 256],
  works: [256, 0, 256, 256],
  passRight: [512, 0, 256, 128],
  passLeft: [512, 128, 256, 128],
  closed: [768, 0, 256, 128],
  detour: [768, 128, 256, 128],
  walkClosed: [0, 256, 256, 128],
  blank: [512, 384, 64, 64],
};
/** How large they are, in metres. */
export const boardSizes: Record<Board, [w: number, h: number]> = {
  worker: [1.02, 1.02],
  works: [1.02, 1.02],
  passRight: [0.9, 0.45],
  passLeft: [0.9, 0.45],
  closed: [0.9, 0.45],
  detour: [0.9, 0.45],
  walkClosed: [0.8, 0.4],
};
