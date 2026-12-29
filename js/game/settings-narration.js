/*
  Settings, part 1: the room and the spoken narration.
  Anything in capital letters is safe to change. Save the file and refresh the page to hear the difference.

  What's in here, from top to bottom:
    1. the room size, and how many pixels make a metre
    2. switches for the music and the narration
    3. which spoken clip plays before each level, and when you win or lose
    4. moving the narrator's voice into one ear at certain times
    5. the villain voice effect
*/
'use strict';

/* =====================  CONSTANTS & STATE  ===================== */
// These use let and not const because they change when someone types a new room size in the menu.
// 720 x 480 is the normal room: 12 metres x 60 pixels = 720 across, and 8 metres x 60 pixels = 480 down.
let roomW = 720,
  roomH = 480,
  roomScale = 1; // room size in pixels (60 px per metre); RS scales audio distances to the room
// The whole game thinks in pixels, but people (and the phone) think in metres. This is how we swap between
// them: pixels / 60 = metres, and metres x 60 = pixels.
const PIXELS_PER_METRE = 60;
// A heartbeat that speeds up when you're scared. We turned it off, but the code is still in sound-loop.js.
const HEARTBEAT = false;

// MUSIC = false: no background music in any level (neither your checkpoint tracks nor the built-in synth music),
// so you only hear the key's glisten, the key "ding", the out-of-bounds alarm and so on. Which track each level uses is in LEVELS (settings-levels.js).
const MUSIC = true;

// Spoken narration, from the "narration" folder next to app.py. It plays before each level (when you press
// Start or Next level, not when you replay) and when a level ends. The level's sounds only start once it finishes.
// A file that is missing is simply skipped. NARRATION = false turns it all off.
const NARRATION = true;
// the folder the clips live in. The / on the end matters, because the file name gets stuck straight on after it
const NARR_DIR = 'narration/';
const NARR_LEVEL = 1.0; // narration volume

// A name with a folder in it (like 'music/...') is played from that folder instead of narration/.
// The number on the left is the level, and the name on the right is the clip that plays just before it.
const NARR_BEFORE = {
  // plays before each level
  1: 'music/intro and lvl1.m4a', // the intro + the lead-in to level 1, in one file (replaces 'intro mmr.mp3' and 'tutorial to level 1.mp3')
  2: 'level 1 to level 2.mp3',
  3: 'level 2 to level 3.mp3',
  4: 'music/level 3 to level 4 (new).m4a', // from Sequence 01_5.mp4 (replaces 'level 3 to level 4.mp3')
  5: 'music/level 4 to level 5 (Edward).mp3' // the new ElevenLabs recording (replaces 'level 4 to level 5.mp3')
};

// Direction cues inside narration clips: from / to are seconds in the clip. Outside a cue the clip plays
// normally in both ears.
//   where: 'left', 'right', 'ahead', 'behind', 'front-left', 'front-right', 'behind-left', 'behind-right',
//          or an angle in degrees (90 = right, -90 = left, 180 = behind)
//   how:   'only'     = only that ear hears it, the other ear is silent (left / right; diagonals lean that way)
//          'binaural' = as if it comes from that direction: both ears hear it, the near one first and louder
// Example: the entry below says "from 0 to 10 seconds of the intro, only play it in the left ear".
// It's a list in square brackets, so one clip can have as many of these moments as you like.
const NARR_CUES = {
  'intro mmr.mp3': [{ from: 0, to: 10, where: 'left', how: 'only' }]
};

// Voice effects for narration clips, applied live while the clip plays (the mp3 files aren't changed).
// List a clip here to give it the villain voice; remove it from the list to hear it as recorded.
const NARR_FX = {
  'intro mmr.mp3': 'villain'
};
// Every number here is one part of the effect. Setting pitch, sub, distortionMix, bass, treble, reverb and level all
// to 0 would give you his normal voice back.
const VILLAIN = {
  pitch: 0, // semitones down (-1 subtle ... -7 monstrous). 0 = his normal pitch, and no pitch-shifter at all
  // (the pitch-shifter adds a slight warble to speech, even at -1 or -2)
  sub: 0, // a growl one octave below him, mixed underneath (0 = off, 0.5 = strong). Uses the pitch-shifter too
  distortion: 0.15, // how rough the gritty layer is (0 = clean, 0.6 = very rough)
  distortionMix: 0.15, // how much of that gritty layer is mixed with his clean voice (0 = none, 1 = all gritty)
  bass: 3, // dB of extra bass (heavier, more chest)
  treble: 0, // dB of treble change; cutting it (e.g. -3) sounds darker but makes words harder to make out
  reverb: 0.1, // how much dark room echo (0 = dry, 0.5 = cavernous)
  level: 0 // dB volume trim after the effect, so it matches the other clips
};
// These two are for the end of a round. The win clip is only used after the very last level, and the fail clip
// plays every time somebody loses.
const NARR_WIN = 'Completed Level.mp3';
const NARR_FAIL = 'music/failed level (new).m4a'; // from Sequence 01_6.mp4 (replaces 'failed level.mp3')
