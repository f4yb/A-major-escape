/*
  The heart of the game. update() runs once per frame: move everyone, pick up keys, check if it's over.

  If you only read one file to see how the game works, make it this one. Each frame it goes:
    1. add to the clock (and check on James in Level 5)
    2. move the Escapee, either with the keyboard or from the phone
    3. check if they walked into a wall
    4. move the Chaser
    5. pick up any key they're close enough to
    6. find the nearest key that's left
    7. see if somebody has won or lost
*/
'use strict';

// Phone mode: put the Escapee's dot wherever the walker is.
// There are two cases. Either someone on the laptop is holding a key to correct the dot, or nobody is and the dot
// follows the walker.
function followPhone(player, arrowsFree, dt) {
  // the Escapee is whoever's walking with the phone, so just follow the phone.
  // Drift fix: hold WASD (or the arrows, when no human Chaser is using them) on the laptop to steer
  // the dot yourself. The phone keeps giving the direction they're facing, and when you let go it
  // carries on counting steps from where you left the dot.
  const phone = phoneTarget();
  // each arrow counts as 1 or 0, so right minus left gives 1, -1, or 0 if you press both
  const moveX =
    (keysHeld.KeyD || (arrowsFree && keysHeld.ArrowRight) ? 1 : 0) -
    (keysHeld.KeyA || (arrowsFree && keysHeld.ArrowLeft) ? 1 : 0);
  const moveY =
    (keysHeld.KeyS || (arrowsFree && keysHeld.ArrowDown) ? 1 : 0) -
    (keysHeld.KeyW || (arrowsFree && keysHeld.ArrowUp) ? 1 : 0);
  const now = performance.now();
  if (phone) {
    player.heading = phone.h;
  }
  if (moveX || moveY) {
    // someone is steering, so move the dot like in a normal keyboard game and keep telling the phone where it's going
    NET.manual = true;
    moveActor(player, moveX, moveY, ESCAPEE_SPEED, dt, 0.2);
    if (player.heading !== undefined) {
      player.fx = Math.sin(player.heading);
      player.fy = -Math.cos(player.heading);
    } // still facing the way the walker faces
    tellPhoneWhereItIs(false);
  } else if (NET.manual) {
    // they've just let go. Stop dead, and send the phone the final spot so it can carry on counting from there
    NET.manual = false;
    player.vx = 0;
    player.vy = 0;
    tellPhoneWhereItIs(true);
  }
  // for half a second after a takeover, ignore positions the phone sent before it heard about it,
  // otherwise the dot snaps back to the drifted spot for a moment
  if (phone && !NET.dragging && !NET.manual && now > NET.manualUntil) {
    // positions only arrive 10 times a second, so ease towards them instead of jumping
    // (0.12 is how quick it is: smaller follows the phone more tightly but looks jerkier)
    // At 60 frames a second this moves about 13% of the remaining distance each frame. The dot is always catching
    // up a little, but you can't see it and it looks smooth.
    const ease = 1 - Math.exp(-dt / 0.12);
    const oldX = player.x,
      oldY = player.y;
    player.x += (phone.x - player.x) * ease;
    player.y += (phone.y - player.y) * ease;
    // we moved the dot ourselves, so work out what speed that was (distance divided by time)
    player.vx = (player.x - oldX) / Math.max(dt, 0.001);
    player.vy = (player.y - oldY) / Math.max(dt, 0.001);
    // face the way the walker is facing (heading 0 = up the screen). sin and cos turn an angle into an arrow
    player.heading = phone.h;
    player.fx = Math.sin(phone.h);
    player.fy = -Math.cos(phone.h);
    // if they've walked past a wall, set these so checkBump plays the thud from that side
    // The phone is allowed to go up to a metre past our walls, because a real person doesn't stop at a line on our map.
    // Our dot stays inside, but the alarm needs to know they've gone too far.
    player.edgeX = phone.x < PLAYER_RADIUS ? -1 : phone.x > roomW - PLAYER_RADIUS ? 1 : 0;
    player.edgeY = phone.y < PLAYER_RADIUS ? -1 : phone.y > roomH - PLAYER_RADIUS ? 1 : 0;
    player.hitSp = player.edgeX || player.edgeY ? ESCAPEE_SPEED : 0;
    keepInRoom(player);
  }
}

// One tick of the game. dt is how many seconds passed since the last one (a tiny number, like 0.016).
function update(dt) {
  // adding up all these tiny bits of time is what makes the game clock
  game.t += dt;
  if (isWeaponLevel()) weaponsUpdate();
  // shorter names, because these get used a lot
  const player = game.esc,
    chaser = game.chs,
    chase = game.play === 'chase';
  const arrowsFree = !(chase && game.ctl === 'keys'); // arrows belong to the human Chaser in levels 4-5
  // which keys is the player using?
  // "Head lock": with WASD the eyes turn the way you walk. With the arrow keys they keep pointing the same way
  // while you move. It's only about how the dot looks, the sound in keyboard mode always goes by the screen.
  const wasd = keysHeld.KeyW || keysHeld.KeyA || keysHeld.KeyS || keysHeld.KeyD;
  const arrowKey = keysHeld.ArrowUp || keysHeld.ArrowDown || keysHeld.ArrowLeft || keysHeld.ArrowRight;
  if (wasd)
    player.headLock = false; // using WASD: the head turns with you
  else if (arrowsFree && arrowKey) player.headLock = true; // using arrows: the head stays put, and keeps staying put while you glide to a stop
  const keepHead = arrowsFree && player.headLock;
  // remember this now, because moveActor is about to change it
  const oldFaceX = player.fx,
    oldFaceY = player.fy;
  if (phoneMode()) {
    followPhone(player, arrowsFree, dt);
  } else {
    moveActor(
      player,
      (keysHeld.KeyD || (arrowsFree && keysHeld.ArrowRight) ? 1 : 0) -
        (keysHeld.KeyA || (arrowsFree && keysHeld.ArrowLeft) ? 1 : 0),
      (keysHeld.KeyS || (arrowsFree && keysHeld.ArrowDown) ? 1 : 0) -
        (keysHeld.KeyW || (arrowsFree && keysHeld.ArrowUp) ? 1 : 0),
      ESCAPEE_SPEED,
      dt,
      0.2
    );
    if (keepHead) {
      player.fx = oldFaceX;
      player.fy = oldFaceY;
    }
  }
  // did they walk into a wall?
  checkBump(player, 1);
  // levels 4 and 5 only. Either the computer moves it (none of our levels do that) or a person does with the arrow keys
  if (chase) {
    if (game.ctl === 'ai') aiMove(dt);
    else
      moveActor(
        chaser,
        (keysHeld.ArrowRight ? 1 : 0) - (keysHeld.ArrowLeft ? 1 : 0),
        (keysHeld.ArrowDown ? 1 : 0) - (keysHeld.ArrowUp ? 1 : 0),
        game.chaserSpeed,
        dt,
        0.3
      );
    if (game.ctl === 'keys') checkBump(chaser, 2);
  }

  // close enough to grab a key?
  for (const k of game.keys) {
    if (!k.got && dist(k, player) < PICKUP_RADIUS + PLAYER_RADIUS) {
      k.got = true;
      game.collected++;
      playKeyChime();
    }
  }
  // find the nearest key they still need, because that is the one that twinkles
  let nearest = null,
    bestDistance = Infinity;
  // Start with "nothing found, infinitely far away". Go through the keys, and every time one is closer than the
  // best so far, it becomes the best so far. Whatever is left at the end is the closest.
  for (const k of game.keys) {
    if (!k.got) {
      const d = dist(k, player);
      if (d < bestDistance) {
        bestDistance = d;
        nearest = k;
      }
    }
  }
  // write it down for everyone else: the sound loop, the drawing and the phone all use these
  game.nearKey = nearest;
  game.nearDist = bestDistance;
  game.dist = chase ? dist(player, chaser) : Infinity;

  // and finally, is the round over?
  // "return finish(...)" ends the round and stops here, so you can't win and lose on the same frame.
  // The keys are checked first, so if you grab the last one just as you're caught, you win.
  if (game.collected >= game.total) return finish('escapee');
  if (chase && game.dist < CATCH_DISTANCE) return finish('chaser');
  if (game.timeLimit) {
    game.timeLeft = Math.max(0, game.timeLimit - game.t);
    if (game.timeLeft <= 0) return finish('timeout');
  }
}
