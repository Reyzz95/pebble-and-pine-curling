// main.js — match flow for Pebble & Pine Curling: ends, hammer, alternating
// deliveries, charging weight, sweeping, AI turns, scoring and restart.
// Painting lives in render.js, motion in physics.js, the skip in ai.js.

import {
  HACK,
  MATCH_ENDS,
  PHYSICS,
  STONES_PER_TEAM,
  TEAMS,
  SeededRandom,
  clamp,
  otherTeam,
  seedFromUrl,
  shotFromUrl,
} from './config.js';
import {
  anyStoneMoving,
  makeStone,
  nextHammer,
  outOfPlayReason,
  releaseStone,
  scoreEnd,
  stepStones,
  stoneSpeed,
} from './physics.js';
import { chooseAiShot, describeHouse } from './ai.js';
import { SoundBank } from './audio.js';
import { aimAngleToward, attachInput } from './input.js';
import { drawGame } from './render.js';
import { applyShotScene } from './shots.js';

const canvas = document.getElementById('rink');
const ctx = canvas.getContext('2d');
const sound = new SoundBank();

const game = {
  mode: 'title',
  paused: false,
  help: false,
  muted: false,
  time: 0,
  end: 1,
  endsTotal: MATCH_ENDS,
  hammer: 'amber',
  turn: 'teal',
  stones: [],
  thrown: { amber: 0, teal: 0 },
  endScores: { amber: [], teal: [] },
  total: { amber: 0, teal: 0 },
  aimStone: null,
  deliveredStone: null,
  aimAngle: 0,
  power: 0.44,
  curlTurn: 1,
  chargeDirection: 1,
  sweeping: false,
  sweepHeld: false,
  aiSweep: false,
  aiTimer: 0,
  aiPlan: null,
  trail: [],
  message: 'Welcome to Pebble & Pine.',
  hint: 'Press TAKE THE ICE to start the match.',
  banner: { end: 1, headline: '', detail: '', colour: '#17303f', button: 'CONTINUE' },
  pointer: { x: 700, y: 360 },
  rng: new SeededRandom(seedFromUrl()),
  shotFrozen: false,
  touchedAnother: false,
  settleTimer: 0,
};

function fitCanvas() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  canvas.style.width = `${Math.floor(1280 * scale)}px`;
  canvas.style.height = `${Math.floor(720 * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function resetMatch() {
  game.end = 1;
  game.endsTotal = MATCH_ENDS;
  game.hammer = game.rng.next() < 0.5 ? 'amber' : 'teal';
  game.endScores = { amber: [], teal: [] };
  game.total = { amber: 0, teal: 0 };
  startEnd();
}

function startEnd() {
  game.stones = [];
  game.trail = [];
  game.thrown = { amber: 0, teal: 0 };
  game.deliveredStone = null;
  game.turn = otherTeam(game.hammer); // hammer throws last, so the other side opens
  game.message = `End ${game.end} — ${TEAMS[game.hammer].name} holds the hammer.`;
  beginTurn();
}

function beginTurn() {
  game.sweeping = false;
  game.sweepHeld = false;
  game.aiSweep = false;
  game.touchedAnother = false;
  game.aimStone = makeStone(game.turn, HACK.x, HACK.y);
  game.aimStone.order = game.thrown[game.turn] + 1;
  game.aimAngle = 0;
  game.power = 0.44;
  game.curlTurn = 1;
  if (TEAMS[game.turn].human) {
    game.mode = 'aim';
    game.hint = 'Mouse aims · hold click or SPACE for weight · release to deliver · Q/E curl.';
    if (game.thrown.amber + game.thrown.teal > 0) {
      game.message = describeHouse(game);
    }
  } else {
    game.mode = 'aiThink';
    game.aiTimer = 0.95;
    game.aiPlan = chooseAiShot(game, game.turn);
    game.aimAngle = game.aiPlan.angle;
    game.power = game.aiPlan.power;
    game.curlTurn = game.aiPlan.turn;
    game.message = `${TEAMS[game.turn].name} ${game.aiPlan.call}…`;
    game.hint = 'Harbour Teal is reading the house.';
  }
}

function deliver(angle, power, turn) {
  const stone = game.aimStone;
  game.aimStone = null;
  stone.order = game.thrown[game.turn] + 1;
  game.thrown[game.turn] += 1;
  releaseStone(stone, angle, power, turn);
  game.stones.push(stone);
  game.deliveredStone = stone;
  game.mode = 'sliding';
  game.settleTimer = 0;
  sound.release();
  const last = game.thrown[game.turn] === STONES_PER_TEAM;
  game.message = last
    ? `${TEAMS[game.turn].name} delivers the last stone of the end!`
    : `${TEAMS[game.turn].name} stone away.`;
  game.hint = TEAMS[game.turn].human
    ? 'Hold S or the mouse to sweep — farther and straighter.'
    : 'Harbour\'s sweepers are ready.';
}

function finishDelivery() {
  sound.stopSlide();
  game.sweeping = false;
  removeOutOfPlayStones();
  const thrownTotal = game.thrown.amber + game.thrown.teal;
  if (thrownTotal >= STONES_PER_TEAM * 2) {
    finishEnd();
    return;
  }
  game.turn = otherTeam(game.turn);
  beginTurn();
}

function removeOutOfPlayStones() {
  const kept = [];
  for (const stone of game.stones) {
    const reason = outOfPlayReason(stone, stone === game.deliveredStone, game.touchedAnother);
    if (reason) {
      if (stone === game.deliveredStone) {
        game.message = reason === 'hog'
          ? 'Short of the hog line — that stone comes off.'
          : 'That one slides out of play.';
      }
    } else {
      kept.push(stone);
    }
  }
  game.stones = kept;
}

function finishEnd() {
  const result = scoreEnd(game.stones);
  const amberPoints = result.scorer === 'amber' ? result.points : 0;
  const tealPoints = result.scorer === 'teal' ? result.points : 0;
  game.endScores.amber.push(amberPoints);
  game.endScores.teal.push(tealPoints);
  game.total.amber += amberPoints;
  game.total.teal += tealPoints;
  game.hammer = nextHammer(game.hammer, result);
  sound.scoreChime(result.points);

  const matchDone = game.end >= game.endsTotal && game.total.amber !== game.total.teal;
  if (game.end >= game.endsTotal && game.total.amber === game.total.teal) {
    game.endsTotal += 1; // tied match: one extra end decides it
  }

  if (matchDone) {
    const won = game.total.amber > game.total.teal;
    game.mode = 'matchEnd';
    game.banner = {
      end: game.end,
      headline: won ? 'Kestrel Amber wins!' : 'Harbour Teal wins',
      detail: won
        ? 'The Pebble & Pine trophy stays with the home rink. Well curled!'
        : 'Harbour takes the trophy this time. The ice will remember.',
      colour: won ? TEAMS.amber.dark : TEAMS.teal.dark,
      button: 'PLAY AGAIN  (R)',
    };
    game.message = game.banner.headline;
    game.hint = 'Press R or PLAY AGAIN for a fresh match.';
    sound.matchFanfare(won);
    return;
  }

  game.mode = 'endBanner';
  game.banner = {
    end: game.end,
    headline: result.scorer
      ? `${TEAMS[result.scorer].name} scores ${result.points}!`
      : 'Blank end — no score',
    detail: result.scorer
      ? `${result.points} stone${result.points === 1 ? '' : 's'} nearer the button than the opponent's best.`
      : 'The house is empty, so the hammer stays where it was.',
    colour: result.scorer ? TEAMS[result.scorer].dark : '#33424e',
    button: `START END ${game.end + 1}  ▶`,
  };
  game.message = game.banner.headline;
  game.hint = 'Click START END or press ENTER to continue.';
}

function update(dt) {
  game.time += dt;
  for (const mark of game.trail) mark.life -= dt * 0.16;
  game.trail = game.trail.filter((mark) => mark.life > 0.04);
  if (game.shotFrozen || game.paused || game.help) return;

  if (game.mode === 'charging') {
    game.power += game.chargeDirection * dt * 0.62;
    if (game.power >= 1) {
      game.power = 1;
      game.chargeDirection = -1;
    } else if (game.power <= 0.02) {
      game.power = 0.02;
      game.chargeDirection = 1;
    }
  }

  if (game.mode === 'aiThink') {
    game.aiTimer -= dt;
    if (game.aiTimer <= 0) {
      game.aiSweep = game.aiPlan.willSweep;
      deliver(game.aiPlan.angle, game.aiPlan.power, game.aiPlan.turn);
    }
  }

  if (game.mode === 'sliding') {
    const humanSweeping = TEAMS[game.turn].human && game.sweepHeld;
    const aiSweeping = !TEAMS[game.turn].human && game.aiSweep
      && game.deliveredStone && stoneSpeed(game.deliveredStone) > 55
      && stoneSpeed(game.deliveredStone) < 190;
    game.sweeping = Boolean(humanSweeping || aiSweeping);
    const collisions = stepStones(game.stones, game.deliveredStone, game.sweeping, dt);
    for (const hit of collisions) {
      game.touchedAnother = true;
      sound.clack(hit.strength);
      game.message = hit.strength > 150 ? 'Crack! A heavy takeout.' : 'Stones kiss — nice touch.';
    }
    for (const stone of game.stones) {
      stone.spinAngle = (stone.spinAngle || 0) + stone.spin * dt * stoneSpeed(stone) * 0.004;
    }
    if (game.sweeping && game.deliveredStone) layBrushTrail(dt);
    const lead = game.deliveredStone;
    sound.updateSlide(lead ? stoneSpeed(lead) : 0, game.sweeping);
    if (!anyStoneMoving(game.stones)) {
      game.settleTimer += dt;
      if (game.settleTimer > 0.45) finishDelivery();
    } else {
      game.settleTimer = 0;
    }
  }
}

let trailAccumulator = 0;
function layBrushTrail(dt) {
  trailAccumulator += dt;
  if (trailAccumulator < 0.055) return;
  trailAccumulator = 0;
  const stone = game.deliveredStone;
  const speed = stoneSpeed(stone);
  if (speed < 12) return;
  const angle = Math.atan2(stone.vy, stone.vx);
  game.trail.push({
    x: stone.x + Math.cos(angle) * 30,
    y: stone.y + Math.sin(angle) * 30,
    angle: angle + Math.PI / 2,
    life: 1,
    team: stone.team,
  });
  if (game.trail.length > 90) game.trail.shift();
}

const actions = {
  unlockAudio() {
    sound.unlock();
  },
  aimAt(x, y) {
    if (game.mode === 'aim') game.aimAngle = aimAngleToward(x, y);
  },
  nudgeAim(delta) {
    if (game.mode === 'aim' && game.turn === 'amber') {
      game.aimAngle = clamp(game.aimAngle + delta, -PHYSICS.maxAimAngle, PHYSICS.maxAimAngle);
    }
  },
  nudgePower(delta) {
    if (game.mode === 'aim' && game.turn === 'amber') {
      game.power = clamp(game.power + delta, 0.02, 1);
    }
  },
  setCurl(turn) {
    if (game.mode === 'aim' && game.turn === 'amber') {
      game.curlTurn = turn;
      sound.button();
      game.message = turn === 1 ? 'In-turn called — it will bend right.' : 'Out-turn called — it will bend left.';
    }
  },
  beginCharge() {
    if (game.mode !== 'aim' || game.turn !== 'amber') return;
    game.mode = 'charging';
    game.power = 0.02;
    game.chargeDirection = 1;
    game.message = 'Weight building… release to deliver!';
    game.hint = 'The meter sweeps guard → draw → hit → peel. Let go on your weight.';
  },
  releaseCharge() {
    if (game.mode !== 'charging') return;
    deliver(game.aimAngle, game.power, game.curlTurn);
  },
  confirm() {
    sound.unlock();
    sound.button();
    if (game.mode === 'title') {
      resetMatch();
    } else if (game.mode === 'endBanner') {
      game.end += 1;
      startEnd();
    } else if (game.mode === 'matchEnd') {
      resetMatch();
    }
  },
  toggleHelp() {
    game.help = !game.help;
  },
  togglePause() {
    if (game.mode !== 'title') game.paused = !game.paused;
  },
  toggleMute() {
    game.muted = !game.muted;
    sound.setMuted(game.muted);
    game.message = game.muted ? 'Sound off.' : 'Sound on.';
  },
  restart() {
    if (game.mode === 'title') return;
    sound.button();
    resetMatch();
    game.message = `Fresh match — ${TEAMS[game.hammer].name} starts with the hammer.`;
  },
};

attachInput(canvas, game, actions);

// Staged screenshot scenes, when requested.
const shot = shotFromUrl();
if (shot !== null) {
  applyShotScene(game, shot);
  if (game.mode === 'aim') {
    game.aimStone = makeStone(game.turn, HACK.x, HACK.y);
    game.aimStone.order = game.thrown[game.turn] + 1;
  }
} else {
  // A quiet sheet behind the title: a few stones already in the house.
  game.stones = [];
  game.hammer = 'amber';
  game.turn = 'amber';
}

let lastTimestamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  update(dt);
  drawGame(ctx, game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A tiny handle for headless verification; harmless in normal play.
window.__pebblePine = { game, actions };
