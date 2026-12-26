import * as T from "three";
import { unseen } from "./screened.ts";
import { countsDown, cutBy, facing } from "./depths.ts";
import { unsent } from "./uploads.ts";

/** The world as a level sheet of water shows it, drawn from below the surface. */
export function mirror(phone: boolean) {
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    samples: 4,
  });
  const eye = new T.PerspectiveCamera();
  const size = new T.Vector2(),
    normal = new T.Vector3(0, 1, 0),
    plane = new T.Plane(),
    ahead = new T.Vector3(),
    up = new T.Vector3();
  const view = { value: new T.Matrix4() };
  const frustum = new T.Frustum(),
    sorted = new T.Matrix4();
  /** Hides what the graphics chip has not got yet, beyond so many bytes. Gives what it hid. */
  function withhold(world: T.Scene, most: number) {
    const late: T.Mesh[] = [];
    let bytes = 0;
    frustum.setFromProjectionMatrix(sorted);
    world.traverseVisible((o) => {
      if (!(o instanceof T.Mesh)) return;
      const more = unsent(o);
      if (!more || (o.frustumCulled && !frustum.intersectsObject(o))) return;
      if (bytes && bytes + more > most) late.push(o);
      else bytes += more;
    });
    for (const o of late) o.visible = false;
    return late;
  }
  let drawn = false;
  return {
    map: { value: target.texture },
    view,
    /**
     * Draws the reflection for this camera, leaving out what `hidden` lists. The first one shows
     * much that no picture showed before. With a limit, only so many bytes of that go to the
     * graphics chip in one frame, and the rest waits. Says whether everything is there.
     */
    draw(
      render: T.WebGLRenderer,
      world: T.Scene,
      camera: T.PerspectiveCamera,
      level: number,
      hidden: T.Object3D[],
      most = Infinity,
    ) {
      render.getDrawingBufferSize(size);
      const scale = Math.min(phone ? 0.4 : 0.6, 1100 / Math.max(size.x, size.y));
      const w = Math.ceil(size.x * scale),
        h = Math.ceil(size.y * scale);
      if (target.width !== w || target.height !== h) target.setSize(w, h);
      camera.updateMatrixWorld();
      eye.position.copy(camera.position);
      eye.position.y = 2 * level - eye.position.y;
      camera.getWorldDirection(ahead);
      ahead.y *= -1;
      up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      up.y *= -1;
      eye.up.copy(up);
      eye.lookAt(ahead.add(eye.position));
      eye.fov = Math.min(120, camera.fov * 1.12);
      eye.aspect = camera.aspect;
      const down = countsDown(render);
      facing(eye, down);
      eye.near = camera.near;
      eye.far = 1500;
      eye.updateProjectionMatrix();
      eye.updateMatrixWorld();
      view.value.multiplyMatrices(
        eye.projectionMatrix,
        eye.matrixWorldInverse,
      );
      // The near plane tilts onto the water, so nothing below it shows.
      plane
        .setFromNormalAndCoplanarPoint(normal, up.set(0, level, 0))
        .applyMatrix4(eye.matrixWorldInverse);
      cutBy(eye.projectionMatrix, plane, down);
      const shown = hidden.filter((o) => o.visible);
      for (const o of shown) o.visible = false;
      // The renderer sorts out what is in view by the tilted plane.
      sorted.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
      const late = most < Infinity ? withhold(world, most) : [];
      const shadows = render.shadowMap.needsUpdate,
        before = render.getRenderTarget();
      render.shadowMap.needsUpdate = false;
      render.setRenderTarget(target);
      // A mirror shows what lies above the top of the picture too. Drawing shadows takes this layer away.
      eye.layers.enable(unseen);
      render.render(world, eye);
      render.setRenderTarget(before);
      render.shadowMap.needsUpdate = shadows;
      for (const o of [...shown, ...late]) o.visible = true;
      drawn = true;
      return !late.length;
    },
    get drawn() {
      return drawn;
    },
    dispose() {
      target.dispose();
    },
  };
}
