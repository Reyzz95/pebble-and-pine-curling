// render.js — all canvas painting for Pebble & Pine Curling: the pebbled
// sheet seen from above, the house, granite stones with coloured handles,
// sweepers and their brush trail, the scoreboard, and every overlay.

import {
  BACK_LINE_X,
  GUARD_ZONE,
  HACK,
  HOG_LINE_X,
  HOUSE,
  RING_RADII,
  SHEET,
  STAGE,
  STONE_RADIUS,
  TEAMS,
  SeededRandom,
  clamp,
  weightLabel,
} from './config.js';
import { countingStones, simulatePath } from './physics.js';

// Clickable rectangles, shared with input.js through main.js.
export const UI_RECTS = {
  deliver: { x: 982, y: 560, w: 252, h: 52 },
  curlIn: { x: 982, y: 500, w: 122, h: 40 },
  curlOut: { x: 1112, y: 500, w: 122, h: 40 },
  start: { x: 330, y: 512, w: 320, h: 58 },
  bannerNext: { x: 330, y: 500, w: 320, h: 54 },
  helpBtn: { x: 1186, y: 14, w: 38, h: 38 },
  muteBtn: { x: 1138, y: 14, w: 38, h: 38 },
};

const INK = '#17303f';
const PAPER = '#f4ead8';
const ICE_LIGHT = '#eef6fa';
const ICE_DEEP = '#cfe4ee';

// Fixed pebble speckle so the ice texture never flickers between frames.
const PEBBLES = (() => {
  const rng = new SeededRandom(77123);
  const dots = [];
  for (let i = 0; i < 1500; i++) {
    dots.push({
      x: SHEET.left + rng.next() * (SHEET.right - SHEET.left),
      y: SHEET.top + rng.next() * (SHEET.bottom - SHEET.top),
      r: 0.7 + rng.next() * 1.5,
      a: 0.05 + rng.next() * 0.13,
    });
  }
  return dots;
})();

export function drawGame(ctx, game) {
  drawRoom(ctx);
  drawSheet(ctx, game);
  drawBrushTrail(ctx, game);
  if (game.mode === 'aim' || game.mode === 'charging' || game.mode === 'aiThink') {
    drawAimGuide(ctx, game);
  }
  drawStones(ctx, game);
  drawSweepers(ctx, game);
  drawTopBar(ctx, game);
  drawSidePanel(ctx, game);
  drawMessageLine(ctx, game);
  if (game.mode === 'title') drawTitle(ctx, game);
  if (game.mode === 'endBanner') drawEndBanner(ctx, game);
  if (game.mode === 'matchEnd') drawMatchEnd(ctx, game);
  if (game.help) drawHelp(ctx);
  if (game.paused) drawPause(ctx);
}

function drawRoom(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, STAGE.height);
  grad.addColorStop(0, '#16303f');
  grad.addColorStop(1, '#0b1c28');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  // Pine boards framing the sheet.
  ctx.fillStyle = '#5d4126';
  roundRect(ctx, SHEET.left - 14, SHEET.top - 14, SHEET.right - SHEET.left + 28, SHEET.bottom - SHEET.top + 28, 14);
  ctx.fill();
  ctx.fillStyle = '#77552f';
  roundRect(ctx, SHEET.left - 8, SHEET.top - 8, SHEET.right - SHEET.left + 16, SHEET.bottom - SHEET.top + 16, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  for (let x = SHEET.left - 8; x < SHEET.right + 8; x += 76) {
    ctx.beginPath();
    ctx.moveTo(x, SHEET.top - 8);
    ctx.lineTo(x, SHEET.top);
    ctx.moveTo(x, SHEET.bottom);
    ctx.lineTo(x, SHEET.bottom + 8);
    ctx.stroke();
  }
}

function drawSheet(ctx, game) {
  const ice = ctx.createLinearGradient(SHEET.left, 0, SHEET.right, 0);
  ice.addColorStop(0, ICE_DEEP);
  ice.addColorStop(0.35, ICE_LIGHT);
  ice.addColorStop(1, '#e3f0f6');
  ctx.fillStyle = ice;
  ctx.fillRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);

  for (const dot of PEBBLES) {
    ctx.fillStyle = `rgba(90,130,155,${dot.a})`;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Guard zone tint between hog line and house.
  ctx.fillStyle = 'rgba(232,135,30,0.07)';
  ctx.fillRect(GUARD_ZONE.fromX, SHEET.top, GUARD_ZONE.toX - GUARD_ZONE.fromX, SHEET.bottom - SHEET.top);

  drawHouse(ctx);

  // Centre line, hog line, tee line, back line.
  ctx.strokeStyle = 'rgba(23,48,63,0.55)';
  ctx.lineWidth = 2;
  line(ctx, SHEET.left, SHEET.centreY, SHEET.right, SHEET.centreY);
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = 5;
  line(ctx, HOG_LINE_X, SHEET.top, HOG_LINE_X, SHEET.bottom);
  ctx.strokeStyle = 'rgba(23,48,63,0.7)';
  ctx.lineWidth = 2;
  line(ctx, HOUSE.x, SHEET.top, HOUSE.x, SHEET.bottom);
  line(ctx, BACK_LINE_X, SHEET.top, BACK_LINE_X, SHEET.bottom);

  ctx.fillStyle = '#c0392b';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HOG LINE', HOG_LINE_X, SHEET.top + 22);
  ctx.fillStyle = 'rgba(23,48,63,0.75)';
  ctx.textAlign = 'right';
  ctx.fillText('BACK LINE', SHEET.right - 6, SHEET.bottom - 12);
  ctx.textAlign = 'center';
  ctx.fillText('GUARD ZONE', (GUARD_ZONE.fromX + GUARD_ZONE.toX) / 2, SHEET.bottom - 12);

  drawHack(ctx);

  // Club name painted under the ice at the delivery end.
  ctx.save();
  ctx.translate(300, SHEET.centreY + 128);
  ctx.rotate(0);
  ctx.fillStyle = 'rgba(23,48,63,0.20)';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('PEBBLE & PINE', 0, 0);
  ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText('C U R L I N G   C L U B', 0, 28);
  ctx.restore();

  // Lane arrows showing the direction of play.
  ctx.fillStyle = 'rgba(23,48,63,0.28)';
  for (const x of [250, 400, 540]) {
    ctx.beginPath();
    ctx.moveTo(x, SHEET.centreY - 14);
    ctx.lineTo(x + 30, SHEET.centreY);
    ctx.lineTo(x, SHEET.centreY + 14);
    ctx.closePath();
    ctx.fill();
  }
  void game;
}

function drawHouse(ctx) {
  const ringColours = ['#1d5f8a', '#f7fbfd', '#c0392b', '#f7fbfd'];
  for (let i = 0; i < RING_RADII.length; i++) {
    ctx.fillStyle = ringColours[i];
    ctx.beginPath();
    ctx.arc(HOUSE.x, HOUSE.y, RING_RADII[i], 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(23,48,63,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  // The button.
  ctx.fillStyle = '#17303f';
  ctx.beginPath();
  ctx.arc(HOUSE.x, HOUSE.y, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(23,48,63,0.8)';
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THE HOUSE', HOUSE.x, HOUSE.y - HOUSE.radius - 12);
}

function drawHack(ctx) {
  ctx.fillStyle = '#33424e';
  roundRect(ctx, HACK.x - 34, HACK.y - 30, 16, 60, 4);
  ctx.fill();
  ctx.fillStyle = '#8fa5b3';
  roundRect(ctx, HACK.x - 31, HACK.y - 24, 10, 20, 3);
  ctx.fill();
  roundRect(ctx, HACK.x - 31, HACK.y + 4, 10, 20, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(23,48,63,0.75)';
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HACK', HACK.x - 26, HACK.y + 52);
}

function drawBrushTrail(ctx, game) {
  for (const mark of game.trail) {
    const alpha = clamp(mark.life, 0, 1) * 0.55;
    ctx.save();
    ctx.translate(mark.x, mark.y);
    ctx.rotate(mark.angle);
    ctx.strokeStyle = `rgba(64,116,146,${alpha + 0.25})`;
    ctx.lineWidth = 4.2;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(-13, i * 5);
      ctx.lineTo(13, i * 5 + (i % 2 === 0 ? 2 : -2));
      ctx.stroke();
    }
    ctx.restore();
  }
  if (game.trail.length > 0 && (game.sweeping || game.mode === 'sliding')) {
    const last = game.trail[game.trail.length - 1];
    ctx.fillStyle = 'rgba(23,48,63,0.85)';
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BRUSH TRAIL', last.x, last.y - 46);
  }
}

function drawAimGuide(ctx, game) {
  const stone = game.aimStone;
  if (!stone) return;
  const sweepingPreview = false;
  const path = simulatePath(game.aimAngle, game.power, game.curlTurn, sweepingPreview);
  const shown = Math.max(2, Math.floor(path.points.length * 0.78));
  for (let i = 1; i < shown; i++) {
    const p = path.points[i];
    const fade = 1 - i / shown;
    ctx.fillStyle = `rgba(23,48,63,${0.25 + fade * 0.55})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.6 - fade * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  // Where the stone would come to rest, if nothing is in the way.
  ctx.strokeStyle = TEAMS[game.turn].colour;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(path.restX, path.restY, STONE_RADIUS + 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(path.restX - 7, path.restY);
  ctx.lineTo(path.restX + 7, path.restY);
  ctx.moveTo(path.restX, path.restY - 7);
  ctx.lineTo(path.restX, path.restY + 7);
  ctx.stroke();
}

function drawStones(ctx, game) {
  const ranked = countingStones(game.stones);
  const shotId = ranked.length ? ranked[0].id : -1;
  const sorted = [...game.stones].sort((a, b) => a.y - b.y);
  for (const stone of sorted) drawStone(ctx, stone, game);
  if (shotId !== -1 && game.mode !== 'title') {
    const shot = game.stones.find((s) => s.id === shotId);
    if (shot) {
      const pulse = 3 + Math.sin(game.time * 4) * 1.6;
      ctx.strokeStyle = '#f1c40f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(shot.x, shot.y, STONE_RADIUS + 6 + pulse, 0, Math.PI * 2);
      ctx.stroke();
      tag(ctx, shot.x, shot.y - STONE_RADIUS - 20, 'SHOT', '#7d6608', '#f9e79f');
    }
  }
  if (game.aimStone && (game.mode === 'aim' || game.mode === 'charging' || game.mode === 'aiThink')) {
    drawStone(ctx, game.aimStone, game);
  }
}

function drawStone(ctx, stone, game) {
  const team = TEAMS[stone.team];
  ctx.save();
  if (stone.fade > 0) ctx.globalAlpha = clamp(1 - stone.fade, 0, 1);
  // Shadow.
  ctx.fillStyle = 'rgba(23,48,63,0.30)';
  ctx.beginPath();
  ctx.ellipse(stone.x + 3, stone.y + 5, STONE_RADIUS, STONE_RADIUS * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();
  // Granite body.
  const granite = ctx.createRadialGradient(
    stone.x - 5, stone.y - 6, 2, stone.x, stone.y, STONE_RADIUS,
  );
  granite.addColorStop(0, '#b9c4cb');
  granite.addColorStop(0.65, '#77858e');
  granite.addColorStop(1, '#4c5a63');
  ctx.fillStyle = granite;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, STONE_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(23,48,63,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Coloured top and handle, rotated by the stone's turn.
  ctx.translate(stone.x, stone.y);
  ctx.rotate(stone.spinAngle || 0);
  ctx.fillStyle = team.colour;
  ctx.beginPath();
  ctx.arc(0, 0, STONE_RADIUS * 0.68, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.dark;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = team.dark;
  roundRect(ctx, -3.5, -11, 7, 22, 3.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(-4.5, -5, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (stone.order > 0) {
    ctx.fillStyle = 'rgba(23,48,63,0.85)';
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(stone.order), stone.x, stone.y + STONE_RADIUS + 11);
  }
  void game;
}

function drawSweepers(ctx, game) {
  const stone = game.deliveredStone;
  if (!stone || !game.sweeping) return;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 8 && !game.shotFrozen) return;
  const ux = speed > 1 ? stone.vx / speed : 1;
  const uy = speed > 1 ? stone.vy / speed : 0;
  const px = -uy;
  const py = ux;
  const team = TEAMS[stone.team];
  for (const side of [-1, 1]) {
    const baseX = stone.x + ux * 26 + px * side * 30;
    const baseY = stone.y + uy * 26 + py * side * 30;
    const brushSwing = Math.sin(game.time * 20 + side * 1.7) * 13;
    const brushX = stone.x + ux * 34 + px * (side * 8 + brushSwing * 0.4);
    const brushY = stone.y + uy * 34 + py * (side * 8 + brushSwing * 0.4);
    // Brush handle.
    ctx.strokeStyle = '#6e4a22';
    ctx.lineWidth = 4;
    line(ctx, baseX, baseY, brushX, brushY);
    // Brush head with bristles.
    ctx.save();
    ctx.translate(brushX, brushY);
    ctx.rotate(Math.atan2(uy, ux) + Math.PI / 2);
    ctx.fillStyle = '#6e4a22';
    roundRect(ctx, -17, -5, 34, 10, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.6;
    for (let i = -15; i <= 15; i += 4) {
      ctx.beginPath();
      ctx.moveTo(i, 5);
      ctx.lineTo(i + 2, 12);
      ctx.stroke();
    }
    ctx.restore();
    // Sweeper, seen from above: team jacket, head, cap.
    ctx.fillStyle = 'rgba(23,48,63,0.28)';
    ctx.beginPath();
    ctx.ellipse(baseX + 3, baseY + 5, 15, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22384a';
    ctx.beginPath();
    ctx.ellipse(baseX, baseY, 16, 13.5, Math.atan2(uy, ux), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.colour;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.fillStyle = '#e8b98d';
    ctx.beginPath();
    ctx.arc(baseX + ux * 4, baseY + uy * 4, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = team.dark;
    ctx.beginPath();
    ctx.arc(baseX + ux * 4, baseY + uy * 4, 7, Math.atan2(uy, ux) - 1.25, Math.atan2(uy, ux) + 1.25);
    ctx.fill();
  }
  tag(ctx, stone.x, stone.y - 58, 'SWEEPING!', '#7d3c05', '#fdebd0');
}

function drawTopBar(ctx, game) {
  ctx.fillStyle = 'rgba(9,26,38,0.92)';
  roundRect(ctx, 20, 12, 1240, 66, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(244,234,216,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = PAPER;
  ctx.font = 'bold 25px Georgia, serif';
  ctx.fillText('Pebble & Pine Curling', 40, 54);

  const amber = game.total.amber;
  const teal = game.total.teal;
  const cells = [
    { label: 'END', value: `${Math.min(game.end, game.endsTotal)} / ${game.endsTotal}`, x: 408 },
    { label: 'HAMMER', value: TEAMS[game.hammer].short, x: 560, colour: TEAMS[game.hammer].colour },
    { label: 'SCORE', value: `${amber} – ${teal}`, x: 790 },
  ];
  for (const cell of cells) {
    ctx.fillStyle = 'rgba(244,234,216,0.72)';
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillText(cell.label, cell.x, 36);
    ctx.fillStyle = cell.colour || '#ffffff';
    ctx.font = 'bold 31px Arial, sans-serif';
    ctx.fillText(cell.value, cell.x, 68);
  }
  // Hammer stone icon beside the word.
  drawMiniStone(ctx, 742, 56, TEAMS[game.hammer].colour, 11);
  ctx.fillStyle = 'rgba(244,234,216,0.85)';
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillText('KESTREL', 938, 42);
  ctx.fillStyle = TEAMS.amber.colour;
  ctx.fillText('●', 920, 42);
  ctx.fillStyle = 'rgba(244,234,216,0.85)';
  ctx.fillText('HARBOUR', 938, 66);
  ctx.fillStyle = TEAMS.teal.colour;
  ctx.fillText('●', 920, 66);

  drawIconButton(ctx, UI_RECTS.muteBtn, game.muted ? '✕♪' : '♪');
  drawIconButton(ctx, UI_RECTS.helpBtn, '?');
}

function drawSidePanel(ctx, game) {
  const x = 962;
  ctx.fillStyle = 'rgba(9,26,38,0.92)';
  roundRect(ctx, x, 92, 298, 536, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(244,234,216,0.30)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = PAPER;
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText('Scoreboard', x + 20, 126);

  drawScoreTable(ctx, game, x + 20, 142);
  drawStonesRemaining(ctx, game, x + 20, 292);
  drawTurnBanner(ctx, game, x + 20, 372);
  drawShotMeter(ctx, game, x + 20, 428);

  // Curl choice buttons.
  drawButton(ctx, UI_RECTS.curlIn, 'IN-TURN ↷', game.curlTurn === 1, TEAMS[game.turn].colour);
  drawButton(ctx, UI_RECTS.curlOut, 'OUT-TURN ↶', game.curlTurn === -1, TEAMS[game.turn].colour);

  const canDeliver = game.mode === 'aim' && TEAMS[game.turn].human;
  const label = game.mode === 'charging' ? 'RELEASE TO DELIVER' : 'HOLD TO DELIVER';
  drawButton(ctx, UI_RECTS.deliver, canDeliver || game.mode === 'charging' ? label : '···', canDeliver, '#c0392b');
}

function drawScoreTable(ctx, game, x, y) {
  const ends = Math.max(game.endsTotal, game.endScores.amber.length);
  const colW = 29;
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillStyle = 'rgba(244,234,216,0.7)';
  ctx.textAlign = 'left';
  ctx.fillText('END', x, y + 16);
  for (let i = 0; i < ends; i++) {
    ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), x + 122 + i * colW, y + 16);
  }
  ctx.fillText('TOT', x + 122 + ends * colW, y + 16);

  for (const [row, teamId] of ['amber', 'teal'].entries()) {
    const rowY = y + 34 + row * 40;
    ctx.fillStyle = row % 2 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.03)';
    roundRect(ctx, x - 6, rowY - 4, 270, 36, 7);
    ctx.fill();
    drawMiniStone(ctx, x + 12, rowY + 14, TEAMS[teamId].colour, 9);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(TEAMS[teamId].short, x + 28, rowY + 20);
    ctx.textAlign = 'center';
    ctx.font = 'bold 18px Arial, sans-serif';
    for (let i = 0; i < ends; i++) {
      const value = game.endScores[teamId][i];
      ctx.fillStyle = value === undefined ? 'rgba(255,255,255,0.35)' : '#ffffff';
      ctx.fillText(value === undefined ? '·' : String(value), x + 122 + i * colW, rowY + 21);
    }
    ctx.fillStyle = TEAMS[teamId].pale;
    ctx.font = 'bold 21px Arial, sans-serif';
    ctx.fillText(String(game.total[teamId]), x + 122 + ends * colW, rowY + 22);
  }
}

function drawStonesRemaining(ctx, game, x, y) {
  ctx.fillStyle = PAPER;
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Stones left this end', x, y);
  for (const [row, teamId] of ['amber', 'teal'].entries()) {
    const rowY = y + 26 + row * 34;
    const left = 8 - game.thrown[teamId];
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.fillText(TEAMS[teamId].short, x, rowY + 5);
    for (let i = 0; i < 8; i++) {
      const cx = x + 96 + i * 21;
      if (i < left) drawMiniStone(ctx, cx, rowY, TEAMS[teamId].colour, 8);
      else {
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, rowY, 8, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
}

function drawTurnBanner(ctx, game, x, y) {
  const team = TEAMS[game.turn];
  ctx.fillStyle = team.colour;
  roundRect(ctx, x, y, 258, 42, 9);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px Arial, sans-serif';
  ctx.textAlign = 'center';
  const text = game.mode === 'sliding'
    ? `${team.short} STONE AWAY`
    : team.human ? 'YOUR SHOT, KESTREL' : 'HARBOUR TO PLAY';
  ctx.fillText(text, x + 129, y + 28);
}

function drawShotMeter(ctx, game, x, y) {
  ctx.fillStyle = PAPER;
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Shot weight', x, y);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${Math.round(game.power * 100)}% · ${weightLabel(game.power)}`, x + 258, y);
  // Meter track with weight zones.
  const zones = [
    [0, 0.34, '#5dade2', 'GUARD'],
    [0.34, 0.54, '#58d68d', 'DRAW'],
    [0.54, 0.86, '#f5b041', 'HIT'],
    [0.86, 1, '#ec7063', 'PEEL'],
  ];
  for (const [from, to, colour] of zones) {
    ctx.fillStyle = colour;
    ctx.fillRect(x + from * 258, y + 10, (to - from) * 258, 16);
  }
  ctx.fillStyle = 'rgba(9,26,38,0.85)';
  ctx.font = 'bold 10px Arial, sans-serif';
  ctx.textAlign = 'center';
  for (const [from, to, , label] of zones) {
    ctx.fillText(label, x + ((from + to) / 2) * 258, y + 22);
  }
  const markerX = x + clamp(game.power, 0, 1) * 258;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(markerX, y + 6);
  ctx.lineTo(markerX - 7, y - 4);
  ctx.lineTo(markerX + 7, y - 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(markerX - 1.5, y + 8, 3, 20);

  ctx.fillStyle = 'rgba(244,234,216,0.85)';
  ctx.font = '15px Arial, sans-serif';
  ctx.textAlign = 'left';
  const curlText = game.curlTurn === 1 ? 'Curl: in-turn, bends right ↷' : 'Curl: out-turn, bends left ↶';
  ctx.fillText(curlText, x, y + 48);
}

function drawMessageLine(ctx, game) {
  ctx.fillStyle = 'rgba(9,26,38,0.92)';
  roundRect(ctx, 20, 634, 926, 66, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(244,234,216,0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText(game.message, 42, 664);
  ctx.fillStyle = 'rgba(244,234,216,0.72)';
  ctx.font = '15px Arial, sans-serif';
  ctx.fillText(game.hint, 42, 688);
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(9,26,38,0.72)';
  ctx.fillRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);
  panel(ctx, 190, 168, 600, 430);
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText('Pebble & Pine', 490, 248);
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('CURLING CLUB', 490, 292);
  drawMiniStone(ctx, 356, 330, TEAMS.amber.colour, 17);
  drawMiniStone(ctx, 624, 330, TEAMS.teal.colour, 17);
  ctx.font = 'bold 21px Arial, sans-serif';
  ctx.fillStyle = TEAMS.amber.dark;
  ctx.fillText('Kestrel Amber (you)', 490, 322);
  ctx.fillStyle = TEAMS.teal.dark;
  ctx.fillText('vs Harbour Teal', 490, 352);
  ctx.fillStyle = '#33424e';
  ctx.font = '18px Arial, sans-serif';
  ctx.fillText('Four ends, eight stones a side. Closest to the button scores;', 490, 396);
  ctx.fillText('the hammer throws last. Sweep to hold your line!', 490, 422);
  ctx.font = '16px Arial, sans-serif';
  ctx.fillText('Mouse aims · hold click or SPACE for weight, release to deliver', 490, 458);
  ctx.fillText('Hold S or mouse to sweep · Q/E curl · H help · P pause · M mute', 490, 482);
  drawButton(ctx, UI_RECTS.start, 'TAKE THE ICE  ▶', true, '#1d5f8a');
  void game;
}

function drawEndBanner(ctx, game) {
  ctx.fillStyle = 'rgba(9,26,38,0.55)';
  ctx.fillRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);
  panel(ctx, 240, 216, 500, 330);
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = 'bold 40px Georgia, serif';
  ctx.fillText(`End ${game.banner.end} scored`, 490, 292);
  ctx.font = 'bold 25px Arial, sans-serif';
  ctx.fillStyle = game.banner.colour;
  ctx.fillText(game.banner.headline, 490, 340);
  ctx.fillStyle = '#33424e';
  ctx.font = '19px Arial, sans-serif';
  ctx.fillText(game.banner.detail, 490, 378);
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText(`KESTREL ${game.total.amber} – ${game.total.teal} HARBOUR`, 490, 428);
  ctx.font = '17px Arial, sans-serif';
  ctx.fillStyle = '#33424e';
  ctx.fillText(`Hammer next end: ${TEAMS[game.hammer].name}`, 490, 462);
  drawButton(ctx, UI_RECTS.bannerNext, game.banner.button, true, '#1d5f8a');
}

function drawMatchEnd(ctx, game) {
  ctx.fillStyle = 'rgba(9,26,38,0.62)';
  ctx.fillRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);
  panel(ctx, 210, 196, 560, 380);
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(game.banner.headline, 490, 282);
  ctx.font = '21px Arial, sans-serif';
  ctx.fillStyle = '#33424e';
  ctx.fillText(game.banner.detail, 490, 326);
  ctx.font = 'bold 38px Arial, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText(`KESTREL ${game.total.amber} – ${game.total.teal} HARBOUR`, 490, 392);
  // Per-end line.
  ctx.font = 'bold 18px Arial, sans-serif';
  const lineA = game.endScores.amber.join('  ');
  const lineT = game.endScores.teal.join('  ');
  ctx.fillStyle = TEAMS.amber.dark;
  ctx.fillText(`Kestrel ends:  ${lineA}`, 490, 438);
  ctx.fillStyle = TEAMS.teal.dark;
  ctx.fillText(`Harbour ends:  ${lineT}`, 490, 466);
  drawButton(ctx, UI_RECTS.bannerNext, 'PLAY AGAIN  (R)', true, '#1d5f8a');
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(9,26,38,0.78)';
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  panel(ctx, 250, 86, 780, 548);
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = 'bold 36px Georgia, serif';
  ctx.fillText('How to curl at Pebble & Pine', 300, 148);
  ctx.font = '19px Arial, sans-serif';
  ctx.fillStyle = '#263b49';
  const lines = [
    'A match is 4 ends. Each end, both teams throw 8 stones, alternating.',
    'The team with the hammer throws last — a big edge, so guard it well.',
    '',
    'AIM      Mouse, or ← → for fine line. Q / E picks in-turn or out-turn curl.',
    'WEIGHT   Hold mouse or SPACE: the meter fills. Release to deliver.',
    'SWEEP    While your stone slides, hold S or the mouse. Brushing slicks',
    '            the ice, so the stone runs farther and straighter.',
    '',
    'SCORING  Only one team scores an end: one point for each of its stones',
    '            nearer the button than the opponent\'s best. No stones in the',
    '            house is a blank end, and the hammer stays put.',
    'RULES    A stone stopping short of the hog line is removed. Stones that',
    '            leave the sheet or cross the back line are out. Simplified',
    '            club rules: no free-guard zone, guards may be ticked any time.',
    '',
    'P pause · R restart match · M mute · H close help',
  ];
  lines.forEach((text, i) => ctx.fillText(text, 300, 196 + i * 27));
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(9,26,38,0.6)';
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.fillText('Paused', STAGE.width / 2, STAGE.height / 2 - 10);
  ctx.font = '20px Arial, sans-serif';
  ctx.fillText('Press P to resume', STAGE.width / 2, STAGE.height / 2 + 34);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PAPER;
  roundRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = '#8a6d3b';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(138,109,59,0.45)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x + 9, y + 9, w - 18, h - 18, 13);
  ctx.stroke();
}

function drawButton(ctx, rect, label, active, colour) {
  ctx.fillStyle = active ? colour : 'rgba(255,255,255,0.16)';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
  ctx.fill();
  ctx.strokeStyle = active ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = rect.w < 140 ? 'bold 16px Arial, sans-serif' : 'bold 19px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 7);
}

function drawIconButton(ctx, rect, label) {
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 9);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = rect.w < 140 ? 'bold 16px Arial, sans-serif' : 'bold 19px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 7);
}

function drawMiniStone(ctx, x, y, colour, r) {
  ctx.fillStyle = '#77858e';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.66, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
}

function tag(ctx, x, y, text, ink, fill) {
  ctx.font = 'bold 14px Arial, sans-serif';
  const w = ctx.measureText(text).width + 18;
  ctx.fillStyle = fill;
  roundRect(ctx, x - w / 2, y - 13, w, 24, 7);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.fillText(text, x, y + 4);
}

export function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
