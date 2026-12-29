/*
  Working out directions for whoever is wearing the headphones, and telling the phone when we've moved its dot.
  whereFromPlayer() gets used in keyboard mode too, so this file matters even if there's no phone.
*/
'use strict';

// Works out where something is compared to the Escapee's ears.
// Returns h (-1 = left, 1 = right) and v (-1 = in front, 1 = behind).
// With the keyboard, "in front" means up the screen like it always did.
// With the phone it has to be relative to the way the walker is actually facing,
// otherwise the key would jump to the wrong ear as soon as they turn round.
// This is one of the most important functions in the game. Every sound with a direction goes through it: the
// key, the Chaser and the wall alarm. dx is how far the thing is to the right of the player on the map and dy is
// how far down it is.
function whereFromPlayer(dx, dy) {
  // divide by the length so only the direction is left, not how far away it is
  const len = Math.hypot(dx, dy) || 1;
  if (!phoneMode() || game.esc.heading === undefined) {
    // Keyboard mode, so there's nothing to turn. A key straight to the right gives h = 1 and v = 0.
    return { h: dx / len, v: dy / len };
  }
  // atan2 turns "this far across, this far up" into an angle. dy gets a minus because y goes DOWN on a screen.
  // That gives the key's direction on the map. Taking away the way the walker faces leaves the direction
  // from their point of view. Say the key is to the right of the map (90) and they're facing right too (90):
  // 90 - 90 = 0, so it's straight ahead of them and should be in both ears.
  const angle = Math.atan2(dx, -dy) - game.esc.heading; // 0 = straight ahead, goes clockwise
  // sin gives the left/right part and cos gives the front/back part
  return { h: Math.sin(angle), v: -Math.cos(angle) };
}

// Sends the Escapee's current spot to the phone (used by the keyboard takeover and by dragging).
// The phone resets its step counting to there. force = always send (e.g. the moment you let go).
// We need this because the phone only knows how far it has moved since the last place it was sure of. If we move
// the dot without telling it, it would carry on from the old spot and the dot would jump back.
function tellPhoneWhereItIs(force) {
  const now = performance.now();
  // the phone takes a moment to hear about this, so ignore what it sends for half a second
  NET.manualUntil = now + 500;
  const xMetres = game.esc.x / PIXELS_PER_METRE,
    yMetres = (roomH - game.esc.y) / PIXELS_PER_METRE; // game pixels -> metres for the phone
  // Change our own copy straight away too, instead of waiting for app.py to send the new position back.
  // Object.assign makes a fresh copy with x and y swapped for the new ones, and keeps everything else.
  if (NET.phone) NET.phone = Object.assign({}, NET.phone, { x: xMetres, y: yMetres });
  if (force || now - NET.lastPlace > 60) {
    // every 60 ms is plenty
    NET.lastPlace = now;
    netControl({ action: 'place', who: 'seeker', x: xMetres, y: yMetres });
  }
}
