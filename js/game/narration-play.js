/*
  Playing, stopping and skipping the narration, and starting a level once it has finished.
*/
'use strict';

// Stop talking and forget about whatever clip was playing.
function stopNarration() {
  // the new number tells anything left over from the old clip that it's too late
  narrator.token++;
  narrator.skip = null;
  narrator.cur = null;
  narrator.file = null;
  silenceNarration();
  narrator.cue = null;
  applyNarrCue(null, 0); // back to both ears for whatever plays next
}

// Space / Enter / the Skip button / a click on the narration screen: stop the voice now and start the level
// What it does depends on when you press it. Before a level it also starts the round. On the end screen there's nothing to start.
function skipNarration() {
  dropFocus();
  silenceNarration();
  if (game.state === 'briefing') {
    if (narrator.skip) narrator.skip();
    else beginPlay();
  } else stopNarration(); // completed / failed: just stop the voice
}

// Is anyone talking at the moment?
function narrationPlaying() {
  return Object.values(narrator.els).some(el => !el.paused);
}

// After clicking a button, take keyboard focus off it, so pressing Space later can't "click" it again
// (that restarted the narration straight after Space had skipped it).
function dropFocus() {
  try {
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  } catch (e) {}
}

// Plays one narration file, then calls done() once (when it ends, is skipped, or can't play).
// fallback() runs instead of the voice if the file can't play (e.g. the built-in win/lose sound).
// file = which clip, done = what to do afterwards, fallback = what to do if it can't play.
// done and fallback are functions that we hand over now, and they get called later.
function playNarration(file, done, fallback) {
  stopNarration();
  // This is the fiddly bit. A clip can finish on its own, get skipped, fail to load, or be replaced by another
  // clip, and more than one of those can happen to the same clip. If they all counted, the level could start
  // twice. So every clip remembers the number it started with, and as soon as one thing has ended
  // it we change the number. Anything that turns up late sees the wrong number and does nothing.
  // this is our number. "narrator.token !== my" below means "something newer has started, so leave it alone"
  const my = narrator.token;
  // Every way a clip can finish leads here, and it only ever does its job once.
  const end = () => {
    if (narrator.token !== my) return; // stopped or replaced by something newer
    narrator.token++;
    narrator.cur = null;
    narrator.skip = null;
    if (done) done();
  };
  // Something went wrong. Say why, play the backup sound if there is one, and then carry on as if the clip had finished.
  // A missing recording should never stop anybody from playing.
  const fail = msg => {
    if (narrator.token !== my) return;
    if (msg) setStatus(msg);
    if (fallback) fallback();
    end();
  };
  // Now go through the reasons it might not work before trying to play it.
  if (!NARRATION || !file) return fail();
  if (location.protocol === 'file:')
    return fail(
      'Narration needs the server: run py app.py and open the Laptop address it prints instead of double-clicking Index.html.'
    );
  let el;
  try {
    el = narrEl(file);
  } catch (e) {
    return fail();
  }
  narrator.cur = el;
  narrator.file = file;
  narrator.cue = narrCueAt(file, 0);
  applyNarrCue(narrator.cue, 0); // a cue that starts at 0 s is in place before the first word
  narrator.skip = () => {
    silenceNarration();
    end();
  }; // stop the voice now, then carry on
  // the browser calls these two by itself, one when the clip reaches the end and one if it can't be loaded
  el.onended = end;
  el.onerror = () =>
    fail('Could not play narration "' + file + '". Check it is in the "narration" folder next to app.py.');
  // it might have failed to load earlier, in which case onerror has already been and gone and won't come again
  if (el.error)
    return fail(
      'Could not play narration "' + file + '". Check it is in the "narration" folder next to app.py.'
    );
  try {
    el.currentTime = 0;
  } catch (e) {}
  if (audio.ready) {
    try {
      if (Tone.context.state !== 'running') Tone.context.resume();
    } catch (e) {}
  }
  // silenceNarration muted everything last time, so undo that and turn the volume back up
  el.muted = false;
  if (audio.narrGain) {
    try {
      audio.narrGain.gain.cancelScheduledValues(Tone.now());
      audio.narrGain.gain.setValueAtTime(NARR_LEVEL, Tone.now());
    } catch (e) {}
  }
  const p = el.play();
  if (p && p.catch)
    // play() can be refused by the browser, for example if nobody has clicked on the page yet
    p.catch(err => fail('The browser blocked the narration: ' + ((err && err.message) || err)));
}

// Start a level, with its spoken lead-in first (Start and Next level use this; Play again doesn't).
// The room gets set up before the talking starts, so people can use that time to get into position.
function startLevel() {
  dropFocus();
  const file = LEVELS[settings.level] ? NARR_BEFORE[settings.level] : null;
  if (location.protocol === 'file:')
    setStatus(
      'Narration and music need the server: run py app.py and open the Laptop address it prints instead of double-clicking Index.html.'
    );
  if (!NARRATION || !file || location.protocol === 'file:') {
    startGame();
    return;
  }
  // true means "get it ready but don't start". The state is now 'briefing'
  startGame(true); // the room, keys and player are ready to see and move
  $('brieftitle').textContent = LEVELS[settings.level].name;
  $('brief').hidden = false;
  // when the voice stops (or gets skipped) the round begins
  // check we're still waiting to start, because they might have gone back to the menu while it was talking
  playNarration(file, () => {
    if (game.state === 'briefing') beginPlay();
  });
}
