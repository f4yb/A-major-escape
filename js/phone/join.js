/*
  Joining a room, the buttons, and keyboard controls for testing without walking.

  This file loads last, because it uses functions from all the others.
*/
"use strict";

/* ---------- joining ---------- */
// Join a room. If we already have a connection we just ask again with the new code.
// What happens: we ask the server for a room, and it either answers "joined" or "join_error". Both answers are dealt with below.
function join(code){
  walker.code = code;
  $("#joinerr").hidden = true;
  keepAwake();
  // we've already got a connection (maybe the last code was wrong), so use that one
  if (walker.socket) {
    if (walker.socket.connected) walker.socket.emit("join", { code });
    return;
  }
  if (typeof io === "undefined") {
    alert("Socket.IO didn't load. The phone needs internet for it (mobile data or wifi).");
    return;
  }
  walker.socket = io({ reconnection: true, reconnectionDelay: 500, reconnectionDelayMax: 2000 });
  walker.socket.on("connect", () => walker.socket.emit("join", { code: walker.code }));   // runs again after a reconnect, so we rejoin on our own
  // we are in, so swap the code box for the live screen
  walker.socket.on("joined", (m) => {
    walker.joined = true;
    if (m.x != null) walker.me = { x: m.x, y: m.y };
    $("#join").hidden = true;
    $("#live").hidden = false;
    try { localStorage.setItem("hocPhoneCode", walker.code); } catch (e) {}
  });
  // wrong code, or somebody else is already walking
  walker.socket.on("join_error", (m) => {
    walker.joined = false;
    $("#join").hidden = false;
    $("#live").hidden = true;
    $("#joinerr").textContent = m.message;
    $("#joinerr").hidden = false;
  });
  // the laptop's latest news: room size, distance, keys, time left
  // this comes 10 times a second. Writing down when it arrived is how we know if we've lost the signal
  walker.socket.on("state", (st) => {
    walker.state = st;
    walker.lastMsgAt = Date.now();
  });
  // the laptop moved us: either someone dragged the dot to fix drift, or a new round started (back to the middle)
  // Throw away any step that was still being walked, or we'd drift off the new spot straight away.
  walker.socket.on("set_pos", (p) => {
    walker.me = { x: p.x, y: p.y };
    walker.pending = { x: 0, y: 0 };
    if (typeof p.heading === "number" && !(walker.sensorsOn && walker.compass !== null)) walker.heading = p.heading;
  });
  // start moving (20 times a second) and drawing (10 times a second)
  setInterval(loop, 50);
  setInterval(render, 100);
}

// the box you type the room code into
const input = $("#code");
// Check the code looks right before bothering the server with it.
// The replace takes out anything that isn't a letter or a number, like spaces. The test after it is a pattern that means
// "exactly four letters or numbers".
function tryJoin(){
  const c = input.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!/^[A-Z0-9]{4}$/.test(c)) {
    $("#joinerr").textContent = "Enter the 4 character code from the laptop.";
    $("#joinerr").hidden = false;
    return;
  }
  // puts the phone's on-screen keyboard away
  input.blur();
  join(c);
}
// tidy it up while they type, so it's always in capitals
input.addEventListener("input", () => { input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); });
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); tryJoin(); }
});
// what each button does
$("#joinbtn").addEventListener("click", tryJoin);
$("#sensors").addEventListener("click", enableSensors);
$("#calib").addEventListener("click", calibrate);

// keyboard (only for testing on a laptop)
const keyName = (e) => e.key.length === 1 ? e.key.toLowerCase() : e.key;
// walker.keys is a list of what's held down. Pressing adds to it and letting go takes it out again.
window.addEventListener("keydown", (e) => {
  if (e.target && e.target.tagName === "INPUT") return;   // typing the code
  if (e.key.startsWith("Arrow")) e.preventDefault();
  walker.keys.add(keyName(e));
});
window.addEventListener("keyup", (e) => walker.keys.delete(keyName(e)));
window.addEventListener("blur", () => walker.keys.clear());

// fill in the last code we used, or ?code=ABCD in the address
try {
  const saved = localStorage.getItem("hocPhoneCode");
  if (saved) input.value = saved;
} catch (e) {}
// if the address has a code in it, that one wins over the saved one
const fromUrl = new URLSearchParams(location.search).get("code");
if (fromUrl) input.value = fromUrl.toUpperCase();
