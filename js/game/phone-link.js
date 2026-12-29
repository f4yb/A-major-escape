/*
  Talking to the phone (through app.py) when the Escapee is a real person walking round the room.
  In keyboard mode nothing in here does much.

  How the phone and the laptop talk to each other:
    phone  -> app.py -> laptop : "I'm at 6.2, 3.1 and facing this way" (10 times a second)
    laptop -> app.py -> phone  : "the nearest key is 2.4 m away, you've got 1 of 3" (5 times a second)
  They never talk directly. app.py sits in the middle and passes the messages on.
*/
'use strict';

/* =====================  PHONE TRACKING  ===================== */
// Optional. Instead of WASD, the Escapee can be someone actually walking round the room.
// phone.html counts their steps and reads the compass, then sends its position to app.py.
// We read that position from app.py ~10 times a second, and send back the distance to the
// nearest key so the phone can show it.
// Positions from the phone are in metres: (0,0) is the bottom left corner, y goes up towards
// the top wall, and heading 0 means facing the top wall (radians, clockwise).
// Everything we need to remember about the connection lives in this one object.
const NET = {
  manual: false, // true while someone on the laptop is steering the Escapee in phone mode
  manualUntil: 0, // ignore the phone's positions until this time (just after a takeover)
  socket: null,
  code: null, // room code from the server
  phone: null, // latest { x, y, heading, live } from the phone
  url: '', // address the phone should open
  lastHud: 0,
  lastPlace: 0,
  result: '' // end of round message for the phone
};

// Has someone picked "Phone (walking)" in the menu?
// Lots of the other files ask this, because walking and using a keyboard need different rules.
function phoneMode() {
  return settings.track === 'phone';
}

// Is the phone actually sending anything right now?
function phoneLive() {
  // Two things to check: has a phone ever joined, and has app.py heard from it in the last couple of seconds?
  return NET.phone != null && NET.phone.live;
}

// Send a message to app.py. If we're not connected it quietly does nothing.
// "emit" is Socket.IO's word for sending. 'control' is the name of the message, and app.py has a
// function that waits for messages with that name (on_control).
function netControl(msg) {
  if (NET.socket && NET.socket.connected) NET.socket.emit('control', msg);
}

// the server needs the room size so it can keep the phone's position inside it
function sendRoom() {
  netControl({ action: 'room', w: settings.rw, h: settings.rh });
}

// Open the connection to app.py and get a room code for the phone to join.
// The connection stays open the whole time, like a phone call. A normal web page is more like sending letters:
// you ask for one thing, get one thing back and that's it. That would be far too slow for tracking somebody.
function connectPhone() {
  if (NET.socket) return; // already connected
  // io comes from the Socket.IO script in Index.html. If there's no internet it won't have loaded, so say so
  // instead of crashing.
  if (typeof io === 'undefined') {
    $('pstat').textContent = "Socket.IO did not load (needs internet), so phone tracking won't work.";
    return;
  }
  // reuse the last room code so the phone doesn't have to rejoin after a refresh
  let saved = null;
  try {
    saved = localStorage.getItem('hocRoom');
  } catch (e) {}

  // if the wifi drops out, keep trying to get back in: first after half a second, and never more than about 2 seconds apart
  NET.socket = io({ reconnection: true, reconnectionDelay: 500, reconnectionDelayMax: 2000 });

  // this fires again after every reconnect, so we just reopen the same room
  // .on(...) means "when this happens, run this". Everything from here to the end of the function is a list of those.
  NET.socket.on('connect', () => {
    NET.socket.emit('tracker_open', { code: NET.code || saved });
  });
  NET.socket.on('connect_error', () => {
    $('pstat').textContent =
      'Can\'t reach the game server. Start it with "python app.py" (serve_game.py can\'t do phone tracking) and open the address it prints.';
  });
  // app.py has given us a room. Remember the code, put it on the screen, and tell app.py how big our room is
  NET.socket.on('opened', m => {
    NET.code = m.code;
    NET.url = m.phoneUrl || location.origin + '/phone';
    try {
      localStorage.setItem('hocRoom', m.code);
    } catch (e) {}
    $('pcode').textContent = m.code;
    $('purl').textContent = 'Phone: open ' + NET.url + ' (accept the warning), then enter the code.';
    sendRoom();
  });
  // ten times a second app.py tells us where the phone is
  NET.socket.on('state', st => {
    NET.phone = st.seeker;
  });
}

// status line under the room code in the menu
// Runs every 400 milliseconds, which is often enough to look live without wasting any effort.
// There are three possible messages: nobody has joined, somebody joined but went quiet, or it's all working.
setInterval(() => {
  if (!phoneMode() || !NET.socket || !NET.socket.connected) return; // connect_error writes its own message
  const p = NET.phone;
  const stat = $('pstat');
  stat.className = p && p.live ? 'note' : 'note warn';
  if (!p) {
    stat.textContent = 'Waiting for the phone to join...';
  } else if (!p.live) {
    stat.textContent = "The phone joined but isn't sending anything (screen locked or lost signal?)";
  } else {
    // turn radians into 0-359 degrees, which people can actually read
    // the % 360 + 360 bit is there because a turn to the left gives a negative angle, and -90 should read as 270
    const deg = Math.round(((((p.heading * 180) / Math.PI) % 360) + 360) % 360);
    stat.textContent =
      'Phone connected: at ' +
      p.x.toFixed(1) +
      ', ' +
      p.y.toFixed(1) +
      ' m, facing ' +
      deg +
      '\u00b0 (the P on the map below)';
  }
}, 400);

// phone position in pixels (screen y goes down, the phone's y goes up so flip it)
// Example in an 8 metre deep room (480 pixels): the phone says y = 2 metres, which is near the bottom.
// 2 x 60 = 120, and 480 - 120 = 360, which is near the bottom of the screen as well.
function phoneTarget() {
  const p = NET.phone;
  if (!p) return null;
  return { x: p.x * PIXELS_PER_METRE, y: roomH - p.y * PIXELS_PER_METRE, h: p.heading };
}

// tell the phone how far the nearest key is, how many keys are found etc. 5 times a second is plenty
// This gets called on every frame, so the "return" lines near the top are there to leave early
// when there's nothing to do or it hasn't been long enough since the last one.
function sendHud() {
  if (!phoneMode()) return;
  const now = performance.now();
  if (now - NET.lastHud < 200) return;
  NET.lastHud = now;

  const inGame = game.state === 'playing' || game.state === 'paused';
  // null means "nothing to show". The phone puts a dash on the screen when it gets one of those.
  netControl({
    action: 'hud',
    d: inGame && game.nearKey ? game.nearDist / PIXELS_PER_METRE : null, // in metres
    got: game.collected,
    total: game.total,
    state: game.state,
    result: game.state === 'over' ? NET.result : '',
    timeLeft: inGame && game.timeLimit ? game.timeLeft : null
  });
}
