/*
  The test buttons in the menu's "Sound setup" section. Handy for checking headphones before a round.

  Every test has a "token". Each time a test (or a game) starts, the token goes up by one. A test remembers
  its own number, and if the number has changed by the time its next step comes round, it knows something
  newer has started and stops. That way pressing the buttons quickly doesn't pile them all up.
*/
'use strict';

// Plays the first music track while pretending the key is in different places.
// (The music only actually moves about if MUSIC_SPATIAL is on.)
function testMusic() {
  if (!audio.tracks) {
    setStatus('No music files loaded, so there is no music to test.');
    return;
  }
  // one music test at a time
  if (audio.testing) return;
  audio.testing = true;
  // pretend the state hasn't changed, otherwise updateMusic would fade our test music straight back out
  audio.lastState = game.state;
  const myTest = (audio.testToken = (audio.testToken || 0) + 1);
  const tr = audio.tracks[0];
  // only the first track gets turned up
  audio.tracks.forEach((t2, i) => {
    t2.g.gain.value = i === 0 ? 1 : 0;
  });
  audio.trackBus.gain.rampTo(TRACK_LEVEL, 0.3);
  try {
    // go back to the start of the track
    tr.el.currentTime = 0;
  } catch (e) {}
  tr.el.play().catch(() => {});
  // each step is: label, left/right, front/behind, how close
  const steps = [
    ['key on your LEFT', -1, 0, 0.8],
    ['key AHEAD (both ears)', 0, -1, 0.8],
    ['key on your RIGHT', 1, 0, 0.8],
    ['key BEHIND (muffled)', 0, 1, 0.8],
    ['key FAR away (quiet)', 0, -1, 0.0],
    ['key right next to you (loud)', 0, -1, 1]
  ];
  let i = 0;
  // This does one step and then books itself to run again 2.2 seconds later, until the list runs out.
  const next = () => {
    if (audio.testToken !== myTest || game.state === 'playing' || game.state === 'paused') return; // game started: the test stops touching the music
    // that was the last one, so fade out, and pause it once the fade has finished
    if (i >= steps.length) {
      audio.trackBus.gain.rampTo(0, 0.4);
      setTimeout(() => {
        if (audio.testToken !== myTest) return;
        audio.testing = false;
        if (game.state !== 'playing') tr.el.pause();
        setStatus('Music test finished.');
      }, 600);
      return;
    }
    // take the next line from the list and unpack it into four names. i++ moves us on for next time
    const [label, h, v, c] = steps[i++];
    setSpatial(h, v, c, 0.3);
    setStatus('Music test: ' + label);
    setTimeout(next, 2200);
  };
  next();
}

// Plays the key from every direction, so you can check left and right aren't swapped.
function testDirection(t) {
  // in a round this gets turned down with distance, so put it back to full or the test might be too quiet to hear
  if (audio.distGain) {
    audio.distGain.gain.cancelScheduledValues(Tone.now());
    audio.distGain.gain.setValueAtTime(1, Tone.now());
  } // test at full volume
  // Direction check: three beeps from each direction (with the name shown as it plays),
  // then one slow lap round your head. Angles: 0 = straight ahead, 90 = right, 180 = behind, 270 = left.
  // Same maths as the game (including the extra muffling behind), so what you hear is what you get in play.
  const dirs = [
    ['LEFT', 270],
    ['AHEAD', 0],
    ['RIGHT', 90],
    ['BEHIND', 180],
    ['front-left', 315],
    ['front-right', 45],
    ['behind-right', 135],
    ['behind-left', 225]
  ];
  // turns an angle into the h and v that radarPing wants. Sine gives left/right, and cosine gives front/back.
  // The minus is because v is -1 in front, and the 1.4 is the same one the game uses.
  const at = (deg, when) => {
    const a = (deg * Math.PI) / 180;
    radarPing(900, Math.sin(a), clamp(-1.4 * Math.cos(a), -1, 1), 0.9, when, 3);
  };
  const myTest = (audio.testToken = (audio.testToken || 0) + 1);
  // shows a message after a delay, so the words on screen match what you're hearing
  const say = (msg, delay) =>
    setTimeout(() => {
      if (audio.testToken === myTest) setStatus('Direction test: ' + msg);
    }, delay * 1000);
  // "when" is a running total of seconds. Every direction gets booked in advance, each one 1.6 s after the last
  let when = 0;
  dirs.forEach(([name, deg]) => {
    say(name, when);
    for (let k = 0; k < 3; k++) at(deg, t + when + k * 0.32);
    when += 1.6;
  });
  say('full lap round your head, starting ahead and going clockwise (right, behind, left)', when);
  // 16 steps of 22.5 degrees is 360, so one whole lap
  for (let k = 0; k <= 16; k++) at(k * 22.5, t + when + k * 0.4);
  when += 17 * 0.4;
  say('finished. Press it again to repeat.', when + 0.3);
}

// The test buttons end up here. 1 = direction, 3 = music, anything else = the sonar beep.
async function testPlayer(n) {
  // the button press counts as the click the browser needs before it allows sound
  if (!(await initAudio())) return;
  // reset the level meters, so they show what this test produced
  audio.pk1 = audio.pk2 = -Infinity;
  if (audio.el1 && audio.el1.paused) audio.el1.play().catch(() => {});
  if (audio.el2 && audio.el2.paused) audio.el2.play().catch(() => {});
  if (n === 3) {
    testMusic();
    return;
  }
  const t = Tone.now() + 0.05;
  if (n === 1) {
    testDirection(t);
    return;
  } else {
    sonarBeep(700, t, 0.9);
    sonarBeep(700, t + 0.2, 0.9);
  }
  setStatus(
    'Played P' +
      n +
      ' test' +
      (n === 1 ? ' (left, centre, right, then in front, then behind)' : '') +
      ' (audio context: ' +
      Tone.context.state +
      ').' +
      (n === 2 && !audio.sonar ? ' The Chaser sonar failed to start: ' + audio.errors.join(' | ') : '')
  );
}

// A plain beep that doesn't use any of the game's audio. If you can't hear this one, the problem is
// the laptop's sound and not the game.
function rawBeep() {
  try {
    // A completely separate sound system, just for this one beep. o makes the tone and g is its volume.
    // webkitAudioContext is the old name for it on older iPhones and Macs.
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    ac.resume().then(() => {
      const o = ac.createOscillator(),
        g = ac.createGain();
      g.gain.value = 0.2;
      o.frequency.value = 660;
      o.connect(g);
      g.connect(ac.destination);
      o.start();
      o.stop(ac.currentTime + 0.4);
      setStatus(
        'Basic browser beep sent (context: ' +
          ac.state +
          '). Heard it? Then your speakers are fine and the problem is inside the game audio.'
      );
    });
  } catch (e) {
    setStatus('Basic beep failed: ' + e.message);
  }
}
