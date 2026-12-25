import * as T from "three";
import { emptySurface } from "./empty";
import { Kit, type Vec } from "./kit";
import * as make from "./furniture";
import type { Chore, Chores } from "./chores";
import {
  Placards,
  busArea,
  laneArea,
  nameArea,
  placardSheet,
  posterArea,
  routeArea,
  stopArea,
} from "./placards";
import { sidewalkRise } from "./slabs";
import type { Reflections } from "./reflections";
import type { Light, Spot as Place } from "./driving/loose";

type Spot = [x: number, z: number, heading: number];
export type Outfit = {
  lamps: [...Spot, tall: number, led: number][];
  stops: Spot[];
  signals: [...Spot, main: number, go: number][];
  names: string[];
  plates: [x: number, z: number, number, number, number, number][];
  hydrants: Spot[];
  buses: [...Spot, shelter: number][];
  racks: Spot[];
  post: Spot[];
  bixi: [...Spot, docks: number][];
  /** 0 blue or 1 green ones that bend, 2 black ones that stay all winter. */
  bollards: [x: number, z: number, kind: number][];
  /** Plates for riders: 0 a cycle lane, 1 a street that is shared. */
  bikeSigns: [...Spot, kind: number][];
  bins: [...Spot, kind: number][];
  poles: [...Spot, transformer: number][];
  /** Between two poles, or from a pole to a house at a height. */
  wires: ([number, number] | [number, number, number, number])[];
};

export const luckOf = (x: number, z: number) =>
  Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;

/** Cables thinner than a pixel keep a pixel's width and turn fainter instead. */
export function cableMaterial() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { view: { value: new T.Vector2(1, 1) } },
    vertexShader: `
      attribute vec4 along; varying float ink;
      uniform vec2 view;
      void main(){
        vec4 p=viewMatrix*vec4(position,1.);
        vec3 d=normalize(mat3(viewMatrix)*along.xyz);
        vec3 side=normalize(cross(d,normalize(p.xyz)));
        float pixel=-p.z*2./(projectionMatrix[1][1]*view.y);
        float thick=abs(along.w);
        float wide=max(thick,pixel*1.1);
        ink=min(1.,thick/wide);
        p.xyz+=side*wide*.5*sign(along.w);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `varying float ink; void main(){ gl_FragColor=vec4(vec3(.018,.018,.02),ink); }`,
  });
}

/** Hanging cables, as ribbons that the material turns towards the eye. */
export class Strands {
  private positions: number[] = [];
  private along: number[] = [];
  private index: number[] = [];
  hang(a: Vec, b: Vec, sag: number, thick: number, steps: number) {
    const { positions, along, index } = this;
    const at = positions.length / 3;
    const point = (t: number): Vec => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t),
      a[2] + (b[2] - a[2]) * t,
    ];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        p = point(t),
        q = point(t + 0.01),
        o = point(t - 0.01);
      for (const s of [1, -1]) {
        positions.push(...p);
        along.push(q[0] - o[0], q[1] - o[1], q[2] - o[2], s * thick);
      }
      if (i) {
        const k = at + i * 2;
        index.push(k - 2, k - 1, k + 1, k - 2, k + 1, k);
      }
    }
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("along", new T.Float32BufferAttribute(this.along, 4));
    g.setIndex(this.index);
    return g;
  }
}

/** How far the lean of a pole carries whatever hangs `y` metres up. */
export const leaning = (p: number[], y: number) =>
  ((luckOf(p[0], p[1]) - 0.5) * make.poleLean * y) / make.poleTop;

/** Draws one of the light things where the kit stands. */
const lightly: Record<
  Light,
  (kit: Kit, plates: Placards, row: Place, turn: number, fine: boolean) => void
> = {
  bins: (kit, _, [x, z, , kind]) => make.bin(kit, kind, luckOf(x, z)),
  bollards: (kit, _, [, , kind], __, fine) => make.bollard(kit, kind, fine),
  stops(kit, plates, _, turn) {
    make.post(kit, 2.62);
    plates.plate(kit.world([0.045, 2.25, 0]), turn, 0.66, 0.66, stopArea, 1);
    kit.of({ colour: "#777b7d", rough: 0.5, metal: 0.4 }).tube(
      [
        [0.028, 2.25, 0],
        [0.04, 2.25, 0],
      ],
      0.335,
      8,
    );
  },
  bikeSigns(kit, plates, [, , , kind], turn) {
    make.post(kit, 2.75);
    const area = kind ? routeArea : laneArea;
    plates.plate(kit.world([0.04, 2.4, 0]), turn, 0.45, 0.6, area);
  },
};

/** Lamps, poles, signs, bins and the rest, built around the viewer. */
export function outfit(
  data: Outfit,
  ground: (x: number, z: number) => number,
  snow: { value: number },
  mirror: Reflections,
  phone: boolean,
  work: Chores,
) {
  const group = new T.Group();
  const solid = mirror.use(
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }),
  );
  solid.shadowSide = T.DoubleSide;
  solid.onBeforeCompile = (shader) => {
    shader.uniforms.snow = snow;
    shader.vertexShader =
      "attribute vec3 finish; varying vec3 stuff; varying float up; varying vec3 spotAt;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nstuff=finish; up=normal.y; spotAt=position;",
      );
    shader.fragmentShader =
      "uniform float snow; varying vec3 stuff; varying float up; varying vec3 spotAt;\n" +
      shader.fragmentShader
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          vec3 lit=diffuseColor.rgb*stuff.z;
          float wear=sin(spotAt.x*31.)*sin(spotAt.y*9.7+spotAt.x*3.)*sin(spotAt.z*29.);
          diffuseColor.rgb*=1.+.09*wear*step(stuff.x,.99);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.81,.88),snow*smoothstep(.55,.8,up)*step(stuff.x,.99));`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          "float roughnessFactor=stuff.x;",
        )
        .replace(
          "#include <metalnessmap_fragment>",
          "float metalnessFactor=stuff.y;",
        )
        .replace(
          "#include <emissivemap_fragment>",
          "totalEmissiveRadiance+=lit;",
        )
        .replace(
          "#include <lights_fragment_maps>",
          T.ShaderChunk.lights_fragment_maps.replace(
            "iblIrradiance += getIBLIrradiance( geometryNormal );",
            "",
          ),
        );
  };
  const objects = new T.Mesh(emptySurface(), solid);
  objects.castShadow = objects.receiveShadow = true;
  const sheet = placardSheet(data.names);
  const placards = new T.Mesh(
    emptySurface(),
    new T.MeshLambertMaterial({ map: sheet }),
  );
  placards.receiveShadow = true;
  const cable = cableMaterial();
  const wires = new T.Mesh(new T.BufferGeometry(), cable);
  wires.renderOrder = 4;
  wires.onBeforeRender = (render) => {
    render.getDrawingBufferSize(cable.uniforms.view.value);
  };
  const pane = mirror.use(
    new T.MeshStandardMaterial({
      color: "#0d1212",
      roughness: 0.04,
      transparent: true,
      opacity: 0.24,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  );
  const panes = new T.Mesh(emptySurface(), pane);
  for (const m of [objects, placards, wires, panes]) {
    m.frustumCulled = false;
    group.add(m);
  }
  const reach = phone ? 85 : 125,
    far = phone ? 170 : 260;
  // What was knocked over stands here no more.
  const felled = new Set<Place>();
  // A pole's index in the wire list and its neighbours.
  const spans = data.wires;

  function* build(
    cx: number,
    cz: number,
    hidden?: (x: number, z: number) => boolean,
  ): Chore {
    const winter = snow.value > 0.5;
    const kit = new Kit(),
      plates = new Placards();
    const away = (x: number, z: number) => Math.hypot(x - cx, z - cz);
    const near = <R extends number[]>(rows: R[], limit = reach) =>
      rows
        .filter(([x, z]) => away(x, z) < limit && !hidden?.(x, z))
        .filter((row) => !felled.has(row));
    const stand = ([x, z, h = 0]: number[], rise = sidewalkRise) =>
      kit.stand(x, ground(x, z) + rise, z, h);

    for (const l of near(data.lamps, far)) {
      yield;
      stand(l);
      make.lamp(kit, l[3] > 0, l[4] > 0, away(l[0], l[1]) < 60);
    }
    for (const p of near(data.poles, far)) {
      yield;
      stand(p, 0);
      make.hydroPole(kit, p[3] > 0, luckOf(p[0], p[1]), away(p[0], p[1]) < 70);
    }
    for (const s of near(data.signals)) {
      yield;
      stand(s);
      make.trafficLight(kit, s[4] > 0, away(s[0], s[1]) < 45);
    }
    for (const s of near(data.stops)) {
      yield;
      stand(s);
      lightly.stops(kit, plates, s, s[2], true);
    }
    for (const [x, z, a, turnA, b, turnB] of near(data.plates)) {
      yield;
      const lit = data.signals.find(
        (s) => Math.hypot(s[0] - x, s[1] - z) < 2.6,
      );
      const [px, pz] = lit ?? [x, z];
      kit.stand(px, ground(px, pz) + sidewalkRise, pz);
      const base = lit ? 4.9 : 0;
      if (!lit) make.post(kit, 3.3);
      else
        kit.of({ colour: "#17181a", rough: 0.5 }).tube(
          [
            [0, 4.85, 0],
            [0, 5.35, 0],
          ],
          0.03,
          6,
        );
      [
        [a, turnA],
        [b, turnB],
      ].forEach(([name, turn], i) => {
        const y = (lit ? base + 0.33 : 3.18) - i * 0.23;
        // Along its own street, read from both sides.
        for (const s of [1, -1]) {
          const facing = turn + (s * Math.PI) / 2;
          const shift = 0.36;
          plates.plate(
            kit.world([
              Math.cos(turn) * shift + Math.cos(facing) * 0.012,
              y,
              -Math.sin(turn) * shift - Math.sin(facing) * 0.012,
            ]),
            facing,
            0.86,
            0.188,
            nameArea(name),
          );
        }
      });
    }
    // Ploughs need the room of the posts that bend, so those spend the winter indoors.
    for (const b of near(data.bollards)) {
      yield;
      if (b[2] === 2 || !winter) {
        stand([b[0], b[1]], b[2] === 2 ? sidewalkRise : 0);
        lightly.bollards(kit, plates, b, 0, away(b[0], b[1]) < 30);
      }
    }
    for (const s of near(data.bikeSigns)) {
      yield;
      stand(s);
      lightly.bikeSigns(kit, plates, s, s[2], true);
    }
    for (const h of near(data.hydrants)) {
      yield;
      stand(h);
      make.hydrant(kit);
    }
    const glass: number[] = [];
    for (const s of near(data.buses)) {
      yield;
      stand(s);
      make.post(kit, 2.75, 0.035);
      const c = kit.world([0, 2.42, 0]);
      for (const turn of [0, Math.PI]) {
        const across = s[2] + Math.PI / 2 + turn;
        plates.plate(
          [
            c[0] + Math.cos(across) * 0.04,
            c[1],
            c[2] - Math.sin(across) * 0.04,
          ],
          across,
          0.32,
          0.55,
          busArea,
        );
      }
      if (s[3]) {
        // Behind the sidewalk's middle, open to the road.
        kit.stand(...kit.world([-0.55, 0, 3.4]), s[2]);
        for (const q of make.shelter(kit))
          for (const i of [0, 1, 2, 0, 2, 3]) glass.push(...q[i]);
        for (const side of [1, -1])
          plates.plate(
            kit.world([-0.72, 1.2, 1.82 + side * 0.075]),
            s[2] - (side * Math.PI) / 2,
            1.12,
            1.72,
            posterArea,
          );
      }
    }
    for (const r of near(data.racks, reach * 0.8)) {
      yield;
      stand(r);
      make.rack(kit);
      const luck = luckOf(r[1], r[0]);
      if (luck < (winter ? 0.12 : 0.5)) {
        const colour = [
          "#17191b",
          "#23486e",
          "#7c1a1c",
          "#c9ccca",
          "#2f4f42",
          "#5c5f62",
        ][Math.floor(luck * 97) % 6];
        kit.stand(
          ...kit.world([0.1, 0, luck < 0.25 ? 0.1 : -0.2]),
          r[2] + ((luck * 40) % 0.25),
        );
        make.bicycle(kit, { colour, rough: 0.35, metal: 0.2 }, false, 0.12);
      }
    }
    for (const p of near(data.post)) {
      yield;
      stand(p);
      make.mailbox(kit);
    }
    if (!winter)
      for (const s of near(data.bixi)) {
        yield;
        // Stations stand on the road along the kerb.
        const n = Math.min(23, s[3]);
        const [x, z, h] = s;
        const rx = Math.sin(h),
          rz = Math.cos(h);
        for (let i = 0; i < n; i++) {
          yield;
          const u = (i - n / 2) * 0.66;
          const [px, pz] = [x + rx * u, z + rz * u];
          kit.stand(px, ground(px, pz) + sidewalkRise, pz, h);
          make.dock(kit);
          if (luckOf(px, pz) < 0.6) {
            kit.stand(
              px - Math.cos(h) * 0.42,
              ground(px, pz) + sidewalkRise + 0.03,
              pz + Math.sin(h) * 0.42,
              h,
            );
            make.bicycle(
              kit,
              {
                colour: luckOf(pz, px) < 0.3 ? "#2a5f9e" : "#8c9295",
                rough: 0.35,
                metal: 0.3,
              },
              true,
              0,
            );
          }
        }
        const u = (n / 2 + 0.8) * 0.66;
        kit.stand(
          x + rx * u,
          ground(x + rx * u, z + rz * u) + sidewalkRise,
          z + rz * u,
          h,
        );
        make.kiosk(kit);
      }
    for (const b of near(data.bins, reach * 0.7)) {
      yield;
      stand(b, 0.02);
      lightly.bins(kit, plates, b, b[2], true);
    }
    const strands = yield* strung(cx, cz);
    yield;
    const [furniture, lettered] = [kit.geometry(), plates.geometry()];
    yield;
    objects.geometry.dispose();
    objects.geometry = furniture;
    placards.geometry.dispose();
    placards.geometry = lettered;
    panes.geometry.dispose();
    panes.geometry = new T.BufferGeometry();
    panes.geometry.setAttribute(
      "position",
      new T.Float32BufferAttribute(glass, 3),
    );
    panes.geometry.computeVertexNormals();
    panes.visible = glass.length > 0;
    wires.geometry.dispose();
    wires.geometry = strands;
  }

  function* strung(cx: number, cz: number): Chore<T.BufferGeometry> {
    const strands = new Strands(),
      hang = strands.hang.bind(strands);
    for (const w of spans) {
      const p = data.poles[w[0]];
      if (Math.hypot(p[0] - cx, p[1] - cz) > far) continue;
      yield;
      const base = ground(p[0], p[1]),
        c = Math.cos(p[2]),
        s = -Math.sin(p[2]);
      const luck = luckOf(p[0], p[1]);
      if (w.length === 4) {
        const y = luck < 0.5 ? 8.28 : 6.5;
        const [, x, z, h] = w;
        hang(
          [
            p[0] + c * (0.17 + leaning(p, 8.28)),
            base + 8.28,
            p[1] + s * (0.17 + leaning(p, 8.28)),
          ],
          [x, ground(x, z) + h, z],
          0.25,
          0.016,
          8,
        );
        if (y < 7)
          hang(
            [
              p[0] + c * (0.2 + leaning(p, y)),
              base + y,
              p[1] + s * (0.2 + leaning(p, y)),
            ],
            [x, ground(x, z) + h - 0.35, z],
            0.3,
            0.009,
            8,
          );
        continue;
      }
      const q = data.poles[w[1]];
      const far_ = ground(q[0], q[1]),
        c2 = Math.cos(q[2]),
        s2 = -Math.sin(q[2]);
      for (const { y, out, thick, sag } of make.cables)
        hang(
          [
            p[0] + c * (out + leaning(p, y)),
            base + y,
            p[1] + s * (out + leaning(p, y)),
          ],
          [
            q[0] + c2 * (out + leaning(q, y)),
            far_ + y,
            q[1] + s2 * (out + leaning(q, y)),
          ],
          sag,
          thick,
          10,
        );
    }
    return strands.geometry();
  }

  let centre = [Infinity, Infinity, 0],
    hiding: ((x: number, z: number) => boolean) | undefined;
  return Object.assign(group, {
    /** Has what stands around a point built, unless it is there already. */
    focus(x: number, z: number, hidden?: (x: number, z: number) => boolean) {
      if (
        Math.hypot(x - centre[0], z - centre[1]) < 32 &&
        centre[2] === snow.value &&
        hiding === hidden
      )
        return;
      centre = [x, z, snow.value];
      hiding = hidden;
      work.give("furniture", build(x, z, hidden));
    },
    /** Takes a light thing off its place, and hands it over to be moved about. */
    loosen(kind: Light, row: Place) {
      felled.add(row);
      centre[0] = Infinity;
      const kit = new Kit(),
        plates = new Placards();
      const turn = kind === "bollards" ? 0 : row[2];
      lightly[kind](kit.stand(0, 0, 0, turn), plates, row, turn, true);
      const mesh = new T.Mesh(kit.geometry(), solid);
      const signs = new T.Mesh(plates.geometry(), placards.material);
      for (const m of [mesh, signs]) m.castShadow = m.receiveShadow = true;
      return mesh.add(signs);
    },
    /** Whether something was knocked over at this very place. */
    gone: (x: number, z: number) =>
      felled.size > 0 &&
      [...felled].some((row) => row[0] === x && row[1] === z),
    dispose() {
      sheet.dispose();
    },
  });
}
