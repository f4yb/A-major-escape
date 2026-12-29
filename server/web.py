"""
Makes the Flask app (it serves the web pages) and the Socket.IO server (it passes live messages
between the laptop and the phone). They're in their own file so the others can all share them.
"""
from flask import Flask
from flask_socketio import SocketIO

# Flask answers normal requests, like "can I have the page please?".
app = Flask(__name__)
# Socket.IO keeps a line open to every laptop and phone, so either side can say something at any time.
# The * means it doesn't mind which address the page was opened from.
socketio = SocketIO(app, cors_allowed_origins="*")
