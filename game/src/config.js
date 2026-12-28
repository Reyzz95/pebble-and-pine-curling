// config.js — rink geometry, team identities, tuning constants and the seeded RNG
// for Pebble & Pine Curling. Everything is measured in canvas pixels on a
// 1280x720 stage; the sheet runs left (hack) to right (house).

export const STAGE = { width: 1280, height: 720 };

export const SHEET = {
  left: 34,
  top: 104,
  right: 946,
  bottom: 616,
  centreY: 360,
};

export const HACK = { x: 118, y: SHEET.centreY };
export const HOUSE = { x: 806, y: SHEET.centreY, radius: 118 };
export const RING_RADII = [118, 79, 40, 15];
export const HOG_LINE_X = 624;
export const TEE_LINE_X = HOUSE.x;
export const BACK_LINE_X = 932;
export const GUARD_ZONE = { fromX: HOG_LINE_X + 6, toX: HOUSE.x - HOUSE.radius };

export const STONE_RADIUS = 14;
export const STONES_PER_TEAM = 8;
export const MATCH_ENDS = 4;

export const TEAMS = {
  amber: {
    id: 'amber',
    name: 'Kestrel Amber',
    short: 'KESTREL',
    colour: '#e8871e',
    dark: '#9c5407',
    pale: '#ffd9a8',
    human: true,
  },
  teal: {
    id: 'teal',
    name: 'Harbour Teal',
    short: 'HARBOUR',
    colour: '#0e7c86',
    dark: '#084e55',
    pale: '#a8e3e8',
    human: false,
  },
};

export const TEAM_IDS = ['amber', 'teal'];

export function otherTeam(teamId) {
  return teamId === 'amber' ? 'teal' : 'amber';
}

// Ice physics tuning. Friction is a steady deceleration; curl is a sideways
// acceleration that grows as the stone slows, the way a real stone bends late.
export const PHYSICS = {
  friction: 54, // px / s^2 of deceleration on clean ice
  sweepFrictionFactor: 0.94, // sweeping in front of the stone slicks the ice
  sweepCurlFactor: 0.55, // sweeping also holds the line straighter
  curlStrength: 1150, // lateral accel = turn * curlStrength / (speed + 90)
  minSpeed: 120, // release speed at power 0
  maxSpeed: 478, // release speed at power 1 (a firm takeout weight)
  restSpeed: 4.5, // below this a stone is considered stopped
  restitution: 0.93, // stone-on-stone bounce
  maxAimAngle: 0.34, // radians either side of the centre line
};

export function speedForPower(power) {
  return PHYSICS.minSpeed + (PHYSICS.maxSpeed - PHYSICS.minSpeed) * clamp(power, 0, 1);
}

export function powerForSpeed(speed) {
  return clamp((speed - PHYSICS.minSpeed) / (PHYSICS.maxSpeed - PHYSICS.minSpeed), 0, 1);
}

// The weight a player would call this power, shown on the shot meter.
export function weightLabel(power) {
  if (power < 0.34) return 'Guard weight';
  if (power < 0.46) return 'Draw weight';
  if (power < 0.54) return 'Firm draw';
  if (power < 0.68) return 'Hit weight';
  if (power < 0.86) return 'Takeout weight';
  return 'Peel weight';
}

export function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function distance(x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  return Math.hypot(dx, dy);
}

// Deterministic seeded RNG (mulberry32) so AI errors and ice pebble are
// reproducible from the ?seed= parameter and never need Math.random.
export class SeededRandom {
  constructor(seed) {
    this.state = (seed >>> 0) || 1;
  }

  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(lo, hi) {
    return lo + this.next() * (hi - lo);
  }

  // Roughly normal error in [-1, 1], used for AI execution mistakes.
  bell() {
    return (this.next() + this.next() + this.next()) / 1.5 - 1;
  }

  pick(list) {
    return list[Math.floor(this.next() * list.length) % list.length];
  }
}

export function seedFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const raw = Number(params.get('seed'));
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 20261228;
}

export function shotFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('shot');
  return raw === null ? null : raw;
}
