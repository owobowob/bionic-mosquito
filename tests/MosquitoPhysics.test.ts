import { describe, expect, it } from 'vitest';
import { DASH, FLIGHT, ROOM, ROOM_HEIGHT } from '../src/config/constants';
import { createFlightState, mosquitoPhysics } from '../src/core/MosquitoPhysics';

const right = { moveDirection: { x: 1, y: 0, z: 0 }, dashPressed: false };
const idle = { moveDirection: { x: 0, y: 0, z: 0 }, dashPressed: false };
const center = () => createFlightState({ x: 400, y: 300, z: 0 });
const speed = ({ velocity }: ReturnType<typeof center>) => Math.hypot(velocity.x, velocity.y, velocity.z);

describe('mosquito flight', () => {
  it('normalizes diagonal movement and caps normal speed', () => {
    const straight = mosquitoPhysics.step(center(), right, 0.25);
    const diagonal = mosquitoPhysics.step(center(), {
      ...right, moveDirection: { x: -1, y: -1, z: 0 },
    }, 0.25);
    expect(speed(diagonal)).toBeCloseTo(speed(straight));
    expect(diagonal.velocity.x).toBeCloseTo(diagonal.velocity.y);
    expect(speed(mosquitoPhysics.step(center(), right, 1))).toBeCloseTo(FLIGHT.maxSpeed);
  });

  it('retains momentum while damping it after input is released', () => {
    const moving = mosquitoPhysics.step(center(), right, 0.15);
    const coasting = mosquitoPhysics.step(moving, idle, 0.1);
    expect(coasting.position.x).toBeGreaterThan(moving.position.x);
    expect(speed(coasting)).toBeGreaterThan(0);
    expect(speed(coasting)).toBeLessThan(speed(moving));
  });

  it('expires mid-step, enforces cooldown, and requires a fresh dash press', () => {
    const dash = { ...right, dashPressed: true };
    const started = mosquitoPhysics.step(center(), dash, 0.05);
    expect(speed(started)).toBeCloseTo(DASH.speed);
    expect(started.dashRemaining).toBeCloseTo(DASH.duration - 0.05);
    const expired = mosquitoPhysics.step(started, idle, DASH.duration);
    expect(expired.dashRemaining).toBe(0);
    expect(speed(expired)).toBeLessThanOrEqual(FLIGHT.maxSpeed);
    expect(expired.dashCooldownRemaining).toBeGreaterThan(0);
    const blocked = mosquitoPhysics.step(expired, dash, 0.01);
    expect(blocked.dashRemaining).toBe(0);
    const held = mosquitoPhysics.step(blocked, dash, DASH.cooldown);
    expect(held.dashCooldownRemaining).toBe(0);
    expect(held.dashRemaining).toBe(0);
    expect(mosquitoPhysics.step(mosquitoPhysics.step(held, idle, 0.01), dash, 0.01)
      .dashRemaining).toBeGreaterThan(0);
  });

  it('clamps ceiling and floor and cancels only outward axis velocity', () => {
    const up = { moveDirection: { x: 1, y: 0, z: 1 }, dashPressed: false };
    const ceiling = mosquitoPhysics.step(createFlightState({ x: 400, y: 300, z: ROOM_HEIGHT - 1 }), up, 0.1);
    expect(ceiling.position.z).toBe(ROOM_HEIGHT);
    expect(ceiling.velocity.z).toBe(0);
    expect(ceiling.velocity.x).toBeGreaterThan(0);
    const down = { moveDirection: { x: 0, y: 0, z: -1 }, dashPressed: false };
    const floor = mosquitoPhysics.step(createFlightState({ x: 400, y: 300, z: 1 }), down, 0.1);
    expect(floor.position.z).toBe(0);
    expect(floor.velocity.z).toBe(0);
    const ascending = mosquitoPhysics.step(center(), { ...down, moveDirection: { x: 0, y: 0, z: 1 } }, 1);
    expect(ascending.velocity.z).toBe(FLIGHT.maxVerticalSpeed);
  });

  it('clamps both room corners and clears outward velocity at a wall', () => {
    const corner = mosquitoPhysics.step(createFlightState({ x: 799, y: 599, z: 0 }), {
      ...right, moveDirection: { x: 1, y: 1, z: 0 }, dashPressed: true,
    }, 0.1);
    expect(corner.position).toEqual({ x: ROOM.width, y: ROOM.height, z: 0 });
    expect(corner.velocity).toEqual({ x: 0, y: 0, z: 0 });
    const opposite = mosquitoPhysics.step(createFlightState({ x: 1, y: 1, z: 0 }), {
      ...right, moveDirection: { x: -1, y: -1, z: 0 },
    }, 0.1);
    expect(opposite.position).toEqual({ x: 0, y: 0, z: 0 });
  });
});
