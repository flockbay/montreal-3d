import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import registry from "./captures.json";
import { resident, nearby, type Capture } from "./frontage";

export const rows = registry as Capture[];
export const capturedRoofs = new Set(rows.flatMap((r) => r.roofs));
export type SurveyStatus = {
  stage: "loading" | "ready" | "error";
  city: boolean;
  compare?: Capture;
} | null;

function release(group: T.Group) {
  group.removeFromParent();
  const materials = new Set<T.MeshStandardMaterial>();
  group.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.geometry.dispose();
      materials.add(o.material);
    }
  });
  for (const m of materials) {
    if (m.map?.image instanceof ImageBitmap) m.map.image.close();
    m.map?.dispose();
    m.dispose();
  }
}

export function surveys(
  world: T.Scene,
  blocks: T.Group,
  trees: T.Group,
  snow: T.IUniform<number>,
  surfaceApproach: (mesh: T.Mesh) => void,
  signal: AbortSignal,
  refresh: () => void,
  notify: (s: SurveyStatus) => void,
) {
  const active = new Map<Capture, { file: string; model: T.Group }>();
  const pending = new Map<Capture, AbortController>();
  const failed = new Set<string>();
  const hidden = new Set<number>();
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  let useCity = new URLSearchParams(location.search).get("source") === "city";
  let wanted: Capture[] = [];
  let previous: SurveyStatus = null;
  const fileFor = (row: Capture) =>
    useCity && row.city ? row.city : row.frontage;
  function remove(row: Capture) {
    const current = active.get(row);
    if (current) {
      release(current.model);
      active.delete(row);
    }
  }
  async function load(row: Capture) {
    const file = fileFor(row),
      request = new AbortController();
    pending.set(row, request);
    try {
      const response = await fetch("/blocks/" + file, {
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(15000)]),
      });
      if (!response.ok || !response.body) throw Error("Survey unavailable");
      const raw = await new Response(
        response.body.pipeThrough(new DecompressionStream("gzip")),
      ).arrayBuffer();
      if (request.signal.aborted) return;
      const model = (await loader.parseAsync(raw, "")).scene;
      if (request.signal.aborted) {
        release(model);
        return;
      }
      model.position.set(row.origin[0], row.base, row.origin[1]);
      model.rotation.y = -Math.atan2(row.axis[1], row.axis[0]);
      model.updateMatrixWorld(true);
      model.traverse((o) => {
        if (!(o instanceof T.Mesh)) return;
        o.castShadow = o.receiveShadow = true;
        const m: T.MeshStandardMaterial = o.material;
        if (m.name === "Approach") surfaceApproach(o);
        if (/^(roof|Masonry|cement|zinc|stone)$/.test(m.name)) {
          m.onBeforeCompile = (shader) => {
            shader.uniforms.snow = snow;
            shader.fragmentShader =
              "uniform float snow;\n" +
              shader.fragmentShader.replace(
                "#include <normal_fragment_begin>",
                `#include <normal_fragment_begin>
              float top=smoothstep(.68,.95,(normal*mat3(viewMatrix)).y);
              diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.79,.86),snow*top*.93);`,
              );
          };
        }
        if (row.side < 0) m.side = T.FrontSide;
        if (m.map) {
          m.map.anisotropy = 4;
          if (/^(masonry|brick|stone|concrete)/.test(m.name)) {
            m.bumpMap = m.map;
            m.bumpScale = 0.048;
          }
        }
      });
      remove(row);
      active.set(row, { file, model });
      world.add(model);
    } catch (e) {
      if (!request.signal.aborted) {
        failed.add(file);
        console.error("Unable to load street survey", e);
      }
    } finally {
      if (pending.get(row) === request) pending.delete(row);
      if (!signal.aborted) refresh();
    }
  }
  function cancel(row: Capture) {
    pending.get(row)?.abort();
    pending.delete(row);
  }
  async function prime() {
    if (rows.length <= 2) await Promise.all(rows.map(load));
  }
  function update(x: number, z: number, range: number) {
    const near = nearby(
      rows,
      x,
      z,
      range,
      previous ? new Set(wanted) : new Set(),
    );
    const next = resident(rows, near);
    for (const row of wanted)
      if (!next.includes(row)) {
        cancel(row);
        remove(row);
        failed.delete(fileFor(row));
      }
    wanted = next;
    for (const row of wanted) {
      const file = fileFor(row);
      if (
        active.get(row)?.file !== file &&
        !pending.has(row) &&
        !failed.has(file)
      )
        void load(row);
    }
    let changed = false;
    for (const row of rows)
      for (const id of row.roofs) {
        const visible = active.has(row) && Number.isFinite(range);
        const current = active.get(row);
        if (current) current.model.visible = visible;
        if (hidden.has(id) === visible) continue;
        if (visible) hidden.add(id);
        else hidden.delete(id);
        changed = true;
      }
    if (changed)
      for (const m of [...blocks.children, ...trees.children])
        if (m.userData.surveyRoof !== undefined)
          m.visible =
            hidden.has(m.userData.surveyRoof) === Boolean(m.userData.detail);
    const compare = near.find((r) => r.city);
    const stage = wanted.some((r) => failed.has(fileFor(r)))
      ? "error"
      : pending.size
        ? "loading"
        : "ready";
    if (!near.length) {
      if (previous) notify((previous = null));
    } else if (
      previous?.stage !== stage ||
      previous.city !== useCity ||
      previous.compare !== compare
    )
      notify((previous = { stage, city: useCity, compare }));
    return changed;
  }
  signal.addEventListener("abort", () => {
    pending.forEach((_, r) => cancel(r));
    active.forEach((_, r) => remove(r));
  });
  return {
    prime,
    hidden,
    update,
    source(city: boolean) {
      for (const row of wanted) if (row.city) cancel(row);
      failed.clear();
      useCity = city;
      const url = new URL(location.href);
      if (city) url.searchParams.set("source", "city");
      else url.searchParams.delete("source");
      history.replaceState(history.state, "", url);
      previous = {
        stage: "loading",
        city,
        compare: wanted.find((r) => r.city),
      };
      notify(previous);
      refresh();
    },
  };
}
export const surveyRow = (id: number) =>
  rows.find((row) => row.roofs.includes(id));
