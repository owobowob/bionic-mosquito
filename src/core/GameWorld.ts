import { HUMAN, ROOM, WORLD } from '../config/constants';
import {
  addRage, createHuman, getPartPosition, hearingIntensity, observeHarassment, stepHuman,
} from './HumanAI';
import type { BodyPart, HumanState } from './HumanAI';
import { createFlightState, distance, mosquitoPhysics } from './MosquitoPhysics';
import type { MosquitoFlightInput, MosquitoFlightState, Vector2 } from './MosquitoPhysics';

export type GameStatus = 'PLAYING' | 'VICTORY_HELICOPTER' | 'GAME_OVER';

interface HarassmentInput {
  readonly humanId: string;
  readonly part: BodyPart;
  readonly bite?: boolean;
}

export interface GameWorldInput extends MosquitoFlightInput {
  readonly harassment?: HarassmentInput;
}

export type WorldAction =
  | { readonly type: 'TURN'; readonly humanId: string }
  | { readonly type: 'SLAP'; readonly humanId: string; readonly part: BodyPart; readonly hit: boolean };

export interface GameWorldState {
  readonly level: number;
  readonly status: GameStatus;
  readonly animationTimer: number;
  readonly mosquito: MosquitoFlightState;
  readonly mosquitoHealth: number;
  readonly humans: readonly HumanState[];
  readonly targetHumanIds: readonly string[];
  readonly buzzVolume: number;
  readonly actions: readonly WorldAction[];
}

export interface GameWorldOptions {
  readonly level?: number;
  readonly mosquitoPosition?: Vector2;
  readonly humanPositions?: readonly Vector2[];
  readonly targetHumanIds?: readonly string[];
}

function defaultPositions(level: number): Vector2[] {
  const index = Math.min(level, WORLD.humanCountByLevel.length) - 1;
  const count = WORLD.humanCountByLevel[index];
  return Array.from({ length: count }, (_, i) => ({
    x: ROOM.width * (i + 1) / (count + 1),
    y: ROOM.height / 2,
  }));
}

function getBuzzVolume(position: Vector2, humans: readonly HumanState[]): number {
  const nearest = humans.reduce((minimum, human) =>
    human.phase === 'RAGE_QUIT' ? minimum : Math.min(minimum, distance(position, human.position)),
  Infinity);
  return hearingIntensity(nearest);
}

export function createGameWorld(options: GameWorldOptions = {}): GameWorldState {
  const level = options.level ?? 1;
  if (!Number.isSafeInteger(level) || level < 1) throw new RangeError('Level must be a positive integer');

  const positions = options.humanPositions ?? defaultPositions(level);
  if (positions.length === 0) throw new RangeError('A level needs at least one human');

  const humans = positions.map((position, index) => createHuman(`human-${index + 1}`, position));
  const targetHumanIds = [...(options.targetHumanIds ?? humans.map((human) => human.id))];
  if (!targetHumanIds.length || targetHumanIds.some((id) => !humans.some((human) => human.id === id))) {
    throw new RangeError('Victory targets must identify at least one configured human');
  }

  const mosquito = createFlightState(options.mosquitoPosition ?? { x: ROOM.width / 2, y: ROOM.height / 4 });
  return {
    level,
    status: 'PLAYING',
    animationTimer: 0,
    mosquito,
    mosquitoHealth: WORLD.mosquitoHealth,
    humans,
    targetHumanIds,
    buzzVolume: getBuzzVolume(mosquito.position, humans),
    actions: [],
  };
}

function applyHarassment(human: HumanState, mosquitoPosition: Vector2, event?: HarassmentInput): HumanState {
  if (event?.humanId !== human.id) return human;
  const separation = distance(mosquitoPosition, getPartPosition(human, event.part));
  if (separation > HUMAN.harassmentRadius) return human;
  return observeHarassment(human, event.part, event.bite === true && separation <= HUMAN.biteRadius);
}

export function stepGameWorld(state: GameWorldState, input: GameWorldInput, deltaSeconds: number): GameWorldState {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return state;

  let { mosquito, humans, status, mosquitoHealth, animationTimer } = state;
  const actions: WorldAction[] = [];
  let remaining = deltaSeconds;
  let harassment = input.harassment;

  while (remaining > 0 && status === 'PLAYING') {
    const seconds = Math.min(remaining, WORLD.maxStepSeconds);
    const positionBeforeMove = mosquito.position;
    mosquito = mosquitoPhysics.step(mosquito, input, seconds);
    humans = humans.map((human) => {
      const observed = applyHarassment(human, positionBeforeMove, harassment);
      const result = stepHuman(observed, mosquito.position, seconds);
      let next = result.human;
      for (const action of result.actions) {
        if (action.type === 'TURN') {
          actions.push({ ...action, humanId: human.id });
          continue;
        }
        const hit = distance(mosquito.position, getPartPosition(next, action.part)) <= HUMAN.slapRadius;
        actions.push({ ...action, humanId: human.id, hit });
        if (hit) {
          mosquitoHealth = Math.max(0, mosquitoHealth - WORLD.slapDamage);
          next = addRage(next, HUMAN.landedSlapRage);
        }
      }
      return next;
    });

    harassment = undefined;
    remaining -= seconds;
    const allTargetsQuit = state.targetHumanIds.every((id) =>
      humans.some((human) => human.id === id && human.phase === 'RAGE_QUIT'));
    if (allTargetsQuit) status = 'VICTORY_HELICOPTER';
    else if (mosquitoHealth === 0) status = 'GAME_OVER';
  }

  if (status === 'VICTORY_HELICOPTER') animationTimer += remaining;
  return {
    ...state,
    status,
    animationTimer,
    mosquito,
    mosquitoHealth,
    humans,
    buzzVolume: getBuzzVolume(mosquito.position, humans),
    actions,
  };
}
