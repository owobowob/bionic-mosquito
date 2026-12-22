import { BITE_MARGIN, BITE_RADII, HUMAN, HUMAN_BITE_PARTS, HUMAN_LIMB_JOINTS, MOSQUITO_NECK_OFFSET, PROBOSCIS_OFFSET } from '../config/constants';
import { getSlapCenter } from './HumanAI';
import type { HumanState } from './HumanAI';
import { anatomyPoint } from './HumanPose';
import { clamp, distance } from './MosquitoPhysics';
import type { Vector3 } from './MosquitoPhysics';

export type BitePart = keyof typeof HUMAN_BITE_PARTS;
export const BITE_PARTS = Object.keys(HUMAN_BITE_PARTS) as BitePart[];
export interface BiteTarget { readonly humanId: string; readonly part: BitePart }
export interface FlightAim { readonly yaw: number; readonly pitch: number }

export function proboscisTip(position: Vector3, aim: FlightAim): Vector3 {
  const reach = PROBOSCIS_OFFSET - MOSQUITO_NECK_OFFSET;
  const horizontal = MOSQUITO_NECK_OFFSET + reach * Math.cos(aim.pitch);
  return { x: position.x - horizontal * Math.sin(aim.yaw), y: position.y - horizontal * Math.cos(aim.yaw),
    z: position.z + reach * Math.sin(aim.pitch) };
}

export function getBitePosition(human: HumanState, part: BitePart): Vector3 {
  const base = anatomyPoint(human, HUMAN_BITE_PARTS[part]);
  if (part !== 'LEFT_HAND' && part !== 'RIGHT_HAND') return base;
  const { windUp, slapRecovery } = human;
  const target = windUp ? getSlapCenter(human.position, windUp) : slapRecovery?.center;
  if (!target) return base;
  const reach = windUp?.progress ?? ((slapRecovery?.remaining ?? 0) / HUMAN.slapRetractSeconds);
  return { x: base.x + (target.x - base.x) * reach, y: base.y + (target.y - base.y) * reach,
    z: base.z + (target.z - base.z) * reach };
}

export function biteRegion(human: HumanState, part: BitePart) {
  const end = getBitePosition(human, part);
  if (part === 'HEAD') return { start: end, end, radius: BITE_RADII.head };
  return {
    start: anatomyPoint(human, HUMAN_LIMB_JOINTS[part]), end,
    radius: part.endsWith('HAND') ? BITE_RADII.arm : BITE_RADII.leg,
  };
}

export function segmentDistance(point: Vector3, start: Vector3, end: Vector3): number {
  const x = end.x - start.x;
  const y = end.y - start.y;
  const z = end.z - start.z;
  const lengthSquared = x * x + y * y + z * z;
  if (lengthSquared === 0) return distance(point, start);
  const t = clamp(((point.x - start.x) * x + (point.y - start.y) * y + (point.z - start.z) * z) / lengthSquared, 0, 1);
  return distance(point, { x: start.x + t * x, y: start.y + t * y, z: start.z + t * z });
}

export function findBiteTarget(humans: readonly HumanState[], tip: Vector3): BiteTarget | null {
  let nearest: BiteTarget | null = null;
  let closest = BITE_MARGIN;
  for (const human of humans) {
    if (human.phase === 'WAKING_UP' || human.phase === 'RAGE_QUIT') continue;
    for (const part of BITE_PARTS) {
      const { start, end, radius } = biteRegion(human, part);
      const gap = segmentDistance(tip, start, end) - radius;
      if (gap > closest) continue;
      closest = gap;
      nearest = { humanId: human.id, part };
    }
  }
  return nearest;
}
