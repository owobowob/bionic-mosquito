import { MOUSE_SENSITIVITY } from '../config/constants';
import type { Vector3 } from '../core/MosquitoPhysics';

const pitchLimit = Math.PI / 2 - 0.05;

export function rotateLook(yaw: number, pitch: number, dx: number, dy: number) {
  const heading = yaw - dx * MOUSE_SENSITIVITY;
  return {
    yaw: Math.atan2(Math.sin(heading), Math.cos(heading)),
    pitch: Math.max(-pitchLimit, Math.min(pitchLimit, pitch - dy * MOUSE_SENSITIVITY)),
  };
}

export function worldMove(yaw: number, forward: number, right: number, vertical: number): Vector3 {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const length = Math.hypot(forward, right) || 1;
  return { x: (-sin * forward + cos * right) / length, y: (-cos * forward - sin * right) / length, z: vertical };
}
