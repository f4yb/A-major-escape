/*
  Level 5 only: James throws things, the player ducks, and whoever is on the laptop says if they made it.

  One throw, from start to finish:
    0.0 s   the "duck" shout plays
    then    the weapon starts, coming from in front
    + 2 s   it's right over their head, and the panel says DUCK NOW!
    after   somebody presses Ducked or Didn't duck. If nobody does within 8 seconds, the player lives
*/
'use strict';

/* =====================  LEVEL 5: JAMES'S WEAPONS  ===================== */
// !! turns it into true or false. It's only true for Level 5.
function isWeaponLevel() {
  const L = LEVELS[settings.level];
  return !!(L && L.weapons);
}

// Add a line to the "What happened" list. Newest first, and only the last five are kept.
// unshift puts it at the front of the list, and setting the length to 5 drops anything older off the end.
function opLog(msg) {
  game.opLog = game.opLog || [];
  game.opLog.unshift(fmtTime(game.t || 0) + '  ' + msg);
  game.opLog.length = Math.min(game.opLog.length, 5);
}

// Clear everything from last time before a round starts.
function weaponsReset() {
  weaponStop();
  // throwN counts how many throws there have been. weapon is the one in the air right now, or null if there isn't one
  game.throwN = 0;
  game.weapon = null;
  game.weaponName = '';
  game.opLog = [];
  game.hear = isWeaponLevel() ? "The game as normal: the key's twinkle and the Chaser's growl." : '-';
  if (isWeaponLevel()) weaponPlayers(); // start loading the files now, so they're ready by the first throw
}

// The duck call and the weapons, loaded once from music/, played into the Escapee's ears
function weaponPlayers() {
  if (audio.wp || !audio.ready || !audio.bus1) return audio.wp;
  const weaponGain = new Tone.Gain(WEAPONS.level).connect(audio.bus1),
    duckGain = new Tone.Gain(WEAPONS.duckLevel).connect(audio.bus1);
  // we fetch the files ourselves: Tone.Player's own loader garbles file names that have spaces in them
  // This makes one player and fills it in once the file arrives. The .then lines run one after another:
  // get the file, check it worked, take the raw data, decode it into sound, and put that in the player.
  const player = (file, out) => {
    const p = new Tone.Player().connect(out);
    fetch('music/' + encodeURIComponent(file))
      .then(r => {
        if (!r.ok) throw new Error(r.status);
        return r.arrayBuffer();
      })
      .then(b => Tone.context.decodeAudioData(b))
      .then(buf => {
        p.buffer = new Tone.ToneAudioBuffer(buf);
      })
      .catch(e => console.warn('[weapons] could not load music/' + file, e));
    return p;
  };
  // one player for the shout, and a list with one player for each throw
  const sounds = {
    duck: player(WEAPONS.duckFile, duckGain),
    fly: WEAPONS.files.map(file => player(file, weaponGain))
  };
  return (audio.wp = sounds);
}

// Cut off any weapon that's still in the air.
function weaponStop() {
  if (!audio.wp) return;
  try {
    audio.wp.duck.stop();
    audio.wp.fly.forEach(p => p.stop());
  } catch (e) {}
}

// Start throw number n (0 is the first): duck call, then the weapon. Times are on the game clock (game.t).
function weaponThrow(n) {
  const sounds = weaponPlayers();
  // % (remainder) makes it go back to the start of the list if there were ever more throws than names
  const name = WEAPONS.names[n % WEAPONS.names.length];
  // the weapon has to wait for the shout to finish. If the file hasn't loaded, 0.75 s is a sensible guess
  const duckLen = sounds && sounds.duck.loaded ? sounds.duck.buffer.duration : 0.75;
  const flyAt = duckLen + WEAPONS.gap; // seconds after the throw starts
  // t0 is when it started, flyAt is when the weapon sets off, and overAt is when it's overhead. The last two are seconds after t0
  game.weapon = { n, t0: game.t, flyAt, overAt: flyAt + WEAPONS.overheadAt, name };
  game.weaponName = name;
  try {
    // book both sounds now on the audio clock, so the gap between them is always exactly the same
    // 0.03 seconds from now, so there's time to book them both
    const t = Tone.now() + 0.03;
    if (sounds && sounds.duck.loaded) sounds.duck.start(t);
    const flySound = sounds && sounds.fly[n % sounds.fly.length];
    if (flySound && flySound.loaded) flySound.start(t + flyAt);
    else console.warn('[weapons] ' + WEAPONS.files[n] + ' is not loaded');
  } catch (e) {
    console.warn('[weapons]', e);
  }
  // these two are only for the person watching the laptop
  game.hear =
    "The DUCK call, then James's " + name + ' flying in from in front, over their head, and away behind.';
  opLog('Throw ' + (n + 1) + ' of ' + WEAPONS.times.length + ': ' + name);
}

// That throw is finished with, so back to normal.
function weaponEnd() {
  game.weapon = null;
  game.hear = "The game as normal: the key's twinkle and the Chaser's growl.";
}

// Operator: ✓ ducked (they live) / ✗ didn't duck (dead: Level 5 is lost)
// The number keys 3 and 4 do the same as the two buttons.
function weaponJudge(ducked) {
  const weapon = game.weapon;
  if (!weapon || game.state !== 'playing' || game.t - weapon.t0 < weapon.flyAt) return; // only once the weapon is flying
  if (ducked) {
    opLog('Ducked: the ' + weapon.name + ' missed');
    weaponEnd();
  } else {
    opLog('Did NOT duck: hit by the ' + weapon.name);
    weaponEnd();
    // this ends the whole level, not just the throw
    finish('weapon');
  }
}

// Every frame while Level 5 is playing
// Either nothing is in the air and we're waiting for the next one, or something is and we're waiting for an answer.
function weaponsUpdate() {
  const weapon = game.weapon;
  if (!weapon) {
    if (game.throwN < WEAPONS.times.length && game.t >= WEAPONS.times[game.throwN])
      // throwN++ uses the number first and then adds one, so the next time round it's looking for the next throw
      weaponThrow(game.throwN++);
    return;
  }
  // nobody pressed anything for 8 seconds, so be nice and let them live
  if (game.t - weapon.t0 >= weapon.overAt + WEAPONS.judgeFor) {
    opLog('Throw ' + (weapon.n + 1) + ' not judged (no button pressed): they live');
    weaponEnd();
  }
}
