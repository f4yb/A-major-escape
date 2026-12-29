/*
  Starts and stops the background music. How it changes during a round is in music-mood.js.

  Two kinds of music can play here:
    our own checkpoint tracks (the normal way), or
    the built-in scary sounds from horror-music.js, if our files couldn't be loaded.
*/
'use strict';

// Our music files didn't load, so go back to the built-in sounds and say why.
function disableTracks(msg) {
  // it might get called once for every missing file, and we only need to do this once
  if (!audio.tracks) return;
  audio.tracks.forEach(t => {
    try {
      t.el.pause();
    } catch (e) {}
  });
  // everything else checks audio.tracks, so emptying it is what tells the rest of the game to use the built-in music
  audio.tracks = null;
  if (audio.trackBus) audio.trackBus.gain.value = 0;
  msg += ' The radar ping is back as the key finder.';
  // turn the built-in sounds back up to their normal levels
  if (audio.droneGain) {
    audio.droneGain.gain.value = 0.85;
    audio.noiseGain.gain.value = 0.05;
    audio.dissGain.gain.value = 0.06;
  }
  setStatus(msg);
}

// Each level plays one checkpoint file from start to finish (see track in LEVELS).
// All five are loaded the whole time. Starting a level means turning one up, turning the other four down, and
// putting them all back to the beginning.
function startTracks() {
  if (!audio.tracks) return;
  const n = levelTrack();
  audio.trackStage = n;
  audio.tracks.forEach((t, i) => {
    t.g.gain.value = i === n ? 1 : 0;
    try {
      t.el.pause();
      t.el.currentTime = 0;
    } catch (e) {}
  });
  if (n < 0) return; // no music this level
  // play() doesn't finish straight away, and the browser is allowed to refuse. catch is what runs if it does
  audio.tracks[n].el.play().catch(err => {
    if (audio.tracks)
      setStatus('The browser blocked the music from starting: ' + ((err && err.message) || err));
  });
}

// (re)start the current level's file if the browser paused it; leaves the other four alone
// Browsers sometimes pause audio by themselves, for example when the laptop goes to sleep.
function playLevelTrack() {
  if (!musicOn()) return;
  const el = audio.tracks[audio.trackStage] && audio.tracks[audio.trackStage].el;
  if (el && el.paused) el.play().catch(() => {});
}

// Wait for the fade-out to finish before pausing, otherwise the music cuts off suddenly.
// It checks again after the 1.5 seconds, because somebody might have started a new round by then.
function stopTracksLater() {
  setTimeout(() => {
    if (audio.tracks && !audio.testing && game.state !== 'playing' && game.state !== 'paused')
      audio.tracks.forEach(t => t.el.pause());
  }, 1500);
}

// A safety check that runs every two seconds.
// In an older version several tracks played on top of each other and could drift apart. This nudges any stray one
// back in line if it's more than 0.03 seconds out. Now that only one plays, it has nothing to do.
function resyncTracks() {
  // only one file plays at a time now, so there is nothing to line up
  if (!audio.tracks || game.state !== 'playing' || audio.trackStage < 0) return;
  const master = audio.tracks[audio.trackStage].el;
  audio.tracks.forEach((t, i) => {
    if (i === audio.trackStage || t.el.paused || t.el.seeking) return;
    if (Math.abs(t.el.currentTime - master.currentTime) > 0.03) t.el.currentTime = master.currentTime;
  });
}
