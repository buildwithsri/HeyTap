"""Train timetable and event inventory for the combined storefront."""
from datetime import date
from functools import wraps
import json
from uuid import UUID

from flask import Blueprint, request

from .accounts import traveller
from ..common import ROOT, auth, events, now, payload, rail, records, require, store, success

discovery = Blueprint("discovery", __name__, url_prefix="/api")
EventBookings = events("services.booking_service")
publish_event = events("services.publish").publish_event
train_validation = rail("models.validation")
reservation = rail("models.reservation").reservation
DATA = rail("config").DATA_DIR
WEEK = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")


def fixture(path):
    return json.loads(path.read_text(encoding="utf-8"))


def calendar_day(value):
    try:
        day = date.fromisoformat(value)
    except (TypeError, ValueError):
        raise records.Problem("Choose a valid date.") from None
    require(value == day.isoformat() and day >= now().date(), "Choose today or a future date.")
    return day


def event_catalog():
    seed = fixture(ROOT / "Event_management/backend/storage/data/catalog.json")
    return [item for item in store().read("catalog", seed) if item["category"] == "events"]


def inventory_write(fn):
    @wraps(fn)
    def locked(*args, **kwargs):
        with store().inventory_lock():
            return fn(*args, **kwargs)
    return locked


def public_item(item):
    return {k: v for k, v in item.items() if k != "changes"}


def check_revision(item, data):
    require(data.get("revision", 0) == item.get("revision", 0),
            "This listing has changed. Refresh to see the latest details.", 409)


def event_inventory():
    used = {}
    for booking in store().read("bookings", []):
        if booking["status"] not in ("cancelled", "failed"):
            used.setdefault(booking["item_id"], []).extend(booking["seats"])
    return [dict(item, occupied=used.get(item["id"], []))
            for item in sorted(event_catalog(), key=lambda item: item["date"])]


@discovery.get("/events")
def list_events():
    return success([public_item(item) for item in event_inventory()
                    if item["date"] >= now().date().isoformat() and not item.get("paused")])


@discovery.post("/admin/events")
def publish():
    auth.require_admin()
    data = payload()
    calendar_day(data.get("date"))
    require(str(data.get("price", "")).isdigit(), "Enter a price in whole rupees.")
    event_catalog()  # Initialise the shared catalogue before the branch service appends.
    try:
        item = publish_event(store(), data, "admin")
    except (TypeError, ValueError) as error:
        raise records.Problem(str(error)) from error
    return success(item, 201)


@discovery.post("/events/<key>/bookings")
@inventory_write
def reserve_event(key):
    item = next((row for row in event_catalog() if row["id"] == key), None)
    require(item and not item.get("paused"), "Event unavailable.", 404)
    calendar_day(item["date"])
    data = payload()
    check_revision(item, data)
    if not item.get("seat_map"):
        require(str(data.get("quantity", "")).isdigit(), "Choose the number of passes.")
    try:
        booking, created = EventBookings.BookingService(store()).create(traveller(), data, item)
    except EventBookings.SeatConflict as error:
        raise records.Problem(str(error), 409, "seat_conflict") from error
    except ValueError as error:
        raise records.Problem(str(error)) from error
    return success({"reference": booking["reference"]}, 201 if created else 200)


def departures(day, bookings):
    stations = {row["id"]: row for row in fixture(DATA / "stations.json")}
    by_id = {t["id"]: t for t in fixture(DATA / "trains.json")}
    by_id.update({t["id"]: t for t in store().read("extra_trains", [])})
    trains = list(by_id.values())
    current = now()
    for train in trains:
        train["origin"] = stations[train["source"]]
        train["end"] = stations[train["destination"]]
        train["runs"] = (WEEK[day.weekday()] in train["operating_days"] and
                         (day.isoformat(), train["departure"]) > (current.date().isoformat(), current.strftime("%H:%M")))
        for cabin in train["classes"]:
            available = cabin["availability"]
            capacity = int(available.split()[-1]) if available.startswith("Available ") else 0
            taken = sum(len(b["passengers"]) for b in bookings
                        if b["train_id"] == train["id"] and b["journey_date"] == day.isoformat()
                        and b["selected_class_code"] == cabin["code"] and b["status"] in ("pending", "confirmed"))
            cabin["remaining"] = max(0, capacity - taken)
    return trains


@discovery.get("/trains")
def timetable():
    day = calendar_day(request.args.get("date"))
    return success([public_item(t) for t in departures(day, store().read("train_bookings", []))
                    if not t.get("paused")])


@discovery.post("/trains/<key>/bookings")
@inventory_write
def reserve_train(key):
    data = payload()
    data["train_id"] = key
    day = calendar_day(data.get("journey_date"))
    passengers = data.get("passengers")
    require(isinstance(passengers, list) and all(
        isinstance(p, dict) and isinstance(p.get("name"), str) and p["name"].isprintable()
        and isinstance(p.get("gender"), str) and isinstance(p.get("berth_preference", ""), str)
        and str(p.get("age", "")).isascii() and str(p.get("age", "")).isdigit()
        and len(str(p["age"])) <= 3 for p in passengers), "Check your passenger details.")
    require(not train_validation.validate_booking(data), "Check your passenger details and class.")
    try:
        request_id = str(UUID(str(data.get("submissionKey"))))
    except ValueError:
        raise records.Problem("Invalid submission key.") from None
    owner = auth.identity()

    def reserve(rows):
        for row in rows:
            if row["user_id"] == owner and row["submission_key"] == request_id:
                return row, False
        train = next((t for t in departures(day, rows) if t["id"] == key), None)
        require(train and not train.get("paused") and train["runs"], "Train unavailable on this date.", 409)
        check_revision(train, data)
        cabin = next((c for c in train["classes"] if c["name"] == data["selected_class"]), None)
        require(cabin and cabin["remaining"] >= len(passengers), "Insufficient seats in this class.", 409)
        booking = reservation(owner, data, train, cabin, [train["origin"], train["end"]])
        booking["submission_key"] = request_id
        rows.append(booking)
        return booking, True

    booking, created = store().update("train_bookings", [], reserve)
    return success({"reference": booking["reference"]}, 201 if created else 200)
