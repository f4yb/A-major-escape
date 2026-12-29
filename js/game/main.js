/*
  Loaded last. Hooks up phone mode and dragging the dot, then starts the game.

  By now every other file has been loaded, so everything they made is ready to use.
*/
'use strict';

// shows/hides the phone bits of the menu and connects to the server if phone mode is on
function syncTracking() {
  $('trk').value = settings.track;
  $('phonebox').hidden = !phoneMode();
  // only connect to the server if a phone is really being used
  if (phoneMode()) connectPhone();
}
$('trk').addEventListener('change', () => {
  settings.track = $('trk').value;
  saveSettings();
  syncTracking();
});

// Drift fix: in phone mode you can drag the Escapee to where the walker really is.
// The phone gets told the new position and carries on counting steps from there.
// "pointer" covers a mouse, a finger and a pen, so this works on a touch screen too.
canvas.addEventListener('pointerdown', ev => {
  const briefing = game.state === 'briefing'; // during the narration: drag in any mode
  if (!briefing && !phoneMode()) return;
  if (!briefing && game.state !== 'playing' && game.state !== 'paused') return;

  const rect = canvas.getBoundingClientRect();
  // mouse position -> game pixels (the canvas is scaled to fit the window)
  // Example: the room is 720 pixels wide but it's being shown 1440 wide. Clicking 1000 along on the screen is
  // really 1000 x 720 / 1440 = 500 along in the game.
  const toGame = e2 => ({
    x: clamp(((e2.clientX - rect.left) * roomW) / rect.width, 0, roomW),
    y: clamp(((e2.clientY - rect.top) * roomH) / rect.height, 0, roomH)
  });
  if (dist(toGame(ev), game.esc) > 40) return; // only if you grabbed the Escapee

  NET.dragging = true;
  // keep following the mouse even if it slides off the edge of the room
  try {
    canvas.setPointerCapture(ev.pointerId);
  } catch (e) {}

  // these two only exist while you're dragging. Letting go takes them off again
  const move = e2 => {
    const q = toGame(e2);
    game.esc.x = clamp(q.x, PLAYER_RADIUS, roomW - PLAYER_RADIUS);
    game.esc.y = clamp(q.y, PLAYER_RADIUS, roomH - PLAYER_RADIUS);
    if (phoneMode()) tellPhoneWhereItIs(e2.type === 'pointerup'); // always send where you let go
  };
  // let go: put it down here, and stop listening
  const up = e2 => {
    move(e2);
    NET.dragging = false;
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up);
    canvas.removeEventListener('pointercancel', up);
  };
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
});

// And this is where the game really starts. Fill in the menu, set up the room, connect the phone if it's needed, and
// then start the main loop, which keeps going until the page is closed.
syncMenu();
applyRoom();
updateKeyInfo();
syncTracking();
window.hocDebug = { game, A: audio, NET, settings }; // so we can look at things from the browser console when testing
requestAnimationFrame(frame);
