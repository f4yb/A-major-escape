/*
  Sets the room size and draws the little room preview in the menu.
*/
'use strict';

// Use the room size from the menu. Everything else (canvas, preview, phone) has to be told as well.
function applyRoom() {
  // the + turns what was typed into a number. If it isn't one, || 12 uses the normal size instead
  // Widths from 4 to 16 metres are allowed, and depths from 3 to 10.
  settings.rw = clamp(+settings.rw || 12, 4, 16);
  settings.rh = clamp(+settings.rh || 8, 3, 10);
  // metres into pixels. Rounded, because half a pixel would make the edges blurry
  roomW = Math.round(settings.rw * PIXELS_PER_METRE);
  roomH = Math.round(settings.rh * PIXELS_PER_METRE);
  // How big this room is compared with the first map we used (1153 pixels from corner to corner, which counts as 1).
  // The normal 12 x 8 m room comes out at about 0.75. Distances that depend on the room get multiplied by this
  roomScale = Math.hypot(roomW, roomH) / 1153;
  // the canvas is the picture, so it has to be the same size as the room
  canvas.width = roomW;
  canvas.height = roomH;
  const wrap = $('wrap');
  // Tell the page the shape of the room too. "min" picks whichever is smaller, the full width of the window or
  // the width that would make it exactly as tall as the window, so the whole room always fits on the screen.
  wrap.style.aspectRatio = roomW + ' / ' + roomH;
  wrap.style.width = 'min(100vw, ' + ((100 * roomW) / roomH).toFixed(2) + 'vh)';
  sendRoom(); // phone tracking needs the new size too
  drawRoomPreview();
}

// the room-size preview in the menu: the empty room at its real proportions, with the measurements on it
// Drawing on a canvas always goes the same way: pick a colour, say what shape you want, then fill it in or
// go round the outside (that's called stroke). fillStyle is the paint and strokeStyle is the pen.
function drawRoomPreview() {
  const preview = $('roomprev');
  if (!preview) return;
  const pad = 30; // blank space round the room for the labels
  preview.width = roomW + pad * 2;
  preview.height = roomH + pad * 2;
  // how much to shrink it by. We work it out for the width and for the height and use the smaller one, so both fit
  const fit = Math.min(590 / preview.width, 340 / preview.height); // fit it in the menu without stretching it
  preview.style.width = Math.round(preview.width * fit) + 'px';
  preview.style.aspectRatio = preview.width + ' / ' + preview.height;
  const pen = preview.getContext('2d'),
    textScale = 1 / fit; // textScale keeps the text a readable size however big the room is
  pen.fillStyle = '#07080c';
  pen.fillRect(0, 0, preview.width, preview.height);
  // save and restore are like a bookmark. translate moves (0, 0) to the corner of the room so we can use normal room positions,
  // and restore puts it back where it was afterwards
  pen.save();
  pen.translate(pad, pad);
  pen.fillStyle = '#0b0d12';
  pen.fillRect(0, 0, roomW, roomH);
  pen.strokeStyle = '#161b27';
  pen.lineWidth = 1;
  pen.beginPath();
  // one line every 60 pixels, so each square is 1 metre
  for (let x = 0; x <= roomW; x += PIXELS_PER_METRE) {
    pen.moveTo(x, 0);
    pen.lineTo(x, roomH);
  }
  for (let y = 0; y <= roomH; y += PIXELS_PER_METRE) {
    pen.moveTo(0, y);
    pen.lineTo(roomW, y);
  }
  pen.stroke();
  pen.strokeStyle = '#2d3857';
  pen.lineWidth = 4;
  pen.strokeRect(2, 2, roomW - 4, roomH - 4);
  // the player in the middle, for scale
  // a big faint circle with a small solid one on top, so it looks like it's glowing. 6.283 is all the way round
  const r = 14;
  pen.fillStyle = 'rgba(53,224,194,.25)';
  pen.beginPath();
  pen.arc(roomW / 2, roomH / 2, r * 2, 0, 6.283);
  pen.fill();
  pen.fillStyle = '#35e0c2';
  pen.beginPath();
  pen.arc(roomW / 2, roomH / 2, r, 0, 6.283);
  pen.fill();
  pen.restore();
  // measurements: width along the top, depth down the left
  // (rot turns the text on its side for the depth, and the dark box behind it hides the dashed line)
  // measure the words first, so the box behind them is always the right width
  const label = (txt, x, y, rot) => {
    pen.save();
    pen.translate(x, y);
    pen.rotate(rot);
    pen.font = '700 ' + Math.round(14 * textScale) + 'px system-ui';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    const w = pen.measureText(txt).width + 12 * textScale;
    pen.fillStyle = '#07080c';
    pen.fillRect(-w / 2, -10 * textScale, w, 20 * textScale);
    pen.fillStyle = '#ffcf4a';
    pen.fillText(txt, 0, 1);
    pen.restore();
  };
  pen.strokeStyle = 'rgba(255,207,74,.6)';
  pen.lineWidth = 1.5 * textScale;
  // 6 on, 5 off, 6 on, 5 off... An empty list further down turns it back into a normal line.
  pen.setLineDash([6 * textScale, 5 * textScale]);
  pen.beginPath();
  pen.moveTo(pad, pad / 2);
  pen.lineTo(pad + roomW, pad / 2);
  pen.moveTo(pad / 2, pad);
  pen.lineTo(pad / 2, pad + roomH);
  pen.stroke();
  pen.setLineDash([]);
  // -Math.PI / 2 is a quarter turn to the left, so the depth reads up the side
  label(settings.rw + ' m', pad + roomW / 2, pad / 2, 0);
  label(settings.rh + ' m', pad / 2, pad + roomH / 2, -Math.PI / 2);
}
