import type { Panel } from "./observations";

type Box = (
  u: number,
  y: number,
  v: number,
  w: number,
  h: number,
  d: number,
  color: string,
) => void;
export function furnish(
  box: Box,
  panels: Panel[],
  width: number,
  height: number,
  setback: number,
  seed: number,
  ground: (u: number, v: number) => number,
  trimColor?: string | null,
) {
  const trim = trimColor ?? (seed % 4 === 1 ? "#393b3a" : "#ece6d8"),
    iron = seed % 6 === 3 ? "#e1d9c7" : "#242a2a",
    stone = seed % 3 === 1 ? "#aba293" : "#cabfa8";
  const railing = (u: number, y: number, v: number, w: number, h: number) => {
    const count = Math.ceil(w / 0.155);
    for (const dy of [0.12, h]) box(u, y + dy, v, w, 0.045, 0.048, iron);
    for (let i = 0; i <= count; i++) {
      const post = i === 0 || i === count,
        size = post ? 0.048 : 0.023;
      box(u + w * (i / count - 0.5), y + h / 2, v, size, h, size, iron);
    }
  };
  box(0, height - 0.075, 0.145, width, 0.15, 0.34, stone);
  box(0, height - 0.23, 0.138, width, 0.12, 0.24, iron);
  if (seed % 3 !== 2) {
    box(0, height - 0.36, 0.114, width, 0.07, 0.17, stone);
    const n = Math.floor(width / 0.32);
    for (let i = 0; i < n; i++)
      box(
        width * ((i + 0.5) / n - 0.5),
        height - 0.275,
        0.168,
        0.095,
        0.1,
        0.105,
        stone,
      );
  }
  const balconies = panels.filter((p) => p.kind === "balcony");
  const doors = panels.filter((p) => p.kind === "door");
  for (const { kind, u, y, w, h } of panels) {
    const sill = y - h / 2,
      head = y + h / 2;
    if (kind === "balcony") {
      if (setback < 0.5) continue;
      const depth = Math.min(1.42, setback - 0.08);
      const access = doors.find(
        (p) =>
          Math.abs(p.u - u) < w * 0.5 && Math.abs(p.y - p.h / 2 - sill) < 0.7,
      );
      const glazing = panels.filter(
        (p) =>
          p.kind === "window" &&
          Math.abs(p.u - u) < (p.w + w) / 2 &&
          Math.abs(p.y - p.h / 2 - sill) < 0.8,
      );
      const floor = access
        ? access.y - access.h / 2
        : Math.min(sill, ...glazing.map((p) => p.y - p.h / 2 - 0.46));
      box(u, floor - 0.083, depth / 2, w, 0.165, depth, stone);
      box(u, floor - 0.115, depth, w, 0.07, 0.045, iron);
      const railH = Math.min(1.15, Math.max(0.85, h));
      railing(u, floor, depth - 0.065, w, railH);
      for (const side of [-1, 1]) {
        const end = u + (side * w) / 2;
        for (const dh of [0.12, railH])
          box(end, floor + dh, depth / 2, 0.05, 0.045, depth - 0.13, iron);
        const n = Math.ceil(depth / 0.155);
        for (let j = 1; j < n; j++)
          box(
            end,
            floor + railH / 2,
            (j * depth) / n,
            0.021,
            railH,
            0.021,
            iron,
          );
      }
      continue;
    }
    const border = Math.min(0.085, w * 0.09);
    for (const sign of [-1, 1])
      box(u + (sign * w) / 2, y, 0.15, border, h + border, 0.11, trim);
    box(u, head, 0.15, w, border, 0.11, trim);
    if (head + 0.145 < height - 0.25)
      box(u, head + 0.102, 0.149, w + 0.24, 0.118, 0.17, stone);
    if (kind === "window") {
      box(u, sill, 0.15, w, border, 0.11, trim);
      box(u, sill - 0.087, 0.172, w + 0.21, 0.114, 0.235, stone);
      const lites = Math.max(1, Math.round(w / 0.81));
      for (let i = 1; i < lites; i++)
        box(u + w * (i / lites - 0.5), y, 0.163, 0.038, h, 0.048, trim);
      if (h > 1.07 && (w < 1 || seed % 3 !== 0))
        box(u, y + h * (w < 1 ? 0.01 : 0.22), 0.171, w, 0.043, 0.054, trim);
    } else {
      const leaves = w > 1.5 ? 2 : 1;
      const leaf = w / leaves;
      for (let i = 0; i < leaves; i++) {
        const mid = u + (i - (leaves - 1) / 2) * leaf;
        for (const sign of [-1, 1]) {
          box(
            mid + sign * 0.346 * leaf,
            y,
            0.154,
            0.033,
            h * 0.82,
            0.04,
            "#4b413b",
          );
          box(
            mid,
            y + sign * 0.41 * h,
            0.154,
            leaf * 0.7,
            0.033,
            0.04,
            "#4b413b",
          );
        }
        box(mid, y - 0.05 * h, 0.155, leaf * 0.7, 0.056, 0.04, "#4b413b");
        box(
          mid + 0.32 * leaf,
          y - 0.025 * h,
          0.212,
          0.066,
          0.14,
          0.074,
          "#b29156",
        );
      }
      box(u, sill - 0.05, 0.15, w + 0.16, 0.1, 0.23, stone);
      if (sill > 1.55) {
        if (
          !balconies.some(
            (b) =>
              Math.abs(b.u - u) < b.w / 2 &&
              Math.abs(b.y - b.h / 2 - sill) < 0.7,
          )
        )
          railing(u, sill, 0.3, w + 0.12, 0.97);
        continue;
      }
      if (setback < 0.42) continue;
      const span = Math.min(width - 2 * Math.abs(u), w + 0.44),
        level = ground(u, Math.min(1.6, setback)),
        rise = Math.max(0, sill - level),
        n = Math.max(1, Math.round(rise / 0.174)),
        depth = Math.min(0.87 + 0.31 * (n - 1), setback),
        tread = Math.min(0.31, depth / (n + 1)),
        top = depth - (n - 1) * tread;
      for (let j = 0; j < n; j++) {
        const v = j === 0 ? top / 2 : top + (j - 0.5) * tread;
        const high = sill - (rise * j) / n,
          low = Math.min(high - 0.08, ground(u, v) - 0.15);
        box(
          u,
          (high + low) / 2,
          v,
          span,
          high - low,
          j === 0 ? top : tread,
          stone,
        );
      }
      const length = setback - depth;
      if (length > 0.1) {
        const slabs = Math.ceil(length / 0.75),
          run = length / slabs;
        for (let j = 0; j < slabs; j++) {
          const v = depth + (j + 0.5) * run;
          box(u, ground(u, v) - 0.044, v, span, 0.15, run - 0.009, "#aaa89d");
        }
      }
    }
  }
}
