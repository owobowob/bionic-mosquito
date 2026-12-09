export const ROOM = { width: 800, height: 600 } as const;

export const FLIGHT = {
  acceleration: 1400,
  damping: 5,
  maxSpeed: 220,
} as const;

// Cooldown starts when the dash ends.
export const DASH = { speed: 550, duration: 0.16, cooldown: 0.75 } as const;

export const HEARING = { minDistance: 35, maxDistance: 220 } as const;

export const HUMAN = {
  maxRage: 100,
  restlessThreshold: 30,
  slappingThreshold: 60,
  hearingRagePerSecond: 24,
  harassmentRage: 2,
  biteRage: 8,
  landedSlapRage: 8,
  priorWeight: 1,
  learningRate: 1,
  turnFrequency: { min: 0.8, max: 2.5 },
  slapFrequency: { min: 1, max: 4 },
  slapRadius: 26,
  harassmentRadius: 32,
  biteRadius: 16,
  partOffsets: {
    HEAD: { x: 0, y: -24 },
    LEFT_ARM: { x: -30, y: 0 },
    RIGHT_ARM: { x: 30, y: 0 },
    LEGS: { x: 0, y: 32 },
  },
} as const;

export const WORLD = {
  mosquitoHealth: 3,
  slapDamage: 1,
  humanCountByLevel: [1, 2],
  maxStepSeconds: 1 / 60,
} as const;
