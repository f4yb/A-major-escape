/*
  Win and lose sounds, the checkpoint music files, and initAudio(), which switches all the sound on.
*/
'use strict';

// Short sounds for the big moments: finding a key, winning, and getting caught.
// A "sting" is a short burst of music that marks a moment, like in a film when something jumps out.
function setupStings() {
  // soft and quick, because you hear this one a lot
  audio.chime = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'triangle' },
    envelope: { attack: 0.005, decay: 0.25, sustain: 0, release: 0.5 }
  });
  audio.chime.volume.value = KEY_CHIME_DB;
  audio.chime.connect(audio.bus1);
  audio.stingFilter = new Tone.Filter(1400, 'lowpass');
  // both players need to know the round is over, so these go to both pairs of headphones
  audio.stingFilter.connect(audio.bus1);
  audio.stingFilter.connect(audio.bus2);
  // sawtooth waves sound harsh, which is what we want here
  const sting = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'sawtooth' },
    envelope: { attack: 0.01, decay: 0.5, sustain: 0.25, release: 1.8 }
  });
  sting.volume.value = -12;
  sting.connect(audio.stingFilter);
  audio.sting = sting;
  // a burst of plain noise with no pitch, like a cymbal
  const crash = new Tone.NoiseSynth({ envelope: { attack: 0.005, decay: 0.6, sustain: 0 } });
  crash.volume.value = -14;
  crash.connect(audio.bus1);
  crash.connect(audio.bus2);
  audio.crash = crash;
}

/* ================= PLAYER 1 : CHECKPOINT MUSIC FILES ================= */
// The five music files. We load each one into a normal audio player and send that through Tone.js, so we
// can fade it like any other sound. Playing them this way means the browser streams them bit by bit,
// which matters because each file is about 40 MB.
function setupCheckpointTracks() {
  if (!MUSIC) return; // music switched off (see MUSIC in settings-narration.js)
  // file: means somebody double-clicked Index.html instead of starting app.py. Browsers won't let us send music
  // through our effects like that, so explain it and use the built-in sounds.
  if (location.protocol === 'file:') {
    audio.trackNote =
      'Your music files only play when the game is opened through a local server (run play-game.bat, or python app.py). Using the built-in music for now.';
    return;
  }
  const ctxT = Tone.getContext();
  // all five tracks go through this one knob, so one fade works for whichever is playing. It starts silent
  audio.trackBus = new Tone.Gain(0);
  // These four are only plugged in when MUSIC_SPATIAL is true. In that mode the music is the key finder: it comes
  // from the side the nearest key is on, gets louder as you close in, and is muffled when the key is behind you.
  audio.spFilter = new Tone.Filter(16000, 'lowpass', -12);
  audio.spPan = makePan();
  audio.spGain = new Tone.Gain(0.2);
  audio.spHead = BINAURAL ? makeHead() : new Tone.Gain(1);
  // these two always work, whatever MUSIC_SPATIAL is set to. updateMusic moves them when the Chaser gets close
  audio.chaseDuckFilter = new Tone.Filter(20000, 'lowpass', -12); // dulls the music as the Chaser closes in
  audio.chaseDuck = new Tone.Gain(1); // and turns it down
  if (MUSIC_SPATIAL)
    audio.trackBus.chain(
      audio.spFilter,
      audio.spHead,
      audio.spPan,
      audio.spGain,
      audio.chaseDuckFilter,
      audio.chaseDuck,
      audio.duck || audio.bus1
    );
  else audio.trackBus.chain(audio.chaseDuckFilter, audio.chaseDuck, audio.duck || audio.bus1); // straight through: same volume, both ears
  // map goes through the list of file names and turns each one into a loaded track.
  // el is the audio player and g is its volume knob.
  audio.tracks = TRACK_FILES.map((url, i) => {
    const el = new Audio();
    // start again from the beginning if the round goes on longer than the track
    el.loop = true;
    el.preload = 'auto';
    el.src = url;
    // browsers normally fix the pitch when you slow something down. We don't want that. There are three lines because
    // older browsers used their own names for it
    el.preservesPitch = false;
    el.mozPreservesPitch = false;
    el.webkitPreservesPitch = false; // so slowing it down also drops the pitch
    // every track gets its own volume control. Only the first one starts turned up
    const g = new Tone.Gain(i === 0 ? 1 : 0);
    g.connect(audio.trackBus);
    Tone.connect(ctxT.createMediaElementSource(el), g);
    // if even one is missing, use the built-in music for everything, so it doesn't change halfway through the game
    el.addEventListener('error', () =>
      disableTracks(
        'Could not load ' +
          url +
          '. Check the "music" folder sits next to Index.html. Using the built-in music instead.'
      )
    );
    return { el, g };
  });
  audio.trackStage = 0;
  // the synth drone / noise / whine stay silent until a Chaser is near: then they swell in as the "fear layer"
}

// Turns the sound on. Browsers only allow sound after a click, so this runs when someone presses
// Start or a test button. Running it twice is fine, the second time it stops early.
// It gives back true if there's sound and false if there isn't. "async" and "await" mean it can wait
// for the browser to say yes without freezing the page while it does.
async function initAudio() {
  // if the Tone.js script didn't load there's nothing we can do, but the game itself can still run
  if (typeof Tone === 'undefined') {
    setStatus(
      'Tone.js did not load (the CDN needs an internet connection, and ad-blockers can block it). The game will run silently.'
    );
    return false;
  }
  try {
    await Tone.start();
    if (Tone.context.state !== 'running') await Tone.context.resume();
  } catch (e) {
    setStatus('Could not start audio: ' + ((e && e.message) || e));
    return false;
  }
  // already set up, nothing left to do
  if (audio.ready) return true;
  audio.errors = [];

  // Each part goes through trySetup, so if one breaks the others still work.
  trySetup('buses', setupOutputs);
  // without outputs there is no point carrying on
  if (!audio.out2) {
    setStatus('Audio setup failed: ' + audio.errors.join(' | '));
    return false;
  }

  // now build everything. The order matters, the later ones plug into the earlier ones
  trySetup('radar', setupKeyTwinkle);

  trySetup('music', setupHorrorMusic);

  trySetup('sonar', setupChaserSonar);

  trySetup('bump', setupBumpAndChaser);
  trySetup('stings', setupStings);

  trySetup('tracks', setupCheckpointTracks);

  // from here on, the rest of the game is allowed to make noise
  audio.ready = true;
  applyRouting();
  if (audio.trackNote) setStatus(audio.trackNote + ' ' + $('status').textContent);
  if (audio.errors.length)
    setStatus(
      'Some audio parts failed to start (' + audio.errors.join(' | ') + '). ' + $('status').textContent
    );
  // three timers: the sound meters, keeping the music in line, and the main sound loop
  // setInterval runs something over and over. We keep what it gives back, so if initAudio gets called again we
  // can see that the timer is already running and not start a second one.
  if (!audio._mt)
    audio._mt = setInterval(() => {
      try {
        // keep the loudest level so far, because one short beep would be too quick to read
        if (audio.m1) {
          const v = audio.m1.getValue();
          if (typeof v === 'number') audio.pk1 = Math.max(audio.pk1, v);
        }
        if (audio.m2) {
          const v = audio.m2.getValue();
          if (typeof v === 'number') audio.pk2 = Math.max(audio.pk2, v);
        }
        const f = x => (isFinite(x) ? x.toFixed(0) + ' dB' : 'silent');
        $('meters').textContent =
          'Level the game produced since last test: P1 ' + f(audio.pk1) + ' | P2 ' + f(audio.pk2);
      } catch (e) {}
    }, 50);
  // every 2 seconds
  if (!audio._rt)
    audio._rt = setInterval(() => {
      try {
        resyncTracks();
      } catch (e) {}
    }, 2000);
  // every 30 milliseconds. This one matters the most, because it's what plays the twinkle and the Chaser
  if (!audio._timer)
    audio._timer = setInterval(() => {
      try {
        schedulerTick();
      } catch (e) {
        // this runs 33 times a second, so only complain about an error once
        if (!audio._tickErr) {
          audio._tickErr = 1;
          console.error(e);
          setStatus('Audio scheduler error: ' + e.message);
        }
      }
    }, 30);
  return true;
}
