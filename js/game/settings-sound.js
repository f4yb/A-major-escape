/*
  Settings, part 2: how the music, the Chaser and the key's twinkle sound.
  If you're tuning these, change one at a time and listen on headphones before you change another.

  A quick guide to the units, because they come up all the time:
    dB (decibels) = how loud. 0 means "leave it alone", minus numbers are quieter. -6 dB is half the signal.
    Hz (hertz)    = how high a sound is. A deep rumble is about 50, a bright bell is in the thousands.
    low-pass filter = something that lets low sounds through and blocks the high ones. The "cutoff" is
                      where it starts blocking, so a lower cutoff means a duller, more muffled sound.
*/
'use strict';

const MUSIC_LEVEL = 0.35; // built-in synth music (only used if the music files can't be loaded)

// The Chaser's sound, played from where the Chaser is. Pick it in Sound setup:
//   growl   - a low gritty creature growl (the default)
//   steps   - heavy footsteps (heel thud + scuff), a steady walking pace
//   chains - dragging metal chains (clanks): nothing like the key's twinkle, and very easy to place by ear
//   breath  - breathing
// Like the key's twinkle, it keeps the same pace at every distance and only gets LOUDER as the Chaser
// closes in: 6 dB louder every time the distance halves, between CHASER_MIN_DB and CHASER_MAX_DB.
// The first two are the simple controls: on or off, and how loud overall. The three with DB and M in the
// name decide how that loudness changes with distance (chaserDb below puts them together).
const CHASER_STEPS = true; // false = no Chaser sound at all
const CHASER_STEP_LEVEL = 1.0; // overall Chaser volume (1 = default; raise if testers can't hear it)
const CHASER_MAX_DB = -8; // the LOUDEST it gets (Chaser right next to you), in dB. Lower it if it's too loud up close
const CHASER_FULL_M = 0.5; // within this distance (metres) it's at the loudest
const CHASER_MIN_DB = -24; // never quieter than this compared with the loudest, so you can always hear it somewhere

// The growl's front / side / behind muffling (low-pass cutoff in Hz), like the key's twinkle: brightest in front,
// a little duller to the side, dull behind. The growl's grit sits around 700 Hz, so the cutoff behind has to be
// below that or there'd be nothing to muffle. (The other Chaser sounds keep 9000 Hz in front, 1800 Hz behind.)
// Why bother with this? Our ears are good at telling left from right but bad at telling front from back.
// Making it duller behind you gives the player an extra clue that they can learn quickly.
const GROWL_MUFFLE_FRONT = 8000,
  GROWL_MUFFLE_SIDE = 1500,
  GROWL_MUFFLE_BEHIND = 200; // 200 behind: ~5 dB duller and ~4.5 dB quieter than in front (measured)
const GROWL_VOLUME = 8; // growl loudness in dB (it was -6, much quieter than the footsteps)

// How much quieter the Chaser is from dMetres away.
// The maths: real sounds get 6 dB quieter each time you double the distance, and -20 * log10(distance)
// is the formula for that. The inner Math.max stops it getting any louder once the Chaser is within
// CHASER_FULL_M, and the outer one stops it ever fading away completely.
// So with the settings above: 0.5 m = 0 dB, 1 m = -6, 2 m = -12, 4 m = -18, 8 m or more = -24.
function chaserDb(dMetres) {
  return Math.max(CHASER_MIN_DB, -20 * Math.log10(Math.max(dMetres, CHASER_FULL_M) / CHASER_FULL_M));
}

// time between beats (seconds): the same at every distance
function chaserBeat() {
  const k = settings.chaserSound;
  // This is a chain of "if this, use that". Chains clank every 0.7 s, the growl comes once a second,
  // a breath takes 1.3 s, and anything else is footsteps, at 0.55 s (roughly two steps a second).
  return k === 'chains' ? 0.7 : k === 'growl' ? 1.0 : k === 'breath' ? 1.3 : 0.55; // footsteps: a steady walk
}

// The music makes room for the Chaser: as it gets closer the music gets quieter and duller, so the
// footsteps stand out. 0 = music stays as it is. CHASER_DUCK 0.65 = music drops to 35% when the Chaser is on top of you.
// "Ducking" is a word from music production: turning one sound down so another can be heard over it.
const CHASER_DUCK = 0.65;
const CHASER_MUFFLE = 0.7; // how dull the music gets (0 = not at all, 1 = very muffled)
const SONAR = false; // Player 2's proximity beep (off: no beeping when the Chaser is near)
const FEAR_LEVEL = 0.12; // loudest the scary layer gets (kept low: your music stays the main sound)
const TRACK_SLOWDOWN = 0; // 0 = your music plays at its original speed and pitch (e.g. 0.1 would drag it down as the Chaser nears)

// Checkpoint music. Level 1 plays checkpoint_1.mp3, level 2 plays checkpoint_2.mp3 ... level 5 plays checkpoint_5.mp3.
// MUSIC_SPATIAL = false: the music is a steady, quiet background in both ears and the key's glisten does the
//   key finding (louder near a key, from the key's side, muffled when it is behind you).
// MUSIC_SPATIAL = true: the old way, the music itself is the key finder (fades with distance, pans, muffles).
const MUSIC_SPATIAL = false;
const TRACK_LEVEL = 0.25; // background music volume (0 = silent, 1 = loud). Raise/lower this to taste
// The order matters here. The first one belongs to Level 1, the second one to Level 2, and so on.
const TRACK_FILES = [
  'music/checkpoint_1.mp3',
  'music/checkpoint_2.mp3',
  'music/checkpoint_3.mp3',
  'music/checkpoint_4.mp3',
  'music/checkpoint_5.mp3'
];

// Binaural audio (the Papa Sangre idea from our research). Every sound that has a direction goes
// through an HRTF panner (a "virtual head"), so a key on your right reaches your right ear slightly
// earlier (up to ~0.8 ms), louder, and with a different tone colour, like a real sound would.
//   EAR_PAN 0   = pure binaural: only the HRTF decides what each ear hears (the default now)
//   EAR_PAN 0.3 = binaural plus a gentle extra left/right push, if players find pure binaural too subtle
//   EAR_PAN 0.8 = how it was tested before: strong extra panning (~16 dB between the ears at 90 degrees)
//   BINAURAL false = no HRTF at all, plain stereo panning
// Front/back: the generic HRTF's ear cues are weak, so sounds behind you are also muffled (low-pass
// filter) as an extra cue. FRONT_BACK_MARKERS adds a high tick (in front) / low thump (behind) to the key's glisten.
// Turn this off to hear how much difference the virtual head makes. It's a good thing to show people.
const BINAURAL = true;
const FRONT_BACK_MARKERS = false;

// How big the loudness difference between your ears is (the timing difference is always kept).
//   1   = full binaural: about 6-10 dB between the ears for a sound at your side
//   0.5 = about half that (3-5 dB)   <- for testing
//   0   = the same loudness in both ears; only the timing (up to ~0.8 ms) and tone colour tell you the direction
// At 0.5 the near ear gets turned down by half of what the head added. The sums are in setEars (virtual-head.js).
const BINAURAL_WIDTH = 0.5;

// The key twinkles at a steady pace and pitch. Distance is heard as LOUDNESS, like a real sound:
// it drops 6 dB every time the distance doubles (the inverse distance law).
// 0.18 seconds between notes works out at about five or six notes every second.
const TWINKLE_GAP_S = 0.18; // time between twinkle notes (seconds), the same at every distance. Smaller = quicker
const TWINKLE_DISTORTION = 0.4; // how rough the twinkle's gritty layer is (0 = clean, 0.8 = very harsh)
const TWINKLE_DIST_MIX = 0; // how much of that gritty layer is mixed with the clean twinkle (0 = none/off, 1 = all gritty)
const TWINKLE_PITCH = 1320; // lowest note of the twinkle (Hz); the others are up to 3x higher. (Tried 660 and 330: lower)

// Dissonance: every twinkle note gets a quieter partner note that clashes with it.
const TWINKLE_DISSONANCE = 0; // how loud the clashing partner is (0 = off, 1 = as loud as the note itself)
// Two notes very close together "beat" against each other, which is why a semitone sounds so uncomfortable.
const TWINKLE_CLASH = 16 / 15; // the partner's interval above the note: 16/15 = a semitone (harsh, beating),

// 45/32 = a tritone (eerie, less rough), 15/8 = a major seventh (tense)
// Muffling when the key is behind you: low-pass cutoff in front / to the side / behind (Hz). Set for a low twinkle;
// the cutoff behind has to be near the twinkle's own notes, or there's nothing left to muffle.
// 12000 Hz lets nearly everything through, so it sounds clear. 1333 Hz is only just above the lowest note of the
// twinkle (1320 Hz), so behind you there's hardly any sparkle left.
const TWINKLE_MUFFLE_FRONT = 12000,
  TWINKLE_MUFFLE_SIDE = 4000,
  TWINKLE_MUFFLE_BEHIND = 1333; // for the 1320 Hz twinkle. (For a 330 Hz twinkle use 8000 / 2000 / 350)
// These three work just like CHASER_MAX_DB, CHASER_FULL_M and CHASER_MIN_DB further up, but for the key.
const TWINKLE_MAX_DB = -3; // the LOUDEST it ever gets (right at the key), in dB. Lower it if it's too loud up close
const TWINKLE_FULL_M = 0.5; // within this distance (metres) it's at the loudest
const TWINKLE_MIN_DB = -30; // never quieter than this compared with the loudest, so a key across the room is faint but still there

// how much quieter (dB) the twinkle is at d metres from the key: 0 at TWINKLE_FULL_M, -6 dB per doubling, floor TWINKLE_MIN_DB
// Same idea as chaserDb above, just with the twinkle's own numbers: 1 m = -6 dB, 2 m = -12, 4 m = -18 and so on.
// Going through it from the inside out:
//   1. Math.max(dMetres, TWINKLE_FULL_M) stops the distance ever counting as less than half a metre
//   2. dividing by TWINKLE_FULL_M gives "how many times further away than that are we?"
//   3. -20 * log10 of that turns it into decibels
//   4. the outer Math.max stops it going below TWINKLE_MIN_DB, so a far away key is quiet but not silent
function twinkleDb(dMetres) {
  return Math.max(TWINKLE_MIN_DB, -20 * Math.log10(Math.max(dMetres, TWINKLE_FULL_M) / TWINKLE_FULL_M));
}

// BINAURAL_WIDTH turns the nearer ear down by part of how much louder the head naturally makes it.
// That amount depends on the sound (high sounds get a big difference, low thuds almost none), so each
// sound has its own figure, measured at full binaural with the sound 90 degrees to one side:
// ILD means "interaural level difference", which is just how much louder one ear is than the other.
const ILD_TWINKLE_DB = 7; // the key's twinkle (measured ~9-10 dB at TWINKLE_PITCH 1320; ~6.5 at 660; 3.6-5.1 at 330). Re-measure if you change the pitch a lot
const ILD_ALARM_DB = 5; // the wall alarm (measured ~5.5 dB)
const KEY_CHIME_DB = 0; // the key-collected "ding" volume in dB (was -8). Raise it for louder, lower it for quieter
const ILD_STEPS_DB = 2; // the Chaser's footsteps (measured ~2 dB: mostly a low thud, the timing difference does the work)

// The radar beeps keep going under the checkpoint music as an extra "you're getting closer" cue.
// 1 = as loud as when there is no music, 0 = off when the music is playing.
// The ? and : are a short way of writing if / else. If MUSIC_SPATIAL is on we use 0.35, otherwise we use 1.
const BEEPS_UNDER_MUSIC = MUSIC_SPATIAL ? 0.35 : 1; // with background music the beeps stay at full volume
// see the big binaural comment further up for what the different values sound like
const EAR_PAN = 0;
