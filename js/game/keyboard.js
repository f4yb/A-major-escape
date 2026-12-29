/*
  Every keyboard shortcut in the game.

  There are two jobs in here. One is remembering which keys are held down, for walking about. The other is the
  shortcuts, which happen once each time you press them.
  Esc = pause, Space or Enter = skip the voice, N = next level, R = restart, M = menu, 3 and 4 = Level 5 buttons.
*/
'use strict';

/* =====================  INPUT & UI  ===================== */
// These normally scroll the page, so we stop that while a game is on.
const BLOCKED_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
// e.code is the physical key and not the letter on it, so WASD is in the same place on every keyboard layout.
addEventListener('keydown', e => {
  if (game.state !== 'menu' && BLOCKED_KEYS.has(e.code)) e.preventDefault();
  keysHeld[e.code] = true;
  // holding a key down sends it over and over. We only want the first one for the shortcuts
  if (e.repeat) return;
  // From here it's one long "if this key, do that". Each one also checks what the game is doing, because R on the menu
  // shouldn't start anything, for example.
  if (e.code === 'Escape') {
    if (game.state === 'playing') pauseGame();
    else if (game.state === 'paused') resumeGame();
  } else if (
    (e.code === 'Space' || e.code === 'Enter') &&
    game.state !== 'menu' &&
    (game.state === 'briefing' || narrationPlaying())
  ) {
    e.preventDefault();
    skipNarration();
  } else if (
    // only if there's a next level to go to
    e.code === 'KeyN' &&
    ((game.state === 'over' && !$('nextlvl').hidden) || (game.state === 'paused' && hasNextLevel()))
  ) {
    nextLevel();
  } else if (
    e.code === 'KeyR' &&
    (game.state === 'over' || game.state === 'paused' || game.state === 'playing')
  ) {
    startGame();
  } else if (e.code === 'KeyM' && game.state !== 'menu') {
    showMenu();
  } else if (isWeaponLevel() && game.state !== 'menu') {
    // Level 5 operator keys
    if (e.code === 'Digit3') weaponJudge(true);
    else if (e.code === 'Digit4') weaponJudge(false);
  }
});
// The two operator buttons. dropFocus takes the keyboard off the button, or pressing Space later would click it again.
$('opPass').addEventListener('click', () => {
  dropFocus();
  weaponJudge(true);
});
$('opFail').addEventListener('click', () => {
  dropFocus();
  weaponJudge(false);
});
addEventListener('keyup', e => {
  keysHeld[e.code] = false;
  if ((e.code === 'Space' || e.code === 'Enter') && game.state !== 'menu') e.preventDefault();
});
// "blur" means the window isn't the active one any more. We'd never hear that a key was let go, so let go of them all
// now or the player would keep walking on their own.
addEventListener('blur', () => {
  for (const k in keysHeld) keysHeld[k] = false;
  // don't auto pause in phone mode, nobody's on the keyboard (and it got in the way when testing with phone.html in another window)
  if (game.state === 'playing' && !phoneMode()) pauseGame();
});
// switching to another tab pauses it, even in phone mode, because browsers nearly stop pages you can't see
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === 'playing') pauseGame();
});
