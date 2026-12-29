/*
  Setting up a round and starting it.

  A round goes through these steps:
    startLevel (narration-play.js)  -> plays the voice and calls startGame(true) to set the room up
    updateBriefing (briefing.js)    -> runs while the voice is talking, so the player can move
    beginPlay                       -> the clock starts
    update (update.js)              -> runs every frame until somebody wins or loses
    finish (finish.js)              -> the end screen
*/
'use strict';

// startGame(true): set the level up (keys, Chaser, the player in the middle) but don't start it yet,
// so the player can be moved into position while the narration plays. beginPlay() then starts it.
// Without the true, it stops any talking and starts straight away. That's what pressing R does.
function startGame(setupOnly) {
  if (!setupOnly) stopNarration();
  applyRoom();
  // -9 means "nine seconds ago", so the wall doesn't start off red
  game.edgeFlash = -9;
  // copy what this level needs into "game", so the rest of the code doesn't have to keep looking it up
  const level = currentLevel(),
    isLevel = !!LEVELS[settings.level];
  game.play = level.play;
  game.timeLimit = level.time || 0;
  game.timeLeft = game.timeLimit;
  game.chaserSpeed = level.chaserSpeed || CHASER_SPEED;
  // a new token cancels any sound test that's still going (sound-tests.js explains tokens)
  audio.testToken = (audio.testToken || 0) + 1;
  audio.testing = false; // a running music test must never fade the game's music out
  if (audio.ready) {
    // the headphones might need to change, because some levels have one player and some have two
    applyRouting();
    try {
      if (Tone.context.state !== 'running') Tone.context.resume();
    } catch (e) {}
    if (audio.trackBus) {
      // drop any old fade and start a new one, half a second up to this level's volume
      audio.trackBus.gain.cancelScheduledValues(Tone.now());
      audio.trackBus.gain.rampTo(levelTrack() >= 0 ? trackLevel() : 0, 0.5);
      audio.busOn = true;
    }
    audio.lastState = ''; // make updateMusic redo its start-of-game setup
  }
  // put the Escapee down
  const starts = startPositions();
  // carry is only there if you pressed Next level. It's where the player was standing and which way they faced
  const carry = game.carry;
  // make a brand new Escapee, so no speed or anything else is left over from the last round
  game.esc = {
    x: starts.e.x,
    y: starts.e.y,
    fx: carry ? carry.fx : 1,
    fy: carry ? carry.fy : 0,
    vx: 0,
    vy: 0,
    heading: carry ? carry.heading : undefined
  };
  if (phoneMode()) {
    // a new game starts the walker in the middle of the room (the next level: where they already are),
    // so tell the phone to count steps from there
    // the phone's y goes up and ours goes down, so take it away from the height to flip it
    const xMetres = starts.e.x / PIXELS_PER_METRE,
      yMetres = (roomH - starts.e.y) / PIXELS_PER_METRE;
    sendRoom();
    netControl({ action: 'place', who: 'seeker', x: xMetres, y: yMetres });
    if (NET.phone) NET.phone = Object.assign({}, NET.phone, { x: xMetres, y: yMetres });
    // facing (0, -1) is up the screen, towards the top wall, which is how the walker stands when they calibrate
    if (!carry) {
      game.esc.fx = 0;
      game.esc.fy = -1;
    }
  }
  // and the Chaser
  // the Chaser faces left at the start, into the room
  game.chs = { x: starts.c.x, y: starts.c.y, fx: -1, fy: 0, vx: 0, vy: 0 };
  // keys are placed away from wherever the player starts (randomKeys uses startPositions too)
  // the order matters here. randomKeys needs game.carry, so we can only clear it afterwards
  const keySpots = randomKeys(level.keys);
  game.carry = null; // only the next level keeps the spot; replays and new games start in the middle again
  weaponsReset(); // Level 5: no throws yet
  // got = has it been picked up. ph is a random starting point for the glow, so they don't all pulse in time
  game.keys = keySpots.map(p => ({ x: p.x, y: p.y, got: false, ph: Math.random() * 6.28 }));
  game.total = game.keys.length;
  game.collected = 0;
  game.t = 0;
  game.ctl = level.ctl === 'ai' ? 'ai' : 'keys';
  game.aiT = 0;
  game.aiPath = [];
  game.aiMode = '';
  // Infinity is "as far away as possible". With no Chaser, that means nothing can ever count as being caught
  game.dist = game.play === 'chase' ? dist(game.esc, game.chs) : Infinity;
  // the narrator is about to talk, so stop here. beginPlay gets called when they've finished
  if (setupOnly) {
    hideAll();
    game.state = 'briefing';
    return;
  }
  beginPlay();
}

// Starts the level from wherever the player is now (the middle, or where you moved them during the narration).
// The clock is set back to 0 here because time went by during the narration, and that shouldn't count.
function beginPlay() {
  game.t = 0;
  game.edgeFlash = -9;
  game.timeLeft = game.timeLimit;
  game.esc.vx = 0;
  game.esc.vy = 0;
  game.dist = game.play === 'chase' ? dist(game.esc, game.chs) : Infinity;
  if (phoneMode()) tellPhoneWhereItIs(true); // the phone counts steps from this spot
  audio.fear = 0;
  // pretend every sound has only just played. Otherwise they'd all be "late" and go off together
  audio.lastRadar = audio.lastSonar = audio.lastBeat = audio.ready ? Tone.now() : 0;
  hideAll();
  // this one line is what really starts it. frame() sees it and begins calling update()
  game.state = 'playing';
  startTracks();
}
