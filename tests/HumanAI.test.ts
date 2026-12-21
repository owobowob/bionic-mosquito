import { describe, expect, it } from 'vitest';
import { FLIGHT, HEARING, HUMAN, HUMAN_CHEST_OFFSET_Y, HUMAN_LYING_CHEST_Z, HUMAN_STANDING_CHEST_Z, HUMAN_FLOOR_CHEST_Z, FALL_ASLEEP_RAGE, WAKE_UP_DURATION, RAGE_DECAY_PER_SECOND, ROOM } from '../src/config/constants';
import { addRage, createHuman, getQuadrant, getSlapCenter, getThreatProbabilities, stepHuman } from '../src/core/HumanAI';
import { distance } from '../src/core/MosquitoPhysics';

const bed = { x: 400, y: 300, z: 0 };
const center = { ...bed, y: bed.y + HUMAN_CHEST_OFFSET_Y, z: HUMAN_LYING_CHEST_Z };
const upperLeft = { ...center, x: 389, y: center.y - 14 };
const sleeper = (seed = 1) => createHuman('human', bed, seed);

describe('human AI', () => {
  it('shares the reduced 88-unit hearing radius with slap reach and attacks while sleeping', () => {
    expect(HEARING.maxDistance).toBe(88);
    expect(HEARING.maxDistance).toBe(HUMAN.slapReachRadius);
    const outside = { x: center.x + HEARING.maxDistance + 1, y: center.y, z: center.z };
    expect(stepHuman(sleeper(), outside, 0.1).human).toMatchObject({ rage: 0, windUp: null });
    const edge = { x: outside.x - 1, y: outside.y, z: outside.z };
    const started = stepHuman(sleeper(), edge, 0.1);
    expect(started.human.phase).toBe('SLEEPING');
    expect(started.human.windUp?.progress).toBe(0);
    expect(started.actions).toEqual([]);
  });

  it('learns from dwell time and samples the trained quadrant more frequently', () => {
    const trained = stepHuman(sleeper(), upperLeft, 2).human;
    const probabilities = getThreatProbabilities(trained);
    expect(probabilities.TOP_LEFT).toBeGreaterThan(0.6);
    expect(Object.values(probabilities).reduce((sum, p) => sum + p, 0)).toBeCloseTo(1);
    expect(getThreatProbabilities(sleeper()).TOP_LEFT).toBe(0.25);

    let trainedSelections = 0;
    let initialSelections = 0;
    for (let i = 0; i < 512; i++) {
      const initial = sleeper(Math.imul(i, 2654435761) >>> 0);
      const base = stepHuman(initial, upperLeft, 0.01).human.windUp!;
      const sample = stepHuman({ ...initial, threatWeights: trained.threatWeights }, upperLeft, 0.01).human.windUp!;
      expect(getQuadrant(center, getSlapCenter(center, sample))).toBe(sample.quadrant);
      expect(distance(center, getSlapCenter(center, sample)) + sample.radius).toBeLessThanOrEqual(HUMAN.slapReachRadius + 1e-10);
      initialSelections += Number(base.quadrant === 'TOP_LEFT');
      trainedSelections += Number(sample.quadrant === 'TOP_LEFT');
    }
    expect(initialSelections / 512).toBeCloseTo(0.25, 1);
    expect(trainedSelections / 512).toBeCloseTo(probabilities.TOP_LEFT, 1);
  });

  it('integrates by elapsed seconds and redirects attention as the mosquito changes quadrant', () => {
    const single = stepHuman(sleeper(), upperLeft, 2).human;
    let split = sleeper();
    for (let i = 0; i < 120; i++) split = stepHuman(split, upperLeft, 1 / 60).human;
    expect(split.threatWeights.TOP_LEFT).toBeCloseTo(single.threatWeights.TOP_LEFT, 10);

    const outOfRange = stepHuman(single, { x: 0, y: 0, z: 0 }, 2).human;
    expect(outOfRange.threatWeights.TOP_LEFT).toBeLessThan(single.threatWeights.TOP_LEFT);
    expect(outOfRange.threatWeights.BOTTOM_RIGHT).toBe(HUMAN.priorWeight);

    const opposite = { x: center.x + 10, y: center.y + 10, z: center.z };
    const switched = getThreatProbabilities(stepHuman(single, opposite, 3).human);
    expect(switched.BOTTOM_RIGHT).toBeGreaterThan(switched.TOP_LEFT);
  });

  it('aims upward without moving the chase off the floor or exceeding slap reach', () => {
    const mosquito = { x: center.x + 20, y: center.y, z: 95 };
    const start = stepHuman({ ...sleeper(), phase: 'CHASING', position: { ...center, z: HUMAN_STANDING_CHEST_Z }, rage: 90 }, mosquito, 0.01).human;
    const target = start.windUp!;
    expect(start.position.x).toBeCloseTo(center.x + HUMAN.chaseSpeed * 0.01);
    expect(start.position.z).toBe(HUMAN_STANDING_CHEST_Z);
    expect(target.offsetZ).toBeGreaterThan(0);
    expect(distance(start.position, getSlapCenter(start.position, target)) + target.radius)
      .toBeLessThanOrEqual(HUMAN.slapReachRadius + 1e-10);
  });

  it('increases wind-up speed linearly and shortens cooldown at high rage', () => {
    const target = { ...center, x: 410 };
    const calm = stepHuman(sleeper(), target, 0.001).human;
    const far = { x: 0, y: 0, z: 0 };
    const edge = { x: center.x + HEARING.maxDistance, y: center.y, z: center.z };
    const progress = (rage: number) => stepHuman({ ...calm, rage }, edge, 0.1).human.windUp!.progress;
    expect(progress(70)).toBeGreaterThan(progress(0));
    expect(progress(35)).toBeCloseTo((progress(0) + progress(70)) / 2);

    const cooling = { ...sleeper(), slapCooldown: 1 };
    expect(stepHuman({ ...cooling, rage: 90 }, far, 0.1).human.slapCooldown)
      .toBeLessThan(stepHuman(cooling, far, 0.1).human.slapCooldown);
  });

  it('decays outside hearing range, de-escalates phases, and locks rage quit', () => {
    const outside = { x: center.x + HEARING.maxDistance + 1, y: center.y, z: center.z };
    const restless = { ...sleeper(), phase: 'RESTLESS' as const, rage: 31 };
    const calmer = stepHuman(restless, outside, 1).human;
    expect(calmer.rage).toBeCloseTo(31 - RAGE_DECAY_PER_SECOND);
    expect(calmer.phase).toBe('SLEEPING');
    expect(stepHuman(calmer, outside, 10).human.rage).toBe(0);
    const escaped = { ...sleeper(), phase: 'RAGE_QUIT' as const, rage: 100 };
    expect(stepHuman(escaped, outside, 10).human).toBe(escaped);
    const edge = { x: outside.x - 1, y: center.y, z: center.z };
    expect(stepHuman(restless, edge, 1).human.rage).toBe(31);
  });

  it('freezes movement, rage and attacks for five seconds before chasing', () => {
    const preAttack = stepHuman(sleeper(), upperLeft, 0.01).human;
    expect(preAttack.windUp).not.toBeNull();
    const waking = addRage({ ...preAttack, rage: 75 }, 1);
    expect(waking.phase).toBe('WAKING_UP');
    expect(waking.windUp).toBeNull();
    expect(addRage(waking, 24)).toBe(waking);
    const waiting = stepHuman(waking, center, WAKE_UP_DURATION - 0.01);
    expect(waiting.human).toMatchObject({ phase: 'WAKING_UP', position: waking.position, rage: 76 });
    expect(waiting.human.wakeUpProgress).toBeCloseTo(0.998);
    expect(waiting.actions).toEqual([]);
    const done = stepHuman(waiting.human, center, 0.01);
    expect(done.human).toMatchObject({ phase: 'CHASING', wakeUpProgress: 1, rage: 76 });
    expect(done.human.position.z).toBe(HUMAN_STANDING_CHEST_Z);
    expect(done.actions).toEqual([]);
  });

  it('keeps chasing below 75 and falls asleep on the spot at 50', () => {
    const location = { x: 230, y: 160, z: HUMAN_STANDING_CHEST_Z };
    const chaser = { ...sleeper(), position: location, phase: 'CHASING' as const, onFloor: true, rage: 70 };
    const outside = { x: 800, y: 600, z: 300 };
    const following = stepHuman(chaser, outside, 0.01).human;
    expect(following.phase).toBe('CHASING');
    const tired = { ...following, rage: FALL_ASLEEP_RAGE + 0.2 };
    const rest = stepHuman(tired, outside, 0.1).human;
    expect(rest).toMatchObject({ phase: 'SLEEPING', wakeUpProgress: 0, windUp: null,
      position: { ...tired.position, z: HUMAN_FLOOR_CHEST_Z } });
    expect(stepHuman(rest, outside, 0.01).human.phase).toBe('SLEEPING');
    expect(addRage(rest, 30).phase).toBe('WAKING_UP');
  });

  it('pursues from the floor and pursues at 85% flight speed within the room', () => {
    const far = { x: ROOM.width + 100, y: center.y, z: center.z };
    const waiting = stepHuman({ ...sleeper(), rage: 75 }, far, 0.1).human;
    expect(waiting.position).toEqual(center);
    const pursuit = stepHuman({ ...waiting, phase: 'CHASING', rage: 90 }, far, 0.1).human;
    expect(pursuit.phase).toBe('CHASING');
    expect(pursuit.position.x).toBeCloseTo(center.x + FLIGHT.maxSpeed * 0.85 * 0.1);
    expect(pursuit.bedPosition).toEqual(bed);
    const nearWall = { ...pursuit, position: { ...pursuit.position, x: ROOM.width - 5 } };
    expect(stepHuman(nearWall, far, 0.1).human.position.x).toBe(ROOM.width);
  });
});
