/*
  The built-in scary music: a low drone, some wind and a note that goes out of tune when you're in danger.
  It's the backup for when our own music files can't be loaded. music-mood.js changes it during the round.
*/
'use strict';

/* ================= PLAYER 1 : HORROR MUSIC ================= */
// The built-in scary music, made from oscillators and noise. It's the backup for when our
// checkpoint tracks can't load.
// Nothing in here is a recording. It's all made from simple waves that never stop, and the game only turns their
// volume up and down. In the finished game you mostly won't hear it, because our own tracks play instead.
function setupHorrorMusic() {
  // this starts at 0, so everything below can be switched on now without making any noise yet
  audio.musicGain = new Tone.Gain(0); // fades in/out with game state
  audio.duck = new Tone.Gain(1); // dips the music for a moment on every radar ping
  // the fear layer (drone / noise / whine) is the Chaser's sound: it is placed where the Chaser is
  audio.thFilter = new Tone.Filter(16000, 'lowpass', -12);
  audio.thPan = makePan();
  audio.thHead = BINAURAL ? makeHead() : new Tone.Gain(1);
  audio.musicGain.chain(audio.thFilter, audio.thHead, audio.thPan, audio.duck);
  audio.duck.connect(audio.bus1);
  // a big, dark, echoey room. Dampening takes the brightness out of the echo so it sounds like a cellar and not a bathroom
  audio.reverb = new Tone.Freeverb({ roomSize: 0.86, dampening: 2200, wet: 0.33 });
  // the drone: three low notes through a filter that only lets the deep part out,
  // with an LFO (a very slow wave) gently turning the volume up and down so it seems to breathe
  audio.droneGain = new Tone.Gain(0.85);
  audio.tremGain = new Tone.Gain(1);
  audio.droneFilter = new Tone.Filter(160, 'lowpass', -24);
  audio.lfo = new Tone.LFO({ frequency: 0.3, min: 0.7, max: 1, type: 'sine' }).start();
  // LFO = low frequency oscillator. It's a wave that's too slow to hear, so we use it to move a volume knob instead
  audio.lfo.connect(audio.tremGain.gain);
  // 55 Hz is a low A. The second one is slightly out of tune on purpose, which makes it wobble
  const ROOT = 55;
  // sawtooth is buzzy, triangle is softer and sine is a pure hum. The last one is half the frequency,
  // which is one octave lower and gives it the weight
  audio.oscs = [
    new Tone.Oscillator(ROOT, 'sawtooth'),
    new Tone.Oscillator(ROOT * 1.004, 'triangle'),
    new Tone.Oscillator(ROOT / 2, 'sine')
  ];
  audio.oscs.forEach(o => {
    o.volume.value = -9;
    o.connect(audio.droneFilter);
    o.start();
  });
  // a fourth note that slowly slides out of tune with the others as the fear goes up (see updateMusic)
  audio.dissOsc = new Tone.Oscillator(ROOT * 1.4983, 'sawtooth'); // the fifth that rots into a semitone / tritone
  audio.dissGain = new Tone.Gain(0.06);
  audio.dissOsc.connect(audio.dissGain);
  audio.dissGain.connect(audio.droneFilter);
  audio.dissOsc.start();
  // and out: filter, slow breathing, big echo, overall volume, and into the music
  audio.droneFilter.chain(audio.tremGain, audio.reverb, audio.droneGain, audio.musicGain);

  // windy noise that rises as the danger does
  // Pink noise is like a waterfall or strong wind. A bandpass filter only keeps the part around one pitch, and
  // sliding that pitch upwards is what makes it sound like the wind is picking up.
  audio.noise = new Tone.Noise('pink');
  audio.noiseFilter = new Tone.Filter(400, 'bandpass');
  audio.noiseFilter.Q.value = 1.2;
  audio.noiseGain = new Tone.Gain(0.05);
  audio.noise.chain(audio.noiseFilter, audio.noiseGain, audio.musicGain);
  audio.noise.start();

  // a high whine. updateMusic keeps it silent now because it sounded like beeping
  audio.whine = new Tone.Oscillator(3300, 'sine');
  audio.whineGain = new Tone.Gain(0);
  audio.whineLfo = new Tone.LFO({ frequency: 5.5, min: 3100, max: 3600 }).start();
  audio.whineLfo.connect(audio.whine.frequency);
  audio.whine.chain(audio.whineGain, audio.musicGain);
  audio.whine.start();

  // heartbeat (switched off for now, see HEARTBEAT)
  // a MembraneSynth is a pretend drum. The pitch starts high and drops very quickly, which is what makes the thud
  const heart = new Tone.MembraneSynth({
    pitchDecay: 0.04,
    octaves: 3,
    envelope: { attack: 0.001, decay: 0.22, sustain: 0, release: 0.08 }
  });
  audio.heartGain = new Tone.Gain(0.3);
  heart.chain(audio.heartGain, audio.musicGain);
  audio.heart = heart;
  // only set if every line above worked. updateMusic checks this before it touches anything
  audio.musicOK = true;
}
