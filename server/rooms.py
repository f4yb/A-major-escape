"""
The rooms. Every laptop that opens the game gets a room with a 4 letter code, and the phone
uses that code to join it. This file keeps track of who is in which room, and sends the
positions out 10 times a second.
"""
# threading is for the lock, and time is for knowing how long ago we last heard from somebody.
import math
import random
import threading
import time

from server.settings import CODE_CHARS, GAME_IDLE_S, ROOM_DEFAULT, SEEKER_STALE_S, TICK_HZ
from server.web import socketio

# These two are the server's whole memory. Nothing is saved to a file, so restarting the server clears it.
games = {}     # room code -> game dict
members = {}   # socket id -> (room code, role). role is "tracker" (the laptop) or "seeker" (the phone)

# Several messages can arrive at the same moment. Whoever holds the lock is the only one
# allowed to touch games and members, so two of them can't change the same thing at once.
# "with lock:" further down means "wait for your turn, do this, then let the next one in".
# Picture one key to a toilet door: if somebody else has it, you wait.
lock = threading.Lock()
_ticker_started = False


def clamp(v, a, b):
    """Keeps v between a and b."""
    return min(max(v, a), b)


def finite(v):
    """Turns v into a float, or None if it isn't a proper number (stops NaN etc getting in)."""
    try:
        # messages come from other devices, so never trust that a number is really a number
        v = float(v)
    except (TypeError, ValueError):
        return None
    # NaN means "not a number" and it spreads. One of them in a position would break every sum after it
    if not math.isfinite(v):
        return None
    return v


def make_code():
    """Makes up a room code, and tries again if somebody already has that one."""
    while True:
        # random.choice picks one letter, and we do that four times
        c = "".join(random.choice(CODE_CHARS) for _ in range(4))
        # there are over a million possible codes, so this nearly always works the first time
        if c not in games:
            return c


def valid_code(c):
    """Does this look like one of our codes? (4 characters, all from the allowed list)"""
    # three checks: it's text, it's 4 long, and every character is one we use
    return isinstance(c, str) and len(c) == 4 and all(ch in CODE_CHARS for ch in c)


def new_game():
    """What a brand new room looks like before anyone has joined."""
    return {
        "room": dict(ROOM_DEFAULT),
        "seeker": None,               # the phone: {sid, x, y, heading, seen}
        "hud": {},                    # from the laptop: distance to the nearest key, keys found, game state
        "touched": time.monotonic(),
    }


# In this file s is short for seeker (the phone) and g is short for game (one room).
def snapshot(g, now):
    """What gets sent to everyone in the room 10 times a second."""
    s = g["seeker"]
    seeker = None
    if s:   # no phone has joined yet if this is empty
        # round(..., 3) keeps three numbers after the dot, which is down to the millimetre. More would only make the message longer
        seeker = {
            "x": round(s["x"], 3),
            "y": round(s["y"], 3),
            "heading": round(s["heading"], 3),
            # there's a phone connected AND we've heard from it in the last couple of seconds
            "live": bool(s["sid"] and now - s["seen"] < SEEKER_STALE_S),
        }
    return {"room": g["room"], "seeker": seeker, "hud": g["hud"]}


def room_has_members(code):
    """Is anyone still connected to this room?"""
    # members has everyone in it, so look for at least one person with this code. We don't need who, so that part is called _
    return any(c == code for c, _ in members.values())


def ticker():
    """Runs forever in the background, sending each room its state 10 times a second."""
    while True:
        # 1 / 10 = 0.1 seconds. We use Socket.IO's own sleep so everything else can carry on while we wait
        socketio.sleep(1.0 / TICK_HZ)
        now = time.monotonic()
        # Collect all the messages first, and send them at the end.
        out = []
        with lock:
            # list() makes a copy, because we might delete rooms while we go through them
            for code, g in list(games.items()):
                if room_has_members(code):
                    # someone's here, so reset the clock on this room
                    g["touched"] = now
                # nobody has been here for hours, so tidy it away
                elif now - g["touched"] > GAME_IDLE_S:
                    del games[code]
                    continue
                out.append((code, snapshot(g, now)))
        # send outside the lock so we're not holding it while talking to the network
        for code, snap in out:
            # to=code means only the people in that room get it
            socketio.emit("state", snap, to=code)


def ensure_ticker():
    """Starts the ticker the first time someone connects. After that it does nothing."""
    # global lets us change the one at the top of the file and not a new one that only exists in here.
    # Checking it inside the lock means two people connecting together can't start two tickers.
    global _ticker_started
    with lock:
        if _ticker_started:
            return
        _ticker_started = True
    socketio.start_background_task(ticker)
