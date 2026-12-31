"""Launch the combined HeyTap demo with python -m backend.app."""
from pathlib import Path

from flask import send_from_directory

from .common import ROOT, auth, events, flights
from .routes.admin import admin
from .routes.accounts import accounts, customer_id
from .routes.reservations import bookings
from .routes.discovery import discovery
from .routes.support import support


def create_app(settings=None):
    app = flights("app").create_app({
        "UNIFIED": True, "PLATFORM_STORAGE": ROOT / "backend/storage",
        "ADMIN_SECTIONS": {
            "trains": ("dashboard", "schedules", "bookings", "stations", "audit"),
            "events": ("dashboard", "events", "bookings", "venues", "audit"),
        }, **(settings or {})
    })
    storage = Path(app.config["PLATFORM_STORAGE"])
    app.extensions.update(
        store=events("storage.json_store").JSONStore(storage / "data", storage / "backups"),
        customer_identity=customer_id, customer_attempts=auth.Attempts()
    )
    for blueprint in (accounts, discovery, bookings, admin, support):
        app.register_blueprint(blueprint)

    @app.get("/platform/<path:name>")
    def platform_assets(name):
        return send_from_directory(ROOT / "frontend", name)

    @app.get("/platform-images/concert.png")
    def concert():
        return send_from_directory(ROOT / "Event_management/frontend/assets", "rnr3.png")

    return app


if __name__ == "__main__":
    create_app({"LOCAL_SETUP": True}).run(host="127.0.0.1", port=5050, debug=False)
