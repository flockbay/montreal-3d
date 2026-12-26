import * as T from "three";
import { Skyline, slack as margin } from "./skyline.ts";

const up = new T.Vector3(0, 1, 0);

/**
 * What the camera sees, with a margin all around, so that lists sorted by it
 * stay right through small movements. `turn` changes with every new look.
 */
export class Sight {
  turn = 0;
  /** The look that was there in the last frame, for lists that are sorted in the frame after. */
  before = 0;
  /** Whether the camera jumped past the margin, so that nothing sorted earlier holds. */
  abrupt = true;
  /** The middle of the margin, which lies ahead of a camera on its way. */
  readonly eye = new T.Vector3(Infinity, 0, 0);
  /** The buildings that hide what stands behind them from someone in the street. */
  readonly skyline = new Skyline();
  private readonly way = new T.Vector3();
  private readonly ahead = new T.Vector3();
  private readonly wide = new T.PerspectiveCamera();
  private readonly frustum = new T.Frustum();
  private readonly matrix = new T.Matrix4();
  private readonly ball = new T.Sphere();
  // Where the camera was in the last frame, and where it looked.
  private readonly stood = new T.Vector3(Infinity, 0, 0);
  private readonly faced = new T.Vector3();
  private readonly step = new T.Vector3();
  private readonly next = new T.Vector3();
  private readonly twist = new T.Quaternion();
  /** How far the camera may move before anything has to be looked at again. */
  slack = 0;
  private known = -1;

  /** Says whether the camera left the margin. `hiding` tells whether houses may hide things. */
  update(camera: T.PerspectiveCamera, hiding = false) {
    const way = camera.getWorldDirection(this.ahead);
    const { wide, skyline } = this;
    const known = hiding ? skyline.version : -1;
    const step = this.step.copy(camera.position).sub(this.stood),
      swing = this.faced.x * way.z - this.faced.z * way.x;
    this.stood.copy(camera.position);
    this.faced.copy(way);
    this.before = this.turn;
    // Lists sorted a frame later still hold there.
    const pace = step.length(),
      ahead = this.next.copy(camera.position);
    if (pace < this.slack) ahead.add(step);
    const yaw = Math.atan2(this.way.x * way.z - this.way.z * way.x, this.way.x * way.x + this.way.z * way.z);
    if (
      this.eye.distanceTo(camera.position) < this.slack &&
      this.eye.distanceTo(ahead) < this.slack &&
      way.dot(this.way) > Math.cos(0.07) &&
      Math.abs(yaw + swing) < 0.09 &&
      Math.abs(wide.userData.fov - camera.fov) < 1 &&
      wide.userData.aspect === camera.aspect &&
      this.known === known
    )
      return false;
    this.abrupt =
      this.eye.distanceTo(camera.position) > this.slack ||
      way.dot(this.way) < Math.cos(0.075) ||
      wide.userData.aspect !== camera.aspect ||
      Math.abs(wide.userData.fov - camera.fov) > 4;
    this.known = known;
    // A walker steps two metres, a flight over the city far more.
    this.slack = hiding ? margin : T.MathUtils.clamp(camera.position.y * 0.06, 2, 60);
    // One on its way soon stands on the other side of the middle. One set down elsewhere does not.
    const going = pace > 0.02 && pace < this.slack;
    this.eye.copy(camera.position);
    if (going) this.eye.addScaledVector(step, (0.85 * this.slack) / pace);
    const lead = Math.abs(swing) > 0.002 && Math.abs(swing) < 0.2 ? -Math.sign(swing) * 0.05 : 0;
    this.twist.setFromAxisAngle(up, lead);
    this.way.copy(way).applyQuaternion(this.twist);
    wide.userData.fov = camera.fov;
    wide.userData.aspect = camera.aspect;
    const high = Math.tan(T.MathUtils.degToRad(camera.fov / 2)),
      side = high * camera.aspect;
    const wider = (t: number) => Math.tan(Math.min(1.5, Math.atan(t) + 0.1));
    wide.fov = T.MathUtils.radToDeg(2 * Math.atan(wider(high)));
    wide.aspect = wider(side) / wider(high);
    wide.near = 0.01;
    wide.far = 1e5;
    wide.updateProjectionMatrix();
    wide.position.copy(this.eye);
    wide.quaternion.copy(camera.quaternion).premultiply(this.twist);
    wide.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(
      this.matrix.multiplyMatrices(
        wide.projectionMatrix,
        wide.matrixWorldInverse,
      ),
    );
    if (hiding) {
      const { x, y, z } = this.eye;
      skyline.look(x, y, z, Math.atan2(this.way.z, this.way.x), this.breadth(wider(side), wider(high)));
    } else skyline.on = false;
    this.turn++;
    if (this.abrupt) this.before = this.turn;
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

  /** Whether any of a box may come into view before the next look, even behind a building. */
  reaches({ min, max }: T.Box3) {
    return this.frustum.planes.every(
      ({ normal: { x, y, z }, constant }) =>
        x * (x > 0 ? max.x : min.x) + y * (y > 0 ? max.y : min.y) + z * (z > 0 ? max.z : min.z) + constant >= -this.slack,
    );
  }

  sees(x: number, y: number, z: number, radius: number) {
    this.ball.center.set(x, y, z);
    this.ball.radius = radius + this.slack;
    return this.frustum.intersectsSphere(this.ball) && !this.skyline.hides(x, y, z, radius);
  }
}
