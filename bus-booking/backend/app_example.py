
from flask import Flask, send_from_directory
from pathlib import Path
from bus_booking import bus_bp

app = Flask(__name__)

app.register_blueprint(bus_bp)

FRONTEND = Path(__file__).resolve().parent.parent / "frontend"

@app.route("/")
def home():
    return send_from_directory(FRONTEND / "pages", "bus-booking.html")

@app.route("/css/<path:filename>")
def css(filename):
    return send_from_directory(FRONTEND / "css", filename)

@app.route("/js/<path:filename>")
def js(filename):
    return send_from_directory(FRONTEND / "js", filename)

if __name__ == "__main__":
    app.run(debug=True)
