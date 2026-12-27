import * as T from "three";

const [across, high] = [448, 64];
/** The part with the number, which is all that a bus shows behind. */
const figures = 124;
/**
 * Metres from the middle of a bus: how far ahead, up and to the right a sign is and how wide. Then which
 * way it looks, and how much of the words it shows.
 */
const places = [
  { ahead: 5.85, up: 2.59, right: 0, wide: 1.62, turn: Math.PI / 2, back: 0.15, part: 1 },
  { ahead: -6.12, up: 2.02, right: 0.12, wide: 0.56, turn: -Math.PI / 2, back: 0, part: figures / across },
  { ahead: 3.5, up: 2.2, right: 1.3, wide: 0.95, turn: 0, back: 0, part: 1 },
];
const amber = "#ffa21a";

/** Where a bus is, as the store of the cars has it, and what its signs say. */
export type Shown = { row: ArrayLike<number>; number: string; name: string };

/** Writes a line in amber dots. */
function write(ink: CanvasRenderingContext2D, number: string, name: string) {
  ink.fillStyle = "#050505";
  ink.fillRect(0, 0, across, high);
  ink.fillStyle = amber;
  ink.textBaseline = "middle";
  const middle = high * 0.54;
  ink.textAlign = "center";
  ink.font = `700 ${high * 0.94}px Arial, sans-serif`;
  ink.fillText(number, figures / 2, middle);
  ink.textAlign = "left";
  ink.font = `700 ${high * 0.6}px Arial, sans-serif`;
  const room = across - figures - 20,
    own = ink.measureText(name).width,
    fit = Math.min(1, room / own);
  ink.save();
  ink.translate(figures + 6 + (room - own * fit) / 2, middle);
  ink.scale(fit, Math.max(fit, 0.75));
  ink.fillText(name, 0, 0);
  ink.restore();
  ink.fillStyle = "rgba(0,0,0,.35)";
  for (let x = 0; x < across; x += 4) ink.fillRect(x, 0, 1, high);
  for (let y = 0; y < high; y += 4) ink.fillRect(0, y, across, 1);
}

/** The signs of the buses near the viewer, each with the line that the bus serves. */
export function busSigns(limit: number) {
  const group = new T.Group();
  group.name = "bus signs";
  const shapes = places.map(({ wide, part }) => {
    const shape = new T.PlaneGeometry(wide, (wide * high) / across / part);
    const uv = shape.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * part);
    return shape;
  });
  const kept = Array.from({ length: limit }, () => {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [across, high];
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const material = new T.MeshBasicMaterial({ map, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    material.color.setScalar(2);
    const bus = new T.Group();
    for (const [i, { ahead, up, right, turn, back }] of places.entries()) {
      const sign = new T.Mesh(shapes[i], material);
      sign.position.set(ahead, up, right);
      sign.rotation.set(-back, turn, 0, "YXZ");
      bus.add(sign);
    }
    bus.rotation.order = "YZX";
    bus.visible = false;
    group.add(bus);
    return { bus, map, material, ink: canvas.getContext("2d")!, says: "", used: 0 };
  });
  let round = 0;
  return Object.assign(group, {
    /** Shows the signs of these buses, the nearest first. */
    show(buses: readonly Shown[]) {
      round++;
      for (const { row, number, name } of buses.slice(0, limit)) {
        const says = `${number} ${name}`,
          free = kept.filter(({ used }) => used < round);
        // One that says it already, or the one that was not needed for the longest time.
        const own = free.find((one) => one.says === says) ?? free.reduce((a, b) => (b.used < a.used ? b : a));
        if (own.says !== says) {
          write(own.ink, number, name);
          own.says = says;
          own.map.needsUpdate = true;
        }
        own.used = round;
        own.bus.position.set(row[0], row[1], row[2]);
        own.bus.rotation.set(Math.atan(row[7]), row[3], Math.atan(row[6]));
        // The scene leaves what stands still alone.
        own.bus.updateMatrixWorld();
      }
      for (const { bus, used } of kept) bus.visible = used === round;
    },
    dispose() {
      for (const shape of shapes) shape.dispose();
      for (const { map, material } of kept) {
        map.dispose();
        material.dispose();
      }
    },
  });
}
