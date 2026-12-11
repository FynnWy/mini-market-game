import { MathUtils, OrthographicCamera, Vector3 } from 'three';
import type { Point } from './fixture';

const eye = new Vector3(9.2, 18.3, 17.2);
export const cameraYaw = Math.atan2(eye.x, eye.z);
const overviewTarget = new Vector3(0, 0, 1.32);
const playWidth = 7.7;
const overviewWidth = 13.65;

/** Both framings use the same world axes so movement and picking agree during a switch. */
export class MarketCamera extends OrthographicCamera {
  overview = false;
  private readonly center = new Vector3();
  private readonly destination = new Vector3();
  private span = playWidth;
  private aspect = 1;
  private ready = false;

  constructor(private readonly reduced: boolean) {
    super(-1, 1, 1, -1, 0.1, 85);
  }

  resize(width: number, height: number) {
    this.aspect = Math.max(0.01, width / Math.max(1, height));
    this.projectArea();
  }

  follow(player: Point, dt: number) {
    if (this.overview) this.destination.copy(overviewTarget);
    else
      this.destination.set(
        MathUtils.clamp(player.x - 0.2, -2.8, 2.8),
        0.35,
        MathUtils.clamp(player.z - 0.85, -2.35, 2.75),
      );
    const t = !this.ready || this.reduced ? 1 : 1 - Math.exp(-dt * 9);
    this.ready = true;
    this.center.lerp(this.destination, t);
    this.span = MathUtils.lerp(this.span, this.overview ? overviewWidth : playWidth, t);
    this.position.copy(this.center).add(eye);
    this.lookAt(this.center);
    this.projectArea();
    this.updateMatrixWorld();
  }

  snap(player: Point) {
    this.ready = false;
    this.follow(player, 0);
  }

  private projectArea() {
    const halfHeight = Math.min(24, Math.max(4.05, this.span / this.aspect / 2));
    this.top = halfHeight;
    this.bottom = -halfHeight;
    this.right = halfHeight * this.aspect;
    this.left = -this.right;
    this.updateProjectionMatrix();
  }
}
