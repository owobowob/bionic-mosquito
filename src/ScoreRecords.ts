import { SCORE } from './config/constants';

export interface ScoreRecords {
  readonly bestTime: number | null;
  readonly highScore: number | null;
}

type RecordStorage = Pick<Storage, 'getItem' | 'setItem'>;

const key = 'bionic-mosquito.score-records.v1';
const empty: ScoreRecords = { bestTime: null, highScore: null };

export function readScoreRecords(storage?: RecordStorage): ScoreRecords {
  try {
    const raw = storage?.getItem(key);
    if (!raw) return empty;
    const data = JSON.parse(raw) as Partial<ScoreRecords> | null;
    const time = data?.bestTime;
    const score = data?.highScore;
    return {
      bestTime: typeof time === 'number' && Number.isFinite(time) && time >= 0 ? time : null,
      highScore: typeof score === 'number' && Number.isInteger(score) && score >= SCORE.min && score <= SCORE.max
        ? score : null,
    };
  } catch {
    return empty;
  }
}

export function recordVictory(
  previous: ScoreRecords, elapsedTime: number, score: number, storage?: RecordStorage,
): ScoreRecords {
  const latest = readScoreRecords(storage);
  const next = {
    bestTime: Math.min(previous.bestTime ?? Infinity, latest.bestTime ?? Infinity, elapsedTime),
    highScore: Math.max(previous.highScore ?? 0, latest.highScore ?? 0, score),
  };
  try {
    storage?.setItem(key, JSON.stringify(next));
  } catch {
    // Keep the session records when browser storage is blocked or full.
  }
  return next;
}
