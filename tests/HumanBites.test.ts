import { describe, expect, it } from 'vitest';
import { MOSQUITO_NECK_OFFSET, PROBOSCIS_OFFSET } from '../src/config/constants';
import { createGameWorld, stepGameWorld } from '../src/core/GameWorld';
import { biteRegion, proboscisTip, segmentDistance } from '../src/core/HumanBites';

const input = { moveDirection: { x: 0, y: 0, z: 0 }, dashPressed: false };
const world = createGameWorld();
const human = world.humans[0];

describe('proboscis and limb capsules', () => {
  it('checks the shortest segment distance and clamps beyond its endpoints', () => {
    const start = { x: 0, y: 0, z: 0 };
    const end = { x: 10, y: 0, z: 0 };
    expect(segmentDistance({ x: 5, y: 3, z: 4 }, start, end)).toBe(5);
    expect(segmentDistance({ x: 13, y: 0, z: 0 }, start, end)).toBe(3);
    expect(segmentDistance(end, start, start)).toBe(10);
  });

  it('uses pitch and yaw to place the tip in the direction of the view', () => {
    const start = { x: 200, y: 200, z: 100 };
    const tip = proboscisTip(start, { yaw: Math.PI / 2, pitch: Math.PI / 4 });
    const reach = PROBOSCIS_OFFSET - MOSQUITO_NECK_OFFSET;
    expect(tip.x).toBeCloseTo(start.x - MOSQUITO_NECK_OFFSET - reach * Math.SQRT1_2);
    expect(tip.y).toBeCloseTo(start.y);
    expect(tip.z).toBeCloseTo(start.z + reach * Math.SQRT1_2);
  });

  it.each(['LEFT_HAND', 'RIGHT_HAND', 'LEFT_FOOT', 'RIGHT_FOOT'] as const)(
    'finds and bites the middle of %s when the tip faces it',
    (part) => {
      const { start, end } = biteRegion(human, part);
      const midpoint = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2, z: (start.z + end.z) / 2 };
      const positioned = { ...world, hp: 50,
        mosquito: { ...world.mosquito, position: { ...midpoint, x: midpoint.x + PROBOSCIS_OFFSET } } };
      const aim = { yaw: Math.PI / 2, pitch: 0 };
      const ready = stepGameWorld(positioned, { ...input, aim }, 0.001);
      expect(ready.canBiteTarget).toEqual({ humanId: human.id, part });
      const hit = stepGameWorld(ready, { ...input, aim, bitePressed: true }, 0.001);
      expect(hit.successfulBites).toBe(1);
      expect(hit.hp).toBe(100);
      expect(hit.canBiteTarget).toBeNull();
      const miss = stepGameWorld(positioned, { ...input, aim: { ...aim, yaw: -Math.PI / 2 }, bitePressed: true }, 0.001);
      expect(miss.successfulBites).toBe(0);
      expect(miss.canBiteTarget).toBeNull();
    },
  );
});
