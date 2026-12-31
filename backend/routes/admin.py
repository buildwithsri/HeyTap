"""Administrator operations for the unified booking desk."""
from datetime import datetime, timedelta
import re

from flask import Blueprint, request

from ..common import auth, now, payload, records, require, store, success
from .discovery import (DATA, WEEK, fixture, inventory_write, calendar_day, departures,
                        event_inventory, event_catalog, check_revision)

admin = Blueprint("platform_admin", __name__, url_prefix="/api/admin")

CLASSES = {"1A": "First AC", "2A": "Second AC", "3A": "Third AC", "SL": "Sleeper",
           "CC": "Chair Car", "EC": "Executive Chair Car", "EA": "Executive Anubhuti"}


@admin.before_request
def authorize():
    auth.require_admin()


def stations():
    return [s for s in fixture(DATA / "stations.json") if s["code"] != "NDLS"]


@admin.get("/train-options")
def train_options():
    return success({"destinations": stations(), "classes": CLASSES, "days": WEEK})


def integer(value, label, maximum):
    require(type(value) is int and 1 <= value <= maximum, f"Enter {label} between 1 and {maximum}.")
    return value


def train_fields(data):
    name = records.text(data.get("name"), "train name", 80)
    number = records.text(data.get("number"), "train number", 5)
    require(re.fullmatch("[0-9]{5}", number), "Use a five-digit train number.")
    require(any(s["id"] == data.get("destination") for s in stations()), "Choose a destination.")
    departure = records.text(data.get("departure"), "departure time", 5)
    require(re.fullmatch(r"([01][0-9]|2[0-3]):[0-5][0-9]", departure), "Choose a departure time.")
    minutes = integer(data.get("minutes"), "journey minutes", 4320)
    arrival = datetime.strptime(departure, "%H:%M") + timedelta(minutes=minutes)
    days = data.get("days")
    require(isinstance(days, list) and days and all(day in WEEK for day in days), "Choose operating days.")
    return dict(id="TRN-" + number, name=name, number=number, source="STN-NDLS",
                destination=data["destination"], departure=departure, arrival=arrival.strftime("%H:%M"),
                duration=f"{minutes // 60}h {minutes % 60}m", operating_days=[d for d in WEEK if d in days])


@admin.post("/trains")
@inventory_write
def add_train():
    data = payload()
    train = train_fields(data)
    number = train["number"]
    code = data.get("code")
    require(isinstance(code, str) and code in CLASSES, "Choose a travel class.")
    fare = integer(data.get("fare"), "a fare", 100000)
    capacity = integer(data.get("capacity"), "seat capacity", 2000)
    train["classes"] = [dict(name=CLASSES[code], code=code, fare=fare, availability=f"Available {capacity}")]
    train["changes"] = [change_entry("Train published", train["name"])]

    def insert(rows):
        require(all(t["number"] != number for t in rows + fixture(DATA / "trains.json")),
                "This train number is already in use.", 409)
        rows.append(train)

    store().update("extra_trains", [], insert)
    return success(train, 201)


@admin.patch("/reservations/<service>/<reference>/status")
def transition(service, reference):
    require(service in ("trains", "events"), "Unknown service.", 404)
    data = payload()
    status = data.get("status")
    require(status in ("confirmed", "cancelled"), "Choose a valid booking status.")
    reason = records.text(data.get("reason"), "cancellation reason", 150) if status == "cancelled" else ""

    def change(rows):
        booking = next((b for b in rows if b["reference"] == reference), None)
        require(booking, "Booking not found.", 404)
        previous = booking["status"]
        require(previous == data.get("previous") and status in records.TRANSITIONS[previous],
                "The booking changed. Refresh and check its status.", 409)
        at = now().isoformat()
        booking.setdefault("status_history", [{"status": previous, "at": booking["created_at"]}]).append(
            {"status": status, "at": at, "actor": "admin", "reason": reason})
        booking.update(status=status, updated_at=at)
        if status == "cancelled":
            booking.update(cancelled_at=at, cancellation_reason=reason)
        return {"reference": reference, "status": status}

    return success(store().update("train_bookings" if service == "trains" else "bookings", [], change))


def change_entry(action, detail):
    return {"at": now().isoformat(), "action": action, "detail": detail}


@admin.get("/<service>/inventory")
def inventory(service):
    require(service in ("events", "trains"), "Unknown service.", 404)
    if service == "events":
        return success(event_inventory())
    day = calendar_day(request.args.get("date", now().date().isoformat()))
    return success(departures(day, store().read("train_bookings", [])))


def edit_train(item, data, bookings):
    fields = train_fields(data)
    require(fields["id"] == item["id"], "Train numbers cannot be changed.")
    if any(b["status"] in ("pending", "confirmed") for b in bookings):
        require(all(item[k] == value for k, value in fields.items()),
                "This train has active bookings. You can still adjust fares and capacity.", 409)
    classes = data.get("classes")
    require(isinstance(classes, dict) and set(classes) == {c["code"] for c in item["classes"]},
            "Check the travel classes.")
    for cabin in item["classes"]:
        code = cabin["code"]
        values = classes[code]
        require(isinstance(values, dict), "Check the travel class.")
        cabin["fare"] = integer(values.get("fare"), "a fare", 100000)
        capacity = values.get("capacity")
        if capacity == 0 and type(capacity) is int and cabin["availability"].startswith("Waitlist"):
            continue
        integer(capacity, "seat capacity", 2000)
        reserved = {}
        for booking in bookings:
            if booking["status"] in ("pending", "confirmed") and booking["selected_class_code"] == code:
                day = booking["journey_date"]
                reserved[day] = reserved.get(day, 0) + len(booking["passengers"])
        minimum = max(reserved.values(), default=0)
        require(capacity >= minimum, f"{code} already has {minimum} reservations on a departure.", 409)
        cabin["availability"] = f"Available {capacity}"
    item.update(fields)


def edit_event(item, data, bookings):
    title = records.text(data.get("title"), "event title", 140)
    venue = records.text(data.get("venue"), "venue", 160)
    description = records.text(data.get("description"), "description", 1000)
    date = calendar_day(data.get("date")).isoformat()
    price = data.get("price")
    require(type(price) is int and 0 <= price <= 10000000, "Enter a valid price in whole rupees.")
    # Event history resolves date and venue from the catalogue, including cancelled bookings.
    if bookings:
        require((item["date"], item["venue"], item["title"]) == (date, venue, title),
                "This event has registrations. You can still edit its price and description.", 409)
    item.update(title=title, date=date, venue=venue, description=description, price=price,
                subtitle="Event \u00b7 " + venue)


@admin.patch("/<service>/inventory/<key>")
@inventory_write
def revise(service, key):
    require(service in ("events", "trains"), "Unknown service.", 404)
    data = payload()
    rail = service == "trains"
    original = None
    if rail:
        original = next((row for row in fixture(DATA / "trains.json") if row["id"] == key), None)
    else:
        event_catalog()
    source, field = ("train_bookings", "train_id") if rail else ("bookings", "item_id")
    bookings = [b for b in store().read(source, []) if b[field] == key]

    def edit(rows):
        item = next((r for r in rows if r["id"] == key and (rail or r["category"] == "events")), None)
        if item is None and rail and original:
            item = original
            rows.append(item)
        require(item, "Listing not found.", 404)
        check_revision(item, data)
        if "paused" in data:
            require(type(data["paused"]) is bool, "Choose a valid sales status.")
            require(data["paused"] != item.get("paused", False), "Sales status already changed.", 409)
            detail = records.text(data.get("reason"), "reason", 150)
            item["paused"] = data["paused"]
            action = "Sales paused" if item["paused"] else "Sales resumed"
        else:
            before = {k: str(v) for k, v in item.items()}
            (edit_train if rail else edit_event)(item, data, bookings)
            changes = [k.replace("_", " ") for k, value in item.items()
                       if str(value) != before.get(k) and k != "subtitle"]
            require(changes, "Make a change before saving.")
            action = "Schedule updated" if rail else "Event updated"
            detail = ", ".join(changes)
        item["revision"] = item.get("revision", 0) + 1
        item.setdefault("changes", []).append(change_entry(action, detail))
        return item

    return success(store().update("extra_trains" if rail else "catalog", [], edit))
