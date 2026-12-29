/*
  Hooks up the menu: every button, drop-down and number box.

  Most of this file is the same pattern over and over:
    $('something').addEventListener('click', ...)  = "when this gets clicked, do that"
    $('something').addEventListener('change', ...) = "when they pick something else, do that"
  Nearly all of the change ones then save it, so it's still there next time.
*/
'use strict';

// Make the menu match the saved settings.
function refreshLevelUI() {
  const isLevel = !!LEVELS[settings.level];
  $('level').value = settings.level;
  $('chsnd').value = settings.chaserSound || 'growl';
  $('roomsum').textContent = '(' + settings.rw + ' × ' + settings.rh + ' m)';
}

// Same idea but for the whole menu. Runs once when the page loads and again if the sound mode changes.
function syncMenu() {
  document.querySelectorAll('input[name=mode]').forEach(r => (r.checked = r.value === settings.mode));
  // the two headphone lists only make sense if there are two pairs
  $('dev').hidden = settings.mode !== 'devices';
  refreshLevelUI();
  $('rw').value = settings.rw;
  $('rh').value = settings.rh;
  // The browser hasn't told us what's plugged in yet, so the saved headphones might not be in the list.
  // Add a line called "Saved device" for now, so the choice doesn't get lost.
  for (const id of ['sink1', 'sink2']) {
    const sel = $(id);
    if (settings[id] && ![...sel.options].some(o => o.value === settings[id]))
      sel.add(new Option('Saved device', settings[id]));
    sel.value = settings[id];
  }
}
document.querySelectorAll('input[name=mode]').forEach(r =>
  r.addEventListener('change', () => {
    settings.mode = r.value;
    saveSettings();
    syncMenu();
    applyRouting();
  })
);
for (const id of ['sink1', 'sink2'])
  $(id).addEventListener('change', () => {
    settings[id] = $(id).value;
    saveSettings();
    applyRouting();
  });
$('detect').addEventListener('click', detectDevices);
// the actual tests are in sound-tests.js
$('test1').addEventListener('click', () => testPlayer(1));
$('test3').addEventListener('click', () => testPlayer(3));

// out-of-bounds alarm from each side in turn, with the side shown as it plays
$('test4').addEventListener('click', async () => {
  if (!(await initAudio())) return;
  // each one is: the words to show, then which wall it is (across, down)
  const sides = [
    ['wall on your LEFT (left ear only)', -1, 0],
    ['wall on your RIGHT (right ear only)', 1, 0],
    ['wall AHEAD (both ears, clear)', 0, -1],
    ['wall BEHIND (both ears, muffled)', 0, 1]
  ];
  const myTest = (audio.testToken = (audio.testToken || 0) + 1);
  // i * 1300 spaces them out, so the first plays now, the second after 1.3 seconds, and so on
  sides.forEach(([label, x, y], i) =>
    setTimeout(() => {
      if (audio.testToken !== myTest) return;
      setStatus('Alarm test: ' + label);
      playBump(1, x, y, 1);
    }, i * 1300)
  );
  setTimeout(
    () => {
      if (audio.testToken === myTest) setStatus('Alarm test finished.');
    },
    sides.length * 1300 + 300
  );
});

// Chaser sound: closing in from your left, then your right, then from behind (getting closer each time)
$('chsnd').addEventListener('change', () => {
  settings.chaserSound = $('chsnd').value;
  saveSettings();
});
$('test2').addEventListener('click', async () => {
  if (!(await initAudio())) return;
  const myTest = (audio.testToken = (audio.testToken || 0) + 1);
  // it comes at you three times
  // the same sort of list as the alarm test
  const runs = [
    ['Chaser coming from your LEFT', -1, 0],
    ['Chaser coming from your RIGHT', 1, 0],
    ['Chaser coming from BEHIND (duller)', 0, 1]
  ];
  let when = 0;
  const t0 = Tone.now() + 0.05;
  runs.forEach(([label, h, v]) => {
    setTimeout(() => {
      if (audio.testToken === myTest) setStatus('Chaser test: ' + label);
    }, when * 1000);
    // Ten steps from 8 metres to half a metre. Each one covers the same fraction of what's left (not the same number
    // of metres), so it sounds like it's getting closer at a steady rate.
    for (let k = 0; k < 10; k++) {
      const dM = 8 * Math.pow(0.5 / 8, k / 9),
        len = chaserBeat(); // walks in from 8 m away to 0.5 m
      chaserStep(h, v, dM, k % 2, t0 + when, len);
      when += len;
    }
    when += 0.8;
  });
  setTimeout(() => {
    if (audio.testToken === myTest) setStatus('Chaser test finished.');
  }, when * 1000);
});
$('rawbeep').addEventListener('click', rawBeep);
// if anything breaks anywhere in the code, show it in the menu. It's a lot easier than looking in the console
window.addEventListener('error', ev => setStatus('Script error: ' + ev.message));
window.addEventListener('unhandledrejection', ev =>
  setStatus('Error: ' + ((ev.reason && ev.reason.message) || ev.reason))
);
// toggle adds "showhelp" to the page if it isn't there and takes it away if it is. The CSS does the rest.
$('helpbtn').addEventListener('click', () => {
  const on = document.body.classList.toggle('showhelp');
  $('helpbtn').textContent = on ? 'Hide help' : 'How to play';
});
// the big one. Turn the sound on first and wait for it, then start the level the player picked
$('start').addEventListener('click', async () => {
  dropFocus();
  if (game.state !== 'menu') return;
  await initAudio();
  if (game.state === 'menu') startLevel();
}); // the click also unlocks audio on phones and tablets
$('briefskip').addEventListener('click', e => {
  e.stopPropagation();
  skipNarration();
});
$('again').addEventListener('click', startGame);
$('tomenu').addEventListener('click', showMenu);
// headphones were plugged in or taken out, so look again
if (navigator.mediaDevices && navigator.mediaDevices.addEventListener)
  navigator.mediaDevices.addEventListener('devicechange', () => {
    if (settings.mode === 'devices' && !$('menu').hidden) detectDevices();
  });

// dims the Chaser's card in How to play when the chosen level has no Chaser
function updateKeyInfo() {
  $('chaserCard').style.opacity = currentLevel().play === 'chase' ? 1 : 0.35;
}
// the room size boxes. applyRoom might change what they typed (100 metres becomes 16), so put the real number back in the box
for (const id of ['rw', 'rh'])
  $(id).addEventListener('change', () => {
    settings[id] = +$(id).value;
    saveSettings();
    applyRoom();
    $(id).value = settings[id];
    refreshLevelUI();
  });
$('level').addEventListener('change', () => {
  settings.level = $('level').value;
  saveSettings();
  refreshLevelUI();
  applyRouting();
  updateKeyInfo();
});
// the last few just call functions from screens.js
$('nextlvl').addEventListener('click', nextLevel);
$('pausenext').addEventListener('click', nextLevel);
$('resume').addEventListener('click', resumeGame);
$('pausemenu').addEventListener('click', showMenu);
