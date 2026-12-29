/*
  What the walker sees on the phone.

  This file only shows things. It never changes where the walker is.
*/
"use strict";

/* ---------- what's on screen ---------- */
// 75 seconds becomes 1:15
// padStart puts a 0 in front of single numbers, so it says 1:05 and not 1:5.
function fmt(t){
  return Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
}

// Refresh everything on the screen, 10 times a second.
function render(){
  // have we heard anything from the server in the last 2.5 seconds?
  const live = Date.now() - walker.lastMsgAt < CONFIG.staleMs;
  $("#link").textContent = live ? "Connected" : "Signal lost";
  $("#link").className = live ? "" : "warn";

  // radians into degrees. The % 360 + 360 part means it's always from 0 to 359 and never minus
  const deg = Math.round(((walker.heading * 180 / Math.PI) % 360 + 360) % 360);
  // text inside `back ticks` can have ${things} in it, which get swapped for their values
  $("#pos").textContent = `You: ${walker.me.x.toFixed(1)}, ${walker.me.y.toFixed(1)} m, facing ${deg}°`;

  // hud = what the laptop sent us: distance to the nearest key, keys found, time left
  // || {} means "or an empty one", so nothing breaks before the first message has arrived
  const h = (walker.state && walker.state.hud) || {};
  const st = h.state || "menu";
  const inGame = st === "playing" || st === "paused";
  // the big number. It's a dash if we're not in a round
  $("#d").textContent = (inGame && h.d != null) ? h.d.toFixed(1) : "-";
  $("#keys").textContent = `Keys ${h.got || 0} / ${h.total || 0}`;
  $("#time").textContent = (inGame && h.timeLeft != null) ? fmt(Math.ceil(h.timeLeft)) + " left" : "";

  // the line at the top that says what is going on
  // start with the normal message, and swap it if one of these is true. No signal comes first because it's the most urgent
  let msg = "Waiting for the laptop to start";
  if (!live) msg = "No signal from the laptop";
  else if (st === "playing") msg = "Round running";
  else if (st === "paused") msg = "Paused";
  else if (st === "over") msg = h.result || "Round over";
  $("#state").textContent = msg;
}
