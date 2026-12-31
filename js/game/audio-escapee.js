/*
  Builds what the Escapee listens to: their output and the twinkling key.
  (The built-in scary music is in horror-music.js.)
  These functions only build and plug things together. Nothing makes a sound until the game asks.

  Building sounds in code is like plugging in a guitar. The instrument goes into one pedal, then the
  next, then the amp. connect() is one cable, and chain() is a whole row of them.
*/
'use strict';

/* ---- per-player buses: everything for a player ends at its limiter ---- */
// Each player gets their own "bus", which is one pipe that all of their sounds go into.
// The limiter at the end stops anything getting painfully loud in the headphones.
// There's a 1 set for the Escapee and a 2 set for the Chaser player, and they're built exactly the same way.
function setupOutputs() {
  // -1 is the limit in dB. Anything louder than that gets squashed down instead of crackling
  audio.bus1 = new Tone.Gain(1);
  audio.out1 = new Tone.Limiter(-1);
  audio.bus1.connect(audio.out1);
  audio.bus2 = new Tone.Gain(1);
  audio.out2 = new Tone.Limiter(-1);
  audio.bus2.connect(audio.out2);
  // meters, so the menu can show whether any sound is really coming out
  // a meter only listens. It isn't on the way to the headphones, so it can't change the sound
  audio.m1 = new Tone.Meter({ smoothing: 0 });
  audio.out1.connect(audio.m1);
  audio.m2 = new Tone.Meter({ smoothing: 0 });
  audio.out2.connect(audio.m2);
  // pk = peak, the loudest so far. -Infinity dB is complete silence, so any sound at all will beat it
  audio.pk1 = audio.pk2 = -Infinity;
}

/* ================= PLAYER 1 : THE KEY'S GLISTEN ================= */
// The nearest key glistens: a stream of bell-like notes, one after another.
// FM means one wave wobbles the pitch of another one so fast that it turns into a new, richer sound.
// It's a cheap way of making something that sounds like a real bell.
// The FM bell's harmonicity of 2.01 (a slightly out-of-tune octave) makes each note shimmer.
// Four numbers describe how each note fades, and you'll see them all over the audio files:
//   attack  = how long it takes to reach full volume (tiny = it starts suddenly, long = it fades in)
//   decay   = how long it takes to drop down from there
//   sustain = how loud it stays while the note is held (0 = it doesn't, like a drum)
//   release = how long it takes to fade out after the note ends
function setupKeyTwinkle() {
  // Poly = it can play lots of notes at once. We need that because each note is still ringing when the next one starts
  const radar = new Tone.PolySynth({
    voice: Tone.FMSynth,
    // 64 notes at once is way more than we need, but it means it never cuts one off
    maxPolyphony: 64,
    options: {
      harmonicity: 2.01,
      // how strongly one wave bends the other. 2.5 is gentle and bell-like. The Chaser's growl uses 14, which is why it's rough
      modulationIndex: 2.5,
      oscillator: { type: 'sine' },
      modulation: { type: 'triangle' },
      envelope: { attack: 0.002, decay: 0.4, sustain: 0.2, release: 1.2 }, // bright strike, then a quiet hold that's still ringing when the next note arrives
      // this fades the wobble quicker than the note, so it starts bright and then mellows, the way a real bell does
      modulationEnvelope: { attack: 0.002, decay: 0.25, sustain: 0.1, release: 0.4 }
    }
  });
  radar.volume.value = TWINKLE_MAX_DB;
  // Now make the "pedals" one at a time. They get plugged together a bit further down.
  // the filter is what muffles the key when it's behind you, and -12 is how steeply it cuts (12 dB for every octave)
  audio.radarFilter = new Tone.Filter(12000, 'lowpass', -12);
  audio.radarPan = makePan();
  // an echo 0.12 seconds later, with 20% of it going round again. Only 7% of it is mixed in, so it's just a bit of sparkle
  audio.radarDelay = new Tone.FeedbackDelay(0.12, 0.2);
  audio.radarDelay.wet.value = 0.07;
  audio.radarGain = new Tone.Gain(1.5); // the game turns this down with distance (see twinkleDb); 1.5 = right at the key
  audio.distGain = new Tone.Gain(1); // distance volume: same for both ears, so the left/right difference stays at any distance
  // with binaural on this is a virtual head. With it off we put in a volume knob set to 1, which does nothing,
  // so the rest of the chain can stay the same either way
  audio.radarHead = BINAURAL ? makeHead(ILD_TWINKLE_DB) : new Tone.Gain(1);
  // distortion first, so the muffling for "behind you" also dulls the grit
  // (TWINKLE_DIST_MIX 0 = no distortion at all, the twinkle goes straight to the filter)
  if (TWINKLE_DIST_MIX > 0) {
    audio.radarDist = new Tone.Distortion({
      distortion: TWINKLE_DISTORTION,
      oversample: '4x',
      wet: TWINKLE_DIST_MIX
    });
    radar.chain(audio.radarDist, audio.radarFilter);
  } else radar.connect(audio.radarFilter);
  // chain() plugs these together in order, like guitar pedals:
  // muffle it, put it in a direction, add a touch of echo, set the volume, and out to the Escapee
  audio.radarFilter.chain(
    audio.radarHead,
    audio.radarPan,
    audio.radarDelay,
    audio.radarGain,
    audio.distGain,
    audio.bus1
  );
  // layered direction cues, sent through the same panner:
  //   in front (up the screen)  -> bright, with a sharp high "tick"
  //   behind  (down the screen) -> dull, with a low soft "thump"
  // You'll only hear these two if FRONT_BACK_MARKERS is true. Both are very short plain sounds
  audio.radarHi = new Tone.Synth({
    oscillator: { type: 'sine' },
    envelope: { attack: 0.001, decay: 0.04, sustain: 0, release: 0.02 }
  });
  audio.radarLo = new Tone.Synth({
    oscillator: { type: 'sine' },
    envelope: { attack: 0.004, decay: 0.16, sustain: 0, release: 0.06 }
  });
  audio.radarHi.connect(audio.radarHead);
  audio.radarLo.connect(audio.radarHead);
  // save it last. Other functions check for audio.radar, so if it's there they know the rest is ready too
  audio.radar = radar;
}
