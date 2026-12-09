import { describe, expect, it } from 'vitest';
import { readScoreRecords, recordVictory } from '../src/ScoreRecords';

describe('score records', () => {
  it('persists independent best time and high score across runs', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
    };
    const first = recordVictory(readScoreRecords(storage), 16, 8800, storage);
    recordVictory(first, 13, 7000, storage);
    recordVictory(first, 19, 9300, storage);
    expect(readScoreRecords(storage)).toEqual({ bestTime: 13, highScore: 9300 });
  });

  it('ignores malformed data and retains session records when storage fails', () => {
    const storage = {
      getItem: () => '{invalid',
      setItem: () => { throw new Error('quota'); },
    };
    const empty = readScoreRecords(storage);
    expect(empty).toEqual({ bestTime: null, highScore: null });
    expect(recordVictory(empty, 12, 7500, storage)).toEqual({ bestTime: 12, highScore: 7500 });
  });
});
