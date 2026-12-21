import { HUMAN, ROOM, ROOM_HEIGHT } from '../config/constants';
import { clamp } from './MosquitoPhysics';
import type { Vector3 } from './MosquitoPhysics';
import type { HumanState } from './HumanAI';
import { QUADRANTS } from './HumanThreat';
import type { Quadrant } from './HumanThreat';

type Horizontal = Pick<Vector3, 'x' | 'y'>;
const signs: Record<Quadrant, Horizontal> = {
  TOP_LEFT: { x: -1, y: -1 },
  TOP_RIGHT: { x: 1, y: -1 },
  BOTTOM_LEFT: { x: -1, y: 1 },
  BOTTOM_RIGHT: { x: 1, y: 1 },
};

function nextSeed(seed: number): number {
  return (Math.imul(seed, 1664525) + 1013904223) >>> 0;
}

export function startWindUp(human: HumanState, mosquito: Vector3): HumanState {
  const { position } = human;
  const roomAlong = ({ x, y }: Horizontal) => ({
    x: x < 0 ? position.x : ROOM.width - position.x,
    y: y < 0 ? position.y : ROOM.height - position.y,
  });
  // At a room edge, sample only quadrants with space for a valid center.
  const feasible = QUADRANTS.filter((part) => {
    const room = roomAlong(signs[part]);
    return room.x > 0 && room.y > 0;
  });
  const choice = nextSeed(human.randomSeed);
  const total = feasible.reduce((sum, part) => sum + human.threatWeights[part], 0);
  let ticket = choice / 2 ** 32 * total;
  const quadrant = feasible.find((part) => {
    ticket -= human.threatWeights[part];
    return ticket < 0;
  }) ?? feasible[feasible.length - 1];

  const angleSeed = nextSeed(choice);
  const randomSeed = nextSeed(angleSeed);
  const angle = (0.02 + 0.96 * angleSeed / 2 ** 32) * Math.PI / 2;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const sign = signs[quadrant];
  const room = roomAlong(sign);
  const reach = HUMAN.slapReachRadius - HUMAN.slapRadius;
  const verticalReach = reach * 0.98;
  const offsetZ = clamp(mosquito.z - position.z, Math.max(-position.z, -verticalReach),
    Math.min(ROOM_HEIGHT - position.z, verticalReach));
  const horizontalReach = Math.sqrt(reach ** 2 - offsetZ ** 2);
  const maxRadius = Math.min(horizontalReach, room.x / dx, room.y / dy);
  const aim = Math.hypot(mosquito.x - position.x, mosquito.y - position.y)
    + HUMAN.slapAimSpread * (randomSeed / 2 ** 32 - 0.5);
  const radius = clamp(aim, maxRadius * 0.02, maxRadius);
  return {
    ...human, randomSeed,
    windUp: {
      quadrant, radius: HUMAN.slapRadius, progress: 0,
      offsetX: sign.x * dx * radius, offsetY: sign.y * dy * radius, offsetZ,
    },
  };
}
