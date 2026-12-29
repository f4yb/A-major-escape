/*
  Moving round the room, hitting the walls, and choosing where everyone and everything starts.

  Some words you'll see a lot in this file:
    actor   = whoever is moving, the Escapee or the Chaser. The same code works for both
    x, y    = where they are, in pixels. (0, 0) is the TOP left corner, and y gets bigger going DOWN
    vx, vy  = their speed across and down, in pixels per second
    fx, fy  = the way they're facing, as an arrow that's 1 long
    dt      = seconds since the last frame. At 60 frames a second that's about 0.016
*/
'use strict';

/* =====================  GAME LOGIC  ===================== */
// Nobody gets to walk through the walls.
// PLAYER_RADIUS is there because x, y is the middle of the dot. Without it, half of the dot would go through the wall.
function keepInRoom(actor) {
  actor.x = clamp(actor.x, PLAYER_RADIUS, roomW - PLAYER_RADIUS);
  actor.y = clamp(actor.y, PLAYER_RADIUS, roomH - PLAYER_RADIUS); // open room: only the outer edge stops you
}

// Smooth movement: velocity eases towards the wanted velocity (tau = roughly how many seconds it takes to get
// most of the way), so you glide up to speed and glide to a stop instead of starting and stopping instantly.
// Step by step: work out the speed they want, move their real speed part of the way towards it, turn to face that
// way, take the step, and then deal with the walls.
// inputX and inputY are which way they're pushing, for example (1, 0) for right and (1, 1) for down and right.
function moveActor(actor, inputX, inputY, speed, dt, tau) {
  // if nobody said how glidey it should be, use 0.18. (The Chaser gets 0.3, so it feels heavier)
  tau = tau || 0.18;
  const inputLength = Math.hypot(inputX, inputY);
  // going diagonally presses two keys at once, which would be faster than going straight.
  // Dividing by the length makes it the same speed in every direction
  // Example: pushing right and down is (1, 1), which has a length of 1.41. Dividing by that gives 0.71 each way,
  // so the total speed is the same as going straight. If nothing is pressed, the speed they want is 0.
  const wantedVx = inputLength ? (inputX / inputLength) * speed : 0,
    wantedVy = inputLength ? (inputY / inputLength) * speed : 0;
  // how much of the way to the wanted speed we get this frame. Using exp() means it feels the same
  // whether the laptop is running at 30 frames a second or 144
  // At 60 frames a second with tau 0.2 this comes out at about 0.08, so each frame closes 8% of the gap.
  const blend = 1 - Math.exp(-dt / tau);
  actor.vx = (actor.vx || 0) + (wantedVx - (actor.vx || 0)) * blend;
  actor.vy = (actor.vy || 0) + (wantedVy - (actor.vy || 0)) * blend;
  const currentSpeed = Math.hypot(actor.vx, actor.vy);
  // only turn to face the way we're going if we're really moving, or the eyes would flicker when standing still
  if (currentSpeed > 4) {
    actor.fx = actor.vx / currentSpeed;
    actor.fy = actor.vy / currentSpeed;
  }
  // speed x time = distance. That's why it goes at the same speed on a slow laptop and a fast one
  actor.x += actor.vx * dt;
  actor.y += actor.vy * dt;
  // Work this out before keepInRoom moves them back inside, or we'd never know they tried to walk out.
  // -1 is the left (or top) wall, 1 is the right (or bottom) wall, and 0 means they're not touching one.
  actor.edgeX = actor.x < PLAYER_RADIUS ? -1 : actor.x > roomW - PLAYER_RADIUS ? 1 : 0; // pushing into the left / right wall
  actor.edgeY = actor.y < PLAYER_RADIUS ? -1 : actor.y > roomH - PLAYER_RADIUS ? 1 : 0; // top / bottom wall
  // how fast they were going when they hit it, so running into a wall can be louder than leaning on it
  actor.hitSp = actor.edgeX || actor.edgeY ? currentSpeed : 0;
  keepInRoom(actor);
  // stopped by a wall, so lose the speed in that direction. You can still slide along it
  if (actor.x <= PLAYER_RADIUS || actor.x >= roomW - PLAYER_RADIUS) actor.vx = 0;
  if (actor.y <= PLAYER_RADIUS || actor.y >= roomH - PLAYER_RADIUS) actor.vy = 0;
}

// Out of bounds: bumping the edge of the room plays a thud + rumble from that side (left wall = left ear;
// bottom wall = behind you, so muffled) and flashes the border red.
// who is 1 for the Escapee and 2 for the Chaser, so the sound goes to the right headphones.
function checkBump(actor, who) {
  const sideX = actor.edgeX || 0,
    sideY = actor.edgeY || 0;
  if (
    // three things have to be true: touching a wall, really moving into it, and 0.7 s since the last alarm
    // (without that last one it would go off non-stop while you lean on the wall)
    (sideX || sideY) &&
    (actor.hitSp || 0) > 5 &&
    game.t - (actor.lastBump === undefined ? -9 : actor.lastBump) > 0.7
  ) {
    actor.lastBump = game.t;
    // remember the time. drawRoom makes the border red for the next 0.4 seconds
    game.edgeFlash = game.t;
    let fromX = sideX,
      fromY = sideY;
    if (who === 1 && phoneMode()) {
      // turn the wall's side into the walker's left/right/ahead/behind, same as the keys
      const r = whereFromPlayer(sideX, sideY);
      fromX = r.h;
      fromY = r.v;
    }
    // the last number is how hard they hit it, from 0.3 to 1
    playBump(who, fromX, fromY, clamp(actor.hitSp / (who === 1 ? ESCAPEE_SPEED : CHASER_SPEED), 0.3, 1));
  }
}

// Where the Escapee and the Chaser start. A new game starts the Escapee in the middle of the room;
// going on to the next level keeps them where they finished the last one (game.carry).
// The Chaser starts in whichever corner is furthest from the Escapee.
function startPositions() {
  const escapee = game.carry
    ? {
        x: clamp(game.carry.x, PLAYER_RADIUS, roomW - PLAYER_RADIUS),
        y: clamp(game.carry.y, PLAYER_RADIUS, roomH - PLAYER_RADIUS)
      }
    : { x: roomW / 2, y: roomH / 2 };
  // stay 50 pixels off the walls
  // top right, top left, bottom right, bottom left
  const corners = [
    { x: roomW - 50, y: 50 },
    { x: 50, y: 50 },
    { x: roomW - 50, y: roomH - 50 },
    { x: 50, y: roomH - 50 }
  ];
  // On a new game the Escapee is in the middle, so all four corners are just as far away and we always use the first one.
  const chaser = game.carry
    // go through the corners and keep whichever one is furthest from the Escapee
    ? corners.reduce((a, b) => (dist(b, escapee) > dist(a, escapee) ? b : a))
    : corners[0];
  return { e: escapee, c: chaser };
}

// Pick random spots for the keys. A spot is thrown away if it's too close to a player or to another
// key. After 2500 goes we get less fussy, because a small room might not have enough space.
// This is called "try and check": pick somewhere random, see if it breaks any of the rules, and try again if it does.
// It sounds wasteful but it's simple, and the computer gets through hundreds of tries in no time.
function randomKeys(howMany) {
  const starts = startPositions(),
    chase = currentLevel().play === 'chase';
  const spots = [];
  let tries = 0;
  // keep going until there are enough keys, or we've had 5000 goes (so it can't get stuck forever)
  while (spots.length < howMany && tries < 5000) {
    tries++;
    const relax = tries > 2500;
    // 36 keeps keys away from the walls, so you never have to scrape along one to get it
    const spot = { x: 36 + Math.random() * (roomW - 72), y: 36 + Math.random() * (roomH - 72) };
    // In our normal room that's about 4 metres, so nobody gets a key just by standing still.
    // "continue" means give up on this spot and go back to the top of the loop for a new one.
    const minDistance = 0.28 * Math.hypot(roomW, roomH); // keys start well away from the middle (about a quarter of the room's diagonal)
    if (dist(spot, starts.e) < (relax ? minDistance * 0.5 : minDistance)) continue;
    // Rule 2: not right next to where the Chaser starts
    if (chase && dist(spot, starts.c) < (relax ? 60 : 120) * roomScale) continue;
    // Rule 3: not too close to a key we've already put down
    if (spots.some(k => dist(k, spot) < (relax ? 50 : 110) * roomScale)) continue;
    // it passed all three, so keep it
    spots.push(spot);
  }
  return spots;
}
