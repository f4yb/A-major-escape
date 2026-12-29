/*
  Decides which headphones each player's sound goes to.

  In Two headphones mode the Escapee hears the key and the Chaser player doesn't, so the laptop has to
  send different sound to each pair. Not many web pages do this, which is why it takes some extra work.
*/
'use strict';

/* ---------- Output routing ---------- */
// Unplug the audio players from last time before we make new ones.
// If we left the old ones running you'd hear everything twice, slightly out of time.
function stopDeviceEls() {
  [audio.el1, audio.el2].forEach(el => {
    if (el) {
      try {
        el.pause();
        el.srcObject = null;
      } catch (e) {}
    }
  });
  audio.el1 = audio.el2 = null;
}

// Make a hidden audio player that sends sound to one particular pair of headphones.
// A "sink" is the browser's word for somewhere sound comes out, like headphones or speakers.
// streamDest = the sound to play, sinkId = which headphones (empty means the normal output), label = for error messages.
function makeSinkEl(streamDest, sinkId, label) {
  const el = new Audio();
  // srcObject is for live sound. A normal src would be for a file
  el.autoplay = true;
  el.srcObject = streamDest.stream;
  if (sinkId) {
    // the browser might say no, for example if those headphones were unplugged
    el.setSinkId(sinkId).catch(err => setStatus(label + ' output could not be set: ' + err.message));
  }
  el.play().catch(() => {});
  return el;
}

// Send each player's sound to the right place. This runs again whenever the headphones, the
// mode or the level changes.
// Step by step: unplug everything, check if two headphones can really work, plug everything in again, and then
// write what we ended up with in the menu.
function applyRouting() {
  if (!audio.ready) return;
  // a copy, because we might have to change our mind about it below without changing what they picked
  let mode = settings.mode;
  // unplug everything first so nothing ends up playing twice
  try {
    audio.out1.disconnect();
    audio.out2.disconnect();
  } catch (e) {}
  stopDeviceEls();
  setStatus('');

  // two headphones only works if the browser lets us choose outputs
  if (mode === 'devices') {
    // Chrome and Edge can do this. If this browser can't, use one output and tell them why
    const canSink = typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype;
    if (!canSink) {
      mode = 'speakers';
      setStatus(
        'This browser cannot pick output devices (use Chrome or Edge), so both players\u2019 sound plays on the default output.'
      );
    }
  }
  // they chose two headphones but haven't picked either of them yet
  if (mode === 'devices' && !settings.sink1 && !settings.sink2) {
    mode = 'speakers';
    setStatus(
      'Both players are on the system default output, so both mixes play together. Choose two different devices to separate them.'
    );
  }
  try {
    if (mode === 'devices') {
      const c = Tone.getContext();
      // Tone.js only has one way out, so each player's sound gets turned into a live stream, and each stream gets
      // its own hidden audio player pointing at its own headphones.
      audio.d1 = c.createMediaStreamDestination();
      audio.d2 = c.createMediaStreamDestination();
      audio.out1.connect(audio.d1);
      audio.out2.connect(audio.d2);
      audio.el1 = makeSinkEl(audio.d1, settings.sink1, 'Escapee');
      audio.el2 = makeSinkEl(audio.d2, settings.sink2, 'Chaser');
      if (settings.sink1 === settings.sink2)
        setStatus(
          'Both players are set to the same output, so both mixes will be heard together. Pick two different devices.'
        );
    } else {
      // the simple version: both go to whatever the laptop normally plays through
      audio.out1.toDestination();
      audio.out2.toDestination();
    }
    audio.route = mode;
    // finds the name of the chosen headphones, so the menu can say "P1 -> AirPods" and not a long random id
    const nm = id => {
      const o = $(id).selectedOptions && $(id).selectedOptions[0];
      return o ? o.textContent : 'default';
    };
    $('route').textContent =
      'Routing: ' +
      {
        devices: 'two devices (P1 \u2192 ' + nm('sink1') + ', P2 \u2192 ' + nm('sink2') + ')',
        speakers: soloAudio() ? 'stereo in both ears (one player)' : 'speakers, both mixes together'
      }[mode];
    if (mode === 'devices')
      setTimeout(() => {
        if (audio.el2 && audio.el2.paused)
          $('route').textContent +=
            ' \u2014 WARNING: Player 2\u2019s output was blocked by the browser; press a test button again.';
      }, 600);
  } catch (e) {
    console.error(e);
    try {
      audio.out1.toDestination();
      audio.out2.toDestination();
    } catch (_) {}
    setStatus('Routing failed (' + e.message + '); playing both mixes on the default output.');
  }
}

/* ---------- Device list ---------- */
// Fill the two headphone drop-downs with whatever is plugged in or paired.
async function detectDevices() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
    setStatus('Device listing is not available in this browser.');
    return;
  }
  try {
    // this gives us everything, including microphones and cameras, so keep only the outputs
    let devs = await navigator.mediaDevices.enumerateDevices();
    let outs = devs.filter(d => d.kind === 'audiooutput');
    // browsers hide the device names until you allow the microphone, so ask and then let go of it straight away
    if (!outs.length || outs.every(d => !d.label)) {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: true });
        s.getTracks().forEach(t => t.stop());
        devs = await navigator.mediaDevices.enumerateDevices();
        outs = devs.filter(d => d.kind === 'audiooutput');
      } catch (e) {
        /* permission refused: unlabeled list is still usable */
      }
    }
    // refill both lists, keeping the old choice if that device is still there
    for (const id of ['sink1', 'sink2']) {
      const sel = $(id),
        cur = settings[id];
      // empty the list, then put "System default" at the top
      sel.innerHTML = '';
      sel.add(new Option('System default', ''));
      outs.forEach((d, i) => sel.add(new Option(d.label || 'Output ' + (i + 1), d.deviceId)));
      sel.value = [...sel.options].some(o => o.value === cur) ? cur : '';
      settings[id] = sel.value;
    }
    setStatus(
      outs.length < 2
        ? 'Only ' + outs.length + ' output device found. For two separate headphones, connect a second one.'
        : outs.length + ' output devices found. Choose one per player and press the test buttons.'
    );
  } catch (e) {
    setStatus('Could not list devices: ' + e.message);
  }
}
