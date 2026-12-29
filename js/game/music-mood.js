/*
  Changes the mood of the music while you play. The closer the Chaser gets, the scarier (and quieter) it goes.
  music.js does the simpler jobs, like starting and stopping the tracks.
*/
'use strict';

// Called about 10 times a second. Works out how tense things are (0 = calm, 1 = terrifying) and
// adjusts the music to match.
// It goes in this order:
//   1. has the game just started, paused or ended? If so, fade the music in or out
//   2. work out how scary things should be right now (target)
//   3. make sure the music hasn't gone quiet by accident
//   4. move "fear" towards the target
//   5. use fear to set the drone, the noise, and how much the music gets out of the way of the Chaser
function updateMusic() {
  if (!audio.musicOK) return;
  const now = performance.now() / 1000;
  // how long since last time, in seconds. Never more than half a second, even if the laptop froze for a bit
  const dt = Math.min(0.5, now - (audio.lastMusicT || now));
  audio.lastMusicT = now;
  const playing = game.state === 'playing';

  // the game just started, paused or ended, so fade the music in or out
  // rampTo(volume, seconds) fades instead of jumping. In takes 0.8 seconds and out takes 0.5
  if (audio.lastState !== game.state) {
    audio.musicGain.gain.rampTo(
      playing && !audio.tracks && MUSIC && levelTrack() >= 0 ? MUSIC_LEVEL : 0,
      playing ? 0.8 : 0.5
    );
    if (audio.trackBus) {
      audio.trackBus.gain.rampTo(playing && musicOn() ? trackLevel() : 0, playing ? 0.8 : 0.5);
      if (game.state === 'over' || game.state === 'menu') stopTracksLater();
      if (playing) playLevelTrack();
    }
    audio.lastState = game.state;
  }
  // with no Chaser, the tension comes from how many keys are found and how near the next one is
  // Without a Chaser it starts at 0.28, finding keys adds up to 0.4, and being right next to one adds up to 0.32,
  // which makes exactly 1. With a Chaser it's only about distance: 1 when it's about to catch you, and
  // fading to 0 as it gets further away.
  const target = !playing
    ? 0
    : game.play === 'hunt'
      ? clamp(
          0.28 +
            (0.4 * game.collected) / Math.max(1, game.total) +
            0.32 * (1 - clamp(game.nearDist / (650 * roomScale), 0, 1)),
          0,
          1
        )
      : 1 - clamp((game.dist / roomScale - 35) / 420, 0, 1);
  if (playing) {
    // self-heal: whatever happened before, a running game must be audible
    if (Tone.context.state !== 'running') {
      try {
        Tone.context.resume();
      } catch (e) {}
    }
    // is the music less than half as loud as it should be? Then fade it back up. _healAt remembers when we last
    // did this, so there's 1.5 seconds for the fade to work before we try again
    if (audio.trackBus && musicOn()) {
      if (
        (audio.trackBus.gain.value < trackLevel() * 0.5 && !audio._healAt) ||
        (audio.trackBus.gain.value < trackLevel() * 0.5 && now - audio._healAt > 1.5)
      ) {
        audio._healAt = now;
        // forget any fade that's already booked in, otherwise the old one and the new one fight each other
        audio.trackBus.gain.cancelScheduledValues(Tone.now());
        audio.trackBus.gain.rampTo(trackLevel(), 0.4);
      }
      // once a second, also make sure the track is really playing
      if (now - (audio._playAt || 0) > 1) {
        audio._playAt = now;
        playLevelTrack();
      }
    }
  }
  // fear is the number everything below follows: 0 = calm, 1 = the Chaser is right there.
  // Each time we only go part of the way to the target, so big jumps get smoothed out.
  // Example: fear is 0, the target is 1, and this runs every 0.1 s, so we go 40% of the way each time.
  // That gives 0.4, then 0.64, then 0.78, and so on. It's quick at the start and gentle at the end.
  audio.fear += (target - audio.fear) * Math.min(1, dt * 4);
  const fear = audio.fear,
    glide = 0.12;
  // how far apart the drone and the "wrong" note are. When it's calm they sit a fifth apart, which sounds nice.
  // As fear goes up, the gap slides to a tritone (the horror film one), then to two notes almost on top
  // of each other, which is the most uncomfortable sound of the lot.
  const ratio =
    fear < 0.6
      ? lerp(1.4983, 1.4142, fear / 0.6) // fifth -> tritone
      : lerp(1.4142, 1.0595, (fear - 0.6) / 0.4); // tritone -> minor second
  {
    // Turn fear into sound. Every line is a starting value plus something that grows with fear. More fear means a
    // brighter drone, a louder clashing note and more wind.
    audio.droneFilter.frequency.rampTo(200 + 2200 * Math.pow(fear, 1.3), glide);
    audio.dissOsc.frequency.rampTo(55 * ratio, glide);
    audio.dissGain.gain.rampTo(0.06 + 0.4 * fear, glide);
    audio.lfo.frequency.rampTo(0.3, glide); // no fast pulsing either, just a slow swell
    audio.lfo.min = 0.85;
    audio.noiseGain.gain.rampTo(0.05 + 0.25 * fear * fear, glide);
    audio.noiseFilter.frequency.rampTo(350 + 2400 * fear, glide);
    audio.whineGain.gain.rampTo(0, glide); // no high whine: it sounded like beeping
  }
  audio.heartGain.gain.rampTo(0.4 + 0.8 * fear, glide);
  if (audio.tracks) {
    // With the recorded music playing, a Chaser nearby adds: a dissonant drone, rising noise and a high whine (the fear layer),
    // and drags the music down in speed and pitch the closer it gets.
    const chaseNow = playing && game.play === 'chase';
    // the old fear layer is only used if the Chaser's own sound is switched off, otherwise the two clash
    audio.musicGain.gain.rampTo(chaseNow && !CHASER_STEPS ? FEAR_LEVEL * Math.pow(fear, 1.1) : 0, 0.15);
    // 1 is normal speed. TRACK_SLOWDOWN is 0 at the moment, so this always comes out as 1
    const rate = chaseNow ? 1 - TRACK_SLOWDOWN * Math.pow(fear, 1.5) : 1;
    // only touch the players if the speed really changed, because changing it can make a tiny glitch
    if (Math.abs((audio.rate || 1) - rate) > 0.004) {
      audio.rate = rate;
      audio.tracks.forEach(t => {
        try {
          t.el.playbackRate = rate;
        } catch (e) {}
      });
    }
  }
  // Last job: get the music out of the Chaser's way. With CHASER_DUCK at 0.65 and the Chaser right on top of you,
  // the music is at 1 - 0.65 = 35% volume, and it's muffled as well.
  if (audio.chaseDuck) {
    const closeness = playing && game.play === 'chase' ? audio.fear : 0; // 0 = Chaser far away, 1 = on top of you
    audio.chaseDuck.gain.rampTo(1 - CHASER_DUCK * closeness, 0.15);
    audio.chaseDuckFilter.frequency.rampTo(20000 * Math.pow(1200 / 20000, CHASER_MUFFLE * closeness), 0.15);
  }
}
