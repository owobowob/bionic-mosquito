import { HUMAN_BODY_SCALE, HUMAN_STANDING_CHEST_Z } from '../config/constants';
import { wakeDestination } from './HumanAI';
import type { HumanState } from './HumanAI';
import { clamp } from './MosquitoPhysics';
import type { Vector3 } from './MosquitoPhysics';

function smooth(value: number): number {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
}

export function humanPose(human: HumanState) {
  const upright = human.phase === 'CHASING';
  if (human.phase !== 'WAKING_UP') {
    return { position: human.position, tilt: upright ? 0 : -Math.PI / 2, yaw: upright ? human.facing : 0 };
  }
  const sit = smooth(human.wakeUpProgress / 0.55);
  const rise = smooth((human.wakeUpProgress - 0.5) / 0.5);
  const target = wakeDestination(human);
  const start = human.position;
  return {
    position: {
      x: start.x + (target.x - start.x) * rise,
      y: start.y + (target.y - start.y) * rise,
      z: start.z + (target.z - start.z) * rise + Math.sin(Math.PI * rise) * (human.onFloor ? 18 : 45),
    },
    tilt: (sit - 1) * Math.PI / 2,
    yaw: 0,
  };
}

export function anatomyPoint(human: HumanState, local: Vector3): Vector3 {
  const { position, tilt, yaw } = humanPose(human);
  const scale = HUMAN_BODY_SCALE * 100;
  const x = local.x * scale;
  const vertical = local.y * scale - HUMAN_STANDING_CHEST_Z;
  const forward = local.z * scale;
  const y = vertical * Math.sin(tilt) + forward * Math.cos(tilt);
  const z = vertical * Math.cos(tilt) - forward * Math.sin(tilt);
  return { x: position.x + Math.cos(yaw) * x + Math.sin(yaw) * y,
    y: position.y - Math.sin(yaw) * x + Math.cos(yaw) * y, z: position.z + z };
}
