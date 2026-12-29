"""
What to do with each message that arrives from the laptop or the phone.

From the laptop:  tracker_open, control
From the phone:   join, move
"""
import time

from flask import request
from flask_socketio import emit, join_room, leave_room

from server import settings
from server.rooms import clamp, ensure_ticker, finite, games, lock, make_code, members, new_game, valid_code
from server.settings import CLAMP_MARGIN, SEEKER_STALE_S
from server.web import socketio


# Always call this one while holding the lock, because it changes members.
def leave_current(sid):
    """Takes someone out of whatever room they're in (if they're in one)."""
    # pop takes it out and gives it to us. The None is what we get if they weren't in there
    old = members.pop(sid, None)
    if not old:
        return
    code, role = old
    leave_room(code)
    g = games.get(code)
    if g and role == "seeker" and g["seeker"] and g["seeker"]["sid"] == sid:
        # keep where the phone was, so if it refreshes it carries on from the same spot
        g["seeker"]["sid"] = None


@socketio.on("connect")
def on_connect(*_):
    """Someone opened the game or the phone page."""
    ensure_ticker()


@socketio.on("tracker_open")
def on_tracker_open(data):
    """The laptop opens a room, or reopens the same one after a refresh."""
    # The @ line above each function is how Socket.IO knows which message it's for. So when somebody
    # sends "tracker_open", this is what runs.
    data = data or {}
    # Who sent it? sid is short for session id. Every connection gets its own.
    sid = request.sid
    # use the code they sent, or nothing if they didn't, and always in capitals
    code = str(data.get("code") or "").upper()
    with lock:
        leave_current(sid)
        # no code yet (or a strange one), so give them a new room
        if not valid_code(code):
            code = make_code()
        # the room might not exist, either because it's new or because the server was restarted
        if code not in games:
            games[code] = new_game()
        members[sid] = (code, "tracker")
    # from now on, anything we send to this code reaches them
    join_room(code)
    # answer the laptop with its code and the address for the phone
    emit("opened", {"code": code, "phoneUrl": settings.PHONE_URL})


@socketio.on("join")
def on_join(data):
    """The phone joins using the code on the laptop."""
    data = data or {}
    sid = request.sid
    code = str(data.get("code") or "").upper()
    now = time.monotonic()
    with lock:
        # get gives us None if there's no room with that code, so a typo doesn't crash anything
        g = games.get(code)
        if not g:
            emit("join_error", {"message": f"No game with code {code}. Check the laptop's menu (Player tracking: Phone)."})
            return
        s = g["seeker"]
        # sid is the id Socket.IO gives each connection, so a different sid means a different phone
        # only one phone at a time, unless the old one has gone quiet
        if s and s["sid"] and s["sid"] != sid and now - s["seen"] < SEEKER_STALE_S:
            emit("join_error", {"message": "Another phone is already tracking this game."})
            return
        leave_current(sid)
        # if there's already a position, the phone has been here before, so keep it. Otherwise make a new one
        r = g["room"]
        if s:
            s.update(sid=sid, seen=now)
        else:
            # first time: start in the middle of the room
            g["seeker"] = s = {"sid": sid, "x": r["w"] / 2, "y": r["h"] / 2, "heading": 0.0, "seen": now}
        members[sid] = (code, "seeker")
        # copy these out while we still have the lock, then use them after letting go of it
        x, y = s["x"], s["y"]
    join_room(code)
    emit("joined", {"x": x, "y": y})


@socketio.on("move")
def on_move(data):
    """The phone's position, 10 times a second. It keeps sending even when standing still,
    which is how we know it's still connected."""
    data = data or {}
    # hd is short for heading, which is the way they're facing
    x, y, hd = finite(data.get("x")), finite(data.get("y")), finite(data.get("heading"))
    if x is None or y is None:
        return
    with lock:
        # ignore this unless it came from the phone that's in the room
        # mem is (room code, role), so mem[1] is whether they're a phone or a laptop
        mem = members.get(request.sid)
        if not mem or mem[1] != "seeker":
            return
        g = games.get(mem[0])
        s = g and g["seeker"]
        if not s or s["sid"] != request.sid:
            return
        # a little way past the walls is allowed, any further and we hold it there
        # m is the margin, one metre. Metres past the wall are kept because the laptop needs them for the wall alarm
        r, m = g["room"], CLAMP_MARGIN
        s["x"] = clamp(x, -m, r["w"] + m)
        s["y"] = clamp(y, -m, r["h"] + m)
        if hd is not None:
            s["heading"] = hd
        # this is what stops the laptop saying PHONE NOT SENDING
        s["seen"] = time.monotonic()


@socketio.on("control")
def on_control(data):
    """Things only the laptop can do:
    room  - set the room size
    place - move the phone's position (dragging the dot to fix drift, or the start of a round)
    hud   - the distance to the nearest key etc, which we pass on to the phone"""
    # "action" in the message says which of the three it is, and each one has its own part below.
    data = data or {}
    tell = None   # if we move the phone, we have to tell it its new position afterwards
    with lock:
        mem = members.get(request.sid)
        if not mem or mem[1] != "tracker":
            return
        g = games.get(mem[0])
        if not g:
            return
        # a is what they want, r is this room's size
        a, r = data.get("action"), g["room"]

        # the room size was changed in the menu
        if a == "room":
            w, h = finite(data.get("w")), finite(data.get("h"))
            if w and h:
                # nothing under 2 metres or over 30, in case somebody types something silly
                r["w"], r["h"] = clamp(w, 2.0, 30.0), clamp(h, 2.0, 30.0)

        # the dot was dragged, or a new round is starting
        elif a == "place" and g["seeker"]:
            x, y = finite(data.get("x")), finite(data.get("y"))
            if x is None or y is None:
                return
            # the same limits as in on_move
            s, m = g["seeker"], CLAMP_MARGIN
            s["x"] = clamp(x, -m, r["w"] + m)
            s["y"] = clamp(y, -m, r["h"] + m)
            hd = finite(data.get("heading"))
            if hd is not None:
                s["heading"] = hd
            if s["sid"]:
                msg = {"x": s["x"], "y": s["y"]}
                if hd is not None:
                    msg["heading"] = hd
                # write down who to tell and what to say. It gets sent at the very end
                tell = (s["sid"], msg)

        # the numbers that show up on the phone's screen
        elif a == "hud":
            # tidy everything up before passing it on: round it, turn it into the right type, cut long text
            d = finite(data.get("d"))
            g["hud"] = {
                "d": None if d is None else round(max(d, 0.0), 2),   # metres from the player to the nearest key
                "got": int(finite(data.get("got")) or 0),
                "total": int(finite(data.get("total")) or 0),
                "state": str(data.get("state") or "")[:12],          # menu / playing / paused / over
                "result": str(data.get("result") or "")[:40],
                "timeLeft": finite(data.get("timeLeft")),
            }
    # like the ticker, send it after letting go of the lock
    if tell:
        socketio.emit("set_pos", tell[1], to=tell[0])


@socketio.on("disconnect")
def on_disconnect(*_):
    """Someone closed the page or lost the wifi."""
    with lock:
        # the room stays open, so if they come back they can carry on where they left off
        leave_current(request.sid)
