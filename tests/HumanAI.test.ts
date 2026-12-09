import { describe, expect, it } from 'vitest';
import { HEARING, HUMAN } from '../src/config/constants';
import { createHuman, getThreatProbabilities, observeHarassment, stepHuman } from '../src/core/HumanAI';

const position = { x: 400, y: 300 };
const quiet = { x: 0, y: 0 };
const sleeper = () => createHuman('human', position);

describe('human AI', () => {
  it('learns an independent normalized posterior and aims at the likeliest part', () => {
    const initial = sleeper();
    let trained = initial;
    for (let i = 0; i < 12; i++) trained = observeHarassment(trained, 'LEFT_ARM');
    const probabilities = getThreatProbabilities(trained);
    expect(probabilities.LEFT_ARM).toBeGreaterThan(0.7);
    expect(Object.values(probabilities).reduce((sum, p) => sum + p, 0)).toBeCloseTo(1);
    expect(getThreatProbabilities(initial).LEFT_ARM).toBe(0.25);

    const restless = stepHuman({ ...trained, rage: HUMAN.slappingThreshold }, quiet, 0.01);
    expect(restless.human.phase).toBe('RESTLESS');
    const result = stepHuman(restless.human, quiet, 2);
    expect(result.human.phase).toBe('SLAPPING');
    expect(result.actions[0]).toEqual({ type: 'SLAP', part: 'LEFT_ARM' });

    let switched = result.human;
    for (let i = 0; i < 13; i++) switched = observeHarassment(switched, 'LEGS');
    expect(stepHuman(switched, quiet, 2).actions[0]).toEqual({ type: 'SLAP', part: 'LEGS' });
  });

  it('turns and slaps more often at higher rage', () => {
    for (const [phase, lowRage, highRage, type] of [
      ['RESTLESS', 30, 59, 'TURN'],
      ['SLAPPING', 60, 95, 'SLAP'],
    ] as const) {
      const low = stepHuman({ ...sleeper(), phase, rage: lowRage }, quiet, 10);
      const high = stepHuman({ ...sleeper(), phase, rage: highRage }, quiet, 10);
      expect(low.actions.length).toBeGreaterThan(0);
      expect(low.actions.every((action) => action.type === type)).toBe(true);
      expect(high.actions.length).toBeGreaterThan(low.actions.length);
    }
  });

  it('accumulates rage faster nearby and applies extra rage for a successful bite', () => {
    const adjacent = stepHuman(sleeper(), position, 1).human;
    const farther = stepHuman(sleeper(), { x: position.x + HEARING.maxDistance / 2, y: position.y }, 1).human;
    expect(adjacent.rage).toBeGreaterThan(farther.rage);
    expect(farther.rage).toBeGreaterThan(0);
    expect(observeHarassment(sleeper(), 'HEAD', true).rage).toBeGreaterThan(
      observeHarassment(sleeper(), 'HEAD').rage,
    );
  });
});
