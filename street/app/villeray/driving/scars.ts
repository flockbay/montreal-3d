import * as T from "three";

const side = 64;
/** Chipped brick in the middle, dust around it and dark scratches across, as shares of red, green, blue and cover. */
function picture() {
  const data = new Uint8Array(side * side * 4);
  const grit = (x: number, y: number) => {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const smooth = (x: number, y: number) => {
    const [i, j] = [Math.floor(x), Math.floor(y)],
      [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t));
    const mix = (a: number, b: number, t: number) => a + (b - a) * t;
    return mix(mix(grit(i, j), grit(i + 1, j), u), mix(grit(i, j + 1), grit(i + 1, j + 1), u), v);
  };
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const [x, y] = [(i + 0.5) / side - 0.5, (j + 0.5) / side - 0.5].map((v) => v * 2);
      const away = Math.hypot(x, y * 1.05) + (smooth(i / 7, j / 7) - 0.5) * 0.75,
        // Bricks come off one by one, so the bare place has their steps.
        chip = Math.hypot(Math.round(x * 5 + (Math.round(y * 8) % 2) * 0.5) / 5, Math.round(y * 8) / 8) + (grit(Math.round(x * 5) + 9, Math.round(y * 8)) - 0.5) * 0.5;
      const bare = chip < 0.4,
        scratch = Math.abs(((y * 9 + smooth(i / 20, j) * 0.6) % 1) - 0.5) < 0.08 && smooth(i / 9, j / 2 + 40) > 0.55;
      const n = 0.75 + 0.4 * smooth(i / 2, j / 2 + 90);
      const [r, g, b, cover] = scratch && away < 0.85 ? [38, 36, 35, 0.6]
        : bare ? [136 * n, 84 * n, 62 * n, 0.92]
        : [196 * n, 184 * n, 168 * n, 0.62 * Math.max(0, Math.min(1, (1 - away) * 1.8))];
      data.set([r, g, b, cover * 255].map((v) => Math.min(255, v)), (j * side + i) * 4);
    }
  const map = new T.DataTexture(data, side, side);
  map.colorSpace = T.SRGBColorSpace;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

/** What a car leaves on a house that it ran into. The oldest makes room for the next. */
export function scars(phone: boolean) {
  const most = phone ? 24 : 60;
  const material = new T.MeshLambertMaterial({
    map: picture(),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(1, 1), material, most);
  mesh.count = 0;
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.name = "scars";
  let next = 0;
  const place = new T.Matrix4(),
    turn = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0);
  return Object.assign(mesh, {
    /** Marks a wall at a place, as far around as the blow was hard. `out` points away from the wall. */
    leave(at: readonly [x: number, y: number, z: number], out: readonly [x: number, z: number], hard: number, luck: () => number = Math.random) {
      const size = Math.min(2.4, 0.9 + hard * 0.09);
      turn.setFromAxisAngle(up, Math.atan2(out[0], out[1]));
      place.compose(new T.Vector3(...at), turn, new T.Vector3(size * (0.85 + luck() * 0.3), Math.min(1.5, size * 0.75), 1));
      mesh.setMatrixAt(next, place);
      mesh.instanceMatrix.needsUpdate = true;
      next = (next + 1) % most;
      mesh.count = Math.min(most, Math.max(mesh.count, next || most));
      mesh.visible = true;
    },
    clear() {
      next = mesh.count = 0;
      mesh.visible = false;
    },
  });
}
export type Scars = ReturnType<typeof scars>;
