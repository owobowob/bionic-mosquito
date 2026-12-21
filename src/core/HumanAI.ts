import { getLevel, HEARING, HUMAN, HUMAN_CHEST_OFFSET_Y, HUMAN_LYING_CHEST_Z, HUMAN_STANDING_CHEST_Z, RAGE_DECAY_PER_SECOND, ROOM, ROOM_HEIGHT } from '../config/constants';
import type { HumanDifficulty } from '../config/constants';
import { clamp, distance } from './MosquitoPhysics';
import type { Vector3 } from './MosquitoPhysics';

export const QUADRANTS = ['TOP_LEFT', 'TOP_RIGHT', 'BOTTOM_LEFT', 'BOTTOM_RIGHT'] as const;
export type Quadrant = (typeof QUADRANTS)[number];
export type HumanPhase = 'SLEEPING' | 'RESTLESS' | 'SLAPPING' | 'CHASING' | 'RAGE_QUIT';

export interface SlapTarget {
  readonly offsetX: number;
  readonly offsetY: number;
  readonly offsetZ: number;
  readonly radius: number;
  readonly quadrant: Quadrant;
}

export function getSlapCenter(position: Vector3, target: SlapTarget): Vector3 {
  return { x: position.x + target.offsetX, y: position.y + target.offsetY, z: position.z + target.offsetZ };
}

interface WindUp extends SlapTarget {
  readonly progress: number;
}

export type HumanAction =
  | { readonly type: 'TURN' }
  | { readonly type: 'SLAP'; readonly target: SlapTarget };

export interface HumanState {
  readonly id: string;
  readonly bedPosition: Vector3;
  readonly position: Vector3;
  readonly phase: HumanPhase;
  readonly rage: number;
  readonly turnProgress: number;
  readonly threatWeights: Readonly<Record<Quadrant, number>>;
  readonly windUp: WindUp | null;
  readonly slapCooldown: number;
  readonly randomSeed: number;
}

type Horizontal = Pick<Vector3, 'x' | 'y'>;

const signs: Record<Quadrant, Horizontal> = {
  TOP_LEFT: { x: -1, y: -1 },
  TOP_RIGHT: { x: 1, y: -1 },
  BOTTOM_LEFT: { x: -1, y: 1 },
  BOTTOM_RIGHT: { x: 1, y: 1 },
};

function bedChestY(bedY: number): number {
  return clamp(bedY + HUMAN_CHEST_OFFSET_Y, 0, ROOM.height);
}

export function createHuman(id: string, position: Horizontal, randomSeed = 1): HumanState {
  const origin = { x: clamp(position.x, 0, ROOM.width), y: clamp(position.y, 0, ROOM.height), z: 0 };
  return {
    id, position: { ...origin, y: bedChestY(origin.y), z: HUMAN_LYING_CHEST_Z }, bedPosition: origin, randomSeed,
    phase: 'SLEEPING', rage: 0, turnProgress: 0, windUp: null, slapCooldown: 0,
    threatWeights: {
      TOP_LEFT: HUMAN.priorWeight, TOP_RIGHT: HUMAN.priorWeight,
      BOTTOM_LEFT: HUMAN.priorWeight, BOTTOM_RIGHT: HUMAN.priorWeight,
    },
  };
}

export function getQuadrant(origin: Horizontal, target: Horizontal): Quadrant {
  if (target.y < origin.y) return target.x < origin.x ? 'TOP_LEFT' : 'TOP_RIGHT';
  return target.x < origin.x ? 'BOTTOM_LEFT' : 'BOTTOM_RIGHT';
}

export function getThreatProbabilities(human: HumanState): Record<Quadrant, number> {
  const w = human.threatWeights;
  const total = QUADRANTS.reduce((sum, quadrant) => sum + w[quadrant], 0);
  return {
    TOP_LEFT: w.TOP_LEFT / total, TOP_RIGHT: w.TOP_RIGHT / total,
    BOTTOM_LEFT: w.BOTTOM_LEFT / total, BOTTOM_RIGHT: w.BOTTOM_RIGHT / total,
  };
}

export function addRage(human: HumanState, amount: number): HumanState {
  if (human.phase === 'RAGE_QUIT') return human;
  const rage = clamp(human.rage + amount, 0, HUMAN.maxRage);
  const phase = rage === HUMAN.maxRage ? 'RAGE_QUIT'
    : rage > HUMAN.chaseThreshold ? 'CHASING'
      : rage >= HUMAN.slappingThreshold ? 'SLAPPING'
        : rage >= HUMAN.restlessThreshold ? 'RESTLESS' : 'SLEEPING';
  const atBed = human.position.x === human.bedPosition.x && human.position.y === bedChestY(human.bedPosition.y);
  const z = atBed && phase !== 'CHASING' && phase !== 'RAGE_QUIT' ? HUMAN_LYING_CHEST_Z : HUMAN_STANDING_CHEST_Z;
  return {
    ...human, rage, phase, position: { ...human.position, z },
    windUp: phase === 'RAGE_QUIT' ? null : human.windUp,
  };
}

function updateThreatWeights(
  human: HumanState, observed: Quadrant | undefined, seconds: number, learning: number,
): HumanState['threatWeights'] {
  const decay = HUMAN.threatDecayPerSecond;
  const retained = Math.exp(-decay * seconds);
  // Integrate the new evidence and decay together so splitting a dwell into frames preserves the weights.
  const effectiveSeconds = -Math.expm1(-decay * seconds) / decay;
  const added = HUMAN.dwellWeightPerSecond * effectiveSeconds * learning;
  const prior = HUMAN.priorWeight;
  const weight = (quadrant: Quadrant) =>
    prior + (human.threatWeights[quadrant] - prior) * retained + (observed === quadrant ? added : 0);
  return {
    TOP_LEFT: weight('TOP_LEFT'), TOP_RIGHT: weight('TOP_RIGHT'),
    BOTTOM_LEFT: weight('BOTTOM_LEFT'), BOTTOM_RIGHT: weight('BOTTOM_RIGHT'),
  };
}

export function hearingIntensity(separation: number): number {
  return clamp(
    (HEARING.maxDistance - separation) / (HEARING.maxDistance - HEARING.minDistance), 0, 1,
  );
}

function nextSeed(seed: number): number {
  return (Math.imul(seed, 1664525) + 1013904223) >>> 0;
}

function startWindUp(human: HumanState, mosquito: Vector3): HumanState {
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

function chase(position: Vector3, target: Vector3, deltaSeconds: number, speed: number): Vector3 {
  const separation = Math.hypot(target.x - position.x, target.y - position.y);
  if (separation === 0) return position;
  const ratio = Math.min(1, speed * deltaSeconds / separation);
  return {
    x: clamp(position.x + (target.x - position.x) * ratio, 0, ROOM.width),
    y: clamp(position.y + (target.y - position.y) * ratio, 0, ROOM.height),
    z: position.z,
  };
}

export function stepHuman(
  state: HumanState, mosquito: Vector3, deltaSeconds: number, difficulty: HumanDifficulty = getLevel(1).difficulty,
): { human: HumanState; actions: readonly HumanAction[] } {
  const actions: HumanAction[] = [];
  if (state.phase === 'RAGE_QUIT' || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
    return { human: state, actions };
  }

  const separation = distance(state.position, mosquito);
  const observed = separation <= HEARING.maxDistance ? getQuadrant(state.position, mosquito) : undefined;
  const threatWeights = updateThreatWeights(state, observed, deltaSeconds, difficulty.learning);
  const rageRate = observed === undefined
    ? -RAGE_DECAY_PER_SECOND * difficulty.rageDecay : hearingIntensity(separation) * HUMAN.hearingRagePerSecond;
  let human = addRage({ ...state, threatWeights }, rageRate * deltaSeconds);
  if (human.phase === 'RAGE_QUIT') return { human, actions };
  if (human.phase === 'CHASING') {
    human = { ...human, position: chase(human.position, mosquito, deltaSeconds, HUMAN.chaseSpeed * difficulty.chaseSpeed) };
  }
  const rageRatio = human.rage / HUMAN.maxRage;
  if (human.phase === 'RESTLESS') {
    const { min, max } = HUMAN.turnFrequency;
    const progress = human.turnProgress + deltaSeconds * (min + (max - min) * rageRatio);
    if (progress >= 1) actions.push({ type: 'TURN' });
    human = { ...human, turnProgress: progress % 1 };
  }

  if (human.windUp) {
    const { calm, furious } = HUMAN.windUpSeconds;
    const speed = (1 - rageRatio) / calm + rageRatio / furious;
    const { progress, ...target } = human.windUp;
    const next = Math.min(1, progress + speed * deltaSeconds / difficulty.windUp);
    if (next === 1) {
      actions.push({ type: 'SLAP', target });
      human = { ...human, windUp: null, slapCooldown: 1 };
    } else {
      human = { ...human, windUp: { ...target, progress: next } };
    }
  } else {
    const { calm, furious } = HUMAN.slapCooldown;
    const cooldownSeconds = calm + (furious - calm) * rageRatio;
    const slapCooldown = Math.max(0, human.slapCooldown - deltaSeconds / (cooldownSeconds * difficulty.slapCooldown));
    human = { ...human, slapCooldown };
    const separation = distance(human.position, mosquito);
    if (slapCooldown === 0 && separation <= HUMAN.slapReachRadius) human = startWindUp(human, mosquito);
  }
  return { human, actions };
}
