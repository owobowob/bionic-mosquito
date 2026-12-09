import { HEARING, HUMAN } from '../config/constants';
import { clamp, distance } from './MosquitoPhysics';
import type { Vector2 } from './MosquitoPhysics';

export type BodyPart = keyof typeof HUMAN.partOffsets;
export type HumanPhase = 'SLEEPING' | 'RESTLESS' | 'SLAPPING' | 'RAGE_QUIT';
export type HumanAction = { readonly type: 'TURN' } | { readonly type: 'SLAP'; readonly part: BodyPart };

export interface HumanState {
  readonly id: string;
  readonly position: Vector2;
  readonly phase: HumanPhase;
  readonly rage: number;
  readonly actionProgress: number;
  readonly threatWeights: Readonly<Record<BodyPart, number>>;
}

const bodyParts: readonly BodyPart[] = ['HEAD', 'LEFT_ARM', 'RIGHT_ARM', 'LEGS'];

export function createHuman(id: string, position: Vector2): HumanState {
  return {
    id,
    position: { ...position },
    phase: 'SLEEPING',
    rage: 0,
    actionProgress: 0,
    threatWeights: {
      HEAD: HUMAN.priorWeight,
      LEFT_ARM: HUMAN.priorWeight,
      RIGHT_ARM: HUMAN.priorWeight,
      LEGS: HUMAN.priorWeight,
    },
  };
}

export function getPartPosition(human: HumanState, part: BodyPart): Vector2 {
  const offset = HUMAN.partOffsets[part];
  return { x: human.position.x + offset.x, y: human.position.y + offset.y };
}

export function getThreatProbabilities(human: HumanState): Record<BodyPart, number> {
  const weights = human.threatWeights;
  const total = bodyParts.reduce((sum, part) => sum + weights[part], 0);
  return {
    HEAD: weights.HEAD / total,
    LEFT_ARM: weights.LEFT_ARM / total,
    RIGHT_ARM: weights.RIGHT_ARM / total,
    LEGS: weights.LEGS / total,
  };
}

export function addRage(human: HumanState, amount: number): HumanState {
  const rage = clamp(human.rage + amount, 0, HUMAN.maxRage);
  if (rage === HUMAN.maxRage) {
    return { ...human, rage, phase: 'RAGE_QUIT', actionProgress: 0 };
  }
  return { ...human, rage };
}

export function observeHarassment(human: HumanState, part: BodyPart, bite = false): HumanState {
  if (human.phase === 'RAGE_QUIT') return human;
  return addRage({
    ...human,
    threatWeights: {
      ...human.threatWeights,
      [part]: human.threatWeights[part] + HUMAN.learningRate,
    },
  }, bite ? HUMAN.biteRage : HUMAN.harassmentRage);
}

export function hearingIntensity(distanceToHuman: number): number {
  return clamp(
    (HEARING.maxDistance - distanceToHuman) / (HEARING.maxDistance - HEARING.minDistance),
    0,
    1,
  );
}

function predictPart(human: HumanState): BodyPart {
  return bodyParts.reduce((best, part) =>
    human.threatWeights[part] > human.threatWeights[best] ? part : best);
}

export function stepHuman(
  state: HumanState,
  mosquitoPosition: Vector2,
  deltaSeconds: number,
): { human: HumanState; actions: readonly HumanAction[] } {
  if (state.phase === 'RAGE_QUIT' || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
    return { human: state, actions: [] };
  }

  const intensity = hearingIntensity(distance(state.position, mosquitoPosition));
  const human = addRage(state, intensity * HUMAN.hearingRagePerSecond * deltaSeconds);
  if (human.phase === 'RAGE_QUIT') return { human, actions: [] };

  if (human.phase === 'SLEEPING') {
    return {
      human: human.rage >= HUMAN.restlessThreshold ? { ...human, phase: 'RESTLESS' } : human,
      actions: [],
    };
  }

  const slapping = human.rage >= HUMAN.slappingThreshold;
  const phase = slapping ? 'SLAPPING' : 'RESTLESS';
  const range = slapping ? HUMAN.slapFrequency : HUMAN.turnFrequency;
  const threshold = slapping ? HUMAN.slappingThreshold : HUMAN.restlessThreshold;
  const ceiling = slapping ? HUMAN.maxRage : HUMAN.slappingThreshold;
  const rageFactor = clamp((human.rage - threshold) / (ceiling - threshold), 0, 1);
  const frequency = range.min + (range.max - range.min) * rageFactor;
  const previousProgress = human.phase === phase ? human.actionProgress : 0;
  const progress = previousProgress + frequency * deltaSeconds;
  const count = Math.floor(progress);
  const action: HumanAction = slapping ? { type: 'SLAP', part: predictPart(human) } : { type: 'TURN' };
  return {
    human: { ...human, phase, actionProgress: progress - count },
    actions: Array.from({ length: count }, () => action),
  };
}
