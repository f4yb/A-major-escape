/*
  What happens while the narrator is talking before a level. The player can already move about and get ready,
  but nothing else has started yet.
*/
'use strict';

// While the narration plays: move the player with WASD (or the arrows when no human Chaser uses them), or drag them.
// No keys are collected and no sounds play until the level starts.
// It's a cut-down version of update(): you can move, but there are no keys, no Chaser and no clock.
function updateBriefing(dt) {
  const player = game.esc;
  // in the Chaser levels the arrow keys belong to the other player, so the Escapee can't borrow them
  const arrowsFree = !(game.play === 'chase' && game.ctl === 'keys');
  // right counts as 1 and left as 1, so taking one from the other gives 1, -1 or 0
  const moveX =
    (keysHeld.KeyD || (arrowsFree && keysHeld.ArrowRight) ? 1 : 0) -
    (keysHeld.KeyA || (arrowsFree && keysHeld.ArrowLeft) ? 1 : 0);
  const moveY =
    (keysHeld.KeyS || (arrowsFree && keysHeld.ArrowDown) ? 1 : 0) -
    (keysHeld.KeyW || (arrowsFree && keysHeld.ArrowUp) ? 1 : 0);
  const phone = phoneMode() ? phoneTarget() : null;
  if (phone && phone.h !== undefined) player.heading = phone.h; // the walker's facing still comes from the phone
  // the last part keeps it going for a moment after you let go, so the dot glides to a stop
  if (moveX || moveY || Math.hypot(player.vx || 0, player.vy || 0) > 1) {
    moveActor(player, moveX, moveY, ESCAPEE_SPEED, dt, 0.15);
    if (phoneMode()) tellPhoneWhereItIs(!(moveX || moveY));
  }
  // the compass keeps working during the narration: the dot turns as the walker turns,
  // so you can check which way they face before the level starts
  if (phoneMode() && player.heading !== undefined) {
    player.fx = Math.sin(player.heading);
    player.fy = -Math.cos(player.heading);
  }
  // tell the helper which wall the walker is facing
  const facingText = $('brieffacing');
  if (phoneMode()) {
    facingText.hidden = false;
    if (phone && NET.phone && NET.phone.live && phone.h !== undefined) {
      // turn it into words. There are eight directions of 45 degrees, so dividing by 45 and rounding gives the place in the list.
      // The % 8 is for when it rounds up to 8, which is a full turn and so the top wall again.
      const degrees = Math.round(((((phone.h * 180) / Math.PI) % 360) + 360) % 360);
      const direction = [
        'top wall',
        'top-right',
        'right wall',
        'bottom-right',
        'bottom wall',
        'bottom-left',
        'left wall',
        'top-left'
      ][Math.round(degrees / 45) % 8];
      facingText.textContent = 'Phone facing ' + degrees + '° (' + direction + ')';
      facingText.className = '';
    } else {
      facingText.textContent = 'Phone not sending: no compass';
      facingText.className = 'warn';
    }
  } else facingText.hidden = true;
}
