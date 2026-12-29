/*
  The narrator's voice: loading the clips, the villain effect, and moving the voice between ears.
*/
'use strict';

/* ---------- Narration ---------- */
// els = clips we've already loaded, cur = the one playing now, skip = what to do if someone skips it.
// token is a number that goes up every time something new happens (see playNarration for why)
const narrator = { els: {}, cur: null, token: 0, skip: null };

// one audio element per file, routed into Player 1's output (so with two headphones it goes to the Escapee's)
// Loading a clip takes a moment, so we keep every one we've loaded. The second time you ask, you get the same one back.
function narrEl(file) {
  if (narrator.els[file]) return narrator.els[file];
  const el = new Audio();
  el.preload = 'auto';
  // file names have spaces in them, and web addresses can't, so encodeURIComponent swaps them for %20
  el.src = file.includes('/')
    ? file.split('/').map(encodeURIComponent).join('/')
    : NARR_DIR + encodeURIComponent(file);
  // if the sound system is running, send the voice through it so we can move it about. If not, it just plays normally
  if (audio.ready && audio.bus1) {
    try {
      // these get built once, the first time anybody speaks, and then every clip uses them
      if (!audio.narrGain) {
        // three routes out of the narration volume; only one is open at a time (see applyNarrCue):
        //   dry      - normal, both ears (whenever no cue is running)
        //   only     - one ear only, via a left/right panner
        //   binaural - through a virtual head, from a direction
        audio.narrGain = new Tone.Gain(NARR_LEVEL);
        audio.narrDry = new Tone.Gain(1);
        audio.narrGain.chain(audio.narrDry, audio.bus1);
        audio.narrOnly = new Tone.Gain(0);
        audio.narrOnlyPan = new Tone.Panner({ pan: 0, channelCount: 2 });
        audio.narrGain.chain(audio.narrOnly, audio.narrOnlyPan, audio.bus1);
        audio.narrBin = new Tone.Gain(0);
        audio.narrHead = BINAURAL ? makeHead(0) : new Tone.Gain(1);
        audio.narrBinPan = makePan();
        audio.narrGain.chain(audio.narrBin, audio.narrHead, audio.narrBinPan, audio.bus1);
      }
      // this takes the sound out of the plain audio player and hands it to Tone.js. It can only be done once for each player,
      // which is another reason to keep them in narrator.els
      const src = Tone.getContext().createMediaElementSource(el);
      // is this one of the villain clips? Then it goes through the effects first
      const fx = NARR_FX[file] === 'villain' ? villainFx() : null;
      if (fx) {
        Tone.connect(src, fx);
      } else Tone.connect(src, audio.narrGain);
    } catch (e) {
      console.warn('[narration] playing it directly instead', e);
    }
  }
  return (narrator.els[file] = el);
}

// The villain voice (see VILLAIN): more bass, a bit of grit and a dark room echo.
// Pitching him down and adding a growl underneath are in here too, but both are set to 0 at the moment.
// Built once and shared by every clip that uses it.
// The order is: voice -> bass and treble -> distortion -> room echo -> volume -> the normal narration path.
function villainFx() {
  if (audio.villainIn) return audio.villainIn;
  const voiceIn = new Tone.Gain(1);
  const tone = new Tone.EQ3({ low: VILLAIN.bass, mid: 0, high: VILLAIN.treble });
  // wet means how much of the effect you hear compared with the original. 0.15 is 15% rough voice and 85% clean
  const grit = new Tone.Distortion({
    distortion: VILLAIN.distortion,
    oversample: '4x',
    wet: VILLAIN.distortionMix
  });
  // the echo takes 2.8 seconds to die away and starts 0.02 seconds after the voice, like sound bouncing back off a wall
  const echo = new Tone.Reverb({ decay: 2.8, preDelay: 0.02, wet: VILLAIN.reverb });
  const out = new Tone.Gain(Math.pow(10, VILLAIN.level / 20));
  // pitch 0: his voice goes straight through, with no pitch-shifter (so no warble)
  if (VILLAIN.pitch) voiceIn.chain(new Tone.PitchShift({ pitch: VILLAIN.pitch, windowSize: 0.08 }), tone);
  else voiceIn.connect(tone);
  // 12 semitones is one octave, so this would be a copy of him one octave lower, mixed in underneath
  if (VILLAIN.sub > 0)
    voiceIn.chain(
      new Tone.PitchShift({ pitch: VILLAIN.pitch - 12, windowSize: 0.12 }),
      new Tone.Gain(VILLAIN.sub),
      tone
    );
  tone.chain(grit, echo, out, audio.narrGain);
  return (audio.villainIn = voiceIn);
}

// Turns a cue's "where" into an angle in degrees (0 = ahead, 90 = right, -90 = left, 180 = behind)
// The ?? 0 at the end means that if somebody types a direction we don't know, use 0 (straight ahead).
function narrCueDeg(where) {
  if (typeof where === 'number') return where;
  return (
    {
      ahead: 0,
      'front-right': 45,
      right: 90,
      'behind-right': 135,
      behind: 180,
      'behind-left': -135,
      left: -90,
      'front-left': -45
    }[String(where).toLowerCase()] ?? 0
  );
}

// Sends the narration down the route for this cue (null = back to normal, both ears).
// Picture three taps that are all fed by the same pipe. To change where the voice comes from, we open one tap and
// close the other two. ramp is how long that takes, so there's no click.
function applyNarrCue(cue, ramp) {
  if (!audio.narrDry) return;
  // 0.15 seconds unless we're told something else. (Not "ramp || 0.15", because 0 is a real answer here: do it now)
  ramp = ramp === undefined ? 0.15 : ramp;
  const now = Tone.now();
  // fade one of the three routes to a volume (or switch it straight away if ramp is 0)
  const to = (g, v) => {
    g.gain.cancelScheduledValues(now);
    if (ramp > 0) g.gain.rampTo(v, ramp, now);
    else g.gain.setValueAtTime(v, now);
  };
  if (!cue) {
    to(audio.narrDry, 1);
    to(audio.narrOnly, 0);
    to(audio.narrBin, 0);
    return;
  }
  // turn the angle into left/right (h) and front/behind (v), same as everywhere else in the game
  // computers measure angles in radians, where half a turn is pi and not 180. That's what "* Math.PI / 180" is for
  const a = (narrCueDeg(cue.where) * Math.PI) / 180,
    h = Math.sin(a),
    v = -Math.cos(a);
  if (cue.how === 'binaural') {
    if (BINAURAL) placeHead(audio.narrHead, h, v, now);
    else audio.narrBinPan.pan.setValueAtTime(h, now);
    to(audio.narrDry, 0);
    to(audio.narrOnly, 0);
    to(audio.narrBin, 1);
  } else {
    audio.narrOnlyPan.pan.setValueAtTime(clamp(h * 1.42, -1, 1), now); // 'left' = fully left; diagonals lean most of the way
    to(audio.narrDry, 0);
    to(audio.narrBin, 0);
    to(audio.narrOnly, 0.71); // one ear gets both channels, so turn it down ~3 dB to keep the loudness even
  }
}

// The cue that applies at time t (seconds) in a clip, or null
// find gives us the first cue where t is between from and to. If there isn't one we get null, which means "play normally".
function narrCueAt(file, t) {
  return (NARR_CUES[file] || []).find(c => t >= c.from && t < c.to) || null;
}

// Follows the playing clip 50 times a second and switches routes when a cue starts or ends
setInterval(() => {
  const el = narrator.cur;
  const cue = el && !el.paused ? narrCueAt(narrator.file, el.currentTime) : null;
  // only do something when it changes. Most of the 50 checks a second find nothing new and stop here
  if (cue !== narrator.cue) {
    narrator.cue = cue;
    applyNarrCue(cue);
  }
}, 20);

// Silences every narration clip at once: pauses all of them AND mutes the narration volume,
// so nothing keeps talking even if a clip doesn't stop cleanly.
// Doing it both ways is on purpose. A voice that carries on talking over the game would ruin the round.
function silenceNarration() {
  for (const el of Object.values(narrator.els)) {
    try {
      el.muted = true;
      if (!el.paused) el.pause();
      el.currentTime = 0;
    } catch (e) {}
  }
  if (audio.narrGain) {
    try {
      audio.narrGain.gain.cancelScheduledValues(Tone.now());
      audio.narrGain.gain.setValueAtTime(0, Tone.now());
    } catch (e) {}
  }
}
