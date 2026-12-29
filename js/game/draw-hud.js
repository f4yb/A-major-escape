/*
  Drawing the text and warnings over the room, and the loop that keeps the whole game running.

  HUD is short for "heads-up display". It's what people call the information on top of a game.
*/
'use strict';

// The edges of the screen turn red as the Chaser closes in.
function drawDangerGlow(chase) {
  if (chase) {
    // 0 = far away, 1 = about to get caught. Squaring it further down keeps the red faint until it's really close
    const danger = clamp(1 - (game.dist / roomScale - 35) / 420, 0, 1);
    // clear in the middle and red towards the edges, so it never covers up the players
    if (danger > 0.05) {
      const glow = ctx.createRadialGradient(
        roomW / 2,
        roomH / 2,
        roomH * 0.35,
        roomW / 2,
        roomH / 2,
        Math.max(roomW, roomH) * 0.6
      );
      glow.addColorStop(0, 'rgba(120,0,10,0)');
      glow.addColorStop(1, 'rgba(120,0,10,' + (0.55 * danger * danger).toFixed(3) + ')');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, roomW, roomH);
    }
  }
}

// The strip along the top: level, who's playing, keys found, distance to the nearest key.
// The text is made by sticking pieces together. Each (something ? 'text' : '') only adds its piece when it makes sense.
function drawTopBar(chase) {
  ctx.font = '600 15px system-ui,Segoe UI,sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(0, 0, roomW, 30);
  ctx.fillStyle = '#35e0c2';
  ctx.textAlign = 'left';
  const lvName = LEVELS[settings.level] ? LEVELS[settings.level].name + '   ' : '';
  let who;
  if (phoneMode()) who = (chase ? 'ESCAPEE ' : 'SCAVENGER HUNT ') + (NET.manual ? '(MANUAL)' : '(PHONE)');
  else who = chase ? 'ESCAPEE (WASD)' : 'SCAVENGER HUNT (WASD or ARROWS)';
  ctx.fillText(
    lvName +
      who +
      '   keys ' +
      game.collected +
      ' / ' +
      game.total +
      (game.nearKey ? '   nearest key ' + (game.nearDist / PIXELS_PER_METRE).toFixed(1) + ' m' : '') +
      (!chase && !game.timeLimit ? '   time ' + fmtTime(game.t) : '') +
      (musicOn() ? '   music ' + (audio.trackStage + 1) : ''),
    12,
    7
  );
}

// The big clock. It goes red and starts blinking for the last 20 seconds.
function drawCountdown() {
  if (game.timeLimit) {
    // Doubling the time and rounding down gives a number that goes up twice a second. It's even, then odd, then even,
    // so the colour swaps every half a second.
    const low = game.timeLeft < 20,
      blink = low && Math.floor(game.t * 2) % 2 === 0;
    const boxW = 160,
      boxH = 54,
      boxX = roomW / 2 - boxW / 2,
      boxY = 38;
    ctx.fillStyle = 'rgba(0,0,0,.65)';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = low ? '#ff3b4e' : '#35e0c2';
    ctx.lineWidth = 2;
    ctx.strokeRect(boxX, boxY, boxW, boxH);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 36px ui-monospace,Consolas,monospace';
    ctx.fillStyle = blink ? '#ffd0d4' : low ? '#ff3b4e' : '#ffffff';
    // rounded up, so it says 0:01 until it's really over
    ctx.fillText(fmtTime(Math.ceil(game.timeLeft)), roomW / 2, boxY + boxH / 2 + 2);
    ctx.font = '600 15px system-ui,Segoe UI,sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
  }
}

// If the phone drops out mid-game, whoever is on the laptop needs to know quickly.
function drawPhoneWarning() {
  // big warning at the bottom if we've lost the phone mid game
  if (phoneMode() && !phoneLive()) {
    // two different problems: it was there and it stopped, or it never joined
    const msg = NET.phone ? 'PHONE NOT SENDING' : 'NO PHONE CONNECTED';
    ctx.font = '700 18px system-ui,Segoe UI,sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(0,0,0,.7)';
    ctx.fillRect(roomW / 2 - 130, roomH - 44, 260, 32);
    ctx.fillStyle = '#ffb454';
    ctx.fillText(msg, roomW / 2, roomH - 38);
    ctx.font = '600 15px system-ui,Segoe UI,sans-serif';
    ctx.textAlign = 'left';
  }
}

// Draw one whole frame, from the back to the front.
function draw() {
  // floor first, then everything on top of it
  drawRoom();
  if (game.state !== 'menu') {
    const chase = game.play === 'chase';
    // only the keys that haven't been picked up yet
    for (const k of game.keys) if (!k.got) drawKey(k, game.t);
    if (chase) drawActor(game.chs, '#ff3b4e', 'rgba(255,59,78,.45)', '#1a0509');
    drawActor(game.esc, '#35e0c2', 'rgba(53,224,194,.40)', '#04211c');

    drawNearestKeyLine();
    drawDangerGlow(chase);
    drawTopBar(chase);
    drawCountdown();
    drawPhoneWarning();
    if (chase) {
      ctx.fillStyle = '#ff3b4e';
      ctx.textAlign = 'right';
      ctx.fillText(
        game.ctl === 'ai'
          ? 'CHASER (computer, ' + (AI_CHASER_SKILL[settings.diff] || AI_CHASER_SKILL.normal).label + ')'
          : 'CHASER (ARROWS)',
        roomW - 12,
        7
      );
    }
  }
}

// when the last frame happened, so we can work out how long it's been
let lastT = 0;

// The main loop. The browser calls this just before every screen refresh. dt is capped at 0.05 s, so
// if the tab freezes for a second nobody gets teleported across the room.
// Everything starts here, about 60 times a second. The browser gives us the time, we move the game on by however
// much that is, draw it, and then ask the browser to call us again for the next one.
function frame(timestamp) {
  // timestamp is in milliseconds, so divide by 1000 to get seconds
  const dt = Math.min(0.05, (timestamp - lastT) / 1000 || 0);
  lastT = timestamp;
  if (game.state === 'playing') update(dt);
  else if (game.state === 'briefing') updateBriefing(dt);
  draw();
  opRender();
  sendHud();
  // without this line there would only ever be one frame
  requestAnimationFrame(frame);
}
