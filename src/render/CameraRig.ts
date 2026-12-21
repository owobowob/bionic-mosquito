import { CAMERA_ZOOM } from '../config/constants';
import { PerspectiveCamera, Vector3 } from 'three';
import { rotateLook } from '../input/FlightControls';
import { CAMERA_MODES } from './CameraModes';
import type { CameraMode } from './CameraModes';

const topOffset = new Vector3(0.52, 5.2, 1.78);
const topYaw = Math.atan2(topOffset.x, topOffset.z);
const topPitch = -Math.atan2(topOffset.y, Math.hypot(topOffset.x, topOffset.z));

export class CameraRig {
  readonly camera = new PerspectiveCamera(55, 1, 0.035, 60);
  mode: CameraMode = 'THIRD_PERSON';
  private initialized = false;
  yaw = 0;
  private pitch = -0.2;
  private readonly eye = new Vector3();
  private readonly zoom = {
    FIRST_PERSON: CAMERA_ZOOM.FIRST_PERSON.initial as number,
    THIRD_PERSON: CAMERA_ZOOM.THIRD_PERSON.initial as number,
    CLOSE_TOP_DOWN: CAMERA_ZOOM.CLOSE_TOP_DOWN.initial as number,
  };

  constructor() {
    this.camera.rotation.order = 'YXZ';
  }

  cycle(): CameraMode {
    this.mode = CAMERA_MODES[(CAMERA_MODES.indexOf(this.mode) + 1) % CAMERA_MODES.length];
    return this.mode;
  }

  reset(yaw: number): void {
    this.yaw = yaw;
    this.pitch = -0.2;
    this.initialized = false;
  }

  look(dx: number, dy: number): void {
    const next = rotateLook(this.yaw, this.pitch, dx, dy);
    this.yaw = next.yaw;
    this.pitch = next.pitch;
  }

  movementYaw(): number { return this.yaw; }

  aimToward(yaw: number, seconds: number): void {
    const turn = yaw - this.yaw;
    const arc = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.yaw += arc * (1 - Math.exp(-18 * seconds));
  }

  scroll(pixels: number): void {
    const { min, max } = CAMERA_ZOOM[this.mode];
    const next = this.zoom[this.mode] * Math.exp(pixels * CAMERA_ZOOM.wheelSensitivity);
    this.zoom[this.mode] = Math.min(max, Math.max(min, next));
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  update(position: Vector3, seconds: number, flyover?: Vector3): void {
    let yaw = this.yaw;
    let pitch = this.pitch;
    let fov = this.zoom.FIRST_PERSON;
    const attached = !flyover && this.mode === 'FIRST_PERSON';
    if (flyover) {
      this.eye.set(flyover.x + 2.8, 8.85, flyover.z + 6.2);
      yaw = Math.atan2(2.8, 6.2);
      pitch = -Math.atan2(7.2, Math.hypot(2.8, 6.2));
      fov = 49;
    } else if (attached) {
      this.eye.copy(position);
    } else if (this.mode === 'THIRD_PERSON') {
      const distance = this.zoom.THIRD_PERSON;
      const horizontal = distance * Math.cos(pitch);
      this.eye.set(
        position.x + Math.sin(yaw) * horizontal,
        Math.max(0.14, position.y - Math.sin(pitch) * distance + 0.24),
        position.z + Math.cos(yaw) * horizontal,
      );
      fov = 46;
    } else {
      this.eye.set(position.x * 0.85, position.y * 0.4, position.z * 0.85).addScaledVector(topOffset, this.zoom.CLOSE_TOP_DOWN);
      yaw = topYaw;
      pitch = topPitch;
      fov = 42;
    }

    const follow = this.initialized ? 1 - Math.exp(-8 * Math.max(0, seconds)) : 1;
    this.camera.position.lerp(this.eye, attached ? 1 : follow);
    this.camera.rotation.set(pitch, yaw, 0, 'YXZ');
    this.camera.fov += (fov - this.camera.fov) * follow;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.initialized = true;
  }
}
