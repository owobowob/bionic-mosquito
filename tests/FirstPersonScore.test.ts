import { expect, it } from 'vitest';
import { SCORE } from '../src/config/constants';
import { calculateCurrentScore, createGameWorld, stepGameWorld } from '../src/core/GameWorld';

it('applies the current camera bonus to live and final score before clamping', () => {
  const idle = { moveDirection: { x: 0, y: 0, z: 0 }, dashPressed: false };
  const created = createGameWorld();
  const human = { ...created.humans[0], phase: 'CHASING' as const, rage: 99 };
  const world = { ...created, elapsedTime: 25, humans: [human],
    mosquito: { ...created.mosquito, position: human.position } };

  const first = stepGameWorld(world, { ...idle, firstPerson: true }, 0.01);
  const top = stepGameWorld(world, { ...idle, firstPerson: false }, 0.01);
  expect(first.currentScore).toBe(Math.round(top.currentScore * 1.5));
  expect(stepGameWorld(first, { ...idle, firstPerson: false }, 0.01).firstPerson).toBe(false);

  const victory = stepGameWorld(first, idle, 0.1);
  expect(victory.status).toBe('VICTORY_HELICOPTER');
  expect(victory.score).toBe(calculateCurrentScore(victory.elapsedTime, 0, 0, true));
  expect(stepGameWorld(victory, { ...idle, firstPerson: false }, 1).score).toBe(victory.score);
  expect(calculateCurrentScore(1, 0, 0, true)).toBe(SCORE.max);
  expect(calculateCurrentScore(100, 0, 0, true)).toBe(SCORE.min);
});
