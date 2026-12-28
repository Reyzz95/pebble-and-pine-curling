// input.js — mouse and keyboard for Pebble & Pine Curling. It translates raw
// events into game verbs (aim, charge, deliver, sweep, curl, pause...) and
// knows nothing about physics or scoring.

import { HACK, PHYSICS, STAGE, clamp } from './config.js';
import { UI_RECTS } from './render.js';

function inside(rect, x, y) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

// Canvas pixels from a pointer event, correcting for CSS scaling.
export function canvasPoint(canvas, event) {
  const bounds = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - bounds.left) / bounds.width) * STAGE.width,
    y: ((event.clientY - bounds.top) / bounds.height) * STAGE.height,
  };
}

export function attachInput(canvas, game, actions) {
  const keysDown = new Set();
  let mouseDownAt = null;

  canvas.addEventListener('pointermove', (event) => {
    const point = canvasPoint(canvas, event);
    game.pointer.x = point.x;
    game.pointer.y = point.y;
    if (game.mode === 'aim' && game.turn === 'amber') {
      actions.aimAt(point.x, point.y);
    }
  });

  canvas.addEventListener('pointerdown', (event) => {
    actions.unlockAudio();
    const point = canvasPoint(canvas, event);
    game.pointer.x = point.x;
    game.pointer.y = point.y;
    mouseDownAt = point;
    if (handleButtonClick(game, actions, point)) return;
    if (game.mode === 'sliding' && game.turn === 'amber') {
      game.sweepHeld = true; // holding the mouse brushes while it slides
      return;
    }
    if (game.mode === 'aim' && game.turn === 'amber') {
      actions.aimAt(point.x, point.y);
      actions.beginCharge();
    }
  });

  window.addEventListener('pointerup', () => {
    game.sweepHeld = false;
    if (game.mode === 'charging') actions.releaseCharge();
    mouseDownAt = null;
  });

  canvas.addEventListener('wheel', (event) => {
    if (game.mode === 'aim' && game.turn === 'amber') {
      event.preventDefault();
      actions.nudgeAim(event.deltaY > 0 ? 0.0016 : -0.0016);
    }
  }, { passive: false });

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if ([' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(key)) {
      event.preventDefault();
    }
    if (keysDown.has(key)) return;
    keysDown.add(key);
    actions.unlockAudio();
    switch (key) {
      case ' ':
        if (game.mode === 'title' || game.mode === 'endBanner' || game.mode === 'matchEnd') {
          actions.confirm();
        } else if (game.mode === 'aim' && game.turn === 'amber') {
          actions.beginCharge();
        } else if (game.mode === 'sliding' && game.turn === 'amber') {
          game.sweepHeld = true;
        }
        break;
      case 'enter':
        actions.confirm();
        break;
      case 'arrowleft':
      case 'a':
        actions.nudgeAim(-0.0022);
        break;
      case 'arrowright':
      case 'd':
        actions.nudgeAim(0.0022);
        break;
      case 'arrowup':
      case 'w':
        actions.nudgePower(0.02);
        break;
      case 'arrowdown':
        actions.nudgePower(-0.02);
        break;
      case 'q':
        actions.setCurl(1);
        break;
      case 'e':
        actions.setCurl(-1);
        break;
      case 's':
        if (game.mode === 'sliding' && game.turn === 'amber') game.sweepHeld = true;
        break;
      case 'h':
        actions.toggleHelp();
        break;
      case 'p':
        actions.togglePause();
        break;
      case 'm':
        actions.toggleMute();
        break;
      case 'r':
        actions.restart();
        break;
      default:
        break;
    }
  });

  window.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    keysDown.delete(key);
    if (key === ' ') {
      game.sweepHeld = false;
      if (game.mode === 'charging') actions.releaseCharge();
    }
    if (key === 's') game.sweepHeld = false;
  });

  return { keysDown, getMouseDownAt: () => mouseDownAt };
}

function handleButtonClick(game, actions, point) {
  if (inside(UI_RECTS.helpBtn, point.x, point.y)) {
    actions.toggleHelp();
    return true;
  }
  if (inside(UI_RECTS.muteBtn, point.x, point.y)) {
    actions.toggleMute();
    return true;
  }
  if (game.mode === 'title' && inside(UI_RECTS.start, point.x, point.y)) {
    actions.confirm();
    return true;
  }
  if ((game.mode === 'endBanner' || game.mode === 'matchEnd')
    && inside(UI_RECTS.bannerNext, point.x, point.y)) {
    actions.confirm();
    return true;
  }
  if (game.mode === 'aim' && game.turn === 'amber') {
    if (inside(UI_RECTS.curlIn, point.x, point.y)) {
      actions.setCurl(1);
      return true;
    }
    if (inside(UI_RECTS.curlOut, point.x, point.y)) {
      actions.setCurl(-1);
      return true;
    }
    if (inside(UI_RECTS.deliver, point.x, point.y)) {
      actions.beginCharge();
      return true;
    }
  }
  return false;
}

// Aim angle from the hack toward a pointer position, clamped to the sheet.
export function aimAngleToward(x, y) {
  const angle = Math.atan2(y - HACK.y, Math.max(60, x - HACK.x));
  return clamp(angle, -PHYSICS.maxAimAngle, PHYSICS.maxAimAngle);
}
