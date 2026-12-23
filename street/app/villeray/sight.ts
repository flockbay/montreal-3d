import * as T from "three";

/**
 * What the camera sees, with a margin all around, so that lists sorted by it
 * stay right through small movements. `turn` changes with every new look.
 */
export class Sight {
  turn = 0;
  readonly eye = new T.Vector3(Infinity, 0, 0);
  private readonly way = new T.Vector3();
  private readonly wide = new T.PerspectiveCamera();
  private readonly frustum = new T.Frustum();
  private readonly matrix = new T.Matrix4();
  private readonly ball = new T.Sphere();
  private slack = 0;

  /** Says whether the camera left the margin. */
  update(camera: T.PerspectiveCamera) {
    const way = camera.getWorldDirection(new T.Vector3());
    const { wide } = this;
    if (
      this.eye.distanceTo(camera.position) < this.slack &&
      way.dot(this.way) > Math.cos(0.07) &&
      Math.abs(wide.userData.fov - camera.fov) < 1 &&
      wide.userData.aspect === camera.aspect
    )
      return false;
    this.eye.copy(camera.position);
    this.way.copy(way);
    // A walker steps two metres, a flight over the city far more.
    this.slack = T.MathUtils.clamp(camera.position.y * 0.06, 2, 60);
    wide.userData = { fov: camera.fov, aspect: camera.aspect };
    const up = Math.tan(T.MathUtils.degToRad(camera.fov / 2)),
      side = up * camera.aspect;
    const wider = (t: number) => Math.tan(Math.min(1.5, Math.atan(t) + 0.1));
    wide.fov = T.MathUtils.radToDeg(2 * Math.atan(wider(up)));
    wide.aspect = wider(side) / wider(up);
    wide.near = 0.01;
    wide.far = 1e5;
    wide.updateProjectionMatrix();
    this.frustum.setFromProjectionMatrix(
      this.matrix.multiplyMatrices(
        wide.projectionMatrix,
        camera.matrixWorldInverse,
      ),
    );
    this.turn++;
    return true;
  }

  sees(x: number, y: number, z: number, radius: number) {
    this.ball.center.set(x, y, z);
    this.ball.radius = radius + this.slack;
    return this.frustum.intersectsSphere(this.ball);
  }
}
