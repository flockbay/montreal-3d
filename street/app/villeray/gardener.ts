import type * as T from "three";
import { unpack, type Load } from "./freight.ts";
import type { Age, Form, Plant } from "./growth.ts";
import { client } from "./tasks.ts";

export type GardenerTasks = {
  grow: (form: Form, age: Age, seed: number) => {
    rest: Omit<Plant, "near" | "middle">;
    load: Load;
  };
};
/** Grows plants outside the page's own thread, and lets the thread go once all have grown. */
export async function grown(specimens: [Form, Age, number][], signal?: AbortSignal): Promise<Plant[]> {
  const done = new AbortController();
  const ask = client<GardenerTasks>(
    new Worker(new URL("./gardener.worker.ts", import.meta.url), { type: "module" }),
    signal ? AbortSignal.any([signal, done.signal]) : done.signal,
  );
  try {
    return await Promise.all(
      specimens.map(async (specimen) => {
        const { rest, load } = await ask("grow", ...specimen);
        const [leaves, wood, few, thin] = unpack(load).children.map(
          (o) => (o as T.Mesh).geometry,
        );
        return { ...rest, near: { leaves, wood }, middle: { leaves: few, wood: thin } };
      }),
    );
  } finally {
    done.abort();
  }
}
