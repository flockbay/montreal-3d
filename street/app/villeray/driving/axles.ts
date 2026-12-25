import { parts, scale, stride, type CarModel } from "../carModels.ts";

/** Where the wheels of a model turn: front and rear axle, height of the hubs and half the track. */
export function axlesOf({ levels }: Pick<CarModel, "levels">) {
  const { rest } = levels[0];
  const box = () => ({ low: Infinity, high: -Infinity });
  const front = box(),
    rear = box(),
    up = box(),
    out = box();
  const take = (b: ReturnType<typeof box>, v: number) => {
    b.low = Math.min(b.low, v);
    b.high = Math.max(b.high, v);
  };
  for (let i = 0; i < rest.length; i += stride) {
    if (rest[i + 3] !== parts.wheel) continue;
    take(rest[i] > 0 ? front : rear, rest[i] / scale);
    take(up, rest[i + 1] / scale);
    take(out, Math.abs(rest[i + 2]) / scale);
  }
  const middle = (b: ReturnType<typeof box>) => (b.low + b.high) / 2;
  return [middle(front), middle(rear), middle(up), middle(out)] as const;
}
