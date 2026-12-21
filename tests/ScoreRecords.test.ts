import { describe, expect, it } from 'vitest';
import { readScoreRecords, recordVictory } from '../src/ScoreRecords';

describe('score records', () => {
  it('persists three independent records for each level', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
    };
    const submit = (level: number, elapsedTime: number, score: number, successfulBites: number) =>
      recordVictory(level, readScoreRecords(level, storage), { elapsedTime, score, successfulBites }, storage);
    submit(1, 16, 8800, 3);
    submit(1, 13, 7000, 2);
    submit(1, 19, 9300, 1);
    submit(1, 21, 6400, 5);
    submit(2, 22, 7100, 8);
    expect(readScoreRecords(1, storage)).toEqual({ bestTime: 13, bestScore: 9300, maxBites: 5 });
    expect(readScoreRecords(2, storage)).toEqual({ bestTime: 22, bestScore: 7100, maxBites: 8 });
    expect(readScoreRecords(3, storage)).toEqual({ bestTime: null, bestScore: null, maxBites: null });
  });

  it('ignores malformed data and retains session records when storage fails', () => {
    const storage = {
      getItem: () => '{invalid',
      setItem: () => { throw new Error('quota'); },
    };
    const empty = readScoreRecords(1, storage);
    expect(empty).toEqual({ bestTime: null, bestScore: null, maxBites: null });
    const next = recordVictory(1, empty, { elapsedTime: 12, score: 7500, successfulBites: 0 }, storage);
    expect(next).toEqual({ bestTime: 12, bestScore: 7500, maxBites: 0 });
    expect(recordVictory(1, next, { elapsedTime: 13, score: 7400, successfulBites: 2 }, storage))
      .toEqual({ bestTime: 12, bestScore: 7500, maxBites: 2 });
  });
});
