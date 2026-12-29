"""
Hot or Cold: Escape - server for playing with phone tracking (MUSI3071, The Digital Score)

Setup:  pip install -r requirements.txt      (only the first time)
Run:    python app.py                        (python3 app.py on a Mac)

It prints two addresses. Open the first one on the laptop (the game) and the second one
on the phone, or scan the QR code. Use the address with your wifi number in it (it usually
starts with 192.168) and not 127.0.0.1, because the game sounded smoother there.
Both will show a security warning the first time because the certificate is self-signed, just accept it.

How it all fits together:
  - Index.html (laptop) is the game. It opens a room with a 4 letter code, reads the
    phone's position from here and sends back how far away the nearest key is.
  - phone.html (phone) counts steps with the accelerometer and reads the compass to work
    out where it is in the room (pedestrian dead reckoning), then sends that here.
    It doesn't play any sound, the laptop does all of that.
  - this program just passes positions between the two and serves the files over https.
    It has to be https because phones block the motion/compass sensors otherwise.

The code is split up so each file does one job. They're all in the server/ folder:
  settings.py   numbers you might want to change
  web.py        creates the web server
  pages.py      which file you get for each web address
  rooms.py      the 4 letter rooms, and sending positions 10 times a second
  messages.py   what to do when the laptop or the phone sends something
  startup.py    checks for missing files and prints the addresses

Positions are in metres. (0, 0) is the bottom left corner of the room, y goes up towards
the top wall and heading 0 means facing the top wall (radians, clockwise).
"""
import os

# Each of these is one of the files in the server/ folder. "from x import y" means "get y out of file x".
from server import settings
from server import messages, pages   # noqa: F401  (importing these is what switches the pages and messages on)
from server.startup import check_files, https_certificate, lan_ip, print_banner
from server.web import app, socketio

# This line means "only do this if somebody ran app.py itself", and not if another file imported it.
if __name__ == "__main__":
    # We can change these without touching the code, e.g.  PORT=1040 python app.py
    # os.getenv looks for a setting typed in front of the command, and uses the second value if there isn't one.
    port = int(os.getenv("PORT", str(settings.PORT_DEFAULT)))
    use_https = os.getenv("USE_HTTPS", "1") == "1"
    scheme = "https" if use_https else "http"
    # lan_ip() finds this laptop's number on the wifi, so the address is right whichever network we're on.
    settings.PHONE_URL = os.getenv("PHONE_URL") or f"{scheme}://{lan_ip()}:{port}/phone"

    # have a look for missing files now, so any warnings come up before the addresses
    check_files()
    # Use the wifi address for the laptop as well. Without https the browser only trusts localhost, so use that instead.
    laptop = lan_ip() if use_https else "localhost"
    print_banner(f"{scheme}://{laptop}:{port}/", settings.PHONE_URL)
    # 0.0.0.0 means "listen on every network this laptop is on". With 127.0.0.1 here, the phone couldn't get in.
    # debug and the reloader are off because they'd start everything twice.
    kw = dict(host="0.0.0.0", port=port, debug=False, use_reloader=False, allow_unsafe_werkzeug=True)
    # This starts the server. It keeps running until somebody presses Ctrl+C, so nothing after it happens until then.
    if use_https:
        socketio.run(app, ssl_context=https_certificate(), **kw)
    else:
        # only useful behind something else that does https, e.g. a cloudflare tunnel (then set PHONE_URL to its address)
        print("[INFO] plain http: put an https tunnel in front (e.g. cloudflared) and set PHONE_URL to its address")
        socketio.run(app, **kw)
