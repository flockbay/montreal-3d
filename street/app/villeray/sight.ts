import * as T from "three";
import { Skyline, slack as step } from "./skyline.ts";

/**
 * What the camera sees, with a margin all around, so that lists sorted by it
 * stay right through small movements. `turn` changes with every new look.
 */
export class Sight {
  turn = 0;
  readonly eye = new T.Vector3(Infinity, 0, 0);
  /** The buildings that hide what stands behind them from someone in the street. */
  readonly skyline = new Skyline();
  private readonly way = new T.Vector3();
  private readonly ahead = new T.Vector3();
  private readonly wide = new T.PerspectiveCamera();
  private readonly frustum = new T.Frustum();
  private readonly matrix = new T.Matrix4();
  private readonly ball = new T.Sphere();
  /** How far the camera may move before anything has to be looked at again. */
  slack = 0;
  private known = -1;

  /** Says whether the camera left the margin. `hiding` tells whether houses may hide things. */
  update(camera: T.PerspectiveCamera, hiding = false) {
    const way = camera.getWorldDirection(this.ahead);
    const { wide, skyline } = this;
    const known = hiding ? skyline.version : -1;
    if (
      this.eye.distanceTo(camera.position) < this.slack &&
      way.dot(this.way) > Math.cos(0.07) &&
      Math.abs(wide.userData.fov - camera.fov) < 1 &&
      wide.userData.aspect === camera.aspect &&
      this.known === known
    )
      return false;
    this.known = known;
    this.eye.copy(camera.position);
    this.way.copy(way);
    // A walker steps two metres, a flight over the city far more.
    this.slack = hiding ? step : T.MathUtils.clamp(camera.position.y * 0.06, 2, 60);
    wide.userData.fov = camera.fov;
    wide.userData.aspect = camera.aspect;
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
    if (hiding) {
      const { x, y, z } = this.eye;
      skyline.look(x, y, z, Math.atan2(way.z, way.x), this.breadth(wider(side), wider(up)));
    } else skyline.on = false;
    this.turn++;
    return true;
  }

  /** How far to each side the picture reaches, as directions on the ground. */
  private breadth(side: number, up: number) {
    const { y } = this.way,
      flat = Math.hypot(this.way.x, this.way.z);
    // The corner that lies furthest up or down spreads over the widest angle.
    const ahead = flat - Math.abs(y) * up;
    return ahead > 0.05 ? Math.min(Math.PI, Math.atan2(side, ahead) + 0.05) : Math.PI;
  }

  sees(x: number, y: number, z: number, radius: number) {
    this.ball.center.set(x, y, z);
    this.ball.radius = radius + this.slack;
    return this.frustum.intersectsSphere(this.ball) && !this.skyline.hides(x, y, z, radius);
  }
}
