import { describe, expect, it } from 'vitest';
import { HEARING, HUMAN, WORLD } from '../src/config/constants';
import { createGameWorld, stepGameWorld } from '../src/core/GameWorld';
import { getThreatProbabilities } from '../src/core/HumanAI';

const idle = { moveDirection: { x: 0, y: 0 }, dashPressed: false };
const center = { x: 400, y: 300 };
const far = { x: 0, y: 0 };

describe('game world', () => {
  it('outputs zero beyond hearing range, interpolates, and saturates close up', () => {
    const silent = stepGameWorld(createGameWorld({ mosquitoPosition: far, humanPositions: [center] }), idle, 1);
    expect(silent.buzzVolume).toBe(0);
    expect(silent.humans[0].rage).toBe(0);
    const middle = (HEARING.minDistance + HEARING.maxDistance) / 2;
    expect(createGameWorld({
      mosquitoPosition: center,
      humanPositions: [far, { x: center.x + middle, y: center.y }],
    }).buzzVolume).toBeCloseTo(0.5);
    const close = createGameWorld({ mosquitoPosition: center, humanPositions: [center] });
    expect(close.buzzVolume).toBe(1);
    const first = stepGameWorld(close, idle, 1);
    expect(first.humans[0].rage).toBeGreaterThan(0);
    expect(stepGameWorld(first, idle, 1).humans[0].rage).toBeGreaterThan(first.humans[0].rage);
  });

  it('configures multiple people and keeps their learning independent', () => {
    expect(createGameWorld({ level: 1 }).humans).toHaveLength(1);
    expect(createGameWorld({ level: 2 }).humans).toHaveLength(2);
    const world = createGameWorld({ mosquitoPosition: center, humanPositions: [center, far] });
    const next = stepGameWorld(world, {
      ...idle, harassment: { humanId: world.humans[0].id, part: 'HEAD', bite: true },
    }, 0.01);
    expect(getThreatProbabilities(next.humans[0]).HEAD).toBeGreaterThan(0.25);
    expect(getThreatProbabilities(next.humans[1]).HEAD).toBe(0.25);
  });

  it('wins only after all required humans reach 100 and then advances animation time', () => {
    const world = createGameWorld({ mosquitoPosition: center, humanPositions: [center, far] });
    const prepared = { ...world, humans: world.humans.map((human, i) => ({
      ...human, rage: i === 0 ? 99 : 0,
    })) };
    const ongoing = stepGameWorld(prepared, idle, 0.1);
    expect(ongoing.humans[0]).toMatchObject({ rage: 100, phase: 'RAGE_QUIT' });
    expect(ongoing.status).toBe('PLAYING');
    const victory = stepGameWorld({ ...prepared, targetHumanIds: [world.humans[0].id] }, idle, 0.1);
    expect(victory.status).toBe('VICTORY_HELICOPTER');
    expect(stepGameWorld(victory, idle, 0.5).animationTimer).toBeGreaterThanOrEqual(0.5);
    const everybody = { ...ongoing, humans: ongoing.humans.map((human) => ({
      ...human, phase: 'RAGE_QUIT' as const, rage: 100,
    })) };
    expect(stepGameWorld(everybody, idle, 0.1).status).toBe('VICTORY_HELICOPTER');
  });

  it('applies damage and rage on a landed slap and ends the game at zero health', () => {
    const world = createGameWorld({
      mosquitoPosition: { x: center.x, y: center.y + HUMAN.partOffsets.HEAD.y },
      humanPositions: [center],
    });
    const attacker = { ...world.humans[0], phase: 'SLAPPING' as const, rage: 65, actionProgress: 0.99 };
    const hit = stepGameWorld({ ...world, mosquitoHealth: 1, humans: [attacker] }, idle, 0.1);
    expect(hit.status).toBe('GAME_OVER');
    expect(hit.mosquitoHealth).toBe(0);
    expect(hit.humans[0].rage).toBeGreaterThan(65 + HUMAN.hearingRagePerSecond * 0.1);
    expect(hit.actions).toContainEqual({ type: 'SLAP', part: 'HEAD', humanId: attacker.id, hit: true });
    expect(createGameWorld().mosquitoHealth).toBe(WORLD.mosquitoHealth);
  });

  it('counts a bite only inside bite range and ignores distant harassment', () => {
    const target = { x: center.x, y: center.y + HUMAN.partOffsets.HEAD.y };
    const sample = (offset: number) => stepGameWorld(createGameWorld({
      mosquitoPosition: { x: target.x + offset, y: target.y },
      humanPositions: [center],
    }), { ...idle, harassment: { humanId: 'human-1', part: 'HEAD', bite: true } }, 0.01);

    expect(sample(0).humans[0].rage).toBeGreaterThanOrEqual(HUMAN.biteRage);
    const nearby = sample(HUMAN.biteRadius + 1).humans[0];
    expect(nearby.rage).toBeLessThan(HUMAN.biteRage);
    expect(getThreatProbabilities(nearby).HEAD).toBeGreaterThan(0.25);
    expect(getThreatProbabilities(sample(HUMAN.harassmentRadius + 1).humans[0]).HEAD).toBe(0.25);
  });

  it('records missed slaps without damage and stops simulating after victory', () => {
    const world = createGameWorld({ mosquitoPosition: far, humanPositions: [center] });
    const attacker = { ...world.humans[0], phase: 'SLAPPING' as const, rage: 65, actionProgress: 0.99 };
    const miss = stepGameWorld({ ...world, humans: [attacker] }, idle, 0.1);
    expect(miss.actions).toEqual([{ type: 'SLAP', part: 'HEAD', humanId: attacker.id, hit: false }]);
    expect(miss.mosquitoHealth).toBe(world.mosquitoHealth);

    const close = createGameWorld({ mosquitoPosition: center, humanPositions: [center] });
    const victory = stepGameWorld({
      ...close, humans: [{ ...close.humans[0], rage: 99 }],
    }, idle, 0.1);
    const animation = stepGameWorld(victory, { moveDirection: { x: 1, y: 0 }, dashPressed: true }, 1);
    expect(animation.mosquito).toEqual(victory.mosquito);
    expect(animation.buzzVolume).toBe(0);
    expect(animation.animationTimer).toBeCloseTo(victory.animationTimer + 1);
  });
});
