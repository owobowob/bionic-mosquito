import { HUMAN, HUMAN_BITE_PARTS, HUMAN_BODY_SCALE, HUMAN_STANDING_CHEST_Z } from '../config/constants';
import { getSlapCenter } from './HumanAI';
import type { HumanState } from './HumanAI';
import { distance } from './MosquitoPhysics';
import type { Vector3 } from './MosquitoPhysics';

export type BitePart = keyof typeof HUMAN_BITE_PARTS;
export const BITE_PARTS = Object.keys(HUMAN_BITE_PARTS) as BitePart[];

export function getBitePosition(human: HumanState, part: BitePart): Vector3 {
  const local = HUMAN_BITE_PARTS[part];
  const lateral = local.x * HUMAN_BODY_SCALE * 100;
  const forward = local.z * HUMAN_BODY_SCALE * 100;
  const height = local.y * HUMAN_BODY_SCALE * 100 - HUMAN_STANDING_CHEST_Z;
  const upright = human.phase === 'CHASING';
  const sin = Math.sin(human.facing);
  const cos = Math.cos(human.facing);
  const base = upright
    ? { x: human.position.x + lateral * cos + forward * sin,
      y: human.position.y - lateral * sin + forward * cos, z: human.position.z + height }
    : { x: human.position.x + lateral, y: human.position.y - height, z: human.position.z + forward };

  if (part !== 'LEFT_HAND' && part !== 'RIGHT_HAND') return base;
  const { windUp, slapRecovery } = human;
  const target = windUp ? getSlapCenter(human.position, windUp) : slapRecovery?.center;
  if (!target) return base;
  const reach = windUp?.progress ?? ((slapRecovery?.remaining ?? 0) / HUMAN.slapRetractSeconds);
  return { x: base.x + (target.x - base.x) * reach, y: base.y + (target.y - base.y) * reach,
    z: base.z + (target.z - base.z) * reach };
}

export function findBiteTarget(humans: readonly HumanState[], mosquito: Vector3): HumanState | undefined {
  let nearest: HumanState | undefined;
  let closest: number = HUMAN.biteRadius;
  for (const human of humans) {
    if (human.phase === 'WAKING_UP' || human.phase === 'RAGE_QUIT') continue;
    for (const part of BITE_PARTS) {
      const separation = distance(mosquito, getBitePosition(human, part));
      if (separation > closest) continue;
      nearest = human;
      closest = separation;
    }
  }
  return nearest;
}
