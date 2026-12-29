/*
  The game's memory. "game" is what is happening in the round right now and "settings" is what was
  picked in the menu. The other files all read from these two.

  It also has the tiny helper functions that nearly every other file uses, so it has to load early.
*/
'use strict';

// Little helpers that get used everywhere.
// clamp keeps a number between two limits, lerp finds a point part of the way between two numbers,
// $ grabs something on the page by its id, and dist is the distance between two things in the room.
// Some examples, because these are easier to see than to explain:
//   clamp(12, 0, 10) gives 10, because 12 is too big. clamp(5, 0, 10) gives 5, because it's already fine.
//   lerp(100, 200, 0.5) gives 150, because that's halfway. (lerp is short for "linear interpolation")
//   $('start') gives you the Start button.
//   dist uses Pythagoras. Math.hypot does the "square both, add them, square root" part for us.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const $ = id => document.getElementById(id);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// The canvas we draw on, and the "pen" that does the drawing.
const canvas = $('c'),
  ctx = canvas.getContext('2d');

// Everything about the current round.
// esc is the Escapee and chs is the Chaser. x, y is where they are and fx, fy is the way they're facing.
// A few more that aren't obvious:
//   t         = how many seconds this round has been going
//   dist      = pixels between the Escapee and the Chaser
//   nearKey   = the closest key they haven't got yet (this is the one that twinkles)
//   nearDist  = how far away that key is, in pixels
//   state     = which part of the game we're in. Nearly every file checks this before doing anything
// 2000 is just a big number, so nothing thinks the Chaser or a key is close before the round has started.
const game = {
  state: 'menu', // menu | playing | paused | over
  play: 'chase',
  esc: { x: 50, y: 430, fx: 1, fy: 0 },
  chs: { x: 670, y: 50, fx: -1, fy: 0 },
  keys: [],
  total: 5,
  collected: 0,
  t: 0,
  dist: 2000,
  nearKey: null,
  nearDist: 2000
};
// For example keysHeld.KeyW is true while W is held down and goes back to false when you let go. keyboard.js
// fills this in, and update.js reads it every frame. That's how you can hold two keys and go diagonally.
const keysHeld = {}; // pressed keys by event.code

/* =====================  SETTINGS  ===================== */
// What the player picked in the menu. We save it in the browser, so it's still there after a refresh.
// Quick guide: mode = one or two headphones, sink1 / sink2 = which headphones, rw / rh = room size,
// diff and ctl = for the computer Chaser, and track = whether the Escapee uses the keyboard or a phone.
const settings = {
  mode: 'devices',
  sink1: '',
  sink2: '',
  // room width and height in metres
  rw: 12,
  rh: 8,
  level: '1',
  chaserSound: 'growl',
  diff: 'normal',
  ctl: 'keys',
  track: 'keys'
};
// localStorage is a little notepad the browser keeps for each website. It can only hold text, so the settings
// get saved as JSON (text that looks like code) and JSON.parse turns them back.
// Object.assign copies the saved values over the top of the defaults, so anything that wasn't saved keeps its default.
try {
  Object.assign(settings, JSON.parse(localStorage.getItem('hocSettings') || '{}'));
} catch (e) {}
// The next few lines tidy up settings that were saved by older versions of the game. Without them, somebody
// who played an old version could be stuck on a level or a sound mode that isn't there any more.
if (!settings.growlDefault) {
  settings.chaserSound = 'growl';
  settings.growlDefault = true;
} // switch old saved settings over to the growl once
if (settings.level === 't') settings.level = '1'; // the tutorial was removed; old saved settings start at level 1
if (settings.level === '6') settings.level = '5'; // Level 6 was removed
if (!LEVELS[settings.level]) settings.level = '1'; // Custom games were removed
if (settings.mode === 'split') settings.mode = 'speakers'; // the one-jack split was removed; old saved settings fall back to one headset

// If the browser won't let us save (private windows sometimes don't) we carry on without it.
function saveSettings() {
  try {
    localStorage.setItem('hocSettings', JSON.stringify(settings));
  } catch (e) {}
}
