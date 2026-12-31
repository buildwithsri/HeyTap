"""Normalise module records into one customer history and admin CSV."""
import csv
from io import StringIO

from flask import Blueprint, Response, request

from .accounts import traveller
from ..common import IST, auth, now, payload, records, require, store, success
from .discovery import EventBookings, event_catalog

bookings = Blueprint("reservations", __name__, url_prefix="/api")


def row(b, service, title, date, details, names, amount, **extra):
    timeline = b.get("status_history")
    if not timeline:
        timeline = [{"status": "pending", "at": b["created_at"]}]
        if b["status"] != "pending":
            timeline.append({"status": b["status"], "at": b["updated_at"],
                             "reason": b.get("cancellation_reason", "")})
    return dict(service=service, status_history=timeline, reference=b["reference"], status=b["status"],
                created_at=b["created_at"], title=title, date=date, details=details,
                names=names, amount=amount, **extra)


def history(owner):
    def visible(b):
        return owner is None or b["user_id"] == owner

    db = auth.store().read()
    flights = {f["id"]: f for f in db["flights"]}
    airports = {a["id"]: a for a in db["airports"]}
    for b in db["bookings"]:
        if not visible(b):
            continue
        f = flights[b["flight_id"]]
        start, end = (airports[f[key]] for key in ("origin_id", "destination_id"))
        departure = records.instant(f["departure_at"]).astimezone(IST)
        yield row(b, "flights", f"{start['city']} → {end['city']}", departure.date().isoformat(),
                  f"{f['flight_no']} · {start['iata']} – {end['iata']} · {departure:%H:%M} IST",
                  ", ".join(p["name"] for p in b["passengers"]), b["amount"], trip=b["trip_id"], listing=f["id"])

    for b in store().read("train_bookings", []):
        if visible(b):
            yield row(b, "trains", f"{b['origin']['city']} → {b['destination']['city']}", b["journey_date"],
                      f"{b['train_number']} {b['train_name']} · {b['departure']} – {b['arrival']} · {b['selected_class']}",
                      ", ".join(f"{p['name']} ({p['age']}, {p['berth_preference']})" for p in b["passengers"]),
                      b["fare"] * 100, listing=b["train_id"])
    events = {item["id"]: item for item in event_catalog()}
    for b in store().read("bookings", []):
        if visible(b):
            event = events[b["item_id"]]
            admission = ", ".join(b["seats"]) or f"Passes × {b['quantity']}"
            yield row(b, "events", b["item_title"], event["date"], f"{event['venue']} · {admission}",
                      b["name"], b["total"] * 100, email=b["email"], phone=b["phone"], listing=b["item_id"])


def report(owner):
    service, status = request.args.get("service"), request.args.get("status")
    listing, date = request.args.get("listing"), request.args.get("date")
    query = request.args.get("q", "").strip().casefold()
    rows = (b for b in history(owner)
            if (not service or b["service"] == service) and (not status or b["status"] == status)
            and (not listing or b["listing"] == listing) and (not date or b["date"] == date)
            and query in " ".join(b[k] for k in ("reference", "title", "details", "names")).casefold())
    return sorted(rows, key=lambda b: records.instant(b["created_at"]), reverse=True)


@bookings.get("/bookings")
def mine():
    return success(report(auth.identity()))


@bookings.get("/admin/reservations")
def all_bookings():
    auth.require_admin()
    return success(report(None))


@bookings.get("/admin/reservations.csv")
def download():
    auth.require_admin()
    stream = StringIO(newline="")
    writer = csv.writer(stream)
    fields = ("service", "reference", "status", "title", "date", "details", "names", "email", "phone", "created_at")
    writer.writerow([*fields, "amount_inr"])
    for b in report(None):
        values = [b.get(key, "") for key in fields]
        writer.writerow([*["'" + v if v.lstrip().startswith(("=", "-", "+", "@")) else v for v in values],
                         f"{b['amount'] / 100:.2f}"])
    return Response(stream.getvalue(), mimetype="text/csv",
                    headers={"Content-Disposition": 'attachment; filename="heytap-bookings.csv"'})


@bookings.patch("/bookings/<service>/<reference>/cancel")
def cancel(service, reference):
    require(service in ("trains", "events"), "Unknown service.", 404)
    reason = records.text(payload().get("reason"), "reason", 150)
    user = traveller()
    if service == "events":
        try:
            EventBookings.BookingService(store()).cancel(user, reference, reason)
        except LookupError:
            raise records.Problem("Booking not found.", 404) from None
        except ValueError as error:
            raise records.Problem(str(error), 409) from error
    else:
        def release(rows):
            booking = next((b for b in rows if b["reference"] == reference and b["user_id"] == user["id"]), None)
            require(booking, "Booking not found.", 404)
            require(booking["status"] == "pending", "Booking cannot be cancelled.", 409)
            stamp = now().isoformat()
            booking.update(status="cancelled", cancelled_at=stamp, updated_at=stamp, cancellation_reason=reason)

        store().update("train_bookings", [], release)
    return success({"reference": reference})
