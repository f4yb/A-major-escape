/*
  The key's twinkle, which is the sound the whole game is built around, and the small sounds that go with it.
*/
'use strict';

/* ---------- Sound events ---------- */
// Dip the music for a moment so a sound can be heard over it.
// It's quicker than it sounds: down in about a hundredth of a second and most of the way back half a second later.
function duckAt(t) {
  if (!audio.duck) return;
  try {
    // start dipping just before the sound, but never in the past because the browser wouldn't like that
    // setTargetAtTime(where to go, when to start, how quickly). It moves fast at first and then slows down as it gets there,
    // which sounds more natural than a straight line.
    const t0 = Math.max(t - 0.03, Tone.now());
    audio.duck.gain.setTargetAtTime(0.25, t0, 0.012); // music drops to about a quarter...
    audio.duck.gain.setTargetAtTime(1, t0 + 0.2, 0.15); // ...then swells back
  } catch (e) {}
}

// pan: -1 = key on your left, +1 = on your right.  v: -1 = key in front, +1 = behind.
// (keyboard: in front = up the screen. phone: the way the walker is facing, see whereFromPlayer)
// notes: how many twinkle notes to play (the game plays 1 at a time; the direction test plays little bursts of 3)
// In order, it:
//   1. puts the sound in the right direction
//   2. sets how muffled it is
//   3. picks a note and plays it
//   4. adds the optional tick or thump
// How loud it is for the distance isn't done here. That's in sound-loop.js, so it can change smoothly between notes.
function radarPing(freq, pan, v, vel, t, notes) {
  // no sound yet (nobody has pressed Start), so there's nothing to do
  if (!audio.radar) return;
  const tt = Math.max(t, (audio.radar._lt || 0) + 0.006);
  // earPan keeps it in both ears when it's nearly straight ahead, placeHead does the binaural part
  const x = clamp(pan, -1, 1);
  v = clamp(v, -1, 1);
  audio.radarPan.pan.setValueAtTime(earPan(x), tt);
  if (BINAURAL) placeHead(audio.radarHead, x, v, tt);
  // The filter below is how you tell front from back. It throws away the high part of the sound, and the lower
  // the number, the duller it gets. v runs from -1 (in front) through 0 (at your side) to 1 (behind).
  // Pitch works in ratios, not steps, so we slide between the numbers with a power instead of a straight
  // line. That way it sounds like it changes evenly as you turn.
  // muffling: TWINKLE_MUFFLE_FRONT in front ... TWINKLE_MUFFLE_SIDE to the side ... TWINKLE_MUFFLE_BEHIND behind
  // With our numbers: in front (v = -1) comes out at 12000 Hz, at your side (v = 0) at 4000, and
  // behind (v = 1) at 1333. Halfway to the front (v = -0.5) is about 6900.
  audio.radarFilter.frequency.setValueAtTime(
    TWINKLE_MUFFLE_SIDE *
      Math.pow(
        v < 0 ? TWINKLE_MUFFLE_FRONT / TWINKLE_MUFFLE_SIDE : TWINKLE_MUFFLE_SIDE / TWINKLE_MUFFLE_BEHIND,
        -v
      ),
    tt
  );
  // twinkle: notes picked at random from a bright scale above freq (never the same note twice in a row),
  // each a little louder or softer than the last, like light catching the key
  // (these fractions are notes of a major scale: 5/4 is a third, 3/2 is a fifth, 2 is an octave up)
  // Multiplying a pitch by 2 always makes it one octave higher. So with our lowest note of 1320 Hz, the notes go
  // from 1320 up to 3960 Hz. Because they're all from the same scale, any order of them sounds nice.
  const ratios = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2, 3];
  for (let i = 0; i < (notes || 1); i++) {
    // Keep picking until it isn't the same as last time. Two the same in a row sounds like it got stuck
    let k;
    do {
      k = Math.floor(Math.random() * ratios.length);
    } while (k === audio.lastTwinkle);
    audio.lastTwinkle = k;
    // in this loop i * 0.035 spreads a burst of notes out slightly, so it sounds like a sparkle and not a chord
    const nt = playNote(
      audio.radar,
      freq * ratios[k],
      0.8,
      tt + i * 0.035,
      vel * lerp(0.8, 1, Math.random())
    ); // held 0.8 s so it rings out; only a small (2 dB) random glint so distance stays clear
    if (TWINKLE_DISSONANCE > 0)
      audio.radar.triggerAttackRelease(freq * ratios[k] * TWINKLE_CLASH, 0.8, nt, vel * TWINKLE_DISSONANCE); // the clashing partner note
  }
  // optional extra clues: a tick in front, a thump behind (off by default)
  // only one of these can be above 0 at a time, because something can't be in front and behind
  const front = clamp(-v, 0, 1),
    back = clamp(v, 0, 1);
  if (FRONT_BACK_MARKERS && front > 0.15 && audio.radarHi)
    playNote(audio.radarHi, Math.min(freq * 3, 5200), 0.02, tt, Math.min(1, vel * front));
  if (FRONT_BACK_MARKERS && back > 0.15 && audio.radarLo)
    playNote(audio.radarLo, 130, 0.12, tt, Math.min(1, vel * back));
  // "pumping" is when music audibly goes up and down all the time. With 5 or 6 twinkles a second it would never stop
  if (!musicOn()) duckAt(tt); // only dip the built-in music; dipping the checkpoint tracks on every beep makes them pump
}

// One sonar beep for the Chaser player.
// It gives back 0 if there's no sonar, so whoever called it doesn't get an error.
function sonarBeep(freq, t, vel) {
  if (!audio.sonar) return 0;
  return playNote(audio.sonar, freq, 0.06, t, vel);
}
