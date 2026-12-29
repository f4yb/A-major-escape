/*
  Small audio tools the other sound files share, like left/right panning and playing notes safely.
  The virtual head for binaural sound has its own file, virtual-head.js.
*/
'use strict';

/* =====================  AUDIO  ===================== */
// Everything to do with sound hangs off this one object. It starts nearly empty and initAudio() fills it in.
// What the starting values are for:
//   ready      = false until initAudio has finished building everything
//   fear       = how tense the music is right now, from 0 to 1
//   lastState  = what the game was doing last time we checked, so we notice when it changes
//   lastRadar, lastSonar, lastBeat = when each of those sounds last played, so we know when the next one is due
const audio = {
  ready: false,
  fear: 0,
  lastState: '',
  lastMusicT: 0,
  lastRadar: 0,
  lastSonar: 0,
  lastBeat: 0
};

// The orange message line in the menu. Call it with nothing to clear it.
function setStatus(msg) {
  // || '' means "or nothing". If msg is missing, the line goes blank.
  $('status').textContent = msg || '';
}

// Left/right pan for something at h (-1 = left, 1 = right).
// If it's within about 17 degrees of straight ahead (or straight behind) we keep it in the
// middle so you hear it in both ears, otherwise it's really hard to tell when you're facing it.
// h isn't an angle, it's the sine of one: 0 is straight ahead (or behind), 0.7 is about 45 degrees, 1 is right at your side.
function earPan(h) {
  // Math.abs throws away the minus sign, so we can do the sums once and not care which side it's on
  const sideways = Math.abs(h);
  let pan = 0;
  // 0.3 is where that 17 degrees comes from (sin of 17 is about 0.3). Past it, the pan grows from 0 up to 1.
  // The power of 0.7 makes it move over quickly at first, so a small turn is already easy to hear.
  // Going through the next line: take off the 0.3 that counts as "middle", divide by 0.7 so what's left goes from
  // 0 to 1, bend it with the power, and then Math.sign puts the left (-1) or right (+1) back on.
  if (sideways >= 0.3) pan = Math.sign(h) * Math.pow((sideways - 0.3) / 0.7, 0.7);
  // with the virtual head on we don't need this, so EAR_PAN (0 by default) turns it down to nothing
  if (BINAURAL) pan = pan * EAR_PAN;
  return pan;
}

// Play one note. Tone.js throws an error if two notes on the same instrument start at the same
// moment, so if they'd clash we push the second one a few milliseconds later.
// synth = which instrument, note = the pitch ('C2' or a number in Hz), dur = how long to hold it,
// t = when to play it on the audio clock, vel = how hard it's hit (0 to 1).
// It gives back the time it really used, in case somebody else needs to line up with it.
function playNote(synth, note, dur, t, vel) {
  // _lt is our own note of when this instrument last played (lt = last time)
  // 0.006 is 6 milliseconds, which is far too short for anybody to notice
  const tt = Math.max(t, (synth._lt || 0) + 0.006);
  synth._lt = tt;
  synth.triggerAttackRelease(note, dur, tt, vel);
  return tt;
}

// Runs one bit of audio setup. If it breaks we note the error and carry on, so one broken
// sound doesn't leave the whole game silent.
// name is only there so the error message can say which part went wrong. fn is the function to try.
function trySetup(name, fn) {
  try {
    fn();
  } catch (e) {
    console.error('[audio] ' + name, e);
    // the menu shows this list later on, so you don't have to open the browser's console to see what failed
    audio.errors.push(name + ': ' + ((e && e.message) || e));
  }
}
