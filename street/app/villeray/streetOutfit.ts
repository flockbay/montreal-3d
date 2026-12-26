import * as T from "three";
import { emptySurface } from "./empty";
import { Kit, type Vec } from "./kit";
import * as make from "./furniture";
import type { Chore, Chores } from "./chores";
import { Placards, type signFaces } from "./placards";
import { busPlate, faceAt, hangNames, hangSigns, parkBoard, type SignPlan } from "./signPosts";
import { sidewalkRise } from "./slabs";
import type { Reflections } from "./reflections";
import { beaded, weathered } from "./weathered";
import type { StreetThing, Spot as Place } from "./driving/loose";
import type { Knocked } from "./driving/posts";
import type { Part } from "./driving/rubble";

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
const lightThings = ({ tabs }: SignPlan): Record<
  StreetThing,
  (kit: Kit, plates: Placards, row: Place, turn: number, fine: boolean) => void
> => ({
  bins: (kit, _, [x, z, , kind]) => make.bin(kit, kind, luckOf(x, z)),
  bollards: (kit, _, [, , kind], __, fine) => make.bollard(kit, kind, fine),
  stops(kit, plates, row, turn) {
    make.post(kit, 2.92);
    faceAt(plates, kit.world([0.042, 2.55, 0]), turn, "stop");
    const tab = tabs.get(row);
    if (tab) faceAt(plates, kit.world([0.042, 2.02, 0]), turn, "stops " + tab);
  },
  bikeSigns(kit, plates, [, , , kind], turn) {
    make.post(kit, 2.75);
    faceAt(plates, kit.world([0.042, 2.4, 0]), turn, kind ? "bikeRoute" : "bikeLane");
  },
});

/** Lamps, poles, signs, bins and the rest, built around the viewer. */
export function outfit(
  data: Outfit,
  { faces, plan }: { faces: Awaited<ReturnType<typeof signFaces>>; plan: SignPlan },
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
  weathered(solid, snow);
  const objects = new T.Mesh(emptySurface(), solid);
  objects.castShadow = objects.receiveShadow = true;
  const placards = new T.Mesh(
    emptySurface(),
    beaded(new T.MeshLambertMaterial({ map: faces.map })),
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
  const lightly = lightThings(plan);
  const reach = phone ? 85 : 125,
    far = phone ? 170 : 260;
  // What was knocked over stands here no more.
  const felled = new Set<unknown>(),
    roofless = new Set<unknown>();
  // A pole's index in the wire list and its neighbours.
  const spans = data.wires;

  /** The shelter beside the post of a bus stop. Its panes go to a list of corners. */
  function busShelter(kit: Kit, plates: Placards, s: Place, glass: number[]) {
    // Behind the sidewalk's middle, open to the road.
    kit.stand(...kit.world([-0.55, 0, 3.4]), s[2]);
    for (const q of make.shelter(kit))
      for (const i of [0, 1, 2, 0, 2, 3]) glass.push(...q[i]);
    for (const side of [1, -1])
      plates.plate(kit.world([-0.72, 1.2, 1.82 + side * 0.075]), s[2] - (side * Math.PI) / 2, "poster");
  }
  /** The bicycle that leans on a rack, on some of them. */
  function parked(kit: Kit, r: Place, winter: boolean) {
    const luck = luckOf(r[1], r[0]);
    if (luck >= (winter ? 0.12 : 0.5)) return;
    const colour = ["#17191b", "#23486e", "#7c1a1c", "#c9ccca", "#2f4f42", "#5c5f62"][Math.floor(luck * 97) % 6];
    kit.stand(...kit.world([0.1, 0, luck < 0.25 ? 0.1 : -0.2]), r[2] + ((luck * 40) % 0.25));
    make.bicycle(kit, { colour, rough: 0.35, metal: 0.2 }, false, 0.12);
  }
  const paned = (glass: number[]) => {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(glass, 3));
    g.computeVertexNormals();
    return g;
  };

  function* build(
    cx: number,
    cz: number,
    hidden?: (x: number, z: number) => boolean,
  ): Chore {
    const winter = snow.value > 0.5;
    const kit = new Kit(),
      plates = new Placards(faces.list);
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
    const close = ([x, z]: number[]) => away(x, z) < reach && !hidden?.(x, z);
    for (const post of plan.names.filter((n) => close(n.at) && !felled.has(n))) {
      yield;
      stand([...post.at, 0]);
      hangNames(kit, plates, post, away(...post.at) < 40);
    }
    for (const sign of plan.signs.filter((s) => close([s[0], s[1]]) && !felled.has(s))) {
      yield;
      const [x, z, on] = sign;
      const signal = on === "signals" && data.signals.find((s) => s[0] === x && s[1] === z);
      stand([x, z, 0]);
      hangSigns(kit, plates, sign, signal ? signal[2] - Math.PI / 2 : 0);
    }
    for (const [x, z, facing, face] of plan.boards.filter((b) => close([b[0], b[1]]) && !felled.has(b))) {
      yield;
      stand([x, z, facing]);
      parkBoard(kit, plates, facing, face);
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
      busPlate(kit, plates, plan.calls.get(s) ?? [], s[2]);
    }
    for (const s of data.buses.filter((s) => s[3] && close(s) && !roofless.has(s))) {
      yield;
      stand(s);
      busShelter(kit, plates, s, glass);
    }
    for (const r of near(data.racks, reach * 0.8)) {
      yield;
      stand(r);
      make.rack(kit);
      parked(kit, r, winter);
    }
    for (const p of near(data.post)) {
      yield;
      stand(p);
      make.mailbox(kit);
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
    panes.geometry = paned(glass);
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
    loosen(kind: StreetThing, row: Place) {
      felled.add(row);
      centre[0] = Infinity;
      const kit = new Kit(),
        plates = new Placards(faces.list);
      const turn = kind === "bollards" ? 0 : row[2];
      lightly[kind](kit.stand(0, 0, 0, turn), plates, row, turn, true);
      const mesh = new T.Mesh(kit.geometry(), solid);
      const signs = new T.Mesh(plates.geometry(), placards.material);
      for (const m of [mesh, signs]) m.castShadow = m.receiveShadow = true;
      return mesh.add(signs);
    },
    /** A thing of the sidewalk that breaks, as shapes that can fly, and a way to hide it. */
    knock(kind: Knocked, row: Place): { parts: () => Part[]; show: (on: boolean) => void } {
      const [x, z] = row;
      const at = ([u, w]: readonly unknown[]) => u === x && w === z;
      const post = kind === "signs" ? plan.names.find((n) => at(n.at)) : undefined,
        sign = kind === "signs" ? plan.signs.find(at) : undefined,
        board = kind === "signs" ? plan.boards.find(at) : undefined;
      const gone = kind === "shelters" ? roofless : felled,
        keys = [row, post, sign, board].filter((key) => key !== undefined);
      return {
        parts() {
          const found: Part[] = [];
          /** Each of these flies by itself. */
          const piece = (draw: (kit: Kit, plates: Placards) => void) => {
            const kit = new Kit(),
              plates = new Placards(faces.list);
            draw(kit.stand(x, ground(x, z) + sidewalkRise, z, row[2] ?? 0), plates);
            const [stiff, lettered] = [kit.geometry(), plates.geometry()];
            if (stiff.attributes.position.count) found.push({ material: solid, shape: stiff });
            if (lettered.attributes.position.count) found.push({ material: placards.material as T.Material, shape: lettered });
          };
          if (kind === "hydrants") piece((kit) => make.hydrant(kit));
          else if (kind === "post") piece((kit) => make.mailbox(kit));
          else if (kind === "buses") piece((kit, plates) => busPlate(kit, plates, plan.calls.get(row as Outfit["buses"][number]) ?? [], row[2]));
          else if (kind === "shelters") piece((kit, plates) => busShelter(kit, plates, row, []));
          else if (kind === "racks") {
            piece((kit) => make.rack(kit));
            piece((kit) => parked(kit, row, snow.value > 0.5));
          } else
            piece((kit, plates) => {
              if (post) hangNames(kit, plates, post, true);
              if (sign) hangSigns(kit, plates, sign);
              if (board) parkBoard(kit.stand(x, ground(x, z) + sidewalkRise, z, board[2]), plates, board[2], board[3]);
            });
          return found;
        },
        show(on) {
          for (const key of keys) if (on) gone.delete(key);
          else gone.add(key);
          centre[0] = Infinity;
        },
      };
    },
    /** One piece of each material that breaks. */
    samples(): Part[] {
      const plates = new Placards(faces.list);
      plates.plate([0, 0, 0], 0, "stop");
      return [
        { material: solid, shape: new Kit().box([0, 0, 0], [1, 1, 1]).geometry() },
        { material: placards.material as T.Material, shape: plates.geometry() },
      ];
    },
    /** Whether something was knocked over at this very place. */
    gone: (x: number, z: number) =>
      felled.size > 0 &&
      [...felled].some((row) => Array.isArray(row) && row[0] === x && row[1] === z),
    dispose() {
      faces.map.dispose();
    },
  });
}
