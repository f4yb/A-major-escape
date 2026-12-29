/*
  Swapping between the menu, pause and end screens, going to the next level, and best times.
*/
'use strict';

// Close every screen. Whoever calls this then opens the one they want.
// They're all in Index.html the whole time. "hidden" just decides which one you can see.
function hideAll() {
  ['menu', 'end', 'pause', 'brief'].forEach(id => ($(id).hidden = true));
}

// Is there another level after this one?
// indexOf says where something is in a list, and gives -1 if it isn't in there at all.
function hasNextLevel() {
  const i = LEVEL_ORDER.indexOf(settings.level);
  return i >= 0 && i < LEVEL_ORDER.length - 1;
}

// Freeze the round and show the pause screen.
// Changing the state is enough to freeze everything, because frame() only moves things while it says 'playing'.
function pauseGame() {
  game.state = 'paused';
  $('pausenext').hidden = !hasNextLevel();
  $('pause').hidden = false;
}

// Carry on from where we paused.
function resumeGame() {
  if (game.state === 'paused') {
    game.state = 'playing';
    $('pause').hidden = true;
  }
}

// Back to the main menu, and tell the narrator to be quiet.
function showMenu() {
  stopNarration();
  hideAll();
  game.state = 'menu';
  $('menu').hidden = false;
}

// Seconds to clock time, so 75 becomes 1:15.
function fmtTime(t) {
  // % 60 is what's left over after taking out the whole minutes. padStart turns 5 into 05, so you get 1:05 and not 1:5
  const m = Math.floor(t / 60),
    s = Math.floor(t % 60);
  return m + ':' + String(s).padStart(2, '0');
}

// Go up a level. The player stays where they're standing, so nobody has to walk back to the middle.
function nextLevel() {
  dropFocus();
  if (game.state !== 'over' && game.state !== 'paused') return; // only from the end or pause screen (never twice in a row)
  const index = LEVEL_ORDER.indexOf(settings.level);
  if (index < 0 || index === LEVEL_ORDER.length - 1) return;
  // keep the player where they finished this level (in phone mode: where the phone says the walker is)
  const player = game.esc,
    phone = phoneMode() ? phoneTarget() : null;
  // startGame picks this up in a moment and clears it when it's done
  game.carry = {
    x: phone ? phone.x : player.x,
    y: phone ? phone.y : player.y,
    fx: player.fx,
    fy: player.fy,
    heading: player.heading
  };
  // move one along, save it, and make the menu match
  settings.level = LEVEL_ORDER[index + 1];
  saveSettings();
  refreshLevelUI();
  startLevel();
}

// Best time for each level, saved in this browser. Keyboard and phone are kept apart because walking takes far longer.
// It gives something like "2|keys" or "2|phone", which is the label the time gets saved under.
function bestKey() {
  return settings.level + '|' + (phoneMode() ? 'phone' : 'keys');
}

// Read the saved best times (or start an empty list if there aren't any yet).
// If what's saved is broken for some reason, start again with an empty list instead of crashing.
function loadBests() {
  try {
    return JSON.parse(localStorage.getItem('hocBest') || '{}');
  } catch (e) {
    return {};
  }
}

// Records this round's time and returns the line for the end screen.
function bestTimeLine(seconds) {
  const bests = loadBests(),
    key = bestKey(),
    old = bests[key];
  const how = phoneMode() ? 'walking' : 'keyboard';
  // either there wasn't a time before, or this one beats it, so save it
  if (old === undefined || seconds < old) {
    bests[key] = seconds;
    try {
      localStorage.setItem('hocBest', JSON.stringify(bests));
    } catch (e) {}
    return old === undefined
      ? ' First time on record (' + how + ').'
      : ' NEW BEST (' + how + ')! Old best ' + fmtTime(old) + '.';
  }
  return ' Best (' + how + '): ' + fmtTime(old) + '.';
}
