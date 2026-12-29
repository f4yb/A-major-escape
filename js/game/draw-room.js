/*
  Drawing the room, the keys and the players on the laptop. The player is blindfolded, so this is
  really for whoever is watching or helping.

  Things are drawn like paint. Whatever comes later goes on top of what was there before.
  ctx is the pen (it's made in game-state.js). (0, 0) is the top left corner and y goes down.
*/
'use strict';

/* =====================  RENDERING  ===================== */
// A key with a soft yellow glow that pulses.
// time is the game clock, which is what makes the glow move.
function drawKey(key, time) {
  // sin goes up and down between -1 and 1, so this turns it into a glow that goes between 0 and 1.
  // key.ph is random for each key, so they don't all pulse together
  const pulse = 0.5 + 0.5 * Math.sin(time * 3 + key.ph);
  // save remembers how the pen is set up, and translate moves (0, 0) to the middle of the key. That way we can draw it as if
  // it was in the corner, and restore puts everything back at the end
  ctx.save();
  ctx.translate(key.x, key.y);
  // a gradient that starts yellow in the middle and fades to nothing at 26 pixels. The last number in rgba is
  // how see-through it is: 0 is invisible and 1 is solid
  const gradient = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
  gradient.addColorStop(0, 'rgba(255,207,74,' + (0.35 + 0.25 * pulse) + ')');
  gradient.addColorStop(1, 'rgba(255,207,74,0)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, 6.283);
  ctx.fill();
  ctx.strokeStyle = '#ffcf4a';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  // the key itself: a ring, then one line along with two little teeth. 6.283 is a full circle (2 x pi)
  ctx.beginPath();
  ctx.arc(-6, 0, 5, 0, 6.283);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-1, 0);
  ctx.lineTo(10, 0);
  ctx.moveTo(6, 0);
  ctx.lineTo(6, 5);
  ctx.moveTo(10, 0);
  ctx.lineTo(10, 4);
  ctx.stroke();
  ctx.restore();
}

// A player: a glow, a circle, and two eyes that show which way they're facing.
// The Escapee and the Chaser are the same shape with different colours, so one function does both.
function drawActor(actor, colour, glow, eyes) {
  ctx.save();
  ctx.translate(actor.x, actor.y);
  const gradient = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
  gradient.addColorStop(0, glow);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, 6.283);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(0, 0, PLAYER_RADIUS, 0, 6.283);
  ctx.fill();
  ctx.fillStyle = eyes;
  // the eyes sit either side of the way they are facing. Swapping x and y and flipping one of them
  // turns an arrow by 90 degrees, which gives us "sideways"
  const sideX = -actor.fy,
    sideY = actor.fx;
  // once for each eye. 5 pixels forward from the middle, and then 3.6 pixels to one side
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(actor.fx * 5 + sideX * side * 3.6, actor.fy * 5 + sideY * side * 3.6, 2.2, 0, 6.283);
    ctx.fill();
  }
  ctx.restore();
}

// The empty room. The border goes thick and red for a moment when someone hits a wall.
function drawRoom() {
  // wipe the last frame. The game draws the whole picture again every time, like a flip book
  ctx.clearRect(0, 0, roomW, roomH);
  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(0, 0, roomW, roomH);
  ctx.strokeStyle = '#11151e';
  ctx.lineWidth = 1;
  ctx.beginPath();
  // moveTo lifts the pen, lineTo draws. All the lines get lined up first and then stroke() draws them in one go
  for (let x = 0; x <= roomW; x += PIXELS_PER_METRE) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, roomH);
  } // one grid square = 1 metre
  for (let y = 0; y <= roomH; y += PIXELS_PER_METRE) {
    ctx.moveTo(0, y);
    ctx.lineTo(roomW, y);
  }
  ctx.stroke();
  // did someone hit the wall in the last 0.4 seconds?
  const edgeHot = game.state !== 'menu' && game.edgeFlash !== undefined && game.t - game.edgeFlash < 0.4;
  ctx.strokeStyle = edgeHot ? '#ff3b4e' : '#2d3857';
  ctx.lineWidth = edgeHot ? 10 : 4;
  ctx.strokeRect(2, 2, roomW - 4, roomH - 4);
}

// Shows the helper which key the player is hearing and how far off it is.
function drawNearestKeyLine() {
  // dotted line to the nearest key with the distance in metres on it
  // toFixed(1) keeps one number after the dot, so you get "2.4 m" and not "2.41666 m"
  if (game.nearKey) {
    const k = game.nearKey,
      e = game.esc;
    const label = (game.nearDist / PIXELS_PER_METRE).toFixed(1) + ' m';
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = 'rgba(255,207,74,.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(e.x, e.y);
    ctx.lineTo(k.x, k.y);
    ctx.stroke();
    ctx.setLineDash([]);
    // label halfway along the line, on a dark box so it's readable
    ctx.font = '700 14px system-ui,Segoe UI,sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // halfway between two points is just their average. The - 12 lifts it up a little so it isn't sitting on the line
    const midX = (e.x + k.x) / 2,
      midY = (e.y + k.y) / 2 - 12;
    const boxW = ctx.measureText(label).width + 12;
    ctx.fillStyle = 'rgba(0,0,0,.6)';
    ctx.fillRect(midX - boxW / 2, midY - 10, boxW, 20);
    ctx.fillStyle = '#ffcf4a';
    ctx.fillText(label, midX, midY + 1);
    ctx.restore();
  }
}
