/*
  What happens when a round ends, whether they won, got caught, ran out of time or didn't duck.

  update() calls finish() as soon as one of those things happens. This file only works out what to say
  and which clip to play. Going back to the menu or on to the next level is in screens.js.
*/
'use strict';

// The round is over. winner is 'escapee', 'chaser', 'timeout' or 'weapon'.
// Changing the state to 'over' is what stops the game, so that comes first.
function finish(winner) {
  game.state = 'over';
  // a short message for the phone's screen
  if (winner === 'escapee') NET.result = 'All keys found!';
  else if (winner === 'timeout') NET.result = "Time's up";
  else if (winner === 'weapon') NET.result = "Hit by James's weapon";
  else NET.result = 'Caught by the Chaser';
  // A few things we need to know before choosing the words.
  const isLevel = !!LEVELS[settings.level];
  const lastLevel = settings.level === LEVEL_ORDER[LEVEL_ORDER.length - 1];
  const canNext = isLevel && !lastLevel; // Next level after any level ends, won or lost (not after Level 5)
  // now fill in the end screen
  $('nextlvl').hidden = !canNext;
  // Win: a green title and their time.
  if (winner === 'escapee') {
    $('endtitle').style.color = 'var(--esc)';
    if (isLevel) {
      $('endtitle').textContent = lastLevel
        ? 'ALL LEVELS COMPLETE'
        : LEVELS[settings.level].name + ' COMPLETE';
      $('endsub').textContent =
        // just grammar, so it never says "All 1 keys"
        (game.total === 1 ? 'Key found in ' : 'All ' + game.total + ' keys found in ') +
        fmtTime(game.t) +
        '.' +
        bestTimeLine(game.t);
    } else if (game.play === 'hunt') {
      // These two are from when you could make your own game. All five levels use the part above.
      $('endtitle').textContent = 'ALL KEYS FOUND';
      $('endsub').textContent =
        (game.total === 1 ? 'You found the key in ' : 'You found all ' + game.total + ' keys in ') +
        fmtTime(game.t) +
        '.';
    } else {
      $('endtitle').textContent = 'ESCAPEE WINS';
      $('endsub').textContent = 'All ' + game.total + ' keys collected. The door is open.';
    }
    // playNarration's last argument is the backup sound, for when the clip can't play
    if (lastLevel) {
      playNarration(NARR_WIN, null, () => playStinger('escape')); // the spoken "Completed" is saved for finishing the whole game
    } else {
      stopNarration();
      playStinger('escape');
      $('nextlvl').hidden = !canNext;
    }
  } else if (winner === 'timeout') {
    $('endtitle').style.color = 'var(--chs)';
    $('endtitle').textContent = "TIME'S UP";
    $('endsub').textContent =
      'You found ' +
      game.collected +
      ' of ' +
      game.total +
      ' key' +
      (game.total === 1 ? '' : 's') +
      ' before the clock ran out.';
    playNarration(NARR_FAIL, null, () => playStinger('caught'));
  } else if (winner === 'weapon') {
    $('endtitle').style.color = 'var(--chs)';
    $('endtitle').textContent = 'KILLED';
    $('endsub').textContent =
      "They didn't duck: James's " +
      (game.weaponName || 'weapon') +
      ' hit them, with ' +
      game.collected +
      ' of ' +
      game.total +
      ' keys.';
    playNarration(NARR_FAIL, null, () => playStinger('caught'));
  } else {
    $('endtitle').style.color = 'var(--chs)';
    $('endtitle').textContent = 'CHASER WINS';
    $('endsub').textContent =
      'The Escapee was caught with ' + game.collected + ' of ' + game.total + ' keys.';
    playNarration(NARR_FAIL, null, () => playStinger('caught'));
  }
  // everything is filled in, so show the screen
  $('end').hidden = false;
}
