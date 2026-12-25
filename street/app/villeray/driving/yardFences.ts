import * as T from "three";
import { fenceBars, runKey, sorted, type Rows, type YardKind, type YardRun } from "../yardBars.ts";
import type { Barrier, Breaker } from "./breaking.ts";
import { merged } from "./merged.ts";
import type { Wall } from "./obstacles.ts";
import { rewrite } from "./patch.ts";
import type { Part } from "./rubble.ts";
import type { Stuff } from "./strength.ts";

const stuffOf: Partial<Record<YardKind, Stuff>> = {
  iron_fence: "iron",
  picket_fence: "picket",
  chain_link: "wire",
  hedge: "hedge",
};

/** The fences before the homes, whose bars are among those of many fronts and come and go with them. */
export function yardFences(material: T.Material) {
  const unit = new T.BoxGeometry();
  const gone = new Map<string, YardRun>(),
    meshes = new Map<T.InstancedMesh, Rows>();
  function hide(mesh: T.InstancedMesh, stretches: number[]) {
    for (let i = 0; i < stretches.length; i += 2)
      rewrite(mesh.instanceMatrix, stretches[i], new Float32Array(stretches[i + 1] * 16));
  }
  function bring(mesh: T.InstancedMesh, stretches: number[], run: YardRun) {
    const bars = sorted(fenceBars(run));
    let n = 0;
    for (let i = 0; i < stretches.length; i += 2) {
      const many = stretches[i + 1];
      rewrite(mesh.instanceMatrix, stretches[i], bars.slice(n, n + many).flatMap(({ bar }) => bar[0].elements));
      n += many;
    }
  }
  const shapeOf = (run: YardRun, from: number, to: number) =>
    merged([[unit, fenceBars(run, from, to).map(([place, color]) => [place, new T.Color(color)] as const)]]);
  return {
    /** Keeps an eye on a mesh that holds the bars of some fences. Those that fell are left out at once. */
    watch(mesh: T.InstancedMesh, fences: Rows) {
      meshes.set(mesh, fences);
      mesh.addEventListener("dispose", () => meshes.delete(mesh));
      for (const key of gone.keys()) if (fences[key]) hide(mesh, fences[key]);
    },
    walls: (runs: readonly YardRun[], breaker: Breaker) =>
      runs.map((run): Wall => {
        const { p, q, kind, tall } = run,
          stuff = stuffOf[kind];
        const line = [p[0], p[2], q[0], q[2]] as const;
        if (!stuff) return [...line];
        // The leaves of a hedge are plants, which bend under a car by themselves.
        if (kind === "hedge") return [...line, { stuff, tall, bay: 2, fell() {} }];
        const long = Math.hypot(q[0] - p[0], q[2] - p[2]),
          key = runKey(p, q);
        const barrier: Barrier = {
          a: [p[0], p[2]],
          b: [q[0], q[2]],
          stuff,
          bay: 2,
          parts(u, v) {
            const shape = shapeOf(run, u / long, v / long);
            return shape ? [{ material, shape }] : [];
          },
          show(on) {
            if (on) gone.delete(key);
            else gone.set(key, run);
            for (const [mesh, fences] of meshes)
              if (!fences[key]) continue;
              else if (on) bring(mesh, fences[key], run);
              else hide(mesh, fences[key]);
          },
        };
        return [...line, { stuff, tall, bay: 2, fell: (one) => void breaker.tear(barrier, one) }];
      }),
    sample: (): Part => ({
      material,
      shape: shapeOf({ p: [0, 0, 0], q: [1, 0, 0], kind: "picket_fence", tall: 1, color: "#ffffff" }, 0, 1)!,
    }),
  };
}
