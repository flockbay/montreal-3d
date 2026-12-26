import * as T from "three";
import { Kit, type Stuff, type Vec } from "./kit.ts";

/** A part of a sheet of drawings, in its pixels from the top left. */
export type Area = [x: number, y: number, w: number, h: number];

/** A kit whose surfaces are plain unless they show a part of a sheet of drawings. */
export class Drawn extends Kit {
  private drawn = new Map<number, [number, number]>();
  private readonly size: number;
  private readonly plain: [number, number];
  /** `blank` is a spot of the sheet that is white all around. */
  constructor(sheet: number, blank: [x: number, y: number]) {
    super();
    this.size = sheet;
    this.plain = [blank[0] / sheet, 1 - blank[1] / sheet];
  }
  /** Has a corner show a spot of the sheet. */
  protected show(corner: number, x: number, y: number) {
    this.drawn.set(corner, [x / this.size, 1 - y / this.size]);
  }
  /** A flat picture around a middle, with the ways to its right and to its top. */
  picture([x, y, z]: Vec, right: Vec, up: Vec, area: Area, stuff: Stuff = { colour: "#fff" }) {
    const from = this.positions.length / 3;
    const point = (a: number, b: number): Vec => [
      x + right[0] * a + up[0] * b,
      y + right[1] * a + up[1] * b,
      z + right[2] * a + up[2] * b,
    ];
    this.of(stuff).sheet([-0.5, 0.5].map((b) => [-0.5, 0.5].map((a) => point(a, b))));
    [0, 1].forEach((b) =>
      [0, 1].forEach((a) =>
        this.show(from + b * 2 + a, area[0] + 1 + a * (area[2] - 2), area[1] + 1 + (1 - b) * (area[3] - 2)),
      ),
    );
    return this;
  }
  /** Where on the sheet each corner is, two numbers for each. */
  protected spots() {
    return Array.from({ length: this.positions.length / 3 }, (_, i) => this.drawn.get(i) ?? this.plain).flat();
  }
  geometry() {
    return super.geometry().setAttribute("uv", new T.Float32BufferAttribute(this.spots(), 2));
  }
}
