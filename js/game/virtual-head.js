/*
  The virtual head. This is what makes a sound seem to come from a real place around you when you've got
  headphones on, and it's the idea we took from Papa Sangre.

  The key, the Chaser, the wall alarm and the narrator can all have one. makeHead() builds it and placeHead() moves
  the sound around it. audio-helpers.js has the simpler tools.
*/
'use strict';

// HRTF stands for "head-related transfer function". It's a recording of how a real head changes a sound
// before it gets to each ear: the far ear hears it slightly later, quieter and a bit duller.
// The browser has one built in, so we tell it where the sound is and it works out both ears for us.
// An HRTF panner = a virtual head. rolloffFactor 0 means it only changes the direction,
// not the volume, because the game already sets the volume from the distance.
// After the HRTF, each ear has its own volume control, so BINAURAL_WIDTH can turn the nearer ear down
// and shrink the loudness difference without touching the timing difference between the ears.
// The class is made the first time it's needed, because it's built on top of Tone.js, which might not have loaded.
// Here's the journey a sound takes through one of these heads:
//
//   sound in -> HRTF panner -> split into two -> left ear volume  -> joined up again -> sound out
//                                             -> right ear volume ->
//
let HeadClass = null;

// ildDb: how much louder the near ear naturally is for this sound (see ILD_..._DB); 0 = never turn it down
// A class is like a recipe. We write the recipe once, and then every sound that needs a virtual head
// gets its own one made from it. The key, the Chaser and the alarm can't share, because they're in different places.
function makeHead(ildDb) {
  if (!HeadClass)
    HeadClass = class extends Tone.ToneAudioNode {
      constructor() {
        // super() runs the normal Tone.js setup first, so Tone treats our head like one of its own effects
        super();
        this.name = 'BinauralHead';
        // A Gain is just a volume knob. Set to 1 it changes nothing, so here they're only the way in and the way out
        this.input = new Tone.Gain(1);
        this.output = new Tone.Gain(1);
        this._p = new Tone.Panner3D({
          panningModel: 'HRTF',
          distanceModel: 'linear',
          rolloffFactor: 0,
          refDistance: 1
        });
        // start it straight ahead. you have to do this with setPosition, Tone ignores positionZ
        // in the options and leaves it at 0,0,0 (inside your head, where HRTF does nothing)
        this._p.setPosition(0, 0, -1);
        // Split pulls stereo apart into left and right so we can change them separately. Merge sticks them back together
        this._split = new Tone.Split();
        this._merge = new Tone.Merge();
        this._gL = new Tone.Gain(1);
        this._gR = new Tone.Gain(1);
        // sound goes in, through the virtual head, splits into two ears, then joins up again
        this.input.connect(this._p);
        this._p.connect(this._split);
        // the numbers are plug sockets: channel 0 is left and channel 1 is right
        this._split.connect(this._gL, 0, 0);
        this._split.connect(this._gR, 1, 0);
        this._gL.connect(this._merge, 0, 0);
        this._gR.connect(this._merge, 0, 1);
        this._merge.connect(this.output);
      }
      // These two let the rest of the game write head.positionX without caring what's going on inside
      get positionX() {
        return this._p.positionX;
      }
      get positionZ() {
        return this._p.positionZ;
      }
      // x: -1 fully left .. 1 fully right. Turns the nearer ear down by part of the HRTF's level difference.
      // Worked example with the twinkle (ildDb 7) and BINAURAL_WIDTH 0.5, with the key right at your side (x = 1):
      //   cut  = 0.5 x 7 x 1 = 3.5 dB
      //   near = 10 ^ (-3.5 / 20) = about 0.67
      // so the near ear is turned down to 67% and the far ear is left alone.
      // The 1.4 makes it reach the full amount at about 45 degrees instead of only right at the side.
      setEars(x, t, ramp) {
        // how many dB to take off the near ear: none when the sound is in the middle, the most when it's at your side
        const cut = (1 - BINAURAL_WIDTH) * this.ildDb * Math.min(1, Math.abs(x) * 1.4);
        // dB is a scale for people, but the volume control wants a multiplier. 10^(dB/20) converts it: -6 dB is about 0.5
        const near = Math.pow(10, -cut / 20);
        // gl and gr are the left and right volumes. Something on the left has a minus x, so it's the left ear we turn down.
        const gl = x < 0 ? near : 1,
          gr = x > 0 ? near : 1;
        // rampTo slides to the new volume, setValueAtTime switches to it in one go
        if (ramp) {
          this._gL.gain.rampTo(gl, ramp, t);
          this._gR.gain.rampTo(gr, ramp, t);
        } else {
          this._gL.gain.setValueAtTime(gl, t);
          this._gR.gain.setValueAtTime(gr, t);
        }
      }
    };
  // now use the recipe to make one, and write down how much this kind of sound needs evening out
  const head = new HeadClass();
  head.ildDb = ildDb || 0;
  return head;
}

// The left/right panner that sits after each virtual head. It has to take 2 channels: with Tone's
// default of 1 it mixes the head's left and right ears into mono and the binaural effect is lost.
// We got this wrong at first. Until 9 December the two ears were being mixed back together here.
function makePan() {
  return new Tone.Panner({ pan: 0, channelCount: BINAURAL ? 2 : 1 });
}

// Moves a sound to 1 m from the listener in the direction h (left/right) and v (front/back).
// The Web Audio listener faces down -z, so "in front" is negative z.
// Either ramps there (for the music) or jumps there at time t (for the pings).
// Imagine a circle round you on the floor, 1 metre away. This puts the sound somewhere on that circle.
function placeHead(node, h, v, t, ramp) {
  if (!node) return;
  let x = h;
  let z = v;
  // keep it exactly 1 m away, we only want the direction
  // Dividing both numbers by the length makes the arrow exactly 1 long without changing where it points.
  const len = Math.hypot(x, z);
  if (len < 0.001) {
    x = 0;
    z = -1; // no direction, just put it in front
  } else {
    x = x / len;
    z = z / len;
  }
  // sliding there sounds smooth, jumping there is right for a new note that hasn't started yet
  if (ramp) {
    const at = t > 0 ? t : undefined; // glide from the scheduled time (or from now, when no time is given)
    node.positionX.rampTo(x, ramp, at);
    node.positionZ.rampTo(z, ramp, at);
    if (node.setEars) node.setEars(x, at, ramp);
  } else {
    node.positionX.setValueAtTime(x, t);
    node.positionZ.setValueAtTime(z, t);
    if (node.setEars) node.setEars(x, t);
  }
}
