# Hot or Cold: Escape (with phone tracking)

MUSI3071 group project, theme: The Digital Score.

This is our Escape game with one big addition. You can still play it on the laptop with WASD, but now the Escapee can also be a real person walking round a real room. They carry a phone, the phone works out where they are, and their dot on the laptop moves with them. The game keeps track of how far they are from the nearest key and shows it in metres on the laptop and on the phone.

The nearest key twinkles constantly, and that sound guides them by ear: a never-ending stream of shimmering bell notes, picked at random from a bright scale. It comes from the side the key is on and keeps the same pace and pitch everywhere (about 5–6 notes a second, starting at 1320 Hz). Distance is heard as loudness, like a real sound: it gets 6 dB quieter every time the distance doubles (−6 dB at 1 m, −12 dB at 2 m, −18 dB at 4 m), never louder than `TWINKLE_MAX_DB` right at the key and never more than 30 dB below that (`TWINKLE_MIN_DB`). The difference between the ears stays the same at every distance (we measured about 5–6 dB for a key 90° to one side, from 0.75 m to 11 m away). If the key is behind them it goes muffled. Each level has its own checkpoint track playing quietly in the background (level 1 plays `checkpoint_1.mp3`, level 2 `checkpoint_2.mp3` and so on up to level 5). To change how loud it is, edit `TRACK_LEVEL` in `js/game/settings-sound.js`. Setting `MUSIC_SPATIAL = true` brings back the old behaviour, where the music itself was the key finder.

## What's in the folder

- `Index.html` is the game's page, running on the laptop. The code behind it is in `js/game/`.
- `js/game/` is the game's code, split into small files that each do one job. `Index.html` loads them in order, and there's a comment at the top of each one saying what it's for. To change how the game plays or sounds, start with the three settings files:
  - `settings-narration.js`: the spoken clips, and turning the music on or off
  - `settings-sound.js`: the music, the Chaser's sound, the key's twinkle and the binaural audio
  - `settings-levels.js`: the levels, the speeds and James's weapons
- `js/phone/` is the phone page's code. `settings.js` in there has the step length.
- `css/` is how both pages look.
- `server/` is the rest of the server's code. `app.py` starts it.
- `phone.html` is the page the walker opens on their phone. It counts their steps and shows how far away the nearest key is. It doesn't make any sound.
- `app.py` is a small Python server that runs the game and passes the phone's position to the laptop.
- `requirements.txt` lists the Python packages `app.py` needs.
- `play-with-phone.bat` starts everything on Windows.
- `music/checkpoint_1.mp3` to `checkpoint_5.mp3` are our checkpoint tracks. Each level has its own one.

## Which address to open

When you start the server, open the address that has your wifi number in it. It usually starts with `192.168`, but it can also start with `10.` or `172.`. **Don't use the `127.0.0.1` or `localhost` one.** They all open the same game, but when we tried both, the network address sounded better and smoother.

In the terminal it's the one next to "Laptop (the game)". You'll also see it a few lines further down, where it looks something like this:

```
 * Running on https://127.0.0.1:1032          <- not this one
 * Running on https://192.168.0.102:1032      <- open this one
```

Your number will probably be different from ours, and it can change when you join another wifi or hotspot, so copy it from the terminal each time.

The browser saves your settings and best times separately for each address. The first time you open the new one, check the Sound setup and room size in the menu again. If the laptop isn't on any network, only the `127.0.0.1` address will show, and it's fine to use that.

## Playing on the keyboard

Start the server the same way as below (steps 1 to 3), and leave out the phone. The Escapee moves with WASD, and in level 4 the Chaser moves with the arrow keys.

## Playing with a phone

You need the laptop and the phone on the same wifi. University wifi (eduroam) usually blocks devices from talking to each other, so a phone hotspot is easier.

1. Install the packages once: `pip install -r requirements.txt`
2. Start the server with `python app.py` (on a Mac it's `python3 app.py`, on Windows you can just double-click `play-with-phone.bat`). It prints two addresses and a QR code.
3. On the laptop, open the address next to "Laptop (the game)", which is the network one (see [Which address to open](#which-address-to-open)). You'll get a security warning because the certificate is self-signed. Click through it (Advanced, then Proceed).
4. In the menu, set "How the Escapee moves" to Phone. A 4 letter room code shows up.
5. On the phone, open the address next to "Phone (tracking)" (it ends in `/phone`) or scan the QR code, accept the same warning, type in the code and press Join.
6. Tap "Enable walking sensors". On an iPhone it'll ask for motion access, say yes.
7. Stand in the middle of the room facing the wall that's at the top of the map, then tap the second button to calibrate. A P appears on the laptop's map showing where the phone thinks it is, so you can check it's right.
8. Pick a level and press Start. A new game (and Play again) starts in the middle of the room, so go back there first. Next level carries on from wherever the walker finished the last level, so they don't need to walk back: the new keys are placed away from them, and in the Chaser levels the Chaser starts in the corner furthest from them.

The walker should hold the phone flat in front of their chest and turn their whole body. The sound follows the direction of the phone, so turning just your head doesn't change anything.

The sound still comes out of the laptop (we kept the two headphone setup from before), so the walker needs wireless headphones paired to the laptop. Bluetooth reaches about 10 metres, which is fine for our room.

### If the dot drifts

Counting steps isn't perfect. It misses some, the compass gets thrown off near metal, and after a while the dot ends up somewhere the walker isn't. Whoever is on the laptop can drag the Escapee's dot back to where the walker actually is, and the phone carries on from there.

If the laptop says PHONE NOT SENDING, the phone has stopped talking to the server. Usually that means the screen locked or it lost the wifi.

## How the direction audio works

Our research looked at Papa Sangre, which uses binaural audio (HRTF) so you can tell where a sound is with headphones. We do the same thing. Every sound that has a direction (the key's twinkle, the Chaser's footsteps and the wall alarm) goes through a Web Audio HRTF panner. This acts like a virtual head: a key on your right reaches your right ear slightly earlier, louder and with a different tone colour than your left, like a real sound would. The checkpoint music plays in the background in both ears, so it has no direction.

There is no tutorial level any more: the game starts at Level 1, and before it plays `music/intro and lvl1.m4a` (the intro and the lead-in to Level 1 in one file, taken from `intro and lvl1.mp4`). It sits in `music/` because the `narration/` folder is read-only. It's set in `NARR_BEFORE` in `js/game/settings-narration.js`; a name with a folder in it, like `'music/...'`, is played from that folder. `intro mmr.mp3` and `tutorial to level 1.mp3` are no longer played. The ear cues and villain voice below were set up for `intro mmr.mp3`, so they don't apply to the new file.

Narration clips can move into one ear at set times. The cues are in `NARR_CUES` in `js/game/settings-narration.js`: for example `{ from: 0, to: 10, where: 'left', how: 'only' }` plays seconds 0–10 of `intro mmr.mp3` in the left ear only, then the clip goes back to both ears. `where` can be left, right, ahead, behind, a diagonal or an angle. `how: 'only'` silences the other ear; `how: 'binaural'` makes it sound as if it's coming from that direction, so both ears hear it, the near one first and louder.

The villain's voice in `intro mmr.mp3` gets a live "villain" effect while it plays (the mp3 itself is unchanged): his own pitch (pitching it down made him hard to understand), a little extra bass, a touch of distortion mixed in with his clean voice, and a light room echo. It's kept light on purpose so his words stay easy to understand. The clips that get it are listed in `NARR_FX`, and each part can be adjusted in `VILLAIN` in `js/game/settings-narration.js` (pitch, sub, distortion, distortionMix, bass, treble, reverb, level).

The Chaser's sound is now a **growl** (the default; footsteps, chains and breathing are still in the Sound setup menu). It follows the same rules as the key's twinkle. **Left/right:** it goes through the same virtual head, so a Chaser on your right is louder in your right ear (measured about 2.5–3.5 dB at 1 m) and reaches it first. **In front / behind:** like the twinkle, it is bright in front, a little duller to the side and dull behind (`GROWL_MUFFLE_FRONT` 8000 Hz, `GROWL_MUFFLE_SIDE` 1500 Hz, `GROWL_MUFFLE_BEHIND` 200 Hz); behind measured about 5 dB duller and 4.5 dB quieter than in front. **Distance:** a steady pace (one growl a second) at every distance, 6 dB louder each time the distance halves, between `CHASER_MIN_DB` and `CHASER_MAX_DB` (measured about −50 dB at 12 m rising to about −22 dB right beside you). It was much quieter than the footsteps, so it was raised to `GROWL_VOLUME = 8` dB.

The footsteps (if you switch back to them) work like the key's twinkle: a steady walking pace (about 2 steps a second) at every distance, getting louder as the Chaser closes in, 6 dB per halving of the distance, between `CHASER_MIN_DB` (−24 dB, the far side of the room) and `CHASER_MAX_DB` (−8 dB, right next to you). We measured peaks of about −15 dB with the Chaser 0.75 m away and −37 dB from 11 m away. The footsteps are mostly a low thud, and a head barely changes the loudness of low sounds between the ears (about 2 dB even at full binaural, under 1 dB at `BINAURAL_WIDTH = 0.5`), so you hear their direction mainly from the timing difference between your ears.

The game uses binaural audio with no extra stereo panning: the HRTF decides which ear hears the sound first and how it's coloured. (Before 9 Dec, a bug mixed the HRTF's two ears back into mono and plain stereo panning did all the work.) For testing, `BINAURAL_WIDTH` turns the nearer ear down to shrink the loudness difference between the ears, without touching the timing difference. It's set to 0.5, which roughly halves it.

The key's twinkle starts at 1320 Hz (`TWINKLE_PITCH`). We also tried it an octave and two octaves lower, and with a clashing semitone partner on every note (`TWINKLE_DISSONANCE`, now 0 = off); those settings are still there to try. Lower pitches get a smaller difference between the ears (about 6.5 dB at 660 Hz, 3.6–5.1 dB at 330 Hz, at full binaural), so `ILD_TWINKLE_DB` and the `TWINKLE_MUFFLE_...` values have to change with the pitch. The table below is from an earlier version of the key sound (starting at about 1310 Hz), with the key 4 m away and `BINAURAL_WIDTH = 0.5`:

| Where the key is | Left ear | Right ear | Louder ear | Reaches first |
| --- | --- | --- | --- | --- |
| 90° to your right | −11.9 dB | −8.5 dB | right by 3.4 dB | right, 0.79 ms earlier |
| 45° to your right | −12.4 dB | −7.3 dB | right by 5.0 dB | right, 0.34 ms earlier |
| Straight ahead | −6.4 dB | −6.4 dB | equal | together |
| 45° to your left | −7.4 dB | −12.0 dB | left by 4.6 dB | left, 0.34 ms earlier |
| 90° to your left | −8.5 dB | −11.9 dB | left by 3.4 dB | left, 0.79 ms earlier |
| 135° left (behind) | −10.5 dB | −15.1 dB | left by 4.6 dB | left, 0.32 ms earlier |
| Straight behind | −10.1 dB | −10.1 dB | equal | together |
| 135° right (behind) | −14.6 dB | −10.6 dB | right by 4.1 dB | right, 0.32 ms earlier |

With `BINAURAL_WIDTH = 1` (full binaural) the louder ear is ahead by about 6–8 dB at the sides.

Front and back: the HRTF is a generic head, not the player's own, so its outer-ear cues for front and back are weak. To help, sounds behind you are also muffled. For the key's twinkle the low-pass filter cutoff is 12000 Hz in front, 4000 Hz to the side and about 1330 Hz behind (`TWINKLE_MUFFLE_...`), which makes it duller and about 4 dB quieter behind you.

With the keyboard, "in front" means up the screen, the same as before. With the phone it's whichever way the walker is facing. Without that, the key would swap ears every time they turned round.

If you want to change it, the settings are in `js/game/settings-sound.js`. `EAR_PAN` adds extra left/right panning on top of the HRTF (0 = pure binaural, 0.3 = a gentle push, 0.8 = how we tested before). `BINAURAL_WIDTH` sets the loudness difference between the ears (1 = full, 0.5 = half, 0 = none, so only timing and tone colour are left). `TWINKLE_MAX_DB` sets the loudest the key's twinkle gets (right at the key) and `TWINKLE_MIN_DB` how faint it gets far away. `FRONT_BACK_MARKERS = true` adds a high tick to the glisten in front and a low thump behind. Setting `BINAURAL` to false turns the HRTF off and goes back to plain stereo panning.

Two of the output modes in the menu affect this. "Two headphones, two output devices" and "Speakers / testing" both keep the direction. "One jack, hard L/R split" doesn't, because each player only gets one channel. The game switches to full stereo by itself when there's only one player (Levels 1–3, which have no Chaser).

## Level 5: James's weapons

Level 6 was removed; Level 5 is the last level again: a **5:00 countdown**, 5 keys and a faster Chaser on the arrow keys. Its spoken lead-in is now the ElevenLabs recording `music/level 4 to level 5 (Edward).mp3`, in place of `level 4 to level 5.mp3`.

Six times in the round James throws something musical over the player's head:

| When | Weapon (file in `music/`) |
|---|---|
| 0:20 | singing blade (`weapon 1 singing blade.wav`) |
| 1:00 | cello swoop (`weapon 2 cello swoop.wav`) |
| 2:00 | ghost choir (`weapon 3 ghost choir.wav`) |
| 3:00 | harp arrow (`weapon 4 harp arrow.wav`) |
| 4:00 | spinning cymbal (`weapon 5 spinning cymbal.wav`) |
| 4:50 | harp arrow again |

The last one is at 4:50, not 5:00: the round ends at 5:00 (time's up), so a throw then would never reach the player.

Each throw plays the "duck" call first (`music/duck.wav`, taken from `Sequence 01_4.mp4`), then the weapon flies in from in front, passes right overhead about 2.9 s after the throw starts, and carries on behind (louder as it comes, lower in pitch and muffled as it goes). The weapon files are already binaural, so the weapon always passes over the player's head, whichever way they are facing.

The **operator panel** in the top right of the laptop screen shows what the player is hearing, **DUCK call… → INCOMING → DUCK NOW!**, and two buttons (they unlock once the weapon is flying):

- **✓ Ducked (3)**: the weapon misses and the round carries on.
- **✗ Didn't duck (4)**: the player is hit and dies. Level 5 ends with **KILLED**.
- No button within 8 s of it passing overhead: counted as not judged, and the player lives.

The panel also shows when the next throw is due and keeps a short log. All of this is set in `WEAPONS` in `js/game/settings-levels.js` (`times`, `files`, `names`, `duckFile`, `judgeFor`, `level`, `duckLevel`).

## Things you can tweak yourself

| Setting | Where | Default | What it does |
| --- | --- | --- | --- |
| `stepLength` | js/phone/settings.js | 0.27 m | How far one step moves you. Set it to the walker's stride |
| `stepThresh` | js/phone/settings.js | 1.65 | How hard a jolt has to be to count as a step. Raise it if it counts steps while you're standing still |
| `EAR_PAN` | js/game/settings-sound.js | 0 | Extra left/right panning on top of the binaural audio (0 = pure binaural) |
| `BINAURAL_WIDTH` | js/game/settings-sound.js | 0.5 | Loudness difference between the ears (1 = full binaural, 0 = none) |
| `TWINKLE_MAX_DB` | js/game/settings-sound.js | −3 | Loudest the key's twinkle gets (right at the key), in dB |
| `TWINKLE_MIN_DB` | js/game/settings-sound.js | −30 | How much quieter it can get far away (the floor) |
| `TWINKLE_GAP_S` | js/game/settings-sound.js | 0.18 | Time between twinkle notes, about 5.5 a second (the same at every distance; smaller = quicker) |
| `TWINKLE_PITCH` | js/game/settings-sound.js | 1320 | Lowest note of the twinkle in Hz |
| `TWINKLE_DISSONANCE` / `TWINKLE_CLASH` | js/game/settings-sound.js | 0 / 16/15 | How loud a clashing partner note is (0 = off), and its interval (16/15 semitone, 45/32 tritone, 15/8 major seventh) |
| `WEAPONS` | js/game/settings-levels.js | 0:20, 1:00, 2:00, 3:00, 4:00, 4:50 | Level 5: when James throws, which weapon file, the duck call, how long the operator has to judge, volumes |
| `TWINKLE_DISTORTION` / `TWINKLE_DIST_MIX` | js/game/settings-sound.js | 0.4 / 0 | Optional distortion on the twinkle (mix 0 = off) |
| `CHASER_MAX_DB` | js/game/settings-sound.js | −8 | Loudest the Chaser gets (right next to you), in dB |
| `CHASER_MIN_DB` | js/game/settings-sound.js | −24 | How much quieter the Chaser can get far away (the floor) |
| `ILD_TWINKLE_DB` / `ILD_ALARM_DB` / `ILD_STEPS_DB` | js/game/settings-sound.js | 7 / 5 / 2 | How much louder the near ear naturally is for each sound; `BINAURAL_WIDTH` scales from these |
| `FRONT_BACK_MARKERS` | js/game/settings-sound.js | false | High tick on the glisten in front, low thump behind |
| `BINAURAL` | js/game/settings-sound.js | true | Turns the HRTF on or off |
| `PICKUP_RADIUS` + `PLAYER_RADIUS` | js/game/settings-levels.js | 33 px (about 0.55 m) | How close you have to get to pick up a key. 60 px is 1 metre |
| Room size | menu | 12 x 8 m | Has to match the real room, because the phone's metres go straight onto the map |
| Port | `PORT=1040 python app.py` | 1032 | Which port the server uses |

## Problems we know about

- The dot drifts over a long round, so someone needs to keep an eye on the laptop.
- The compass is unreliable near steel and electronics, so in some rooms the steps go in slightly the wrong direction.
- Swinging the phone around in your hand adds extra steps that weren't really taken.
- The phone needs internet for one script (Socket.IO). Mobile data is fine.

## Testing on one laptop

You don't need to walk around to check it works. Open the game in one browser window and `phone.html` in another (side by side). On the phone page W/S walk forward and back, A/D step sideways and Q/E turn. In phone mode the game doesn't pause when you click on the other window, so the walker's dot moves and the sound follows. There's also `window.hocDebug` in the browser console if you want to look at the game state.
