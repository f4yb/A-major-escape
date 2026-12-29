"""
Which file you get for each web address.
"""
import os

from flask import abort, send_file

from server.settings import CSS_DIR, HERE, JS_DIR, MUSIC_DIR, NARRATION_DIR
from server.web import app


def find_file(name):
    """Finds a file next to app.py. Tries the exact name first, then ignores capitals
    (so it works whether the file is called Index.html or index.html)."""
    # listdir gives us the name of everything in the folder
    names = os.listdir(HERE)
    if name in names:
        return os.path.join(HERE, name)
    for f in names:
        # put both in small letters, so capitals can't make a difference
        if f.lower() == name.lower():
            return os.path.join(HERE, f)
    return None


def _page(name):
    """Sends one of the two web pages, or a message saying it's missing."""
    path = find_file(name)
    if not path:
        # 404 is the number every website uses for "I can't find that"
        return f"{name} is missing. Put it in the same folder as app.py.", 404
    # "no-store" tells the browser not to keep its own copy. Without it, you could change something, refresh,
    # and still see the old version.
    resp = send_file(path, max_age=0)
    resp.headers["Cache-Control"] = "no-store"   # so the browser always loads the latest version while we're editing
    return resp


@app.route("/")
@app.route("/index.html")
@app.route("/Index.html")
# The @app.route lines above say which addresses lead here. All three get you the same page.
def index():
    """The game itself, for the laptop."""
    return _page("Index.html")


@app.route("/phone")
@app.route("/phone.html")
def phone():
    """The page the walker opens on their phone."""
    return _page("phone.html")


def _inside(folder, name):
    """Turns a file name into a full path, but only if it's really inside that folder.
    Without this check somebody could ask for ../app.py and get it."""
    # realpath works out where the file really is, after dealing with any ../ in the name
    path = os.path.realpath(os.path.join(folder, name))
    # two checks: is it still inside our folder, and does it exist? If not, stop here with a 404
    if not path.startswith(os.path.realpath(folder) + os.sep) or not os.path.isfile(path):
        abort(404)
    return path


def _code_file(folder, name, mimetype):
    """Sends a script or a stylesheet. We say what type it is ourselves, because some Windows
    laptops get it wrong and then the browser refuses to use the file."""
    resp = send_file(_inside(folder, name), mimetype=mimetype, max_age=0)
    resp.headers["Cache-Control"] = "no-store"   # same as the pages: always load the latest version
    return resp


@app.route("/js/<path:name>")
# <path:name> in the address is whatever comes after /js/. So /js/game/update.js gives us "game/update.js".
def scripts(name):
    """The game's code, split into small files."""
    return _code_file(JS_DIR, name, "text/javascript")


@app.route("/css/<path:name>")
def styles(name):
    """The colours and layout."""
    return _code_file(CSS_DIR, name, "text/css")


@app.route("/music/<path:name>")
def music(name):
    """Checkpoint tracks, weapon sounds and the newer voice clips."""
    # conditional=True makes Flask answer "Range" requests, which the browser needs
    # to loop the checkpoint tracks and keep them in sync with each other
    # max_age=3600 lets the browser keep these for an hour. They're big and they hardly ever change
    return send_file(_inside(MUSIC_DIR, name), conditional=True, max_age=3600)


@app.route("/narration/<path:name>")
def narration(name):
    """The spoken clips between levels."""
    return send_file(_inside(NARRATION_DIR, name), conditional=True, max_age=3600)
