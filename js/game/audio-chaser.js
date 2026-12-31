/*
  Builds the Chaser's sounds, plus the thud and alarm for walking into a wall.

  Most sounds in here have an "envelope", which is how the volume changes from the start of a note to the end:
    attack  = how long it takes to reach full volume (tiny = it starts suddenly, long = it fades in)
    decay   = how long it takes to drop down from that peak
    sustain = how loud it stays while the note is held (0 = silent, 1 = full volume)
    release = how long it takes to fade out once the note ends
  Attack, decay and release are times in seconds. Sustain is a volume level.
*/
'use strict';

/* ================= PLAYER 2 : SONAR ================= */
// A beep to help the Chaser player find the Escapee. It's built but not used while SONAR is false.
function setupChaserSonar() {
  const sonar = new Tone.Synth({
    oscillator: { type: 'sine' },
    envelope: { attack: 0.003, decay: 0.13, sustain: 0, release: 0.05 }
  });
  // this goes to bus2, which is the Chaser player's headphones, so the Escapee never hears it
  audio.sonarGain = new Tone.Gain(0.9);
  sonar.chain(audio.sonarGain, audio.bus2);
  audio.sonar = sonar;
}

// A thud and a rumble for hitting a wall. The alarm below is what you normally hear now,
// this is only used if the alarm didn't start.
function setupBumpThud() {
  audio.bumpFilter = new Tone.Filter(4500, 'lowpass', -12);
  audio.bumpPan = makePan();
  audio.bumpGain = new Tone.Gain(1.2);
  // the thud is a pretend drum, and the rumble under it is brown noise (like pink noise, but deeper)
  audio.bumpThud = new Tone.MembraneSynth({
    pitchDecay: 0.05,
    octaves: 2.5,
    envelope: { attack: 0.001, decay: 0.25, sustain: 0, release: 0.1 }
  });
  audio.bumpRumble = new Tone.NoiseSynth({
    noise: { type: 'brown' },
    envelope: { attack: 0.003, decay: 0.22, sustain: 0, release: 0.05 }
  });
  audio.bumpHead = BINAURAL ? makeHead() : new Tone.Gain(1);
  // both sounds share the same filter, head and volume, so they always come from the same place
  audio.bumpThud.chain(audio.bumpFilter, audio.bumpHead, audio.bumpPan, audio.bumpGain, audio.bus1);
  audio.bumpRumble.connect(audio.bumpFilter);
}

// The alarm that tells a blindfolded player they've reached the edge.
// A square wave is the harsh, buzzy one from old video games. It doesn't sound like
// anything else in the game, so it's hard to mistake it for the key or the Chaser.
function setupWallAlarm() {
  // Out-of-bounds alarm for the Escapee: a two-tone "error" beep from the side the wall is on.
  // Wall on your right = right ear only. Wall ahead or behind = both ears (muffled if it's behind you).
  audio.alarmFilter = new Tone.Filter(6000, 'lowpass', -12);
  audio.alarmPan = makePan();
  audio.alarmGain = new Tone.Gain(0.32);
  audio.alarm = new Tone.Synth({
    oscillator: { type: 'square' },
    envelope: { attack: 0.004, decay: 0.05, sustain: 0.7, release: 0.04 }
  });
  audio.alarmHead = BINAURAL ? makeHead(ILD_ALARM_DB) : new Tone.Gain(1);
  audio.alarm.chain(audio.alarmFilter, audio.alarmHead, audio.alarmPan, audio.alarmGain, audio.bus1);
}

// The route all the Chaser's sounds take on their way to the Escapee's ears.
// All the voices share one path so we only have to work out the Chaser's position once.
function setupChaserPath() {
  // All four kinds of Chaser sound go through the same chain:
  // brightness filter -> behind filter -> virtual head -> pan -> volume -> the Escapee, plus a little echo.
  // The brightness and echo used to change with distance. Now chaserStep keeps them the same all the time,
  // because only the loudness is meant to tell you how close it is.
  audio.chDist = new Tone.Filter(12000, 'lowpass', -12);
  audio.stepFilter = new Tone.Filter(9000, 'lowpass', -12); // behind you = duller
  audio.stepPan = makePan();
  // This is where CHASER_MAX_DB gets used. Math.pow(10, dB / 20) turns decibels into a volume, so -8 dB comes out at about
  // 0.4. That's the loudest it can ever be, and chaserStep only turns it down from there.
  audio.stepGain = new Tone.Gain(1.1 * CHASER_STEP_LEVEL * Math.pow(10, CHASER_MAX_DB / 20));
  audio.stepHead = BINAURAL ? makeHead(ILD_STEPS_DB) : new Tone.Gain(1);
  // wet: 1 means you only get echo out of here. The plain sound goes a different way, so nothing plays twice
  audio.chEcho = new Tone.Freeverb({ roomSize: 0.82, dampening: 2500, wet: 1 });
  audio.chEchoSend = new Tone.Gain(0);
  audio.chDist.connect(audio.stepFilter);
  // a copy of the sound goes off to the echo, and the plain one carries on as normal
  audio.stepGain.connect(audio.chEchoSend);
  audio.chEchoSend.chain(audio.chEcho, audio.bus1);
}

// The four sounds the Chaser can make. All of them get built, and the menu decides which one plays.
function setupChaserVoices() {
  // footsteps: a low heel thud plus a short gritty scuff (the scuff is what lets you hear which side it's on)
  // You can't hear direction very well in low sounds, so a thud on its own would be hard to place. That's why
  // the footstep is two sounds: the thud makes it heavy, and the scuff on top tells you where it is.
  audio.footThud = new Tone.MembraneSynth({
    pitchDecay: 0.025,
    octaves: 2.5,
    envelope: { attack: 0.001, decay: 0.16, sustain: 0, release: 0.05 }
  });
  audio.footThud.volume.value = 5; // footsteps volume: raise both of these numbers (in dB) to make them louder
  audio.footThud.connect(audio.chDist);
  audio.footScuffBand = new Tone.Filter({ type: 'bandpass', frequency: 1100, Q: 0.7 });
  audio.footScuff = new Tone.NoiseSynth({
    noise: { type: 'pink' },
    envelope: { attack: 0.002, decay: 0.07, sustain: 0, release: 0.03 }
  });
  audio.footScuff.volume.value = 2;
  audio.footScuff.chain(audio.footScuffBand, audio.chDist);
  // chains: two metal clanks per drag
  // MetalSynth stacks up several tones that don't fit together, which is what real metal does when you hit it
  audio.chain = new Tone.MetalSynth({
    envelope: { attack: 0.001, decay: 0.35, release: 0.15 },
    harmonicity: 5.1,
    modulationIndex: 22,
    resonance: 3200,
    octaves: 1.2
  });
  audio.chain.volume.value = -14;
  audio.chain.connect(audio.chDist);
  // growl: gritty low FM tone
  // a high modulationIndex is what makes it rough. The slow attack makes it swell up instead of just starting
  audio.growl = new Tone.FMSynth({
    harmonicity: 0.5,
    modulationIndex: 14,
    oscillator: { type: 'sawtooth' },
    envelope: { attack: 0.08, decay: 0.2, sustain: 0.8, release: 0.25 },
    modulationEnvelope: { attack: 0.1, decay: 0.3, sustain: 0.6, release: 0.3 }
  });
  audio.growlBand = new Tone.Filter({ type: 'bandpass', frequency: 700, Q: 0.6 }); // keeps the gritty middle, where ears can place it
  audio.growl.volume.value = GROWL_VOLUME;
  audio.growl.chain(audio.growlBand, audio.chDist);
  // breathing: higher when breathing in, lower when breathing out
  // Breathing is just noise through a filter. The one for breathing in is higher (1700 Hz) and swells up slowly, and
  // breathing out is lower (850 Hz) and starts quickly, the same as when you do it yourself.
  audio.breathInBand = new Tone.Filter({ type: 'bandpass', frequency: 1700, Q: 1.1 });
  audio.breathOutBand = new Tone.Filter({ type: 'bandpass', frequency: 850, Q: 0.9 });
  audio.breathIn = new Tone.NoiseSynth({
    noise: { type: 'pink' },
    envelope: { attack: 0.4, decay: 0.05, sustain: 0.9, release: 0.15 }
  });
  audio.breathOut = new Tone.NoiseSynth({
    noise: { type: 'brown' },
    envelope: { attack: 0.06, decay: 0.1, sustain: 0.8, release: 0.4 }
  });
  audio.breathIn.chain(audio.breathInBand, audio.chDist);
  audio.breathOut.chain(audio.breathOutBand, audio.chDist);
  // the last bit of the path: virtual head, pan, volume, and into the Escapee's headphones
  audio.stepFilter.chain(audio.stepHead, audio.stepPan, audio.stepGain, audio.bus1);
  audio.bump2 = new Tone.MembraneSynth({
    pitchDecay: 0.04,
    octaves: 2,
    envelope: { attack: 0.001, decay: 0.2, sustain: 0, release: 0.1 }
  }); // Player 2 (human Chaser)
  audio.bump2.connect(audio.bus2);
}

/* ================= SHARED STINGS ================= */
// Runs the four functions above in order (the voices plug into the path, so the path goes first).
function setupBumpAndChaser() {
  setupBumpThud();
  setupWallAlarm();
  setupChaserPath();
  setupChaserVoices();
}
