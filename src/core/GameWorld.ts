import { FIRST_PERSON_SCORE_MULTIPLIER, getLevel, HUMAN, INITIAL_MOSQUITO_Z, ROOM, SCORE, WORLD } from '../config/constants';
import { addRage, createHuman, getSlapCenter, hearingIntensity, stepHuman } from './HumanAI';
import { findBiteTarget, proboscisTip } from './HumanBites';
import type { BiteTarget, FlightAim } from './HumanBites';
import type { HumanState, Quadrant } from './HumanAI';
import { clamp, createFlightState, distance, mosquitoPhysics } from './MosquitoPhysics';
import type { MosquitoFlightInput, MosquitoFlightState, Vector3 } from './MosquitoPhysics';

export type GameStatus = 'PLAYING' | 'VICTORY_HELICOPTER' | 'GAME_OVER';

export interface GameWorldInput extends MosquitoFlightInput {
  readonly bitePressed?: boolean;
  readonly aim?: FlightAim;
  readonly firstPerson?: boolean;
}

export type WorldAction =
  | { readonly type: 'TURN'; readonly humanId: string }
  | { readonly type: 'SLAP'; readonly humanId: string; readonly target: { readonly center: Vector3; readonly quadrant: Quadrant; readonly radius: number }; readonly hit: boolean };

export interface GameWorldState {
  readonly level: number;
  readonly status: GameStatus;
  readonly animationTimer: number;
  readonly elapsedTime: number;
  readonly successfulBites: number;
  readonly biteCooldownRemaining: number;
  readonly aim: FlightAim;
  readonly firstPerson: boolean;
  readonly canBiteTarget: BiteTarget | null;
  readonly score: number | null;
  readonly currentScore: number;
  readonly mosquito: MosquitoFlightState;
  readonly hp: number;
  readonly humans: readonly HumanState[];
  readonly targetHumanIds: readonly string[];
  readonly buzzVolume: number;
  readonly actions: readonly WorldAction[];
}

export interface GameWorldOptions {
  readonly level?: number;
  readonly mosquitoPosition?: Vector3;
  readonly humanPositions?: readonly Vector3[];
  readonly targetHumanIds?: readonly string[];
  readonly randomSeed?: number;
}

export function calculateCurrentScore(elapsedTime: number, successfulBites: number, hpLost: number, firstPerson = false): number {
  const speed = SCORE.speedBonus - SCORE.timePenaltyPerSecond * elapsedTime;
  const penalty = SCORE.penaltyPerHpLost * clamp(hpLost, 0, WORLD.maxHp);
  const total = SCORE.flawlessBase + speed + SCORE.perBite * successfulBites - penalty;
  return clamp(Math.round(total * (firstPerson ? FIRST_PERSON_SCORE_MULTIPLIER : 1)), SCORE.min, SCORE.max);
}

function defaultPositions(level: number): Vector3[] {
  const count = getLevel(level).humans;
  return Array.from({ length: count }, (_, i) => ({
    x: ROOM.width * (i + 1) / (count + 1),
    y: ROOM.height / 2,
    z: 0,
  }));
}

function nearestHuman(position: Vector3, humans: readonly HumanState[]) {
  let nearest: HumanState | undefined;
  let separation = Infinity;
  for (const human of humans) {
    if (human.phase === 'RAGE_QUIT') continue;
    const candidate = distance(position, human.position);
    if (candidate >= separation) continue;
    nearest = human;
    separation = candidate;
  }
  return { nearest, separation };
}

export function createGameWorld(options: GameWorldOptions = {}): GameWorldState {
  const level = options.level ?? 1;
  if (!Number.isSafeInteger(level) || level < 1) throw new RangeError('Level must be a positive integer');

  const positions = options.humanPositions ?? defaultPositions(level);
  if (positions.length === 0) throw new RangeError('A level needs at least one human');

  const seed = options.randomSeed ?? 1;
  const humans = positions.map((position, index) =>
    createHuman(`human-${index + 1}`, position, (seed + Math.imul(index, 2654435761)) >>> 0));
  const targetHumanIds = [...(options.targetHumanIds ?? humans.map((human) => human.id))];
  if (!targetHumanIds.length || targetHumanIds.some((id) => !humans.some((human) => human.id === id))) {
    throw new RangeError('Victory targets must identify at least one configured human');
  }

  const mosquito = createFlightState(options.mosquitoPosition ?? { x: ROOM.width / 2, y: ROOM.height / 4, z: INITIAL_MOSQUITO_Z });
  return {
    level, status: 'PLAYING', animationTimer: 0, elapsedTime: 0, successfulBites: 0,
    biteCooldownRemaining: 0, score: null, currentScore: calculateCurrentScore(0, 0, 0),
    firstPerson: false, aim: { yaw: 0, pitch: 0 }, canBiteTarget: findBiteTarget(humans, proboscisTip(mosquito.position, { yaw: 0, pitch: 0 })),
    mosquito, hp: WORLD.maxHp, humans, targetHumanIds,
    buzzVolume: hearingIntensity(nearestHuman(mosquito.position, humans).separation),
    actions: [],
  };
}

export function stepGameWorld(state: GameWorldState, input: GameWorldInput, deltaSeconds: number): GameWorldState {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return state;

  let { mosquito, humans, status, hp, animationTimer, elapsedTime, successfulBites, biteCooldownRemaining, score } = state;
  const actions: WorldAction[] = [];
  let remaining = deltaSeconds;
  let bitePressed = input.bitePressed;
  const aim = input.aim ?? state.aim;
  const firstPerson = status === 'PLAYING' ? input.firstPerson ?? state.firstPerson : state.firstPerson;
  const difficulty = getLevel(state.level).difficulty;

  while (remaining > 0 && status === 'PLAYING') {
    const seconds = Math.min(remaining, WORLD.maxStepSeconds);
    const beforeMove = mosquito.position;
    if (bitePressed && biteCooldownRemaining === 0) {
      const nearest = findBiteTarget(humans, proboscisTip(beforeMove, aim));
      if (nearest) {
        humans = humans.map((human) => human.id === nearest.humanId ? addRage(human, HUMAN.biteRage) : human);
        successfulBites++;
        hp = Math.min(WORLD.maxHp, hp + WORLD.biteHealing);
        biteCooldownRemaining = HUMAN.biteCooldown;
      }
    }
    bitePressed = false;
    biteCooldownRemaining = Math.max(0, biteCooldownRemaining - seconds);
    mosquito = mosquitoPhysics.step(mosquito, input, seconds);

    humans = humans.map((human) => {
      const result = stepHuman(human, mosquito.position, seconds, difficulty);
      let next = result.human;
      for (const action of result.actions) {
        if (action.type === 'TURN') {
          actions.push({ ...action, humanId: human.id });
          continue;
        }
        const { quadrant, radius } = action.target;
        const center = getSlapCenter(next.position, action.target);
        const hit = distance(mosquito.position, center) <= radius;
        actions.push({ type: 'SLAP', target: { center, quadrant, radius }, humanId: human.id, hit });
        if (hit) {
          hp = Math.max(0, hp - WORLD.slapDamage);
          next = addRage(next, HUMAN.landedSlapRage);
        }
      }
      return next;
    });

    elapsedTime += seconds;
    remaining -= seconds;
    const allTargetsQuit = state.targetHumanIds.every((id) =>
      humans.some((human) => human.id === id && human.phase === 'RAGE_QUIT'));
    if (hp === 0) {
      status = 'GAME_OVER';
    } else if (allTargetsQuit) {
      status = 'VICTORY_HELICOPTER';
      score = calculateCurrentScore(elapsedTime, successfulBites, WORLD.maxHp - hp, firstPerson);
    }
  }

  if (status === 'VICTORY_HELICOPTER') animationTimer += remaining;
  return {
    ...state, status, animationTimer, elapsedTime, successfulBites, biteCooldownRemaining, score, mosquito, hp, humans,
    aim, firstPerson, canBiteTarget: status === 'PLAYING' && biteCooldownRemaining === 0
      ? findBiteTarget(humans, proboscisTip(mosquito.position, aim)) : null,
    currentScore: score ?? calculateCurrentScore(elapsedTime, successfulBites, WORLD.maxHp - hp, firstPerson),
    buzzVolume: hearingIntensity(nearestHuman(mosquito.position, humans).separation),
    actions,
  };
}
