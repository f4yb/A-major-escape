/*
  Turning steps into a position in the room, and sending it to the laptop.

  sensors.js works out each step. This file adds them all up, so we know where the walker is.
  Everything is in metres. (0, 0) is the bottom left corner and y goes up towards the top wall.
*/
"use strict";

// The room size from the laptop, or a sensible guess until we hear from it.
function room(){
  return walker.state ? walker.state.room : { w: 12, h: 8 };
}

// whatever way you're facing now becomes "towards the top wall", and you're put in the middle
// Compasses point north, but our map doesn't care about north, only about the top wall. So the walker faces that
// wall, taps the button, and we remember what the compass said (headingOffset). From then on that direction is 0.
function calibrate(){
  if (walker.compass !== null) walker.headingOffset = walker.compass;
  const r = room();
  walker.me = { x: r.w / 2, y: r.h / 2 };
  walker.pending = { x: 0, y: 0 };
  walker.heading = 0;
  // true = don't wait, tell the laptop now
  sendPos(true);
  $("#calib").textContent = "Calibrated. Tap again to re-centre";
}

// Tell the server where we are. force = send it right now instead of waiting our turn.
// Sending on every loop would be 20 messages a second, and 10 is enough.
function sendPos(force){
  const now = performance.now();
  if (!walker.joined || !walker.socket || !walker.socket.connected) return;
  if (!force && now - walker.lastSend < CONFIG.sendIntervalMs) return;
  walker.lastSend = now;
  walker.socket.emit("move", { x: walker.me.x, y: walker.me.y, heading: walker.heading });
}

// runs 20 times a second
// Dead reckoning is how sailors used to do it: if you know where you started, which way you're facing and how far
// you've gone, you know where you are. Small mistakes add up though, which is why the dot drifts.
function loop(){
  const now = performance.now();
  const dt = Math.min(0.1, (now - walker.lastLoop) / 1000);
  walker.lastLoop = now;
  // r is the room and mg is short for margin
  const r = room(), mg = 1;   // allowed to go up to 1 m past the walls

  if (walker.sensorsOn) {
    // the same sum as in onMotion: compass minus calibration, then into radians
    if (walker.compass !== null) walker.heading = (walker.compass - walker.headingOffset) * Math.PI / 180;
    // glide any step movement in gradually
    // pending is how much of the last step (or steps) we still have to walk. left is how long that is in metres
    const left = Math.hypot(walker.pending.x, walker.pending.y);
    if (left > 0) {
      // mv = how far to move this time. ux, uy = which direction that is
      // Example: 0.27 metres over 0.5 seconds is 0.54 metres a second. At 20 times a second that's about 2.7 cm each time.
      // Math.min stops us going past the end of the step.
      const mv = Math.min(left, (CONFIG.stepLength / CONFIG.stepGlideS) * dt);
      const ux = walker.pending.x / left, uy = walker.pending.y / left;
      walker.me.x = clamp(walker.me.x + ux * mv, -mg, r.w + mg);
      walker.me.y = clamp(walker.me.y + uy * mv, -mg, r.h + mg);
      // we've done that bit now, so take it off what's left
      walker.pending.x -= ux * mv;
      walker.pending.y -= uy * mv;
    }
  }

  // keyboard testing on a laptop. Q/E turn, W/S forward and back, A/D sideways (all relative to the way you face)
  // From here down it's only for testing with a laptop keyboard. On a real phone no keys are ever held, so nothing happens.
  const turn = (walker.keys.has("e") ? 1 : 0) - (walker.keys.has("q") ? 1 : 0);
  if (turn) {
    const dDeg = turn * CONFIG.keyboardTurnDeg * dt;
    if (walker.sensorsOn && walker.compass !== null) {
      walker.headingOffset -= dDeg;     // compass is running, so nudge the calibration instead
    } else {
      const h = walker.heading + dDeg * Math.PI / 180;
      // sin and cos go round in circles, so turning the angle into those and back again gets rid of any extra full turns
      walker.heading = Math.atan2(Math.sin(h), Math.cos(h));   // keep it between -pi and pi
    }
  }
  // work out which way the keys are pushing us
  // fwd is 1 for forwards and -1 for backwards. side is 1 for right and -1 for left
  const fwd = (walker.keys.has("w") || walker.keys.has("ArrowUp") ? 1 : 0) - (walker.keys.has("s") || walker.keys.has("ArrowDown") ? 1 : 0);
  const side = (walker.keys.has("d") || walker.keys.has("ArrowRight") ? 1 : 0) - (walker.keys.has("a") || walker.keys.has("ArrowLeft") ? 1 : 0);
  const mag = Math.hypot(fwd, side);
  if (mag) {
    // turn "forwards" and "sideways" for the walker into across and up for the room, using the way they face
    const v = CONFIG.keyboardSpeed * dt / mag, h = walker.heading;
    // Check it with heading 0 (facing the top wall): sin is 0 and cos is 1, so forwards only changes y and
    // sideways only changes x, which is what you'd expect.
    walker.me.x = clamp(walker.me.x + v * (fwd * Math.sin(h) + side * Math.cos(h)), -mg, r.w + mg);
    walker.me.y = clamp(walker.me.y + v * (fwd * Math.cos(h) - side * Math.sin(h)), -mg, r.h + mg);
  }

  sendPos(false);   // keep sending even when standing still so the laptop knows we're still here
}
