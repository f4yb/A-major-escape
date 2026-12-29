"""
Things that happen once, when the server starts: checking the files are there, working out
the laptop's address, and printing it all on the screen.
"""
import os
import re
import socket
import ssl

from werkzeug.serving import generate_adhoc_ssl_context

from server.pages import find_file
from server.settings import HERE, MUSIC_DIR, NARRATION_DIR, NARRATION_FILES


def lan_ip():
    """Rough guess at this laptop's wifi address. Connecting a UDP socket doesn't actually send anything,
    it just makes the OS pick which network card it would use."""
    # UDP is a kind of message that doesn't need the other side to answer, so it's fine that nobody is there
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        # it doesn't matter what this address is. We only want to see which way the laptop would send it
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except OSError:
        # no network at all, so use the address that always means "this laptop"
        return "127.0.0.1"
    finally:
        s.close()


def https_certificate():
    """Makes a throwaway self-signed certificate, good enough for phones to allow the sensors.

    We stick to TLS 1.2 (still secure). With 1.3, Chrome sometimes gave up on the stylesheet, because
    this small server closes the connection after every file, and the page came up plain white."""
    # "Self-signed" means we made the certificate ourselves, so the browser can't check who we are. That's why it
    # shows the warning. The connection is still encrypted.
    context = generate_adhoc_ssl_context()
    context.maximum_version = ssl.TLSVersion.TLSv1_2
    return context


def missing_code_files():
    """Reads the two web pages and lists any script or stylesheet they ask for that isn't there."""
    missing = []
    for page in ("Index.html", "phone.html"):
        path = find_file(page)
        if not path:
            continue
        with open(path, encoding="utf-8") as f:
            # This is a search pattern. It finds everything that looks like src="js/..." or href="css/..." in the page
            # and gives us the file names.
            wanted = re.findall(r'(?:src|href)="((?:js|css)/[^"]+)"', f.read())
        missing += [w for w in wanted if not os.path.isfile(os.path.join(HERE, w))]
    return missing


def check_files():
    """Looks for missing files before we start, so you find out now and not halfway through a game."""
    for need in ("Index.html", "phone.html"):
        if not find_file(need):
            print(f"[WARNING] {need} is missing. Put it in the same folder as app.py.")
    # one missing script can stop the whole game from working, so this is the first thing to look at if it breaks
    code = missing_code_files()
    if code:
        print(f"[WARNING] The game won't work without these files: {', '.join(code)}")
    # range(1, 6) goes 1, 2, 3, 4, 5. It stops before the last number
    missing = []
    for i in range(1, 6):
        if not os.path.isfile(os.path.join(MUSIC_DIR, f"checkpoint_{i}.mp3")):
            missing.append(f"checkpoint_{i}.mp3")
    if missing:
        print(f"[INFO] music/ is missing {', '.join(missing)}, so the game will use its built-in sounds instead.")
    missing = [f for f in NARRATION_FILES if not os.path.isfile(os.path.join(NARRATION_DIR, f))]
    if missing:
        print(f"[INFO] narration/ is missing {', '.join(missing)}, so those clips will be skipped.")


def print_banner(game_url, phone_url):
    """Prints the two addresses, and a QR code for the phone if qrcode is installed.

    The laptop gets the network address (the one with this laptop's wifi number in it) and not
    localhost, because the game sounded smoother on that one when we tried both."""
    # "=" * 64 makes a line of 64 equals signs. \n leaves an empty line above it
    print("\n" + "=" * 64)
    print("  Hot or Cold: Escape (with phone tracking)")
    print("  Laptop (the game):  " + game_url)
    print("  Phone (tracking):   " + phone_url + "   <- or scan the QR code")
    print("  Both need to be on the same wifi/hotspot. Accept the certificate warning on each.")
    print("=" * 64)
    try:
        import qrcode   # imported here because the game still works without it
        # draw the QR code out of text characters, right there in the terminal. invert is for dark terminals
        qr = qrcode.QRCode(border=1)
        qr.add_data(phone_url)
        qr.print_ascii(invert=True)
    except Exception:
        pass   # no qrcode package, the address above still works
