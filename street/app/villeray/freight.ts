import * as T from "three";
import { folded, placesOf, tintsOf, type Folded } from "./folded.ts";
import { trimmed } from "./lean.ts";
import { cutMesh, cutOf, type Cut } from "./pieces.ts";
import { boxOf, sphereOf } from "./uploads.ts";

type Numbers = T.TypedArray;
type Column = {
  name: string;
  array: Numbers;
  size: number;
  normalized: boolean;
  half: boolean;
  /** Whether it holds one entry for each instance instead of each corner. */
  each?: boolean;
};
type Shape = {
  columns: Column[];
  index?: Numbers;
  box: T.Box3;
  ball: T.Sphere;
  data: Record<string, unknown>;
};
type Item = {
  name: string;
  children: Item[];
  castShadow: boolean;
  receiveShadow: boolean;
  shape?: number;
  /** The name of its material. */
  look?: string;
  cut?: Cut;
  /** The places and colours of a mesh that repeats its shape. */
  rows?: Folded & { count: number; box: T.Box3; ball: T.Sphere };
  /** What the mesh says of itself. */
  note?: unknown;
};
/** Shapes and the meshes that draw them, as numbers a worker can hand over. */
export type Load = { shapes: Shape[]; root: Item };

/** Takes a group apart. Its materials travel by name. */
export function pack(root: T.Object3D): { load: Load; transfer: ArrayBuffer[] } {
  const shapes: Shape[] = [],
    known = new Map<T.BufferGeometry, number>(),
    transfer = new Set<ArrayBuffer>();
  // Small arrays are copied: several groups may share them.
  const send = <A extends Numbers>(array: A) => {
    if (array.byteLength > 4096) transfer.add(array.buffer as ArrayBuffer);
    return array;
  };
  function shapeOf(g: T.BufferGeometry) {
    let at = known.get(g);
    if (at !== undefined) return at;
    known.set(g, (at = shapes.length));
    trimmed(g);
    const { position } = g.attributes;
    const box = boxOf(position);
    shapes.push({
      columns: Object.entries(g.attributes).map(([name, a]) => ({
        name,
        array: send(a.array),
        size: a.itemSize,
        normalized: a.normalized,
        half: a instanceof T.Float16BufferAttribute,
        ...(a instanceof T.InstancedBufferAttribute ? { each: true } : {}),
      })),
      index: g.index ? send(g.index.array) : undefined,
      box,
      ball: sphereOf(position, box),
      data: g.userData,
    });
    return at;
  }
  function rowsOf(o: T.InstancedMesh) {
    if (!o.boundingSphere) o.computeBoundingSphere();
    if (!o.boundingBox) o.computeBoundingBox();
    const { places, held, tints } = folded(o.instanceMatrix.array, o.instanceColor?.array);
    return {
      count: o.count,
      places: send(places),
      held,
      tints: tints && { all: send(tints.all), which: send(tints.which) },
      box: o.boundingBox!,
      ball: o.boundingSphere!,
    };
  }
  function item(o: T.Object3D): Item {
    const plain = {
      name: o.name,
      children: o.children.map(item),
      castShadow: o.castShadow,
      receiveShadow: o.receiveShadow,
      note: o.userData.note,
    };
    if (!(o instanceof T.Mesh)) return plain;
    return {
      ...plain,
      shape: shapeOf(o.geometry),
      look: (o.material as T.Material).name,
      cut: cutOf(o),
      ...(o instanceof T.InstancedMesh ? { rows: rowsOf(o) } : {}),
    };
  }
  return { load: { shapes, root: item(root) }, transfer: [...transfer] };
}

const named = (name: string) => Object.assign(new T.Material(), { name });
/** Puts a group together again, with materials found by their name. */
export function unpack(
  { shapes, root }: Load,
  looks: Record<string, T.Material> = {},
) {
  const made = shapes.map(({ columns, index, box, ball, data }) => {
    const g = new T.BufferGeometry();
    for (const { name, array, size, normalized, half, each } of columns)
      g.setAttribute(
        name,
        each
          ? new T.InstancedBufferAttribute(array, size, normalized)
          : half
            ? new T.Float16BufferAttribute(array as Uint16Array, size)
            : new T.BufferAttribute(array, size, normalized),
      );
    if (index) g.setIndex(new T.BufferAttribute(index, 1));
    g.boundingBox = new T.Box3().copy(box);
    g.boundingSphere = new T.Sphere().copy(ball);
    g.userData = data;
    return g;
  });
  function repeated(
    shape: T.BufferGeometry,
    look: T.Material,
    { count, box, ball, ...rows }: NonNullable<Item["rows"]>,
  ) {
    const mesh = new T.InstancedMesh(shape, look, 0);
    mesh.instanceMatrix = placesOf(rows);
    if (rows.tints) mesh.instanceColor = tintsOf(rows.tints);
    mesh.count = count;
    mesh.boundingBox = new T.Box3().copy(box);
    mesh.boundingSphere = new T.Sphere().copy(ball);
    return mesh;
  }
  function place(item: Item): T.Object3D {
    let o: T.Object3D;
    if (item.shape === undefined) o = new T.Group();
    else {
      const shape = made[item.shape],
        look = (looks[item.look!] ??= named(item.look!));
      if (item.rows) o = repeated(shape, look, item.rows);
      else
        o = item.cut ? cutMesh(shape, look, item.cut) : new T.Mesh(shape, look);
    }
    if (item.note) o.userData.note = item.note;
    o.name = item.name;
    o.castShadow = item.castShadow;
    o.receiveShadow = item.receiveShadow;
    if (item.children.length) o.add(...item.children.map(place));
    return o;
  }
  return place(root) as T.Group;
}
