export const ROOM = { width: 800, height: 600 } as const;

export const FLIGHT = {
  acceleration: 1400,
  damping: 5,
  maxSpeed: 220,
} as const;

// Cooldown starts when the dash ends.
export const DASH = { speed: 550, duration: 0.16, cooldown: 0.75 } as const;

const slapReachRadius = 110;
export const HEARING = { minDistance: 22, maxDistance: slapReachRadius } as const;

export const HUMAN = {
  maxRage: 100,
  restlessThreshold: 30,
  slappingThreshold: 60,
  chaseThreshold: 75,
  chaseSpeed: FLIGHT.maxSpeed * 0.85,
  hearingRagePerSecond: 10.5,
  biteRage: 21,
  landedSlapRage: 8,
  priorWeight: 1,
  dwellWeightPerSecond: 2.4,
  threatDecayPerSecond: 0.06,
  turnFrequency: { min: 0.8, max: 2.5 },
  slapReachRadius,
  slapRadius: 34,
  slapAimSpread: 24,
  windUpSeconds: { calm: 0.95, furious: 0.33 },
  slapCooldown: { calm: 1.35, furious: 0.42 },
  biteRadius: 24,
  biteCooldown: 0.75,
} as const;

export const WORLD = {
  maxHp: 100,
  slapDamage: 50,
  humanCountByLevel: [1, 2],
  maxStepSeconds: 1 / 60,
} as const;

export const SCORE = {
  min: 1000,
  max: 10000,
  flawlessBase: 4500,
  speedBonus: 4500,
  timePenaltyPerSecond: 180,
  perBite: 650,
  penaltyPerHpLost: 35,
} as const;
