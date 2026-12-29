/*
  The operator panel in the top right corner during Level 5. Whoever is on the laptop uses it to see what the player
  is hearing and to say if they ducked. The throwing itself is in weapons.js.
*/
'use strict';

// The operator panel (about 10 times a second)
let opLast = 0;

// Fills in the operator's panel. The buttons stay greyed out until the weapon is actually flying.
// "op" is short for operator, the person on the laptop who can see when the player ducks.
function opRender() {
  const show =
    isWeaponLevel() &&
    (game.state === 'briefing' ||
      game.state === 'playing' ||
      game.state === 'paused' ||
      game.state === 'over');
  // on every other level the panel stays hidden and we stop here
  $('op').hidden = !show;
  if (!show) return;
  const now = performance.now();
  // 10 times a second is plenty for text, there's no need to do it on every frame
  if (now - opLast < 100) return;
  opLast = now;
  $('opHear').textContent = game.hear || '-';
  const weapon = game.weapon;
  $('opObs').hidden = !weapon;
  if (weapon) {
    // the throw has three parts: the shout, the weapon on its way, and then it's overhead
    const elapsed = game.t - weapon.t0;
    $('opObsLbl').textContent =
      'Throw ' + (weapon.n + 1) + ' of ' + WEAPONS.times.length + ': ' + weapon.name;
    if (elapsed < weapon.flyAt) {
      $('opObsTitle').textContent = 'DUCK call…';
      $('opObsInfo').textContent = 'The weapon comes next.';
    } else if (elapsed < weapon.overAt) {
      $('opObsTitle').textContent = 'INCOMING: ' + (weapon.overAt - elapsed).toFixed(1) + ' s';
      $('opObsInfo').textContent = 'Flying in from in front. Did they get down?';
    } else {
      $('opObsTitle').textContent = 'DUCK NOW!';
      $('opObsInfo').textContent =
        "It's overhead. Press within " +
        Math.max(0, Math.ceil(weapon.overAt + WEAPONS.judgeFor - elapsed)) +
        ' s (no press = they live).';
    }
    // both buttons are greyed out until the weapon has set off, or while the game is paused
    $('opPass').disabled = $('opFail').disabled = elapsed < weapon.flyAt || game.state !== 'playing';
  }
  // and if nothing is in the air, say what's coming next and how long there is to go
  const next = WEAPONS.times[game.throwN || 0];
  $('opNext').hidden = !(!weapon && game.state === 'playing' && next !== undefined);
  if (next !== undefined)
    $('opNextInfo').textContent =
      WEAPONS.names[game.throwN || 0] +
      ' at ' +
      fmtTime(next) +
      ' (in ' +
      fmtTime(Math.max(0, next - game.t)) +
      ')';
  // join sticks all the lines together. The replace takes out < > and &, so the text can't be mistaken for HTML
  $('opLog').innerHTML = (game.opLog || []).map(s => '<li>' + s.replace(/[<>&]/g, '') + '</li>').join('');
}
