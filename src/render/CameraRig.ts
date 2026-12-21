import { Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three';

import { CAMERA_MODES } from './CameraModes';
import type { CameraMode } from './CameraModes';

export class CameraRig {
  readonly camera = new PerspectiveCamera(55, 1, 0.035, 60);
  mode: CameraMode = 'THIRD_PERSON';
  private initialized = false;
  private readonly eye = new Vector3();
  private readonly aim = new Vector3();
  private readonly up = new Vector3(0, 1, 0);
  private readonly rotation = new Quaternion();
  private readonly view = new Matrix4();

  cycle(): CameraMode {
    this.mode = CAMERA_MODES[(CAMERA_MODES.indexOf(this.mode) + 1) % CAMERA_MODES.length];
    return this.mode;
  }

  reset(): void {
    this.initialized = false;
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  update(position: Vector3, heading: number, seconds: number, flyover?: Vector3): void {
    const x = Math.sin(heading);
    const z = Math.cos(heading);
    let fov: number;
    if (flyover) {
      this.aim.set(flyover.x, 1.65, flyover.z);
      this.eye.copy(this.aim).add(new Vector3(2.8, 7.2, 6.2));
      fov = 49;
    } else if (this.mode === 'FIRST_PERSON') {
      this.eye.copy(position);
      this.aim.set(position.x + x * 3, position.y - 0.66, position.z + z * 3);
      fov = 68;
    } else if (this.mode === 'THIRD_PERSON') {
      this.eye.set(position.x - x * 5.5, position.y + 1.47, position.z - z * 5.5);
      this.aim.set(position.x + x * 0.9, 0.27, position.z + z * 0.9);
      fov = 46;
    } else {
      this.aim.set(position.x * 0.85, 0.05, position.z * 0.85);
      this.eye.copy(this.aim).add(new Vector3(0.52, 5.2, 1.78));
      fov = 42;
    }

    const follow = this.initialized ? 1 - Math.exp(-8 * Math.max(0, seconds)) : 1;
    this.camera.position.lerp(this.eye, follow);
    this.rotation.setFromRotationMatrix(this.view.lookAt(this.eye, this.aim, this.up));
    this.camera.quaternion.slerp(this.rotation, follow);
    this.camera.fov += (fov - this.camera.fov) * follow;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.initialized = true;
  }
}
