import { DASH, FLIGHT, ROOM, ROOM_HEIGHT } from '../config/constants';

export interface Vector3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface MosquitoFlightState {
  readonly position: Vector3;
  readonly velocity: Vector3;
  readonly dashRemaining: number;
  readonly dashCooldownRemaining: number;
  readonly dashWasPressed: boolean;
}

export interface MosquitoFlightInput {
  readonly moveDirection: Vector3;
  readonly dashPressed: boolean;
}

export interface MosquitoPhysics {
  step(
    state: MosquitoFlightState,
    input: MosquitoFlightInput,
    deltaSeconds: number,
  ): MosquitoFlightState;
}

const zero: Vector3 = { x: 0, y: 0, z: 0 };

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function distance(a: Vector3, b: Vector3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function scale(vector: Vector3, factor: number): Vector3 {
  return { x: vector.x * factor, y: vector.y * factor, z: vector.z * factor };
}

function normalize(vector: Vector3): Vector3 {
  const length = Math.hypot(vector.x, vector.y, vector.z);
  return length > 0 ? scale(vector, 1 / length) : zero;
}

function limitSpeed(velocity: Vector3): Vector3 {
  const speed = Math.hypot(velocity.x, velocity.y, velocity.z);
  const verticalSpeed = Math.abs(velocity.z);
  const factor = Math.min(1, FLIGHT.maxSpeed / speed, FLIGHT.maxVerticalSpeed / verticalSpeed);
  return factor < 1 ? scale(velocity, factor) : velocity;
}

function clampPosition(position: Vector3): Vector3 {
  return {
    x: clamp(position.x, 0, ROOM.width),
    y: clamp(position.y, 0, ROOM.height),
    z: clamp(position.z, 0, ROOM_HEIGHT),
  };
}

export function createFlightState(position: Vector3): MosquitoFlightState {
  return {
    position: clampPosition(position),
    velocity: zero,
    dashRemaining: 0,
    dashCooldownRemaining: 0,
    dashWasPressed: false,
  };
}

function move(position: Vector3, velocity: Vector3, seconds: number) {
  const next = clampPosition({
    x: position.x + velocity.x * seconds,
    y: position.y + velocity.y * seconds,
    z: position.z + velocity.z * seconds,
  });
  const atWall = (coordinate: number, component: number, max: number) =>
    (coordinate === 0 && component < 0) || (coordinate === max && component > 0);
  return {
    position: next,
    velocity: {
      x: atWall(next.x, velocity.x, ROOM.width) ? 0 : velocity.x,
      y: atWall(next.y, velocity.y, ROOM.height) ? 0 : velocity.y,
      z: atWall(next.z, velocity.z, ROOM_HEIGHT) ? 0 : velocity.z,
    },
  };
}

export const mosquitoPhysics: MosquitoPhysics = {
  step(state, input, deltaSeconds) {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return state;

    const direction = normalize(input.moveDirection);
    let { position, velocity, dashRemaining, dashCooldownRemaining } = state;
    const canDash = dashRemaining === 0 && dashCooldownRemaining === 0;
    if (canDash && input.dashPressed && !state.dashWasPressed) {
      const heading = direction === zero ? normalize(velocity) : direction;
      if (heading !== zero) {
        velocity = scale(heading, DASH.speed);
        dashRemaining = DASH.duration;
      }
    }

    const dashTime = Math.min(dashRemaining, deltaSeconds);
    if (dashTime > 0) {
      ({ position, velocity } = move(position, velocity, dashTime));
      dashRemaining -= dashTime;
      if (dashRemaining === 0) {
        dashCooldownRemaining = DASH.cooldown;
        velocity = limitSpeed(velocity);
      }
    }

    const flightTime = deltaSeconds - dashTime;
    if (flightTime > 0) {
      const retained = Math.exp(-FLIGHT.damping * flightTime);
      const gained = FLIGHT.acceleration / FLIGHT.damping * (1 - retained);
      velocity = limitSpeed({
        x: velocity.x * retained + direction.x * gained,
        y: velocity.y * retained + direction.y * gained,
        z: velocity.z * retained + direction.z * gained,
      });
      ({ position, velocity } = move(position, velocity, flightTime));
      dashCooldownRemaining = Math.max(0, dashCooldownRemaining - flightTime);
    }
    return { position, velocity, dashRemaining, dashCooldownRemaining, dashWasPressed: input.dashPressed };
  },
};
