import * as T from "three";
import { pack } from "./freight.ts";
import type { GardenerTasks } from "./gardener.ts";
import { growPlant } from "./growth.ts";
import { serve } from "./tasks.ts";

serve<GardenerTasks>({
  async grow(...specimen) {
    const { near, middle, ...rest } = growPlant(...specimen);
    const group = new T.Group();
    for (const shape of [near.leaves, near.wood, middle.leaves, middle.wood])
      group.add(new T.Mesh(shape));
    const { load, transfer } = pack(group);
    return [{ rest, load }, transfer];
  },
});
