/*
  Feeling the walker move: the motion sensor counts steps and the compass says which way they face.

  There are two sensors:
    the accelerometer feels the phone being shaken, and walking shakes it once every step
    the compass says which way the phone is pointing
  Put them together and you get "one step, that way", which is all we need.
*/
"use strict";

/* ---------- sensors ---------- */
// The "Enable walking sensors" button.
// Step by step: ask for permission, start listening, and two and a half seconds later check that something is
// really coming through.
async function enableSensors(){
  let warn = "";
  // iPhones only give you motion data if you ask from a button tap
  try {
    // Android doesn't have requestPermission at all, so there we just say it's been granted
    const ask = (C) => (typeof C !== "undefined" && typeof C.requestPermission === "function") ? C.requestPermission() : "granted";
    // ask for both at once, and wait for both answers. m is for motion and o is for orientation
    const [m, o] = await Promise.all([ask(window.DeviceMotionEvent), ask(window.DeviceOrientationEvent)]);
    if (m !== "granted" || o !== "granted") warn = "Motion permission was refused. On iPhone go to Settings > Safari > Motion & Orientation Access, then reload.";
  } catch (e) {
    warn = "Sensor permission error: " + e.message;
  }
  // phones only let https pages use their sensors, which is the whole reason app.py bothers with a certificate
  if (!window.isSecureContext) {
    warn += (warn ? " " : "") + "This page isn't https so the phone blocks the sensors. Use the https address app.py prints.";
  }
  // only add these the first time, or tapping the button twice would count every step twice
  if (!walker.sensorsOn) {
    window.addEventListener("devicemotion", onMotion);
    window.addEventListener("deviceorientationabsolute", onOrient, true);
    window.addEventListener("deviceorientation", onOrient, true);
  }
  walker.sensorsOn = true;
  $("#sensors").textContent = "Sensors on";
  // give it a couple of seconds, then complain if nothing's coming through
  setTimeout(() => {
    if (!walker.motionSeen) alert((warn ? warn + "\n\n" : "") + "No motion data is coming from this phone. The laptop can still drag your dot around the map.");
  }, 2500);
}

// The phone turned, so remember which way it points now.
// iPhones and Android phones do this differently, so there's one part for each.
// Either way we end up with degrees going clockwise, like a real compass: 0 north, 90 east, 180 south.
function onOrient(e){
  if (typeof e.webkitCompassHeading === "number") {
    walker.compass = e.webkitCompassHeading;          // iPhone gives us a proper compass heading
  } else if ((e.absolute || e.type === "deviceorientationabsolute") && e.alpha != null) {
    walker.compass = (360 - e.alpha) % 360;           // Android: alpha goes anticlockwise so flip it
  }
}

// Step detection. When the phone gets jolted harder than normal (compared with a slowly
// updated estimate of gravity) we count a step and move in the direction we're facing.
// The phone calls this lots of times every second, so it has to be quick.
function onMotion(e){
  const a = e.accelerationIncludingGravity;
  if (!a || a.x == null) return;
  walker.motionSeen = true;
  // x, y and z are the push in each direction. We only want the total, so it doesn't matter how they hold the phone.
  // Standing still this is about 9.8, because gravity is always pulling on it
  const strength = Math.hypot(a.x, a.y, a.z);
  // gEst is our running guess at gravity (about 9.8). It only moves 2% of the way each time, so a step hardly
  // changes it. Taking it away leaves just the movement, and that gets smoothed so tiny shakes don't count.
  walker.gEst += (strength - walker.gEst) * 0.02;            // gravity estimate, changes slowly
  walker.smA += ((strength - walker.gEst) - walker.smA) * 0.4;    // how much more than gravity, smoothed a bit
  const now = performance.now();
  // One step makes a bump that lasts for lots of readings. We only count the moment it goes from below the line
  // to above it, otherwise a single step would be counted over and over
  const crossedUp = walker.prevA < CONFIG.stepThresh && walker.smA >= CONFIG.stepThresh;
  // and the 325 ms rule gets rid of the second little bounce when the foot lands
  if (crossedUp && now - walker.lastStepT > CONFIG.stepMinMs) {
    walker.lastStepT = now;

    // use the compass if there is one, then move one step that way
    // Take away the reading from when they calibrated. If the top wall is at 120 on the compass and the phone says 210,
    // they've turned 90 degrees to the right of it. Then change degrees into radians.
    const h = walker.compass !== null ? (walker.compass - walker.headingOffset) * Math.PI / 180 : walker.heading;
    // sin and cos split the step into "how far across" and "how far up the room" (0 = up, 90 degrees = right)
    // Example: facing the right wall (90 degrees), sin is 1 and cos is 0, so the whole step goes across and none of it goes up.
    // We add it to "pending" and loop() in position.js moves the dot over the next half a second.
    walker.pending.x += CONFIG.stepLength * Math.sin(h);
    walker.pending.y += CONFIG.stepLength * Math.cos(h);
  }
  // remember this one, so next time we can tell whether it crossed the line
  walker.prevA = walker.smA;
}
