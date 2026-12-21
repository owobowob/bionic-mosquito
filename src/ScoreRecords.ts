import { SCORE } from './config/constants';

export interface ScoreRecords {
  readonly bestScore: number | null;
  readonly bestTime: number | null;
  readonly maxBites: number | null;
}

type RecordStorage = Pick<Storage, 'getItem' | 'setItem'>;
const empty: ScoreRecords = { bestScore: null, bestTime: null, maxBites: null };
const key = (levelId: number) => 'bionic-mosquito.score-records.v2.level-' + levelId;

export function readScoreRecords(levelId: number, storage?: RecordStorage): ScoreRecords {
  try {
    const raw = storage?.getItem(key(levelId));
    if (!raw) return empty;
    const data = JSON.parse(raw) as Partial<ScoreRecords> | null;
    const score = data?.bestScore;
    const time = data?.bestTime;
    const bites = data?.maxBites;
    return {
      bestScore: typeof score === 'number' && Number.isInteger(score) && score >= SCORE.min && score <= SCORE.max
        ? score : null,
      bestTime: typeof time === 'number' && Number.isFinite(time) && time >= 0 ? time : null,
      maxBites: typeof bites === 'number' && Number.isSafeInteger(bites) && bites >= 0 ? bites : null,
    };
  } catch {
    return empty;
  }
}

interface VictoryResult {
  readonly elapsedTime: number;
  readonly score: number;
  readonly successfulBites: number;
}

export function recordVictory(
  levelId: number, previous: ScoreRecords, result: VictoryResult, storage?: RecordStorage,
): ScoreRecords {
  const latest = readScoreRecords(levelId, storage);
  const next = {
    bestTime: Math.min(previous.bestTime ?? Infinity, latest.bestTime ?? Infinity, result.elapsedTime),
    bestScore: Math.max(previous.bestScore ?? 0, latest.bestScore ?? 0, result.score),
    maxBites: Math.max(previous.maxBites ?? 0, latest.maxBites ?? 0, result.successfulBites),
  };
  try {
    storage?.setItem(key(levelId), JSON.stringify(next));
  } catch {
    // The caller retains these session records if storage is unavailable.
  }
  return next;
}
