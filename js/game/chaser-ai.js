/*
  A Chaser played by the computer. None of the five levels use it at the moment (a person plays the
  Chaser), but it still works if a level in settings-levels.js is given ctl: 'ai'.

  The idea is to make it feel like something searching for you. If it always walked straight at you,
  you'd only ever run away from it and there'd be no time to listen for keys.
*/
'use strict';

// Computer Chaser. It does NOT beeline for you. Every few seconds it decides to:
//   wander  - walk to a random spot in the room
//   wrong   - head away from you, the wrong way
//   hunt    - go towards roughly where you were, but via a curved detour, not in a straight line
// It only goes straight for you when you are very close (it has spotted you).
// It has a list of places to walk to (game.aiPath) and a timer (game.aiT). When the timer runs out, or it gets to the end of the
// list, it makes a new plan. This runs on every frame.
function aiMove(dt) {
  const skill = AI_CHASER_SKILL[settings.diff] || AI_CHASER_SKILL.normal,
    player = game.esc,
    chaser = game.chs;
  // be fair: give them a few seconds before anything happens
  if (game.t < skill.grace) return; // head start for the Escapee
  // Bigger rooms need bigger distances. randomBetween(3, 5) gives any number from 3 to 5, and pointInRoom
  // makes sure it never tries to walk into a wall.
  const scale = clamp(roomScale, 0.6, 1.4),
    randomBetween = (a, b) => a + Math.random() * (b - a);
  const pointInRoom = (x, y) => ({ x: clamp(x, 40, roomW - 40), y: clamp(y, 40, roomH - 40) });
  // have they got close enough for it to notice them?
  const near = dist(chaser, player) < skill.detect * scale;

  if (near) {
    // spotted you: lunge
    // Forget the plan and go straight for them, 15% faster than normal. Clearing the timer means it'll make a
    // new plan the moment it loses them again.
    game.aiPath = [];
    game.aiT = 0;
    game.aiMode = 'lunge';
    moveActor(chaser, player.x - chaser.x, player.y - chaser.y, skill.speed * 1.15, dt, 0.5);
    return;
  }
  game.aiT -= dt;
  // time for a new plan
  if (game.aiT <= 0 || !game.aiPath.length) {
    // roll a dice to pick what to do next. For example with weights of 0.35 and 0.25: under 0.35 it wanders,
    // up to 0.60 it goes the wrong way, and anything above that it hunts
    const r = Math.random(),
      w = skill.weights;
    const mode = r < w.wander ? 'wander' : r < w.wander + w.wrong ? 'wrong' : 'hunt';
    game.aiMode = mode;
    if (mode === 'wander') {
      game.aiPath = [pointInRoom(randomBetween(40, roomW - 40), randomBetween(40, roomH - 40))];
    } else if (mode === 'wrong') {
      // (ax, ay) points straight away from the player, and (px, py) is the same arrow turned 90 degrees.
      // Going along the first and a bit along the second makes it back off at an angle
      // Taking the player's position away from the Chaser's gives an arrow pointing away from the player. m is how long that
      // arrow is, so dividing by m makes it 1 long. (The || 1 is there so we never divide by zero.)
      const ax = chaser.x - player.x,
        ay = chaser.y - player.y,
        m = Math.hypot(ax, ay) || 1,
        px = -ay / m,
        py = ax / m;
      // far = how far to back off, side = how much to drift sideways while doing it
      const far = randomBetween(150, 330) * scale,
        side = randomBetween(-140, 140) * scale;
      game.aiPath = [
        pointInRoom(chaser.x + (ax / m) * far + px * side, chaser.y + (ay / m) * far + py * side)
      ];
    } else {
      // it doesn't know exactly where you are, so it aims somewhere near you
      // this one can be out by up to skill.err in each direction, so Easy makes much worse guesses than Hard
      const gx = player.x + randomBetween(-skill.err, skill.err) * scale,
        gy = player.y + randomBetween(-skill.err, skill.err) * scale; // stale / inexact guess of where you are
      // the arrow from the Chaser to that guess, and then the same arrow turned sideways
      const dx = gx - chaser.x,
        dy = gy - chaser.y,
        m = Math.hypot(dx, dy) || 1,
        px = -dy / m,
        py = dx / m;
      const bend = randomBetween(110, 230) * scale * (Math.random() < 0.5 ? -1 : 1); // sideways detour
      // two points to walk to: halfway there but pushed out to one side, then the guess itself.
      // That's what makes the curve
      game.aiPath = [
        pointInRoom(chaser.x + dx * 0.5 + px * bend, chaser.y + dy * 0.5 + py * bend),
        pointInRoom(gx, gy)
      ];
    }
    // how long to stick with this plan before thinking again
    game.aiT = randomBetween(skill.think[0], skill.think[1]);
  }
  // walk to the next point on the path. Once we get there, cross it off
  // 14 pixels is close enough to count as being there. shift() takes the first one off the list
  const target = game.aiPath[0];
  if (dist(chaser, target) < 14) {
    game.aiPath.shift();
    return;
  }
  moveActor(chaser, target.x - chaser.x, target.y - chaser.y, skill.speed, dt, 0.6);
}
