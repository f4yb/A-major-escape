/*
  The sounds that keep going during a round. schedulerTick() runs about 33 times a second and
  decides whether it's time for the next twinkle or the next growl.
*/
'use strict';

/* ---------- Scheduler: radar, sonar, heartbeat ---------- */
// Why it's done this way: JavaScript timers are a bit sloppy and can be late when the laptop is busy, which
// would make the twinkle stutter. The audio clock (Tone.now()) is very accurate. So this timer only
// checks "is a note nearly due?", and if it is, books it at an exact time on the audio clock.
// Every sound below follows the same three steps: how long between notes, is it time yet, book the next one.
// Think of it like a bus timetable. We don't stare at the clock waiting for the exact second. We look every so often, and
// if the next bus is about to leave, we get ready for it.
function schedulerTick() {
  if (!audio.ready) return;
  // two different clocks: audioNow is the sound card's, for notes, and realNow is the ordinary one, for everything else
  const audioNow = Tone.now();
  const realNow = performance.now() / 1000;
  // the slower jobs only need doing 10 times a second
  if (realNow - (audio._m || 0) > 0.1) {
    audio._m = realNow;
    updateMusic();
    updateSpatial();
    updateThreat();
  }
  // menu, pause and end screens stay quiet, so nothing below runs
  if (game.state !== 'playing') return;
  // book each sound a tiny bit early so the timing stays steady even if the laptop is busy
  // 0.04 seconds is a bit longer than the gap between checks (0.03), so there's always a check in time for the next note
  const LOOKAHEAD = 0.04;

  /* Escapee radar: nearest uncollected key */
  const beepVol = musicOn() ? BEEPS_UNDER_MUSIC : 1;
  if (game.nearKey && beepVol > 0) {
    const d = game.nearDist;
    const close = 1 - clamp(d / (650 * roomScale), 0, 1);
    // a constant twinkle: one note at a time, each ringing on under the next, so it never goes quiet.
    // Same pace and pitch everywhere; it just gets louder as you get closer (smoothly, as you move).
    // This is where the key gets louder. Pixels to metres, metres to dB (twinkleDb), dB to a volume. It happens on
    // every check and not only when a note plays, so notes that are still ringing get louder as well while you walk.
    if (audio.distGain) audio.distGain.gain.rampTo(Math.pow(10, twinkleDb(d / PIXELS_PER_METRE) / 20), 0.15);
    if (audio.twJitter === undefined) audio.twJitter = 1; // a little random unevenness, rolled once per note
    const interval = TWINKLE_GAP_S * audio.twJitter;
    // is the next note due before we'll get another chance to look?
    if (audioNow + LOOKAHEAD >= audio.lastRadar + interval) {
      // play it exactly one gap after the last note, or right now if we've fallen behind
      const t = Math.max(audio.lastRadar + interval, audioNow);
      audio.lastRadar = t;
      // make the next gap up to 25% shorter or longer, so it twinkles instead of ticking like a clock
      audio.twJitter = lerp(0.75, 1.25, Math.random());
      // where is the key from where they're standing right now?
      const dx = game.nearKey.x - game.esc.x,
        dy = game.nearKey.y - game.esc.y;
      const hyp = Math.hypot(dx, dy) || 1;
      // turn that into left/right and front/behind for whoever is wearing the headphones, then play it
      const r = whereFromPlayer(dx, dy);
      radarPing(TWINKLE_PITCH, r.h, clamp(1.4 * r.v, -1, 1), beepVol, t);
    }
  }

  /* The Chaser's sound for the Escapee: always audible anywhere in the room, same pace, louder as it closes in */
  if (CHASER_STEPS && game.play === 'chase') {
    // Same three steps as the twinkle: how long between beats, is it time, book the next one.
    const interval = chaserBeat(); // the same pace at every distance
    if (audioNow + LOOKAHEAD >= (audio.lastStep || 0) + interval) {
      const t = Math.max((audio.lastStep || 0) + interval, audioNow);
      audio.lastStep = t;
      // flips between 0 and 1, so we get left foot, right foot (or breathe in, breathe out)
      audio.stepFoot = 1 - (audio.stepFoot || 0);
      const r = whereFromPlayer(game.chs.x - game.esc.x, game.chs.y - game.esc.y);
      chaserStep(r.h, clamp(1.4 * r.v, -1, 1), game.dist / PIXELS_PER_METRE, audio.stepFoot, t, interval);
    }
  }

  /* Chaser sonar: ~2 s apart, tighter, higher, and doubled when near */
  if (SONAR && game.play === 'chase' && game.ctl === 'keys') {
    const d = game.dist;
    const close = 1 - clamp(d / (500 * roomScale), 0, 1);
    // This one speeds up like a parking sensor: every 2 seconds when they're far apart, 0.9 when they're close.
    // The pitch goes up as well, from 520 to 1250 Hz.
    const interval = lerp(2.0, 0.9, close);
    if (audioNow + LOOKAHEAD >= audio.lastSonar + interval) {
      const t = Math.max(audio.lastSonar + interval, audioNow);
      audio.lastSonar = t;
      const fq = lerp(520, 1250, close);
      sonarBeep(fq, t, 0.85);
      if (d < 260 * roomScale) sonarBeep(fq * 1.12, t + 0.13, 0.85);
    }
  }

  /* Heartbeat (scales with fear): switched off, set HEARTBEAT = true to bring it back */
  if (HEARTBEAT && audio.heart) {
    const f = audio.fear;
    // 48 beats a minute when you're calm, up to 173 when you're terrified. 60 / bpm turns that into seconds per beat
    const bpm = 48 + 125 * Math.pow(f, 1.2);
    const period = 60 / bpm;
    if (audioNow + LOOKAHEAD >= audio.lastBeat + period) {
      const t = Math.max(audio.lastBeat + period, audioNow);
      audio.lastBeat = t;
      // a heartbeat is two thumps, "lub" and "dub", with a small gap in between
      const gap = Math.min(0.2, period * 0.42);
      playNote(audio.heart, 'A1', 0.1, t, 1);
      playNote(audio.heart, 'F1', 0.1, t + gap, 0.7);
    }
  }
}
