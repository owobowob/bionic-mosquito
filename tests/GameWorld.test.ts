import { describe, expect, it } from 'vitest';
import { HEARING, HUMAN, HUMAN_CHEST_OFFSET_Y, HUMAN_LYING_CHEST_Z, HUMAN_STANDING_CHEST_Z, PROBOSCIS_OFFSET, INITIAL_MOSQUITO_Z, SCORE, WORLD } from '../src/config/constants';
import { calculateCurrentScore, createGameWorld, stepGameWorld } from '../src/core/GameWorld';
import { BITE_PARTS, getBitePosition } from '../src/core/HumanBites';
import { getSlapCenter, getThreatProbabilities } from '../src/core/HumanAI';

const idle = { moveDirection: { x: 0, y: 0, z: 0 }, dashPressed: false };
const bed = { x: 400, y: 300, z: 0 };
const center = { ...bed, y: bed.y + HUMAN_CHEST_OFFSET_Y, z: HUMAN_LYING_CHEST_Z };
const far = { x: 0, y: 0, z: 0 };
const behindTip = (point: typeof center) => ({ ...point, y: point.y + PROBOSCIS_OFFSET });
const closeWorld = () => createGameWorld({ mosquitoPosition: center, humanPositions: [bed] });

describe('game world', () => {
  it('outputs zero beyond hearing range, interpolates, and saturates close up', () => {
    const silent = stepGameWorld(createGameWorld({ mosquitoPosition: far, humanPositions: [bed] }), idle, 1);
    expect(silent.buzzVolume).toBe(0);
    expect(silent.humans[0].rage).toBe(0);
    const middle = (HEARING.minDistance + HEARING.maxDistance) / 2;
    expect(createGameWorld({
      mosquitoPosition: center,
      humanPositions: [far, { x: center.x + middle, y: bed.y, z: 0 }],
    }).buzzVolume).toBeCloseTo(0.5);
    expect(closeWorld().buzzVolume).toBe(1);
    const first = stepGameWorld(closeWorld(), idle, 0.1);
    expect(first.humans[0].rage).toBeCloseTo(1.05);
    expect(stepGameWorld(first, idle, 0.1).humans[0].rage).toBeGreaterThan(first.humans[0].rage);
  });

  it('spawns at a safe altitude and ignores overhead mosquitoes beyond the hearing and bite spheres', () => {
    expect(createGameWorld().mosquito.position.z).toBe(INITIAL_MOSQUITO_Z);
    const world = createGameWorld({
      humanPositions: [bed], mosquitoPosition: { ...center, z: center.z + HEARING.maxDistance + 1 },
    });
    const overhead = stepGameWorld(world, { ...idle, bitePressed: true }, 1);
    expect(overhead.buzzVolume).toBe(0);
    expect(overhead.humans[0]).toMatchObject({ rage: 0, windUp: null });
    expect(overhead.successfulBites).toBe(0);
    const audible = createGameWorld({ humanPositions: [bed], mosquitoPosition: { ...center, z: center.z + 50 } });
    const noBite = stepGameWorld(audible, { ...idle, bitePressed: true }, 0.1);
    expect(noBite.buzzVolume).toBeGreaterThan(0);
    expect(noBite.humans[0].rage).toBeGreaterThan(0);
    expect(noBite.successfulBites).toBe(0);
  });

  it('resolves a raised slap sphere using height even when horizontal coordinates coincide', () => {
    const world = closeWorld();
    const windUp = {
      offsetX: 0, offsetY: 0, offsetZ: 55, radius: HUMAN.slapRadius, quadrant: 'BOTTOM_RIGHT' as const, progress: 0.999,
    };
    const resolve = (z: number) => stepGameWorld({
      ...world, mosquito: { ...world.mosquito, position: { ...center, z } },
      humans: [{ ...world.humans[0], windUp }],
    }, idle, 0.01);
    expect(resolve(center.z + 55 + HUMAN.slapRadius).hp).toBe(50);
    expect(resolve(center.z + 55 + HUMAN.slapRadius + 0.001).hp).toBe(100);
    expect(resolve(0).hp).toBe(100);
  });

  it('heals 50 HP on a successful bite and caps recovery at 100', () => {
    const initial = closeWorld();
    const world = { ...initial, mosquito: { ...initial.mosquito, position: behindTip(getBitePosition(initial.humans[0], 'HEAD')) } };
    const bite = { ...idle, bitePressed: true };
    const healed = stepGameWorld({ ...world, hp: 30 }, bite, 0.01);
    expect(healed.hp).toBe(80);
    expect(stepGameWorld({ ...world, hp: 80 }, bite, 0.01).hp).toBe(100);
    expect(stepGameWorld(healed, bite, 0.01).hp).toBe(80);
    const far = createGameWorld({ mosquitoPosition: { ...center, z: 200 }, humanPositions: [bed] });
    expect(stepGameWorld({ ...far, hp: 30 }, bite, 0.01).hp).toBe(30);
  });

  it('allows only the five bite points and disables bites while waking up', () => {
    const world = closeWorld();
    const human = world.humans[0];
    const tryBite = (position: typeof center, phase = human.phase) => stepGameWorld({
      ...world, hp: 50, humans: [{ ...human, phase }], mosquito: { ...world.mosquito, position: behindTip(position) },
    }, { ...idle, bitePressed: true }, 0.01);
    for (const part of BITE_PARTS) {
      const point = getBitePosition(human, part);
      const hit = tryBite(point);
      expect(hit.successfulBites).toBe(1);
      expect(hit.hp).toBe(100);
      expect(tryBite(point, 'WAKING_UP').hp).toBe(50);
    }
    expect(tryBite(center).successfulBites).toBe(0);
    expect(tryBite({ ...center, z: center.z - 10 }).successfulBites).toBe(0);
  });

  it('counts bites and adds rage while spatial learning stays independent of bites', () => {
    expect(createGameWorld({ level: 1 }).humans).toHaveLength(1);
    expect(createGameWorld({ level: 2 }).humans).toHaveLength(2);
    const world = createGameWorld({
      mosquitoPosition: behindTip({ x: center.x - 2, y: center.y - 42.7, z: center.z + 8.4 }), humanPositions: [bed, far],
    });
    const bite = { ...idle, bitePressed: true };
    const result = stepGameWorld(world, bite, 0.1);
    expect(result.successfulBites).toBe(1);
    expect(result.humans[0].rage).toBeGreaterThanOrEqual(HUMAN.biteRage);
    const withoutBite = stepGameWorld(world, idle, 0.1);
    expect(withoutBite.successfulBites).toBe(0);
    expect(result.humans[0].rage - withoutBite.humans[0].rage).toBeCloseTo(HUMAN.biteRage);
    expect(result.humans[0].threatWeights).toEqual(withoutBite.humans[0].threatWeights);
    expect(getThreatProbabilities(result.humans[0]).TOP_LEFT).toBeGreaterThan(0.25);
    expect(getThreatProbabilities(result.humans[1]).TOP_LEFT).toBe(0.25);
    expect(stepGameWorld(result, bite, 0.1).successfulBites).toBe(1);
    const outOfRange = createGameWorld({
      mosquitoPosition: { x: center.x + 100, y: center.y, z: center.z }, humanPositions: [bed],
    });
    expect(stepGameWorld(outOfRange, bite, 0.1).successfulBites).toBe(0);
  });

  it('expands the telegraph before applying a single 50 HP hit at full radius', () => {
    const started = stepGameWorld(closeWorld(), idle, WORLD.maxStepSeconds);
    const growing = stepGameWorld(started, idle, 0.3);
    const windUp = growing.humans[0].windUp!;
    expect(windUp.progress).toBeGreaterThan(0);
    expect(windUp.progress).toBeLessThan(1);
    expect(windUp.offsetX).toBe(started.humans[0].windUp?.offsetX);
    expect(windUp.offsetY).toBe(started.humans[0].windUp?.offsetY);
    expect(growing.hp).toBe(100);
    expect(growing.actions).toEqual([]);

    const impact = stepGameWorld(growing, idle, 0.7);
    expect(impact.hp).toBe(50);
    expect(impact.actions).toContainEqual({
      type: 'SLAP', humanId: 'human-1', hit: true,
      target: { center: getSlapCenter(center, windUp), quadrant: windUp.quadrant, radius: windUp.radius },
    });
    expect(impact.humans[0].windUp).toBeNull();
    expect(stepGameWorld(impact, idle, 0.1).hp).toBe(50);
  });

  it('counts the full circle boundary as a hit and the point just outside as a miss', () => {
    const world = closeWorld();
    const human = world.humans[0];
    const target = { offsetX: 0, offsetY: 0, offsetZ: 0, radius: HUMAN.slapRadius, quadrant: 'BOTTOM_RIGHT' as const };
    const resolve = (offset: number) => stepGameWorld({
      ...world,
      mosquito: { ...world.mosquito, position: { x: center.x + offset, y: center.y, z: center.z } },
      humans: [{ ...human, windUp: { ...target, progress: 0.999 } }],
    }, idle, 0.01);
    expect(resolve(target.radius).hp).toBe(50);
    expect(resolve(target.radius + 0.001).hp).toBe(100);
  });

  it('resolves the telegraph at impact, records misses, and clamps fatal damage to zero', () => {
    const started = stepGameWorld(closeWorld(), idle, WORLD.maxStepSeconds);
    const human = started.humans[0];
    const ready = { ...started, humans: [{ ...human, windUp: { ...human.windUp!, progress: 0.999 } }] };
    const miss = stepGameWorld({ ...ready, mosquito: { ...ready.mosquito, position: far } }, idle, 0.01);
    expect(miss.hp).toBe(100);
    expect(miss.actions[0]).toMatchObject({ type: 'SLAP', hit: false });
    const first = stepGameWorld(ready, idle, 0.01);
    expect(first.hp).toBe(50);
    expect(first.status).toBe('PLAYING');
    const hit = stepGameWorld({
      ...first, humans: [{ ...first.humans[0], windUp: ready.humans[0].windUp }],
    }, idle, 0.01);
    expect(hit.hp).toBe(0);
    expect(hit.status).toBe('GAME_OVER');
    expect(hit.score).toBeNull();
  });

  it('moves an active slap with the chaser and resolves impact at the shifted center', () => {
    const world = createGameWorld({
      mosquitoPosition: { x: center.x + 60, y: center.y, z: HUMAN_STANDING_CHEST_Z }, humanPositions: [bed],
    });
    const windUp = { offsetX: 25, offsetY: 0, offsetZ: 0, radius: HUMAN.slapRadius, quadrant: 'BOTTOM_RIGHT' as const, progress: 0.94 };
    const attacker = { ...world.humans[0], phase: 'CHASING' as const, rage: 90, windUp,
      position: { ...center, z: HUMAN_STANDING_CHEST_Z } };
    const growing = stepGameWorld({ ...world, humans: [attacker] }, idle, 0.01);
    const human = growing.humans[0];
    expect(human.windUp?.progress).toBeGreaterThan(windUp.progress);
    expect(getSlapCenter(human.position, human.windUp!).x - getSlapCenter(center, windUp).x)
      .toBeCloseTo(human.position.x - center.x);
    expect(growing.hp).toBe(100);
    const impact = stepGameWorld(growing, idle, WORLD.maxStepSeconds);
    expect(impact.hp).toBe(50);
    expect(impact.actions[0]).toMatchObject({
      type: 'SLAP', hit: true,
      target: { center: getSlapCenter(impact.humans[0].position, windUp) },
    });
  });

  it('updates the live score before victory and includes damage in the same step', () => {
    const world = closeWorld();
    const waiting = stepGameWorld(world, idle, 0.25);
    expect(waiting.score).toBeNull();
    expect(waiting.currentScore).toBeLessThan(world.currentScore);
    const windUp = { offsetX: 0, offsetY: 0, offsetZ: 0, radius: HUMAN.slapRadius, quadrant: 'BOTTOM_RIGHT' as const, progress: 0.999 };
    const hit = stepGameWorld({ ...waiting, humans: [{ ...waiting.humans[0], windUp }] }, idle, 0.01);
    expect(hit.currentScore).toBe(calculateCurrentScore(hit.elapsedTime, 0, 50));
    const position = behindTip(getBitePosition(waiting.humans[0], 'HEAD'));
    const bite = stepGameWorld({ ...waiting, mosquito: { ...waiting.mosquito, position } }, { ...idle, bitePressed: true }, 0.01);
    expect(bite.currentScore).toBe(calculateCurrentScore(bite.elapsedTime, 1, 0));
  });

  it('requires all targets, freezes elapsed time and awards a score at victory', () => {
    const world = createGameWorld({ mosquitoPosition: center, humanPositions: [bed, far] });
    const prepared = { ...world, humans: [{ ...world.humans[0], phase: 'CHASING' as const, rage: 99 }, world.humans[1]] };
    const ongoing = stepGameWorld(prepared, idle, 0.1);
    expect(ongoing.humans[0].phase).toBe('RAGE_QUIT');
    expect(ongoing.status).toBe('PLAYING');
    const victory = stepGameWorld({
      ...prepared, successfulBites: 2, targetHumanIds: [world.humans[0].id],
    }, idle, 0.1);
    expect(victory.status).toBe('VICTORY_HELICOPTER');
    expect(victory.score).toBe(calculateCurrentScore(victory.elapsedTime, 2, WORLD.maxHp - victory.hp));
    expect(victory.elapsedTime + victory.animationTimer).toBeCloseTo(0.1);
    const animation = stepGameWorld(victory, idle, 0.5);
    expect(animation.animationTimer).toBeCloseTo(victory.animationTimer + 0.5);
    expect(animation).toMatchObject({ elapsedTime: victory.elapsedTime, score: victory.score });
  });

  it('deducts 35 points per HP lost, rewards speed and bites, and clamps both ends', () => {
    expect(calculateCurrentScore(20, 2, 0)).toBe(6700);
    expect(calculateCurrentScore(20, 2, 50)).toBe(4950);
    expect(calculateCurrentScore(20, 2, 100)).toBe(3200);
    expect(calculateCurrentScore(19, 2, 50)).toBe(5130);
    expect(calculateCurrentScore(20, 3, 50)).toBe(5600);
    expect(calculateCurrentScore(120, 0, 0)).toBe(SCORE.min);
    expect(calculateCurrentScore(1, 8, 0)).toBe(SCORE.max);
  });
});
