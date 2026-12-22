export const ROOM_HEIGHT = 300;
export const INITIAL_MOSQUITO_Z = 120;
export const MOUSE_SENSITIVITY = 0.0025;
export const CAMERA_ZOOM = {
  wheelSensitivity: 0.0015,
  FIRST_PERSON: { initial: 68, min: 40, max: 85 },
  THIRD_PERSON: { initial: 5.5, min: 2.6, max: 6.8 },
} as const;

export const ROOM = { width: 800, height: 600 } as const;

export const FLIGHT = {
  acceleration: 1400,
  damping: 5,
  maxSpeed: 220,
  maxVerticalSpeed: 160,
} as const;

// Cooldown starts when the dash ends.
export const DASH = { speed: 550, duration: 0.16, cooldown: 0.75 } as const;

export const RAGE_DECAY_PER_SECOND = 4.2;

const slapReachRadius = 110 * 0.8;
export const HEARING = { minDistance: 22, maxDistance: slapReachRadius } as const;

export const PROBOSCIS_OFFSET = 40.5;
export const MOSQUITO_NECK_OFFSET = 10;
export const FIRST_PERSON_SCORE_MULTIPLIER = 1.5;
export const CHASE_SPEED_RATIO = 0.6;
export const BITE_MARGIN = 5;
export const BITE_RADII = { head: 25, arm: 10, leg: 12 } as const;

export const HUMAN_BODY_SCALE = 1.4;
export const HUMAN_CHEST_OFFSET_Y = 10;
export const HUMAN_LYING_CHEST_Z = 63;
export const HUMAN_STANDING_CHEST_Z = 88.9;
export const HUMAN_FLOOR_CHEST_Z = 22;
export const WAKE_UP_DURATION = 5;
export const FALL_ASLEEP_RAGE = 50;

// Anatomy coordinates in the unscaled upright model, with y measured from the soles.
export const HUMAN_BITE_PARTS = {
  HEAD: { x: 0, y: 0.94, z: 0.06 },
  LEFT_HAND: { x: -0.19, y: 0.43, z: 0 },
  RIGHT_HAND: { x: 0.19, y: 0.43, z: 0 },
  LEFT_FOOT: { x: -0.09, y: 0.04, z: 0.036 },
  RIGHT_FOOT: { x: 0.09, y: 0.04, z: 0.036 },
} as const;

export const HUMAN = {
  maxRage: 100,
  restlessThreshold: 30,
  slappingThreshold: 60,
  chaseThreshold: 75,
  chaseSpeed: FLIGHT.maxSpeed * CHASE_SPEED_RATIO,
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
  slapRetractSeconds: 0.26,
  bedsideOffset: 80,
  biteCooldown: 0.75,
} as const;

export const HUMAN_LIMB_JOINTS = {
  LEFT_HAND: { ...HUMAN_BITE_PARTS.LEFT_HAND, y: 0.73 },
  RIGHT_HAND: { ...HUMAN_BITE_PARTS.RIGHT_HAND, y: 0.73 },
  LEFT_FOOT: { x: HUMAN_BITE_PARTS.LEFT_FOOT.x, y: 0.46, z: 0 },
  RIGHT_FOOT: { x: HUMAN_BITE_PARTS.RIGHT_FOOT.x, y: 0.46, z: 0 },
} as const;

const standardDifficulty = { windUp: 1, rageDecay: 1, slapCooldown: 1, learning: 1 };

export const LEVELS = [
  { name: '入門臥室', humans: 1, label: '入門', difficulty: standardDifficulty },
  { name: '雙人房', humans: 2, label: '普通', difficulty: standardDifficulty },
  {
    name: '警覺雙人房', humans: 2, label: '警覺強化',
    difficulty: { ...standardDifficulty, windUp: 0.75, rageDecay: 1.4 },
  },
  { name: '三人套房', humans: 3, label: '困難', difficulty: standardDifficulty },
  {
    name: '終極大寢室', humans: 4, label: '極限',
    difficulty: { ...standardDifficulty, slapCooldown: 0.65, learning: 1.5 },
  },
] as const;

export type HumanDifficulty = Readonly<typeof standardDifficulty>;

export function getLevel(level: number) {
  return LEVELS[Math.min(level, LEVELS.length) - 1];
}

export const WORLD = {
  maxHp: 100,
  biteHealing: 50,
  slapDamage: 50,
  maxStepSeconds: 1 / 60,
  victorySeconds: 4.9,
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
