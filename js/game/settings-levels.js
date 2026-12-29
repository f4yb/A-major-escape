/*
  Settings, part 3: the five levels, how fast everyone moves, and James's weapons in Level 5.
  This is the file to open if a level is too easy or too hard.

  What's in here, from top to bottom:
    1. sizes and speeds
    2. the five levels
    3. James's weapons
    4. a few small functions that look things up for the level you're on
    5. how the computer Chaser behaves
*/
'use strict';

// These are all in pixels, and 60 pixels is one metre.
// PLAYER_RADIUS is the size of the dot. To pick up a key you have to get within PICKUP_RADIUS + PLAYER_RADIUS,
// which is 33 pixels or just over half a metre. The Chaser catches you at 26 pixels, about 40 cm.
const PLAYER_RADIUS = 11,
  PICKUP_RADIUS = 22,
  CATCH_DISTANCE = 26;
// Speeds are in pixels per second, so 110 is a bit under 2 metres every second.
const ESCAPEE_SPEED = 110,
  CHASER_SPEED = 100; // Escapee speed; CHASER_SPEED is the Chaser's speed if a level doesn't set one

// track = which checkpoint file plays for the whole level (1 = music/checkpoint_1.mp3 ...). 0 = no music.
// music = how loud that level's music is compared with TRACK_LEVEL (1 = normal). The Chaser levels are a bit lower so the
// Chaser's footsteps are easy to hear (the music also dips by itself as the Chaser gets close).
// What the rest of the words mean:
//   play 'hunt'  = just finding keys, 'chase' = there's a Chaser as well
//   keys         = how many there are to find
//   time         = the countdown in seconds (180 = 3 minutes). 0 means there's no time limit
//   chaserSpeed  = pixels per second. The Escapee does 110, so even 50 in Level 5 is less than half as fast
//   weapons      = true switches on James's throws
const LEVELS = {
  1: { name: 'LEVEL 1', play: 'hunt', keys: 3, time: 180, track: 1 }, // 3 keys, 3:00 countdown
  2: { name: 'LEVEL 2', play: 'hunt', keys: 4, time: 240, track: 2 }, // 4 keys, 4:00 countdown
  3: { name: 'LEVEL 3', play: 'hunt', keys: 5, time: 300, track: 3 }, // 5 keys, 5:00 countdown, no Chaser
  4: { name: 'LEVEL 4', play: 'chase', keys: 5, time: 0, track: 4, music: 0.7, chaserSpeed: 35 }, // 5 keys + a Chaser that Player 2 moves with the arrow keys, VERY slowly
  5: {
    name: 'LEVEL 5',
    play: 'chase',
    keys: 5,
    time: 300,
    track: 5,
    music: 0.7,
    chaserSpeed: 50,
    weapons: true
  } // 5:00 countdown, a faster Chaser, and James throws weapons (see WEAPONS further down)
};
// The order you play them in. "Next level" just moves one along this list.
const LEVEL_ORDER = ['1', '2', '3', '4', '5'];

// LEVEL 5: JAMES'S WEAPONS. Six times in the 5-minute round James throws something musical over the player's head.
// Each throw: the "duck" call (music/duck.wav), then the weapon flies in from in front, passes overhead and
// carries on behind (the weapon files are already binaural, so they always pass over the head, whichever way
// the player is facing). The operator sees DUCK NOW! on the laptop and presses Ducked or Didn't duck.
// Didn't duck = the player is dead and Level 5 is lost.
const WEAPONS = {
  // seconds into Level 5 for each throw: 0:20, 1:00, 2:00, 3:00, 4:00, and 4:50 (not 5:00: the round ends at 5:00,
  // and a throw then would never reach the player)
  // There are six times, six files and six names, and they line up. So the third throw uses
  // the third time (120 seconds), the third file and the third name.
  times: [20, 60, 120, 180, 240, 290],
  files: [
    'weapon 1 singing blade.wav',
    'weapon 2 cello swoop.wav',
    'weapon 3 ghost choir.wav', // in music/, one per throw
    'weapon 4 harp arrow.wav',
    'weapon 5 spinning cymbal.wav',
    'weapon 4 harp arrow.wav'
  ],
  names: ['singing blade', 'cello swoop', 'ghost choir', 'harp arrow', 'spinning cymbal', 'harp arrow'],
  duckFile: 'duck.wav', // in music/: plays first
  gap: 0.15, // seconds between the duck call ending and the weapon starting
  overheadAt: 2.0, // seconds into a weapon file when it is right overhead
  judgeFor: 8, // seconds after it passes overhead that the operator can still press (then: not judged, they live)
  level: 0.8, // weapon volume (1 = as the files are)
  duckLevel: 1.0 // duck call volume
};

// which checkpoint file (index 0-4) plays for the current level, or -1 for none
// People count from 1, but lists in code count from 0. That's why there's a "- 1": track 1 is number 0 in the list.
function levelTrack() {
  const L = LEVELS[settings.level];
  const n = L ? L.track : 0;
  return n ? n - 1 : -1;
}

// the loudest the music gets in the current level
function trackLevel() {
  const L = LEVELS[settings.level];
  // If the level has its own "music" number we multiply by that, otherwise we multiply by 1 and nothing changes.
  return TRACK_LEVEL * (L && L.music !== undefined ? L.music : 1);
}

// Is one of our own music files playing in this level?
function musicOn() {
  // The !! turns whatever is there into a plain true or false. It's true if the files loaded and this level has a track.
  return !!audio.tracks && levelTrack() >= 0;
}

// The settings for the level we're on. If something odd is saved, just use Level 1.
function currentLevel() {
  const L = LEVELS[settings.level];
  return L || LEVELS['1'];
}

// Is there only one person listening?
// It matters because with two players, one of them has to be kept out of the other one's headphones.
function soloAudio() {
  const c = currentLevel();
  return c.play === 'hunt' || c.ctl === 'ai';
} // no second human listening: Player 1 gets full stereo

// How the computer Chaser behaves. The Escapee moves at 110, so even Hard (62) can be outrun.
// None of our five levels use this, because a real person plays the Chaser. It's still
// here in case you want something to play against on your own.
const AI_CHASER_SKILL = {
  // Reading the Easy one as an example: it moves at 25, half the time it wanders about, 35% of the time it goes the wrong
  // way and so it only really hunts you 15% of the time. It changes its mind every 4 to 7 seconds, its guess of where
  // you are can be 140 pixels out, it notices you from 55 pixels away, and it waits 8 seconds before it starts.
  // speed: px/s (the Escapee moves at 110).  weights: how often it wanders / heads the wrong way (the rest of the time it hunts you).
  // think: seconds between decisions.  err: how far off its guess of where you are.  detect: distance at which it spots you and lunges.
  easy: {
    label: 'Easy',
    speed: 25,
    weights: { wander: 0.5, wrong: 0.35 },
    think: [4, 7],
    err: 140,
    detect: 55,
    grace: 8
  },
  normal: {
    label: 'Normal',
    speed: 40,
    weights: { wander: 0.35, wrong: 0.25 },
    think: [3, 5.5],
    err: 90,
    detect: 75,
    grace: 5
  },
  hard: {
    label: 'Hard',
    speed: 62,
    weights: { wander: 0.15, wrong: 0.15 },
    think: [2, 4],
    err: 50,
    detect: 105,
    grace: 3
  }
};
