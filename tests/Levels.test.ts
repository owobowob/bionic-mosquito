import { describe, expect, it } from 'vitest';
import { HUMAN, HUMAN_CHEST_OFFSET_Y, HUMAN_LYING_CHEST_Z, HUMAN_STANDING_CHEST_Z, ROOM, WORLD } from '../src/config/constants';
import { createGameWorld, stepGameWorld } from '../src/core/GameWorld';
import { readScoreRecords, recordVictory } from '../src/ScoreRecords';

const idle = { moveDirection: { x: 0, y: 0, z: 0 }, dashPressed: false };
const bed = { x: ROOM.width / 2, y: ROOM.height / 2, z: 0 };

describe('five-level campaign', () => {
  it('configures the requested number of distinct targets in each room', () => {
    for (const [index, count] of [1, 2, 2, 3, 4].entries()) {
      const world = createGameWorld({ level: index + 1 });
      expect(world.humans).toHaveLength(count);
      expect(new Set(world.targetHumanIds)).toHaveLength(count);
      expect(new Set(world.humans.map(({ position }) => position.x)).size).toBe(count);
    }
  });

  it('applies faster wind-up and rage decay only on the alert difficulty', () => {
    const options = { humanPositions: [bed], mosquitoPosition: { x: bed.x + 80, y: bed.y + HUMAN_CHEST_OFFSET_Y, z: HUMAN_LYING_CHEST_Z } };
    const compare = (level: number) => stepGameWorld(createGameWorld({ ...options, level }), idle, 0.2);
    expect(compare(3).humans[0].windUp!.progress).toBeGreaterThan(compare(2).humans[0].windUp!.progress);
    const decayed = (level: number) => {
      const world = createGameWorld({ level, humanPositions: [bed], mosquitoPosition: { x: 0, y: 0, z: 0 } });
      return stepGameWorld({ ...world, humans: [{ ...world.humans[0], rage: 40 }] }, idle, 1).humans[0].rage;
    };
    expect(decayed(3)).toBeLessThan(decayed(2));
  });

  it('accelerates threat learning and slap recovery in Level 5 while retaining chase speed', () => {
    const sample = (level: number) => {
      const world = createGameWorld({ level, humanPositions: [bed], mosquitoPosition: { x: bed.x + 65, y: bed.y + HUMAN_CHEST_OFFSET_Y, z: HUMAN_STANDING_CHEST_Z } });
      return stepGameWorld({
        ...world, humans: [{ ...world.humans[0], phase: 'CHASING', rage: HUMAN.chaseThreshold + 5, slapCooldown: 1,
          position: { ...world.humans[0].position, z: HUMAN_STANDING_CHEST_Z } }],
      }, idle, WORLD.maxStepSeconds).humans[0];
    };
    const normal = sample(4);
    const ultimate = sample(5);
    expect(ultimate.position.x).toBe(normal.position.x);
    expect(ultimate.threatWeights.BOTTOM_RIGHT).toBeGreaterThan(normal.threatWeights.BOTTOM_RIGHT);
    expect(ultimate.slapCooldown).toBeLessThan(normal.slapCooldown);
  });

  it('reads and writes independent records through Level 5', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value); },
    };
    for (let level = 1; level <= 5; level++) {
      recordVictory(level, readScoreRecords(level, storage), {
        score: 5000 + level, elapsedTime: 20 + level, successfulBites: level,
      }, storage);
    }
    for (let level = 1; level <= 5; level++) {
      expect(readScoreRecords(level, storage)).toEqual({
        bestScore: 5000 + level, bestTime: 20 + level, maxBites: level,
      });
    }
  });
});
