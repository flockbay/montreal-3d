import { MathUtils, PerspectiveCamera, Spherical, Vector3 } from "three";
import type { Point } from "./geo";

export function groundPoint(
  camera: PerspectiveCamera,
  target: Vector3,
  [x, y]: Point,
) {
  const ray = new Vector3(x, y, 0.5)
    .unproject(camera)
    .sub(camera.position)
    .normalize();
  // Near the horizon an unconstrained ray can pan past the whole district.
  const distance = Math.min(
    camera.position.distanceTo(target) * 3,
    (camera.position.y - target.y) / Math.max(0.001, -ray.y),
  );
  return ray.multiplyScalar(distance).add(camera.position);
}
export function transformMap(
  camera: PerspectiveCamera,
  target: Vector3,
  from: Point,
  to: Point,
  scale: number,
  spin: number,
  tilt: number,
) {
  const p = groundPoint(camera, target, from);
  const s = new Spherical().setFromVector3(camera.position.clone().sub(target));
  s.theta += spin;
  s.phi = MathUtils.clamp(s.phi + tilt, 0.001, 1.5);
  s.radius = MathUtils.clamp(s.radius * scale, 4, 12500);
  camera.position.setFromSpherical(s).add(target);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const shift = p.sub(groundPoint(camera, target, to));
  shift.y = 0;
  target.add(shift);
  camera.position.add(shift);
  camera.updateMatrixWorld();
}
export function zoomScale(delta: number, mode: number) {
  return Math.exp(
    MathUtils.clamp(
      delta * (mode === 1 ? 0.062 : mode === 2 ? 0.7 : 0.0035),
      -0.69,
      0.69,
    ),
  );
}

export function gestures(
  canvas: HTMLCanvasElement,
  camera: PerspectiveCamera,
  target: Vector3,
  enabled: () => boolean,
  update: () => void,
  signal: AbortSignal,
) {
  const points = new Map<number, Point>();
  const options = { signal };
  const ndc = ([x, y]: Point): Point => [
    (x * 2) / canvas.clientWidth - 1,
    1 - (y * 2) / canvas.clientHeight,
  ];
  const center: Point = [0, 0];
  let wheel = 0,
    anchor = center,
    frame = 0;
  function cancel() {
    cancelAnimationFrame(frame);
    frame = 0;
    wheel = 0;
    points.clear();
  }
  function step() {
    frame = 0;
    if (!enabled()) return cancel();
    const fraction = Math.abs(wheel) < 0.003 ? wheel : wheel * 0.36;
    wheel -= fraction;
    transformMap(camera, target, anchor, anchor, Math.exp(fraction), 0, 0);
    update();
    if (wheel) frame = requestAnimationFrame(step);
  }
  function zoom(scale: number, at = center) {
    anchor = at;
    wheel = MathUtils.clamp(wheel + Math.log(scale), -2.4, 2.4);
    if (!frame) frame = requestAnimationFrame(step);
  }
  canvas.addEventListener(
    "wheel",
    (e) => {
      if (!enabled()) return;
      e.preventDefault();
      zoom(
        zoomScale(e.deltaY * (e.ctrlKey ? 3 : 1), e.deltaMode),
        ndc([e.clientX, e.clientY]),
      );
    },
    { signal, passive: false },
  );
  canvas.addEventListener("contextmenu", (e) => e.preventDefault(), options);
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (!enabled()) return;
      if (points.size === 0) cancel();
      points.set(e.pointerId, [e.clientX, e.clientY]);
      canvas.setPointerCapture(e.pointerId);
    },
    options,
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      const prev = points.get(e.pointerId);
      if (!prev || !enabled()) return;
      const p: Point = [e.clientX, e.clientY];
      points.set(e.pointerId, p);
      if (points.size === 2) {
        const other = Array.from(points.entries()).find(
          ([id]) => id !== e.pointerId,
        )![1];
        const midpoint = (a: Point) =>
          ndc([(a[0] + other[0]) / 2, (a[1] + other[1]) / 2]);
        const dist = (a: Point) =>
          Math.max(8, Math.hypot(a[0] - other[0], a[1] - other[1]));
        const angle = (a: Point) =>
          Math.atan2(a[1] - other[1], a[0] - other[0]);
        transformMap(
          camera,
          target,
          midpoint(prev),
          midpoint(p),
          dist(prev) / dist(p),
          angle(p) - angle(prev),
          0,
        );
      } else if (points.size === 1) {
        if (e.buttons === 2 || e.shiftKey || e.ctrlKey)
          transformMap(
            camera,
            target,
            center,
            center,
            1,
            (prev[0] - p[0]) * 0.006,
            (prev[1] - p[1]) * 0.005,
          );
        else transformMap(camera, target, ndc(prev), ndc(p), 1, 0, 0);
      }
      update();
    },
    options,
  );
  for (const type of [
    "pointerup",
    "pointercancel",
    "lostpointercapture",
  ] as const)
    canvas.addEventListener(type, (e) => points.delete(e.pointerId), options);
  signal.addEventListener("abort", cancel);
  return { cancel, zoom, doubleTap: (p: Point) => zoom(0.5, ndc(p)) };
}
