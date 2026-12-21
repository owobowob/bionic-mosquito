import { getLevel, HEARING, HUMAN, HUMAN_CHEST_OFFSET_Y, HUMAN_FLOOR_CHEST_Z, HUMAN_LYING_CHEST_Z, HUMAN_STANDING_CHEST_Z, RAGE_DECAY_PER_SECOND, ROOM, FALL_ASLEEP_RAGE, WAKE_UP_DURATION } from '../config/constants';
import type { HumanDifficulty } from '../config/constants';
import { clamp, distance } from './MosquitoPhysics';
import type { Vector3 } from './MosquitoPhysics';

import { getQuadrant, updateThreatWeights } from './HumanThreat';
import type { Quadrant } from './HumanThreat';
import { startWindUp } from './HumanSlap';

export { getQuadrant, getThreatProbabilities, QUADRANTS } from './HumanThreat';
export type { Quadrant } from './HumanThreat';
export type HumanPhase = 'SLEEPING' | 'RESTLESS' | 'SLAPPING' | 'WAKING_UP' | 'CHASING' | 'RAGE_QUIT';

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
  readonly facing: number;
  readonly onFloor: boolean;
  readonly wakeUpProgress: number;
  readonly wakeElapsed: number;
  readonly slapRecovery: { readonly center: Vector3; readonly remaining: number } | null;
  readonly turnProgress: number;
  readonly threatWeights: Readonly<Record<Quadrant, number>>;
  readonly windUp: WindUp | null;
  readonly slapCooldown: number;
  readonly randomSeed: number;
}

type Horizontal = Pick<Vector3, 'x' | 'y'>;



function bedChestY(bedY: number): number {
  return clamp(bedY + HUMAN_CHEST_OFFSET_Y, 0, ROOM.height);
}

export function createHuman(id: string, position: Horizontal, randomSeed = 1): HumanState {
  const origin = { x: clamp(position.x, 0, ROOM.width), y: clamp(position.y, 0, ROOM.height), z: 0 };
  return {
    id, position: { ...origin, y: bedChestY(origin.y), z: HUMAN_LYING_CHEST_Z }, bedPosition: origin, randomSeed,
    phase: 'SLEEPING', rage: 0, facing: 0, onFloor: false, wakeUpProgress: 0, wakeElapsed: 0, slapRecovery: null, turnProgress: 0, windUp: null, slapCooldown: 0,
    threatWeights: {
      TOP_LEFT: HUMAN.priorWeight, TOP_RIGHT: HUMAN.priorWeight,
      BOTTOM_LEFT: HUMAN.priorWeight, BOTTOM_RIGHT: HUMAN.priorWeight,
    },
  };
}



export function addRage(human: HumanState, amount: number): HumanState {
  if (human.phase === 'RAGE_QUIT' || human.phase === 'WAKING_UP') return human;
  const rage = clamp(human.rage + amount, 0, HUMAN.maxRage);
  if (rage === HUMAN.maxRage) return { ...human, rage, phase: 'RAGE_QUIT', windUp: null, slapRecovery: null };
  if (human.phase === 'CHASING') {
    if (rage > FALL_ASLEEP_RAGE) return { ...human, rage };
    return { ...human, rage, phase: 'SLEEPING', onFloor: true, facing: 0, wakeElapsed: 0, wakeUpProgress: 0,
      position: { ...human.position, z: HUMAN_FLOOR_CHEST_Z }, windUp: null, slapRecovery: null, slapCooldown: 0 };
  }
  if (rage > HUMAN.chaseThreshold) {
    return { ...human, rage, phase: 'WAKING_UP', wakeElapsed: 0, wakeUpProgress: 0,
      windUp: null, slapRecovery: null, slapCooldown: 0 };
  }
  const staysAsleep = human.onFloor && human.phase === 'SLEEPING' && amount <= 0;
  const phase = staysAsleep || rage < HUMAN.restlessThreshold ? 'SLEEPING'
    : rage >= HUMAN.slappingThreshold ? 'SLAPPING' : 'RESTLESS';
  return { ...human, rage, phase };
}



export function hearingIntensity(separation: number): number {
  return clamp(
    (HEARING.maxDistance - separation) / (HEARING.maxDistance - HEARING.minDistance), 0, 1,
  );
}



export function wakeDestination(human: HumanState): Vector3 {
  const { position } = human;
  const side = position.x + HUMAN.bedsideOffset <= ROOM.width ? 1 : -1;
  return { ...position, x: position.x + (human.onFloor ? 0 : side * HUMAN.bedsideOffset), z: HUMAN_STANDING_CHEST_Z };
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

  if (state.phase === 'WAKING_UP') {
    const elapsed = state.wakeElapsed + deltaSeconds;
    if (elapsed < WAKE_UP_DURATION - 1e-9) {
      return { human: { ...state, wakeElapsed: elapsed, wakeUpProgress: elapsed / WAKE_UP_DURATION }, actions };
    }
    return { human: { ...state, phase: 'CHASING', wakeElapsed: WAKE_UP_DURATION, wakeUpProgress: 1,
      onFloor: true, position: wakeDestination(state) }, actions };
  }
  const separation = distance(state.position, mosquito);
  const observed = separation <= HEARING.maxDistance ? getQuadrant(state.position, mosquito) : undefined;
  const threatWeights = updateThreatWeights(state, observed, deltaSeconds, difficulty.learning);
  const rageRate = observed === undefined
    ? -RAGE_DECAY_PER_SECOND * difficulty.rageDecay : hearingIntensity(separation) * HUMAN.hearingRagePerSecond;
  let human = addRage({ ...state, threatWeights }, rageRate * deltaSeconds);
  if (human.phase === 'RAGE_QUIT' || human.phase === 'WAKING_UP'
    || (state.phase === 'CHASING' && human.phase === 'SLEEPING')) return { human, actions };
  if (human.slapRecovery) {
    const remaining = human.slapRecovery.remaining - deltaSeconds;
    human = { ...human, slapRecovery: remaining > 0 ? { ...human.slapRecovery, remaining } : null };
  }
  if (human.phase === 'CHASING') {
    const dx = mosquito.x - human.position.x;
    const dy = mosquito.y - human.position.y;
    const facing = dx || dy ? Math.atan2(dx, dy) : human.facing;
    human = { ...human, facing, position: chase(human.position, mosquito, deltaSeconds, HUMAN.chaseSpeed * difficulty.chaseSpeed) };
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
      human = { ...human, windUp: null, slapCooldown: 1,
        slapRecovery: { center: getSlapCenter(human.position, target), remaining: HUMAN.slapRetractSeconds } };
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
