/*
  More one-off sounds: the win/lose stings, the Chaser's growl or footsteps, the wall alarm and the key "ding".
*/
'use strict';

// The sound at the end of a round: rising notes for a win, a nasty chord for a loss.
function playStinger(kind) {
  if (!audio.ready || !audio.sting) return;
  const t = Tone.now() + 0.05;
  if (kind === 'escape') {
    // C, E, G and the next C up is a plain happy chord. i * 0.12 plays them one after another, not all together
    ['C5', 'E5', 'G5', 'C6'].forEach((n, i) => audio.sting.triggerAttackRelease(n, 0.4, t + i * 0.12));
  } else if (kind === 'caught') {
    // C and C# right next to each other clash horribly, and F# makes it worse. All four are played at once
    ['C2', 'C#2', 'F#2', 'G3'].forEach(n => audio.sting.triggerAttackRelease(n, 1.2, t));
    audio.crash.triggerAttackRelease(0.6, t);
  }
}

// One beat of the Chaser's sound. h: -1 left .. 1 right, v: -1 ahead .. 1 behind,
// alt: alternates 0/1 each beat, len: seconds until the next beat.
// dMetres: how far away the Chaser is. Only the loudness changes with distance (see chaserDb).
// sound-loop.js calls this every time a beat is due. It places the sound, sets the volume and brightness, and
// then plays whichever of the four sounds was picked in the menu.
function chaserStep(h, v, dMetres, alt, t, len) {
  if (!audio.chDist) return;
  len = len || 0.8;
  // turn dB into a plain volume between 0 and 1
  // for example -6 dB becomes about 0.5, and -24 dB (the quietest it goes) becomes about 0.06
  const volume = Math.pow(10, chaserDb(dMetres) / 20);
  const glide = 0.06; // glide time (s): smooth changes, no clicks
  audio.stepPan.pan.linearRampTo(earPan(h), glide, t);
  if (BINAURAL) placeHead(audio.stepHead, h, v, t, glide);
  // work out how muffled it should be. It's the same front/side/behind trick as the twinkle (see radarPing),
  // except the other three sounds only get duller once the Chaser is behind you
  const kind = settings.chaserSound || 'growl';
  const cutoff =
    kind === 'growl'
      ? GROWL_MUFFLE_SIDE *
        Math.pow(v < 0 ? GROWL_MUFFLE_FRONT / GROWL_MUFFLE_SIDE : GROWL_MUFFLE_SIDE / GROWL_MUFFLE_BEHIND, -v) // front bright, side duller, behind dull
      : 9000 * Math.pow(1800 / 9000, clamp(v, 0, 1)); // duller behind, but never lost
  audio.stepFilter.frequency.linearRampTo(cutoff, glide, t);
  audio.chDist.frequency.linearRampTo(12000, glide, t); // same brightness at every distance
  audio.chEchoSend.gain.linearRampTo(0.15, glide, t); // and the same small amount of room echo
  // Now play it. alt is 0 one time and 1 the next, so every kind of sound has two versions that take turns.
  // It sounds much more alive than the exact same noise over and over.
  if (kind === 'steps') {
    playNote(audio.footThud, alt ? 'G1' : 'F#1', 0.1, t, volume); // heel
    try {
      // the scuff comes 0.035 seconds after the heel, like a foot rolling forwards
      audio.footScuff.triggerAttackRelease(
        0.05,
        Math.max(t + 0.035, (audio.footScuff._lt || 0) + 0.006),
        volume * 0.8
      );
    } catch (e) {} // toe / scuff
    audio.footScuff._lt = t + 0.035;
  } else if (kind === 'chains') {
    playNote(audio.chain, alt ? 230 : 190, 0.12, t, volume); // clank...
    playNote(audio.chain, alt ? 260 : 210, 0.08, t + 0.07, volume * 0.6); // ...rattle
  } else if (kind === 'growl') {
    playNote(audio.growl, alt ? 'D2' : 'C#2', 0.7 * len, t, volume); // two notes a semitone apart: uneasy
  } else {
    const breath = alt ? audio.breathOut : audio.breathIn;
    if (alt) {
      // len is how long this breath has, so these are fractions of it. That way the breath always fits
      breath.envelope.attack = 0.05;
      breath.envelope.release = 0.45 * len;
    } // out: quick start, long fade
    else {
      breath.envelope.attack = 0.55 * len;
      breath.envelope.release = 0.12;
    } // in: slow swell, quick stop
    try {
      breath.triggerAttackRelease(0.6 * len, t, volume);
    } catch (e) {}
  }
}

// Pan for the alarm: centred if the wall is roughly ahead/behind (within ~17 degrees),
// fully in one ear once it's 45 degrees or more to that side.
// It's stricter than earPan. The alarm has to be obvious, so it goes right into one ear sooner.
// (This one only gets used if the virtual head is off or EAR_PAN is above 0.)
function alarmPan(h) {
  const sideways = Math.abs(h);
  return sideways < 0.3 ? 0 : Math.sign(h) * Math.min(1, (sideways - 0.3) / 0.4);
}

// Someone walked into a wall. who is 1 for the Escapee and 2 for the Chaser.
// sx and sy say which wall it was, and vel is how fast they were going.
function playBump(who, sx, sy, vel) {
  if (!audio.ready) return;
  const t = Tone.now() + 0.01;
  if (who === 1 && audio.alarm) {
    // hitting a corner touches two walls at once, so work out the direction in between them
    // sx: -1 wall to your left .. +1 right.  sy: -1 wall ahead .. +1 behind.
    const len = Math.hypot(sx, sy) || 1,
      h = sx / len,
      v = sy / len;
    audio.alarmPan.pan.setValueAtTime(BINAURAL ? alarmPan(h) * EAR_PAN : alarmPan(h), t);
    if (BINAURAL) placeHead(audio.alarmHead, h, v, t);
    audio.alarmFilter.frequency.setValueAtTime(6000 * Math.pow(700 / 6000, clamp(v, 0, 1)), t); // behind you = muffled
    // even a gentle bump is 60% volume, because you always need to hear this one
    const loud = 0.6 + 0.4 * vel;
    // two notes, twice, quickly. The second number is the pitch and the one with t in it is when it plays
    playNote(audio.alarm, 880, 0.11, t, loud); // nee-
    playNote(audio.alarm, 622, 0.11, t + 0.13, loud); // -naw
    playNote(audio.alarm, 880, 0.11, t + 0.26, loud);
    playNote(audio.alarm, 622, 0.11, t + 0.39, loud);
  } else if (who === 1 && audio.bumpThud) {
    // fallback if the alarm synth failed to start
    // This part only runs if the alarm couldn't be built. It's an older sound that does the same job
    audio.bumpPan.pan.setValueAtTime(BINAURAL ? sx * EAR_PAN : sx * 0.9, t); // wall on your left = left ear
    if (BINAURAL) placeHead(audio.bumpHead, sx, sy ? 1 : -0.3, t);
    audio.bumpFilter.frequency.setValueAtTime(sy > 0 ? 700 : 4500, t); // bottom wall = behind you = muffled
    playNote(audio.bumpThud, 'C2', 0.15, t, vel);
    try {
      audio.bumpRumble.triggerAttackRelease(0.2, t, vel * 0.6);
    } catch (e) {}
  } else if (who === 2 && audio.bump2) {
    playNote(audio.bump2, 'E2', 0.15, t, vel);
  }
}

// Two quick high notes: you got a key.
// E then B is a jump upwards, and going up sounds like good news.
function playKeyChime() {
  if (!audio.ready || !audio.chime) return;
  const t = Tone.now() + 0.02;
  audio.chime.triggerAttackRelease('E6', 0.1, t);
  audio.chime.triggerAttackRelease('B6', 0.2, t + 0.09);
}
