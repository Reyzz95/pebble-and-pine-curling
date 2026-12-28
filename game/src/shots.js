// shots.js — deterministic staged scenes for the entry screenshots, reached
// with ?shot=1..4. Each scene is built from the game's own state so the
// pictures are real renders: a mid-end cover with sweeping, the delivery,
// the sweep in action, and the scored end.

import { HOUSE } from './config.js';
import { makeStone } from './physics.js';

function placedStone(team, x, y, order, spinAngle) {
  const stone = makeStone(team, x, y);
  stone.delivered = true;
  stone.order = order;
  stone.spinAngle = spinAngle;
  return stone;
}

function brushTrailBehind(game, stone, length) {
  game.trail = [];
  for (let i = 0; i < length; i++) {
    const t = i / length;
    game.trail.push({
      x: stone.x - 30 - t * 300,
      y: stone.y - 6 + Math.sin(t * 5.2) * 16 + t * 26,
      angle: Math.PI / 2 + Math.sin(t * 5.2) * 0.24,
      life: 1 - t * 0.72,
      team: stone.team,
    });
  }
}

function setScore(game, amberEnds, tealEnds, end, hammer) {
  game.endScores = { amber: [...amberEnds], teal: [...tealEnds] };
  game.total = {
    amber: amberEnds.reduce((a, b) => a + b, 0),
    teal: tealEnds.reduce((a, b) => a + b, 0),
  };
  game.end = end;
  game.hammer = hammer;
}

// Shot 1 (cover): end 3, Kestrel holds the hammer and leads 4-3, stones of
// both colours in and around the house, and the amber stone on its way in
// with both sweepers brushing and a clear brush trail behind it.
function coverScene(game) {
  setScore(game, [2, 2], [3, 0], 3, 'amber');
  game.thrown = { amber: 5, teal: 6 };
  game.turn = 'amber';
  game.stones = [
    placedStone('teal', HOUSE.x - 8, HOUSE.y - 26, 1, 0.6),
    placedStone('amber', HOUSE.x + 34, HOUSE.y + 30, 2, 2.1),
    placedStone('teal', HOUSE.x + 66, HOUSE.y - 44, 3, 1.2),
    placedStone('amber', HOUSE.x - 58, HOUSE.y + 52, 4, 2.8),
    placedStone('teal', HOUSE.x - 132, HOUSE.y - 18, 5, 0.2), // centre guard
    placedStone('amber', HOUSE.x + 96, HOUSE.y + 62, 6, 1.7),
    placedStone('teal', HOUSE.x + 22, HOUSE.y + 88, 7, 2.4),
  ];
  const incoming = placedStone('amber', 556, 402, 6, 0.9);
  incoming.vx = 196;
  incoming.vy = -26;
  incoming.moving = true;
  incoming.turn = -1;
  game.stones.push(incoming);
  game.deliveredStone = incoming;
  game.sweeping = true;
  game.mode = 'sliding';
  game.power = 0.46;
  game.curlTurn = -1;
  brushTrailBehind(game, incoming, 26);
  game.message = 'End 3 — Kestrel draws around the guard, sweepers on it!';
  game.hint = 'Hold S or the mouse to sweep: brushing holds the line and adds length.';
}

// Shot 2: the delivery — aiming line, rest marker, weight meter at draw.
function deliveryScene(game) {
  setScore(game, [2], [1], 2, 'teal');
  game.thrown = { amber: 3, teal: 3 };
  game.turn = 'amber';
  game.stones = [
    placedStone('teal', HOUSE.x - 14, HOUSE.y + 20, 1, 1.1),
    placedStone('amber', HOUSE.x - 140, HOUSE.y - 6, 2, 2.6),
    placedStone('teal', HOUSE.x + 52, HOUSE.y - 58, 3, 0.4),
    placedStone('amber', HOUSE.x + 74, HOUSE.y + 44, 4, 1.9),
  ];
  game.mode = 'aim';
  game.aimAngle = -0.052;
  game.power = 0.44;
  game.curlTurn = 1;
  game.message = 'Your shot — draw weight, in-turn, around your own guard.';
  game.hint = 'Mouse aims · hold click or SPACE for weight · release to deliver · Q/E curl.';
}

// Shot 3: sweeping at full cry just past the hog line, guards ahead.
function sweepScene(game) {
  setScore(game, [1, 0, 2], [0, 2, 0], 4, 'amber');
  game.thrown = { amber: 7, teal: 8 };
  game.turn = 'amber';
  game.stones = [
    placedStone('teal', HOUSE.x - 4, HOUSE.y - 12, 1, 0.8),
    placedStone('amber', HOUSE.x + 44, HOUSE.y + 38, 2, 2.2),
    placedStone('teal', HOUSE.x - 128, HOUSE.y + 24, 3, 1.5),
    placedStone('amber', HOUSE.x - 96, HOUSE.y - 66, 4, 2.9),
    placedStone('teal', HOUSE.x + 84, HOUSE.y - 30, 5, 0.1),
  ];
  const hammerStone = placedStone('amber', 648, 330, 8, 1.4);
  hammerStone.vx = 228;
  hammerStone.vy = 18;
  hammerStone.moving = true;
  hammerStone.turn = 1;
  game.stones.push(hammerStone);
  game.deliveredStone = hammerStone;
  game.sweeping = true;
  game.mode = 'sliding';
  game.power = 0.52;
  game.curlTurn = 1;
  brushTrailBehind(game, hammerStone, 30);
  game.message = 'Hammer stone away — sweep hard, it needs the length!';
  game.hint = 'Sweeping slicks the ice: farther, straighter. Let go to let it curl.';
}

// Shot 4: the end just scored, scoreboard and hammer for the next end.
function scoredScene(game) {
  setScore(game, [2, 2, 2], [3, 0, 0], 3, 'teal');
  game.thrown = { amber: 8, teal: 8 };
  game.turn = 'amber';
  game.stones = [
    placedStone('amber', HOUSE.x - 6, HOUSE.y - 18, 8, 0.7),
    placedStone('amber', HOUSE.x + 36, HOUSE.y + 26, 6, 2.0),
    placedStone('teal', HOUSE.x + 70, HOUSE.y - 40, 7, 1.3),
    placedStone('teal', HOUSE.x - 120, HOUSE.y + 30, 5, 2.7),
    placedStone('amber', HOUSE.x - 64, HOUSE.y + 58, 4, 1.8),
  ];
  game.mode = 'endBanner';
  game.banner = {
    end: 3,
    headline: 'Kestrel Amber scores 2!',
    detail: 'Two amber stones nearer the button than Harbour\'s best.',
    colour: '#9c5407',
    button: 'START END 4  ▶',
  };
  game.message = 'End 3 to Kestrel Amber, 2 points.';
  game.hint = 'The team that did not score takes the hammer into the next end.';
}

export function applyShotScene(game, shot) {
  game.shotFrozen = true;
  game.help = false;
  game.paused = false;
  if (shot === '1') coverScene(game);
  else if (shot === '2') deliveryScene(game);
  else if (shot === '3') sweepScene(game);
  else if (shot === '4') scoredScene(game);
  else game.shotFrozen = false;
}
