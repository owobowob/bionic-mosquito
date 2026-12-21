import { Plane, Raycaster, Vector2, Vector3 } from 'three';
import type { Camera } from 'three';

export class CursorAim {
  private readonly cursor = new Vector2();
  private readonly ray = new Raycaster();
  private readonly plane = new Plane(new Vector3(0, 1, 0));
  private readonly hit = new Vector3();
  private readonly projected = new Vector3();
  private active = false;

  point(x: number, y: number): void {
    this.cursor.set(x, y);
    this.active = true;
  }

  clear(): void { this.active = false; }

  heading(camera: Camera, mosquito: Vector3): number | undefined {
    if (!this.active) return;
    this.projected.copy(mosquito).project(camera);
    if (Math.hypot(this.cursor.x - this.projected.x, this.cursor.y - this.projected.y) < 0.025) return;
    this.plane.constant = -mosquito.y;
    this.ray.setFromCamera(this.cursor, camera);
    if (!this.ray.ray.intersectPlane(this.plane, this.hit)) return;
    return Math.atan2(mosquito.x - this.hit.x, mosquito.z - this.hit.z);
  }
}
