import * as T from "three";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { bikeColors, type Plate, type Pole, type Route } from "./curb";
import {
  drawSign,
  plateDesign,
  plateHeight,
  plateUnits,
  plateWidth,
  tallestPlate,
} from "./parkingSigns";
import type { Chore } from "./chores.ts";
import { easel } from "./pictures.ts";
import { beaded } from "./weathered.ts";
type Elevation = (x: number, z: number) => number;

export function network(routes: Route[], elevation: Elevation) {
  const vertices: number[] = [],
    colors: number[] = [];
  for (const r of routes) {
    const path = r.displayPoints ?? r.points;
    const c = new T.Color(bikeColors[r.kind]);
    for (let j = 1; j < path.length; j++) {
      const [x, z] = path[j - 1],
        [u, v] = path[j];
      const n = Math.max(1, Math.ceil(Math.hypot(u - x, v - z) / 4));
      for (let k = 0; k < n; k++)
        for (const t of [k / n, (k + 1) / n]) {
          const a = x + t * (u - x),
            b = z + t * (v - z);
          vertices.push(a, elevation(a, b) + 0.16, b);
          colors.push(c.r, c.g, c.b);
        }
    }
  }
  const geometry = new LineSegmentsGeometry();
  geometry.setPositions(vertices);
  geometry.setColors(colors);
  const material = new LineMaterial({
    linewidth: 4,
    vertexColors: true,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    opacity: 0.95,
  });
  const net = new LineSegments2(geometry, material);
  net.renderOrder = 5;
  return net;
}
/** The faces of the parking signs around the viewer, which only ever grow, and what the signs are made of. */
export function signSheet() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 0;
  const texture = new T.CanvasTexture(canvas),
    paint = easel(texture);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  return {
    texture,
    paint,
    /** How large the picture is, which only ever grows. */
    size: [0, 0],
    looks: {
      board: new T.MeshStandardMaterial({ color: "#a4aeb3", roughness: 0.66 }),
      post: new T.MeshStandardMaterial({ color: "#90999c" }),
      face: beaded(new T.MeshLambertMaterial({ map: texture, alphaTest: 0.5 })),
    },
  };
}
export type SignSheet = ReturnType<typeof signSheet>;

/** The parking signs around a place, a few poles at a time. */
export function* signs(
  sheet: SignSheet,
  poles: Pole[],
  elevation: Elevation,
  x: number,
  z: number,
): Chore<T.Group> {
  const near = poles.filter((p) => Math.hypot(p.x - x, p.z - z) < 96);
  const group = new T.Group();
  const total = near.reduce((n, p) => n + p.signs.length, 0);
  if (!total) return group;
  const board = new T.InstancedMesh(
    new T.BoxGeometry(plateWidth - 0.03, 1, 0.006),
    sheet.looks.board,
    total,
  );
  const posts = new T.InstancedMesh(
    new T.CylinderGeometry(0.034, 0.04, 1, 7),
    sheet.looks.post,
    near.length,
  );
  board.castShadow = posts.castShadow = true;
  board.userData.poles = [];
  posts.userData.poles = near;
  const cell = (tallestPlate / plateWidth) * plateUnits;
  const gap = 0.02;
  const face = (s: Plate) => [s.text, s.arrow, s.sector].join("|");
  const keys = [...new Set(near.flatMap((p) => p.signs.map(face)))];
  const cols = Math.ceil(Math.sqrt((keys.length * cell) / plateUnits)),
    rows = Math.ceil(keys.length / cols);
  const ratio = Math.min(1, 4096 / (cols * plateUnits), 4096 / (rows * cell));
  const cw = Math.floor(plateUnits * ratio),
    ch = Math.floor(cell * ratio);
  const room = (used: number, now: number) => Math.max(now, 256 * Math.ceil(used / 256));
  sheet.size = [room(cw * cols, sheet.size[0]), room(ch * rows, sheet.size[1])];
  const atlas = sheet.paint.begin(sheet.size[0], sheet.size[1]);
  const ctx = atlas.getContext("2d")!;
  const coords: number[] = [],
    uvs: number[] = [],
    owners: Pole[] = [];
  const matrix = new T.Matrix4();
  let i = 0;
  for (const [index, p] of near.entries()) {
    const ground = elevation(p.x, p.z),
      [dx, dz] = p.normal,
      angle = Math.atan2(dx, dz);
    const heights = p.signs.map((s) => plateHeight(plateDesign(s.text)));
    const stack = heights.reduce((sum, h) => sum + h + gap, 0);
    const top = Math.max(2.75, 1.9 + stack);
    let hung = 0.03;
    posts.setMatrixAt(
      index,
      matrix.makeScale(1, top, 1).setPosition(p.x, ground + top / 2, p.z),
    );
    p.signs.forEach((s, j) => {
      const h = heights[j];
      const y = ground + top - hung - h / 2;
      hung += h + gap;
      const a = p.x + dx * 0.047,
        b = p.z + dz * 0.047;
      // Set in from the edge so the plate's rounded corners stay clear.
      matrix.makeRotationY(angle).scale(new T.Vector3(1, h - 0.03, 1));
      board.setMatrixAt(i++, matrix.setPosition(a, y, b));
      board.userData.poles.push(p);
      const slot = keys.indexOf(face(s)),
        col = slot % cols,
        row = Math.floor(slot / cols);
      ctx.setTransform(cw / plateUnits, 0, 0, ch / cell, col * cw, row * ch);
      drawSign(ctx, s);
      for (const [u, v] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
        [1, 1],
        [0, 1],
      ]) {
        const shift = (u - 0.5) * plateWidth;
        coords.push(
          a + dz * shift + dx * 0.006,
          y + (v - 0.5) * h,
          b - dx * shift + dz * 0.006,
        );
        uvs.push(
          ((col + u) * cw) / atlas.width,
          1 - ((row + ((1 - v) * h) / tallestPlate) * ch) / atlas.height,
        );
      }
      owners.push(p, p);
    });
    yield;
  }
  sheet.paint.hang();
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(coords, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  const faces = new T.Mesh(geo, sheet.looks.face);
  faces.userData.poles = owners;
  group.add(board, posts, faces);
  return group;
}
export function pickPole(
  ray: T.Raycaster,
  group: T.Group,
  camera: T.PerspectiveCamera,
  width: number,
  height: number,
  limit: number,
): Pole | undefined {
  const hit = ray.intersectObject(group)[0];
  if (hit && hit.distance < limit)
    return hit.object.userData.poles[hit.instanceId ?? hit.faceIndex!];
  const board = group.children[0];
  if (!(board instanceof T.InstancedMesh)) return;
  const projected = new T.Vector3(),
    m = new T.Matrix4();
  const click = ray.ray.at(1, new T.Vector3()).project(camera);
  let winner: Pole | undefined,
    best = 15;
  for (let i = 0; i < board.count; i++) {
    board.getMatrixAt(i, m);
    projected.setFromMatrixPosition(m);
    if (projected.distanceTo(camera.position) > limit) continue;
    projected.project(camera);
    if (projected.z > 1 || projected.z < 0) continue;
    const d =
      Math.hypot(
        (projected.x - click.x) * width,
        (projected.y - click.y) * height,
      ) / 2;
    if (d < best) {
      best = d;
      winner = board.userData.poles[i];
    }
  }
  return winner;
}
