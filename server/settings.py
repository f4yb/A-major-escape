"""
Settings for the server: where the files are, and the numbers you might want to change.
"""
import os

# the main game folder (this file is one folder down from it, in server/)
# dirname means "the folder this is in". Doing it twice goes up two steps: from this file to server/, and
# from there to the main folder. Working it out like this means it's right on everyone's laptop.
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MUSIC_DIR = os.path.join(HERE, "music")
NARRATION_DIR = os.path.join(HERE, "narration")
JS_DIR = os.path.join(HERE, "js")
CSS_DIR = os.path.join(HERE, "css")
# Only used for the check when the server starts, so it can tell you if one of the clips is missing.
NARRATION_FILES = ["level 1 to level 2.mp3", "level 2 to level 3.mp3",
                   "level 3 to level 4.mp3", "level 4 to level 5.mp3", "Completed Level.mp3", "failed level.mp3"]

# ---- settings you might want to change ----
# A port is like a flat number. The address gets you to the laptop, and the port gets you to our game on it.
PORT_DEFAULT = 1032
ROOM_DEFAULT = {"w": 12.0, "h": 8.0}   # metres, the laptop sends the real size as soon as it connects
CLAMP_MARGIN = 1.0                     # the phone can't drift more than this far outside the walls
SEEKER_STALE_S = 2.5                   # if the phone sends nothing for this long we treat it as gone
# Hz means "times a second", the same as with sound.
TICK_HZ = 10                           # how many times a second we send everyone the positions
GAME_IDLE_S = 3 * 3600                 # delete empty rooms after 3 hours
CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"   # left out 0, O, 1 and I because people mix them up

# The address the phone should open. We don't know it until the server starts, so app.py fills it in.
PHONE_URL = ""
