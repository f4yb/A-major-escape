/*
  The numbers you might want to change for the phone, and everything the phone keeps track of.

  Every other file on the phone uses CONFIG and walker, so this one has to load first.
*/
"use strict";

/* Phone side of the phone tracking.
   Works out where you are with pedestrian dead reckoning (same as our V5 seeker phone):
   every time it detects a step it moves you stepLength metres in the direction the phone is facing.
   Room coordinates are in metres: (0,0) is the bottom left corner, y goes up towards the top wall,
   heading 0 means facing the top wall. */
const CONFIG = {
  // To find someone's step length, get them to walk 10 normal steps, measure how far they went and divide by 10.
  // If the dot goes further than they do, make this smaller. If it falls behind, make it bigger.
  stepLength: 0.27,       // metres per step, change it to match whoever is walking
  stepThresh: 1.65,       // how hard a bump (m/s^2 above gravity) counts as a step. raise it if it counts steps when you're standing still
  // 325 ms means it can count about three steps a second at most, which is quicker than anybody walks indoors
  stepMinMs: 325,        // ignore steps closer together than this
  // a step is noticed all at once, but a person moves smoothly, so we do too
  stepGlideS: 0.5,       // spread each step over half a second so the position doesn't jump
  sendIntervalMs: 100,   // send our position 10 times a second
  staleMs: 2500,         // nothing from the server for this long = we've lost the connection
  keyboardSpeed: 1.2,    // for testing on a laptop: W/S forward/back, A/D sideways, Q/E turn
  keyboardTurnDeg: 120
};
// $ finds something on the page, clamp keeps a number between two limits
// Examples: $("#code") is the box you type the code in, and clamp(15, 0, 12) gives 12.
const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

// everything the phone keeps track of
const walker = {
  socket: null, code: null, joined: false, state: null, lastMsgAt: 0,
  // (6, 4) is the middle of the normal 12 x 8 room
  me: { x: 6, y: 4 },          // where we think we are (metres)
  heading: 0,                  // which way we're facing (radians, 0 = top wall)
  pending: { x: 0, y: 0 },     // movement from steps that hasn't been glided in yet
  sensorsOn: false, motionSeen: false,
  compass: null,               // raw compass reading in degrees
  headingOffset: 0,            // compass reading when we calibrated (so that direction = top wall)
  // step detection: guess at gravity, the smoothed bump, the bump before that, and when the last step was
  gEst: 9.81, smA: 0, prevA: 0, lastStepT: 0,
  // which keyboard keys are held (only for testing on a laptop), and when we last moved and last sent something
  keys: new Set(), lastLoop: performance.now(), lastSend: 0
};

// stop the screen going to sleep halfway through a round
// If the screen locks, the browser stops our code and the laptop shows PHONE NOT SENDING. Not every phone
// can do this, so we check first and don't mind if it says no.
async function keepAwake(){
  try { if ("wakeLock" in navigator) await navigator.wakeLock.request("screen"); } catch (e) {}
}
// the phone drops that promise whenever you switch apps, so ask again when they come back
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") keepAwake();
});
