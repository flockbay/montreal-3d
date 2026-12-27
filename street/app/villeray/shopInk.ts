import { tone } from "./craft.ts";

/** How light a colour is, from 0 to 765. */
export const sum = (color: string) => [1, 3, 5].reduce((n, i) => n + parseInt(color.slice(i, i + 2), 16), 0);

/** Ink that shows on a board: cream or white on a dark one, a deep colour on a light one. */
export function inkOn(board: string, seed: number) {
  return sum(board) < 430
    ? ["#fff8e6", "#ffffff", "#f6dc9a", "#fff8e6"][seed % 4]
    : ["#1f2a36", "#7c2320", "#1d4a3a", "#27221d"][seed % 4];
}

/** Daylight lifts paint above the print of a sign: a deep colour is painted deeper to match. */
export const paint = (color: string) => (sum(color) < 480 ? tone(color, 0.7) : color);
