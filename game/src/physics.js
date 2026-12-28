// physics.js — stone motion on pebbled ice: friction, late curl, sweeping,
// elastic stone-on-stone collisions, out-of-play rules and end scoring.

import {
  BACK_LINE_X,
  HACK,
  HOG_LINE_X,
  HOUSE,
  PHYSICS,
  SHEET,
  STONE_RADIUS,
  clamp,
  distance,
  otherTeam,
  speedForPower,
} from './config.js';

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    turn: 1,
    moving: false,
    delivered: false,
    order: 0,
    spin: 0,
    fade: 0,
  };
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function releaseStone(stone, angle, power, turn) {
  const speed = speedForPower(power);
  stone.x = HACK.x;
  stone.y = HACK.y;
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.turn = turn;
  stone.moving = true;
  stone.delivered = true;
  stone.spin = turn * 0.9;
}

// Advance every moving stone by dt seconds. `sweeping` is true while the
// delivering team is brushing in front of the delivered stone; it slicks the
// ice (less friction) and holds the line (less curl). Returns collision
// events so the caller can play the clack at the right loudness.
export function stepStones(stones, deliveredStone, sweeping, dt) {
  const collisions = [];
  const subSteps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / subSteps;
  for (let step = 0; step < subSteps; step++) {
    for (const stone of stones) {
      if (!stone.moving) continue;
      integrateStone(stone, stone === deliveredStone && sweeping, h);
    }
    resolveCollisions(stones, collisions);
  }
  for (const stone of stones) {
    if (stone.moving && stoneSpeed(stone) < PHYSICS.restSpeed) {
      stone.vx = 0;
      stone.vy = 0;
      stone.moving = false;
    }
  }
  return collisions;
}

function integrateStone(stone, swept, h) {
  const speed = stoneSpeed(stone);
  if (speed <= 0) {
    stone.moving = false;
    return;
  }
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;

  // Curl: sideways acceleration, perpendicular to travel, stronger as the
  // stone slows. In-turn (+1) bends right of travel, out-turn (-1) left.
  const curl = (stone.turn * PHYSICS.curlStrength) / (speed + 90);
  const curlFactor = swept ? PHYSICS.sweepCurlFactor : 1;
  stone.vx += -uy * curl * curlFactor * h;
  stone.vy += ux * curl * curlFactor * h;

  // Friction pulls straight back along the direction of travel.
  const friction = PHYSICS.friction * (swept ? PHYSICS.sweepFrictionFactor : 1);
  const newSpeed = Math.max(0, stoneSpeed(stone) - friction * h);
  const nowSpeed = stoneSpeed(stone);
  if (nowSpeed > 0) {
    stone.vx *= newSpeed / nowSpeed;
    stone.vy *= newSpeed / nowSpeed;
  }

  stone.x += stone.vx * h;
  stone.y += stone.vy * h;
  stone.spin *= 1 - 0.25 * h;
}

function resolveCollisions(stones, collisions) {
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i];
      const b = stones[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = STONE_RADIUS * 2;
      if (dist === 0 || dist >= minDist) continue;

      const nx = dx / dist;
      const ny = dy / dist;
      // Separate the overlap so stones never sit inside each other.
      const overlap = (minDist - dist) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;

      // Equal-mass elastic exchange along the line of centres.
      const relative = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (relative <= 0) continue;
      const impulse = (relative * (1 + PHYSICS.restitution)) / 2;
      a.vx -= impulse * nx;
      a.vy -= impulse * ny;
      b.vx += impulse * nx;
      b.vy += impulse * ny;
      a.moving = stoneSpeed(a) >= PHYSICS.restSpeed;
      b.moving = stoneSpeed(b) >= PHYSICS.restSpeed;
      // A struck stone keeps a whisper of the shooter's turn.
      b.turn = a.turn;
      collisions.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, strength: relative });
    }
  }
}

export function anyStoneMoving(stones) {
  return stones.some((stone) => stone.moving);
}

// A stone is out of play when it leaves the sheet sideways, crosses the back
// line, or (for the just-delivered stone) stops short of the hog line
// without touching another stone.
export function outOfPlayReason(stone, isDelivered, touchedAnother) {
  if (stone.y < SHEET.top + STONE_RADIUS * 0.4) return 'side';
  if (stone.y > SHEET.bottom - STONE_RADIUS * 0.4) return 'side';
  if (stone.x - STONE_RADIUS > BACK_LINE_X) return 'back';
  if (stone.x < SHEET.left + STONE_RADIUS) return 'side';
  if (isDelivered && !touchedAnother && stone.x + STONE_RADIUS < HOG_LINE_X) return 'hog';
  return null;
}

export function stoneInHouse(stone) {
  return distance(stone.x, stone.y, HOUSE.x, HOUSE.y) <= HOUSE.radius + STONE_RADIUS;
}

export function distanceToButton(stone) {
  return distance(stone.x, stone.y, HOUSE.x, HOUSE.y);
}

// Stones counting right now, best first, for the live "shot stone" marker.
export function countingStones(stones) {
  return stones
    .filter(stoneInHouse)
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
}

// Score a finished end: the team owning the closest stone counts every one
// of its stones nearer the button than the opponent's best. A blank end
// scores nothing and the hammer stays where it was.
export function scoreEnd(stones) {
  const ranked = countingStones(stones);
  if (ranked.length === 0) {
    return { scorer: null, points: 0, shotTeam: null, counting: [] };
  }
  const shotTeam = ranked[0].team;
  const opponentBest = ranked.find((stone) => stone.team !== shotTeam);
  const limit = opponentBest ? distanceToButton(opponentBest) : Infinity;
  const counting = ranked.filter(
    (stone) => stone.team === shotTeam && distanceToButton(stone) < limit,
  );
  return { scorer: shotTeam, points: counting.length, shotTeam, counting };
}

export function nextHammer(currentHammer, endResult) {
  if (!endResult.scorer) return currentHammer; // blank end: hammer retained
  return otherTeam(endResult.scorer); // the team that did not score gets it
}

// Simulate a delivery with no other stones in the way; used for the dotted
// aiming line so the weight a player picks matches the shot they play.
export function simulatePath(angle, power, turn, sweeping) {
  const ghost = makeStone('amber', HACK.x, HACK.y);
  releaseStone(ghost, angle, power, turn);
  const points = [{ x: ghost.x, y: ghost.y }];
  const h = 1 / 120;
  let guard = 0;
  while (ghost.moving && guard < 120 * 14) {
    integrateStone(ghost, sweeping, h);
    if (stoneSpeed(ghost) < PHYSICS.restSpeed) ghost.moving = false;
    if (guard % 9 === 0) points.push({ x: ghost.x, y: ghost.y });
    guard++;
  }
  points.push({ x: ghost.x, y: ghost.y });
  return { points, restX: ghost.x, restY: ghost.y };
}

// Power whose unswept draw finishes near a target point, found by bisection
// on the same simulation the aiming line uses. The AI plans with this.
export function powerToReach(targetX, targetY, turn) {
  let lo = 0.02;
  let hi = 1;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    const angle = aimAngleForTarget(targetX, targetY, mid, turn);
    const result = simulatePath(angle, mid, turn, false);
    const travelled = distance(HACK.x, HACK.y, result.restX, result.restY);
    const wanted = distance(HACK.x, HACK.y, targetX, targetY);
    if (travelled < wanted) lo = mid;
    else hi = mid;
  }
  return clamp((lo + hi) / 2, 0.02, 1);
}

// Aim angle that lets curl bring the stone onto the target: start by aiming
// straight at it, measure where the simulation actually finishes, then shift
// the aim by the sideways miss. Two corrections land within a few pixels.
export function aimAngleForTarget(targetX, targetY, power, turn) {
  let angle = Math.atan2(targetY - HACK.y, targetX - HACK.x);
  for (let i = 0; i < 3; i++) {
    const result = simulatePath(angle, power, turn, false);
    const missY = result.restY - targetY;
    const reach = Math.max(120, result.restX - HACK.x);
    angle -= Math.atan2(missY, reach);
  }
  return angle;
}
