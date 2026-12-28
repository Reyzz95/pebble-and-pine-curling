// ai.js — Harbour Teal's skip brain. It reads the house the way a curler
// does: take out the shot stone when it is exposed, draw behind a guard when
// one is offered, guard its own shot stone late in the end, otherwise draw
// to the button. Execution is human: every plan gets a seeded error.

import { GUARD_ZONE, HOUSE, clamp, otherTeam } from './config.js';
import {
  aimAngleForTarget,
  countingStones,
  distanceToButton,
  powerToReach,
  stoneInHouse,
} from './physics.js';

// Decide one shot for `team`. Returns angle, power, turn and a call the
// message line can announce, e.g. "Harbour Teal calls the takeout".
export function chooseAiShot(game, team) {
  const rng = game.rng;
  const mine = game.stones.filter((s) => s.team === team);
  const theirs = game.stones.filter((s) => s.team !== team);
  const ranked = countingStones(game.stones);
  const shotStone = ranked[0] || null;
  const stonesLeft = 8 - game.thrown[team];
  const lastStone = stonesLeft === 1;
  const iHoldShot = shotStone && shotStone.team === team;
  const guards = game.stones.filter(
    (s) => s.x > GUARD_ZONE.fromX && s.x < GUARD_ZONE.toX && Math.abs(s.y - HOUSE.y) < 70,
  );
  const myGuard = guards.find((s) => s.team === team);
  const theirGuard = guards.find((s) => s.team !== team);

  // How many of theirs are counting against us right now?
  const myBest = ranked.find((s) => s.team === team);
  const theirCounters = shotStone && !iHoldShot
    ? ranked.filter((s) => s.team !== team
      && (!myBest || distanceToButton(s) < distanceToButton(myBest))).length
    : 0;
  const worthHitting = theirCounters >= 2
    || stonesLeft <= 3
    || (shotStone && distanceToButton(shotStone) < 38 && stonesLeft <= 5);

  let plan;
  if (shotStone && !iHoldShot && worthHitting && isExposed(shotStone, guards)) {
    // Their stone sits shot, exposed, and the end demands it: hit it.
    plan = takeoutPlan(shotStone, lastStone);
  } else if (iHoldShot && stonesLeft <= 3 && !myGuard && ranked.length >= 1) {
    // Protect a counting stone with a centre guard.
    plan = guardPlan(shotStone);
  } else if (myGuard && !iHoldShot) {
    // Draw in behind our own guard and hide.
    plan = drawPlan(HOUSE.x - 26, HOUSE.y + sign(shotStone ? shotStone.y - HOUSE.y : 1) * 8, 'draws behind the guard');
  } else if (shotStone && !iHoldShot && theirGuard) {
    // Their guard blocks the takeout, so come around it to the button.
    plan = drawPlan(HOUSE.x, HOUSE.y, 'draws around the guard');
  } else if (mine.length === 0 && theirs.length === 0 && game.hammer !== team) {
    // Without hammer, open with a centre guard and build the end.
    plan = guardPlan(null);
  } else if (iHoldShot && lastStone) {
    // Hammer stone already counting: add a second counter near the button.
    plan = drawPlan(HOUSE.x + 14, HOUSE.y - sign(shotStone.y - HOUSE.y || 1) * 30, 'draws for a second counter');
  } else {
    plan = drawPlan(HOUSE.x, HOUSE.y, 'draws to the button');
  }

  return addExecutionError(plan, rng, lastStone);
}

function sign(value) {
  return value < 0 ? -1 : 1;
}

// A stone is exposed when no guard sits on the line between hack and stone.
function isExposed(stone, guards) {
  return !guards.some((guard) => {
    if (guard.x > stone.x - 30) return false;
    const t = (guard.x - 118) / Math.max(1, stone.x - 118);
    const lineY = 360 + (stone.y - 360) * t;
    return Math.abs(guard.y - lineY) < 30;
  });
}

function takeoutPlan(target, firm) {
  const turn = target.y >= HOUSE.y ? -1 : 1;
  // Aim a touch thin so the shooter rolls toward the centre after contact.
  const aimX = target.x;
  const aimY = target.y + (target.y >= HOUSE.y ? 5 : -5);
  const drawPower = powerToReach(aimX, aimY, turn);
  const power = clamp(drawPower + (firm ? 0.30 : 0.24), 0.4, 0.97);
  return {
    kind: 'takeout',
    call: 'calls the takeout',
    angle: aimAngleForTarget(aimX, aimY, power, turn),
    power,
    turn,
    targetX: aimX,
    targetY: aimY,
  };
}

function guardPlan(protect) {
  const guardX = GUARD_ZONE.fromX + 44;
  const guardY = protect ? clamp(protect.y, HOUSE.y - 46, HOUSE.y + 46) : HOUSE.y;
  const turn = guardY >= HOUSE.y ? 1 : -1;
  const power = powerToReach(guardX, guardY, turn);
  return {
    kind: 'guard',
    call: 'puts up a guard',
    angle: aimAngleForTarget(guardX, guardY, power, turn),
    power,
    turn,
    targetX: guardX,
    targetY: guardY,
  };
}

function drawPlan(targetX, targetY, call) {
  const turn = targetY >= HOUSE.y ? -1 : 1;
  const power = powerToReach(targetX, targetY, turn);
  return {
    kind: 'draw',
    call,
    angle: aimAngleForTarget(targetX, targetY, power, turn),
    power,
    turn,
    targetX,
    targetY,
  };
}

// Human error: a little line, a little weight, less of both on the hammer
// stone. Sweeping can rescue weight, never line, just like the real thing.
function addExecutionError(plan, rng, lastStone) {
  const focus = lastStone ? 0.55 : 1;
  const angleError = rng.bell() * 0.0085 * focus;
  const powerError = rng.bell() * 0.026 * focus;
  return {
    ...plan,
    angle: plan.angle + angleError,
    power: clamp(plan.power + powerError, 0.03, 0.99),
    // The AI sweeps a draw that looks light and leaves a takeout alone.
    willSweep: plan.kind !== 'takeout' && powerError < 0.004,
  };
}

// Plain-English read of the house for the message line after a stone rests.
export function describeHouse(game) {
  const ranked = countingStones(game.stones);
  if (ranked.length === 0) return 'The house is empty.';
  const shot = ranked[0];
  const name = shot.team === 'amber' ? 'Kestrel Amber' : 'Harbour Teal';
  const feet = Math.max(0, Math.round((distanceToButton(shot) - 15) / 12));
  const counters = ranked.filter((s) => s.team === shot.team).length;
  const where = feet === 0 ? 'on the button' : `${feet} ft from the button`;
  return `${name} lies shot ${where} with ${counters} in the house.`;
}

export function stonesInHouseCount(game, team) {
  return game.stones.filter((s) => s.team === team && stoneInHouse(s)).length;
}

export { otherTeam };
