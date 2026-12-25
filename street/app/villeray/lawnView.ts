import * as T from "three";

const ahead = new T.Vector3(),
  corner = new T.Vector3();

/** The part of the lawn within `far` metres that a camera can see: from x and z to x and z. */
export function lawnSeen(camera: T.Camera, far: number): [number, number, number, number] {
  const { x, z } = camera.position;
  camera.getWorldDirection(ahead);
  const heading = Math.atan2(ahead.z, ahead.x);
  let half = 0;
  for (const u of [-1, 1])
    for (const v of [-1, 1]) {
      corner.set(u, v, 0.5).unproject(camera).sub(camera.position);
      const off = Math.atan2(corner.z, corner.x) - heading;
      half = Math.max(half, Math.abs(Math.atan2(Math.sin(off), Math.cos(off))));
    }
  // Looking down over the own feet shows the lawn all around.
  if (half > 1.5) return [x - far, z - far, x + far, z + far];
  const box: [number, number, number, number] = [x, z, x, z];
  const reach = (angle: number) => {
    const u = x + far * Math.cos(angle),
      v = z + far * Math.sin(angle);
    box[0] = Math.min(box[0], u);
    box[1] = Math.min(box[1], v);
    box[2] = Math.max(box[2], u);
    box[3] = Math.max(box[3], v);
  };
  reach(heading - half);
  reach(heading + half);
  // Where the arc between them reaches furthest along an axis.
  for (let k = Math.ceil((heading - half) / (Math.PI / 2)); (k * Math.PI) / 2 < heading + half; k++)
    reach((k * Math.PI) / 2);
  return box;
}
