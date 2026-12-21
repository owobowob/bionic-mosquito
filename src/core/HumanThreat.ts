import { HUMAN } from '../config/constants';
import type { HumanState } from './HumanAI';
import type { Vector3 } from './MosquitoPhysics';

type Horizontal = Pick<Vector3, 'x' | 'y'>;
export const QUADRANTS = ['TOP_LEFT', 'TOP_RIGHT', 'BOTTOM_LEFT', 'BOTTOM_RIGHT'] as const;
export type Quadrant = (typeof QUADRANTS)[number];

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

export function updateThreatWeights(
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
