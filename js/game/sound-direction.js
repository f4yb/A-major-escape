/*
  Works out where sounds should be coming from: the music (if it's set to move), and the scary layer.
*/
'use strict';

/* ---------- Dynamic fear music (called ~10x/s) ---------- */
// h: -1 key to the left .. +1 right (0 = straight ahead or behind).  v: -1 in front .. +1 behind.  close: 0 far .. 1 on top of it.
function setSpatial(h, v, close, ramp) {
  if (!audio.spPan) return;
  // turn "-1 to 1" into "how far behind", so everything in front counts as 0
  const back = clamp(v, 0, 1);
  audio.spPan.pan.rampTo(earPan(h), ramp);
  if (BINAURAL) placeHead(audio.spHead, h, v, 0, ramp);
  // A small number to the power of 0 is 1, so in front we get 16000 x 1. Fully behind it's to the power
  // of 1, so 16000 x (600 / 16000) = 600. In between it slides smoothly.
  audio.spFilter.frequency.rampTo(16000 * Math.pow(600 / 16000, back), ramp); // 16 kHz in front ... 600 Hz fully behind
  // never below 18%, so the music doesn't disappear when you're far away. Then up to 30% quieter if the key is behind you
  // close to the power of 1.2 bends the line a little, so most of the change happens when you're already near
  audio.spGain.gain.rampTo((0.18 + 0.82 * Math.pow(close, 1.2)) * (1 - 0.3 * back), ramp);
}

// Keep the scary layer coming from wherever the Chaser is.
// "Threat" is the built-in scary layer: the drone and the wind.
function updateThreat() {
  if (!audio.thPan) return;
  // if there's no Chaser, these are what we use: in the middle and not muffled
  let pan = 0,
    cutoff = 16000;
  if (game.state === 'playing' && game.play === 'chase') {
    // Chaser minus Escapee gives the arrow from the player to the Chaser
    const r = whereFromPlayer(game.chs.x - game.esc.x, game.chs.y - game.esc.y);
    pan = earPan(r.h);
    if (BINAURAL) placeHead(audio.thHead, r.h, r.v, 0, 0.12);
    const back = clamp(1.4 * r.v, 0, 1); // Chaser behind you (keyboard: below you on screen)
    // slides from 16000 Hz (clear) down to 2200 Hz (muffled) as the Chaser gets further behind you
    cutoff = 16000 * Math.pow(2200 / 16000, back); // muffled, but never silent: you must still hear it coming
  }
  // 0.12 seconds is slightly longer than the gap between calls (0.1), so each slide runs into the next one with no steps
  audio.thPan.pan.rampTo(pan, 0.12);
  audio.thFilter.frequency.rampTo(cutoff, 0.12);
}

// Move the music towards the nearest key (you only hear this if MUSIC_SPATIAL is on).
function updateSpatial() {
  if (!audio.tracks || game.state !== 'playing' || !game.nearKey) return;
  const dx = game.nearKey.x - game.esc.x,
    dy = game.nearKey.y - game.esc.y;
  const hyp = Math.hypot(dx, dy) || 1;
  // 1 = right on top of the key, 0 = 650 pixels away or more (that number gets scaled to the size of the room)
  const close = 1 - clamp(game.nearDist / (650 * roomScale), 0, 1);
  const r = whereFromPlayer(dx, dy);
  // the 1.4 makes front and behind reach full strength a bit before you're exactly facing it
  setSpatial(r.h, clamp(1.4 * r.v, -1, 1), close, 0.12);
}
