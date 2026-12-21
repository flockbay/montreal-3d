import * as T from "three";

export function skyDome(horizon: T.Color, sun: T.Vector3) {
  const geometry = new T.SphereGeometry(720, 64, 42);
  const position = geometry.attributes.position;
  const colors = new T.BufferAttribute(new Float32Array(3 * position.count), 3);
  function illuminate(blue: string) {
    const direction = sun.clone().normalize(),
      v = new T.Vector3();
    const zenith = new T.Color(blue),
      glare = new T.Color("#fff4dc");
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).normalize();
      const h = Math.max(0, v.y);
      const fade = 1 - (1 - h) ** 2.4;
      const light = Math.max(0, v.dot(direction));
      const color = horizon
        .clone()
        .lerp(zenith, fade)
        .lerp(glare, fade * (0.38 * light ** 6 + 0.6 * light ** 150));
      colors.setXYZ(i, color.r, color.g, color.b);
    }
    colors.needsUpdate = true;
  }
  illuminate("#548fc2");
  geometry.setAttribute("color", colors);
  const dome = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      vertexColors: true,
      side: T.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  dome.renderOrder = 100;
  return Object.assign(dome, { illuminate });
}
